<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Enums\TemplateAccess;
use App\Models\Template;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Http\StaticVersions;
use App\Support\Rights\RightsHere;
use App\Support\Sharing\Flight;
use App\Support\Site\SitePages;
use App\Support\Site\StructuredData;
use App\Support\Templates\FlySong;
use Illuminate\Support\Facades\Lang;

/**
 * Fly the Song's public page, /fly-the-song on the site's own host (docs/fly-the-song-launch-page-plan.md, "Address"): there
 * only while the game is open to everyone (the fly_song switch), and until then in no list, link or sitemap. Its words are lang/en/games.php, its
 * pictures web/icons/fly/page/ (stills of the game, taken again by coordinator-work/fly-page/retake.sh).
 */
final class FlyPage
{
    /** What a link to the game itself asks for: with one of these, /fly-the-song on the site goes on to the app. */
    public const ASKS = ['song', 'with', 'flown'];

    /** The source its links carry into the app (config counts.sources). */
    public const REF = 'games-page';

    /**
     * The songs it offers, in this order: the four the game itself names first (web/js/flight-songs.js, FOUR_SONGS; a test keeps
     * the two the same), each with the land it flies over (js/flight-world/worlds.js), whose picture and words are its card's.
     */
    public const SONGS = [
        'twinkle-twinkle-little-star' => 'stars',
        'amazing-grace' => 'valley',
        'happy-birthday' => 'party',
        'row-row-row' => 'balloons',
    ];

    /** The song whose verse it draws and plays, and whose harmony it offers to fly: these parts, the first shown first. */
    private const VERSE = 'amazing-grace';

    private const HARMONY = ['alto', 'tenor', 'bass'];

    /** How long its clip is (retake.sh cuts it). */
    public const CLIP_SECONDS = 21;

    /** What a flight looks like, first to last: a picture each, with the line of Amazing Grace sung at that hour. */
    public const HOURS = [
        'afternoon' => 'Amazing grace, how sweet the sound',
        'golden' => 'that saved a wretch like me.',
        'sunset' => 'I once was lost, but now am found,',
        'night' => 'was blind, but now I see.',
    ];

    public function __construct(private readonly Flags $flags, private readonly RightsHere $rights) {}

    /** The game is open to everyone, so the page is too. */
    public static function live(): bool
    {
        return app(Flags::class)->on(FlySong::FLAG);
    }

    /**
     * The page's English path. Where one host serves the site and the app, /fly-the-song is the game, so the page is under
     * /games there; with two (stackapella.com), /games/fly-the-song goes on to it for good.
     */
    public static function path(): string
    {
        return Hosts::split() ? '/fly-the-song' : '/games/fly-the-song';
    }

    /**
     * The game's address with these asked for, and where the visitor came from.
     *
     * @param  array<string, string>  $ask
     */
    public static function game(array $ask = [], string $ref = self::REF): string
    {
        return Hosts::app('/fly-the-song?'.http_build_query([...$ask, 'ref' => $ref]));
    }

    /**
     * What the page shows.
     *
     * @return array{page: string, play: string, steps: list<array{0: string, 1: string}>, songs: list<array{slug: string, title: string, land: string, account: bool, fly: string, url: string}>, tune: FlyTune|null, harmony: array{title: string, words: string, parts: array<string, array{fly: string, learn: string}>, rows: array<string, array{bars: list<array{0: float, 1: float, 2: float}>, rings: list<array{0: float, 1: float}>, line: string, at: float}>, tune: string}|null, sharing: bool, faq: list<array{0: string, 1: string}>, data: list<array<string, mixed>>}
     */
    public function view(): array
    {
        $songs = $this->songs();
        // A flight itself can be shared, or be a video, only while its own switch is on: until then the page says nothing of it.
        $sharing = $this->flags->on(Flight::FLAG);
        $faq = self::pairs('games.fly.faq');

        if ($sharing && $faq !== []) {
            [$free] = array_pop($faq);
            $faq[] = [$free, (string) __('games.fly.faq_free_shared')];
        }
        $verse = $this->flown([self::VERSE])[self::VERSE] ?? null;
        // The page carries its notes and words, so only while they're free in every country.
        $verse = $verse !== null && ! $this->rights->variesByCountry($verse) ? $verse : null;
        $tune = $verse === null ? null : FlyTune::of($verse);
        // Its four pictures are the song's four lines: a song in any other shape is not drawn under them.
        $tune = $tune !== null && count($tune->lines) === count(self::HOURS) ? $tune : null;

        return [
            'page' => self::path(),
            'play' => self::game(),
            'steps' => self::pairs('games.fly.how.steps'),
            'songs' => $songs,
            'tune' => $tune,
            'harmony' => $verse === null || $tune === null ? null : self::harmony($verse, $tune),
            'sharing' => $sharing,
            'faq' => $faq,
            'data' => self::data($faq),
        ];
    }

