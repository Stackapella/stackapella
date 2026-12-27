<?php

declare(strict_types=1);

namespace App\Support\Templates;

/**
 * How a song's notes are written: each one's letter and its sharp or flat, by the key, the chord sounding under it and the notes beside it, as
 * print writes them. The app's own rules (web/js/spelling.js, where they're explained), so a range on a song page has the names the Staff and
 * the sheets give: the two check themselves against one file of answers, web/tests/vectors/note-spelling.json. Pure.
 *
 * @phpstan-type Written array{letter: int, alter: int, octave: int}
 * @phpstan-type Tonic array{letter: int, pc: int, minor: bool}
 * @phpstan-type Chord array{beat: float, root: int, quality: string, bass: int|null}
 */
final class NoteSpelling
{
    private const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

    private const NATURAL = [0, 2, 4, 5, 7, 9, 11];

    private const MAJOR = [0, 2, 4, 5, 7, 9, 11];

    private const MINOR = [0, 2, 3, 5, 7, 8, 10];

    /** The notes outside a key, by their distance from the tonic: the scale degree each alters. */
    private const CHROMATIC = ['major' => [1 => 0, 3 => 2, 6 => 3, 8 => 5, 10 => 6], 'minor' => [1 => 1, 4 => 2, 6 => 3, 9 => 5, 11 => 6]];

    /** A chord's notes: half steps over its root, and how many letters over it each is written. */
    private const TONES = [
        'maj' => [0 => 0, 4 => 2, 7 => 4], 'min' => [0 => 0, 3 => 2, 7 => 4], 'dom7' => [0 => 0, 4 => 2, 7 => 4, 10 => 6],
        'maj7' => [0 => 0, 4 => 2, 7 => 4, 11 => 6], 'min7' => [0 => 0, 3 => 2, 7 => 4, 10 => 6], 'maj6' => [0 => 0, 4 => 2, 7 => 4, 9 => 5],
        'min6' => [0 => 0, 3 => 2, 7 => 4, 9 => 5], 'add9' => [0 => 0, 2 => 1, 4 => 2, 7 => 4], 'sus2' => [0 => 0, 2 => 1, 7 => 4],
        'sus4' => [0 => 0, 5 => 3, 7 => 4], 'aug' => [0 => 0, 4 => 2, 8 => 4], 'dim' => [0 => 0, 3 => 2, 6 => 4],
        'hdim7' => [0 => 0, 3 => 2, 6 => 4, 10 => 6], 'dim7' => [0 => 0, 3 => 2, 6 => 4, 9 => 6],
    ];

    private const DIMINISHED = ['dim', 'hdim7', 'dim7'];

    private const EPS = 1e-6;

    /**
     * The names of a part's lowest and highest notes ("E♭3" is "Eb3"), as its own first note there is written; the key's, where it has none.
     *
     * @param  array<string, mixed>  $data  the song's file
     * @param  array<string, mixed>  $part  one of its parts
     * @return array{low: string, high: string}
     */
    public static function range(array $data, array $part): array
    {
        $key = is_string($data['key'] ?? null) ? $data['key'] : 'C';
        $notes = array_values(array_filter((array) ($part['guide']['notes'] ?? []), static fn (mixed $n): bool => is_array($n) && is_numeric($n['beat'] ?? null) && is_int($n['pitch'] ?? null)));
        $chords = self::sung(array_values(array_filter((array) ($data['chords'] ?? []), 'is_array')));
        // One note each, so a page that lists every song reads no more than it names.
        $pitches = array_map(static fn (array $n): int => (int) $n['pitch'], $notes);
        $name = static function (int $pitch) use ($notes, $pitches, $chords, $key): string {
            $at = array_search($pitch, $pitches, true);

            return self::name($at === false ? self::spell($pitch, $key) : self::one($pitches, $at, (float) $notes[$at]['beat'], $key, $chords));
        };

        return ['low' => $name((int) ($part['range']['low'] ?? 0)), 'high' => $name((int) ($part['range']['high'] ?? 0))];
    }

    /**
     * How each of a part's notes, in order, is written in `$key`.
     *
     * @param  list<array<string, mixed>>  $notes  `beat` and `pitch`
     * @param  list<array<string, mixed>>  $chords  `beat`, `root`, `quality` and `bass`
     * @return list<Written>
     */
    public static function notes(array $notes, string $key, array $chords = []): array
    {
        $pitches = array_map(static fn (array $n): int => (int) $n['pitch'], $notes);
        $sung = self::sung($chords);

        return array_map(static fn (int $i): array => self::one($pitches, $i, (float) $notes[$i]['beat'], $key, $sung), array_keys($pitches));
    }

