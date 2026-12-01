<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\User;
use App\Support\Groups\ChoirPlans;
use App\Support\Ids;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Laravel\Cashier\Cashier;
use Stripe\Event;
use Throwable;

/**
 * A choir plan's state, for after a real purchase (ai-voice, 2026-12-01): the group's plan as the app shows it, its
 * subscription as we keep it and as Stripe has it, Stripe's events for it with whether every webhook got them, and which
 * of our emails went. Read-only, Stripe included. Its output names nobody: the group's id, Stripe's object ids, states,
 * amounts and dates; never a name, an email, an organization or a customer id.
 */
final class ChoirPlanCheck extends Command
{
    protected $signature = 'app:choir-plans:check {group : the group\'s id or its sqid} {--days=30 : how far back to read Stripe\'s events}';

    protected $description = 'Print a choir plan\'s state, its Stripe subscription and events, and the emails sent (read-only, no personal details)';

    public function handle(ChoirPlans $plans): int
    {
        $key = (string) $this->argument('group');
        $id = ctype_digit($key) ? (int) $key : Ids::decode($key);
        $group = $id === null ? null : Group::query()->find($id);

        if ($group === null) {
            $this->error('No such group.');

            return self::FAILURE;
        }

        $view = $plans->view($group, true);
        $this->line('Group '.$group->id.' (choir_seats '.($plans->on() ? 'on' : 'off').')');

        if ($view === null) {
            return self::SUCCESS;
        }

        $trial = ChoirTrial::query()->where('user_id', $group->director_id)->first();
        $subscription = $plans->subscription($group);
        $renewal = is_array($view['renewal'] ?? null) ? $view['renewal'] : null;

        $this->table(['Plan', 'Value'], [
            ['status', (string) $view['status']],
            ['plan', (string) ($view['plan'] ?? '-')],
            ['singers', $view['used'].' of '.$view['limit']],
            ['trial ends', (string) ($trial?->ends_at?->toIso8601ZuluString() ?? '-')],
            ['year starts', (string) ($view['yearStartsAt'] ?? '-')],
            ['invoiced', ($view['invoiced'] ?? false) ? 'yes, due '.$view['invoiceDueAt'] : 'no'],
            ['renews', $renewal === null ? '-' : $renewal['at'].' at '.$renewal['price']],
            ['ends', (string) ($view['endsAt'] ?? '-')],
            ['set by hand', $group->plan_override === null ? '-' : $group->plan_override.' until '.($group->plan_until?->toDateString() ?? '-')],
            ['founding invoice', $group->founding_invoice_status === null ? '-' : $group->founding_invoice_status.' ('.$group->founding_invoice_id.')'],
        ]);

        $this->table(['Subscription (ours)', 'Value'], $subscription === null ? [['none', '-']] : [
            ['id', (string) $subscription->stripe_id],
            ['status', (string) $subscription->stripe_status],
            ['plan', (string) (ChoirPlans::planOfPrice($subscription->stripe_price) ?? $subscription->stripe_price ?? '-')],
            ['trial ends', (string) ($subscription->trial_ends_at?->toIso8601ZuluString() ?? '-')],
            ['ends', (string) ($subscription->ends_at?->toIso8601ZuluString() ?? '-')],
        ]);

        $customer = User::query()->whereKey($group->director_id)->value('stripe_id');
        $invoices = $this->stripe($subscription?->stripe_id, is_string($customer) ? $customer : null);

        $this->table(['Emails', 'Sent'], [
            ['trial started (director)', (string) ($trial?->started_mail_at?->toIso8601ZuluString() ?? 'no')],
            ['trial ending (director)', (string) ($trial?->ending_mail_at?->toIso8601ZuluString() ?? 'no')],
            ...array_map(static fn (string $invoice): array => ['invoice '.$invoice.' (billing contact)', Cache::has('choir-invoice-mail:'.$invoice) ? 'yes' : 'no'], $invoices),
            ['sale: chosen by card (admins)', $subscription !== null && Cache::has('choir-sale:card:'.$subscription->stripe_id) ? 'yes' : 'no'],
            ['sale: invoice requested (admins)', $this->requested($group->id) ? 'yes' : 'no'],
            ...array_map(static fn (string $invoice): array => ['sale: invoice '.$invoice.' paid (admins)', Cache::has('choir-sale:invoice_paid:'.$invoice) || Cache::has('choir-sale:founding_paid:'.$invoice) ? 'yes' : 'no'], $invoices),
        ]);

        return self::SUCCESS;
    }

    /**
     * The subscription and its customer's events as Stripe has them, read only; the invoices seen, for the emails' table.
     *
     * @return list<string>
     */
    private function stripe(?string $subscriptionId, ?string $customer): array
    {
        if ($customer === null || (string) config('cashier.secret') === '') {
            $this->line('Stripe: no customer, or no key here.');

            return [];
        }

        $invoices = [];

        try {
            if ($subscriptionId !== null) {
                $stripe = Cashier::stripe()->subscriptions->retrieve($subscriptionId, ['expand' => ['latest_invoice']]);
                $latest = $stripe->latest_invoice;
                $end = $stripe->items->data[0]->current_period_end ?? null;
                $this->table(['Subscription (Stripe)', 'Value'], [
                    ['status', (string) $stripe->status],
                    ['collected', (string) $stripe->collection_method],
                    ['cancels at period end', $stripe->cancel_at_period_end ? 'yes' : 'no'],
                    ['period ends', is_int($end) ? gmdate('Y-m-d\TH:i:s\Z', $end) : '-'],
                    ['latest invoice', is_object($latest) ? $latest->id.': '.$latest->status.', '.$latest->amount_due.' due, '.$latest->amount_paid.' paid ('.$latest->currency.')' : (string) $latest],
                ]);
            }

            $rows = [];

            foreach (Cashier::stripe()->events->all(['created' => ['gte' => now()->subDays((int) $this->option('days'))->getTimestamp()], 'limit' => 100])->autoPagingIterator() as $event) {
                /** @var Event $event */
                $object = $event->data->object;

                if (($object->customer ?? null) !== $customer || ! preg_match('/^(customer\.subscription|invoice|checkout\.session)\./', (string) $event->type)) {
                    continue;
                }

                if (str_starts_with((string) $event->type, 'invoice.') && is_string($object->id ?? null)) {
                    $invoices[$object->id] = true;
                }

                $rows[] = [gmdate('Y-m-d H:i:s', (int) $event->created), (string) $event->type, (string) ($object->id ?? '-'), $event->pending_webhooks === 0 ? 'delivered' : $event->pending_webhooks.' endpoint(s) pending'];
            }

            $this->table(['Event (Stripe)', 'Type', 'Object', 'Webhooks'], array_reverse($rows));
        } catch (Throwable $e) {
            // A read that failed is said, with its kind only (never the request or a key).
            $this->warn('Stripe: the read failed ('.class_basename($e).').');
        }

        return array_keys($invoices);
    }

    /** Whether the invoice-requested sale email went in the last 60 days (its key is the group and the day). */
    private function requested(int $groupId): bool
    {
        foreach (range(0, 60) as $days) {
            if (Cache::has('choir-sale:invoice:'.$groupId.':'.now()->subDays($days)->toDateString())) {
                return true;
            }
        }

        return false;
    }
}
