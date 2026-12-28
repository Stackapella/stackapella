<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\Harmony;
use App\Models\TemplateVersion;
use App\Support\Flags;

/**
 * A flight of Fly the Song as a share carries it (harmonies.create `flight`; docs/fly-replay-plan.md): the singer's pitch, and
 * what it was judged and drawn by, so the page can fly the plane as it was sung. Never sound: that's the mix. The app packs it
 * (web/js/flight-line.js).
 */
final class Flight
{
    /** The switch: who may share one. A flight's page follows its sharer's. */
    public const FLAG = 'flight_shares';

    /** The rules' versions a page can play (web/js/kite-game.js, RULES; 4 is js/flight-key.js, flown while the fly_key switch is on). An app from before sends an earlier one still. */
    public const VERSIONS = [1, 2, 3, 4];

    /** The most a country's number may be: which book of chances it's read by, and 32 bits of chance (web/js/flight-world/books.js). */
    public const MOST_LAND = 2 ** 48 - 1;

    /** The line: a reading for each of the rules' steps, two bytes (little end first), 0 for no pitch. */
    public const PER_SECOND = 60;

    /** The longest line in base64: a ten-minute mix, and SPARE_SECONDS more. Checked before anything is decoded. */
    public const MOST_LINE = (600 + self::SPARE_SECONDS) * self::PER_SECOND * 2 * 4 / 3;

    /** Flights sung over one another in one mix: the one the page counts the rings of, and this many beside it. */
    public const MOST_WITH = 3;

    /** All their lines together: four of a five-minute song. */
    public const MOST_LINES = 2 * self::MOST_LINE;

    /** What each of those has of its own; the country and the key are the mix's. */
    private const EACH = ['v', 'octave', 'open', 'part', 'fork', 'from', 'line', 'rings', 'forks'];

    /** More rings than any song has. */
    public const MOST_RINGS = 2000;

    /** A reading's steps to a semitone: MIDI 24 to 127 is 480 to 2540. */
    public const PER_SEMITONE = 20;

    public const LOWEST = 24 * self::PER_SEMITONE;

    public const HIGHEST = 127 * self::PER_SEMITONE;

    /** How open its rings may have been when it began, in semitones (web/js/flight-reach.js): the closest, and a new singer's. */
    public const CLOSEST = 1.1;

    public const WIDEST = 2.5;

    /** A ring's letter: caught, missed, or passed by for the other line at a fork. */
    public const RINGS = '/^[cmo]+$/D';

    /** The share of its rings that wins two stars and three, and the most that singing in tune and a long note add to it (web/js/flight-praise.js). */
    private const TWO_STARS = 0.5;

    private const THREE_STARS = 0.9;

    private const VOICE_ADDS = 0.2;

    /** Seconds a line may run past the mix: the count-in it's heard through, and the glide at the end. */
    private const SPARE_SECONDS = 30;

    public function __construct(private readonly Flags $flags) {}

    /**
     * Its rings for a picture: how far along the song each is and how high its note, 0 to 1, and whether it was caught.
     * A slide is one ring for several notes, so a ring's height is the nearest note's.
     *
     * @param  array{part: string, rings: string, ...}  $flight
     * @return list<array{x: float, y: float, caught: bool}>
     */
    public static function stars(array $flight, ?TemplateVersion $version): array
    {
        $pitches = [];

        foreach ((array) ($version->data['parts'] ?? []) as $part) {
            if (is_array($part) && ($part['key'] ?? null) === $flight['part']) {
                $pitches = array_values(array_filter(array_column((array) ($part['guide']['notes'] ?? []), 'pitch'), is_numeric(...)));
            }
        }

        if ($pitches === []) {
            return [];
        }

        [$low, $high] = [min($pitches), max($pitches)];
        $steps = max(1, strlen($flight['rings']) - 1);

        return array_map(static fn (string $letter, int $i): array => [
            'x' => $i / $steps,
            'y' => $high > $low ? ((float) $pitches[(int) round($i / $steps * (count($pitches) - 1))] - $low) / ($high - $low) : 0.5,
            'caught' => $letter === 'c',
        ], str_split($flight['rings']), array_keys(str_split($flight['rings'])));
    }

