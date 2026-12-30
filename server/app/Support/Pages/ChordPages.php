<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Models\Template;
use App\Support\Http\Hosts;
use App\Support\Languages\SongWords;
use App\Support\Rights\RightsHere;
use App\Support\Site\SitePages;
use App\Support\Templates\Catalogue;
use App\Support\Templates\SongVersions;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\HtmlString;

/**
 * Play along's chord pages (docs/play-along-plan.md, section 6, "Yes, both"): /songs/<song>/chords for every song with
 * part pages (Catalogue::isOpen: ours, live, reviewed, public domain) that has chords, behind the chord_pages switch. Every
 * one is indexed and in the sitemap (Hillel, 2026-12-29: "enable chords and easy pages"); one whose chords are the app's own
 * (EasyChords), that no musician has played through yet (`playChecked`), says so on the page.
 * English only until phase 3. The page (site.song-chords) shows the words with the chords over them, the key, the
 * capo each instrument suits, and the shapes (js/public/song-chords.js draws them with js/chord-shapes.js).
 */
final class ChordPages
{
    public const VIEW = 'site.song-chords';

    /** The switch, and the address's last part (a part can never be named it: TemplateRules, js/templates.js). */
    public const SWITCH = 'chord_pages';

    public const SLUG = 'chords';

    /** The makers whose rights the chords come from (SongRights roles): withheld for any, no page where it is. */
    public const MUSIC = ['music', 'arrangement', 'edition'];

    /** Where Google reads the site from, whoever it reads it for. */
    private const CRAWLED_FROM = 'US';

    /** Arrivals from a chord page's Play along in the app (config counts.sources). */
    public const SOURCE = 'chords-page';

    /** At most this many chords named in the page's title (ai-marketing, 2026-12-01). */
    private const TITLE_CHORDS = 3;

    /**
     * A song with more different Easy chords than this is no song to strum (the great choral pieces: the Hallelujah Chorus
     * has 13, Ave verum corpus 21): no chord page, no link to one and no Play along on its page (the coordinator, 2026-12-29).
     */
    public const MOST_CHORDS = 12;

    private const EPS = 1e-6;

    public static function on(): bool
    {
        return SongParts::switchedOn(self::SWITCH);
    }

    /** Whether Play along in the app may be offered: only while the app's play_along is on too (ai-marketing). */
    public static function playAlong(): bool
    {
        return SongParts::switchedOn('play_along');
    }

    /** Arrivals from a song page's "Play it on ukulele or guitar" (config counts.sources). */
    public const SONG_SOURCE = 'song-play';

    /**
     * The ways into the app from a song's page with Play along on for an instrument, or null: only while the app offers Play along,
     * for a song that can be strummed and may be played where the visitor is.
     *
     * @return array{ukulele: string, guitar: string}|null
     */
    public static function playLinks(Template $template, bool $playable = true): ?array
    {
        if (! $playable || ! self::playAlong() || ! self::strummed($template)) {
            return null;
        }
        $to = static fn (string $instrument): string => Hosts::app('/?'.http_build_query(['song' => $template->slug, 'play' => $instrument, 'ref' => self::SONG_SOURCE]));

        return ['ukulele' => $to('ukulele'), 'guitar' => $to('guitar')];
    }

    /** Marketing's page for players, near the foot, while it's open (SitePages::forOpen: while play_along is on). */
    public const FOR_PAGE = 'guitarists-and-ukulele-players';

    public static function forPage(): ?string
    {
        return SitePages::forOpen(self::FOR_PAGE) ? '/for/'.self::FOR_PAGE : null;
    }

    /** Whether a song has a chord page: the pages are on, it has part pages, it isn't another's version, it can be strummed. */
    public static function has(Template $template): bool
    {
        return self::on() && SongParts::hasPages($template) && SongVersions::of($template) === null && self::strummed($template);
    }

    /** Whether a song is one to play on a guitar or a ukulele: it has Easy chords, and no more different ones than MOST_CHORDS. */
    public static function strummed(Template $template): bool
    {
        $different = array_unique(array_map(
            static fn (array $c): string => EasyChords::pc($c['root']).':'.$c['quality'],
            EasyChords::forPlayer((array) $template->currentVersion?->data),
        ));

        return $different !== [] && count($different) <= self::MOST_CHORDS;
    }

