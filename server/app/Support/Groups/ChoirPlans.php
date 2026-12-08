<?php

declare(strict_types=1);

namespace App\Support\Groups;

use App\Actions\Counts\RecordCounts;
use App\Actions\Groups\ChoirSaleEmail;
use App\Actions\Groups\ManagePlan;
use App\Actions\Ideas\Ideas;
use App\Exceptions\Refusal;
use App\Models\AuditLog;
use App\Models\ChoirTrial;
use App\Models\Flag;
use App\Models\Group;
use App\Models\GroupMember;
use App\Models\GroupSong;
use App\Models\Template;
use App\Models\User;
use App\Services\Billing\BillingGateway;
use App\Support\Flags;
use App\Support\Pages\Prices;
use App\Support\Usage\Plans;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Carbon;
use Laravel\Cashier\Subscription;
use Laravel\Cashier\SubscriptionItem;
use Throwable;

/**
 * Flat choir plans (Hillel, 2026-11-28, after the sales review; docs/plus-sales-plan.md section 1). They replace
 * per-singer seats, behind the same release switch, `choir_seats`; off, nothing here refuses anything.
 *
 * A group is on its director's one free trial (ChoirTrial), on a plan (Choir 25 or 60, a yearly Stripe subscription of
 * Cashier type `choir_<group id>` on the director's account, by card or by invoice; or a larger or founding plan set by
 * hand), or paused. Paused, its singers see the group, its songs and their part but can't practise or record in it, and
 * nothing is deleted. A plan gives its singers the group's features only (Hillel, Decided 1); the director of a paid
 * plan gets Plus while it lasts (the coordinator, 2026-11-28).
 */
final class ChoirPlans
{
    public const PREFIX = 'choir_';

    public const FLAG = 'choir_seats';

    public const PLANS = ['choir_25', 'choir_60'];

    public const OVERRIDES = ['larger', 'founding'];

    public const STATUSES = ['trial', 'active', 'past_due', 'paused', 'canceled'];

    /** A trial's default length, its cap, and how long after the rehearsal it ends. */
    public const TRIAL_DAYS = 30;

    public const TRIAL_MAX_DAYS = 60;

    public const AFTER_REHEARSAL_DAYS = 14;

    /** A trial's singers: Choir 60's. */
    public const TRIAL_LIMIT = 60;

    /** The trial_end sheet's days before the trial ends. */
    public const END_OFFER_DAYS = 3;

    /**
     * A plan chosen in the trial starts its paid year when the trial ends (the coordinator, 2026-11-30), unless the trial
     * ends sooner than this: Stripe's Checkout needs a trial at least 48 hours long, so then the year starts now.
     */
    public const YEAR_START_MIN_HOURS = 49;

    /** @var array{at: CarbonImmutable|null}|null */
    private ?array $switchedOn = null;

    /** @var array<int, Subscription|null> */
    private array $subscriptions = [];

    /** @var array<int, ChoirTrial|null> by director */
    private array $trials = [];

    public function __construct(private readonly Flags $flags) {}

    public function on(): bool
    {
        return $this->flags->on(self::FLAG);
    }

    /** 403 plus_required saying the choir's plan is paused: the app shows "Ask your director", nothing to buy. */
    public static function refusal(): Refusal
    {
        return new Refusal(403, 'plus_required', ['reason' => 'plan_paused']);
    }

    /** The group's plan subscription's Cashier type, on its director's account. */
    public static function type(Group|int $group): string
    {
        return self::PREFIX.($group instanceof Group ? $group->id : $group);
    }

    /** The group a plan subscription's type names, or null for another subscription. */
    public static function groupIdOf(?string $type): ?int
    {
        return is_string($type) && preg_match('/^'.self::PREFIX.'(\d+)$/', $type, $m) === 1 ? (int) $m[1] : null;
    }

    /** The plan a Stripe price is (config billing.choir.plans), or null. */
    public static function planOfPrice(?string $price): ?string
    {
        foreach (self::PLANS as $plan) {
            $configured = (string) config('billing.choir.plans.'.$plan.'.price');

            if ($configured !== '' && $configured === $price) {
                return $plan;
            }
        }

        return null;
    }

    public static function singers(string $plan): int
    {
        return (int) config('billing.choir.plans.'.$plan.'.singers');
    }

    /** The group's latest plan subscription, whatever its state, or null when none was ever started. */
    public function subscription(Group $group): ?Subscription
    {
        if (array_key_exists($group->id, $this->subscriptions)) {
            return $this->subscriptions[$group->id];
        }

        return $this->subscriptions[$group->id] = Subscription::query()->with('items')->where('user_id', $group->director_id)->where('type', self::type($group))->latest('created_at')->latest('id')->first();
    }

