<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Http\Resources\GuideRecording;
use App\Models\Template;
use App\Models\TemplateGuide;
use App\Support\AiVoices\AiGuides;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Languages\PartNames;
use App\Support\Languages\SongWords;
use App\Support\Templates\Catalogue;
use App\Support\Templates\SongVersions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * The song part pages (docs/seo-growth-plan.md, item 1): /songs/<song>/<part> for each part of
 * every live, reviewed, public-domain library song (Catalogue::songs: our own, listed, never
 * withdrawn or a person's; its current version reviewed; its words and tune both public domain).
 * Each page's payload holds what the song page already shows, never the notes or audio.
 * The page is marketing's view (site.song-part); until it exists there are no pages at all.
 */
final class SongParts
{
    public const VIEW = 'site.song-part';

    /** A part's key as its page's address takes it. */
    public const KEY = '/^[a-z0-9-]{1,40}$/';

    /** Arrivals from a part page's Learn this part. */
    public const SOURCE = 'part-page';

    /** Arrivals from a part page's Welcome back line (part_welcome_back). */
    public const BACK = 'part-back';

    public function __construct(private readonly Catalogue $catalogue) {}

    public static function open(): bool
    {
        return Views::has(self::VIEW);
    }

    /**
     * A song's words and tune are both public domain, as its file says (licence.words, .tune).
     *
     * @param  array<string, mixed>  $data
     */
    public static function publicDomain(array $data): bool
    {
        $licence = (array) ($data['licence'] ?? []);

        foreach (['words', 'tune'] as $what) {
            if (! is_string($licence[$what] ?? null) || ! str_starts_with(strtolower(trim($licence[$what])), 'public domain')) {
                return false;
            }
        }

        return true;
    }

    /**
     * @return Collection<int, Template>
     */
    public function songs(): Collection
    {
        return $this->catalogue->open();
    }

    /**
     * The open songs' slugs, titles, genres and difficulty, in title order, without their notes (Catalogue::openIndex).
     *
     * @return list<array{slug: string, title: string, aliases: list<string>, genre: list<string>, difficulty: string}>
     */
    public function index(): array
    {
        return $this->catalogue->openIndex();
    }

    /**
     * These open songs, read whole (their current versions, notes and all), and only these: what a page builds cards or
     * pages from once the index (self::index()) has picked them. A slug that isn't an open song is left out.
     *
     * @param  list<string>  $slugs
     * @return Collection<int, Template>
     */
    public function whole(array $slugs): Collection
    {
        return $slugs === [] ? new Collection : Template::query()->listed()->with('currentVersion')->whereNotNull('current_version_id')->whereIn('slug', $slugs)->get()
            ->filter(Catalogue::isOpen(...))->values();
    }

    /**
     * Whether a song has part pages: the pages are open, and it's live (ours, listed, not
     * withdrawn), its current version reviewed, its words and tune public domain.
     */
    public static function hasPages(Template $template): bool
    {
        return self::open() && Catalogue::isOpen($template);
    }

    /**
     * Every part page's path.
     *
     * @return list<string>
     */
    public function paths(): array
    {
        $paths = [];

        foreach ($this->songs() as $template) {
            foreach (self::parts($template) as $part) {
                $paths[] = '/songs/'.$template->slug.'/'.$part['key'];
            }
        }

        return $paths;
    }

    /**
     * Each part page's lastmod: the later of its song version's date and its real voice's.
     *
     * @return array<string, string>
     */
    public function lastModified(): array
    {
        $songs = $this->songs();
        $voices = $this->voices($songs);
        $dates = [];

        foreach ($songs as $template) {
            foreach (self::parts($template) as $part) {
                $dates['/songs/'.$template->slug.'/'.$part['key']] = $this->changed($template, $voices->get($template->current_version_id.':'.$part['key'])?->first());
            }
        }

        return $dates;
    }

    /** The song file's levels, easiest first (its `difficulty`); a song without one comes after them. */
    public const LEVELS = ['beginner', 'intermediate', 'advanced'];

    /**
     * Song parts that sit inside a range (a voice type's usual range, MIDI), for its reference page: one per song, a
     * part named in `$prefer` first (the type's own choir parts), else the one whose middle is nearest the range's. The
     * songs whose part is one of `$prefer` come first, then the easiest (the file's level, LEVELS), then the catalogue's
     * order, at most `$limit`. Each with its part's ends (MIDI) for the page's bar of it inside the range.
     *
     * @param  list<string>  $prefer
     * @return list<array{title: string, name: string, url: string, low: int, high: int, lowName: string, highName: string, key: string, level: string|null}>
     */
    public function within(int $low, int $high, array $prefer = [], int $limit = 6): array
    {
        $middle = ($low + $high) / 2;
        $found = [];

        foreach ($this->songs()->values() as $i => $template) {
            $fits = array_values(array_filter(self::parts($template), static fn (array $p): bool => $p['low'] > 0 && $p['low'] >= $low && $p['high'] <= $high));
            if ($fits === []) {
                continue;
            }
            usort($fits, static fn (array $a, array $b): int => [! in_array($a['key'], $prefer, true), abs(($a['low'] + $a['high']) / 2 - $middle)] <=> [! in_array($b['key'], $prefer, true), abs(($b['low'] + $b['high']) / 2 - $middle)]);
            $level = array_search(((array) $template->currentVersion?->data)['difficulty'] ?? null, self::LEVELS, true);
            $found[] = [
                'order' => [! in_array($fits[0]['key'], $prefer, true), $level === false ? count(self::LEVELS) : $level, $i],
                'row' => ['title' => SongWords::title((string) $template->title, (string) $template->slug), 'name' => $fits[0]['name'], 'url' => '/songs/'.$template->slug.'/'.$fits[0]['key'], 'low' => $fits[0]['low'], 'high' => $fits[0]['high'], 'lowName' => $fits[0]['lowName'], 'highName' => $fits[0]['highName'], 'key' => $fits[0]['key'], 'level' => $level === false ? null : self::LEVELS[$level]],
            ];
        }
        usort($found, static fn (array $a, array $b): int => $a['order'] <=> $b['order']);

        return array_slice(array_column($found, 'row'), 0, $limit);
    }

    /** The choir's four parts, highest first: a song whose parts are these is SATB, and its pages say so. */
    public const SATB = ['soprano', 'alto', 'tenor', 'bass'];

    /**
     * Whether a song is a round (its file's genre says so): everyone sings the same tune, entering in turn, so its pages
     * say round, not SATB or harmony (the search plan: "row row row your boat round").
     *
     * @param  list<string>  $genres
     */
    public static function round(array $genres): bool
    {
        return in_array('round', array_map(static fn (string $g): string => strtolower(trim($g)), $genres), true);
    }

    /**
     * A round's title as search puts it, without its "(round)" (the page says round itself), in English or as the
     * page's language writes it (Spanish's "(canon)", pages.songs.round_note, as SongWords::title puts it).
     */
    public static function searchTitle(string $title): string
    {
        $label = preg_quote((string) __('pages.songs.round_note'), '/');

        return trim((string) preg_replace('/\s*(?:\(round\)|'.$label.')\s*$/iu', '', $title));
    }

    /**
     * Whether a song's parts are SATB's four (SongParts::SATB), in order.
     *
     * @param  list<string>  $keys
     */
    public static function satb(array $keys): bool
    {
        return $keys === self::SATB;
    }

    /**
     * The page's payload, or null when there's no such page.
     *
     * @return array<string, mixed>|null
     */
    public function page(string $slug, string $key, ?Template $sung = null, ?string $version = null): ?array
    {
        // This song alone, read whole (self::whole): never every open song's notes for one page (3.6 MB a request, the
        // part pages' slowest read in production, 2026-12-11).
        $song = $this->whole([$slug])->first();
        // One of the song's versions (a UK carol's, SongVersions), where it has this part: its notes, voices and words, on
        // the song's address with ?version= on its links. `slug` is the one sung (the player's and the part lines'), and
        // the page's links are the song's.
        $template = $sung !== null && $song !== null && in_array($key, array_column(self::parts($sung), 'key'), true) ? $sung : $song;
        $parts = $template !== null ? self::parts($template) : [];
        $part = array_values(array_filter($parts, static fn (array $p): bool => $p['key'] === $key))[0] ?? null;

        if ($song === null || $template === null || $part === null) {
            return null;
        }

        $data = (array) $template->currentVersion?->data;
        $voice = $this->voices(collect([$template]))->get($template->current_version_id.':'.$key)?->first();
        $credit = $voice !== null ? GuideRecording::of($voice) : null;
        $real = $voice !== null && ! $voice->isAi();
        $base = Hosts::publicUrl().'/songs/'.$song->slug;
        $query = $version !== null ? '?'.http_build_query([SongVersions::PARAM => $version]) : '';
        $credits = (array) ($data['credits'] ?? []);
        $about = 'song_about.'.$song->slug;

        return [
            'canonical' => $base.'/'.$key,
            'song' => [
                'slug' => (string) $template->slug,
                // The song whose page it is (its own slug, never a version's).
                'pageSlug' => (string) $song->slug,
                'title' => SongWords::title((string) $song->title, (string) $song->slug),
                'key' => (string) ($data['key'] ?? ''),
                'difficulty' => (string) ($data['difficulty'] ?? ''),
                'genre' => array_values(array_filter((array) ($data['genre'] ?? []), 'is_string')),
                'description' => SongWords::description((string) ($data['description'] ?? '')),
                'about' => trans()->has($about) ? (string) __($about) : null,
                'melodyPart' => array_values(array_filter($parts, static fn (array $p): bool => $p['melody']))[0]['key'] ?? null,
                // The song's page, showing the same version.
                'pageUrl' => $base.$query,
                // Whether a visitor may hear it here, signed out: every open song (Hillel, 2026-11-08, "Yes, play for
                // guests"; the API serves its current version signed out by the same rule). Before, a non-bundled
                // song's player met a guest's 403 and collapsed, a layout shift of 0.12.
                'free' => Catalogue::isOpen($template),
                'credits' => array_values(array_filter([
                    isset($credits['words']) ? __('pages.song.words', ['who' => SongWords::credit((string) $credits['words'])]) : null,
                    isset($credits['tune']) ? __('pages.song.tune', ['who' => SongWords::credit((string) $credits['tune'])]) : null,
                ])),
            ],
            'part' => $part,
            // Whether its parts are SATB's four, so the page can say so (docs/search-content-plan.md, item 4).
            'satb' => self::satb(array_column($parts, 'key')) && ! self::round(array_values(array_filter((array) ($data['genre'] ?? []), 'is_string'))),
            'round' => self::round(array_values(array_filter((array) ($data['genre'] ?? []), 'is_string'))),
            'parts' => array_map(static fn (array $p): array => [
                'key' => $p['key'], 'name' => $p['name'], 'melody' => $p['melody'], 'low' => $p['low'], 'high' => $p['high'], 'lowName' => $p['lowName'], 'highName' => $p['highName'],
                'url' => $base.'/'.$p['key'].$query, 'current' => $p['key'] === $key,
            ], $parts),
            // `source`: recorded, ai (an AI voice standing in, labelled as AI: docs/ai-voices-build-plan.md) or null (the synth).
            'guide' => ['synth' => true, 'realVoice' => $real, 'credit' => $credit['credit'] ?? null, 'creditHandle' => $credit['creditHandle'] ?? null, 'source' => $credit['source'] ?? null, 'aiBasedOn' => $credit['aiBasedOn'] ?? null],
            // The same, by the API's name (docs/open-guide-voices-plan.md): the part pages' "Be the voice" shows where it's false,
            // an AI part's too (a real singer is still wanted).
            'hasRealGuide' => $real,
            'startUrl' => Hosts::app('/?'.http_build_query(['song' => $template->slug, 'part' => $key, 'ref' => self::SOURCE])),
            // Welcome back's way into the app at this part (part_welcome_back; js/public/part-back.js shows it).
            'backUrl' => Hosts::app('/?'.http_build_query(['song' => $template->slug, 'part' => $key, 'ref' => self::BACK])),
            'lastModified' => $this->changed($template, $voice),
        ];
    }

    /**
     * A song's parts as the pages name them (each with a key; ranges as MIDI and as names).
     *
     * @return list<array{key: string, name: string, melody: bool, low: int, high: int, lowName: string, highName: string}>
     */
    public static function parts(Template $template): array
    {
        $parts = [];
        $data = (array) $template->currentVersion?->data;

        foreach ((array) ($data['parts'] ?? []) as $part) {
            if (! is_array($part) || ! self::hasPage($part)) {
                continue;
            }

            $low = (int) ($part['range']['low'] ?? 0);
            $high = (int) ($part['range']['high'] ?? 0);
            $names = SongPage::rangeOf($data, $part);
            $parts[] = [
                'key' => $part['key'],
                'name' => PartNames::name((string) $part['key'], (string) ($part['name'] ?? $part['key'])),
                'melody' => ($part['melody'] ?? false) === true,
                'low' => $low,
                'high' => $high,
                'lowName' => $names['low'],
                'highName' => $names['high'],
            ];
        }

        return $parts;
    }

    /**
     * Whether a song file's part has a page: a key an address can hold. One keyed chords would have the song's chord page's
     * address (ChordPages): never a page of its own. A library song's parts are the official keys, so none is
     * (ChordPagesTest pins it); this keeps the address the chords'.
     *
     * @param  array<array-key, mixed>  $part
     *
     * @phpstan-assert-if-true array{key: string, ...} $part
     */
    private static function hasPage(array $part): bool
    {
        return is_string($part['key'] ?? null) && preg_match(self::KEY, $part['key']) === 1 && $part['key'] !== ChordPages::SLUG;
    }

    /**
     * How many open songs have each part, by its key: as many as within() lists over every range, without a name or a title
     * put into words for each.
     *
     * @return array<string, int>
     */
    public function songsByPart(): array
    {
        $songs = [];

        foreach ($this->songs() as $template) {
            $keys = [];
            foreach ((array) (((array) $template->currentVersion?->data)['parts'] ?? []) as $part) {
                if (is_array($part) && self::hasPage($part) && (int) ($part['range']['low'] ?? 0) > 0 && (int) ($part['range']['high'] ?? 0) <= 127) {
                    $keys[$part['key']] = true;
                }
            }
            foreach (array_keys($keys) as $key) {
                $songs[$key] = ($songs[$key] ?? 0) + 1;
            }
        }

        return $songs;
    }

    /** A switch the site reads that may not be defined yet: off until it is. */
    public static function switchedOn(string $name): bool
    {
        $flags = app(Flags::class);

        return $flags->exists($name) && $flags->on($name);
    }

    /**
     * Whether a part page may offer its Plus line (docs/plus-sales-plan.md, 3: part_page): while tracks_plus is on, the
     * practice track to take away is Plus. Never on a self-hosted install, where every account has Plus.
     */
    public static function plusLine(): bool
    {
        return config('selfhost.enabled') !== true && self::switchedOn('tracks_plus');
    }

    /** Whether a part page offers a director the set link (director path fix 4): the set_links flag, off where it isn't defined. */
    public static function setLinks(): bool
    {
        $flags = app(Flags::class);

        return $flags->exists('set_links') && $flags->on('set_links');
    }

    /** Whether a part page welcomes back a device that opened it on an earlier day: the part_welcome_back flag. */
    public static function welcomeBack(): bool
    {
        return self::switchedOn('part_welcome_back');
    }

    /** Whether the song and part pages ask a singer to be a part's voice: the lend_voice flag, off where it isn't defined. */
    public static function lendVoice(): bool
    {
        $flags = app(Flags::class);

        return $flags->exists('lend_voice') && $flags->on('lend_voice');
    }

    /**
     * Each part's guide voice for a song's own page, in one look-up for all its parts: whether a real voice sings it,
     * and its credit (GuideRecording), as each part page says it; `source` and `aiBasedOn` label an AI voice.
     *
     * @return array<string, array{realVoice: bool, credit: string|null, creditHandle: string|null, source: string|null, aiBasedOn: string|null}>
     */
    public function guides(Template $template): array
    {
        $voices = $this->voices(collect([$template]));
        $guides = [];
        foreach (self::parts($template) as $part) {
            $voice = $voices->get($template->current_version_id.':'.$part['key'])?->first();
            $credit = $voice !== null ? GuideRecording::of($voice) : null;
            $guides[$part['key']] = ['realVoice' => $voice !== null && ! $voice->isAi(), 'credit' => $credit['credit'] ?? null, 'creditHandle' => $credit['creditHandle'] ?? null, 'source' => $credit['source'] ?? null, 'aiBasedOn' => $credit['aiBasedOn'] ?? null];
        }

        return $guides;
    }

    /**
     * Whether AI guide voices are on for the site (the ai_voices switch for everyone): the About AI voices page is
     * indexed only then.
     */
    public static function aiVoices(): bool
    {
        return AiGuides::on(null);
    }

    /**
     * Each part's voices, the default first ("versionId:part"): recorded ones, and AI ones once ai_voices is on.
     *
     * @param  Collection<int, Template>  $songs
     * @return Collection<string, Collection<int, TemplateGuide>>
     */
    private function voices(Collection $songs): Collection
    {
        return $this->catalogue->guides($songs->pluck('current_version_id')->filter()->map(static fn (mixed $id): int => (int) $id)->values()->all(), AiGuides::on(null));
    }

    private function changed(Template $template, ?TemplateGuide $voice): string
    {
        $song = $template->currentVersion->created_at ?? $template->created_at ?? now();
        $when = $voice !== null && $voice->published_at->greaterThan($song) ? $voice->published_at : $song;

        return Carbon::parse($when)->utc()->toDateString();
    }
}
