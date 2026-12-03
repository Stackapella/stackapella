<?php

declare(strict_types=1);

namespace App\Support\School;

use App\Actions\Counts\RecordCounts;
use App\Actions\School\SchoolSaleEmail;
use App\Models\SchoolLicense;
use App\Models\User;
use App\Support\Flags;
use App\Support\Pages\Prices;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Laravel\Cashier\Subscription;

/**
 * The class licence (docs/class-license-plan.md; docs/plus-sales-plan.md section 3): a teacher's licence is its own
 * Cashier subscription (type school_<id>), yearly, by card or invoice; while it holds, the teacher's seat allowance has
 * class_seats (60) more students. Its states: active, canceled (still holding to its year's end), past_due (a card
 * that failed, Stripe retrying), unpaid (an invoice past its due date), ended. Renewal and cancelling are Stripe's
 * (the billing portal), as a choir plan's.
 */
final class ClassLicenses
{
    public const STATUSES = ['active', 'canceled', 'past_due', 'unpaid', 'ended'];

    public function __construct(private readonly Flags $flags) {}

    /** Self-serve: both switches on (schools, class_license). */
    public function on(): bool
    {
        return $this->flags->on('schools') && $this->flags->on('class_license');
    }

    public static function price(): string
    {
        return (string) config('billing.choir.class_price');
    }

    public static function seatsEach(): int
    {
        return (int) config('billing.choir.class_seats', 60);
    }

    public function subscription(SchoolLicense $license): ?Subscription
    {
        $subscription = $license->teacher->subscriptions()->where('type', $license->type())->latest('id')->first();

        return $subscription instanceof Subscription ? $subscription : null;
    }

    /**
     * Whether it adds its students now: a valid subscription (active, canceled but still in its year, or a card's
     * retry while Stripe allows it), and an invoice not past its due date.
     */
    public function holds(SchoolLicense $license): bool
    {
        return self::holdingStatus($this->status($license));
    }

    /** Its state; `$subscription` when it's already loaded (Admin's list), else read. */
    public function status(SchoolLicense $license, ?Subscription $subscription = null, bool $loaded = false): string
    {
        $subscription = $loaded ? $subscription : $this->subscription($license);

        return match (true) {
            $subscription === null || ! $subscription->valid() && ! $subscription->pastDue() => 'ended',
            $license->invoice_due_at !== null && $license->invoice_due_at->isPast() => 'unpaid',
            $subscription->pastDue() => 'past_due',
            $subscription->onGracePeriod() => 'canceled',
            default => 'active',
        };
    }

    /**
     * The teacher's licences that were bought (a Checkout left unfinished has no subscription and isn't listed),
     * newest first, each with its subscription, read in two queries.
     *
     * @return list<array{0: SchoolLicense, 1: Subscription|null}>
     */
    public function loaded(User $teacher): array
    {
        $subscriptions = Subscription::query()->where('user_id', $teacher->id)->where('type', 'like', SchoolLicense::TYPE.'%')->orderBy('id')->get()->keyBy('type');
        $ids = array_values(array_filter(array_map(static fn (mixed $t): ?int => SchoolLicense::idOf(is_string($t) ? $t : null), $subscriptions->keys()->all())));

        if ($ids === []) {
            return [];
        }

        return array_values(SchoolLicense::query()->where('teacher_id', $teacher->id)->whereIn('id', $ids)->latest('id')->get()
            ->map(static function (SchoolLicense $license) use ($subscriptions): array {
                $subscription = $subscriptions->get($license->type());

                return [$license, $subscription instanceof Subscription ? $subscription : null];
            })->all());
    }

    /**
     * @return Collection<int, SchoolLicense>
     */
    public function of(User $teacher): Collection
    {
        return collect($this->loaded($teacher))->map(static fn (array $pair): SchoolLicense => $pair[0])->values();
    }

    /** How many of the teacher's licences hold now. */
    public function holding(User $teacher): int
    {
        return count(array_filter($this->loaded($teacher), fn (array $pair): bool => self::holdingStatus($this->status($pair[0], $pair[1], true))));
    }

    public static function holdingStatus(string $status): bool
    {
        return in_array($status, ['active', 'canceled', 'past_due'], true);
    }

