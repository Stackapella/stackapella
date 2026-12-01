<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\User;
use Carbon\CarbonInterface;
use Laravel\Cashier\Subscription;

/**
 * What the server asks of Stripe, in one place: the real one (StripeGateway, through Cashier) and
 * the tests' fake never reach each other, and nothing else calls Stripe.
 */
interface BillingGateway
{
    /**
     * A Checkout session for Plus.
     *
     * @param  array<string, string>  $metadata
     * @return array{id: string, url: string}
     */
    public function checkout(User $user, string $price, string $currency, ?int $trialDays, bool $collectCard, string $successUrl, string $cancelUrl, array $metadata, string $terms, ?string $receiptNote = null): array;

    /**
     * Closes a Checkout that's still open, so it can't be paid; returns its status after: `expired`, or `complete`
     * when it was paid already.
     */
    public function closeCheckout(string $sessionId): string;

    /** Refunds what a subscription's latest paid invoice charged, in full. */
    public function refundSubscription(User $user, string $subscriptionId, string $idempotencyKey): void;

    /**
     * Checkout for a choir's plan (docs/plus-sales-plan.md section 1): one yearly subscription of the plan's price,
     * Cashier type `choir_<group id>` on the director's account: paid from the start, or with a trial until $trialUntil
     * (a plan chosen in the free trial, its card charged when the trial ends).
     *
     * @param  array<string, string>  $metadata
     * @return array{id: string, url: string}
     */
    public function choirCheckout(User $user, string $type, string $price, string $currency, string $successUrl, string $cancelUrl, array $metadata, string $terms, ?CarbonInterface $trialUntil = null): array;

    /**
     * A choir's plan paid by invoice or purchase order: the subscription made at once with Stripe's send_invoice and
     * the days to pay, its invoice sent to the billing email with the PO on it; with $trialUntil, its first invoice comes
     * when the free trial ends (Stripe's opening invoice for the trial is $0, and nobody's asked to pay it).
     *
     * @param  array<string, string>  $metadata
     * @param  array{country?: string, postal_code?: string, line1?: string, city?: string}  $address  the billing
     *                                                                                                 organisation's, for Stripe Tax and the invoice: set on the customer only when it has none
     */
    public function choirInvoice(User $user, string $type, string $price, string $currency, string $billingEmail, ?string $po, int $daysUntilDue, array $metadata, array $address = [], ?string $organisation = null, ?CarbonInterface $trialUntil = null): void;

    /** A plan chosen in the trial: its paid year moved to the trial's later end (a rehearsal set after choosing it). */
    public function extendChoirTrial(Subscription $subscription, CarbonInterface $until): void;

    /** A card plan moved to another price (Choir 25 to 60), prorated by Stripe. */
    /**
     * The founding season's one-off invoice (send_invoice, the days to pay), from its one-time price, finalized so Stripe
     * sends it to the director; the address set on the customer only when it has none, the PO and organisation on it.
     *
     * @param  array{country?: string, postal_code?: string, line1?: string, city?: string}  $address
     * @param  array<string, string>  $metadata
     * @return array{id: string, status: string, hostedUrl: string|null}
     */
    public function foundingInvoice(User $user, string $price, string $currency, string $billingEmail, ?string $po, array $address, ?string $organisation, int $daysUntilDue, array $metadata): array;

    public function swapChoirPlan(Subscription $subscription, string $price): void;

    public function portalUrl(User $user, string $returnUrl): string;

    /**
     * The card on a subscription, as Stripe's fingerprint (never the number), or null.
     */
    public function cardFingerprint(string $subscriptionId): ?string;

    public function cancelNow(string $subscriptionId): void;

    /**
     * The customer a charge belongs to (a dispute names only its charge).
     */
    public function chargeCustomer(string $chargeId): ?string;

    /**
     * The account's latest paid Plus invoice: its PaymentIntent, what was paid and what's been
     * refunded of it already, or null when there's none.
     *
     * @return array{paymentIntent: string, cents: int, refunded: int, currency: string, paidAt: int}|null
     */
    public function latestPayment(User $user): ?array;

    /**
     * A refund of part or all of a payment, once per key.
     */
    public function refund(string $paymentIntent, int $cents, string $idempotencyKey): void;
}
