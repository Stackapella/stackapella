<?php

declare(strict_types=1);

namespace App\Actions\Growth;

use App\Support\Stats\GrowthStart;
use App\Support\Stats\ReportDay;
use Illuminate\Support\Carbon;
use stdClass;

/**
 * The growth pull's `launch` section (docs/launch-2026-12-12.md; ai-voice, 2026-12-11): the first song launch's reads in
 * one place, by day from two weeks before the launch day: the first song's days reached and done, the next-part emails,
 * the welcome back, One path, and units 1 and 2's first step before and after (SING2). Anonymous daily totals only, as
 * `daily` has them; nothing about anyone.
 */
final class LaunchGrowth
{
    /** The first song's parts, a day each, in order (web/course/first-song.json). */
    public const PARTS = ['held', 'tune', 'low', 'high'];

    /** Days before the launch day the section starts, so a read has its own before. */
    public const BEFORE_DAYS = 14;

    /** Units 1 and 2's lessons are the ones SING2 changes: the free course's first units. */
    public const SING2_UNITS = 2;

    /**
     * @return array<string, mixed>
     */
    public function build(Carbon $today): array
    {
        $launch = Carbon::parse((string) config('counts.launch_day', '2026-12-12'), ReportDay::zone())->startOfDay();
        $from = $launch->copy()->subDays(self::BEFORE_DAYS);
        $dates = [];
        for ($day = $from->copy(); $day->lte($today); $day->addDay()) {
            $dates[] = $day->toDateString();
        }

        $lessons = self::sing2Lessons();
        $groups = [
            'firstSong' => [
                ...array_merge(...array_map(static fn (string $part): array => ['fl_s:first-song-'.$part, 'fl_d:first-song-'.$part], self::PARTS)),
                'ys_line', 'ys_sung', 'ys_part:2', 'ys_part:3', 'ys_part:4', 'ys_share',
            ],
            'partEmails' => ['ys_email_on', 'ys_mail:1', 'ys_mail:2', 'ys_mail:3'],
            'welcomeBack' => ['hv_shown:back', 'hv_play:back', 'hv_auto:back', 'hv_end:back', 'hv_skip:back'],
            'onePath' => OnePathGrowth::kinds(),
        ];
        $sing2Kinds = array_merge(...array_map(static fn (string $id): array => ['fl_s:'.$id, 'fs_r:'.$id.'.1'], $lessons ?: ['none']));

        $rows = $dates === [] ? collect() : app(GrowthStart::class)->counts()->whereBetween('day', [$from->toDateString(), $today->toDateString()])
            ->whereIn('kind', [...array_merge(...array_values($groups)), ...$sing2Kinds])
            ->selectRaw('day, kind, sum(count) as n')->groupBy('day', 'kind')->get();
        $index = array_flip($dates);
        $byKind = [];
        foreach ($rows as $row) {
            /** @var stdClass $row */
            $day = substr((string) $row->day, 0, 10);
            if (isset($index[$day])) {
                $byKind[(string) $row->kind][$index[$day]] = (int) $row->n;
            }
        }
        $series = static fn (string $kind): array => array_map(static fn (int $i): int => $byKind[$kind][$i] ?? 0, array_keys($dates));
        $sum = static function (string $kind, string $start, string $end) use ($byKind, $dates): int {
            $n = 0;
            foreach ($dates as $i => $date) {
                if ($date >= $start && $date <= $end) {
                    $n += $byKind[$kind][$i] ?? 0;
                }
            }

            return $n;
        };

        $before = [$from->toDateString(), $launch->copy()->subDay()->toDateString()];
        $after = [$launch->toDateString(), $today->toDateString()];

        return [
            'launchDay' => $launch->toDateString(),
            'from' => $from->toDateString(),
            'to' => $today->toDateString(),
            'dates' => $dates,
            ...array_map(static fn (array $kinds): array => array_combine($kinds, array_map($series, $kinds)), $groups),
            // Units 1 and 2: of the singers who started each lesson, how many got past its first step, in the days before
            // the launch and since (SING2 turns on at the launch).
            'sing2' => array_map(static fn (string $id): array => [
                'lesson' => $id,
                'before' => ['started' => $sum('fl_s:'.$id, ...$before), 'pastFirstStep' => $sum('fs_r:'.$id.'.1', ...$before)],
                'after' => ['started' => $sum('fl_s:'.$id, ...$after), 'pastFirstStep' => $sum('fs_r:'.$id.'.1', ...$after)],
            ], $lessons),
        ];
    }

    /**
     * Units 1 and 2's lesson ids, in order (web/course/course.json).
     *
     * @return list<string>
     */
    private static function sing2Lessons(): array
    {
        $file = dirname(base_path()).'/web/course/course.json';
        $course = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        $ids = [];
        foreach (array_slice(is_array($course) ? (array) ($course['units'] ?? []) : [], 0, self::SING2_UNITS) as $unit) {
            foreach (is_array($unit) ? (array) ($unit['lessons'] ?? []) : [] as $lesson) {
                if (is_array($lesson) && is_string($lesson['id'] ?? null)) {
                    $ids[] = $lesson['id'];
                }
            }
        }

        return $ids;
    }
}