    /**
     * The stars it won, 0 to 3, as its end card gave them (web/js/flight-praise.js, starsFor). The card adds a little for singing in tune and for a long note, which
     * only the app knows (`won`): taken no higher than its rings could have come to with all of that, and no lower than they come to alone. Without
     * `won`, a link from before it, the rings alone; 0 for a flight with none to catch.
     *
     * @param  array{rings: string, forks?: string|null, won?: int|null, ...}  $flight
     */
    public static function won(array $flight): int
    {
        $rings = strlen($flight['rings']);
        $caught = substr_count($flight['rings'].($flight['forks'] ?? ''), 'c');

        if ($rings === 0) {
            return 0;
        }

        $starsFor = static fn (float $share): int => $caught > 0 && $share >= self::THREE_STARS ? 3 : ($caught > 0 && $share >= self::TWO_STARS ? 2 : 1);
        $alone = $starsFor($caught / $rings);

        return min($starsFor(round($caught / $rings + self::VOICE_ADDS, 9)), max($alone, (int) ($flight['won'] ?? $alone)));
    }

    /** Whether the bytes are a line at all: whole readings, each silent or a pitch a voice could have. */
    public static function isLine(string $base64): bool
    {
        $bytes = base64_decode($base64, true);

        if ($bytes === false || $bytes === '' || strlen($bytes) % 2 !== 0) {
            return false;
        }

        foreach ((array) unpack('v*', $bytes) as $reading) {
            if ($reading !== 0 && ($reading < self::LOWEST || $reading > self::HIGHEST)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Whether it could have been flown in this song: a part of it (and another it forks to), no more rings than the part has
     * notes (a slide is one ring for several), no more forks than rings, and a line no longer than the mix. One sung freely, beside
     * another, has no part and no rings.
     *
     * @param  array{part?: string|null, fork?: string|null, line: string, rings?: string|null, forks?: string|null, ...}  $flight
     */
    public static function fits(array $flight, ?TemplateVersion $version, float $mixSeconds): bool
    {
        $notes = [];

        foreach ((array) ($version->data['parts'] ?? []) as $part) {
            if (is_array($part) && is_string($part['key'] ?? null)) {
                $sung = array_filter((array) ($part['guide']['notes'] ?? []), static fn (mixed $note): bool => is_array($note) && is_numeric($note['pitch'] ?? null));
                $notes[$part['key']] = count($sung);
            }
        }

        $fork = $flight['fork'] ?? null;
        $forks = strlen((string) ($flight['forks'] ?? ''));
        $rings = strlen((string) ($flight['rings'] ?? ''));
        $part = $flight['part'] ?? null;
        $steps = intdiv(strlen((string) base64_decode($flight['line'], true)), 2);

        return $rings <= ($part === null ? 0 : $notes[$part] ?? 0)
            && ($fork === null ? $forks === 0 : isset($notes[$fork]) && $fork !== $part && $forks <= $rings)
            && $steps <= ($mixSeconds + self::SPARE_SECONDS) * self::PER_SECOND;
    }

    /**
     * Whether it can be heard as the round it says: a round, in which the part it names comes in with the notes of the one flown, all of them the same time
     * later. The page draws its second plane by that alone (web/js/flight-round.js).
     *
     * @param  array{part: string, round?: string|null, ...}  $flight
     */
    public static function goesRound(array $flight, ?TemplateVersion $version): bool
    {
        $data = (array) ($version->data ?? []);
        $notes = [];

        foreach ((array) ($data['parts'] ?? []) as $part) {
            if (is_array($part) && is_string($part['key'] ?? null)) {
                $notes[$part['key']] = array_values(array_filter((array) ($part['guide']['notes'] ?? []), static fn (mixed $note): bool => is_array($note) && is_numeric($note['pitch'] ?? null) && is_numeric($note['beat'] ?? null)));
            }
        }

        [$first, $second] = [$notes[$flight['part']] ?? [], $notes[$flight['round'] ?? ''] ?? []];

        if (! in_array('round', (array) ($data['genre'] ?? []), true) || $first === [] || count($first) !== count($second)) {
            return false;
        }

        $after = $second[0]['beat'] - $first[0]['beat'];

        foreach ($first as $i => $note) {
            if ((float) $note['pitch'] !== (float) $second[$i]['pitch'] || abs($second[$i]['beat'] - $note['beat'] - $after) > 0.01) {
                return false;
            }
        }

        return $after > 0;
    }

    /**
     * As it's kept: every field, in its own type, whatever was left out.
     *
     * @param  array{v: int, land: int, octave: int, shift: int, open?: float|int|null, part: string, fork?: string|null, from: float|int, line: string, rings: string, forks?: string|null, moment?: string|null, won?: int|null, round?: string|null, with?: list<array{partId?: string, v: int, octave: int, open?: float|int|null, part?: string|null, fork?: string|null, from: float|int, line: string, rings?: string|null, forks?: string|null}>|null}  $flight
     * @return array{v: int, land: int, octave: int, shift: int, open: float|null, part: string, fork: string|null, from: float, line: string, rings: string, forks: string|null, moment: string|null, won?: int, round?: string, with?: list<array{v: int, octave: int, open: float|null, part: string|null, fork: string|null, from: float, line: string, rings: string, forks: string|null}>}
     */
    public static function kept(array $flight): array
    {
        return [
            'v' => (int) $flight['v'],
            'land' => (int) $flight['land'],
            'octave' => (int) $flight['octave'],
            'shift' => (int) $flight['shift'],
            'open' => isset($flight['open']) ? (float) $flight['open'] : null, // null: every ring at the closest, as before there was more
            'part' => $flight['part'],
            'fork' => $flight['fork'] ?? null,
            'from' => (float) $flight['from'],
            'line' => $flight['line'],
            'rings' => $flight['rings'],
            'forks' => $flight['forks'] ?? null,
            'moment' => FlightPainting::known($flight['moment'] ?? null),
            // Only when the app said, and as far as its rings bear it out.
            ...(($flight['won'] ?? null) !== null ? ['won' => self::won($flight)] : []),
            // Only when it's heard as one.
            ...(($flight['round'] ?? null) !== null ? ['round' => $flight['round']] : []),
            // Only when there are some: a flight sung alone is kept as it always was.
            ...(($flight['with'] ?? null) ? ['with' => array_map(static fn (array $other): array => [
                'v' => (int) $other['v'],
                'octave' => (int) $other['octave'],
                'open' => isset($other['open']) ? (float) $other['open'] : null,
                'part' => $other['part'] ?? null, // null: sung freely, with no rings
                'fork' => $other['fork'] ?? null,
                'from' => (float) $other['from'],
                'line' => $other['line'],
                'rings' => (string) ($other['rings'] ?? ''),
                'forks' => $other['forks'] ?? null,
            ], array_values($flight['with']))] : []),
        ];
    }

    /**
     * Every flight in the mix, the one its page counts first, each with what it alone has.
     *
     * @param  array<string, mixed>  $flight
     * @return list<array<string, mixed>>
     */
    public static function each(array $flight): array
    {
        return array_map(static fn (array $one): array => ['open' => $one['open'] ?? null, ...array_intersect_key($one, array_flip(self::EACH))], [$flight, ...array_values((array) ($flight['with'] ?? []))]);
    }

    /**
     * What a page is given to fly it: the flight and the song it was flown in, at the version it was flown in (null: no flight).
     *
     * @return array<string, mixed>|null
     */
    public function page(Harmony $harmony): ?array
    {
        $version = $harmony->templateVersion;

        return $version !== null && $harmony->flight !== null && $this->shown($harmony)
            ? [...array_diff_key($harmony->flight, ['won' => 0]), 'template' => ['id' => $version->template->slug, 'version' => $version->version], 'song' => self::song($version), 'beatZeroSeconds' => ($harmony->beat_zero_ms ?? 0) / 1000]
            : null;
    }

    /**
     * The song as the game's rules read it (web/js/kite-game.js, courseFrom), and nothing else of its template.
     *
     * @return array<string, mixed>
     */
    private static function song(TemplateVersion $version): array
    {
        $data = (array) $version->data;
        $only = static fn (mixed $from, array $keys): array => array_intersect_key((array) $from, array_flip($keys));

        return [
            ...$only($data, ['id', 'tempo', 'timeSignature', 'genre', 'chords']),
            'sections' => array_map(static fn (mixed $section): array => $only($section, ['phrases']), array_values((array) ($data['sections'] ?? []))),
            'parts' => array_map(static fn (mixed $part): array => [
                ...$only($part, ['key', 'name', 'melody', 'range']),
                'guide' => ['notes' => array_map(static fn (mixed $note): array => $only($note, ['beat', 'length', 'pitch', 'lyric']), array_values((array) (((array) $part)['guide']['notes'] ?? [])))],
            ], array_values((array) ($data['parts'] ?? []))),
        ];
    }

    /** Whether its page flies: it has a flight, and its sharer still may share one (the switch turned off hides them all). */
    public function shown(Harmony $harmony): bool
    {
        return $harmony->flight !== null && $this->flags->onFor(self::FLAG, $harmony->user);
    }
}