    /** A plan set by hand that hasn't ended. */
    public function override(Group $group): ?string
    {
        return in_array($group->plan_override, self::OVERRIDES, true) && ($group->plan_until === null || $group->plan_until->isFuture()) ? $group->plan_override : null;
    }

    /** Paid for now: a plan set by hand, or a subscription that's valid and not an overdue invoice. */
    public function paid(Group $group): bool
    {
        return $this->override($group) !== null || $this->running($group, $this->subscription($group));
    }

    private function running(Group $group, ?Subscription $subscription): bool
    {
        return $subscription !== null && ($subscription->valid() || $subscription->pastDue()) && ! $this->overdue($group);
    }

    /** An invoice not paid by its due date: the plan pauses. */
    public function overdue(Group $group): bool
    {
        return $group->invoice_due_at !== null && $group->invoice_due_at->isPast();
    }

    /** The plan's name: a hand-set one, the subscription's price's, or null (a trial, or none). */
    public function plan(Group $group): ?string
    {
        if (($override = $this->override($group)) !== null) {
            return $override;
        }

        $subscription = $this->subscription($group);

        if ($subscription === null || ! $this->paid($group)) {
            return null;
        }

        // One price: the subscription carries it; with several, Cashier leaves it null and the first item has it.
        $item = $subscription->items->first();

        return self::planOfPrice($subscription->stripe_price ?? ($item instanceof SubscriptionItem ? $item->stripe_price : null));
    }

    public function status(Group $group): string
    {
        $subscription = $this->subscription($group);

        if ($this->paid($group)) {
            return match (true) {
                $this->override($group) !== null => 'active',
                $subscription?->pastDue() === true => 'past_due',
                $subscription?->onGracePeriod() === true => 'canceled',
                default => 'active',
            };
        }

        return $this->trialRunning($group) ? 'trial' : 'paused';
    }

    /**
     * When a plan chosen now would start its paid year: the trial's end while the trial runs and ends more than
     * YEAR_START_MIN_HOURS away, so the free days are kept; null for "now" (no trial left, or too little of it).
     */
    public function yearStartsAt(Group $group): ?CarbonImmutable
    {
        if ($this->paid($group) || ! $this->trialRunning($group)) {
            return null;
        }

        $end = $this->trial($group)?->ends_at;

        return $end !== null && $end->gt(now()->addHours(self::YEAR_START_MIN_HOURS)) ? CarbonImmutable::parse($end) : null;
    }

    /** Whether the group's director's trial covers it now (any group of theirs, while it runs). */
    public function trialRunning(Group $group): bool
    {
        return $this->trial($group)?->ends_at->isFuture() === true;
    }

    /**
     * The director's trial: started with their first group (or the day the switch first went on, for a group made
     * before), made the first time it's asked for. Null while the switch is off.
     */
    public function trial(Group $group): ?ChoirTrial
    {
        $on = $this->switchedOnAt();

        if ($on === null) {
            return null;
        }

        if (array_key_exists($group->director_id, $this->trials)) {
            return $this->trials[$group->director_id];
        }

        $trial = ChoirTrial::query()->where('user_id', $group->director_id)->first();

        if ($trial === null) {
            $first = Group::query()->where('director_id', $group->director_id)->oldest('created_at')->oldest('id')->first() ?? $group;
            $start = CarbonImmutable::parse($first->created_at ?? now());
            $start = $start->lt($on) ? $on : $start;

            try {
                $trial = ChoirTrial::query()->create(['user_id' => $group->director_id, 'first_group_id' => $first->id, 'started_at' => $start, 'ends_at' => $start->addDays(self::TRIAL_DAYS)]);
                app(RecordCounts::class)->server('choir_trial_started', true, null);
            } catch (UniqueConstraintViolationException) {
                $trial = ChoirTrial::query()->where('user_id', $group->director_id)->firstOrFail();
            }
        }

        return $this->trials[$group->director_id] = $trial;
    }

