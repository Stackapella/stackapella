<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Support\Site\Title;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Lang;

/**
 * The song collections (/songs/<collection>, docs/search-content-plan.md: pages for what choirs search, each checked for
 * demand first): the open songs whose file's genre names the collection, as cards in the carols page's songbook
 * (Carols::card). A collection is there only with its words (site.collections.<slug>) and at least MIN open songs, so a
 * page is never thin, and a song joins by itself when it opens. The view is marketing's (site.collection).
 */
final class SongCollections
{
    /** Each collection and the genres that put a song in it (a song file's genre, matched without case). */
    public const COLLECTIONS = [
        'hymns' => ['hymn'],
        'spirituals' => ['spiritual'],
        'sea-shanties' => ['sea shanty'],
        'rounds' => ['round'],
        'jewish-songs' => ['jewish'],
        // Only what's a folk song: Happy Birthday and Morley's madrigal are under /songs's folk group, not on its page.
        'folk-songs' => ['folk'],
        // Not With Cat-like Tread: a comic opera chorus is neither barbershop nor parlour (the coordinator, 2026-11-12).
        'barbershop-songs' => ['barbershop', 'parlor song', 'early popular song'],
        // Scottish songs, New Year's and Burns Night's page too (the demand check, 2026-11-12: one page, not two).
        'scottish-songs' => ['scottish'],
        // Spanish Christmas carols, for the Spanish site above all (Hillel's new collections, 2026-11-12).
        'villancicos' => ['villancico'],
        // Thanksgiving and harvest hymns (the demand check: a page only as harvest hymns too, so it earns in the autumn
        // harvest season as well as in November). They're hymns as well, and the hymns page keeps them.
        'thanksgiving-hymns' => ['thanksgiving'],
        // Shaker songs, led by Simple Gifts, our biggest search cluster (Hillel, 2026-11-12).
        'shaker-songs' => ['shaker'],
        // Choral classics: the composed choir pieces no other page collects (the coordinator, on the SEO audit, 2026-11-13).
        // Their genres differ (classical, sacred, art song, comic opera), so it lists them by name (MEMBERS) and by no genre.
        'choral-classics' => [],
        // Lent, Holy Week and Easter (Hillel, 2026-12-20, from the song search read: "easter songs for choir", "easter
        // hymns for church choir", "lent choir anthems"): the Easter hymns by their genre, and the Passion chorales and the
        // choral pieces for the season by name (MEMBERS). The festivals calendar's Easter leads to it.
        'easter-songs' => ['easter'],
        // Songs in Spanish, sacred, folk and children's, each still on its own kind's page (the coordinator, 2026-12-31: the
        // Spanish songs first for Spanish visitors). By name (MEMBERS); the villancicos keep their own page.
        'spanish-songs' => [],
    ];

    /** The page of songs in a site language's own words, which leads /songs in that language (SongsHub), its songs first where OWN_LANGUAGE_FIRST says. */
    public const LEADS = ['es' => 'spanish-songs'];

    /** The pages that list the songs in the page's own language first (LEADS), then the rest by title. */
    public const OWN_LANGUAGE_FIRST = ['hymns', 'folk-songs'];

    /** Each collection's own song to try beside its heading, and the part that's "you" there (a different part on each page). */
    public const TRY = [
        'hymns' => ['abide-with-me', 'alto'],
        'spirituals' => ['deep-river', 'tenor'],
        'sea-shanties' => ['drunken-sailor', 'bass'],
        'rounds' => ['row-row-row', 'alto'],
        'jewish-songs' => ['maoz-tzur', 'soprano'],
        'folk-songs' => ['danny-boy', 'tenor'],
        'barbershop-songs' => ['down-by-the-old-mill-stream', 'lead'],
        'scottish-songs' => ['auld-lang-syne', 'soprano'],
        'villancicos' => ['noche-de-paz', 'soprano'],
        'thanksgiving-hymns' => ['now-thank-we-all-our-god', 'soprano'],
        'shaker-songs' => ['simple-gifts', 'soprano'],
        'choral-classics' => ['ave-verum-corpus', 'soprano'],
        'easter-songs' => ['christ-the-lord-is-risen-today', 'tenor'],
        'spanish-songs' => ['las-mananitas', 'alto'],
    ];

