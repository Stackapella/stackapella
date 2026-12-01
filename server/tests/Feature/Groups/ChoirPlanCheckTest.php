<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Models\Group;
use App\Models\User;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Stripe\ApiRequestor;
use Stripe\HttpClient\ClientInterface;
use Stripe\HttpClient\CurlClient;
use Tests\TestCase;

/** The read-only prod check after a real choir purchase (ai-voice, 2026-12-01): states and deliveries, nobody named. */
final class ChoirPlanCheckTest extends TestCase
{
    use RefreshDatabase;

    /** @var \ArrayObject<int, string> */
    private \ArrayObject $methods;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cashier.secret' => 'sk_test_recorded', 'billing.choir.plans.choir_25.price' => 'price_choir_25']);
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $this->methods = new \ArrayObject;
        ApiRequestor::setHttpClient(new class($this->methods) implements ClientInterface
        {
            /** @param \ArrayObject<int, string> $methods */
            public function __construct(private readonly \ArrayObject $methods) {}

            /**
             * @param  array<int|string, mixed>  $headers
             * @param  array<string, mixed>  $params
             * @return array{0: string, 1: int, 2: array<string, string>}
             */
            public function request($method, $absUrl, $headers, $params, $hasFile, $apiMode = 'v1', $maxNetworkRetries = null)
            {
                $this->methods->append((string) $method);
                $path = (string) parse_url((string) $absUrl, PHP_URL_PATH);
                $body = str_starts_with($path, '/v1/subscriptions/')
                    ? ['id' => 'sub_check_1', 'object' => 'subscription', 'status' => 'trialing', 'collection_method' => 'charge_automatically', 'cancel_at_period_end' => false,
                        'items' => ['object' => 'list', 'data' => [['id' => 'si_1', 'object' => 'subscription_item', 'current_period_end' => 1798675200]]],
                        'latest_invoice' => ['id' => 'in_zero', 'object' => 'invoice', 'status' => 'paid', 'amount_due' => 0, 'amount_paid' => 0, 'currency' => 'usd']]
                    : ['object' => 'list', 'has_more' => false, 'url' => '/v1/events', 'data' => [
                        ['id' => 'evt_1', 'object' => 'event', 'type' => 'customer.subscription.created', 'created' => 1796083200, 'pending_webhooks' => 0, 'data' => ['object' => ['id' => 'sub_check_1', 'object' => 'subscription', 'customer' => 'cus_secret_ana']]],
                        ['id' => 'evt_2', 'object' => 'event', 'type' => 'invoice.paid', 'created' => 1796083300, 'pending_webhooks' => 1, 'data' => ['object' => ['id' => 'in_zero', 'object' => 'invoice', 'customer' => 'cus_secret_ana']]],
                        ['id' => 'evt_3', 'object' => 'event', 'type' => 'invoice.paid', 'created' => 1796083400, 'pending_webhooks' => 0, 'data' => ['object' => ['id' => 'in_someone_else', 'object' => 'invoice', 'customer' => 'cus_other']]],
                    ]];

                return [(string) json_encode($body), 200, []];
            }
        });
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(CurlClient::instance());
        parent::tearDown();
    }

    public function test_it_prints_the_plan_stripe_and_emails_and_names_nobody(): void
    {
        $director = User::factory()->create(['name' => 'Ana Ruiz', 'email' => 'ana@example.com', 'stripe_id' => 'cus_secret_ana']);
        $group = Group::factory()->create(['director_id' => $director->id, 'name' => "St Paul's Singers"]);
        $director->subscriptions()->create(['type' => 'choir_'.$group->id, 'stripe_id' => 'sub_check_1', 'stripe_status' => 'trialing', 'stripe_price' => 'price_choir_25', 'quantity' => 1, 'trial_ends_at' => now()->addDays(20)]);
        Cache::put('choir-sale:card:sub_check_1', true, now()->addDay());

        $this->assertSame(0, Artisan::call('app:choir-plans:check', ['group' => (string) $group->id]));
        $out = Artisan::output();

        foreach (['Group '.$group->id, 'active', 'choir_25', 'trialing', 'customer.subscription.created', 'delivered', '1 endpoint(s) pending', 'in_zero', 'sale: chosen by card (admins)'] as $seen) {
            $this->assertStringContainsString($seen, $out);
        }

        // Another customer's events aren't its; nobody is named; and it only reads.
        $this->assertStringNotContainsString('in_someone_else', $out);

        foreach (['Ana Ruiz', 'ana@example.com', 'cus_secret_ana', "St Paul's Singers"] as $never) {
            $this->assertStringNotContainsString($never, $out);
        }

        $this->assertSame(['get'], array_values(array_unique($this->methods->getArrayCopy())));
        $this->assertSame(1, Artisan::call('app:choir-plans:check', ['group' => '999999']));
    }
}
