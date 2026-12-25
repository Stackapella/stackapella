<?php

declare(strict_types=1);

namespace App\Support\Pages;

/**
 * A lesson page's small picture (Hillel's drawings, 2026-12-24): the lesson's own first exercise as the app draws it, the
 * guide a ribbon and a voice's red line flown along it, the paper airplane at its end. Read from the course file's own
 * notes, waves and glides, so it's never a tune or a wave the lesson doesn't have. Decorative: it says nothing in words.
 *
 * @phpstan-type Line array{ribbons: list<string>, line: string, end: float}
 */
final class LessonLine
{
    public const WIDTH = 520;

    public const HEIGHT = 170;

    /** The line runs from here to there; the airplane stands after it. */
    private const FROM = 14.0;

    private const TO = 448.0;

    /** The most turns of a wave a picture holds: a longer hold is drawn shorter, at its true widths and with its speeds side by side as they are. */
    private const TURNS = 13;

    /** The most of an exercise a picture holds: its first notes, a phrase. */
    private const NOTES = 12;

    /**
     * The picture's paths, and how high the line ends (0 the top, 1 the foot); null for a lesson with nothing drawn as a line.
     *
     * @param  array<array-key, mixed>  $steps
     * @return Line|null
     */
    public static function of(array $steps): ?array
    {
        $exercises = array_values(array_filter(array_map(static fn (mixed $step): mixed => is_array($step) ? $step['exercise'] ?? null : null, $steps), 'is_array'));
        foreach ($exercises as $exercise) {
            $drawn = self::shapes(array_values(array_filter((array) ($exercise['target'] ?? []), 'is_array')));
            if ($drawn !== null) {
                return $drawn;
            }
        }
        foreach ($exercises as $exercise) {
            $drawn = self::notes((array) ($exercise['notes'] ?? []));
            if ($drawn !== null) {
                return $drawn;
            }
        }

        return null;
    }

    /**
     * Held shapes in their seconds: a straight line, a wave inside its width, a glide through its points.
     *
     * @param  list<array<array-key, mixed>>  $targets
     * @return Line|null
     */
    private static function shapes(array $targets): ?array
    {
        $targets = array_values(array_filter($targets, static fn (array $t): bool => in_array($t['kind'] ?? null, ['straight', 'wave', 'path', 'bloom'], true) && (float) ($t['seconds'] ?? 0) > 0));
        if ($targets === [] || array_filter($targets, static fn (array $t): bool => $t['kind'] !== 'straight') === []) {
            return $targets === [] ? null : ['ribbons' => [self::ribbon([[self::FROM, 85.0, 17.0], [self::TO, 85.0, 17.0]])], 'line' => 'M'.self::n(self::FROM).' 85H'.self::n(self::TO), 'end' => 0.5];
        }
        $secs = array_sum(array_map(static fn (array $t): float => (float) $t['seconds'], $targets));
        $points = array_merge(...array_map(static fn (array $t): array => array_map(static fn (mixed $p): float => (float) (is_array($p) ? $p[1] ?? 0 : 0), (array) ($t['points'] ?? [])), $targets));
        $middle = $points === [] ? 0.0 : (max($points) + min($points)) / 2;
        $scale = $points === [] ? 0.0 : 96 / max(4.0, max($points) - min($points)); // pixels a step
        $wide = max(1.0, ...array_map(static fn (array $t): float => (float) ($t['cents'] ?? ($t['kind'] === 'bloom' ? 50 : 0)), $targets));

        $turns = static fn (array $t): float => in_array($t['kind'], ['wave', 'bloom'], true) ? (float) ($t['hz'] ?? 5) * (float) $t['seconds'] : 0.0;
        $shorter = min(1.0, self::TURNS / max(1.0, array_sum(array_map($turns, $targets))));

        $edge = [];
        $line = [];
        $end = 85.0;
        $at = 0.0;
        $cycles = 0.0;
        foreach ($targets as $i => $target) {
            $long = (float) $target['seconds'];
            $steps = max(24, (int) round(220 * $long / $secs));
            for ($k = $i === 0 ? 0 : 1; $k <= $steps; $k++) {
                $u = $k / $steps;
                $x = self::FROM + ($at + $u * $long) / $secs * (self::TO - self::FROM);
                if ($target['kind'] === 'path') {
                    $y = 85 - (self::along((array) ($target['points'] ?? []), $u * $long) - $middle) * $scale;
                    $line[] = [$x, $end = $y];
                    $edge[] = [$x, $y, 15.0];

                    continue;
                }
                $cents = $target['kind'] === 'straight' ? 0.0 : (float) ($target['cents'] ?? 50);
                if ($target['kind'] === 'bloom') {
                    $straight = (float) ($target['straight'] ?? $long / 3);
                    $cents *= max(0.0, min(1.0, ($u * $long - $straight) / max(0.5, $long - $straight)));
                } elseif ($target['kind'] === 'wave' && is_numeric($targets[$i + 1]['cents'] ?? null)) {
                    $cents += ((float) $targets[$i + 1]['cents'] - $cents) * max(0.0, $u * 2 - 1); // eased into the next one's width
                }
                $cycles += $turns($target) * $shorter / $steps;
                $half = $cents / $wide * 42;
                $line[] = [$x, $end = 85 - $half * sin(2 * M_PI * $cycles)];
                $edge[] = [$x, 85.0, $half + 15];
            }
            $at += $long;
        }

        return ['ribbons' => [self::ribbon($edge)], 'line' => self::path($line), 'end' => round($end / self::HEIGHT, 3)];
    }

