<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\User;
use Carbon\CarbonInterface;
use Laravel\Cashier\Cashier;
use Laravel\Cashier\Subscription;

/**
 * Stripe, through Cashier (docs/backend-plan.md D8, after Event Schedule's SubscriptionController).
 */
final class StripeGateway implements BillingGateway
{
    /** What a Checkout session saves onto the customer from what's entered there (Stripe Tax reads the address). */
    public const CUSTOMER_UPDATE = ['address' => 'auto', 'name' => 'auto'];

    public function checkout(User $user, string $price, string $currency, ?int $trialDays, bool $collectCard, string $successUrl, string $cancelUrl, array $metadata, string $terms, ?string $receiptNote = null): array
    {
        // On every invoice and receipt from now on (Stripe shows the customer's invoice fields there).
        if ($receiptNote !== null) {
            $customer = $user->createOrGetStripeCustomer();
            Cashier::stripe()->customers->update($customer->id, ['invoice_settings' => ['custom_fields' => [['name' => mb_substr((string) __('billing.start_now_receipt_name', [], $user->locale ?: 'en'), 0, 40), 'value' => mb_substr($receiptNote, 0, 140)]]]]);
        }

        $builder = $user->newSubscription('default', $price);

        if ($trialDays !== null) {
            $builder->trialDays($trialDays);
        }

        $checkout = $builder->checkout(array_filter([
            'success_url' => $successUrl,
            'cancel_url' => $cancelUrl,
            'currency' => $currency,
            'metadata' => $metadata,
            // Stripe Tax needs the customer's address, and Cashier always hands Checkout an existing customer: save the
            // address and name entered in Checkout onto it (a customer with none could never pay: Sentry PHP-LARAVEL-9).
            'customer_update' => self::CUSTOMER_UPDATE,
            // The no-card trial (trust level 2) takes the card only when it's time to pay, and
            // ends (rather than running on unpaid) if no card arrives by then.
            'payment_method_collection' => $collectCard ? 'always' : 'if_required',
            'subscription_data' => $collectCard ? null : ['trial_settings' => ['end_behavior' => ['missing_payment_method' => 'cancel']]],
            // That it renews, at what, and how to cancel (and the trial's end), above the button.
            'custom_text' => ['submit' => ['message' => mb_substr($terms, 0, 1200)]],
            // Stripe's "I agree to the terms", once the terms' address is set in Stripe.
            'consent_collection' => config('billing.terms_checkbox') === true ? ['terms_of_service' => 'required'] : null,
        ]));

        $session = $checkout->asStripeCheckoutSession();

        return ['id' => (string) $session->id, 'url' => (string) $session->url];
    }

    public function choirCheckout(User $user, string $type, string $price, string $currency, string $successUrl, string $cancelUrl, array $metadata, string $terms, ?CarbonInterface $trialUntil = null): array
    {
        $builder = $user->newSubscription($type, $price)->withMetadata($metadata);

        // Chosen in the free trial: the card is charged when the trial ends (subscription_data.trial_end).
        if ($trialUntil !== null) {
            $builder->trialUntil($trialUntil);
        }

        $checkout = $builder->checkout(array_filter([
            'success_url' => $successUrl,
            'cancel_url' => $cancelUrl,
            'currency' => $currency,
            'metadata' => $metadata,
            'customer_update' => self::CUSTOMER_UPDATE,
            'payment_method_collection' => 'always',
            // That it renews, at what, and how to cancel, above the button.
            'custom_text' => ['submit' => ['message' => mb_substr($terms, 0, 1200)]],
            'consent_collection' => config('billing.terms_checkbox') === true ? ['terms_of_service' => 'required'] : null,
        ]));

        $session = $checkout->asStripeCheckoutSession();

        return ['id' => (string) $session->id, 'url' => (string) $session->url];
    }

