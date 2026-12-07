<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Models\User;
use App\Services\Billing\BillingGateway;
use Carbon\CarbonInterface;
use Laravel\Cashier\Subscription;
use Throwable;

/**
 * Stripe, faked: nothing in the tests ever reaches it.
 */
final class FakeBillingGateway implements BillingGateway
{
    /** @var list<array<string, mixed>> */
    public array $checkouts = [];

    /** @var list<string> */
    public array $cancelled = [];

    /** What Stripe answers a Checkout or an invoice with instead of making it. */
    public ?Throwable $fails = null;

    public ?string $fingerprint = 'card-fingerprint-1';

    /** @var array<string, string> charge id to customer id */
    public array $charges = [];

    /** @var array<string, string> a Checkout's status when it's closed (default: expired) */
    public array $sessions = [];

    /** @var list<string> */
    public array $closed = [];

    /** @var list<array{0: string, 1: string}> */
    public array $subscriptionRefunds = [];

    public function checkout(User $user, string $price, string $currency, ?int $trialDays, bool $collectCard, string $successUrl, string $cancelUrl, array $metadata, string $terms, ?string $receiptNote = null): array
    {
        if ($this->fails !== null) {
            throw $this->fails;
        }

        $id = 'cs_test_'.(count($this->checkouts) + 1);
        $this->checkouts[] = compact('price', 'currency', 'trialDays', 'collectCard', 'successUrl', 'cancelUrl', 'metadata', 'terms', 'receiptNote') + ['id' => $id];
        $user->forceFill(['stripe_id' => $user->stripe_id ?? 'cus_test_'.$user->id])->save();

        return ['id' => $id, 'url' => 'https://checkout.stripe.com/c/pay/'.$id];
    }

    public function closeCheckout(string $sessionId): string
    {
        $this->closed[] = $sessionId;

        return $this->sessions[$sessionId] ?? 'expired';
    }

    public function refundSubscription(User $user, string $subscriptionId, string $idempotencyKey): void
    {
        if (! in_array($idempotencyKey, array_column($this->subscriptionRefunds, 1), true)) {
            $this->subscriptionRefunds[] = [$subscriptionId, $idempotencyKey];
        }
    }

    /** @var list<array<string, mixed>> */
    public array $choirCheckouts = [];

    /** @var list<array<string, mixed>> */
    public array $choirInvoices = [];

    /** @var list<array<string, mixed>> */
    public array $foundingInvoices = [];

    /** @var list<array{0: string, 1: string}> */
    public array $choirSwaps = [];

    public function choirCheckout(User $user, string $type, string $price, string $currency, string $successUrl, string $cancelUrl, array $metadata, string $terms, ?CarbonInterface $trialUntil = null): array
    {
        if ($this->fails !== null) {
            throw $this->fails;
        }

        $id = 'cs_choir_'.(count($this->choirCheckouts) + 1);
        $this->choirCheckouts[] = compact('type', 'price', 'currency', 'successUrl', 'cancelUrl', 'metadata', 'terms', 'trialUntil') + ['id' => $id];
        $user->forceFill(['stripe_id' => $user->stripe_id ?? 'cus_test_'.$user->id])->save();

        return ['id' => $id, 'url' => 'https://checkout.stripe.com/c/pay/'.$id];
    }

    public function choirInvoice(User $user, string $type, string $price, string $currency, string $billingEmail, ?string $po, int $daysUntilDue, array $metadata, array $address = [], ?string $organisation = null, ?CarbonInterface $trialUntil = null): void
    {
        if ($this->fails !== null) {
            throw $this->fails;
        }

        $this->choirInvoices[] = compact('type', 'price', 'currency', 'billingEmail', 'po', 'daysUntilDue', 'metadata', 'address', 'organisation', 'trialUntil');
        $user->forceFill(['stripe_id' => $user->stripe_id ?? 'cus_test_'.$user->id])->save();
        // As Cashier does once Stripe answers: the subscription's row, active, its invoice open.
        $subscription = $user->subscriptions()->create(['type' => $type, 'stripe_id' => 'sub_inv_'.(count($this->choirInvoices)), 'stripe_status' => $trialUntil === null ? 'active' : 'trialing', 'stripe_price' => $price, 'quantity' => 1, 'trial_ends_at' => $trialUntil]);
        $subscription->items()->create(['stripe_id' => 'si_inv_'.count($this->choirInvoices), 'stripe_product' => 'prod_choir', 'stripe_price' => $price, 'quantity' => 1]);
    }

    /** @var list<array{0: string, 1: string}> */
    public array $choirTrialsExtended = [];

    public function extendChoirTrial(Subscription $subscription, CarbonInterface $until): void
    {
        $this->choirTrialsExtended[] = [$subscription->stripe_id, $until->toIso8601ZuluString()];
        $subscription->forceFill(['trial_ends_at' => $until])->save();
    }

    public function foundingInvoice(User $user, string $price, string $currency, string $billingEmail, ?string $po, array $address, ?string $organisation, int $daysUntilDue, array $metadata): array
    {
        $this->foundingInvoices[] = compact('price', 'currency', 'billingEmail', 'po', 'address', 'organisation', 'daysUntilDue', 'metadata');
        $user->forceFill(['stripe_id' => $user->stripe_id ?? 'cus_test_'.$user->id])->save();

        return ['id' => 'in_founding_'.count($this->foundingInvoices), 'status' => 'open', 'hostedUrl' => 'https://invoice.stripe.com/i/test/founding_'.count($this->foundingInvoices)];
    }

    public function swapChoirPlan(Subscription $subscription, string $price): void
    {
        $this->choirSwaps[] = [$subscription->stripe_id, $price];
        $subscription->forceFill(['stripe_price' => $price])->save();
        $subscription->items()->update(['stripe_price' => $price]);
    }

    public function portalUrl(User $user, string $returnUrl): string
    {
        return 'https://billing.stripe.com/p/session/test_'.$user->id;
    }

    public function cardFingerprint(string $subscriptionId): ?string
    {
        return $this->fingerprint;
    }

    public function cancelNow(string $subscriptionId): void
    {
        $this->cancelled[] = $subscriptionId;
    }

    public function chargeCustomer(string $chargeId): ?string
    {
        return $this->charges[$chargeId] ?? null;
    }

    /** @var array{paymentIntent: string, cents: int, refunded: int, currency: string, paidAt: int}|null */
    public ?array $latest = null;

    /** @var list<array{0: string, 1: int, 2: string}> */
    public array $refunds = [];

    public function latestPayment(User $user): ?array
    {
        return $this->latest;
    }

    public function refund(string $paymentIntent, int $cents, string $idempotencyKey): void
    {
        if (! in_array($idempotencyKey, array_column($this->refunds, 2), true)) {
            $this->refunds[] = [$paymentIntent, $cents, $idempotencyKey];

            // As Stripe does: the payment shows what's been refunded of it.
            if ($this->latest !== null && $this->latest['paymentIntent'] === $paymentIntent) {
                $this->latest['refunded'] += $cents;
            }
        }
    }
}
