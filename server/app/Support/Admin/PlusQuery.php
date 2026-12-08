<?php

declare(strict_types=1);

namespace App\Support\Admin;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Who has their own Plus now, as one query (Plans::ownPlan for lists, whose rules it keeps): the demo plan, an
 * active coach, an invoice, a class code's year, a store, or a running Stripe subscription.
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
        });
    }
}