    public function choirInvoice(User $user, string $type, string $price, string $currency, string $billingEmail, ?string $po, int $daysUntilDue, array $metadata, array $address = [], ?string $organisation = null, ?CarbonInterface $trialUntil = null): void
    {
        $customer = $user->createOrGetStripeCustomer();
        // Stripe Tax needs the customer's location to make the subscription: the billing organisation's, only when the
        // customer has no address of its own yet (a card bought later saves its own through Checkout).
        $keepAddress = $customer->address !== null || $address === [] ? [] : ['address' => $address];
        // The PO number on the invoice (the customer's own invoice settings). The director's Stripe email stays theirs:
        // Stripe's invoice goes to them, and the billing email gets ours with its link (SendChoirInvoiceMail, on
        // invoice.finalized, reading it from the subscription's metadata, which Stripe copies onto each invoice).
        // Its type in the metadata too, as Cashier's Checkout adds it and a direct create doesn't: the webhooks find the
        // choir by it (the test-mode run, 2026-11-30, found invoiced plans unread without it).
        // The organisation billed (the choir, church or school) beside it, when given: Stripe has no invoice-level fields at
        // a subscription's start, so both are the customer's; the customer's own name is never changed.
        $fields = array_values(array_filter([
            $po !== null && $po !== '' ? ['name' => 'PO number', 'value' => mb_substr($po, 0, 30)] : null,
            $organisation !== null && $organisation !== '' ? ['name' => 'Organization', 'value' => mb_substr($organisation, 0, 140)] : null,
        ]));
        $user->updateStripeCustomer([...$keepAddress, 'invoice_settings' => ['custom_fields' => $fields === [] ? '' : $fields]]);
        $builder = $user->newSubscription($type, $price)->withMetadata(array_filter([...$metadata, 'billing_email' => $billingEmail, 'organisation' => $organisation, 'type' => $type, 'name' => $type], static fn (?string $v): bool => $v !== null && $v !== ''));

        // Chosen in the free trial: the first invoice comes when the trial ends, due 30 days after.
        if ($trialUntil !== null) {
            $builder->trialUntil($trialUntil);
        }

        $builder->create(null, [], [
            'collection_method' => 'send_invoice',
            'days_until_due' => $daysUntilDue,
            'currency' => $currency,
        ]);
    }

    public function extendChoirTrial(Subscription $subscription, CarbonInterface $until): void
    {
        $subscription->extendTrial($until);
    }

    public function foundingInvoice(User $user, string $price, string $currency, string $billingEmail, ?string $po, array $address, ?string $organisation, int $daysUntilDue, array $metadata): array
    {
        $customer = $user->createOrGetStripeCustomer();
        $fields = array_values(array_filter([
            $po !== null && $po !== '' ? ['name' => 'PO number', 'value' => mb_substr($po, 0, 30)] : null,
            $organisation !== null && $organisation !== '' ? ['name' => 'Organization', 'value' => mb_substr($organisation, 0, 140)] : null,
        ]));

        if ($customer->address === null && $address !== []) {
            $user->updateStripeCustomer(['address' => $address]);
        }

        $meta = array_filter([...$metadata, 'billing_email' => $billingEmail, 'organisation' => $organisation], static fn (?string $v): bool => $v !== null && $v !== '');
        // A draft invoice of its own (never a customer's other pending items), its one line from the one-time price, then
        // finalized: Stripe sends it to the director, and invoice.finalized brings our email to the billing contact.
        $invoice = Cashier::stripe()->invoices->create(array_filter([
            'customer' => $customer->id,
            'collection_method' => 'send_invoice',
            'days_until_due' => $daysUntilDue,
            'currency' => $currency,
            'automatic_tax' => ['enabled' => true],
            'pending_invoice_items_behavior' => 'exclude',
            'custom_fields' => $fields === [] ? null : $fields,
            'metadata' => $meta,
        ]));
        Cashier::stripe()->invoiceItems->create(['customer' => $customer->id, 'invoice' => $invoice->id, 'pricing' => ['price' => $price]]);
        $finalized = Cashier::stripe()->invoices->finalizeInvoice($invoice->id);
        Cashier::stripe()->invoices->sendInvoice($finalized->id);

        return ['id' => (string) $finalized->id, 'status' => (string) $finalized->status, 'hostedUrl' => $finalized->hosted_invoice_url !== null ? (string) $finalized->hosted_invoice_url : null];
    }

