<?php

declare(strict_types=1);

namespace App\Actions\Growth;

use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use stdClass;

/**
 * One path's numbers on Admin > Growth's First week card (docs/practice-plan.md slice 1, "Counts and the read"): its own
 * counts, and the read, devices back 14 days after starting the plan beside those that said Not now. The device keeps its
 * answer and its day, and sends pp_back_d14:<answer> on the 14th day after it and pp_day14:<answer> once in days 14 to 20;
 * each is read against the answers given 14 days earlier. Anonymous daily counts only.
 */
final class OnePathGrowth
{
    /** Its own counts, in the order the card lists them. */
    public const COUNTS = ['pp_offer_shown', 'pp_start', 'pp_not_now', 'pp_day_w1', 'pp_day_w2', 'pp_day_w3', 'pp_day_w4', 'pp_day_w5', 'pp_day_w6', 'pp_week6', 'pp_again', 'pp_also_tap'];

    /** The answers, and the count each is read against. */
    public const ANSWERS = ['start' => 'pp_start', 'not_now' => 'pp_not_now'];

    /** The returns, and the days after the answer each follows. */
    public const BACK = ['pp_back_d14' => 14, 'pp_day14' => 14];

    /**
     * Every kind the app may send.
     *
     * @return list<string>
     */
    public static function kinds(): array
    {
        $kinds = self::COUNTS;

        foreach (array_keys(self::BACK) as $back) {
            foreach (array_keys(self::ANSWERS) as $answer) {
                $kinds[] = $back.':'.$answer;
            }
        }

        return $kinds;
    }

    /**
     * From the First week card's counts by day (`$byDay`, rows of day, kind and n, from 14 days before `$beforeFrom`).
     *
     * @param  Collection<int, stdClass>  $byDay
     * @return array{counts: list<array{kind: string, n: int|null, before: int|null}>, read: list<array{answer: string, kind: string, n: int|null, answered: int|null, rate: float|null}>}
     */
    public static function build(Collection $byDay, Carbon $from, Carbon $to, Carbon $beforeFrom, Carbon $beforeTo, int $floor): array
    {
        $shown = static fn (int $n): ?int => $n >= $floor ? $n : null;
        $sum = static fn (string $kind, Carbon $start, Carbon $end): int => (int) $byDay
            ->filter(static fn (stdClass $row): bool => $row->kind === $kind && (string) $row->day >= $start->toDateString() && (string) $row->day <= $end->toDateString())
            ->sum('n');

        $read = [];

        foreach (self::ANSWERS as $answer => $base) {
            foreach (self::BACK as $back => $after) {
                $n = $sum($back.':'.$answer, $from, $to);
                $answered = $sum($base, $from->copy()->subDays($after), $to->copy()->subDays($after));
                $read[] = ['answer' => $answer, 'kind' => $back, 'n' => $shown($n), 'answered' => $shown($answered), 'rate' => $n >= $floor && $answered >= $floor ? round($n / $answered, 3) : null];
            }
        }

        return [
            'counts' => array_map(static fn (string $kind): array => ['kind' => $kind, 'n' => $shown($sum($kind, $from, $to)), 'before' => $shown($sum($kind, $beforeFrom, $beforeTo))], self::COUNTS),
            'read' => $read,
        ];
    }
}
