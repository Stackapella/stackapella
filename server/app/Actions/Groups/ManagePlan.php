<?php

declare(strict_types=1);

namespace App\Actions\Groups;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\CheckoutSession;
use App\Models\Group;
use App\Models\User;
use App\Services\Billing\BillingGateway;
use App\Support\Billing\CheckoutCounts;
use App\Support\Billing\Withdrawal;
use App\Support\Groups\ChoirPlans;
use App\Support\Pages\Prices;
use App\Support\Trust\TrustLevel;
use Closure;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Laravel\Cashier\Exceptions\IncompletePayment;
use Laravel\Cashier\Subscription;

/**
 * A choir's plan, bought and changed by its director (docs/plus-sales-plan.md section 1): Choir 25 or 60, yearly, by
 * card through Stripe Checkout or by invoice or purchase order (Stripe's send_invoice, 30 days to pay, active from the
 * request), and Choir 25 to 60 on a card plan. Behind the choir_seats switch. Chosen in the free trial, the paid year
 * starts when the trial ends (the coordinator, 2026-11-30): nothing is charged, and no invoice sent, before then.
 */
final class ManagePlan
{
    /** An invoice's days to pay. */
    public const INVOICE_DAYS = 30;

    public function __construct(private readonly ManageGroups $groups, private readonly ChoirPlans $plans, private readonly BillingGateway $gateway, private readonly TrustLevel $trust) {}

    /** groups.plan.checkout: the Checkout page's address. */
    public function checkout(User $user, string $sqid, string $plan, string $currency, ?string $country, bool $startNowConsent): string
    {
        return CheckoutCounts::counted($plan, function () use ($user, $sqid, $plan, $currency, $country, $startNowConsent): string {
            $group = $this->ready($user, $sqid, $plan, $country, $startNowConsent);

            return $this->once($group, function () use ($user, $group, $plan, $currency): string {
                $session = $this->gateway->choirCheckout(
                    $user,
                    ChoirPlans::type($group),
                    $this->price($plan),
                    $this->currency($user, $currency),
                    url('/groups/'.$group->sqid()).'?plan=bought',
                    url('/groups/'.$group->sqid()).'?plan=cancelled',
                    ['user' => $user->sqid(), 'group' => $group->sqid(), 'kind' => 'choir_plan', 'plan' => $plan],
                    self::terms($plan, $this->currency($user, $currency), $user),
                    $this->plans->yearStartsAt($group),
                );
                $group->forceFill(['plan_checkout_id' => $session['id'], 'plan_checkout_at' => now()])->save();

                return $session['url'];
            });
        });
    }

    /**
     * groups.plan.invoice: the plan by invoice or PO, active from now (its invoice at the trial's end, if chosen in it).
     *
     * @param  array{country?: string, postal_code?: string, line1?: string, city?: string}  $address
     */
    public function invoice(User $user, string $sqid, string $plan, string $currency, ?string $country, bool $startNowConsent, string $billingEmail, ?string $po, array $address = [], ?string $organisation = null): Group
    {
        // Counted as a checkout start (and its refusals by why) like the card path, so both read alike (fix 8).
        return CheckoutCounts::counted($plan, function () use ($user, $sqid, $plan, $currency, $country, $startNowConsent, $billingEmail, $po, $address, $organisation): Group {
            $group = $this->ready($user, $sqid, $plan, $country, $startNowConsent);
            // Chosen in the trial: the invoice comes when it ends, due 30 days after.
            $starts = $this->plans->yearStartsAt($group);

            $this->once($group, function () use ($user, $group, $plan, $currency, $billingEmail, $po, $address, $organisation, $starts): void {
                $this->gateway->choirInvoice($user, ChoirPlans::type($group), $this->price($plan), $this->currency($user, $currency), $billingEmail, $po, self::INVOICE_DAYS,
                    ['user' => $user->sqid(), 'group' => $group->sqid(), 'kind' => 'choir_plan', 'plan' => $plan], $address, $organisation, $starts);
                $group->forceFill(['invoice_due_at' => ($starts ?? now())->addDays(self::INVOICE_DAYS)])->save();
            });
            $this->plans->forget($group->id);
            app(RecordCounts::class)->server('choir_invoice_requested', true, null);
            // The admins' sale email: one invoiced plan a group a day at most (a request needs no plan already paid).
            $charged = $this->currency($user, $currency);
            app(ChoirSaleEmail::class)->send('invoice', $group, $plan, $charged, ChoirSaleEmail::cents($plan, $charged), $organisation, $starts, $group->id.':'.now()->toDateString());

            return $group;
        });
    }