    /** Whether an address that has no chord page belongs to a song that is on the site: its chords' old address goes to the song. */
    public static function movedToSong(Template $template): bool
    {
        return self::on() && SongParts::hasPages($template) && SongVersions::of($template) === null;
    }

    /**
     * The chord page's path for the song and part pages' link, or null: only on English pages (ai-marketing: a Spanish page
     * never links to an English one) and only for a song that has one, where its music may be played.
     */
    public static function link(Template $template, bool $playable = true): ?string
    {
        return $playable && app()->getLocale() === 'en' && self::has($template) ? self::path($template) : null;
    }

    /** A musician has played its Easy chords through (`playChecked`, with `playChords`): the page needn't say it's still to be. */
    public static function checked(Template $template): bool
    {
        $data = (array) $template->currentVersion?->data;

        return ($data['playChecked'] ?? false) === true && EasyChords::chordList($data['playChords'] ?? []) !== [];
    }

    /**
     * What the page ends with (site._ending): Play along in the app while it's offered, each instrument's own address on it for
     * the script to choose from, else the song's page.
     *
     * @param  array<string, mixed>  $page
     * @return array{end: string, button: list<string|HtmlString>}
     */
    public static function ending(array $page): array
    {
        if (! $page['playAlong']) {
            return ['end' => 'chords', 'button' => [(string) __('site.song_part.song_page', ['song' => $page['song']['title']]), $page['song']['pageUrl']]];
        }
        $apps = array_map(static fn (string $i): string => 'data-app-'.$i.'="'.e($page['apps'][$i]).'"', EasyChords::INSTRUMENTS);

        return ['end' => 'chords', 'button' => [(string) __('site.song_chords.app'), $page['apps']['guitar'], new HtmlString('data-chords-app '.implode(' ', $apps))]];
    }

    public static function path(Template $template): string
    {
        return '/songs/'.$template->slug.'/'.self::SLUG;
    }

    /**
     * The chord pages' paths, for the sitemap: every open song's that has one, but for a song whose music is still protected
     * where search engines read us from: there the page isn't found, and an address that isn't can't be listed.
     *
     * @return list<string>
     */
    public function paths(): array
    {
        if (! self::on()) {
            return [];
        }
        $rights = app(RightsHere::class);

        return array_values(app(Catalogue::class)->open()
            ->filter(static fn (Template $t): bool => self::has($t) && $rights->withheld($t, self::CRAWLED_FROM, self::MUSIC) === null)
            ->map(static fn (Template $t): string => self::path($t))->all());
    }

