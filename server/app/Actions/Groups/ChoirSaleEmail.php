<?php

declare(strict_types=1);

namespace App\Actions\Groups;

use App\Actions\Billing\SaleEmail;
use App\Models\Group;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Groups\ChoirPlans;
use App\Support\Pages\Prices;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;

/**
 * A choir plan's sale, to the admins (ai-voice, 2026-12-01: Hillel's Plus sale email, for choir plans too): a plan chosen
 * by card, an invoice requested, an invoice's first payment, and the founding season's invoice paid. Each once. The
 * plan, its amount, how it's paid, the organization billed (never the billing email: that stays on Stripe's side), the
 * trial's end and when the paid year starts, the group's size, then the Plus sale's own tables about the director.
 */
final class ChoirSaleEmail
{
    public const EVENTS = ['card', 'invoice', 'invoice_paid', 'founding_paid'];

    public function __construct(private readonly Admins $admins, private readonly ChoirPlans $plans, private readonly SaleEmail $sale) {}

    /**
     * @param  'card'|'invoice'|'invoice_paid'|'founding_paid'  $event
     * @param  string  $once  what makes it this sale (a subscription's or an invoice's Stripe id, or the group's)
     */
    public function send(string $event, Group $group, string $plan, string $currency, int $cents, ?string $organization, ?CarbonInterface $yearStarts, string $once): bool
    {
        $director = User::query()->find($group->director_id);

        if ($director === null || ! Cache::add('choir-sale:'.$event.':'.$once, true, now()->addDays(60)) || ($recipients = $this->admins->all())->isEmpty()) {
            return false;
        }

        $t = static fn (string $key, array $with = []): string => (string) __('ops.choir_sale.'.$key, $with);
        $row = static fn (string $key, string $value): array => [$t('rows.'.$key), $value === '' ? '-' : $value];
        $prices = Prices::choirPlans($currency);
        $name = $t('plans.'.(in_array($plan, [...ChoirPlans::PLANS, 'founding'], true) ? $plan : 'other'));
        $trial = $this->plans->trial($group);
        [$who, $from, $use] = $this->sale->account($director);

        Notification::send($recipients, new OpsAlert(
            $t('subject.'.$event, ['plan' => $name, 'choir' => $group->name]),
            $t('title.'.$event),
            [$t('kept')],
            [
                SaleEmail::table($t('sale'), [
                    $row('event', $t('events.'.$event)),
                    $row('plan', $name),
                    $row('amount', $t($event === 'card' || $event === 'invoice' ? 'a_year' : 'paid', ['price' => Prices::format($cents, $currency, 'en')])
                        .($prices !== null && ! $prices['taxIncluded'] && ($event === 'card' || $event === 'invoice') ? $t('plus_tax') : '')),
                    $row('currency', strtoupper($currency)),
                    $row('organization', (string) $organization),
                    $row('trial_end', $trial === null ? '' : $trial->ends_at->toFormattedDateString()),
                    $row('year_starts', $yearStarts === null ? $t('today') : $yearStarts->toFormattedDateString()),
                    $row('group', $t('group', ['choir' => $group->name, 'used' => $this->plans->used($group), 'limit' => $this->plans->limit($group)])),
                    $row('stripe', $director->stripe_id === null ? '' : 'https://dashboard.stripe.com/customers/'.$director->stripe_id),
                ]),
                $who,
                $from,
                $use,
            ],
        ));

        return true;
    }

    /**
     * A plan chosen by card (customer.subscription.created): its year starts at its trial's end, or now.
     *
     * @param  array<string, mixed>  $subscription  Stripe's subscription
     */
    public function card(int $groupId, array $subscription, ?string $price): bool
    {
        $group = Group::query()->find($groupId);
        $plan = ChoirPlans::planOfPrice($price);
        $currency = is_string($subscription['currency'] ?? null) ? $subscription['currency'] : 'usd';
        $trialEnd = $subscription['trial_end'] ?? null;

        return $group !== null && $plan !== null && $this->send('card', $group, $plan, $currency, self::cents($plan, $currency), null,
            is_int($trialEnd) && $trialEnd > now()->getTimestamp() ? Carbon::createFromTimestamp($trialEnd) : null, (string) ($subscription['id'] ?? $groupId));
    }

    /**
     * An invoiced plan's first payment, or the founding season's invoice paid (invoice.paid).
     *
     * @param  'invoice_paid'|'founding_paid'  $event
     * @param  array<string, mixed>  $invoice  Stripe's paid invoice
     */
    public function paid(string $event, Group $group, string $plan, array $invoice): bool
    {
        return $this->send($event, $group, $plan, is_string($invoice['currency'] ?? null) ? $invoice['currency'] : 'usd', (int) ($invoice['amount_paid'] ?? 0),
            SendChoirInvoiceMail::metadata($invoice, 'organisation'), null, (string) ($invoice['id'] ?? $group->id));
    }

    /** A plan's price in a currency, as config has it (what Stripe charges a year, before any tax added). */
    public static function cents(string $plan, string $currency): int
    {
        return (int) config('billing.choir.plan_amounts.'.$currency.'.'.$plan, 0);
    }
}