    /**
     * A list of two-part words, as the page's language has them.
     *
     * @return list<array{0: string, 1: string}>
     */
    private static function pairs(string $key): array
    {
        return array_values(array_map(static fn (array $pair): array => [(string) $pair[0], (string) $pair[1]], (array) Lang::get($key)));
    }

    /** One of the page's files, asked for with its content's hash. */
    public static function file(string $name): string
    {
        return StaticVersions::url((string) config('app.web_path'), '/icons/fly/page/'.$name);
    }

    /**
     * Its songs that are open and have a part long enough to fly, so one that isn't there is never named. The page is the same for
     * everyone, so a song still protected in some country (Happy Birthday's words) is named there too, as in the site's own list of
     * songs; where one is withheld the game opens on its other songs.
     *
     * @return list<array{slug: string, title: string, land: string, account: bool, fly: string, url: string}>
     */
    private function songs(): array
    {
        $found = $this->flown(array_keys(self::SONGS));
        $cards = [];

        foreach (array_intersect_key(self::SONGS, $found) as $slug => $land) {
            $cards[] = [
                'slug' => $slug,
                // As the game names it (flownTitle, js/flight-songs.js): a flight is one voice, so not that it's a round.
                'title' => (string) preg_replace('/ \(round\)$/', '', (string) $found[$slug]->title),
                'land' => $land,
                'account' => $found[$slug]->access === TemplateAccess::Plus,
                'fly' => self::game(['song' => $slug]),
                'url' => '/songs/'.$slug,
            ];
        }

        return $cards;
    }

    /**
     * The parts the game can fly under this tune, with the last line of words drawn for each, or null when there are none.
     *
     * @return array{title: string, words: string, parts: array<string, array{fly: string, learn: string}>, rows: array<string, array{bars: list<array{0: float, 1: float, 2: float}>, rings: list<array{0: float, 1: float}>, line: string, at: float}>, tune: string}|null
     */
    private static function harmony(Template $song, FlyTune $tune): ?array
    {
        $parts = [];

        foreach (array_intersect(self::HARMONY, FlySong::parts($song)) as $part) {
            $parts[$part] = ['fly' => self::game(['song' => self::VERSE, 'part' => $part]), 'learn' => '/songs/'.self::VERSE.'/'.$part];
        }

        return $parts === [] ? null : [
            'title' => (string) $song->title,
            'words' => array_values(self::HOURS)[count(self::HOURS) - 1],
            'parts' => $parts,
            'rows' => $tune->rows([$tune->tune, ...array_keys($parts)]),
            'tune' => $tune->tune,
        ];
    }

    /** @var array<string, Template|null> */
    private array $read = [];

    /**
     * @param  list<string>  $slugs
     * @return array<string, Template>
     */
    private function flown(array $slugs): array
    {
        $new = array_diff($slugs, array_keys($this->read));

        if ($new !== []) {
            $found = Template::query()->whereIn('slug', $new)->whereNull('owner_id')->with('currentVersion')->get()->keyBy('slug');

            foreach ($new as $slug) {
                $song = $found->get($slug);
                $this->read[$slug] = $song !== null && FlySong::flies($song) ? $song : null;
            }
        }

        return array_filter(array_intersect_key($this->read, array_flip($slugs)));
    }

    /**
     * For search: the game, its questions and the trail from the tools' hub, where its card is.
     *
     * @param  list<array{0: string, 1: string}>  $faq
     * @return list<array<string, mixed>>
     */
    private static function data(array $faq): array
    {
        $name = (string) __('games.fly.headline');
        $url = Hosts::publicUrl().self::path();

        return [
            [
                '@context' => 'https://schema.org',
                '@type' => 'VideoGame',
                'name' => $name,
                'description' => (string) __('games.fly.description'),
                'url' => $url,
                'image' => Hosts::public(ltrim(self::file('hero-wide.webp'), '/')),
                'gamePlatform' => 'Web browser',
                'applicationCategory' => 'GameApplication',
                'operatingSystem' => 'Any',
                'playMode' => 'https://schema.org/SinglePlayer',
                'isAccessibleForFree' => true,
                'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'USD'],
                'publisher' => ['@type' => 'Organization', 'name' => (string) __('meta.brand'), 'url' => Hosts::publicUrl().'/'],
                'inLanguage' => app()->getLocale(),
            ],
            [
                '@context' => 'https://schema.org',
                '@type' => 'FAQPage',
                'mainEntity' => array_map(static fn (array $qa): array => ['@type' => 'Question', 'name' => $qa[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $qa[1]]], $faq),
            ],
            StructuredData::breadcrumbs([...(SitePages::hubLive() ? [[(string) __('pages.nav.tools'), Hosts::publicUrl().'/tools']] : []), [$name, $url]]),
        ];
    }
}
