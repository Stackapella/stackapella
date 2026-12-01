<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Mail\Account\ChoirTrialMail;
use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\User;
use App\Support\Flags;
use App\Support\Groups\ChoirPlans;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/**
 * The choir trial's two emails to the director (Hillel, 2026-11-29; docs/director-path-v2.md fix 9): one when it starts,
 * one in its last days while a group is still on it, each once, to a confirmed email only.
 */
final class ChoirTrialMailsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
    }

    public function test_nothing_is_sent_while_choir_plans_are_off(): void
    {
        $this->trialFor(User::factory()->create());
        app(Flags::class)->set('choir_seats', 'off', null, 'test');

        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertNothingQueued();
        $this->assertNull(ChoirTrial::query()->value('started_mail_at'));
    }

    public function test_the_director_gets_the_start_once_and_the_ending_once_in_the_last_days(): void
    {
        $ana = User::factory()->create(['name' => 'Ana']);
        $group = $this->trialFor($ana);

        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertQueued(ChoirTrialMail::class, 1);
        Mail::assertQueued(ChoirTrialMail::class, fn (ChoirTrialMail $mail): bool => $mail->kind === 'started' && $mail->hasTo($ana->email)
            && $mail->choir === $group->name && ! $mail->rehearsal);

        // Nothing in between; then, 3 days before the end, the plans, once.
        $this->travel(20)->days();
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertQueued(ChoirTrialMail::class, 1);
        $this->travel(8)->days();
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertQueued(ChoirTrialMail::class, 2);
        Mail::assertQueued(ChoirTrialMail::class, fn (ChoirTrialMail $mail): bool => $mail->kind === 'ending' && $mail->prices !== null
            && str_contains($mail->render(), 'See the plans'));
    }

    public function test_no_ending_mail_once_every_group_has_a_plan_nor_to_an_unconfirmed_email(): void
    {
        $group = $this->trialFor(User::factory()->unverified()->create());
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertNothingQueued();

        $planned = $this->trialFor(User::factory()->create());
        $planned->forceFill(['plan_override' => 'larger', 'plan_limit' => 80, 'plan_until' => now()->addYear()])->save();
        $this->travel(28)->days();
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertNotQueued(ChoirTrialMail::class, fn (ChoirTrialMail $mail): bool => $mail->kind === 'ending');
        $this->assertNotNull(ChoirTrial::query()->where('user_id', $group->director_id)->value('ending_mail_at'));
    }

    public function test_a_spanish_directors_email_says_it_in_spanish_with_the_30_day_floor_and_spanish_prices(): void
    {
        $this->trialFor(User::factory()->create(['locale' => 'es']));

        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertQueued(ChoirTrialMail::class, fn (ChoirTrialMail $mail): bool => str_contains($mail->render(), 'durante al menos 30 días y como mucho 60'));
        $this->travel(28)->days();
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertQueued(ChoirTrialMail::class, fn (ChoirTrialMail $mail): bool => $mail->kind === 'ending' && $mail->prices === ['choir25' => "149\u{A0}US$", 'choir60' => "249\u{A0}US$"]);
    }

    /** A director's first group, its trial begun now. */
    private function trialFor(User $director): Group
    {
        $group = Group::factory()->create(['director_id' => $director->id]);
        app(ChoirPlans::class)->trial($group);

        return $group;
    }
}
