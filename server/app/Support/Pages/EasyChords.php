<?php

declare(strict_types=1);

namespace App\Support\Pages;

/**
 * Play along's Easy chords and capo for the chord pages (docs/play-along-plan.md, section 6: /songs/<song>/chords), the
 * same rules as the app's, ported line for line so a page and Sing show the same chords: simplifyChords and strongPlaces
 * (web/js/play-chords.js), bars and barAt (web/js/theory.js), shapeCost and suggestCapo (web/js/play-along.js), and the
 * chord names (web/js/chord-shapes.js chordName). Both sides check themselves against one file of answers,
 * web/tests/vectors/easy-chords.json (tests/Unit/Pages/EasyChordsTest.php and web/tests/easy-chords.test.js): a rule
 * changed on one side and not the other fails both. Pure: the same song in, the same chords out.
 */
final class EasyChords
{
    private const EPS = 1e-6;

    /** Beats a minute past which a change waits for the strong beat (play-chords.js QUICK). */
    private const QUICK = 92;

    /** The highest capo suggested (ai-voice, 2026-12-01): up to fret 5. */
    private const CAPO_SUGGEST_MAX = 5;

    public const INSTRUMENTS = ['guitar', 'ukulele', 'baritone'];

    private const TRIAD = [
        'maj' => 'maj', 'maj7' => 'maj', 'maj6' => 'maj', 'add9' => 'maj', 'sus2' => 'maj', 'sus4' => 'maj', 'aug' => 'maj',
        'min' => 'min', 'min7' => 'min', 'min6' => 'min',
        'dim' => 'dim', 'dim7' => 'dim', 'hdim7' => 'dim',
    ];

    /** Open shapes without a barre, by the shape's root (play-along.js OPEN); baritone takes the guitar's. */
    private const OPEN = [
        'guitar' => ['maj' => [0, 2, 4, 7, 9], 'min' => [2, 4, 9], 'dom7' => [0, 2, 4, 7, 9, 11], 'dim' => []],
        'ukulele' => ['maj' => [0, 2, 5, 7, 9], 'min' => [2, 4, 7, 9], 'dom7' => [0, 2, 4, 7, 9], 'dim' => []],
    ];

    /** Half a barre (play-along.js HALF). */
    private const HALF = [
        'guitar' => ['maj' => [5], 'min' => [], 'dom7' => [], 'dim' => []],
        'ukulele' => ['maj' => [10], 'min' => [], 'dom7' => [11], 'dim' => []],
    ];

    private const SUFFIX = ['maj' => '', 'min' => 'm', 'dim' => 'dim', 'aug' => 'aug', 'sus2' => 'sus2', 'sus4' => 'sus4', 'dim7' => 'dim7', 'hdim7' => 'm7b5', 'dom7' => '7', 'min7' => 'm7', 'maj7' => 'maj7', 'maj6' => '6', 'min6' => 'm6', 'add9' => 'add9'];

    private const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

    private const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

    /** C major and A minor: the accidentals their songs borrow. */
    private const PLAIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

    private const PITCH_CLASS = ['C' => 0, 'D' => 2, 'E' => 4, 'F' => 5, 'G' => 7, 'A' => 9, 'B' => 11];

    public static function pc(int|float $n): int
    {
        return (((int) $n % 12) + 12) % 12;
    }

    /**
     * A key as the template writes it ("G", "Bb", "Em") as its tonic and whether it's minor; C major when it isn't one.
     *
     * @return array{tonic: int, minor: bool}
     */
    public static function parseKey(mixed $key): array
    {
        if (! is_string($key) || preg_match('/^([A-G])([#b]?)(m?)$/', $key, $m) !== 1) {
            return ['tonic' => 0, 'minor' => false];
        }

        return ['tonic' => self::pc(self::PITCH_CLASS[$m[1]] + ($m[2] === '#' ? 1 : ($m[2] === 'b' ? -1 : 0))), 'minor' => $m[3] === 'm'];
    }

    public static function beatsPerBar(string $timeSignature): int
    {
        return ['4/4' => 4, '3/4' => 3, '6/8' => 2, '2/4' => 2, '9/8' => 3, '12/8' => 4][$timeSignature] ?? 4;
    }

