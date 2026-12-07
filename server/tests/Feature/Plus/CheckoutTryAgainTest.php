<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\CheckoutSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\Support\Plus;
use Tests\TestCase;

/**
 * "Confirming your payment" is said only while a payment is being confirmed (ai-voice, 2026-12-07): someone who went back
 * from Stripe, or never got there, sees the price and can try again at once, and nobody is ever charged twice.
 */
final class CheckoutTryAgainTest extends TestCase
{
    use Plus;
    use RefreshDatabase;

    private const BODY = ['interval' => 'year', 'currency' => 'usd', 'moment' => 'track'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeStripe();
        Mail::fake();
        // As live: no trial.
        config(['billing.trial_days' => 0]);
    }

    public function test_an_unpaid_checkout_is_not_pending_and_can_be_tried_again_at_once(): void
    {
        $this->actingAs($this->member());
        $this->postJson('/api/billing/checkout', self::BODY)->assertCreated();

        $this->getJson('/api/billing')->assertOk()->assertJsonPath('data.status', 'none');

        $this->postJson('/api/billing/checkout', self::BODY)->assertCreated();
        $this->assertSame(['cs_test_1'], $this->stripe->closed, 'The first is closed, so only one can be paid.');
    }

    public function test_a_paid_checkout_is_pending_until_its_subscription_comes_and_is_never_sold_twice(): void
    {
        $user = $this->member();
        $this->actingAs($user);
        $this->postJson('/api/billing/checkout', self::BODY)->assertCreated();

        // Stripe says it's paid; the subscription's own event isn't here yet.
        $this->stripeEvent('checkout.session.completed', ['id' => 'cs_test_1'])->assertOk();
        $this->getJson('/api/billing')->assertJsonPath('data.status', 'pending');
        $this->assertMatchesContract($this->postJson('/api/billing/checkout', self::BODY), 'billing.checkout', 409);

        // Half an hour on it's no longer said, and still not sold again.
        $this->travel(31)->minutes();
        $this->getJson('/api/billing')->assertJsonPath('data.status', 'none');
        $this->postJson('/api/billing/checkout', self::BODY)->assertStatus(409)->assertJsonPath('code', 'checkout_pending');
        $this->assertCount(1, $this->stripe->checkouts);

        $this->subscribe($this->fresh($user));
        $this->actingAs($this->fresh($user));
        $this->getJson('/api/billing')->assertJsonPath('data.status', 'active');
    }

    public function test_a_payment_stripe_tells_of_only_when_asked_is_pending_from_then(): void
    {
        $this->actingAs($this->member());
        $this->postJson('/api/billing/checkout', self::BODY)->assertCreated();

        // Paid, with no webhook here yet: trying again finds it.
        $this->stripe->sessions['cs_test_1'] = 'complete';
        $this->postJson('/api/billing/checkout', self::BODY)->assertStatus(409)->assertJsonPath('code', 'checkout_pending');
        $this->getJson('/api/billing')->assertJsonPath('data.status', 'pending');
        $this->postJson('/api/billing/checkout', self::BODY)->assertStatus(409);
        $this->assertCount(1, $this->stripe->checkouts);
    }

    public function test_going_back_keeps_where_it_began(): void
    {
        $this->actingAs($this->member());
        $this->postJson('/api/billing/checkout', self::BODY)->assertCreated();

        $this->assertStringEndsWith('/settings/plus?checkout=cancelled&from=track', $this->stripe->checkouts[0]['cancelUrl']);
        $this->assertSame('track', CheckoutSession::query()->value('moment'));
    }
}