    /**
     * The page's payload, or null when the song has no chord page.
     *
     * @return array<string, mixed>|null
     */
    public function page(Template $template): ?array
    {
        if (! self::has($template)) {
            return null;
        }

        $data = (array) $template->currentVersion?->data;
        $easy = EasyChords::forPlayer($data);
        ['tonic' => $tonic, 'minor' => $minor] = EasyChords::parseKey($data['key'] ?? null);
        $capo = [];
        foreach (EasyChords::INSTRUMENTS as $instrument) {
            $capo[$instrument] = EasyChords::suggestCapo($easy, $instrument)['capo'];
        }
        /** A chord's name as played with a capo on `$by` frets. @param array{root: int, quality: string} $c */
        $shape = static fn (array $c, int $by): string => EasyChords::name(['root' => $c['root'] - $by, 'quality' => $c['quality'], 'bass' => null], $tonic - $by, $minor);

        // Each chord once, as first played, with how long it sounds in all (the title names the most played).
        $distinct = [];
        $end = self::end($data, $easy);
        foreach ($easy as $i => $c) {
            $id = EasyChords::pc($c['root']).':'.$c['quality'];
            $until = $easy[$i + 1]['beat'] ?? $end;
            $distinct[$id] ??= ['root' => EasyChords::pc($c['root']), 'quality' => $c['quality'], 'name' => EasyChords::name($c, $tonic, $minor), 'beats' => 0.0, 'first' => count($distinct)];
            $distinct[$id]['beats'] += max(0.0, $until - $c['beat']);
        }
        $chords = array_values($distinct);
        $most = $chords;
        usort($most, static fn (array $a, array $b): int => [$b['beats'], $a['first']] <=> [$a['beats'], $b['first']]);
        $named = array_slice($most, 0, self::TITLE_CHORDS);
        usort($named, static fn (array $a, array $b): int => $a['first'] <=> $b['first']);

        $title = SongWords::title((string) $template->title, (string) $template->slug);
        $searchTitle = SongParts::searchTitle($title);
        $base = Hosts::publicUrl().'/songs/'.$template->slug;
        $titleChords = array_map(static fn (array $c): string => $shape($c, $capo['guitar']), $named);
        // The page's title names the guitar's shapes, at most three, while it stays within 60 characters (ai-marketing).
        $fullTitle = (string) __('site.song_chords.title', ['song' => $searchTitle, 'chords' => implode(', ', $titleChords)]);
        $keyName = EasyChords::noteIn($tonic, $tonic, $minor);
        $keyWords = $minor ? (string) __('site.song_chords.key_minor', ['note' => $keyName]) : $keyName;

        return [
            'canonical' => $base.'/'.self::SLUG,
            'song' => [
                'slug' => (string) $template->slug,
                'title' => $title,
                'searchTitle' => $searchTitle,
                'pageUrl' => $base,
                'key' => ['tonic' => $tonic, 'minor' => $minor, 'name' => EasyChords::noteIn($tonic, $tonic, $minor)],
                'credits' => array_values(array_filter([
                    isset($data['credits']['words']) ? __('pages.song.words', ['who' => SongWords::credit((string) $data['credits']['words'])]) : null,
                    isset($data['credits']['tune']) ? __('pages.song.tune', ['who' => SongWords::credit((string) $data['credits']['tune'])]) : null,
                ])),
            ],
            'heading' => (string) __('site.song_chords.heading', ['song' => $title]),
            'metaTitle' => mb_strlen($fullTitle) <= 60 && $titleChords !== [] ? $fullTitle : (string) __('site.song_chords.title_plain', ['song' => $searchTitle]),
            'description' => (string) __('site.song_chords.description', ['song' => $searchTitle]),
            // Under the heading, for each instrument: "Key of A · Capo 2 · G shapes" or "Key of G · No capo"; and the capo's
            // line, only where there's a capo.
            'facts' => array_map(static fn (int $by): string => implode(' · ', [
                (string) __('site.song_chords.key', ['key' => $keyWords]),
                ...($by > 0 ? [(string) __('site.song_chords.capo', ['fret' => $by]), (string) __('site.song_chords.shapes', ['chord' => EasyChords::name(['root' => $tonic - $by, 'quality' => $minor ? 'min' : 'maj'], $tonic - $by, $minor)])] : [(string) __('site.song_chords.no_capo')]),
            ]), $capo),
            'capoLines' => array_map(static fn (int $by): ?string => $by > 0 ? (string) __('site.song_chords.capo_line', ['fret' => $by, 'key' => $keyWords]) : null, $capo),
            'checked' => self::checked($template),
            'capo' => $capo,
            // The guitar's shapes at its capo, as the title names them (ai-marketing: "Easy" describes the shapes played).
            'titleChords' => $titleChords,
            'chords' => array_map(static fn (array $c): array => [
                'root' => $c['root'], 'quality' => $c['quality'], 'name' => $c['name'],
                'shapes' => array_map(static fn (int $by): string => $shape($c, $by), $capo),
            ], $chords),
            'lines' => self::lines($data, $easy, static fn (array $c): string => $shape($c, $capo['guitar'])),
            'apps' => array_combine(EasyChords::INSTRUMENTS, array_map(static fn (string $instrument): string => Hosts::app('/?'.http_build_query(['song' => $template->slug, 'play' => $instrument, 'ref' => self::SOURCE])), EasyChords::INSTRUMENTS)),
            'playAlong' => self::playAlong(),
            // What js/public/song-chords.js draws from: the key, each instrument's capo, the chords, the instruments' names,
            // and its words.
            'script' => [
                'key' => ['tonic' => $tonic, 'mode' => $minor ? 'minor' : 'major'],
                'capo' => $capo,
                'chords' => array_map(static fn (array $c): array => ['root' => $c['root'], 'quality' => $c['quality']], $chords),
                'names' => array_combine(EasyChords::INSTRUMENTS, array_map(static fn (string $i): string => (string) __('site.song_chords.instruments.'.$i), EasyChords::INSTRUMENTS)),
                'words' => self::words(),
            ],
            'lastModified' => ($template->currentVersion->created_at ?? $template->created_at ?? now())->utc()->toDateString(),
        ];
    }

