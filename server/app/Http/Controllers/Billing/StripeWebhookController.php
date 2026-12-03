<?php

declare(strict_types=1);

namespace App\Http\Controllers\Billing;

use App\Actions\Billing\BillingEvents;
use App\Actions\Books\Books;
use App\Actions\Books\Ledger;
use App\Actions\Coaching\Engagements;
use App\Actions\Counts\RecordCounts;
use App\Actions\Groups\ChoirSaleEmail;
use App\Actions\Groups\FoundingInvoice;
use App\Actions\Groups\SendChoirInvoiceMail;
use App\Actions\School\SendClassLicenseInvoiceMail;
use App\Models\Engagement;
use App\Models\SchoolLicense;
use App\Models\StripeEvent;
use App\Models\User;
use App\Services\Billing\BillingGateway;
use App\Support\Groups\ChoirPlans;
use App\Support\School\ClassLicenses;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Laravel\Cashier\Http\Controllers\WebhookController;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Stripe's webhook for Plus (/webhooks/stripe; its own secret, apart from Connect's later): Cashier
 * keeps its subscription records (and checks the signature), then BillingEvents does the rest. A choir's plan
 * (docs/plus-sales-plan.md: the subscription type `choir_<group id>`) is not Plus: Cashier keeps its records and
 * ChoirPlans reads them; an invoiced plan's paid invoice clears its due date; nothing of Plus's (its trial rules,
 * notices, emails) touches them.
 */
