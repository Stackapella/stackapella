<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Actions\Billing\BillingEvents;
use App\Actions\Billing\PlusWelcome;
use App\Enums\OwnChoirStatus;
use App\Mail\Account\PlusWelcomeMail;
use App\Models\CheckoutSession;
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
                && ! str_contains($html, 'Questions? Just reply.') && ! in_array('choir', $mail->items, true)
                && str_contains($html, 'Change or cancel any time.') && ! str_contains($html, 'Your plan, your way');
        });
    }

    public function test_it_leads_with_what_led_to_the_purchase_then_groups_the_rest(): void
    {
        $items = ['tracks', 'mixes', 'private', 'stems', 'together_seats', 'storage'];
        $with = ['storage' => '50 GB', 'minutes' => 60];

        // Bought at a mix's download: the mix leads, its button, and it isn't said again in the list.
        $mail = (new PlusWelcomeMail('Ana', $items, $with, 'mixes'))->to('ana@example.com');
        $html = (string) $mail->render();
        $mail->assertHasSubject('Welcome to Plus: every mix is yours to keep');
        $this->assertStringContainsString('Download a mix', $html);
        $this->assertSame(1, substr_count($html, 'MP3 or WAV'));
        $this->assertStringContainsString('Also yours now', $html);
        $this->assertStringContainsString('Learning tracks for every song.', $html);
        // The button comes before the list.
        $this->assertLessThan(strpos($html, 'Also yours now'), strpos($html, 'Download a mix'));

        // No moment, or one for something this account doesn't have (the AI choir without AI): the learning tracks lead.
        foreach ([null, 'choir'] as $lead) {
            $mail = (new PlusWelcomeMail('Ana', $items, $with, $lead))->to('ana@example.com');
            $mail->assertHasSubject('Welcome to Plus: your learning tracks are ready');
            $this->assertStringNotContainsString('AI choir', (string) $mail->render());
        }

        // Inviting friends leads with either of its words.
        (new PlusWelcomeMail('Ana', ['mixes', 'together'], $with, 'together_seats'))->to('ana@example.com')->assertHasSubject('Welcome to Plus: bring a friend in');
    }

    public function test_the_lead_is_the_last_completed_checkouts_moment(): void
    {
        $buyer = User::factory()->create();
        $this->assertNull(PlusWelcome::lead($buyer));

        CheckoutSession::factory()->create(['user_id' => $buyer->id, 'moment' => 'mp3', 'completed_at' => now()->subDay()]);
        CheckoutSession::factory()->create(['user_id' => $buyer->id, 'moment' => 'invite_friend', 'completed_at' => null]);
        $this->assertSame('mixes', PlusWelcome::lead($buyer));

        CheckoutSession::factory()->create(['user_id' => $buyer->id, 'moment' => 'track', 'completed_at' => now()]);
        $this->assertSame('tracks', PlusWelcome::lead($buyer));
    }

    /** From a flight of Fly the Song: its video, or friends singing with it, leads; the other is said with the rest. */
    public function test_someone_who_came_from_a_flight_is_told_what_they_came_for(): void
    {
        $buyer = User::factory()->create();
        $welcome = app(PlusWelcome::class);
        app(Flags::class)->set('plus_teams', 'on', null, 'test');
        $this->assertSame([], array_intersect(['flights', 'flight_friends'], $welcome->items($buyer)), 'nothing of the game while it is closed');
        $this->assertNull($welcome->lineFor($buyer, 'video_flight'));

        app(Flags::class)->set('fly_song', 'on', null, 'test');
        app(Flags::class)->set('flight_shares', 'on', null, 'test');
        $items = $welcome->items($buyer);
        $this->assertSame(['flights', 'flight_friends'], array_slice($items, -2));

        foreach (['video_flight' => ['flights', 'Welcome to Plus: your flights as videos', 'Let friends sing with your flights, free for them.', 'A video of every flight in Fly the Song.'], 'flight_friends' => ['flight_friends', 'Welcome to Plus: sing with a friend', 'A video of every flight in Fly the Song.', 'Let friends sing with your flights, free for them.']] as $moment => [$lead, $subject, $also, $said]) {
            CheckoutSession::factory()->create(['user_id' => $buyer->id, 'moment' => $moment, 'completed_at' => now()->addMinutes($moment === 'video_flight' ? 0 : 1)]);
            $this->assertSame($lead, PlusWelcome::lead($buyer));
            $mail = (new PlusWelcomeMail('Ana', $items, ['storage' => '50 GB', 'minutes' => 60], $lead))->to('ana@example.com');
            $mail->assertHasSubject($subject);
            $html = html_entity_decode((string) $mail->render(), ENT_QUOTES | ENT_HTML5);
            $this->assertStringContainsString($also, $html);
            $this->assertStringNotContainsString($said, $html, 'the lead, not said twice');
        }

        // Anyone else's email still starts where it did.
        (new PlusWelcomeMail('Ana', $items, ['storage' => '50 GB', 'minutes' => 60]))->to('ana@example.com')->assertHasSubject('Welcome to Plus: every part you like');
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