    /**
     * Songs a collection lists by name though their file's genre doesn't name it: Simple Gifts is a Shaker song, tagged
     * folk and hymn in its file.
     */
    public const MEMBERS = [
        // In the order they lead the hymns and the folk songs on the Spanish site (ownFirst).
        'spanish-songs' => ['santo-santo-santo', 'oh-que-amigo-nos-es-cristo', 'cerca-de-ti-senor', 'las-mananitas', 'la-paloma', 'arroz-con-leche', 'la-golondrina', 'los-pollitos-dicen'],
        'shaker-songs' => ['simple-gifts'],
        'choral-classics' => ['ave-verum-corpus', 'brahms-lullaby', 'now-is-the-month-of-maying', 'with-cat-like-tread', 'the-lord-bless-you'],
        // Each sung in Lent, Holy Week or at Easter, as its own story says: Were You There (Holy Week and Good Friday in the
        // hymnals), Bach's five Passion chorales, Stainer's Lent chorus, Ave verum corpus (Holy Thursday in some hymnals), four
        // choruses of Mozart's Requiem for a Lent concert, three from Messiah's Part Two on the Passion (Behold the Lamb of God,
        // Surely He Hath Borne Our Griefs, All We Like Sheep) and Since by Man Came Death from its Part Three (its verses are
        // among the Prayer Book's Easter Anthems), the Hallelujah chorus (Part Two's end, the Passion to the
        // Ascension), Worthy Is the Lamb (Messiah's last chorus before the Amen, the Lamb "that was slain"), Brahms's Wie
        // lieblich (first heard on Good Friday 1868) and Crown Him with Many Crowns (a hymn for any time of year, sung at Easter
        // for its verse "Crown Him the Lord of Life" and on Ascension Day).
        'easter-songs' => [
            'were-you-there', 'herzliebster-jesu', 'befiehl-du-deine-wege', 'wenn-ich-einmal-soll-scheiden', 'wer-hat-dich-so-geschlagen',
            'ach-herr-lass-dein-lieb-engelein', 'god-so-loved-the-world-stainer', 'ave-verum-corpus', 'lacrimosa-mozart', 'dies-irae-mozart',
            'rex-tremendae-mozart', 'confutatis-mozart', 'behold-the-lamb-of-god', 'surely-he-hath-borne-our-griefs', 'all-we-like-sheep',
            'since-by-man-came-death', 'hallelujah-chorus', 'worthy-is-the-lamb', 'wie-lieblich-sind-deine-wohnungen', 'crown-him-with-many-crowns',
        ],
    ];

    /**
     * /songs in groups (the coordinator, 2026-11-10, as the library passed 40 open songs): each song in the first group,
     * in this order, that one of its genres names, so a Christmas hymn sits with the Christmas songs and a round with the
     * rounds; a song in none is under "more".
     */
    public const GROUPS = [
        // Before Christmas: a villancico's own page is its home, its trail and its group, when that page is open.
        'villancicos' => ['villancico'],
        'christmas' => ['christmas', 'carol'],
        // Before folk: the Jewish songs are traditional too, and their page is theirs (2026-11-11).
        'jewish-songs' => ['jewish'],
        'rounds' => ['round'],
        'spirituals' => ['spiritual'],
        // Before the hymns and folk: a Shaker song's home and trail is its own page while it's open, Simple Gifts too (MEMBERS).
        'shaker-songs' => ['shaker'],
        // Before the hymns: a Thanksgiving hymn's home and trail is its own page, while that page is open.
        'thanksgiving-hymns' => ['thanksgiving'],
        // Its home and trail for the songs it lists by name (MEMBERS); no genre puts a song in it on /songs. Before Lent and
        // Easter, so Ave verum corpus, on both pages, keeps it as its home.
        'choral-classics' => [],
        // Before the hymns: an Easter hymn's home and trail is the Lent and Easter page while it's open, and so is a Passion
        // chorale's or a Lent piece's that no page before it collects (MEMBERS). The hymns page keeps the hymns.
        'easter-songs' => ['easter'],
        'hymns' => ['hymn', 'gospel'],
        'sea-shanties' => ['sea shanty'],
        // Before folk: the Scottish songs are folk songs too, and their own page is their group and home while it's open
        // (OPEN_ONLY), so Folk songs lists them only until then.
        'scottish-songs' => ['scottish'],
        'folk-songs' => ['folk', 'traditional', 'celebration'],
        'classical' => ['classical', 'latin', 'choral'],
        'barbershop-songs' => ['barbershop', 'parlor song', 'early popular song', 'musical theater'],
        // Last: each of its songs has its own kind's page as its home and trail (home), a hymn the hymns, a folk song the folk songs.
        'spanish-songs' => [],
    ];

