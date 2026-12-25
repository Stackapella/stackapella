<?php

declare(strict_types=1);

namespace App\Support\Site;

/** The numbers behind the small drawings beside a page's words: a lesson's rule as a wave, the drone's wobble, its pure intervals against the piano. */
final class SmallPictures
{
    /** A lesson's rule as a wave (courses/_rule-pic): `same` keeps its width, `half` grows smaller, `inside` is small in its ribbon. */
    public static function rule(string $rule): string
    {
        $path = 'M4 18';
        for ($k = 1; $k <= 96; $k++) {
            $u = $k / 96;
            $wide = match ($rule) {
                'half' => 12.0 - 8.5 * $u,
                'inside' => 5.0,
                default => 11.0,
            };
            $path .= 'L'.round(4 + 98 * $u, 1).' '.round(18 - $wide * sin($u * 8 * M_PI), 1);
        }

        return $path;
    }

    /** A held note that wobbles while it's out of tune and runs even once it's in (tools/_drone-picture): the outline of its band. */
    public static function wobble(): string
    {
        $over = $under = [];
        for ($k = 0; $k <= 100; $k++) {
            $half = $k >= 60 ? 13.0 : 13.0 - 9 * (1 - $k / 60) * (1 - cos($k / 60 * 6 * M_PI)) / 2;
            $over[] = ($k * 2).' '.round(20 - $half, 1);
            $under[] = ($k * 2).' '.round(20 + $half, 1);
        }

        return 'M'.implode('L', [...$over, ...array_reverse($under)]).'Z';
    }

    /**
     * A table's pure intervals as bars against the piano's line, each as long as its ratio says: its cents from the nearest hundred.
     *
     * @param  array<array-key, mixed>  $rows  name, ratio ("3:2") and what the table says of it
     * @return list<array{name: string, say: string, from: float, long: float}>
     */
    public static function pure(array $rows): array
    {
        $bars = [];
        foreach ($rows as $row) {
            [$name, $ratio, $say] = array_map(strval(...), array_values((array) $row));
            [$up, $down] = array_map(intval(...), explode(':', $ratio));
            $cents = 1200 * log($up / max(1, $down), 2);
            $bars[] = ['name' => $name, 'say' => $say, 'off' => round($cents - 100 * round($cents / 100), 2)];
        }
        $far = max(1.0, ...array_map(static fn (array $bar): float => abs($bar['off']), $bars));

        return array_map(static fn (array $bar): array => ['name' => $bar['name'], 'say' => $bar['say'],
            'from' => round(50 + min(0, $bar['off']) / $far * 46, 1), 'long' => round(abs($bar['off']) / $far * 46, 1)], $bars);
    }
}