    /**
     * Whether the chord over a word's last piece may stand past the word's end: one name alone, with the line's end after it or
     * a next word with no chord of its own, long enough to have the name over it.
     *
     * @param  array{text: string, chords: list<array<string, mixed>>}  $piece
     * @param  list<array{text: string, chords: list<array<string, mixed>>}>|null  $next  the next word's pieces, null at a line's end
     */
    public static function standsOver(array $piece, ?array $next): bool
    {
        if (count($piece['chords']) !== 1) {
            return false;
        }

        return $next === null || (array_merge(...array_column($next, 'chords')) === [] && mb_strlen($next[0]['text']) > 2);
    }

    /**
     * The words a line at a time (a line starts at a note marked `br`), each word as its syllables, each chord over the
     * syllable sung when it starts, or before the next syllable as a gap where it starts in a rest (the plan's item 2).
     * A chord after the last syllable goes at the end of the last line. `name` names a chord as the guitar plays it. A
     * word's syllables with no chord of their own stand with the one before, so a word is in as few pieces as its chords ask.
     *
     * @param  array<string, mixed>  $data
     * @param  list<array{beat: float, root: int, quality: string, bass: int|null}>  $easy
     * @param  callable(array{root: int, quality: string}): string  $name
     * @return list<list<list<array{text: string, chords: list<array{root: int, quality: string, name: string}>}>>>
     */
    public static function lines(array $data, array $easy, callable $name): array
    {
        $syllables = self::syllables($data);
        if ($syllables === []) {
            return [];
        }

        // Each chord's place: [syllable index, before it as a gap?].
        $at = [];
        foreach ($easy as $c) {
            $place = null;
            foreach ($syllables as $i => $s) {
                if ($c['beat'] >= $s['beat'] - self::EPS && $c['beat'] < $s['end'] - self::EPS) {
                    $place = [$i, false];
                    break;
                }
                if ($s['beat'] > $c['beat'] + self::EPS) {
                    $place = [$i, true];
                    break;
                }
            }
            $place ??= [count($syllables) - 1, null]; // after the words: at the line's end
            $at[] = [$place, ['root' => EasyChords::pc($c['root']), 'quality' => $c['quality'], 'name' => $name($c)]];
        }

        // A line that starts with no chord of its own shows the one still sounding, as a chord sheet does (a chorus that
        // starts on the verse's last chord): the chord before its first syllable, never a new change, and not over a
        // pickup whose line changes chord a beat later.
        $sounding = static function (float $beat) use ($easy, $name): ?array {
            $found = null;
            foreach ($easy as $c) {
                if ($c['beat'] <= $beat + self::EPS) {
                    $found = $c;
                }
            }

            return $found === null ? null : ['root' => EasyChords::pc($found['root']), 'quality' => $found['quality'], 'name' => $name($found)];
        };
        $starts = [];
        foreach ($syllables as $i => $s) {
            if ($i === 0 || $s['br']) {
                $starts[] = $i;
            }
        }
        foreach ($starts as $i) {
            $placed = array_filter($at, static fn (array $a): bool => $a[0][0] === $i && $a[0][1] !== null);
            // Not over a pickup: a change within a beat of the line's start is the line's own first chord.
            $beat = $syllables[$i]['beat'];
            $soon = array_filter($easy, static fn (array $c): bool => $c['beat'] > $beat + self::EPS && $c['beat'] <= $beat + 1 + self::EPS);
            $held = $placed === [] && $soon === [] ? $sounding($beat) : null;
            if ($held !== null) {
                $at[] = [[$i, false], $held];
            }
        }

        $lines = [];
        $line = [];
        $word = [];
        foreach ($syllables as $i => $s) {
            if ($s['br'] && ($line !== [] || $word !== [])) {
                if ($word !== []) {
                    $line[] = $word;
                    $word = [];
                }
                $lines[] = $line;
                $line = [];
            }
            $gap = array_values(array_map(static fn (array $a): array => $a[1], array_filter($at, static fn (array $a): bool => $a[0] === [$i, true])));
            if ($gap !== []) {
                // A chord in the rest before this syllable: its own mark, a word of its own.
                if ($word !== []) {
                    $line[] = $word;
                    $word = [];
                }
                $line[] = [['text' => '', 'chords' => $gap]];
            }
            $on = array_values(array_map(static fn (array $a): array => $a[1], array_filter($at, static fn (array $a): bool => $a[0] === [$i, false])));
            $piece = array_pop($word);
            if ($piece !== null && $on === []) {
                $word[] = ['text' => $piece['text'].$s['text'], 'chords' => $piece['chords']];
            } else {
                $word = [...$word, ...($piece !== null ? [$piece] : []), ['text' => $s['text'], 'chords' => $on]];
            }
            if (! $s['joins']) {
                $line[] = $word;
                $word = [];
            }
            $after = array_values(array_map(static fn (array $a): array => $a[1], array_filter($at, static fn (array $a): bool => $a[0] === [$i, null])));
            if ($after !== []) {
                if ($word !== []) {
                    $line[] = $word;
                    $word = [];
                }
                $line[] = [['text' => '', 'chords' => $after]];
            }
        }
        if ($word !== []) {
            $line[] = $word;
        }
        if ($line !== []) {
            $lines[] = $line;
        }

        return $lines;
    }

