<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Models\Template;
use App\Support\Languages\PartNames;
use App\Support\Languages\SongWords;

/**
 * The first bars of a song as the pages draw them where nothing is played: a tool's page, a guide, AI choir (components/site/lanes).
 * The notes, their words and who sings them are the arrangement's own, as the song's page has them (SongLanes), never a drawing of what
 * they might be; so a new version of the arrangement is a new drawing.
 */
final class LineLanes
{
    /**
     * Null for a song that isn't in the library, or whose time signature changes.
     *
     * @return array{slug: string, title: string, beats: float, parts: list<array{key: string, name: string, color: int, notes: list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>}>}|null
     */
    public static function of(string $slug): ?array
    {
        [$template, $data] = self::song($slug);

        return $template === null ? null : self::draw($template, $data);
    }

    /**
     * The same, of a song the page has already, its current version with it.
     *
     * @return array{slug: string, title: string, beats: float, parts: list<array{key: string, name: string, color: int, notes: list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>}>}|null
     */
    public static function loaded(Template $song): ?array
    {
        return self::draw($song, (array) $song->currentVersion?->data);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{slug: string, title: string, beats: float, parts: list<array{key: string, name: string, color: int, notes: list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>}>}|null
     */
    private static function draw(Template $template, array $data): ?array
    {
        $lanes = SongLanes::first(SongScore::notes($data));
        if ($lanes === null) {
            return null;
        }
        $parts = [];
        $beats = 0.0;
        foreach (array_values(array_filter((array) ($data['parts'] ?? []), 'is_array')) as $i => $part) {
            $key = (string) ($part['key'] ?? '');
            $notes = $lanes['parts'][$key] ?? [];
            foreach ($notes as $note) {
                $beats = max($beats, $note['w'] > 0 ? $note['length'] * 100 / $note['w'] : 0.0);
            }
            $parts[] = ['key' => $key, 'name' => PartNames::name($key, (string) ($part['name'] ?? '')), 'color' => $i % 4 + 1, 'notes' => $notes];
        }
        [$parts, $beats] = self::line($parts, $beats);

        return $parts === [] || $beats <= 0.0 ? null : ['slug' => (string) $template->slug, 'title' => SongWords::title((string) $template->title, (string) $template->slug), 'beats' => round($beats, 2), 'parts' => $parts];
    }

    /**
     * The line without the next one's upbeat: its last note or two after a rest, a new sentence's by its capital ("Happy birthday to you, | Hap-py"),
     * go, and the bars they stood in with them, so what is drawn ends where the singer breathes.
     *
     * @param  list<array{key: string, name: string, color: int, notes: list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>}>  $parts
     * @return array{list<array{key: string, name: string, color: int, notes: list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>}>, float}
     */
    private static function line(array $parts, float $beats): array
    {
        $tune = $parts[0]['notes'] ?? [];
        foreach (array_slice($tune, -2, null, true) as $i => $note) {
            $before = $tune[$i - 1] ?? null;
            if ($before === null || preg_match('/^\p{Lu}/u', $note['word']) !== 1 || $before['beat'] + $before['length'] > $note['beat'] - 0.5) {
                continue;
            }
            $to = $note['beat'];
            foreach ($parts as $p => $part) {
                $parts[$p]['notes'] = array_values(array_map(static function (array $n) use ($beats, $to): array {
                    $length = min($n['length'], $to - $n['beat']);

                    return [...$n, 'length' => round($length, 2), 'x' => round($n['beat'] / $to * 100, 2), 'w' => round(min($n['w'] * $beats / $to, $length / $to * 100), 2)];
                }, array_filter($part['notes'], static fn (array $n): bool => $n['beat'] < $to - 0.01)));
            }

            return [$parts, $to];
        }

        return [$parts, $beats];
    }

    /**
     * A player's whole line as blocks with their words, for the lanes that move under its red line (components/site/mixer, `strip`):
     * `$to` beats of the song, as the player has it.
     *
     * @return array<string, list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>>
     */
    public static function strip(string $slug, float $to): array
    {
        return SongLanes::until(SongScore::notes(self::song($slug)[1]), $to);
    }

    /**
     * A voice's own line through its notes, as the app draws what you sing: held where the note is, sliding to the next, never quite still. An SVG path
     * in a box of 100 by 100, `$top` to `$top` + `$deep` of it high; `$on` and it's held to the box's edge (components/site/voice-trail).
     *
     * @param  list<array{beat: float, length: float, x: float, w: float, y: float, word: string}>  $notes
     */
    public static function trail(array $notes, float $top = 14.0, float $deep = 34.0, bool $on = false): string
    {
        $d = '';
        [$from, $last] = [0.0, $top];
        foreach ($notes as $i => $note) {
            $y = round($top + $note['y'] * $deep, 1);
            [$a, $b] = [round($note['x'] + min(1.6, $note['w'] / 4), 2), round($note['x'] + $note['w'] - min(1.6, $note['w'] / 4), 2)];
            $d .= $d === '' ? "M{$a} {$y}" : ' C'.round(($from + $a) / 2, 2).' '.$last.' '.round(($from + $a) / 2, 2)." {$y} {$a} {$y}";
            $third = ($b - $a) / 3;
            $lift = $i % 2 === 0 ? 2.4 : -2.4;
            $d .= ' C'.round($a + $third, 2).' '.($y - $lift).' '.round($b - $third, 2).' '.($y + $lift)." {$b} {$y}";
            [$from, $last] = [$b, $y];
        }

        return $on && $d !== '' && $from < 100 ? $d." L100 {$last}" : $d;
    }

    /** Whether a block has room for its word where a beat is `$beat` pixels wide: about 38, the narrowest these lanes are drawn. */
    public static function fits(string $word, float $length, float $beat = 38.0): bool
    {
        return mb_strlen($word) * 8 + 4 <= $length * $beat;
    }

    /** How wide a drawing gives a word its room on the note after all (css/paper-kit.css, `ln-r1` to `ln-r3`); none, and it stays beside it. */
    public static function room(string $word, float $length, float $beats): string
    {
        $wide = $length > 0 ? (mb_strlen($word) * 8 + 5) / $length * $beats : INF;

        return match (true) {
            $wide <= 330 => 'ln-r1',
            $wide <= 440 => 'ln-r2',
            $wide <= 560 => 'ln-r3',
            default => 'ln-r0',
        };
    }

    /**
     * The song and its live version's notes, in one query: a page that has the song already asked for both on its own.
     *
     * @return array{Template|null, array<string, mixed>}
     */
    private static function song(string $slug): array
    {
        $template = Template::query()->official()->join('template_versions as line', 'line.id', '=', 'templates.current_version_id')
            ->where('templates.slug', $slug)->first(['templates.id', 'templates.slug', 'templates.title', 'line.data as line_data']);

        return [$template, $template === null ? [] : (array) json_decode((string) $template->getAttribute('line_data'), true)];
    }
}
