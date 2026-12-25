<?php

declare(strict_types=1);

namespace App\Support\Pages;

/**
 * The first page of a song in lanes, as js/public/lanes.js makes every page (Hillel's drawings, 2026-12-24): each part a lane,
 * each note a block as long as it's held and as high as it's sung, its word on it. Written with the page, so the card
 * says its first bars before any script comes, and the script's own first page lands on the same places. Change one and
 * change the other: SongLanesTest and web/tests/lanes.test.js hold the same song to the same numbers.
 */
final class SongLanes
{
    /** More notes than this in one part's page of two bars, and the song shows a bar at a time. */
    private const int DENSE = 14;

    private const float EPS = 1e-6;

    /**
     * Each part's blocks on the first page, and which bars it shows. Null for a song that changes its time signature:
     * the script draws that one.
     *
     * @param  array<string, mixed>  $song  SongScore::notes()
     * @return array{last: int, parts: array<string, list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>>}|null
     */
    public static function first(array $song): ?array
    {
        $parts = [];
        foreach (array_filter((array) ($song['parts'] ?? []), 'is_array') as $part) {
            $parts[(string) ($part['key'] ?? '')] = array_values(array_filter((array) (((array) ($part['guide'] ?? []))['notes'] ?? []), static fn (mixed $note): bool => is_array($note) && is_numeric($note['pitch'] ?? null)));
        }
        $every = array_merge(...array_values($parts));
        if ($every === [] || (array) ($song['meters'] ?? []) !== []) {
            return null;
        }
        $end = max(array_map(static fn (array $note): float => (float) $note['beat'] + (float) $note['length'], $every));
        $pickup = (float) ($song['pickupBeats'] ?? 0);
        $bar = self::beatsPerBar(is_string($song['timeSignature'] ?? null) ? $song['timeSignature'] : '4/4');
        $count = max(1, (int) ceil(($end - $pickup) / $bar - self::EPS));
        $per = min($count, self::full($parts, $pickup, $bar) ? 1 : 2);
        $to = $pickup + $per * $bar;

        return ['last' => $per, 'parts' => array_map(static fn (array $notes): array => $notes === [] ? [] : self::blocks($notes, $to), $parts)];
    }

    /**
     * @param  non-empty-list<array<string, mixed>>  $notes
     * @return list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>
     */
    private static function blocks(array $notes, float $to): array
    {
        $pitches = array_map(static fn (array $note): float => (float) $note['pitch'], $notes);
        $high = max($pitches);
        $span = max(5.0, $high - min($pitches));
        $blocks = [];
        foreach ($notes as $note) {
            $from = (float) $note['beat'];
            if ($from >= $to - self::EPS) {
                continue;
            }
            $length = min($from + (float) $note['length'], $to) - $from;
            $blocks[] = [
                'beat' => round($from, 2),
                'length' => round($length, 2),
                'x' => round($from / $to * 100, 2),
                'w' => round($length / $to * 100, 2),
                'y' => round(($high - (float) $note['pitch']) / $span, 2),
                'word' => (string) preg_replace('/^[-_\s]+|[-_\s]+$/u', '', (string) ($note['lyric'] ?? '')),
            ];
        }

        return $blocks;
    }

    /**
     * Whether a page of two bars would crowd: more than DENSE notes in one part anywhere in the song.
     *
     * @param  array<string, list<array<string, mixed>>>  $parts
     */
    private static function full(array $parts, float $pickup, int $bar): bool
    {
        foreach ($parts as $notes) {
            $pages = array_count_values(array_map(static fn (array $note): int => max(0, (int) floor(((float) $note['beat'] - $pickup + self::EPS) / ($bar * 2))), $notes));
            if ($pages !== [] && max($pages) > self::DENSE) {
                return true;
            }
        }

        return false;
    }

    /** As the app counts them (js/theory.js beatsPerBar): 6/8 and 12/8 in dotted quarters. */
    private static function beatsPerBar(string $time): int
    {
        return ['4/4' => 4, '3/4' => 3, '6/8' => 2, '2/4' => 2, '12/8' => 4][$time] ?? 4;
    }
}