    /**
     * The first rehearsal date set during the trial fixes its end: two weeks after it, never sooner than the 30 days it
     * had without one, and at most 60 days from its start (Hillel, 2026-11-29: setting an early rehearsal never shortens
     * the trial). Later dates don't move it.
     */
    public function rehearsalSet(Group $group): void
    {
        if ($group->rehearsal_on === null || ! $this->on()) {
            return;
        }

        $trial = $this->trial($group);

        if ($trial === null || $trial->rehearsal_on !== null || ! $trial->ends_at->isFuture() || $group->rehearsal_on->lt(now()->startOfDay())) {
            return;
        }

        $end = CarbonImmutable::parse($group->rehearsal_on->toDateString(), 'UTC')->addDays(self::AFTER_REHEARSAL_DAYS + 1)->startOfDay();
        $start = CarbonImmutable::parse($trial->started_at);
        $floor = $start->addDays(self::TRIAL_DAYS);
        $cap = $start->addDays(self::TRIAL_MAX_DAYS);
        $end = $end->lt($floor) ? $floor : $end;
        $trial->forceFill(['rehearsal_on' => $group->rehearsal_on->toDateString(), 'ends_at' => $end->lt($cap) ? $end : $cap])->save();
        $this->trials[$group->director_id] = $trial;
        $this->keepFreeDays($group->director_id, CarbonImmutable::parse($trial->ends_at));
    }

    /**
     * A plan chosen in the trial before its rehearsal moved the trial's end: its paid year moves with it, so no free day
     * is lost (Stripe's trial on the subscription, and an invoice's due date, 30 days after it).
     */
    private function keepFreeDays(int $directorId, CarbonImmutable $end): void
    {
        foreach (Group::query()->where('director_id', $directorId)->get() as $group) {
            $subscription = $this->subscription($group);

            if ($subscription === null || $subscription->onTrial() !== true || $subscription->trial_ends_at === null || ! $subscription->trial_ends_at->lt($end)) {
                continue;
            }

            try {
                app(BillingGateway::class)->extendChoirTrial($subscription, $end);
            } catch (Throwable $e) {
                // Stripe unreachable: the year starts at the earlier end, as chosen; the rehearsal date stands.
                report($e);

                continue;
            }

            if ($group->invoice_due_at !== null) {
                $group->forceFill(['invoice_due_at' => $end->addDays(ManagePlan::INVOICE_DAYS)])->save();
            }
            $this->forget($group->id);
        }
    }

    /** The most singers the group may have now. */
    public function limit(Group $group): int
    {
        if ($this->override($group) !== null) {
            return max(1, (int) $group->plan_limit);
        }

        $plan = $this->plan($group);

        return $plan !== null ? self::singers($plan) : self::TRIAL_LIMIT;
    }

    public function used(Group $group): int
    {
        return GroupMember::query()->where('group_id', $group->id)->where('role', GroupMember::MEMBER)->count();
    }

    /** Whether one more singer may join: only a group whose plan is full refuses. */
    public function full(Group $group): bool
    {
        return $this->on() && $this->status($group) !== 'paused' && $this->used($group) >= $this->limit($group);
    }

    /**
     * Whether the person may practise and record in the group with the switch on: their own Plus, or the group on a
     * trial or a plan.
     */
    public function mayPractise(User $user, Group $group): bool
    {
        return app(Plans::class)->ownPlan($user) === 'plus' || $this->status($group) !== 'paused';
    }

    /**
     * groups.show's `plan`: everything for the director, the status alone for a member; null while the switch is off.
     *
     * @return array<string, mixed>|null
     */
    public function view(Group $group, bool $director): ?array
    {
        if (! $this->on()) {
            return null;
        }

        $status = $this->status($group);

        if (! $director) {
            return ['status' => $status];
        }

        $trial = $this->trial($group);
        $subscription = $this->subscription($group);
        $trialEnds = $status === 'trial' ? $trial?->ends_at : null;

        return [
            'status' => $status,
            'plan' => $this->plan($group),
            'limit' => $this->limit($group),
            'used' => $this->used($group),
            'trialEndsAt' => $trialEnds?->utc()->toIso8601ZuluString(),
            'rehearsalAt' => $status === 'trial' ? $trial?->rehearsal_on?->toDateString() : null,
            'trialUsedWith' => $status === 'paused' && $trial !== null && $trial->first_group_id !== $group->id ? $trial->firstGroup?->name : null,
            'endsAt' => $status === 'canceled' ? $subscription?->ends_at?->utc()->toIso8601ZuluString() : null,
            'invoiced' => $status === 'active' && $group->invoice_due_at !== null,
            // Its invoice's due date while it's invoiced (sent at the year's start; the billing email stays on Stripe's side).
            'invoiceDueAt' => $status === 'active' && $group->invoice_due_at !== null ? $group->invoice_due_at->utc()->toIso8601ZuluString() : null,
            'renewal' => $this->renewal($group, $status, $subscription),
            // When its paid year starts: in the trial, if a plan were chosen now (null: today); with a plan chosen in the
            // trial, the trial's end, when the card is charged or the invoice is sent.
            'yearStartsAt' => ($status === 'trial' ? $this->yearStartsAt($group) : ($subscription?->onTrial() === true ? $subscription->trial_ends_at : null))?->utc()->toIso8601ZuluString(),
            'offer' => $status === 'trial' ? $this->offer($trial) : null,
        ];
    }