    /**
     * The song's metre changes after beat 0, in order.
     *
     * @param  array<string, mixed>  $song
     * @return list<array{beat: float, timeSignature: string}>
     */
    private static function meterChanges(array $song): array
    {
        $out = [];
        foreach ((array) ($song['meters'] ?? []) as $m) {
            if (is_array($m) && is_numeric($m['beat'] ?? null) && (float) $m['beat'] > self::EPS && is_string($m['timeSignature'] ?? null)) {
                $out[] = ['beat' => (float) $m['beat'], 'timeSignature' => $m['timeSignature']];
            }
        }
        usort($out, static fn (array $a, array $b): int => $a['beat'] <=> $b['beat']);

        return $out;
    }

    /**
     * The bar holding `beat` (theory.js barAt).
     *
     * @param  array<string, mixed>  $song
     * @return array{start: float, beats: float, timeSignature: string}
     */
    private static function barAt(array $song, float $beat): array
    {
        $pickup = (float) ($song['pickupBeats'] ?? 0);
        $runs = [['from' => $pickup, 'timeSignature' => is_string($song['timeSignature'] ?? null) ? $song['timeSignature'] : '4/4']];
        foreach (self::meterChanges($song) as $m) {
            if ($m['beat'] > $pickup + self::EPS) {
                $runs[] = ['from' => $m['beat'], 'timeSignature' => $m['timeSignature']];
            }
        }
        $run = $runs[0];
        foreach ($runs as $r) {
            if ($r['from'] <= $beat + self::EPS) {
                $run = $r;
            }
        }
        $n = self::beatsPerBar($run['timeSignature']);
        $k = floor(($beat - $run['from']) / $n + self::EPS);
        $start = $run['from'] + $k * $n;
        $beats = (float) $n;
        foreach ($runs as $r) {
            if ($r['from'] > $start + self::EPS) {
                if ($r['from'] < $start + $n - self::EPS) {
                    $beats = $r['from'] - $start;
                }
                break;
            }
        }
        if ($start > $beat + self::EPS) {
            $start -= $n;
        }

        return ['start' => $start, 'beats' => $beats, 'timeSignature' => $run['timeSignature']];
    }

    /**
     * The bars from 0 up to `toBeat` (theory.js bars), a pickup first.
     *
     * @param  array<string, mixed>  $song
     * @return list<array{start: float, beats: float, timeSignature: string}>
     */
    public static function bars(array $song, float $toBeat): array
    {
        $out = [];
        $pickup = (float) ($song['pickupBeats'] ?? 0);
        $at = 0.0;
        if ($pickup > self::EPS && $at < $pickup - self::EPS) {
            $out[] = ['start' => $at, 'beats' => $pickup - $at, 'timeSignature' => is_string($song['timeSignature'] ?? null) ? $song['timeSignature'] : '4/4'];
            $at = $pickup;
        }
        while ($at < $toBeat - self::EPS) {
            $bar = self::barAt($song, $at);
            $out[] = $bar;
            $next = $bar['start'] + $bar['beats'];
            if ($next <= $at + self::EPS) {
                break; // never on a sane song; a page must not spin
            }
            $at = $next;
        }

        return $out;
    }

    /**
     * The strong beats: each bar's first beat, and the third of a bar of four, each with half a full bar's length, which is how
     * long a chord between them must last to be played (play-chords.js strongPlaces).
     *
     * @param  array<string, mixed>  $song
     * @return list<array{beat: float, half: float}>
     */
    private static function strongPlaces(array $song, float $end): array
    {
        $out = [];
        foreach (self::bars($song, $end) as $bar) {
            $out[] = ['beat' => $bar['start'], 'half' => self::beatsPerBar($bar['timeSignature']) / 2];
            if (abs($bar['beats'] - 4) < self::EPS) {
                $out[] = ['beat' => $bar['start'] + 2, 'half' => 2.0];
            }
        }

        return $out;
    }