    /**
     * The tune's syllables in order: the melody part's (its first part without one), each from its note's beat to the end
     * of its last note (a note without a lyric holds the syllable before it). A syllable's last hyphen joins it to the next; one written with two
     * keeps the word's own: "Star--", "span-", "gled" is Star-spangled.
     *
     * @param  array<string, mixed>  $data
     * @return list<array{text: string, beat: float, end: float, joins: bool, br: bool}>
     */
    private static function syllables(array $data): array
    {
        $parts = array_values(array_filter((array) ($data['parts'] ?? []), 'is_array'));
        $melody = array_values(array_filter($parts, static fn (array $p): bool => ($p['melody'] ?? false) === true))[0] ?? ($parts[0] ?? []);
        $out = [];
        foreach ((array) ($melody['guide']['notes'] ?? []) as $note) {
            if (! is_array($note) || ! is_numeric($note['beat'] ?? null)) {
                continue;
            }
            $beat = (float) $note['beat'];
            $end = $beat + (float) ($note['length'] ?? 0);
            $lyric = is_string($note['lyric'] ?? null) ? trim($note['lyric']) : '';
            if ($lyric === '') {
                $last = array_pop($out);
                if ($last !== null) {
                    $out[] = ['text' => $last['text'], 'beat' => $last['beat'], 'end' => max($last['end'], $end), 'joins' => $last['joins'], 'br' => $last['br']];
                }

                continue;
            }
            $joins = str_ends_with($lyric, '-');
            $out[] = ['text' => $joins ? substr($lyric, 0, -1) : $lyric, 'beat' => $beat, 'end' => $end, 'joins' => $joins, 'br' => ($note['br'] ?? false) === true];
        }

        return $out;
    }

    /**
     * Where the song ends, in beats: its last section's end, else its last chord's beat and a bar.
     *
     * @param  array<string, mixed>  $data
     * @param  list<array{beat: float}>  $easy
     */
    private static function end(array $data, array $easy): float
    {
        $sections = array_filter((array) ($data['sections'] ?? []), static fn (mixed $s): bool => is_array($s) && is_numeric($s['endBeat'] ?? null));
        $last = $easy === [] ? 0.0 : $easy[count($easy) - 1]['beat'];

        return max($last + 4, ...array_map(static fn (array $s): float => (float) $s['endBeat'], $sections ?: [['endBeat' => 0]]));
    }

    /**
     * The page's words for its script (js/public/song-chords.js): the diagrams' spoken names.
     *
     * @return array<string, mixed>
     */
    public static function words(): array
    {
        return (array) Lang::get('site.song_chords.script');
    }
}