    /**
     * When a paid plan renews and at what (the UX review's item 8): Stripe's period end and the plan's price in the
     * subscription's currency, written in the page's language. Null when nothing renews: canceled (endsAt says it), a plan
     * set by hand, a plan chosen in the trial before its year starts (yearStartsAt says it), or before Stripe has said.
     *
     * @return array{at: string, price: string, taxIncluded: bool}|null
     */
    private function renewal(Group $group, string $status, ?Subscription $subscription): ?array
    {
        if (! in_array($status, ['active', 'past_due'], true) || $this->override($group) !== null || $subscription === null || $subscription->onTrial() || $subscription->onGracePeriod()) {
            return null;
        }

        $plan = $this->plan($group);
        $prices = $group->plan_currency === null ? null : Prices::choirPlans($group->plan_currency);

        if ($group->plan_renews_at === null || $prices === null || ! in_array($plan, self::PLANS, true)) {
            return null;
        }

        return [
            'at' => $group->plan_renews_at->utc()->toIso8601ZuluString(),
            'price' => $prices[$plan === 'choir_25' ? 'choir25' : 'choir60'],
            'taxIncluded' => $prices['taxIncluded'],
        ];
    }

    /**
     * Stripe's word on a plan subscription (created or updated): its currency and its current period's end, for the
     * renewal line. A period's end sits on its item in Stripe's newer shape, on the subscription in the older one.
     *
     * @param  array<string, mixed>  $subscription
     */
    public function keepPeriod(int $groupId, array $subscription): void
    {
        $currency = $subscription['currency'] ?? null;
        $end = $subscription['items']['data'][0]['current_period_end'] ?? $subscription['current_period_end'] ?? null;

        Group::query()->whereKey($groupId)->update(array_filter([
            'plan_currency' => is_string($currency) && in_array($currency, Prices::CURRENCIES, true) ? $currency : null,
            'plan_renews_at' => is_int($end) ? Carbon::createFromTimestamp($end) : null,
        ], static fn (mixed $value): bool => $value !== null));
    }

    /** Which plan sheet is due in a trial: its last days, or the day after its rehearsal. */
    private function offer(?ChoirTrial $trial): ?string
    {
        if ($trial === null) {
            return null;
        }

        if (now()->gte($trial->ends_at->copy()->subDays(self::END_OFFER_DAYS))) {
            return 'trial_end';
        }

        return $trial->rehearsal_on !== null && now()->gte($trial->rehearsal_on->copy()->addDay()->startOfDay()) ? 'trial_rehearsal' : null;
    }

    /**
     * Whether the person directs a group on a paid plan now (not a trial): one Plus per paid plan, the director's. A plan
     * chosen in the trial brings Plus when its paid year starts, at the trial's end. (App\Support\Admin\PlusQuery keeps
     * this rule for lists.)
     */
    public function directsPaid(User $user): bool
    {
        return $this->paidGroups($user) !== [];
    }

    /**
     * The last day of the Plus directing gives, when every paid plan of theirs is set to end (canceled, or set by hand until
     * a day). Null while one goes on, and with none.
     */
    public function directsPaidUntil(User $user): ?Carbon
    {
        $last = null;

        foreach ($this->paidGroups($user) as [$group, $subscription]) {
            $end = $this->override($group) !== null ? $group->plan_until : $subscription?->ends_at;

            if ($end === null) {
                return null;
            }

            $last = $last === null || $end->gt($last) ? Carbon::instance($end) : $last;
        }

        return $last;
    }

    /**
     * The groups the person directs on a paid plan now, each with its subscription. A list loads `directedGroups` and
     * `subscriptions` for everyone at once; they're read from there, with no query for each person.
     *
     * @return list<array{Group, Subscription|null}>
     */
    private function paidGroups(User $user): array
    {
        if (! $user->exists || ! $this->on()) {
            return [];
        }

        $loaded = $user->relationLoaded('directedGroups') && $user->relationLoaded('subscriptions');
        $paid = [];

        foreach ($loaded ? $user->directedGroups : Group::query()->where('director_id', $user->id)->get() as $group) {
            $subscription = $loaded ? self::loadedSubscription($user, $group) : $this->subscription($group);

            if (($this->override($group) !== null || $this->running($group, $subscription)) && $subscription?->onTrial() !== true) {
                $paid[] = [$group, $subscription];
            }
        }

        return $paid;
    }