    /**
     * One chord made easy: no slash bass, its triad, a dominant seventh only on the key's fifth.
     *
     * @param  array{beat: float, root: int, quality: string}  $chord
     * @return array{beat: float, root: int, quality: string, bass: null}
     */
    public static function easyChord(array $chord, int $tonic): array
    {
        $quality = $chord['quality'] === 'dom7'
            ? (self::pc($chord['root'] - $tonic) === 7 ? 'dom7' : 'maj')
            : (self::TRIAD[$chord['quality']] ?? 'maj');

        return ['beat' => $chord['beat'], 'root' => $chord['root'], 'quality' => $quality, 'bass' => null];
    }

    /**
     * A song's Easy chords, made from its `chords` (play-chords.js simplifyChords, which says why): the chord on each
     * strong beat, and a change after one on its own whole beat when its chord is still there at the next strong beat or
     * lasts half a bar, but in a quick song only the last chord; slash basses and colours dropped (V7 kept), repeats
     * merged. [] when it has none.
     *
     * @param  array<string, mixed>  $song  a template version's data
     * @return list<array{beat: float, root: int, quality: string, bass: null}>
     */
    public static function simplify(array $song): array
    {
        $list = self::chordList($song['chords'] ?? []);
        if ($list === []) {
            return [];
        }
        $tonic = self::parseKey($song['key'] ?? null)['tonic'];
        $last = $list[count($list) - 1]['beat'] + 4;
        $easy = [];
        foreach ($list as $c) {
            self::play($easy, self::easyChord($c, $tonic), $c['beat']);
        }
        $quick = is_numeric($song['tempo'] ?? null) && $song['tempo'] > self::QUICK;
        $strong = self::strongPlaces($song, $last);
        $count = count($easy);
        $out = [];
        $i = -1;
        foreach ($strong as $k => ['beat' => $beat, 'half' => $half]) {
            while ($i + 1 < $count && $easy[$i + 1]['beat'] <= $beat + self::EPS) {
                $i++;
            }
            if ($i >= 0) {
                self::play($out, $easy[$i], $beat); // before the first chord nothing sounds yet
            }
            $next = $strong[$k + 1]['beat'] ?? $last;
            for ($j = $i + 1; $j < $count && $easy[$j]['beat'] < $next - self::EPS; $j++) {
                $until = $easy[$j + 1]['beat'] ?? INF;
                $on = $beat + ceil($easy[$j]['beat'] - $beat - self::EPS); // the whole beat a hand changes on
                if ($on > $next - 1 + self::EPS) {
                    continue; // none left before the strong beat
                }
                if ($quick && $until < INF) {
                    continue;
                }
                if ($until > $next + self::EPS || min($until, $next) - $on >= $half - self::EPS) {
                    self::play($out, $easy[$j], $on);
                }
            }
        }

        return $out;
    }

    /**
     * Adds a chord at a beat, unless it's the one already sounding.
     *
     * @param  list<array{beat: float, root: int, quality: string, bass: null}>  $out
     * @param  array{beat: float, root: int, quality: string, bass: null}  $chord
     */
    private static function play(array &$out, array $chord, float $beat): void
    {
        $prev = $out === [] ? null : $out[count($out) - 1];
        if ($prev === null || $prev['root'] !== $chord['root'] || $prev['quality'] !== $chord['quality']) {
            $out[] = [...$chord, 'beat' => $beat];
        }
    }

    /**
     * The chords a player sees by default (play-along.js playerChords, Easy): a musician's `playChords`, else made.
     *
     * @param  array<string, mixed>  $song
     * @return list<array{beat: float, root: int, quality: string, bass: int|null}>
     */
    public static function forPlayer(array $song): array
    {
        $own = self::chordList($song['playChords'] ?? []);

        return $own !== [] ? $own : self::simplify($song);
    }

