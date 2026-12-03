<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Support\Flags;
use App\Support\Ops\Check;
use App\Support\Ops\ChoirPrices;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Stripe\ApiRequestor;
use Stripe\HttpClient\ClientInterface;
use Stripe\HttpClient\CurlClient;
use Tests\TestCase;

/** The doctor's choir price check (docs/choir-plans-go-live.md): reads Stripe, names the plan and the field. */
final class ChoirPricesTest extends TestCase
{
    use RefreshDatabase;

    /** @var \ArrayObject<int, array{method: string, url: string}> */
    private \ArrayObject $sent;

    /** @var \ArrayObject<string, array<string, mixed>> */
    private \ArrayObject $prices;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cashier.secret' => 'sk_test_recorded', 'billing.choir.plans.choir_25.price' => 'price_25', 'billing.choir.plans.choir_60.price' => 'price_60', 'billing.choir.founding.price' => 'price_founding', 'billing.choir.class_price' => 'price_school']);
        $this->sent = new \ArrayObject;
        $this->prices = new \ArrayObject;
        // The class licence's price as config says (docs/class-license-plan.md), in every case below unless one says otherwise.
        $this->prices['price_school'] = self::price('price_school', 9900, ['unit_amount' => 9900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 8900, 'tax_behavior' => 'inclusive']);
        ApiRequestor::setHttpClient(new class($this->sent, $this->prices) implements ClientInterface
        {
            /**
             * @param  \ArrayObject<int, array{method: string, url: string}>  $sent
             * @param  \ArrayObject<string, array<string, mixed>>  $prices
             */
            public function __construct(private readonly \ArrayObject $sent, private readonly \ArrayObject $prices) {}

            /**
             * @param  array<int|string, mixed>  $headers
             * @param  array<string, mixed>  $params
             * @return array{0: string, 1: int, 2: array<string, string>}
             */
            public function request($method, $absUrl, $headers, $params, $hasFile, $apiMode = 'v1', $maxNetworkRetries = null)
            {
                $this->sent->append(['method' => (string) $method, 'url' => (string) $absUrl]);
                $id = basename((string) parse_url((string) $absUrl, PHP_URL_PATH));

                return isset($this->prices[$id])
                    ? [(string) json_encode($this->prices[$id]), 200, []]
                    : [(string) json_encode(['error' => ['type' => 'invalid_request_error', 'message' => "No such price: '{$id}'"]]), 404, []];
            }
        });
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(CurlClient::instance());
        parent::tearDown();
    }

    /**
     * @param  array{unit_amount: int, tax_behavior: string}|null  $eur
     * @param  array{unit_amount: int, tax_behavior: string}|null  $gbp
     * @return array<string, mixed>
     */
    private static function price(string $id, int $usd, ?array $eur, ?array $gbp, string $interval = 'year'): array
    {
        return ['id' => $id, 'object' => 'price', 'active' => true, 'currency' => 'usd', 'unit_amount' => $usd, 'tax_behavior' => 'exclusive', 'recurring' => ['interval' => $interval],
            'currency_options' => array_filter(['usd' => ['unit_amount' => $usd, 'tax_behavior' => 'exclusive'], 'eur' => $eur, 'gbp' => $gbp])];
    }

    public function test_both_prices_as_config_says_pass_and_it_only_reads(): void
    {
        $this->prices['price_25'] = self::price('price_25', 14900, ['unit_amount' => 14900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 12900, 'tax_behavior' => 'inclusive']);
        $this->prices['price_60'] = self::price('price_60', 24900, ['unit_amount' => 24900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 21900, 'tax_behavior' => 'inclusive']);
        $this->prices['price_founding'] = self::founding();

        $check = app(ChoirPrices::class)->check();

        $this->assertSame(Check::PASS, $check->status, $check->message);
        $this->assertSame(['get', 'get', 'get', 'get'], array_column($this->sent->getArrayCopy(), 'method'));
    }

    public function test_the_class_licence_price_unset_passes_while_its_switch_is_off(): void
    {
        $this->prices['price_25'] = self::price('price_25', 14900, ['unit_amount' => 14900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 12900, 'tax_behavior' => 'inclusive']);
        $this->prices['price_60'] = self::price('price_60', 24900, ['unit_amount' => 24900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 21900, 'tax_behavior' => 'inclusive']);
        $this->prices['price_founding'] = self::founding();
        config(['billing.choir.class_price' => '']);

        // The readiness email Hillel got (2026-12-03): class_license off, its price unset, so nothing to warn about.
        $off = app(ChoirPrices::class)->check();
        $this->assertSame([Check::PASS, 'Choir 25, Choir 60 and the founding season match config: amounts in USD, EUR and GBP, how often, and their tax behaviour. Not set: school_class, not needed while class_license is off.'],
            [$off->status, $off->message]);

        // Another price unset still warns, naming only that one.
        config(['billing.choir.founding.price' => '']);
        $founding = app(ChoirPrices::class)->check();
        $this->assertSame([Check::WARN, 'Not set: founding. The founding season\'s invoice stays hidden in Admin until STRIPE_PRICE_FOUNDING is set. Not set: school_class, not needed while class_license is off.', 'Set STRIPE_PRICE_FOUNDING (docs/choir-plans-go-live.md).'],
            [$founding->status, $founding->message, $founding->fix]);
    }

    public function test_the_class_licence_price_unset_warns_while_its_switch_is_on_and_a_wrong_one_names_it(): void
    {
        $this->prices['price_25'] = self::price('price_25', 14900, ['unit_amount' => 14900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 12900, 'tax_behavior' => 'inclusive']);
        $this->prices['price_60'] = self::price('price_60', 24900, ['unit_amount' => 24900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 21900, 'tax_behavior' => 'inclusive']);
        $this->prices['price_founding'] = self::founding();
        app(Flags::class)->set('schools', 'on', null, 'test');
        app(Flags::class)->set('class_license', 'on', null, 'test');

        config(['billing.choir.class_price' => '']);
        $unset = app(ChoirPrices::class)->check();
        $this->assertSame([Check::WARN, 'Not set: school_class. Teachers can\'t buy a class licence (and class_license shouldn\'t go on) until STRIPE_PRICE_SCHOOL_CLASS is set.', 'Set STRIPE_PRICE_SCHOOL_CLASS (docs/choir-plans-go-live.md).'],
            [$unset->status, $unset->message, $unset->fix]);

        config(['billing.choir.class_price' => 'price_school']);
        $this->prices['price_school'] = self::price('price_school', 9900, ['unit_amount' => 9900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 9900, 'tax_behavior' => 'inclusive']);
        $this->assertSame('school_class: GBP option 8900 expected, it is 9900.', app(ChoirPrices::class)->check()->message);
    }

    public function test_a_wrong_price_names_the_plan_and_the_field_and_never_a_key(): void
    {
        $this->prices['price_25'] = self::price('price_25', 15900, ['unit_amount' => 14900, 'tax_behavior' => 'exclusive'], ['unit_amount' => 12900, 'tax_behavior' => 'inclusive'], 'month');
        $this->prices['price_60'] = self::price('price_60', 24900, ['unit_amount' => 24900, 'tax_behavior' => 'inclusive'], null);
        // The founding season's made yearly by mistake, its pounds wrong.
        $this->prices['price_founding'] = [...self::founding(), 'type' => 'recurring', 'currency_options' => [...self::founding()['currency_options'], 'gbp' => ['unit_amount' => 9900, 'tax_behavior' => 'inclusive']]];

        $check = app(ChoirPrices::class)->check();

        $this->assertSame(Check::FAIL, $check->status);
        $this->assertSame('choir_25: not yearly; choir_25: USD 14900 expected, it is 15900; choir_25: EUR tax behaviour inclusive expected; choir_60: GBP option 21900 expected, none set; founding: not one-time; founding: GBP option 8900 expected, it is 9900.', $check->message);
        $this->assertStringNotContainsString('sk_test', $check->message.$check->fix);
    }

    public function test_a_missing_price_or_none_set_says_so(): void
    {
        $this->prices['price_25'] = self::price('price_25', 14900, ['unit_amount' => 14900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 12900, 'tax_behavior' => 'inclusive']);
        $this->prices['price_founding'] = self::founding();
        $this->assertSame('choir_60: Stripe can\'t find its price.', app(ChoirPrices::class)->check()->message);

        config(['billing.choir.plans.choir_60.price' => '', 'billing.choir.founding.price' => '']);
        $unset = app(ChoirPrices::class)->check();
        $this->assertSame([Check::WARN, 'Not set: choir_60, founding. Directors can\'t choose Choir 60 (and choir_seats shouldn\'t go on) until STRIPE_PRICE_CHOIR_60 is set. The founding season\'s invoice stays hidden in Admin until STRIPE_PRICE_FOUNDING is set.',
            'Set STRIPE_PRICE_CHOIR_60 and STRIPE_PRICE_FOUNDING (docs/choir-plans-go-live.md).'], [$unset->status, $unset->message, $unset->fix]);

        // Only the founding price missing (the alert Hillel got, 2026-12-01): it names that alone, never the choir plans,
        // and the prices that are set are still checked against Stripe.
        $this->prices['price_60'] = self::price('price_60', 24900, ['unit_amount' => 24900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 21900, 'tax_behavior' => 'inclusive']);
        config(['billing.choir.plans.choir_60.price' => 'price_60']);
        $founding = app(ChoirPrices::class)->check();
        $this->assertSame([Check::WARN, 'Not set: founding. The founding season\'s invoice stays hidden in Admin until STRIPE_PRICE_FOUNDING is set.', 'Set STRIPE_PRICE_FOUNDING (docs/choir-plans-go-live.md).'],
            [$founding->status, $founding->message, $founding->fix]);
        $this->prices['price_60'] = self::price('price_60', 25900, ['unit_amount' => 24900, 'tax_behavior' => 'inclusive'], ['unit_amount' => 21900, 'tax_behavior' => 'inclusive']);
        $this->assertSame([Check::FAIL, 'choir_60: USD 24900 expected, it is 25900. Not set: founding. The founding season\'s invoice stays hidden in Admin until STRIPE_PRICE_FOUNDING is set.'],
            [app(ChoirPrices::class)->check()->status, app(ChoirPrices::class)->check()->message]);
    }

    /** @return array<string, mixed> the founding season's one-time price, as config says */
    private static function founding(): array
    {
        return ['id' => 'price_founding', 'object' => 'price', 'active' => true, 'type' => 'one_time', 'currency' => 'usd', 'unit_amount' => 9900, 'tax_behavior' => 'exclusive', 'recurring' => null,
            'currency_options' => ['usd' => ['unit_amount' => 9900, 'tax_behavior' => 'exclusive'], 'eur' => ['unit_amount' => 9900, 'tax_behavior' => 'inclusive'], 'gbp' => ['unit_amount' => 8900, 'tax_behavior' => 'inclusive']]];
    }
}
