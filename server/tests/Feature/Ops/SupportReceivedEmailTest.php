<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Actions\Support\SupportReceivedEmail;
use App\Jobs\SendSupportRollup;
use App\Models\SupportMessage;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** A support message emailed to the admins as it arrives (Hillel, 2026-12-02, as Event Schedule's). */
final class SupportReceivedEmailTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        config(['admin.admin_google_ids' => ['g-hillel']]);
        app(Flags::class)->set('feedback2', 'on', null, 'test');
        $this->admin = User::factory()->admin()->create(['google_id' => 'g-hillel']);
    }

    public function test_a_message_reaches_the_admins_with_its_topic_first_line_who_and_a_button_and_replies_come_to_us(): void
    {
        $ana = User::factory()->create(['name' => 'Ana', 'email' => 'ana@example.com']);
        $this->actingAs($ana->fresh() ?? $ana)->postJson('/api/support', ['message' => "My takes are late.\nOn my phone.", 'category' => 'recording', 'context' => ['page' => '/learn/1-match']])->assertCreated();
        $message = SupportMessage::query()->sole();

        Notification::assertSentTo($this->admin, OpsAlert::class, function (OpsAlert $alert) use ($message): bool {
            $mail = $alert->toMail($this->admin);
            $rows = array_column($alert->tables[0]['rows'], 1, 0);

            return $alert->subject === 'Support, Recording: My takes are late.'
                && $alert->lines === ["My takes are late.\nOn my phone."]
                && $rows['From'] === 'Ana' && $rows['Plan'] === 'Free' && str_contains($rows['Account in Admin'], '/admin/people/')
                && str_contains($rows['From the app'], '/learn/1-match')
                && $alert->action !== null && str_ends_with($alert->action['url'], '/admin/support/'.$message->sqid())
                && $mail->replyTo === [[config('mail.from.address'), null]]
                && ! str_contains((string) json_encode($alert->tables), 'ana@example.com');
        });
    }

    public function test_an_answer_to_homes_question_says_so_with_what_was_asked(): void
    {
        $this->postJson('/api/support', ['message' => 'Work got busy.', 'moment' => 'home', 'question' => 'away'])->assertCreated();

        Notification::assertSentTo($this->admin, OpsAlert::class, function (OpsAlert $alert): bool {
            $rows = array_column($alert->tables[0]['rows'], 1, 0);

            $this->assertSame(['Answer from Home: Work got busy.', "An answer to Home's question", ['Work got busy.']], [$alert->subject, $alert->title, $alert->lines]);
            $this->assertSame('Welcome back. What got in the way?', $rows['Home asked']);
            $this->assertSame('A guest', $rows['From']);
            // The question's words are there already: not its key again, nor a topic nobody chose.
            $this->assertArrayNotHasKey('From the app', $rows);
            $this->assertArrayNotHasKey('Topic', $rows);

            return true;
        });
    }

    public function test_maybe_spam_isnt_emailed_and_a_burst_past_five_becomes_one_rollup(): void
    {
        Bus::fake([SendSupportRollup::class]);
        app(SupportReceivedEmail::class)->send(SupportMessage::factory()->create(['maybe_spam' => true]));
        Notification::assertNothingSent();

        foreach (range(1, 8) as $i) {
            app(SupportReceivedEmail::class)->send(SupportMessage::factory()->create(['body' => 'Message '.$i]));
        }

        Notification::assertSentToTimes($this->admin, OpsAlert::class, SupportReceivedEmail::BURST);
        Bus::assertDispatchedTimes(SendSupportRollup::class, 1);

        // The roll-up says how many came past the five, maybe spam left out.
        (new SendSupportRollup(now()->toIso8601String()))->handle(app(Admins::class));
        Notification::assertSentTo($this->admin, OpsAlert::class, static fn (OpsAlert $alert): bool => $alert->subject === 'Support: 3 more messages');
    }
}