    /**
     * Collections that list only the songs /songs groups under them: "folk" also tags shanties, rounds, hymns and a
     * carol, which keep their own pages, so Folk songs lists the 10 that are only folk (the coordinator, 2026-11-12).
     */
    public const OWN_GROUP_ONLY = ['folk-songs', 'barbershop-songs'];

    /**
     * Groups that hold their songs only while their page is open: a Scottish song stays on Folk songs until the Scottish
     * page has its four, so no song is ever on neither.
     */
    public const OPEN_ONLY = ['scottish-songs', 'villancicos', 'thanksgiving-hymns', 'shaker-songs', 'easter-songs'];

    /** Fewer open songs than this and the collection isn't a page (it would be thin). */
    public const MIN = 4;

    public const VIEW = 'site.collection';

    public function __construct(private readonly SongParts $parts) {}

    /**
     * The collections' slugs, for the route.
     *
     * @return list<string>
     */
    public static function slugs(): array
    {
        return array_keys(self::COLLECTIONS);
    }

    /**
     * Where a collection's page sends a singer next, "More to sing:" at the end of its intro: the collections nearest it
     * (a song that moved to its own page, the season's page beside the year-round one), in this order. Only those that
     * are pages now are linked (seeAlso), so none points at a 404.
     */
    public const SEE_ALSO = [
        'folk-songs' => ['scottish-songs', 'shaker-songs', 'sea-shanties'],
        'scottish-songs' => ['folk-songs'],
        'shaker-songs' => ['hymns', 'folk-songs'],
        'hymns' => ['easter-songs', 'thanksgiving-hymns', 'spirituals', 'shaker-songs'],
        'thanksgiving-hymns' => ['hymns'],
        'easter-songs' => ['hymns', 'spirituals', 'choral-classics'],
        'choral-classics' => ['easter-songs'],
        'spirituals' => ['hymns'],
        'christmas-carols' => ['villancicos'],
        'villancicos' => ['christmas-carols', 'spanish-songs'],
        'spanish-songs' => ['villancicos', 'folk-songs', 'hymns'],
        'sea-shanties' => ['folk-songs'],
        'rounds' => ['folk-songs'],
    ];

    /**
     * The line a page of songs ends on: the first sentence of its lead (its `last` on a voice's page), and the phrase of it in gold: "Learn your
     * part of a hymn", "before Sunday or rehearsal."
     *
     * @return array{string, string}
     */
    public static function ending(string $lead, bool $last = false): array
    {
        $sentences = preg_split('/(?<=[.!?])\s+/u', trim($lead), -1, PREG_SPLIT_NO_EMPTY) ?: [$lead];
        $line = $last ? $sentences[array_key_last($sentences)] : $sentences[0];
        // Its last thought: where it says when or how, else after a comma, else its second half.
        $gold = preg_match('/^.+?\s((?:then sing|before|in close|and the|antes del?|en armonía|y luego|y de)\b.+)$/u', $line, $found) === 1 ? $found[1]
            : (preg_match('/^.+?,\s(\S.*)$/u', $line, $found) === 1 && $last ? $found[1] : Title::tail($line));

        return [$line, $gold];
    }

    /**
     * A collection's "More to sing:" links (SEE_ALSO), each a page now, with its name as its trail says it.
     *
     * @return list<array{url: string, name: string}>
     */
    public function seeAlso(string $slug): array
    {
        $links = [];
        foreach (self::SEE_ALSO[$slug] ?? [] as $other) {
            if ($other === 'christmas-carols') {
                $links[] = ['url' => Carols::PATH, 'name' => (string) __('site.carols.crumb')];
            } elseif (Lang::has('site.collections.'.$other.'.crumb') && $this->members($other) !== []) {
                $links[] = ['url' => self::path($other), 'name' => (string) __('site.collections.'.$other.'.crumb')];
            }
        }

        return $links;
    }