    /** groups.plan.update: Choir 25 to 60 on a card plan. */
    public function update(User $user, string $sqid, string $plan): Group
    {
        $group = $this->groups->directed($user, $sqid);
        $subscription = $this->plans->subscription($group);

        if (! $this->plans->on() || $subscription === null || ! $subscription->valid() || $group->invoice_due_at !== null || $this->plans->override($group) !== null) {
            throw new Refusal(409, 'no_plan');
        }

        if ($this->plans->plan($group) !== $plan) {
            try {
                $this->gateway->swapChoirPlan($subscription, $this->price($plan));
            } catch (IncompletePayment $e) {
                // The prorated invoice needs the bank to confirm: the new plan stands on Stripe, which asks for the payment.
                report($e);
            }
        }

        $this->plans->forget($group->id);

        return $group;
    }

    /** The checks card and invoice share, and the group they're for. */
    private function ready(User $user, string $sqid, string $plan, ?string $country, bool $startNowConsent): Group
    {
        $group = $this->groups->directed($user, $sqid);

        // Off until the switch is on, and until Stripe is set up (a key and the plan's price).
        if (! $this->plans->on() || (string) config('cashier.secret') === '' || $this->price($plan) === '') {
            throw new Refusal(423, 'paused');
        }

        if ($this->trust->of($user) < TrustLevel::VERIFIED) {
            throw new Refusal(403, 'email_unverified');
        }

        // Paid already (a card plan, an invoice, or one set by hand): a bigger plan is groups.plan.update.
        if ($this->plans->paid($group)) {
            throw new Refusal(409, 'plan_active');
        }

        if ($this->plans->used($group) > ChoirPlans::singers($plan)) {
            throw new Refusal(409, 'too_many_singers');
        }

        if (Withdrawal::needsConsent($country) && ! $startNowConsent) {
            throw ValidationException::withMessages(['startNowConsent' => __('billing.start_now_consent_required')]);
        }

        return $group;
    }

    /**
     * One purchase of a choir's plan at a time (ai-voice, 2026-12-07), so it's never paid for twice: a Checkout still open
     * at Stripe is closed first, whichever way the plan is bought now, and one just paid, its plan not here yet, means wait.
     *
     * @template T
     *
     * @param  Closure(): T  $buy
     * @return T
     */
    private function once(Group $group, Closure $buy): mixed
    {
        try {
            return Cache::lock('choir-plan-buy:'.$group->id, 120)->block((int) config('billing.choir.buy_wait_seconds'), function () use ($group, $buy): mixed {
                // As it is now: the purchase before this one may have just been made.
                $group->refresh();
                $this->plans->forget($group->id);

                if ($this->plans->paid($group)) {
                    throw new Refusal(409, 'plan_active');
                }

                $at = $group->plan_checkout_at;

                // Stripe closes one by itself within a day.
                if ($group->plan_checkout_id !== null && $at !== null && $at->gt(now()->subDay())
                    && $this->gateway->closeCheckout($group->plan_checkout_id) === 'complete'
                    && Subscription::query()->where('type', ChoirPlans::type($group))->where('created_at', '>=', $at)->doesntExist()) {
                    throw new Refusal(409, 'checkout_pending');
                }

                return $buy();
            });
        } catch (LockTimeoutException) {
            // Another is being made this moment.
            throw new Refusal(409, 'checkout_pending');
        }
    }

    private function price(string $plan): string
    {
        return (string) config('billing.choir.plans.'.$plan.'.price');
    }

    /** Stripe ties a customer to its first currency (Plus's first Checkout, if any). */
    private function currency(User $user, string $currency): string
    {
        $first = CheckoutSession::query()->where('user_id', $user->id)->whereNotNull('completed_at')->oldest('id')->value('currency');

        return is_string($first) ? $first : $currency;
    }

    /** What Stripe's Checkout page says above the button: the plan, what it renews at each year, how to cancel. */
    private static function terms(string $plan, string $currency, User $user): string
    {
        $locale = $user->locale ?: 'en';
        $prices = Prices::choirPlans($currency);
        $price = (string) ($prices[$plan === 'choir_25' ? 'choir25' : 'choir60'] ?? '');
        $amounts = (array) config('billing.choir.plan_amounts.'.$currency);

        return (string) __('billing.choir_terms', [
            'singers' => (string) ChoirPlans::singers($plan),
            'price' => (bool) ($amounts['tax_inclusive'] ?? true) ? $price : (string) __('billing.checkout_terms.plus_tax', ['price' => $price], $locale),
        ], $locale);
    }
}
