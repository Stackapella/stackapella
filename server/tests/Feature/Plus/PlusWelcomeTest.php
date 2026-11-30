<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Actions\Billing\BillingEvents;
use App\Actions\Billing\PlusWelcome;
use App\Enums\OwnChoirStatus;
use App\Mail\Account\PlusWelcomeMail;
use App\Models\OwnChoirRequest;
use App\Models\User;
use App\Support\Flags;
use App\Support\OwnChoir\OwnChoir;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/** Welcome to Plus (Hillel, 2026-11-30): once an account, its list only what it has, the AI choir only if they're OK with AI. */
final class PlusWelcomeTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, mixed> */
    private static function invoice(string $id, string $reason = 'subscription_cycle'): array
    {
        return ['id' => $id, 'amount_paid' => 3999, 'currency' => 'usd', 'billing_reason' => $reason, 'lines' => ['data' => []]];
    }

    public function test_the_first_payment_welcomes_them_once_and_replies_reach_support(): void
    {
        Mail::fake();
        $buyer = User::factory()->create(['name' => 'Ana', 'email_verified_at' => now()]);

        app(BillingEvents::class)->paid($buyer, self::invoice('in_1'));
        // A renewal, and a fresh subscription after one ended: no second welcome.
        app(BillingEvents::class)->paid($buyer->fresh() ?? $buyer, self::invoice('in_2'));
        app(BillingEvents::class)->paid($buyer->fresh() ?? $buyer, self::invoice('in_3', 'subscription_create'));

        Mail::assertQueuedCount(1);
        Mail::assertQueued(PlusWelcomeMail::class, function (PlusWelcomeMail $mail) use ($buyer): bool {
            $html = $mail->render();

            return $mail->hasTo((string) $buyer->email) && $mail->hasReplyTo((string) config('site.contact_email'))
                && str_contains($html, 'Welcome to Plus, Ana') && str_contains($html, 'a real person reads every one')
                && ! str_contains($html, 'Questions? Just reply.') && ! in_array('choir', $mail->items, true);
        });
    }

    public function test_a_trial_start_or_an_unconfirmed_email_gets_none(): void
    {
        Mail::fake();
        app(BillingEvents::class)->paid(User::factory()->create(['email_verified_at' => now()]), [...self::invoice('in_t', 'subscription_create'), 'amount_paid' => 0]);
        app(BillingEvents::class)->paid(User::factory()->create(['email_verified_at' => null]), self::invoice('in_u'));

        Mail::assertNothingQueued();
    }

    public function test_the_ai_choir_is_named_only_when_they_chose_ai_or_made_a_choir(): void
    {
        app(Flags::class)->set(OwnChoir::FLAG, 'on', null, 'test');
        $welcome = app(PlusWelcome::class);
        $has = static fn (array $with): bool => in_array('choir', $welcome->items(User::factory()->create($with)), true);

        // On by default, never chosen; carried from an /ai-singing arrival; turned off; under 18: not named.
        $this->assertFalse($has(['ai_features' => null]));
        $this->assertFalse($has(['ai_features' => true, 'ai_features_source' => 'ai-singing']));
        $this->assertFalse($has(['ai_features' => false, 'ai_features_source' => 'settings']));
        $this->assertFalse($has(['ai_features' => true, 'ai_features_source' => 'card', 'age_band' => 'u18']));
        // Chosen on the card or in Settings: named.
        $this->assertTrue($has(['ai_features' => true, 'ai_features_source' => 'card']));
        $this->assertTrue($has(['ai_features' => true, 'ai_features_source' => 'settings']));

        // An AI choir they made: named, even with AI on only by default.
        $maker = User::factory()->create(['ai_features' => null]);
        OwnChoirRequest::factory()->create(['user_id' => $maker->id, 'status' => OwnChoirStatus::Ready, 'ready_at' => now()]);
        $this->assertContains('choir', $welcome->items($maker));
    }
}
