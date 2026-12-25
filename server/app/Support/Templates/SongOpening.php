<?php

declare(strict_types=1);

namespace App\Support\Templates;

/**
 * How a song opens, for the app's song tiles (templates.openings): the tune's first notes and what every other part
 * sings under them, exactly as arranged. The app works out the same for the songs it carries and for people's own, and
 * both sides are tested against contract/openings/openings-v1.json, which also states the rule in words.
 *
 * A part's notes are `[start, length, pitch, word]`: beats from the tune's first note, a MIDI number, and the syllable as
 * written (a trailing "-" when the word goes on), null where none is written.
 */
final class SongOpening
{
    /** The tune goes on, phrase by phrase, until it has at least this many notes. */
    public const FEWEST_NOTES = 8;

    public const MOST_NOTES = 12;

    public const MOST_BEATS = 16.0;

    /** Beats closer than this are the same beat. */
    private const SAME = 0.001;

    /**
     * @param  array<string, mixed>  $data  a template's JSON
     * @return array{tune: string, beats: float, parts: list<array{key: string, notes: list<array{0: float, 1: float, 2: float, 3: string|null}>}>}|null null when the tune has no notes
     */
    public static function of(array $data): ?array
    {
        $parts = [];
        $tune = null;

        foreach ((array) ($data['parts'] ?? []) as $part) {
            if (! is_array($part) || ! is_string($part['key'] ?? null)) {
                continue;
            }
            $parts[$part['key']] = self::notes($part);
            if ($tune === null && ($part['melody'] ?? false) === true) {
                $tune = $part['key'];
            }
        }

        $tune ??= array_key_first($parts);
        if ($tune === null || $parts[$tune] === []) {
            return null;
        }

        $from = $parts[$tune][0]['beat'];
        $to = self::end($data, $parts, $parts[$tune]);

        return [
            'tune' => $tune,
            'beats' => self::number($to - $from),
            'parts' => array_map(static fn (string $key): array => ['key' => $key, 'notes' => self::cut($parts[$key], $from, $to)], array_keys($parts)),
        ];
    }

    /**
     * A part's sung notes (a numeric pitch, a length over 0), in time order.
     *
     * @param  array<array-key, mixed>  $part
     * @return list<array{beat: float, end: float, pitch: float, word: string|null}>
     */
    private static function notes(array $part): array
    {
        $notes = [];

        foreach ((array) ($part['guide']['notes'] ?? []) as $note) {
            if (is_array($note) && is_numeric($note['pitch'] ?? null) && is_numeric($note['beat'] ?? null) && is_numeric($note['length'] ?? null) && (float) $note['length'] > 0) {
                $word = $note['lyric'] ?? null;
                $notes[] = ['beat' => (float) $note['beat'], 'end' => (float) $note['beat'] + (float) $note['length'], 'pitch' => (float) $note['pitch'], 'word' => is_string($word) && $word !== '' ? $word : null];
            }
        }

        // PHP's sort is stable, as JavaScript's is.
        usort($notes, static fn (array $a, array $b): int => $a['beat'] <=> $b['beat']);

        return $notes;
    }

    /**
     * The beat the opening ends on: always the end of one of the tune's notes.
     *
     * @param  array<string, mixed>  $data
     * @param  array<string, list<array{beat: float, end: float, pitch: float, word: string|null}>>  $parts
     * @param  non-empty-list<array{beat: float, end: float, pitch: float, word: string|null}>  $notes  the tune's
     */
    private static function end(array $data, array $parts, array $notes): float
    {
        $from = $notes[0]['beat'];
        // How many parts sing something before the tune's n-th note ends.
        $in = static fn (int $n): int => count(array_filter($parts, static fn (array $part): bool => self::cut($part, $from, $notes[$n - 1]['end']) !== []));

        $n = min(self::phrases($data, $notes), self::MOST_NOTES);

        // A voice not in yet: as far as the most notes, for the chance to show it.
        if ($in($n) < count($parts)) {
            $n = min(self::MOST_NOTES, count($notes));
        }
        while ($n > 1 && $notes[$n - 1]['end'] - $from > self::MOST_BEATS + self::SAME) {
            $n--;
        }
        // A round goes on until its second voice has come in, however long that takes.
        if (in_array('round', (array) ($data['genre'] ?? []), true) && count($parts) > 1) {
            while ($n < count($notes) && $in($n) < 2) {
                $n++;
            }
        }

        return $notes[$n - 1]['end'];
    }

    /**
     * How many notes the tune sings to the end of its first phrase, or of the first later one that brings it to the
     * fewest; all of them when the phrases run out or there are none.
     *
     * @param  array<string, mixed>  $data
     * @param  non-empty-list<array{beat: float, end: float, pitch: float, word: string|null}>  $notes
     */
    private static function phrases(array $data, array $notes): int
    {
        foreach ((array) ($data['sections'] ?? []) as $section) {
            foreach ((array) (is_array($section) ? ($section['phrases'] ?? []) : []) as $phrase) {
                if (! is_array($phrase) || ! is_numeric($phrase[1] ?? null)) {
                    continue;
                }
                $sung = count(array_filter($notes, static fn (array $note): bool => $note['beat'] < (float) $phrase[1] - self::SAME));
                if ($sung >= self::FEWEST_NOTES) {
                    return $sung;
                }
            }
        }

        return count($notes);
    }

    /**
     * A part's notes between two beats, one sounding over either edge cut there.
     *
     * @param  list<array{beat: float, end: float, pitch: float, word: string|null}>  $notes
     * @return list<array{0: float, 1: float, 2: float, 3: string|null}>
     */
    private static function cut(array $notes, float $from, float $to): array
    {
        $cut = [];

        foreach ($notes as $note) {
            $start = max($note['beat'], $from);
            $end = min($note['end'], $to);
            if ($end - $start > self::SAME) {
                $cut[] = [self::number($start - $from), self::number($end - $start), self::number($note['pitch']), $note['word']];
            }
        }

        return $cut;
    }

    /** To a thousandth, as JavaScript's Math.round(x * 1000) / 1000. */
    private static function number(float $x): float
    {
        return floor($x * 1000 + 0.5) / 1000;
    }
}