    /**
     * How `$pitch` is written in `$key` by itself.
     *
     * @return Written
     */
    public static function spell(int $pitch, string $key): array
    {
        $tonic = self::tonic($key);
        $offset = self::pc($pitch - $tonic['pc']);
        $degree = array_search($offset, $tonic['minor'] ? self::MINOR : self::MAJOR, true);

        return self::writtenOn(($tonic['letter'] + ($degree === false ? self::CHROMATIC[$tonic['minor'] ? 'minor' : 'major'][$offset] : $degree)) % 7, $pitch);
    }

    /**
     * "F#4", "Bb3", "C##5".
     *
     * @param  Written  $written
     */
    public static function name(array $written): string
    {
        return self::LETTERS[$written['letter']].str_repeat($written['alter'] > 0 ? '#' : 'b', abs($written['alter'])).$written['octave'];
    }

    /**
     * One of a line's notes, by the chord under it, else the notes beside it, else the key.
     *
     * @param  list<int>  $pitches
     * @param  list<Chord>  $chords
     * @return Written
     */
    private static function one(array $pitches, int $i, float $beat, string $key, array $chords): array
    {
        $pitch = $pitches[$i];
        $own = self::spell($pitch, $key);
        if (self::inScale($pitch, $key)) {
            return $own;
        }
        $before = self::other($pitches, $i, -1);
        $after = self::other($pitches, $i, 1);
        $leads = $after === $pitch + 1 && ($before === $pitch + 1 || $before === $pitch - 1);
        [$chord, $next] = self::sounding($chords, $beat);

        return ($chord === null ? null : self::byChord($pitch, $chord, $next, $key, $leads, $after === $pitch - 1))
            ?? ($leads ? self::raised($pitch, $key) : null)
            ?? $own;
    }

    /**
     * @param  list<array<string, mixed>>  $chords
     * @return list<Chord>
     */
    private static function sung(array $chords): array
    {
        $sung = array_map(static fn (array $c): array => [
            'beat' => (float) ($c['beat'] ?? 0), 'root' => self::pc((int) ($c['root'] ?? 0)), 'quality' => (string) ($c['quality'] ?? ''),
            'bass' => is_int($c['bass'] ?? null) ? self::pc($c['bass']) : null,
        ], $chords);
        usort($sung, static fn (array $a, array $b): int => $a['beat'] <=> $b['beat']);

        return $sung;
    }

    private static function pc(int $n): int
    {
        return (($n % 12) + 12) % 12;
    }

    /** @return Tonic */
    private static function tonic(string $key): array
    {
        if (preg_match('/^([A-G])([#b]?)(m?)$/', $key, $m) !== 1) {
            return ['letter' => 0, 'pc' => 0, 'minor' => false];
        }
        $letter = (int) array_search($m[1], self::LETTERS, true);

        return ['letter' => $letter, 'pc' => self::pc(self::NATURAL[$letter] + ['' => 0, '#' => 1, 'b' => -1][$m[2]]), 'minor' => $m[3] === 'm'];
    }

    private static function inScale(int $pitch, string $key): bool
    {
        $tonic = self::tonic($key);

        return in_array(self::pc($pitch - $tonic['pc']), $tonic['minor'] ? self::MINOR : self::MAJOR, true);
    }

    /** @return Written */
    private static function writtenOn(int $letter, int $pitch): array
    {
        $alter = self::pc($pitch - self::NATURAL[$letter]);
        $alter -= $alter > 6 ? 12 : 0;

        return ['letter' => $letter, 'alter' => $alter, 'octave' => (int) floor(($pitch - $alter) / 12) - 1];
    }

    /**
     * The scale's note a half step under it, raised; never a double sharp.
     *
     * @return Written|null
     */
    private static function raised(int $pitch, string $key): ?array
    {
        $under = self::spell($pitch - 1, $key);

        return $under['alter'] > 0 ? null : self::writtenOn($under['letter'], $pitch);
    }