    /** The group's latest plan subscription, as subscription() finds it, among its director's loaded ones. */
    private static function loadedSubscription(User $director, Group $group): ?Subscription
    {
        $latest = $director->subscriptions->where('type', self::type($group))->sortBy([['created_at', 'desc'], ['id', 'desc']])->first();

        return $latest instanceof Subscription ? $latest : null;
    }

    /**
     * Whether the person needs the choir's plan to sing this song: the switch on, a choir's own song (a person's
     * template, not public, not on a link, not a listed Idea) they reach only through groups they sing in, every one
     * paused for them. Library songs never do.
     */
    public function needsPlanFor(User $user, Template $template): bool
    {
        if (! $this->on() || $template->owner_id === null || $template->owner_id === $user->id || $template->isPublic() || $template->visibility === 'unlisted' || app(Ideas::class)->isListedFor($template)) {
            return false;
        }

        $groups = Group::query()->whereIn('id', GroupSong::query()->where('template_id', $template->id)->select('group_id'))
            ->whereHas('members', fn ($query) => $query->where('user_id', $user->id))->get();

        return $groups->isNotEmpty() && $groups->every(fn (Group $group): bool => ! $this->mayPractise($user, $group));
    }

    public function ensurePlanFor(User $user, Template $template): void
    {
        if ($this->needsPlanFor($user, $template)) {
            throw self::refusal();
        }
    }

    /**
     * After Stripe's word on a plan subscription: read again, and a plan's first payment counted by its plan. An
     * invoiced plan is active from the request, before anyone has paid: it counts when its invoice is paid
     * (invoicePaid, director path fix 8).
     */
    public function subscriptionChanged(int $groupId, bool $started, ?string $status, ?string $price, bool $invoiced = false): void
    {
        $this->forget($groupId);

        if ($started && ! $invoiced && in_array($status, ['active', 'trialing'], true)) {
            app(RecordCounts::class)->server('choir_paid:'.(self::planOfPrice($price) ?? 'choir_25'), true, null);
            app(RecordCounts::class)->server('choir_card_chosen', true, null);
        }
    }

    /**
     * An invoiced plan's invoice is paid: it no longer pauses. Its first payment is counted and goes to the admins.
     *
     * @param  array<string, mixed>  $invoice  Stripe's paid invoice
     */
    public function invoicePaid(int $groupId, array $invoice = []): void
    {
        $cleared = Group::query()->whereKey($groupId)->whereNotNull('invoice_due_at')->update(['invoice_due_at' => null]);
        $this->forget($groupId);

        // The invoiced plan's first payment (a card plan counted at its start; a later year's invoice clears nothing).
        $group = $cleared > 0 ? Group::query()->find($groupId) : null;

        if ($group !== null) {
            app(RecordCounts::class)->server('choir_paid:'.($this->plan($group) ?? 'choir_25'), true, null);
            app(RecordCounts::class)->server('choir_invoice_paid', true, null);
            app(ChoirSaleEmail::class)->paid('invoice_paid', $group, $this->plan($group) ?? 'choir_25', $invoice);
        }
    }

    public function forget(?int $groupId = null): void
    {
        $this->trials = [];

        if ($groupId !== null) {
            unset($this->subscriptions[$groupId]);
        }
    }

    /** The plan subscription to cancel when its group goes (deleted, or with its director's account), if still paid. */
    public function cancellable(Group $group): ?Subscription
    {
        $subscription = $this->subscription($group);

        return $subscription !== null && $subscription->valid() && ! $subscription->onGracePeriod() ? $subscription : null;
    }

    /**
     * The moment the switch first went from off to on (its audit entry, so turning it off and on again never gives a
     * second start), or null while it's off.
     */
    public function switchedOnAt(): ?CarbonImmutable
    {
        if (! $this->on()) {
            return null;
        }

        if ($this->switchedOn === null) {
            $on = AuditLog::query()->where('action', 'flag.'.self::FLAG)->oldest('id')->get(['before', 'after', 'created_at'])
                ->first(static fn (AuditLog $log): bool => ($log->before['value'] ?? 'off') === 'off' && ($log->after['value'] ?? null) === 'on');
            $at = $on->created_at ?? Flag::query()->where('name', self::FLAG)->value('updated_at');
            $this->switchedOn = ['at' => $at === null ? CarbonImmutable::now() : CarbonImmutable::parse($at)];
        }

        return $this->switchedOn['at'];
    }
}
