<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Models\Group;
use App\Models\SchoolLicense;
use App\Models\SchoolTeacher;
use App\Models\User;
use App\Support\Flags;
use App\Support\Ids;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Tests\Support\Plus;
use Tests\TestCase;

/**
 * A choir's plan is never paid for twice (ai-voice, 2026-12-07): a second Checkout, or an invoice, closes the one still
 * open at Stripe, and waits for one just paid, as Plus's does. A class licence's closes the one left open too, but each
 * licence is its own, so a second bought on purpose goes through.
 */
final class ChoirCheckoutOnceTest extends TestCase
{
    use Plus;
    use RefreshDatabase;

    private const CARD = ['plan' => 'choir_25', 'currency' => 'usd', 'startNowConsent' => true];

    private const INVOICE = [...self::CARD, 'billingEmail' => 'office@example.org', 'billingAddress' => ['country' => 'GB']];

    private const LICENCE = ['currency' => 'usd', 'startNowConsent' => true];

    private User $director;

    private Group $group;

    private string $plan;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        Notification::fake();
        $this->fakeStripe();
        config(['limits.checkout.account.max' => 1000, 'billing.choir.class_price' => 'price_school', 'billing.choir.plans.choir_25.price' => 'price_choir_25', 'billing.choir.plans.choir_60.price' => 'price_choir_60']);

        foreach (['choir_seats', 'schools', 'class_license'] as $flag) {
            app(Flags::class)->set($flag, 'on', null, 'test');
        }

        $this->director = User::factory()->create(['email_verified_at' => now(), 'birth_year' => 1980, 'birth_month' => 1, 'adult_confirmed_at' => now()]);
        SchoolTeacher::query()->create(['user_id' => $this->director->id, 'seat_allowance' => SchoolTeacher::TRY_ALLOWANCE])->forceFill(['approved_at' => now()])->save();
        $this->actingAs($this->fresh($this->director));
        $id = (string) $this->postJson('/api/groups', ['name' => 'Thursday Singers', 'adult' => true])->assertCreated()->json('data.id');
        $this->group = Group::query()->findOrFail(Ids::decode($id));
        $this->plan = '/api/groups/'.$id.'/plan/';
    }

    private function planStarts(string $status = 'active'): void
    {
        $director = $this->fresh($this->director);
        $this->stripeEvent('customer.subscription.created', [
            'id' => 'sub_choir_1', 'customer' => $director->stripe_id, 'status' => $status, 'currency' => 'usd', 'collection_method' => 'charge_automatically',
            'metadata' => ['type' => 'choir_'.$this->group->id, 'name' => 'choir_'.$this->group->id, 'kind' => 'choir_plan'],
            'items' => ['data' => [['id' => 'si_choir_1', 'quantity' => 1, 'current_period_end' => now()->addYear()->getTimestamp(), 'price' => ['id' => 'price_choir_25', 'product' => 'prod_choir']]]],
        ])->assertOk();
    }

    public function test_a_second_checkout_closes_the_first_whichever_plan(): void
    {
        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
        $this->postJson($this->plan.'checkout', [...self::CARD, 'plan' => 'choir_60'])->assertCreated();
        $this->assertSame(['cs_choir_1'], $this->stripe->closed);

        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
        $this->assertSame(['cs_choir_1', 'cs_choir_2'], $this->stripe->closed);

        // A day on it has closed itself.
        $this->travel(25)->hours();
        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
        $this->assertCount(2, $this->stripe->closed);
    }

    public function test_one_just_paid_waits_for_its_plan(): void
    {
        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
        $this->stripe->sessions['cs_choir_1'] = 'complete';

        foreach (['checkout' => self::CARD, 'invoice' => self::INVOICE] as $how => $body) {
            $refused = $this->postJson($this->plan.$how, $body);
            $this->assertMatchesContract($refused, 'groups.plan.'.$how, 409);
            $refused->assertJsonPath('code', 'checkout_pending');
        }
        $this->assertCount(1, $this->stripe->choirCheckouts);
        $this->assertSame([], $this->stripe->choirInvoices);

        $this->planStarts();
        $this->postJson($this->plan.'checkout', self::CARD)->assertStatus(409)->assertJsonPath('code', 'plan_active');

        // A plan that came and ended the same day can be bought again.
        $this->fresh($this->director)->subscriptions()->update(['stripe_status' => 'canceled', 'ends_at' => now()->subMinute()]);
        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
    }

    public function test_an_invoice_closes_a_card_checkout_left_open(): void
    {
        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
        $this->postJson($this->plan.'invoice', self::INVOICE)->assertOk();

        $this->assertSame(['cs_choir_1'], $this->stripe->closed);
        $this->assertCount(1, $this->stripe->choirInvoices);
    }

    public function test_one_at_a_time_for_each_choir(): void
    {
        config(['billing.choir.buy_wait_seconds' => 0]);
        $lock = Cache::lock('choir-plan-buy:'.$this->group->id, 60);
        $this->assertTrue($lock->get());
        $this->postJson($this->plan.'checkout', self::CARD)->assertStatus(409)->assertJsonPath('code', 'checkout_pending');
        $this->assertSame([], $this->stripe->choirCheckouts);

        $lock->release();
        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
        // Another choir of theirs is its own.
        $other = (string) $this->postJson('/api/groups', ['name' => 'Sunday Singers', 'adult' => true])->assertCreated()->json('data.id');
        $this->postJson('/api/groups/'.$other.'/plan/checkout', self::CARD)->assertCreated();
        $this->assertSame([], $this->stripe->closed);
    }

    public function test_a_licence_closes_the_one_left_unpaid_and_two_on_purpose_both_go_through(): void
    {
        // The same one tried twice: only the second can be paid.
        $this->postJson('/api/school/licenses/checkout', self::LICENCE)->assertCreated();
        $this->postJson('/api/school/licenses/checkout', self::LICENCE)->assertCreated();
        $this->assertSame(['cs_choir_1'], $this->stripe->closed);

        // Paid, and another bought at once, before Stripe's word of the first is here.
        $this->stripe->sessions['cs_choir_2'] = 'complete';
        $this->postJson('/api/school/licenses/checkout', self::LICENCE)->assertCreated();
        $this->stripe->sessions['cs_choir_3'] = 'complete';
        $this->postJson('/api/school/licenses/invoice', [...self::LICENCE, 'billingEmail' => 'office@example.org', 'billingAddress' => ['country' => 'GB']])->assertCreated();
        $this->assertSame(['cs_choir_1', 'cs_choir_2', 'cs_choir_3'], $this->stripe->closed, 'Each is asked about once.');
        $this->assertCount(3, $this->stripe->choirCheckouts);
        $this->assertCount(1, $this->stripe->choirInvoices);
        $this->assertSame(4, SchoolLicense::query()->distinct()->count('id'));

        // A choir plan and a licence never close each other's.
        $this->postJson('/api/school/licenses/checkout', self::LICENCE)->assertCreated();
        $this->postJson($this->plan.'checkout', self::CARD)->assertCreated();
        $this->assertCount(3, $this->stripe->closed);
    }
}