    /**
     * Notes as the app's bars, the line easing from one to the next.
     *
     * @param  array<array-key, mixed>  $notes
     * @return Line|null
     */
    private static function notes(array $notes): ?array
    {
        $notes = array_values(array_filter($notes, static fn (mixed $n): bool => is_array($n) && is_numeric($n['beat'] ?? null) && is_numeric($n['length'] ?? null) && is_numeric($n['step'] ?? null) && (float) $n['length'] > 0));
        $sung = array_values(array_filter($notes, static fn (array $n): bool => ! ($n['listenOnly'] ?? false)));
        $notes = array_slice($sung === [] ? $notes : $sung, 0, self::NOTES);
        if ($notes === []) {
            return null;
        }
        $steps = array_map(static fn (array $n): float => (float) $n['step'], $notes);
        $middle = (max($steps) + min($steps)) / 2;
        $scale = 96 / max(6.0, max($steps) - min($steps));
        $first = (float) $notes[0]['beat'];
        $last = max(array_map(static fn (array $n): float => (float) $n['beat'] + (float) $n['length'], $notes));
        $x = static fn (float $beat): float => self::FROM + ($beat - $first) / max(0.001, $last - $first) * (self::TO - self::FROM);

        $ribbons = [];
        $line = '';
        $was = 85.0;
        foreach ($notes as $i => $note) {
            $y = 85 - ((float) $note['step'] - $middle) * $scale;
            $from = $x((float) $note['beat']);
            $to = $x((float) $note['beat'] + (float) $note['length']);
            $ribbons[] = self::ribbon([[$from + 1.5, $y, 13.0], [max($from + 3, $to - 1.5), $y, 13.0]]);
            $ease = min(10.0, ($to - $from) / 3);
            if ($i === 0) {
                $line = 'M'.self::n($from).' '.self::n($y);
            } else {
                $line .= 'C'.self::n($from).' '.self::n($was).' '.self::n($from).' '.self::n($y).' '.self::n($from + $ease).' '.self::n($y);
            }
            $line .= 'H'.self::n($i === count($notes) - 1 ? $to : $to - $ease);
            $was = $y;
        }

        return ['ribbons' => $ribbons, 'line' => $line, 'end' => round($was / self::HEIGHT, 3)];
    }

    /** @param  array<array-key, mixed>  $points  a glide's [second, step] points, straight between them */
    private static function along(array $points, float $second): float
    {
        $points = array_values(array_filter($points, static fn (mixed $p): bool => is_array($p) && is_numeric($p[0] ?? null) && is_numeric($p[1] ?? null)));
        foreach ($points as $i => $point) {
            $next = $points[$i + 1] ?? null;
            if ($next === null || $second < (float) $next[0]) {
                $u = $next === null ? 0.0 : max(0.0, ($second - (float) $point[0]) / max(0.001, (float) $next[0] - (float) $point[0]));

                return (float) $point[1] + ($next === null ? 0.0 : ((float) $next[1] - (float) $point[1]) * (1 - cos(M_PI * $u)) / 2);
            }
        }

        return 0.0;
    }

    /** @param  list<array{float, float, float}>  $edge  where its middle is, and how far it reaches above and below */
    private static function ribbon(array $edge): string
    {
        $edge = count($edge) > 80 ? array_values(array_filter($edge, static fn (int $i): bool => $i % 3 === 0 || $i === count($edge) - 1, ARRAY_FILTER_USE_KEY)) : $edge;
        $over = array_map(static fn (array $e): array => [$e[0], $e[1] - $e[2]], $edge);
        $under = array_reverse(array_map(static fn (array $e): array => [$e[0], $e[1] + $e[2]], $edge));

        return self::path([...$over, ...$under]).'Z';
    }

    /** @param  list<array{float, float}>  $points */
    private static function path(array $points): string
    {
        return 'M'.implode('L', array_map(static fn (array $p): string => self::n($p[0]).' '.self::n($p[1]), $points));
    }

    private static function n(float $value): string
    {
        return (string) round($value, 1);
    }
}
