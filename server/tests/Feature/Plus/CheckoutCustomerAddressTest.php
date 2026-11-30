<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\User;
use App\Services\Billing\StripeGateway;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Stripe\ApiRequestor;
use Stripe\HttpClient\ClientInterface;
use Stripe\HttpClient\CurlClient;
use Tests\TestCase;

/**
 * Sentry PHP-LARAVEL-9 (2026-11-30): with Stripe Tax on, Checkout for a customer with no saved address was refused, so
 * that customer could never pay. Every Checkout session the real gateway makes saves the entered address onto the
 * customer. Stripe's own HTTP client is swapped for one that records each request and answers it, so nothing leaves.
 */
final class CheckoutCustomerAddressTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Each request Stripe's client was asked to send, answered with a session or a customer.
     *
     * @var \ArrayObject<int, array{method: string, url: string, params: array<string, mixed>}>
     */
    private \ArrayObject $sent;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cashier.secret' => 'sk_test_recorded', 'cashier.key' => 'pk_test_recorded']);
        $this->sent = new \ArrayObject;
        ApiRequestor::setHttpClient(new class($this->sent) implements ClientInterface
        {
            /** @param  \ArrayObject<int, array{method: string, url: string, params: array<string, mixed>}>  $sent */
            public function __construct(private readonly \ArrayObject $sent) {}

            /**
             * @param  array<int|string, mixed>  $headers
             * @param  array<string, mixed>  $params
             * @return array{0: string, 1: int, 2: array<string, string>}
             */
            public function request($method, $absUrl, $headers, $params, $hasFile, $apiMode = 'v1', $maxNetworkRetries = null)
            {
                $this->sent->append(['method' => (string) $method, 'url' => (string) $absUrl, 'params' => $params]);
                $body = match (true) {
                    str_contains((string) $absUrl, '/checkout/sessions') => ['id' => 'cs_test_1', 'object' => 'checkout.session', 'url' => 'https://checkout.stripe.com/c/pay/cs_test_1'],
                    str_contains((string) $absUrl, '/subscriptions') => ['id' => 'sub_test_1', 'object' => 'subscription', 'status' => 'active', 'customer' => 'cus_test_1', 'latest_invoice' => null, 'trial_end' => null, 'ended_at' => null, 'current_period_end' => null,
                        'items' => ['object' => 'list', 'data' => [['id' => 'si_test_1', 'object' => 'subscription_item', 'quantity' => 1, 'price' => ['id' => 'price_choir_60', 'object' => 'price', 'product' => 'prod_choir']]]]],
                    default => ['id' => 'cus_test_1', 'object' => 'customer', 'address' => null],
                };

                return [(string) json_encode($body), 200, []];
            }
        });
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(CurlClient::instance());
        parent::tearDown();
    }

    /** @return array<string, mixed> the one Checkout session's parameters */
    private function checkoutSession(): array
    {
        $sessions = [];

        foreach ($this->sent as $request) {
            if ($request['method'] === 'post' && str_ends_with($request['url'], '/v1/checkout/sessions')) {
                $sessions[] = $request['params'];
            }
        }

        $this->assertCount(1, $sessions);

        return $sessions[0];
    }

    public function test_plus_checkout_saves_the_entered_address_onto_the_customer(): void
    {
        $user = User::factory()->create();

        $result = app(StripeGateway::class)->checkout($user, 'price_plus_year', 'usd', null, true, 'https://app.example.com/ok', 'https://app.example.com/no', ['user' => 'u1'], 'Renews yearly.');

        $this->assertSame('cs_test_1', $result['id']);
        $session = $this->checkoutSession();
        $this->assertSame(['address' => 'auto', 'name' => 'auto'], $session['customer_update'] ?? null);
        $this->assertSame('cus_test_1', $session['customer'] ?? null);
    }

    public function test_a_choir_plan_checkout_saves_the_entered_address_onto_the_customer(): void
    {
        $user = User::factory()->create();

        app(StripeGateway::class)->choirCheckout($user, 'choir_1', 'price_choir_25', 'usd', 'https://app.example.com/ok', 'https://app.example.com/no', ['group' => 'g1'], 'Renews yearly.');

        $this->assertSame(['address' => 'auto', 'name' => 'auto'], $this->checkoutSession()['customer_update'] ?? null);
    }

    public function test_an_invoiced_choir_plan_carries_its_type_so_the_webhooks_find_the_choir(): void
    {
        $user = User::factory()->create();

        app(StripeGateway::class)->choirInvoice($user, 'choir_7', 'price_choir_60', 'usd', 'office@choir.example.com', 'PO-1', 30, ['group' => 'g1', 'kind' => 'choir_plan', 'plan' => 'choir_60'], ['country' => 'US', 'postal_code' => '02139'], "St Paul's Church");

        $created = [];

        foreach ($this->sent as $request) {
            if ($request['method'] === 'post' && str_ends_with($request['url'], '/v1/subscriptions')) {
                $created[] = $request['params'];
            }
        }

        $this->assertCount(1, $created);
        $metadata = (array) ($created[0]['metadata'] ?? []);
        $this->assertSame(['choir_7', 'choir_7', 'office@choir.example.com', "St Paul's Church"], [$metadata['type'] ?? null, $metadata['name'] ?? null, $metadata['billing_email'] ?? null, $metadata['organisation'] ?? null]);
        $this->assertSame('send_invoice', $created[0]['collection_method'] ?? null);
    }
}