    /**
     * A chord list as the template has it, the well-formed ones in beat order.
     *
     * @return list<array{beat: float, root: int, quality: string, bass: int|null}>
     */
    public static function chordList(mixed $chords): array
    {
        $list = [];
        foreach (is_array($chords) ? $chords : [] as $c) {
            if (is_array($c) && is_numeric($c['beat'] ?? null) && is_numeric($c['root'] ?? null) && is_string($c['quality'] ?? null)) {
                $list[] = ['beat' => (float) $c['beat'], 'root' => (int) $c['root'], 'quality' => $c['quality'], 'bass' => is_numeric($c['bass'] ?? null) ? (int) $c['bass'] : null];
            }
        }
        // A stable sort, as JavaScript's.
        $keys = array_keys($list);
        array_multisort(array_column($list, 'beat'), SORT_ASC, SORT_NUMERIC, $keys, SORT_ASC, $list);

        return $list;
    }

    /** How hard one chord's shape is: 0 open, 1 half a barre, 2 a barre (play-along.js shapeCost). */
    public static function shapeCost(int $root, string $quality, string $instrument = 'guitar'): int
    {
        $kind = $instrument === 'ukulele' ? 'ukulele' : 'guitar';
        $q = in_array($quality, ['dom7', 'min', 'dim'], true) ? $quality : 'maj';
        if (in_array(self::pc($root), self::OPEN[$kind][$q], true)) {
            return 0;
        }

        return in_array(self::pc($root), self::HALF[$kind][$q], true) ? 1 : 2;
    }

    /**
     * The capo that makes the chords easiest (play-along.js suggestCapo, no transposing; ai-voice's rule of 2026-12-01):
     * of capos 0 to 5, the lowest whose shapes are all open, else the one with the fewest barred shapes (a barre or half
     * a barre, F's too, counts one), the lower on a tie. Each distinct chord counts once; a ukulele gets none.
     * `cost` is the shapes' cost at that capo (0 open, 1 half a barre, 2 a barre).
     *
     * @param  list<array{root: int, quality: string}>  $chords
     * @return array{capo: int, cost: int}
     */
    public static function suggestCapo(array $chords, string $instrument = 'guitar'): array
    {
        $distinct = [];
        foreach ($chords as $c) {
            $distinct[self::pc($c['root']).':'.$c['quality']] = ['root' => self::pc($c['root']), 'quality' => $c['quality']];
        }
        $top = $instrument === 'ukulele' ? 0 : self::CAPO_SUGGEST_MAX;
        $best = null;
        for ($capo = 0; $capo <= $top; $capo++) {
            $cost = 0;
            $barres = 0;
            foreach ($distinct as $c) {
                $one = self::shapeCost($c['root'] - $capo, $c['quality'], $instrument);
                $cost += $one;
                $barres += $one > 0 ? 1 : 0;
            }
            if ($best === null || $barres < $best['barres']) {
                $best = ['capo' => $capo, 'cost' => $cost, 'barres' => $barres];
            }
        }

        // Capo 0 is always weighed, so there's a best.
        return ['capo' => $best['capo'], 'cost' => $best['cost']];
    }

    /**
     * The spelling a key's chords use (chord-shapes.js spelling): its major's sharps or flats, or C's.
     *
     * @return list<string>
     */
    private static function spelling(int $tonic, bool $minor): array
    {
        $major = self::pc($tonic + ($minor ? 3 : 0));
        if (in_array($major, [7, 2, 9, 4, 11, 6], true)) {
            return self::SHARPS;
        }

        return in_array($major, [5, 10, 3, 8, 1], true) ? self::FLATS : self::PLAIN;
    }

    /** A note's letter name in a key ("F#", "Bb"). */
    public static function noteIn(int $note, int $tonic, bool $minor): string
    {
        return self::spelling($tonic, $minor)[self::pc($note)];
    }

    /**
     * A chord's name spelled for a key (chord-shapes.js chordName): "G", "D7", "Am", "D/F#".
     *
     * @param  array{root: int, quality: string, bass?: int|null}  $chord
     */
    public static function name(array $chord, int $tonic, bool $minor): string
    {
        $names = self::spelling($tonic, $minor);
        $bass = $chord['bass'] ?? null;
        $slash = $bass === null || self::pc($bass) === self::pc($chord['root']) ? '' : '/'.$names[self::pc($bass)];

        return $names[self::pc($chord['root'])].(self::SUFFIX[$chord['quality']] ?? '').$slash;
    }
}
