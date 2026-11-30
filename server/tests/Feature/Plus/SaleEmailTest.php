<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Actions\Billing\BillingEvents;
use App\Enums\SecurityEventType;
use App\Models\CheckoutSession;
use App\Models\SecurityEvent;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** A Plus sale, to the admins (Hillel, 2026-11-30): once a sale, never a renewal, from what's already kept. */
final class SaleEmailTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_first_payment_tells_the_admins_who_what_where_from_and_their_use_once(): void
    {
        Notification::fake();
        config(['admin.admin_google_ids' => ['g-hillel'], 'billing.prices.year' => 'price_plus_year']);
        $admin = User::factory()->admin()->create(['google_id' => 'g-hillel', 'email' => 'hillel@example.com']);
        $buyer = User::factory()->create(['name' => 'Ana Ruiz', 'email' => 'ana@example.com', 'country' => 'IE', 'ref' => 'reddit-choir', 'heard_from' => 'My choir director', 'stripe_id' => 'cus_ana', 'created_at' => now()->subDays(12)]);
        SecurityEvent::factory()->create(['type' => SecurityEventType::SignUp, 'user_id' => $buyer->id, 'context' => ['method' => 'google', 'ref' => 'reddit-choir']]);
        (new CheckoutSession)->forceFill(['user_id' => $buyer->id, 'stripe_id' => 'cs_1', 'moment' => 'track', 'interval' => 'year', 'currency' => 'usd', 'trial' => true, 'completed_at' => now()])->save();
        $invoice = static fn (string $id, string $reason): array => ['id' => $id, 'amount_paid' => 3999, 'currency' => 'usd', 'billing_reason' => $reason, 'lines' => ['data' => [['price' => ['id' => 'price_plus_year']]]]];

        app(BillingEvents::class)->paid($buyer, $invoice('in_1', 'subscription_cycle'));
        // Stripe sending it again, and next year's renewal: nothing more.
        app(BillingEvents::class)->paid($buyer->fresh() ?? $buyer, $invoice('in_1', 'subscription_cycle'));
        app(BillingEvents::class)->paid($buyer->fresh() ?? $buyer, $invoice('in_2', 'subscription_cycle'));

        Notification::assertSentToTimes($admin, OpsAlert::class, 1);
        Notification::assertSentTo($admin, OpsAlert::class, function (OpsAlert $alert): bool {
            $cells = collect($alert->tables)->flatMap(static fn (array $t): array => $t['rows'])->mapWithKeys(static fn (array $r): array => [$r[0] => $r[1]]);

            return $alert->subject === 'Plus sale: Ana Ruiz (Plus yearly)'
                && $cells['Email'] === 'ana@example.com' && $cells['Signed up with'] === 'Google' && $cells['Paid'] === '$39.99'
                && $cells['Started with a trial'] === 'Yes' && $cells['Stripe'] === 'https://dashboard.stripe.com/customers/cus_ana'
                && $cells['Checkout from'] === 'track' && $cells['Signed up from (ref)'] === 'reddit-choir' && $cells['Heard about us from'] === 'My choir director'
                && $cells['Songs made'] === '0';
        });

        // A fresh subscription after one ended is a sale again.
        app(BillingEvents::class)->paid($buyer->fresh() ?? $buyer, $invoice('in_3', 'subscription_create'));
        Notification::assertSentToTimes($admin, OpsAlert::class, 2);
    }

    public function test_a_free_invoice_is_no_sale(): void
    {
        Notification::fake();
        config(['admin.admin_google_ids' => ['g-hillel']]);
        User::factory()->admin()->create(['google_id' => 'g-hillel']);
        $buyer = User::factory()->create();

        app(BillingEvents::class)->paid($buyer, ['id' => 'in_trial', 'amount_paid' => 0, 'currency' => 'usd', 'billing_reason' => 'subscription_create']);

        Notification::assertNothingSent();
        $this->assertNull($buyer->fresh()?->plus_paid_at);
    }
}
