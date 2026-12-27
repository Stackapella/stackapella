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
     * @param  bool  $words  one bar, not two, where a word of the two would have no room (beside()), as a song's card shows it
     * @return array{last: int, parts: array<string, list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>>}|null
     */
    public static function first(array $song, bool $words = false): ?array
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
        $shown = static fn (int $bars): array => array_map(static fn (array $notes): array => $notes === [] ? [] : self::blocks($notes, $pickup + $bars * $bar), $parts);
        $first = $shown($per);
        if ($words && $per === 2 && str_contains(implode(' ', array_merge(...array_values(array_map(self::beside(...), $first)))), 'ln-off')) {
            [$per, $first] = [1, $shown(1)];
        }

        return ['last' => $per, 'parts' => $first];
    }

    /** A phone's lane, in pixels: where each word stands is worked out for it (js/public/lanes.js has the same number). */
    private const float PHONE = 290.0;

    /** How far to either side of its note a word may stand to clear the next one, in pixels (js/public/lanes.js has the same number). */
    private const float ASIDE = 6.0;

    /**
     * Where each word of a page's blocks stands, a class for each: '' on its note; else beside it where the lane is narrow, under it or
     * (`ln-over`) over it, a little back or on where that clears the next (`ln-back`, `ln-on`), or `ln-off`, left off, where it would run into the notes or words next to it. `ln-r1` to `ln-r5` say how wide a
     * lane gives it its room on the note after all (css/paper-kit.css). A word is never cut. The script says the same (js/public/lanes.js,
     * besideNotes).
     *
     * @param  list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>  $blocks
     * @return list<string>
     */
    public static function beside(array $blocks): array
    {
        $boxes = array_map(static fn (array $b): array => ['from' => $b['x'] / 100 * self::PHONE, 'to' => ($b['x'] + $b['w']) / 100 * self::PHONE - 3, 'top' => 5 + $b['y'] * 20], $blocks);
        $placed = [];
        $classes = [];
        foreach ($blocks as $i => $b) {
            $letters = mb_strlen($b['word']);
            $need = $letters > 0 && $b['w'] > 0 ? ($letters * 8 + 5) / ($b['w'] / 100) : 0;
            if ($need <= 270) {
                $classes[] = '';

                continue;
            }
            $room = match (true) {
                $need <= 330 => 'ln-r1',
                $need <= 440 => 'ln-r2',
                $need <= 560 => 'ln-r3',
                $need <= 700 => 'ln-r4',
                $need <= 900 => 'ln-r5',
                default => 'ln-r0',
            };
            $middle = ($boxes[$i]['from'] + $boxes[$i]['to']) / 2;
            $class = "ln-off {$room}";
            $sides = $b['y'] >= 0.5 ? [true, false] : [false, true];
            foreach ([[$sides[0], 0.0], [$sides[0], -self::ASIDE], [$sides[0], self::ASIDE], [$sides[1], 0.0], [$sides[1], -self::ASIDE], [$sides[1], self::ASIDE]] as [$over, $aside]) {
                [$from, $to] = [$middle + $aside - $letters * 3.5, $middle + $aside + $letters * 3.5];
                $at = $boxes[$i]['top'] + ($over ? -15 : 31);
                if ($at < 0 || $at + 14 > 60 || $from < -6 || $to > self::PHONE + 6) {
                    continue;
                }
                foreach ($boxes as $j => $box) {
                    if ($j !== $i && min($to, $box['to']) - max($from, $box['from']) > 3 && min($at + 14, $box['top'] + 30) - max($at, $box['top']) > 3) {
                        continue 2;
                    }
                }
                foreach ($placed as $p) {
                    if (min($to, $p['to']) - max($from, $p['from']) > -3 && min($at, $p['at']) + 14 - max($at, $p['at']) > 2) {
                        continue 2;
                    }
                }
                $placed[] = ['from' => $from, 'to' => $to, 'at' => $at];
                $class = ($over ? 'ln-over ' : '').($aside < 0 ? 'ln-back ' : ($aside > 0 ? 'ln-on ' : '')).$room;
                break;
            }
            $classes[] = $class;
        }

        return $classes;
    }

    /**
     * The same blocks for a longer stretch, up to `$to` beats, as a player draws its whole line (components/site/mixer).
     *
     * @param  array<string, mixed>  $song  SongScore::notes()
     * @return array<string, list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>>
     */
    public static function until(array $song, float $to): array
    {
        $parts = [];
        foreach (array_filter((array) ($song['parts'] ?? []), 'is_array') as $part) {
            $notes = array_values(array_filter((array) (((array) ($part['guide'] ?? []))['notes'] ?? []), static fn (mixed $note): bool => is_array($note) && is_numeric($note['pitch'] ?? null)));
            $parts[(string) ($part['key'] ?? '')] = $notes === [] ? [] : self::blocks($notes, $to);
        }

        return $parts;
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

    /** As the app counts them (js/theory.js beatsPerBar): 6/8, 9/8 and 12/8 in dotted quarters. */
    private static function beatsPerBar(string $time): int
    {
        return ['4/4' => 4, '3/4' => 3, '6/8' => 2, '2/4' => 2, '9/8' => 3, '12/8' => 4][$time] ?? 4;
    }
}
