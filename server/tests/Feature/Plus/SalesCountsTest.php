<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Actions\Billing\BillingEvents;
use App\Actions\Billing\StartCheckout;
use App\Models\CheckoutSession;
use App\Models\SchoolTeacher;
use App\Models\User;
use App\Support\Admin\SalesCounts;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Stripe\Exception\ApiConnectionException;
use Stripe\Exception\InvalidRequestException;
use Tests\Support\Plus;
use Tests\TestCase;

/**
 * Whether anyone looks at the price, and whether anyone fails to pay (Hillel's sales review, 2026-12-07): a Checkout that
 * fails at Stripe, the Plus page by where from, and where a sale began, in anonymous daily counts.
 */
final class SalesCountsTest extends TestCase
{
    use Plus;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        Notification::fake();
        $this->fakeStripe();
        config(['counts.enabled' => true, 'billing.trial_days' => 0, 'billing.choir.class_price' => 'price_school', 'billing.choir.plans.choir_25.price' => 'price_choir_25', 'billing.choir.plans.choir_60.price' => 'price_choir_60']);
    }

    /** @return array<string, int> */
    private function counts(string $prefix): array
    {
        return DB::table('usage_counts')->where('kind', 'like', $prefix.'%')->groupBy('kind')->orderBy('kind')->selectRaw('kind, sum(count) as total')->pluck('total', 'kind')->map(static fn (mixed $n): int => (int) $n)->all();
    }

    public function test_a_checkout_that_fails_at_stripe_is_counted_by_what_was_bought_and_still_reported(): void
    {
        config(['limits.checkout.account.max' => 1000]);
        Exceptions::fake();
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        app(Flags::class)->set('schools', 'on', null, 'test');
        app(Flags::class)->set('class_license', 'on', null, 'test');
        $user = User::factory()->create(['email_verified_at' => now(), 'birth_year' => 1980, 'birth_month' => 1, 'adult_confirmed_at' => now()]);
        SchoolTeacher::query()->create(['user_id' => $user->id, 'seat_allowance' => SchoolTeacher::TRY_ALLOWANCE])->forceFill(['approved_at' => now()])->save();
        $this->actingAs($this->fresh($user));
        $plan = '/api/groups/'.$this->postJson('/api/groups', ['name' => 'Thursday Singers', 'adult' => true])->assertCreated()->json('data.id').'/plan/';
        $buy = ['currency' => 'usd', 'startNowConsent' => true];

        // Stripe refuses it.
        $this->stripe->fails = new InvalidRequestException('No address.');
        $this->postJson('/api/billing/checkout', [...$buy, 'interval' => 'year'])->assertServerError();
        $this->postJson('/api/school/licenses/checkout', $buy)->assertServerError();
        // And can't be reached.
        $this->stripe->fails = new ApiConnectionException('Timed out.');
        $this->postJson('/api/billing/checkout', [...$buy, 'interval' => 'month'])->assertServerError();
        $this->postJson($plan.'checkout', [...$buy, 'plan' => 'choir_60'])->assertServerError();
        $this->assertSame(['checkout_failed:choir_60' => 1, 'checkout_failed:plus' => 2, 'checkout_failed:school_class' => 1], $this->counts('checkout'));
        Exceptions::assertReported(InvalidRequestException::class);
        Exceptions::assertReported(ApiConnectionException::class);
        $this->assertSame([''], DB::table('usage_counts')->where('kind', 'like', 'checkout%')->distinct()->pluck('country')->all());

        // Any other fault isn't Stripe's.
        $this->stripe->fails = new \RuntimeException('Ours.');
        $this->postJson('/api/billing/checkout', [...$buy, 'interval' => 'year'])->assertServerError();
        $this->assertSame(4, array_sum($this->counts('checkout')));

        // Once it answers, started as ever.
        $this->stripe->fails = null;
        $this->postJson('/api/billing/checkout', [...$buy, 'interval' => 'year'])->assertCreated();
        $this->assertSame(['checkout_started:plus' => 1], $this->counts('checkout_started'));
    }

    public function test_the_plus_page_is_counted_by_where_from_and_nothing_else(): void
    {
        $send = static fn (string ...$kinds): array => ['events' => array_map(static fn (string $kind): array => ['kind' => $kind], $kinds), 'signedIn' => false];
        $this->postJson('/api/counts', $send('plus_page_shown:track', 'plus_page_shown:pricing-table', 'plus_page_shown:direct', 'plus_page_shown:other', 'checkout_open:blocked', 'checkout_open:link'))->assertNoContent();
        $this->postJson('/api/counts', $send('plus_page_shown', 'plus_page_shown:ana', 'plus_page_shown:', 'checkout_open:ana', 'checkout_failed:plus'))->assertNoContent();

        $this->assertSame(['plus_page_shown:direct', 'plus_page_shown:other', 'plus_page_shown:pricing-table', 'plus_page_shown:track'], array_keys($this->counts('plus_page')));
        $this->assertSame(['checkout_open:blocked' => 1, 'checkout_open:link' => 1], $this->counts('checkout'));
    }

    public function test_every_moment_is_kept_and_an_unknown_one_goes_through_as_other(): void
    {
        config(['limits.checkout.account.max' => 1000]);
        $this->actingAs($this->member());
        $moment = function (mixed $sent): string {
            $this->postJson('/api/billing/checkout', ['interval' => 'year', 'currency' => 'usd', 'moment' => $sent])->assertCreated();

            return (string) CheckoutSession::query()->latest('id')->value('moment');
        };

        foreach (['track', 'pack', 'away', 'landing', 'pricing', 'pricing-table', 'direct', 'settings'] as $known) {
            $this->assertContains($known, StartCheckout::MOMENTS);
            $this->assertSame($known, $moment($known));
        }

        foreach (['something_new', str_repeat('x', 400), ['a' => 'b'], 7, true, null] as $unknown) {
            $this->assertSame('other', $moment($unknown));
        }

        // Every one fits its column and its count's.
        foreach (StartCheckout::MOMENTS as $each) {
            $this->assertLessThanOrEqual(24, strlen($each));
            $this->assertContains('plus_page_shown:'.$each, (array) config('counts.kinds'));
        }
    }

    public function test_a_plus_checkout_is_counted_by_what_led_to_it_as_it_starts_and_once_as_its_paid(): void
    {
        $buyer = $this->member();
        $this->actingAs($buyer);
        $this->postJson('/api/billing/checkout', ['interval' => 'year', 'currency' => 'usd', 'moment' => 'video_flight'])->assertCreated();
        $this->assertSame(['checkout_from:video_flight' => 1], $this->counts('checkout_from'));
        $this->assertSame([], $this->counts('plus_bought'));

        // Paid: once, though Stripe says so twice, with no country and nothing else kept.
        $id = (string) CheckoutSession::query()->where('user_id', $buyer->id)->value('stripe_id');
        app(BillingEvents::class)->checkoutCompleted($id, 'US');
        app(BillingEvents::class)->checkoutCompleted($id, 'US');
        $this->assertSame(['plus_bought:video_flight' => 1], $this->counts('plus_bought'));
        $this->assertSame([''], DB::table('usage_counts')->where('kind', 'like', 'plus_bought%')->distinct()->pluck('country')->all());

        // A trial's start isn't a sale, one that isn't ours is nothing, and an older app's moment is other.
        CheckoutSession::factory()->create(['stripe_id' => 'cs_trial', 'moment' => 'stems', 'trial' => true, 'completed_at' => null]);
        CheckoutSession::factory()->create(['stripe_id' => 'cs_old', 'moment' => 'plus_song', 'trial' => false, 'completed_at' => null]);
        foreach (['cs_trial', 'cs_none', 'cs_old'] as $told) {
            app(BillingEvents::class)->checkoutCompleted($told);
        }
        $this->assertSame(['plus_bought:other' => 1, 'plus_bought:video_flight' => 1], $this->counts('plus_bought'));

        $this->assertSame([['from' => 'video_flight', 'started' => 1, 'paid' => 1], ['from' => 'other', 'started' => 0, 'paid' => 1]], app(SalesCounts::class)->withReasons(now()->subDays(2)->toDateString())['byReason']);
    }

    /** The browser can't send either: only the server counts them. */
    public function test_the_app_cannot_count_a_sale(): void
    {
        $this->postJson('/api/counts', ['events' => [['kind' => 'plus_bought:video_flight'], ['kind' => 'checkout_from:video_flight']], 'signedIn' => true])->assertNoContent();
        $this->assertSame([], [...$this->counts('plus_bought'), ...$this->counts('checkout_from')]);
    }

    public function test_admin_shows_the_way_to_a_sale(): void
    {
        $row = static fn (string $kind, int $n, int $ago = 0): array => ['day' => now()->subDays($ago)->toDateString(), 'kind' => $kind, 'audience' => 'account', 'country' => '', 'variant' => '', 'source' => '', 'count' => $n];
        DB::table('usage_counts')->insert([$row('sv_pricing', 8, 2), $row('sv_pricing', 90, 45), $row('sv_directors', 3, 2), $row('plus_page_shown:direct', 1, 2), $row('plus_page_shown:track', 4, 2), $row('plus_sheet_shown', 6, 2), $row('plus_sheet_tap', 2, 2), $row('checkout_started:plus', 3, 2), $row('checkout_refused:plus', 1, 2), $row('checkout_refused:consent', 1, 2), $row('checkout_failed:choir_25', 2, 2), $row('checkout_open:blocked', 1, 2)]);
        $this->actingAsAdmin();

        $revenue = $this->getJson('/api/admin/revenue');
        $this->assertMatchesContract($revenue, 'admin.revenue.show', 200);
        $revenue->assertJsonPath('data.sales', [
            'pages' => ['pricing' => 8, 'directors' => 3],
            'plusPage' => [['from' => 'track', 'count' => 4], ['from' => 'direct', 'count' => 1]],
            'sheet' => ['shown' => 6, 'tapped' => 2],
            'checkouts' => [
                ['kind' => 'plus', 'started' => 3, 'refused' => 1, 'failed' => 0],
                ['kind' => 'choir_25', 'started' => 0, 'refused' => 0, 'failed' => 2],
                ['kind' => 'choir_60', 'started' => 0, 'refused' => 0, 'failed' => 0],
                ['kind' => 'school_class', 'started' => 0, 'refused' => 0, 'failed' => 0],
            ],
            'refusals' => [['reason' => 'consent', 'count' => 1]],
            'stripeWindow' => ['blocked' => 1, 'link' => 0],
        ]);
    }
}
