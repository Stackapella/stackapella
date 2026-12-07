<?php

declare(strict_types=1);

namespace App\Support\Admin;

use App\Support\Billing\CheckoutCounts;
use App\Support\Stats\GrowthStart;
use Closure;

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
        $kinds = ['sv_pricing', 'sv_directors', 'plus_sheet_shown', 'plus_sheet_tap', ...CheckoutCounts::kinds(), ...CheckoutCounts::serverKinds()];
        $totals = app(GrowthStart::class)->counts()->whereIn('kind', $kinds)->where('day', '>=', $from)->selectRaw('kind, sum(count) as total')->groupBy('kind')->pluck('total', 'kind');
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