    /**
     * The nearest note before (`$step` -1) or after (1) that isn't this one again.
     *
     * @param  list<int>  $pitches
     */
    private static function other(array $pitches, int $i, int $step): ?int
    {
        for ($j = $i + $step; isset($pitches[$j]); $j += $step) {
            if ($pitches[$j] !== $pitches[$i]) {
                return $pitches[$j];
            }
        }

        return null;
    }

    /**
     * The chord sounding at `$beat`, and the next different one.
     *
     * @param  list<Chord>  $chords  in order
     * @return array{Chord|null, Chord|null}
     */
    private static function sounding(array $chords, float $beat): array
    {
        $at = null;
        foreach ($chords as $i => $chord) {
            if ($chord['beat'] <= $beat + self::EPS) {
                $at = $i;
            }
        }
        if ($at === null) {
            return [null, null];
        }
        $chord = $chords[$at];
        foreach (array_slice($chords, $at + 1) as $next) {
            $same = $next['quality'] === $chord['quality'] && ($chord['quality'] === 'dim7' ? self::pc($next['root'] - $chord['root']) % 3 === 0 : $next['root'] === $chord['root']);
            if (! $same) {
                return [$chord, $next];
            }
        }

        return [$chord, null];
    }

    /** The letter a chord's root is written on. */
    private static function rootLetter(int $root, string $quality, string $key): int
    {
        $tonic = self::tonic($key);
        if (! self::inScale($root, $key)) {
            if (in_array($quality, self::DIMINISHED, true)) {
                return self::spell($root + 59, $key)['letter'];
            }
            if ($tonic['minor'] && self::pc($root - $tonic['pc']) === 11 && $quality !== 'aug') {
                return $tonic['letter'];
            }
        }

        return self::spell($root + 60, $key)['letter'];
    }

    /**
     * A diminished seventh's real root, by the chord it goes to; `common` when it only holds that chord's root.
     *
     * @param  Chord  $chord
     * @param  Chord|null  $next
     * @return array{letter: int, pc: int, common: bool}|null
     */
    private static function leadsTo(array $chord, ?array $next, string $key): ?array
    {
        if ($next === null) {
            return null;
        }
        $has = static fn (int $pc): bool => self::pc($pc - $chord['root']) % 3 === 0;
        $under = static fn (int $pc): array => ['letter' => (self::rootLetter($pc, 'maj', $key) + 6) % 7, 'pc' => self::pc($pc - 1), 'common' => false];
        if ($has($next['root'] - 1)) {
            return $under($next['root']);
        }
        if ($next['bass'] !== null && self::pc($next['bass'] - $next['root']) === 7 && $has($next['bass'] - 1)) {
            return $under($next['bass']);
        }
        if ($has($next['root'] + 4) && $has($next['root'] + 7)) {
            return ['letter' => (self::rootLetter($next['root'], $next['quality'], $key) + 2) % 7, 'pc' => self::pc($next['root'] + 4), 'common' => false];
        }

        return $has($next['root']) ? ['letter' => 0, 'pc' => 0, 'common' => true] : null;
    }

    /**
     * A note outside the key as the chord under it writes it, or null when the chord doesn't have it, or doesn't say.
     *
     * @param  Chord  $chord
     * @param  Chord|null  $next
     * @return Written|null
     */
    private static function byChord(int $pitch, array $chord, ?array $next, string $key, bool $leads, bool $falls): ?array
    {
        $diminished = in_array($chord['quality'], self::DIMINISHED, true);
        if ($diminished && $leads) {
            return null;
        }
        $root = ['letter' => self::rootLetter($chord['root'], $chord['quality'], $key), 'pc' => $chord['root'], 'common' => false];
        if ($chord['quality'] === 'dim7') {
            $root = self::leadsTo($chord, $next, $key);
            if ($root === null) {
                return null;
            }
            if ($root['common']) {
                return self::pc($pitch - $chord['root']) % 3 === 0 ? self::raised($pitch, $key) : null;
            }
        }
        $over = self::pc($pitch - $root['pc']);
        $letters = self::TONES[$chord['quality']][$over] ?? null;
        if ($letters === null || ($chord['quality'] === 'dom7' && $over === 10 && $leads)) {
            return null;
        }
        $written = self::writtenOn(($root['letter'] + $letters) % 7, $pitch);
        if ($written['alter'] < -1 || $written['alter'] > 2) {
            return null;
        }

        return $diminished && $falls && $written['alter'] > self::spell($pitch, $key)['alter'] ? null : $written;
    }
}
