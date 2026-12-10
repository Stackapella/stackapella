<?php

declare(strict_types=1);

namespace App\Actions\Growth;

use App\Actions\Counts\Funnel;
use App\Support\Stats\GrowthStart;
use App\Support\Stats\ReportDay;
use Illuminate\Support\Carbon;

/**
 * Admin > Growth's "First week" card (admin.growth.firstWeek; docs/first-week-plan.md, "How we'd read it"): coming
 * back the next day, in week one and on day 7, each against the new devices of the days it can follow, and the first
 * week's own counts, over 14 or 28 days beside the period before. Anonymous daily counts only; a device isn't a
 * person and nothing links one day to another.
 */
final class FirstWeekGrowth
{
    /** The first week's own counts (docs/first-week-plan.md, "Backend"). */
    public const KINDS = ['chord_again_shown', 'chord_again_done', 'chord_again_up', 'skill_up_shown', 'week_then_now_shown', 'week_then_now_played', 'week_cal_add',
        'h1_shown:chord', 'h1_shown:home', 'h1_open', 'h1_done'];

    /** Each return and how many days after arriving it follows (its new devices are that many days earlier). */
    private const BACK = ['back_d1' => 1, 'back_w1' => 1, 'back_d7' => 7];

    /**
     * @return array<string, mixed>
     */
    public function build(string $period): array
    {
        $days = $period === '28d' ? 28 : 14;
        $to = ReportDay::now()->startOfDay();
        $from = $to->copy()->subDays($days - 1);
        $beforeTo = $from->copy()->subDay();
        $beforeFrom = $beforeTo->copy()->subDays($days - 1);
        $floor = (int) config('counts.dropoffs.floor', 30);
        $shown = static fn (int $n): ?int => $n >= $floor ? $n : null;
        $rate = static fn (int $part, int $whole): ?float => $part >= $floor && $whole >= $floor ? round($part / $whole, 3) : null;

        // Every count the card reads, by day, in one query: from the earliest arrivals a return follows to today.
        // (One path's too, read 14 days back.)
        $byDay = app(GrowthStart::class)->counts()->whereBetween('day', [$beforeFrom->copy()->subDays(max([...self::BACK, ...OnePathGrowth::BACK]))->toDateString(), $to->toDateString()])
            ->whereIn('kind', [...array_keys(self::BACK), ...Funnel::ARRIVALS, ...self::KINDS, ...OnePathGrowth::kinds()])
            ->selectRaw('day, kind, sum(count) as n')->groupBy('day', 'kind')->get();
        $sum = static fn (array $kinds, Carbon $start, Carbon $end): int => (int) $byDay
            ->filter(static fn (object $row): bool => in_array($row->kind, $kinds, true) && (string) $row->day >= $start->toDateString() && (string) $row->day <= $end->toDateString())
            ->sum('n');

        $back = [];

        foreach (self::BACK as $kind => $after) {
            $now = $sum([$kind], $from, $to);
            $base = $sum(Funnel::ARRIVALS, $from->copy()->subDays($after), $to->copy()->subDays($after));
            $was = $sum([$kind], $beforeFrom, $beforeTo);
            $wasBase = $sum(Funnel::ARRIVALS, $beforeFrom->copy()->subDays($after), $beforeTo->copy()->subDays($after));
            $back[] = [
                'kind' => $kind, 'n' => $shown($now), 'newDevices' => $shown($base), 'rate' => $rate($now, $base),
                'before' => ['n' => $shown($was), 'newDevices' => $shown($wasBase), 'rate' => $rate($was, $wasBase)],
            ];
        }

        return [
            'period' => $days === 28 ? '28d' : '14d',
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'timezone' => ReportDay::zone(),
            'floor' => $floor,
            'back' => $back,
            'counts' => array_map(static fn (string $kind): array => ['kind' => $kind, 'n' => $shown($sum([$kind], $from, $to)), 'before' => $shown($sum([$kind], $beforeFrom, $beforeTo))], self::KINDS),
            // One path's own counts and its read (docs/practice-plan.md slice 1).
            'onePath' => OnePathGrowth::build($byDay, $from, $to, $beforeFrom, $beforeTo, $floor),
        ];
    }
}