    public function swapChoirPlan(Subscription $subscription, string $price): void
    {
        $subscription->swap($price);
    }

    public function portalUrl(User $user, string $returnUrl): string
    {
        return $user->billingPortalUrl($returnUrl);
    }

    public function cardFingerprint(string $subscriptionId): ?string
    {
        $subscription = Cashier::stripe()->subscriptions->retrieve($subscriptionId, ['expand' => ['default_payment_method']]);
        $method = $subscription->default_payment_method;

        return is_object($method) && isset($method->card->fingerprint) ? (string) $method->card->fingerprint : null;
    }

    public function cancelNow(string $subscriptionId): void
    {
        Cashier::stripe()->subscriptions->cancel($subscriptionId);
    }

    public function latestPayment(User $user): ?array
    {
        // Plus's own subscription: a coaching package bills the same customer, and its invoice is
        // the coach's to refund (coaching.refund takes the coach's share back).
        $plus = $user->subscription('default')?->stripe_id;

        if ($user->stripe_id === null || $plus === null) {
            return null;
        }

        return $this->paymentOf($user->stripe_id, $plus);
    }

    /**
     * @return array{paymentIntent: string, cents: int, refunded: int, currency: string, paidAt: int}|null
     */
    private function paymentOf(string $customer, string $subscription): ?array
    {
        if ($customer === '') {
            return null;
        }

        $invoice = Cashier::stripe()->invoices->all(['customer' => $customer, 'subscription' => $subscription, 'status' => 'paid', 'limit' => 1, 'expand' => ['data.payments']])->data[0] ?? null;

        if ($invoice === null) {
            return null;
        }

        // Older API versions name the PaymentIntent on the invoice; newer ones under `payments`.
        $intent = $invoice->payment_intent ?? ($invoice->payments->data[0]->payment->payment_intent ?? null);
        $intentId = is_string($intent) ? $intent : (is_object($intent) && isset($intent->id) ? (string) $intent->id : null);

        if ($intentId === null) {
            return null;
        }

        $charge = Cashier::stripe()->paymentIntents->retrieve($intentId, ['expand' => ['latest_charge']])->latest_charge;

        return [
            'paymentIntent' => $intentId,
            'cents' => (int) $invoice->amount_paid,
            'refunded' => is_object($charge) ? (int) $charge->amount_refunded : 0,
            'currency' => (string) $invoice->currency,
            'paidAt' => (int) ($invoice->status_transitions->paid_at ?? $invoice->created),
        ];
    }

    public function closeCheckout(string $sessionId): string
    {
        $session = Cashier::stripe()->checkout->sessions->retrieve($sessionId);

        if ($session->status === 'open') {
            $session = Cashier::stripe()->checkout->sessions->expire($sessionId);
        }

        return (string) $session->status;
    }

    public function refundSubscription(User $user, string $subscriptionId, string $idempotencyKey): void
    {
        $payment = $this->paymentOf((string) $user->stripe_id, $subscriptionId);

        if ($payment !== null && $payment['cents'] > $payment['refunded']) {
            $this->refund($payment['paymentIntent'], $payment['cents'] - $payment['refunded'], $idempotencyKey);
        }
    }

    public function refund(string $paymentIntent, int $cents, string $idempotencyKey): void
    {
        Cashier::stripe()->refunds->create(['payment_intent' => $paymentIntent, 'amount' => $cents], ['idempotency_key' => $idempotencyKey]);
    }

    public function chargeCustomer(string $chargeId): ?string
    {
        $customer = Cashier::stripe()->charges->retrieve($chargeId)->customer;

        return is_string($customer) ? $customer : (is_object($customer) && isset($customer->id) ? (string) $customer->id : null);
    }
}
