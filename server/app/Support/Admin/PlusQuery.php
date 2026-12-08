<?php

declare(strict_types=1);

namespace App\Support\Admin;

use App\Models\User;
use App\Support\Groups\ChoirPlans;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as Query;
use Illuminate\Support\Carbon;

/**
 * Who has Plus now, as one query (Plans::plan for lists, whose rules it keeps): the demo plan, an active coach, an
 * invoice, a class code's year, a store, a running Stripe subscription, or directing a choir on a paid plan.
 */
final class PlusQuery
{
    /**
     * @param  Builder<User>  $query
     */
    public static function apply(Builder $query): void
    {
        // A self-hosted install has Plus for everyone.
        if (config('selfhost.enabled') === true) {
            $query->whereRaw('1 = 1');

            return;
        }

        $now = now();
        // Each date with its own "is not null": a NULL compared with now is unknown, and `whereNot`
        // around an unknown matches nobody, so the free side would be empty.
        $until = static fn (Builder $q, string $column) => $q->orWhere(fn (Builder $w) => $w->whereNotNull($column)->where($column, '>', $now));
        $query->where(function (Builder $q) use ($now, $until): void {
            $q->where('plan', 'plus')->orWhereNotNull('coach_active_at');
            $until($q, 'plus_paid_until');
            $until($q, 'school_plus_until');
            $until($q, 'store_plus_until');
            // Their latest Stripe subscription, valid as Cashier reads it, and not past its last retry's grace.
            $q->orWhereExists(fn ($s) => $s->selectRaw('1')->from('subscriptions')->whereColumn('subscriptions.user_id', 'users.id')->where('subscriptions.type', 'default')
                ->whereNotExists(fn ($n) => $n->selectRaw('1')->from('subscriptions as newer')->whereColumn('newer.user_id', 'users.id')->where('newer.type', 'default')->whereColumn('newer.created_at', '>', 'subscriptions.created_at'))
                ->where(fn ($valid) => $valid->where('subscriptions.ends_at', '>', $now)->orWhere('subscriptions.trial_ends_at', '>', $now)
                    ->orWhere(fn ($w) => $w->whereNull('subscriptions.ends_at')->whereNotIn('subscriptions.stripe_status', ['incomplete', 'incomplete_expired', 'unpaid'])))
                ->where(fn ($w) => $w->where('subscriptions.stripe_status', '!=', 'past_due')->orWhereNull('users.past_due_until')
                    ->orWhere('users.past_due_until', '>=', $now->copy()->subDays((int) config('billing.past_due_grace_days')))));

            if (app(ChoirPlans::class)->on()) {
                $q->orWhereExists(fn (Query $groups) => self::directsPaid($groups, $now));
            }
        });
    }

    /** A group they direct on a paid plan, its paid year begun (ChoirPlans::directsPaid): set by hand, or its latest subscription. */
    private static function directsPaid(Query $groups, Carbon $now): void
    {
        $latest = static fn (Query $s): Query => $s->selectRaw('1')->from('subscriptions')->whereColumn('subscriptions.user_id', 'users.id')
            ->whereRaw('subscriptions.type = concat(?, `groups`.id)', [ChoirPlans::PREFIX])
            ->whereNotExists(fn (Query $n) => $n->selectRaw('1')->from('subscriptions as newer')->whereColumn('newer.user_id', 'users.id')->whereColumn('newer.type', 'subscriptions.type')
                ->where(fn (Query $later) => $later->whereColumn('newer.created_at', '>', 'subscriptions.created_at')
                    ->orWhere(fn (Query $same) => $same->whereColumn('newer.created_at', 'subscriptions.created_at')->whereColumn('newer.id', '>', 'subscriptions.id'))));

        $groups->selectRaw('1')->from('groups')->whereColumn('groups.director_id', 'users.id')
            ->whereNotExists(fn (Query $s) => $latest($s)->where('subscriptions.trial_ends_at', '>', $now))
            ->where(fn (Query $paid) => $paid
                ->where(fn (Query $hand) => $hand->whereIn('groups.plan_override', ChoirPlans::OVERRIDES)->where(fn (Query $w) => $w->whereNull('groups.plan_until')->orWhere('groups.plan_until', '>', $now)))
                ->orWhere(fn (Query $bought) => $bought->where(fn (Query $w) => $w->whereNull('groups.invoice_due_at')->orWhere('groups.invoice_due_at', '>=', $now))
                    ->whereExists(fn (Query $s) => $latest($s)->where(fn (Query $valid) => $valid->where('subscriptions.ends_at', '>', $now)->orWhere('subscriptions.stripe_status', 'past_due')
                        ->orWhere(fn (Query $w) => $w->whereNull('subscriptions.ends_at')->whereNotIn('subscriptions.stripe_status', ['incomplete', 'incomplete_expired', 'unpaid']))))));
    }
}
