<?php

declare(strict_types=1);

namespace App\Support\Admin;

use App\Support\Billing\CheckoutCounts;
use App\Support\Stats\GrowthStart;
use Closure;
use Illuminate\Support\Collection;

/**
 * The way to a sale (Hillel's sales review, 2026-12-07), from the anonymous daily counts alone: who looked at the price
 * and from where, and each Checkout started, refused or failed at Stripe, by what was being bought. Totals only: nothing
 * here can tell one buyer from another.
 */
final class SalesCounts
{
    /**
     * @param  string  $from  the first day (Y-m-d, the report's timezone)
     * @return array{
     *     pages: array{pricing: int, directors: int},
     *     plusPage: list<array{from: string, count: int}>,
     *     sheet: array{shown: int, tapped: int},
     *     checkouts: list<array{kind: string, started: int, refused: int, failed: int}>,
     *     refusals: list<array{reason: string, count: int}>,
     *     stripeWindow: array{blocked: int, link: int}
     * }
     */
    public function since(string $from): array
    {
        return self::report(self::totals($from));
    }

    /**
     * The growth data's `sales`: the same, and Plus Checkouts started and paid by what led to them, the most started first,
     * those at nothing left out (counted from 2026-12-23, so an earlier sale isn't here). One read for both.
     *
     * @return array<string, mixed>
     */
    public function withReasons(string $from): array
    {
        $totals = self::totals($from);

        return [...self::report($totals), 'byReason' => self::byReason($totals)];
    }

    /**
     * @return Collection<string, mixed>
     */
    private static function totals(string $from): Collection
    {
        $kinds = ['sv_pricing', 'sv_directors', 'plus_sheet_shown', 'plus_sheet_tap', ...CheckoutCounts::kinds(), ...CheckoutCounts::serverKinds()];

        return app(GrowthStart::class)->counts()->whereIn('kind', $kinds)->where('day', '>=', $from)->selectRaw('kind, sum(count) as total')->groupBy('kind')->pluck('total', 'kind');
    }

    /**
     * @param  Collection<string, mixed>  $totals
     * @return array{
     *     pages: array{pricing: int, directors: int},
     *     plusPage: list<array{from: string, count: int}>,
     *     sheet: array{shown: int, tapped: int},
     *     checkouts: list<array{kind: string, started: int, refused: int, failed: int}>,
     *     refusals: list<array{reason: string, count: int}>,
     *     stripeWindow: array{blocked: int, link: int}
     * }
     */
    private static function report(Collection $totals): array
    {
        $of = static fn (string $kind): int => (int) ($totals[$kind] ?? 0);
        $places = self::most(CheckoutCounts::pageFrom(), static fn (string $place): int => $of('plus_page_shown:'.$place));
        $reasons = self::most(CheckoutCounts::REFUSED, static fn (string $reason): int => $of('checkout_refused:'.$reason));

        return [
            'pages' => ['pricing' => $of('sv_pricing'), 'directors' => $of('sv_directors')],
            'plusPage' => array_map(static fn (string $place, int $n): array => ['from' => $place, 'count' => $n], array_keys($places), array_values($places)),
            'sheet' => ['shown' => $of('plus_sheet_shown'), 'tapped' => $of('plus_sheet_tap')],
            'checkouts' => array_map(static fn (string $kind): array => ['kind' => $kind, 'started' => $of('checkout_started:'.$kind), 'refused' => $of('checkout_refused:'.$kind), 'failed' => $of('checkout_failed:'.$kind)], CheckoutCounts::KIND),
            'refusals' => array_map(static fn (string $reason, int $n): array => ['reason' => $reason, 'count' => $n], array_keys($reasons), array_values($reasons)),
            'stripeWindow' => ['blocked' => $of('checkout_open:blocked'), 'link' => $of('checkout_open:link')],
        ];
    }

    /**
     * @param  Collection<string, mixed>  $totals
     * @return list<array{from: string, started: int, paid: int}>
     */
    private static function byReason(Collection $totals): array
    {
        $rows = [];

        foreach (CheckoutCounts::pageFrom() as $moment) {
            $row = ['from' => $moment, 'started' => (int) ($totals['checkout_from:'.$moment] ?? 0), 'paid' => (int) ($totals['plus_bought:'.$moment] ?? 0)];

            if ($row['started'] + $row['paid'] > 0) {
                $rows[] = $row;
            }
        }

        usort($rows, static fn (array $a, array $b): int => [$b['started'], $b['paid']] <=> [$a['started'], $a['paid']]);

        return $rows;
    }

    /**
     * Those counted at all, the most first.
     *
     * @param  list<string>  $names
     * @param  Closure(string): int  $count
     * @return array<string, int>
     */
    private static function most(array $names, Closure $count): array
    {
        $counts = array_filter(array_combine($names, array_map($count, $names)));
        arsort($counts);

        return $counts;
    }
}
