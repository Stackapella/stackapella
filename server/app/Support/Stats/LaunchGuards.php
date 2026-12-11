<?php

declare(strict_types=1);

namespace App\Support\Stats;

use Illuminate\Support\Carbon;
use stdClass;

/**
 * The first song launch's guards (docs/first-song-plan.md, "Counts, guards and the read"; docs/launch-2026-12-12.md),
 * checked every day instead of by hand on days 3 and 7: each guard's rate over the last 7 whole days against 12-08 to
 * 12-11, before the launch. Down by a fifth or more is a flag naming the piece the plan switches off. Under MIN events on
 * either side it can't tell yet, and never flags (ai-voice, 2026-12-11). Anonymous daily totals only.
 *
 * @phpstan-type Guard array{key: string, now: array{n: int, of: int, rate: float|null}, before: array{n: int, of: int, rate: float|null}, verdict: 'holding'|'down'|'unknown', piece: string}
 */
final class LaunchGuards
{
    public const BASELINE = ['2026-12-08', '2026-12-11'];

    public const LAUNCH = '2026-12-12';

    /** Days the guards show in the digest after the launch (the plan reads days 3 and 7; a week's margin after). */
    public const SHOWN_DAYS = 21;

    public const WINDOW = 7;

    /** A fifth down is a flag. */
    public const DROP = 0.2;

    /** Fewer events than this on either side: can't tell yet. */
    public const MIN = 10;

    /**
     * Each guard: what's counted, out of what, and the piece the plan switches off when it drops.
     *
     * @var array<string, array{n: list<string>, of: list<string>, piece: string}>
     */
    public const GUARDS = [
        'lesson1' => ['n' => ['fl_d:1-comfortable'], 'of' => ['fl_s:1-comfortable'], 'piece' => 'the whole plan'],
        'first_note' => ['n' => ['f_note'], 'of' => ['fl_s:1-comfortable'], 'piece' => 'the hello\'s take (Admin), then arm B'],
        'accounts' => ['n' => ['ask_acct_course_yes'], 'of' => ['ask_acct_course_shown'], 'piece' => 'part 2 under Not now'],
        'lesson2' => ['n' => ['fl_d:1-match'], 'of' => ['fl_d:1-comfortable'], 'piece' => 'TURNS_UNIT_1, then FIRST_UNIT_NEW_END'],
    ];

    /** Whether the digest shows them on this report day: from the day after the launch, for SHOWN_DAYS. */
    public static function shownOn(string $day): bool
    {
        return $day > self::LAUNCH && $day <= Carbon::parse(self::LAUNCH)->addDays(self::SHOWN_DAYS)->toDateString();
    }

    /**
     * The guards as of a report day (its last whole day): the WINDOW days ending then, against the baseline.
     *
     * @return list<Guard>
     */
    public static function check(string $day): array
    {
        $from = max(self::LAUNCH, Carbon::parse($day)->subDays(self::WINDOW - 1)->toDateString());
        $kinds = array_values(array_unique(array_merge(...array_map(static fn (array $g): array => [...$g['n'], ...$g['of']], array_values(self::GUARDS)))));
        $rows = app(GrowthStart::class)->counts()->whereIn('kind', $kinds)
            ->where(static fn ($q) => $q->whereBetween('day', self::BASELINE)->orWhereBetween('day', [$from, $day]))
            ->selectRaw('day, kind, sum(count) as n')->groupBy('day', 'kind')->get();
        $sum = static function (array $kinds, string $start, string $end) use ($rows): int {
            return (int) $rows->filter(static function (stdClass $row) use ($kinds, $start, $end): bool {
                $d = substr((string) $row->day, 0, 10);

                return in_array($row->kind, $kinds, true) && $d >= $start && $d <= $end;
            })->sum('n');
        };
        $side = static function (array $guard, string $start, string $end) use ($sum): array {
            [$n, $of] = [$sum($guard['n'], $start, $end), $sum($guard['of'], $start, $end)];

            return ['n' => $n, 'of' => $of, 'rate' => $of > 0 ? round($n / $of, 3) : null];
        };

        $out = [];
        foreach (self::GUARDS as $key => $guard) {
            $now = $from <= $day ? $side($guard, $from, $day) : ['n' => 0, 'of' => 0, 'rate' => null];
            $before = $side($guard, ...self::BASELINE);
            $enough = min($now['n'], $now['of'], $before['n'], $before['of']) >= self::MIN && $now['rate'] !== null && $before['rate'] !== null && $before['rate'] > 0;
            $verdict = ! $enough ? 'unknown' : ($now['rate'] <= $before['rate'] * (1 - self::DROP) ? 'down' : 'holding');
            $out[] = ['key' => $key, 'now' => $now, 'before' => $before, 'verdict' => $verdict, 'piece' => $guard['piece']];
        }

        return $out;
    }

    /**
     * The digest's table of them.
     *
     * @return array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>, tones: list<string>, toneColumn: int, note: string}
     */
    public static function table(string $day): array
    {
        $t = static fn (string $key, array $with = []): string => (string) __('ops.digest.guards.'.$key, $with);
        $rate = static fn (array $side): string => $side['rate'] === null ? '–' : round($side['rate'] * 100).'% ('.$side['n'].'/'.$side['of'].')';
        $guards = self::check($day);

        return [
            'title' => $t('title'),
            'head' => [$t('guard'), $t('now'), $t('before'), $t('verdict')],
            'rows' => array_map(static fn (array $g): array => [$t('names.'.$g['key']), $rate($g['now']), $rate($g['before']), match ($g['verdict']) {
                'down' => $t('down', ['piece' => $g['piece']]),
                'holding' => $t('holding'),
                default => $t('unknown'),
            }], $guards),
            'numbers' => [1, 2],
            'tones' => array_map(static fn (array $g): string => match ($g['verdict']) {
                'down' => 'bad', 'holding' => 'good', default => 'flat'
            }, $guards),
            'toneColumn' => 3,
            'note' => $t('note', ['min' => self::MIN]),
        ];
    }
}
