<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Models\Template;

/**
 * A song's notes as Fly the Song's page draws and plays them (FlyPage): read from the song itself, so they're the ones that are
 * sung and change with it. A ring to a syllable, as in the game (web/js/kite-game.js, ringsOf): a quick note with no syllable of
 * its own is part of the ring before it, and the red line goes on through it.
 */
final readonly class FlyTune
{
    /** The verse's drawing: as wide as four pictures, from a little before the first note. */
    public const RUN = [1240, 132];

    private const RUN_IN = 26;

    private const RUN_FOOT = 112;

    private const RUN_STEP = 7.6;

    /** The harmony's: narrow enough to be read on a phone. */
    public const ROWS = [360, 236];

    private const ROWS_IN = 14;

    private const ROWS_HEAD = 14;

    /** Beats the line takes from one note to the next, before the next begins. */
    private const TURN = 0.8;

    /** Beats: a note this quick with no syllable of its own is sung on the one before (the game's half a second, at a hymn's pace). */
    private const QUICK = 0.5;

    /**
     * @param  array<string, non-empty-list<array{beat: float, length: float, pitch: int, lyric: string}>>  $parts
     * @param  list<array{0: float, 1: float}>  $lines  each line of words, from beat to beat
     */
    private function __construct(public float $tempo, public string $tune, private array $parts, public array $lines) {}

    /** Null for a song that isn't in lines, or has no part marked as its tune. */
    public static function of(Template $song): ?self
    {
        $data = (array) ($song->currentVersion->data ?? []);
        $parts = [];
        $tune = null;

        foreach (array_filter((array) ($data['parts'] ?? []), 'is_array') as $part) {
            $key = (string) ($part['key'] ?? '');
            $tune ??= ($part['melody'] ?? false) === true ? $key : null;

            foreach ((array) ($part['guide']['notes'] ?? []) as $note) {
                if (is_array($note) && is_numeric($note['pitch'] ?? null)) {
                    $parts[$key][] = ['beat' => (float) $note['beat'], 'length' => (float) $note['length'], 'pitch' => (int) $note['pitch'], 'lyric' => (string) ($note['lyric'] ?? '')];
                }
            }
        }

        $lines = array_values(array_map(static fn (array $line): array => [(float) $line[0], (float) $line[1]], (array) ($data['sections'][0]['phrases'] ?? [])));

        return $tune === null || ! isset($parts[$tune]) || $lines === [] ? null : new self((float) ($data['tempo'] ?? 80), $tune, $parts, $lines);
    }

    /**
     * The verse for the page's script (web/js/public/fly-verse.js): the tune first, then the parts under it, each note [beat,
     * beats long, MIDI]; how many beats there are, where each line of words begins, and how a beat is a place across the drawing.
     *
     * @return array{tempo: float, beats: float, lines: list<float>, in: int, beat: float, parts: list<list<array{0: float, 1: float, 2: int}>>}
     */
    public function sound(): array
    {
        $parts = [$this->tune => $this->parts[$this->tune], ...$this->parts];

        return [
            'tempo' => $this->tempo,
            'beats' => $this->end(),
            'lines' => array_column($this->lines, 0),
            'in' => self::RUN_IN,
            'beat' => round($this->beatWide(), 3),
            'parts' => array_map(static fn (array $notes): array => array_map(static fn (array $note): array => [$note['beat'], $note['length'], $note['pitch']], $notes), array_values($parts)),
        ];
    }

    /**
     * The tune across the verse: its rings' middles and the line through them, from the drawing's one edge to the other.
     *
     * @return array{line: string, rings: list<array{0: float, 1: float}>}
     */
    public function run(): array
    {
        $notes = $this->parts[$this->tune];
        $low = min(array_column($notes, 'pitch'));
        $x = fn (float $beat): float => self::RUN_IN + $beat * $this->beatWide();
        $y = static fn (int $pitch): float => self::RUN_FOOT - ($pitch - $low) * self::RUN_STEP;

        return ['line' => self::line($notes, $x, $y, 0, self::RUN[0]), 'rings' => self::rings($notes, $x, $y)];
    }

    /**
     * The last line of words, every part at its own height: each part's bars, its rings and its line, and where its name stands,
     * by the middle of what it sings (percent of the drawing's height).
     *
     * @param  list<string>  $wanted
     * @return array<string, array{bars: list<array{0: float, 1: float, 2: float}>, rings: list<array{0: float, 1: float}>, line: string, at: float}>
     */
    public function rows(array $wanted): array
    {
        [$from, $to] = $this->lines[count($this->lines) - 1];
        $sung = [];

        foreach ($wanted as $part) {
            $sung[$part] = array_values(array_filter($this->parts[$part] ?? [], static fn (array $note): bool => $note['beat'] >= $from && $note['beat'] < $to));
        }

        $pitches = array_column(array_merge(...array_values($sung)), 'pitch');

        if ($pitches === []) {
            return [];
        }

        $step = (self::ROWS[1] - 2 * self::ROWS_HEAD) / max(1, max($pitches) - min($pitches));
        $beat = (self::ROWS[0] - self::ROWS_IN) / ($to - $from);
        $x = static fn (float $at): float => self::ROWS_IN + ($at - $from) * $beat;
        $y = static fn (float $pitch): float => self::ROWS_HEAD + (max($pitches) - $pitch) * $step;

        return array_map(static fn (array $notes): array => [
            'bars' => array_map(static fn (array $note): array => [round($x($note['beat']), 1), round($y($note['pitch']), 1), round($note['length'] * $beat - 4, 1)], $notes),
            'rings' => self::rings($notes, $x, $y),
            'line' => self::line($notes, $x, $y, 0, self::ROWS[0]),
            'at' => round($y(array_sum(array_map(static fn (array $note): float => $note['pitch'] * $note['length'], $notes)) / max(1, array_sum(array_column($notes, 'length')))) / self::ROWS[1] * 100, 1),
        ], $sung);
    }

    private function end(): float
    {
        return $this->lines[count($this->lines) - 1][1];
    }

    private function beatWide(): float
    {
        return (self::RUN[0] - self::RUN_IN) / $this->end();
    }

    /**
     * @param  list<array{beat: float, length: float, pitch: int, lyric: string}>  $notes
     * @param  callable(float): float  $x
     * @param  callable(int): float  $y
     * @return list<array{0: float, 1: float}>
     */
    private static function rings(array $notes, callable $x, callable $y): array
    {
        $rings = [];

        foreach ($notes as $i => $note) {
            $before = $notes[$i - 1] ?? null;
            $joins = $before !== null && $note['lyric'] === '' && $note['length'] <= self::QUICK && $note['pitch'] !== $before['pitch'] && abs($before['beat'] + $before['length'] - $note['beat']) < 0.01;

            if (! $joins) {
                $rings[] = [round($x($note['beat']), 1), round($y($note['pitch']), 1)];
            }
        }

        return $rings;
    }

    /**
     * Level through a held note, then a smooth turn that is at the next one's height as it begins.
     *
     * @param  list<array{beat: float, length: float, pitch: int, lyric: string}>  $notes
     * @param  callable(float): float  $x
     * @param  callable(int): float  $y
     */
    private static function line(array $notes, callable $x, callable $y, float $from, float $to): string
    {
        $path = '';
        $height = null;

        foreach ($notes as $i => $note) {
            $at = round($x($note['beat']), 1);
            $next = round($y($note['pitch']), 1);

            if ($height === null) {
                $path = "M{$from} {$next}H{$at}";
            } elseif ($next !== $height) {
                $turn = min(self::TURN, ($note['beat'] - $notes[$i - 1]['beat']) * 0.7);
                $begin = round($x($note['beat'] - $turn), 1);
                $middle = round(($begin + $at) / 2, 1);
                $path .= "H{$begin}C{$middle} {$height} {$middle} {$next} {$at} {$next}";
            }
            $height = $next;
        }

        return $path === '' ? '' : $path."H{$to}";
    }
}