final class StripeWebhookController extends WebhookController
{
    /**
     * Never without the signing secret on a server (a forged event could grant Plus), and each
     * Stripe event once (Stripe redelivers).
     */
    public function handleWebhook(Request $request): Response
    {
        if (! app()->environment('local', 'testing') && (string) config('cashier.webhook.secret') === '') {
            report(new RuntimeException('Stripe webhook refused: STRIPE_WEBHOOK_SECRET is not set.'));

            return new Response('Webhook secret missing', 403);
        }

        $id = $request->input('id');

        if (is_string($id) && StripeEvent::query()->where('stripe_id', $id)->exists()) {
            return $this->successMethod();
        }

        $response = parent::handleWebhook($request);

        if (is_string($id) && $response->isSuccessful()) {
            try {
                (new StripeEvent(['stripe_id' => $id, 'type' => (string) $request->input('type')]))->save();
            } catch (UniqueConstraintViolationException) {
                // The same event handled twice at once: it's recorded either way.
                report(new RuntimeException('A Stripe event was handled twice at once: '.$id));
            }
        }

        return $response;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleCheckoutSessionCompleted(array $payload): Response
    {
        // A coaching purchase (a review, a package or a pack) isn't Plus.
        if (($payload['data']['object']['metadata']['kind'] ?? null) === 'coaching') {
            app(Engagements::class)->checkoutCompleted((string) ($payload['data']['object']['id'] ?? ''));

            return $this->successMethod();
        }

        $country = $payload['data']['object']['customer_details']['address']['country'] ?? null;
        app(BillingEvents::class)->checkoutCompleted((string) ($payload['data']['object']['id'] ?? ''), is_string($country) ? strtoupper($country) : null);

        return $this->successMethod();
    }

    /**
     * A delayed payment for a coaching Checkout went through (Plus takes cards only).
     *
     * @param  array<string, mixed>  $payload
     */
    protected function handleCheckoutSessionAsyncPaymentSucceeded(array $payload): Response
    {
        if (($payload['data']['object']['metadata']['kind'] ?? null) === 'coaching') {
            app(Engagements::class)->checkoutCompleted((string) ($payload['data']['object']['id'] ?? ''));
        }

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleCheckoutSessionAsyncPaymentFailed(array $payload): Response
    {
        if (($payload['data']['object']['metadata']['kind'] ?? null) === 'coaching') {
            app(Engagements::class)->checkoutFailed((string) ($payload['data']['object']['id'] ?? ''));
        }

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleCustomerSubscriptionCreated(array $payload): Response
    {
        // A coaching package's subscription: never Cashier's (it would read as Plus).
        if (self::coaching($payload)) {
            return $this->successMethod();
        }

        $user = $this->owner($payload);
        // Counted once, when Cashier first records it (Stripe may send the event again).
        $new = $user !== null && ! $user->subscriptions()->where('stripe_id', (string) ($payload['data']['object']['id'] ?? ''))->exists();
        $response = parent::handleCustomerSubscriptionCreated($payload) ?? $this->successMethod();

        // A class licence: never Plus (docs/class-license-plan.md).
        if (($license = self::schoolLicense($payload)) !== null) {
            app(ClassLicenses::class)->subscriptionChanged($license, (array) $payload['data']['object'], $new);

            return $response;
        }

        if (($group = self::choirGroup($payload)) !== null) {
            $invoiced = ($payload['data']['object']['collection_method'] ?? null) === 'send_invoice';
            app(ChoirPlans::class)->subscriptionChanged($group, $new, self::status($payload), self::price($payload), $invoiced);
            app(ChoirPlans::class)->keepPeriod($group, (array) $payload['data']['object']);

            // A plan chosen by card: the admins' sale email (an invoiced one's went when it was requested).
            if ($new && ! $invoiced && in_array(self::status($payload), ['active', 'trialing'], true)) {
                app(ChoirSaleEmail::class)->card($group, (array) $payload['data']['object'], self::price($payload));
            }

            return $response;
        }

        if ($new && in_array($payload['data']['object']['status'] ?? null, ['active', 'trialing'], true)) {
            app(RecordCounts::class)->server('plus_started', true, null);
        }

        if ($user !== null && app(BillingEvents::class)->secondPlus($user, (string) ($payload['data']['object']['id'] ?? ''))) {
            return $response;
        }

        if ($user !== null) {
            app(BillingEvents::class)->subscriptionStarted($user, (array) $payload['data']['object']);
        }

        return $response;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleCustomerSubscriptionUpdated(array $payload): Response
    {
        if (self::coaching($payload)) {
            return $this->successMethod();
        }

        $response = parent::handleCustomerSubscriptionUpdated($payload) ?? $this->successMethod();

        if (($license = self::schoolLicense($payload)) !== null) {
            app(ClassLicenses::class)->subscriptionChanged($license, (array) $payload['data']['object'], false);

            return $response;
        }

        if (($group = self::choirGroup($payload)) !== null) {
            app(ChoirPlans::class)->subscriptionChanged($group, false, self::status($payload), self::price($payload));
            app(ChoirPlans::class)->keepPeriod($group, (array) $payload['data']['object']);

            return $response;
        }

        $user = $this->owner($payload);

        if ($user !== null) {
            app(BillingEvents::class)->subscriptionChanged($user, (array) $payload['data']['object']);
        }

        return $response;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleCustomerSubscriptionDeleted(array $payload): Response
    {
        if (self::coaching($payload)) {
            app(Engagements::class)->packageEnded((string) ($payload['data']['object']['id'] ?? ''));

            return $this->successMethod();
        }

        $response = parent::handleCustomerSubscriptionDeleted($payload) ?? $this->successMethod();

        // A choir's plan or a class licence ended: never Plus's ending.
        if (self::choirGroup($payload) !== null || self::schoolLicense($payload) !== null) {
            return $response;
        }

        $user = $this->owner($payload);

        if ($user !== null) {
            app(BillingEvents::class)->subscriptionEnded($user, (array) $payload['data']['object']);
        }

        return $response;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleCustomerSubscriptionTrialWillEnd(array $payload): Response
    {
        // A choir's plan or a class licence: Plus's trial email isn't theirs.
        if (self::choirGroup($payload) !== null || self::schoolLicense($payload) !== null) {
            return $this->successMethod();
        }

        $user = $this->owner($payload);
        $trialEnd = $payload['data']['object']['trial_end'] ?? null;

        if ($user !== null) {
            app(BillingEvents::class)->trialEnding($user, is_int($trialEnd) ? $trialEnd : null);
        }

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleInvoicePaymentFailed(array $payload): Response
    {
        // A package's failed month: Stripe retries, and ends the subscription if it never pays.
        if (self::coachingInvoice($payload) || self::choirInvoiceGroup($payload) !== null || self::schoolInvoiceLicense($payload) !== null || FoundingInvoice::groupOf((array) ($payload['data']['object'] ?? [])) !== null || Engagement::query()->where('stripe_subscription', self::invoiceSubscription($payload))->exists()) {
            return $this->successMethod();
        }

        $user = $this->owner($payload);

        if ($user !== null) {
            app(BillingEvents::class)->paymentFailed($user, (array) $payload['data']['object']);
        }

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleInvoiceFinalized(array $payload): Response
    {
        // An invoiced choir plan's invoice, or the founding season's: its link to the billing contact the director gave.
        if (($choir = self::choirInvoiceGroup($payload) ?? FoundingInvoice::groupOf((array) ($payload['data']['object'] ?? []))) !== null) {
            app(SendChoirInvoiceMail::class)->handle($choir, (array) ($payload['data']['object'] ?? []));
        }

        // An invoiced class licence's invoice: its link to the billing contact the teacher gave.
        if (($license = self::schoolInvoiceLicense($payload)) !== null) {
            app(SendClassLicenseInvoiceMail::class)->handle($license, (array) ($payload['data']['object'] ?? []));
        }

        return $this->successMethod();
    }

    /**
     * The founding season's invoice voided: its state, and nothing else changes.
     *
     * @param  array<string, mixed>  $payload
     */
    protected function handleInvoiceVoided(array $payload): Response
    {
        return $this->foundingClosed($payload, 'void');
    }

    /**
     * The founding season's invoice unpaid and written off: its state, and nothing else changes.
     *
     * @param  array<string, mixed>  $payload
     */
    protected function handleInvoiceMarkedUncollectible(array $payload): Response
    {
        return $this->foundingClosed($payload, 'uncollectible');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function foundingClosed(array $payload, string $status): Response
    {
        $invoice = (array) ($payload['data']['object'] ?? []);

        if (($group = FoundingInvoice::groupOf($invoice)) !== null) {
            app(FoundingInvoice::class)->closed($group, (string) ($invoice['id'] ?? ''), $status);
        }

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleInvoicePaid(array $payload): Response
    {
        // The founding season's invoice: never Plus. Paid, the season starts.
        $invoice = (array) ($payload['data']['object'] ?? []);

        if (($founding = FoundingInvoice::groupOf($invoice)) !== null) {
            app(FoundingInvoice::class)->paid($founding, (string) ($invoice['id'] ?? ''), $invoice);

            return $this->successMethod();
        }

        $end = $payload['data']['object']['lines']['data'][0]['period']['end'] ?? null;

        // A package's month, even its first (which can arrive before its Checkout's event): never
        // Plus. It goes in the coaching ledger, once per invoice.
        if (app(Engagements::class)->packagePaid(self::invoiceSubscription($payload), is_int($end) ? $end : null) || self::coachingInvoice($payload)) {
            app(Ledger::class)->packageMonth((array) ($payload['data']['object'] ?? []));

            return $this->successMethod();
        }

        $user = $this->owner($payload);

        if ($user !== null) {
            $invoice = (array) $payload['data']['object'];

            // A choir's plan: never Plus's first payment. Paid by invoice, it's no longer due; never by the $0 invoice Stripe
            // opens a plan chosen in the trial with (its real one comes when the trial ends).
            $license = self::schoolInvoiceLicense($payload);

            if ($license !== null) {
                // A class licence's invoice: never Plus's. Paid by invoice, it's no longer due.
                if ((int) ($invoice['amount_paid'] ?? 0) > 0) {
                    app(ClassLicenses::class)->invoicePaid($license, $invoice);
                }
            } elseif (($choir = self::choirInvoiceGroup($payload)) !== null) {
                if ((int) ($invoice['amount_paid'] ?? 0) > 0) {
                    app(ChoirPlans::class)->invoicePaid($choir, $invoice);
                }
            } else {
                app(BillingEvents::class)->paid($user, $invoice);
            }

            // Stackapella's own books (when Hillel has connected Invoice Ninja): a choir's plan or a class licence under its
            // own words.
            app(Books::class)->plusPaid($user, $invoice, $license !== null ? 'school' : (($choir ?? null) !== null ? 'seats' : 'plus'));
        }

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    /**
     * A refund on a charge: a Plus charge's is recorded in Stackapella's books (a coaching
     * charge's moves with its engagement, so this finds nothing for it).
     *
     * @param  array<string, mixed>  $payload
     */
    protected function handleChargeRefunded(array $payload): Response
    {
        $charge = (array) ($payload['data']['object'] ?? []);

        if (is_string($charge['id'] ?? null)) {
            app(Books::class)->plusRefunded($charge['id'], is_string($charge['payment_intent'] ?? null) ? $charge['payment_intent'] : null, (int) ($charge['amount_refunded'] ?? 0));
        }

        // Refunded in full in Stripe's dashboard (not only from Admin): Plus ends now, as Admin's refund does.
        $user = $this->owner($payload);

        if ($user !== null && ($charge['refunded'] ?? false) === true && is_string($charge['payment_intent'] ?? null)) {
            app(BillingEvents::class)->plusRefundedInFull($user, $charge['payment_intent']);
        }

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleChargeDisputeCreated(array $payload): Response
    {
        return $this->dispute($payload);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleChargeDisputeUpdated(array $payload): Response
    {
        return $this->dispute($payload);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function handleChargeDisputeClosed(array $payload): Response
    {
        // Won (or an inquiry closed without a chargeback): a coach's held or taken-back share is paid after all.
        $charge = $payload['data']['object']['charge'] ?? null;

        if (is_string($charge) && in_array($payload['data']['object']['status'] ?? null, ['won', 'warning_closed'], true)) {
            app(Engagements::class)->disputeWon($charge);
        }

        return $this->dispute($payload, coaching: false);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function dispute(array $payload, bool $coaching = true): Response
    {
        // A chargeback on coaching: the coach's share never moves after it, and Hillel sees it. Only
        // while the dispute is still open: a closed one (or a late update to it) doesn't mark it again,
        // since a win has just cleared it.
        $charge = $payload['data']['object']['charge'] ?? null;
        $open = in_array($payload['data']['object']['status'] ?? null, ['needs_response', 'under_review', 'warning_needs_response', 'warning_under_review'], true);

        if ($coaching && $open && is_string($charge)) {
            app(Engagements::class)->disputed($charge);
        }

        $dispute = (array) $payload['data']['object'];
        // A dispute names its charge, not the customer: ask Stripe whose charge it is.
        $charge = $dispute['charge'] ?? null;
        $customer = is_string($charge) ? app(BillingGateway::class)->chargeCustomer($charge) : null;
        $user = is_string($customer) ? User::query()->where('stripe_id', $customer)->first() : null;

        app(BillingEvents::class)->disputed($user, $dispute);

        return $this->successMethod();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function owner(array $payload): ?User
    {
        $customer = $payload['data']['object']['customer'] ?? null;

        return is_string($customer) ? User::query()->where('stripe_id', $customer)->first() : null;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private static function coaching(array $payload): bool
    {
        $metadata = (array) ($payload['data']['object']['metadata'] ?? []);

        return ($metadata['type'] ?? null) === 'coaching' || ($metadata['kind'] ?? null) === 'coaching';
    }

    /**
     * An invoice for a coaching package, by its subscription's metadata (in Stripe's older and newer
     * shapes, or on its lines).
     *
     * @param  array<string, mixed>  $payload
     */
    private static function coachingInvoice(array $payload): bool
    {
        $invoice = (array) ($payload['data']['object'] ?? []);
        $metadata = [
            $invoice['subscription_details']['metadata'] ?? null,
            $invoice['parent']['subscription_details']['metadata'] ?? null,
            $invoice['lines']['data'][0]['metadata'] ?? null,
        ];

        foreach ($metadata as $found) {
            if (is_array($found) && (($found['type'] ?? null) === 'coaching' || ($found['kind'] ?? null) === 'coaching')) {
                return true;
            }
        }

        return false;
    }

    /**
     * The group a choir's seats subscription is for, by its type (Cashier's metadata), or null for any other.
     *
     * @param  array<string, mixed>  $payload
     */
    private static function choirGroup(array $payload): ?int
    {
        $metadata = (array) ($payload['data']['object']['metadata'] ?? []);

        return ChoirPlans::groupIdOf(is_string($metadata['type'] ?? null) ? $metadata['type'] : (is_string($metadata['name'] ?? null) ? $metadata['name'] : null));
    }

    /**
     * The class licence a subscription event is for (its type school_<id>), or null.
     *
     * @param  array<string, mixed>  $payload
     */
    private static function schoolLicense(array $payload): ?int
    {
        $metadata = (array) ($payload['data']['object']['metadata'] ?? []);

        return SchoolLicense::idOf(is_string($metadata['type'] ?? null) ? $metadata['type'] : (is_string($metadata['name'] ?? null) ? $metadata['name'] : null));
    }

    /**
     * The class licence an invoice is for, by its subscription's metadata (Stripe's older and newer shapes, or its lines).
     *
     * @param  array<string, mixed>  $payload
     */
    private static function schoolInvoiceLicense(array $payload): ?int
    {
        $invoice = (array) ($payload['data']['object'] ?? []);

        foreach ([$invoice['subscription_details']['metadata'] ?? null, $invoice['parent']['subscription_details']['metadata'] ?? null, $invoice['lines']['data'][0]['metadata'] ?? null] as $found) {
            $license = is_array($found) ? SchoolLicense::idOf(is_string($found['type'] ?? null) ? $found['type'] : null) : null;

            if ($license !== null) {
                return $license;
            }
        }

        return null;
    }

    /**
     * The group an invoice for a choir's plan is for, by its subscription's metadata (in Stripe's older and newer shapes,
     * or on its lines), or null for any other invoice.
     *
     * @param  array<string, mixed>  $payload
     */
    private static function choirInvoiceGroup(array $payload): ?int
    {
        $invoice = (array) ($payload['data']['object'] ?? []);

        foreach ([$invoice['subscription_details']['metadata'] ?? null, $invoice['parent']['subscription_details']['metadata'] ?? null, $invoice['lines']['data'][0]['metadata'] ?? null] as $found) {
            $group = is_array($found) ? ChoirPlans::groupIdOf(is_string($found['type'] ?? null) ? $found['type'] : null) : null;

            if ($group !== null) {
                return $group;
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private static function status(array $payload): ?string
    {
        $status = $payload['data']['object']['status'] ?? null;

        return is_string($status) ? $status : null;
    }

    /**
     * The subscription's seats: its one item's quantity.
     *
     * @param  array<string, mixed>  $payload
     */
    private static function price(array $payload): ?string
    {
        $price = $payload['data']['object']['items']['data'][0]['price']['id'] ?? $payload['data']['object']['plan']['id'] ?? null;

        return is_string($price) ? $price : null;
    }

    /**
     * An invoice's subscription, in Stripe's older and newer shapes.
     *
     * @param  array<string, mixed>  $payload
     */
    private static function invoiceSubscription(array $payload): string
    {
        $invoice = (array) ($payload['data']['object'] ?? []);
        $subscription = $invoice['subscription'] ?? $invoice['parent']['subscription_details']['subscription'] ?? null;

        return is_string($subscription) ? $subscription : '';
    }
}
