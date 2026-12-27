<?php

declare(strict_types=1);

namespace App\Support\Pages;

/**
 * How long a song is, said the same everywhere (the coordinator, 2026-12-27: Guide Me was 1:54 on its page and 1:55 on its
 * parts'): from its first beat to the end of its last note at its tempo, in whole seconds passed, as every player's clock
 * counts, so a player ends on the length it says. The ring after the last note isn't counted. web/js/bars.js (clock) is the
 * same rule in the browser, and both are held to web/tests/fixtures/song-lengths.json.
 */
final class SongLength
{
    /** Beats that are thirds add up to a hair under a whole second: that second has passed. */
    private const HAIR = 1e-6;

    /**
     * Where a song's last note ends, in beats.
     *
     * @param  array<string, mixed>  $data  the song file
     */
    public static function beats(array $data): float
    {
        $end = 0.0;
        foreach (array_filter((array) ($data['parts'] ?? []), 'is_array') as $part) {
            foreach (array_filter((array) ($part['guide']['notes'] ?? []), 'is_array') as $note) {
                $end = max($end, (float) ($note['beat'] ?? 0) + (float) ($note['length'] ?? 1));
            }
        }

        return $end;
    }

    /** How long these beats take, in seconds; none where there's no tempo. */
    public static function seconds(float $beats, float $tempo): float
    {
        return $tempo > 0 ? $beats * 60 / $tempo : 0.0;
    }

    /** The whole seconds passed. */
    public static function whole(float $seconds): int
    {
        return max(0, (int) floor($seconds + self::HAIR));
    }

    /** "2:54". */
    public static function clock(float $seconds): string
    {
        $whole = self::whole($seconds);

        return sprintf('%d:%02d', intdiv($whole, 60), $whole % 60);
    }
}
