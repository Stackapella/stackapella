<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Actions\Support\SupportInbox;
use App\Mail\Support\SupportAnswer;
use App\Models\SupportMessage;
use App\Models\SupportReply;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/** The /support workflow's two commands (Hillel, 2026-12-02, as Event Schedule's): what's waiting, and an approved reply. */
final class SupportCommandsTest extends TestCase
{
    use RefreshDatabase;

    public function test_pending_prints_only_the_open_threads_with_whos_asking_and_never_an_email(): void
    {
        $ana = User::factory()->create(['name' => 'Ana', 'email' => 'ana@example.com', 'locale' => 'es', 'created_at' => now()->subDays(10)]);
        $open = SupportMessage::factory()->create(['user_id' => $ana->id, 'email' => 'ana@example.com', 'category' => 'payments', 'body' => 'First.']);
        SupportReply::query()->forceCreate(['support_message_id' => $open->id, 'admin_id' => null, 'body' => 'Which card?']);
        SupportMessage::factory()->create(['status' => SupportMessage::ANSWERED, 'body' => 'Already answered.']);
        SupportMessage::factory()->create(['user_id' => null, 'email' => null, 'category' => 'other', 'body' => 'A guest.']);

        Artisan::call('app:support-pending', ['--messages' => 2]);
        $out = Artisan::output();
        $waiting = json_decode($out, true)['waiting'];

        $this->assertCount(2, $waiting);
        $this->assertSame($open->sqid(), $waiting[0]['id']);
        $this->assertSame(['name' => 'Ana', 'plan' => 'free', 'planSource' => null, 'locale' => 'es', 'accountAgeDays' => 10], $waiting[0]['asking']);
        $this->assertSame([['them', 'First.'], ['us', 'Which card?']], array_map(static fn (array $m): array => [$m['from'], $m['body']], $waiting[0]['messages']));
        $this->assertSame(['guest' => true], $waiting[1]['asking']);
        $this->assertFalse($waiting[1]['canReply']);
        $this->assertStringNotContainsString('ana@example.com', $out);
        $this->assertStringNotContainsString('Already answered.', $out);
    }

    public function test_answers_to_homes_question_are_listed_last_with_what_was_asked_and_nobody_waits_on_them(): void
    {
        $home = SupportMessage::factory()->create(['moment' => 'home', 'context' => ['question' => 'regular'], 'category' => 'other', 'body' => 'More carols.', 'created_at' => now()->subDays(20)]);
        $late = SupportMessage::factory()->create(['moment' => 'mic', 'category' => 'other', 'created_at' => now()->subDays(10)]);
        $new = SupportMessage::factory()->create(['moment' => null, 'category' => 'other']);

        Artisan::call('app:support-pending');
        $waiting = json_decode(Artisan::output(), true)['waiting'];
        $this->assertSame([$late->sqid(), $new->sqid(), $home->sqid()], array_column($waiting, 'id'));
        $this->assertSame([null, null, "What's the first thing you'd change about Stackapella?"], array_column($waiting, 'homeQuestion'));

        // Even two weeks past the answer time: neither waiting nor overdue (the number at the top of Admin, the digest).
        $this->actingAsAdmin();
        $this->getJson('/api/admin/overview')->assertJsonPath('data.support', ['open' => 2, 'overdue' => 1]);
        $this->assertSame(1, SupportInbox::overdue());
        // Still in the inbox's open list.
        $this->getJson('/api/admin/support')->assertJsonCount(3, 'data');
    }

    public function test_reply_sends_as_admins_inbox_does_and_refuses_a_bad_body_or_message(): void
    {
        Mail::fake();
        $admin = User::factory()->admin()->create();
        $message = SupportMessage::factory()->create(['email' => 'lin@example.com']);
        $body = "Thanks, Lin.\nTry \"Settings\" first.";

        $this->artisan('app:support-reply', ['message' => $message->sqid(), '--body' => base64_encode($body)])
            ->expectsOutputToContain('Sent as message')->assertSuccessful();
        $this->assertSame(SupportMessage::ANSWERED, $message->fresh()?->status);
        $this->assertSame($body, SupportReply::query()->sole()->body);
        $this->assertSame($admin->id, SupportReply::query()->sole()->admin_id);
        Mail::assertQueued(SupportAnswer::class, static fn (SupportAnswer $mail): bool => $mail->hasTo('lin@example.com'));

        $this->artisan('app:support-reply', ['message' => $message->sqid(), '--body' => 'not base64!'])->assertFailed();
        $this->artisan('app:support-reply', ['message' => 'nope', '--body' => base64_encode('Hello there.')])->assertFailed();
        $this->assertSame(1, SupportReply::query()->count());
    }

    public function test_the_overview_counts_support_waiting_and_overdue_for_an_admin_only(): void
    {
        SupportMessage::factory()->create(['category' => 'payments', 'created_at' => now()->subDays(6)]);
        SupportMessage::factory()->create(['category' => 'other']);
        SupportMessage::factory()->create(['status' => SupportMessage::ANSWERED]);

        $this->actingAsAdmin();
        $shown = $this->getJson('/api/admin/overview');
        $this->assertMatchesContract($shown, 'admin.overview', 200);
        $shown->assertJsonPath('data.support', ['open' => 2, 'overdue' => 1]);

        $this->actingAsEditor();
        $this->getJson('/api/admin/overview')->assertJsonPath('data.support', null);
    }
}