    public static function path(string $slug): string
    {
        return '/songs/'.$slug;
    }

    /**
     * A collection's songs as cards, or [] when it isn't a page (no words, too few open songs, the song pages shut).
     *
     * @return list<array{slug: string, title: string, url: string, from: string|null, line: array<string, mixed>|null, meta: list<string>, picture: array<string, mixed>|null, parts: list<array{key: string, name: string, melody: bool, lowName: string, highName: string, url: string}>}>
     */
    public function songs(string $slug): array
    {
        return $this->cards(self::ownFirst($slug, $this->ordered($slug)));
    }

    /**
     * A page's songs with those in the site's own language first (LEADS), on the pages that say so (OWN_LANGUAGE_FIRST): on
     * the Spanish site the hymns open with Santo, santo, santo. In English, and on every other page, as given.
     *
     * @param  list<string>  $slugs
     * @return list<string>
     */
    public static function ownFirst(string $slug, array $slugs): array
    {
        $lead = in_array($slug, self::OWN_LANGUAGE_FIRST, true) ? (self::LEADS[app()->getLocale()] ?? null) : null;

        return $lead === null ? $slugs : array_values(array_unique([...array_intersect(self::MEMBERS[$lead], $slugs), ...$slugs]));
    }

    /**
     * A collection's open songs' slugs in its page's order (by title), without building their cards: /songs samples a
     * few of each and builds only those (a card plays its first line, so building every one cost /songs about 70 ms).
     *
     * @return list<string>
     */
    public function ordered(string $slug): array
    {
        $members = $this->members($slug);

        return array_values(collect($this->parts->index())
            ->filter(static fn (array $song): bool => in_array($song['slug'], $members, true))
            ->sortBy(static fn (array $song): string => $song['title'], SORT_NATURAL | SORT_FLAG_CASE)
            ->map(static fn (array $song): string => $song['slug'])
            ->all());
    }

    /**
     * These open songs' cards, in the order given (a slug that isn't an open song with pages is left out).
     *
     * @param  list<string>  $slugs
     * @return list<array{slug: string, title: string, url: string, from: string|null, line: array<string, mixed>|null, meta: list<string>, picture: array<string, mixed>|null, parts: list<array{key: string, name: string, melody: bool, lowName: string, highName: string, url: string}>}>
     */
    public function cards(array $slugs): array
    {
        $cards = [];
        // Only these songs read whole (SongParts::whole), never every song's notes: /songs builds a few of each collection's.
        foreach ($this->parts->whole($slugs) as $template) {
            $cards[(string) $template->slug] = Carols::card($template);
        }

        return array_values(array_filter(array_map(static fn (string $slug): ?array => $cards[$slug] ?? null, $slugs)));
    }

    /**
     * A collection's open songs' slugs, or [] when it isn't a page: what songs() lists, without building the cards
     * (each plays a first line), read once a request for the song pages' links.
     *
     * @return list<string>
     */
    public function members(string $slug): array
    {
        if (! isset(self::COLLECTIONS[$slug]) || ! trans()->has('site.collections.'.$slug) || ! SongParts::open()) {
            return [];
        }

        // From the open songs' index, not their notes: a song page asks this for its trail (SongCollections::home).
        $members = $this->members[$slug] ??= array_values(array_map(
            static fn (array $song): string => $song['slug'],
            array_filter($this->parts->index(), fn (array $song): bool => $this->collects($slug, $song['slug'], $song['genre'])),
        ));

        return count($members) >= self::MIN ? $members : [];
    }

    /** @var array<string, list<string>> */
    private array $members = [];