    /**
     * How many licences hold now for each of these teachers, in two queries (Admin's list).
     *
     * @param  list<int>  $teacherIds
     * @return array<int, int>
     */
    public function holdingFor(array $teacherIds): array
    {
        if ($teacherIds === []) {
            return [];
        }

        $subscriptions = Subscription::query()->whereIn('user_id', $teacherIds)->where('type', 'like', SchoolLicense::TYPE.'%')->orderBy('id')->get()->keyBy('type');
        $ids = array_values(array_filter(array_map(static fn (mixed $t): ?int => SchoolLicense::idOf(is_string($t) ? $t : null), $subscriptions->keys()->all())));
        $out = [];

        foreach (SchoolLicense::query()->whereIn('id', $ids)->get() as $license) {
            $subscription = $subscriptions->get($license->type());

            if (self::holdingStatus($this->status($license, $subscription instanceof Subscription ? $subscription : null, true))) {
                $out[$license->teacher_id] = ($out[$license->teacher_id] ?? 0) + 1;
            }
        }

        return $out;
    }

    /** The students the teacher's licences add to their seat allowance now. */
    public function seats(User $teacher): int
    {
        return $this->holding($teacher) * self::seatsEach();
    }

    /**
     * @return array{id: int, status: string, method: string, seats: int, currency: string, renewsAt: string|null, endsAt: string|null, invoiceDueAt: string|null, createdAt: string|null}
     */
    public function view(SchoolLicense $license, ?Subscription $subscription = null, bool $loaded = false): array
    {
        $subscription = $loaded ? $subscription : $this->subscription($license);
        $status = $this->status($license, $subscription, true);

        return [
            'id' => $license->id,
            'status' => $status,
            'method' => $license->method,
            'seats' => self::seatsEach(),
            'currency' => $license->currency,
            'renewsAt' => $status === 'active' ? $license->renews_at?->utc()->toIso8601ZuluString() : null,
            'endsAt' => $status === 'canceled' ? $subscription?->ends_at?->utc()->toIso8601ZuluString() : null,
            'invoiceDueAt' => $license->invoice_due_at?->utc()->toIso8601ZuluString(),
            'createdAt' => $license->created_at?->utc()->toIso8601ZuluString(),
        ];
    }

    /**
     * Each currency's yearly price as the page's language writes it, and whether tax is in it.
     *
     * @return list<array{currency: string, amountCents: int, price: string, taxInclusive: bool}>
     */
    public static function prices(string $locale = 'en'): array
    {
        $out = [];

        foreach ((array) config('billing.choir.class_amounts') as $currency => $cents) {
            $out[] = ['currency' => (string) $currency, 'amountCents' => (int) $cents, 'price' => Prices::format((int) $cents, (string) $currency, $locale),
                'taxInclusive' => (bool) config('billing.choir.plan_amounts.'.$currency.'.tax_inclusive', false)];
        }

        return $out;
    }

    /**
     * Stripe's subscription event: its period kept, and a card licence's start counted and sent to the admins.
     *
     * @param  array<string, mixed>  $subscription  Stripe's subscription
     */
    public function subscriptionChanged(int $licenseId, array $subscription, bool $started): void
    {
        $license = SchoolLicense::query()->with('teacher')->find($licenseId);

        if ($license === null) {
            return;
        }

        $end = $subscription['items']['data'][0]['current_period_end'] ?? $subscription['current_period_end'] ?? null;
        $currency = $subscription['currency'] ?? null;
        $license->forceFill(array_filter([
            'renews_at' => is_int($end) ? Carbon::createFromTimestamp($end) : null,
            'currency' => is_string($currency) && in_array($currency, Prices::CURRENCIES, true) ? $currency : null,
        ], static fn (mixed $v): bool => $v !== null))->save();

        $invoiced = ($subscription['collection_method'] ?? null) === 'send_invoice';

        if ($started && ! $invoiced && in_array($subscription['status'] ?? null, ['active', 'trialing'], true)) {
            app(RecordCounts::class)->server('class_license_card', true, null);
            app(SchoolSaleEmail::class)->send('card', $license, (int) config('billing.choir.class_amounts.'.$license->currency, 0), (string) ($subscription['id'] ?? $license->id));
        }
    }

    /**
     * An invoiced licence's invoice paid: no longer due. Its first payment is counted and goes to the admins.
     *
     * @param  array<string, mixed>  $invoice  Stripe's paid invoice
     */
    public function invoicePaid(int $licenseId, array $invoice): void
    {
        $cleared = SchoolLicense::query()->whereKey($licenseId)->whereNotNull('invoice_due_at')->update(['invoice_due_at' => null]);
        $license = $cleared > 0 ? SchoolLicense::query()->with('teacher')->find($licenseId) : null;

        if ($license !== null) {
            app(RecordCounts::class)->server('class_license_invoice_paid', true, null);
            app(SchoolSaleEmail::class)->send('invoice_paid', $license, (int) ($invoice['amount_paid'] ?? 0), (string) ($invoice['id'] ?? $license->id));
        }
    }
}