    /**
     * The page that collects a song, for its own page's and its part pages' trail and link (the coordinator,
     * 2026-11-10: each collection linked from its songs): the first of /songs's groups, in order, whose page lists it,
     * the carols page only while the carols are linked (Carols::linked), or null.
     *
     * @return array{key: string, path: string, name: string, more: string}|null
     */
    public function home(string $song): ?array
    {
        foreach (array_keys(self::GROUPS) as $key) {
            if ($key === 'christmas') {
                if (Carols::linked() && Carols::has($song)) {
                    return ['key' => 'christmas', 'path' => Carols::PATH, 'name' => (string) __('site.carols.crumb'), 'more' => (string) __('site.carols.links.part')];
                }
            } elseif (in_array($song, $this->members($key), true)) {
                return ['key' => $key, 'path' => self::path($key), 'name' => (string) __('site.collections.'.$key.'.crumb'), 'more' => (string) __('site.collections.'.$key.'.more')];
            }
        }

        return null;
    }

    /**
     * The collections that are pages now, each with its path and name, for /songs and the sitemap.
     *
     * @return list<array{slug: string, path: string, name: string}>
     */
    public function open(): array
    {
        return array_values(array_map(
            static fn (string $slug): array => ['slug' => $slug, 'path' => self::path($slug), 'name' => (string) __('site.collections.'.$slug.'.crumb')],
            array_filter(self::slugs(), fn (string $slug): bool => $this->members($slug) !== []),
        ));
    }

    /** A collection's lastmod for the sitemap: the newest of its songs' current versions, or null. */
    public function lastModified(string $slug): ?string
    {
        $newest = null;
        foreach ($this->parts->songs() as $template) {
            $when = $template->currentVersion->created_at ?? null;
            if (isset(self::COLLECTIONS[$slug]) && $this->collects($slug, (string) $template->slug, array_values(array_filter((array) (((array) $template->currentVersion?->data)['genre'] ?? []), 'is_string'))) && $when !== null && ($newest === null || $when->greaterThan($newest))) {
                $newest = $when;
            }
        }

        return $newest !== null ? Carbon::parse($newest)->utc()->toDateString() : null;
    }

    /**
     * The /songs group a song's genres put it in (GROUPS, first match in order), or "more".
     *
     * @param  list<string>  $genres
     */
    public static function group(array $genres): string
    {
        $own = array_map(static fn (string $g): string => strtolower(trim($g)), $genres);
        foreach (self::GROUPS as $key => $names) {
            if (array_intersect($own, $names) !== []) {
                return $key;
            }
        }

        return 'more';
    }

    /**
     * The songs, in /songs's groups: Christmas first in the carol season and last otherwise, then the rest in order,
     * each with the page that collects it when there is one (the carols page only in its season); empty groups left out.
     *
     * @param  list<array<string, mixed>>  $songs  SongPage::of()s
     * @return list<array{key: string, songs: list<array<string, mixed>>, link: string|null}>
     */
    public function grouped(array $songs): array
    {
        $order = array_keys(self::GROUPS);
        $order = Carols::inSeason() ? $order : [...array_values(array_diff($order, ['christmas'])), 'christmas'];
        $open = array_column($this->open(), 'path', 'slug');

        $groups = [];
        foreach ([...$order, 'more'] as $key) {
            $in = array_values(array_filter($songs, static fn (array $song): bool => self::group(array_values(array_filter((array) ($song['genre'] ?? []), 'is_string'))) === $key));
            if ($in !== []) {
                $groups[] = ['key' => $key, 'songs' => $in, 'link' => $key === 'christmas' ? (Carols::inSeason() && app(Carols::class)->slugs() !== [] ? Carols::PATH : null) : ($open[$key] ?? null)];
            }
        }

        return $groups;
    }

    /**
     * Whether a collection's page lists a song: one of its genres, and for OWN_GROUP_ONLY its /songs group too, counting an
     * OPEN_ONLY group only while its page is open.
     */
    /** @param  list<string>  $genres  the song's own */
    private function collects(string $slug, string $song, array $genres): bool
    {
        $own = array_map(static fn (string $g): string => strtolower(trim($g)), $genres);
        if (in_array($song, self::MEMBERS[$slug] ?? [], true)) {
            return true;
        }
        if (array_intersect($own, self::COLLECTIONS[$slug]) === []) {
            return false;
        }
        if (! in_array($slug, self::OWN_GROUP_ONLY, true)) {
            return true;
        }
        foreach (self::GROUPS as $key => $names) {
            if (array_intersect($own, $names) !== [] && (! in_array($key, self::OPEN_ONLY, true) || $this->members($key) !== [])) {
                return $key === $slug;
            }
        }

        return false;
    }
}
