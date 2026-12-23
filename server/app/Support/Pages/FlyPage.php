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
 * Fly the Song's public page, /games/fly-the-song (docs/fly-the-song-launch-page-plan.md): there only while the game is open
 * to everyone (the fly_song switch), and until then in no list, link or sitemap. Its words are lang/en/games.php, its
 * pictures web/icons/fly/page/ (stills of the game, taken again by coordinator-work/fly-page/retake.sh).
 */
final class FlyPage
{
    public const PATH = '/games/fly-the-song';

    /** The source its links carry into the app (config counts.sources). */
    public const REF = 'games-page';

    /**
     * The songs it offers, each with the picture and the words for the land it flies over (js/flight-world/worlds.js): three
     * the app carries, which need no account, the game's own first song first, then three from the library. Two rows of three,
     * the two night skies never one above the other.
     */
    private const SONGS = [
        'twinkle-twinkle-little-star' => 'stars', 'amazing-grace' => 'valley', 'are-you-sleeping' => 'balloons',
        'drunken-sailor' => 'sea', 'silent-night' => 'snow', 'danny-boy' => 'highlands',
    ];

    /** The song whose harmony it offers to fly, and that part. */
    private const HARMONY = ['amazing-grace', 'alto'];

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
     * @return array{page: string, play: string, steps: list<array{0: string, 1: string}>, songs: list<array{slug: string, title: string, land: string, account: bool, fly: string, url: string}>, harmony: array{title: string, fly: string, learn: string}|null, sharing: bool, faq: list<array{0: string, 1: string}>, data: list<array<string, mixed>>}
     */
    public function view(): array
    {
        $songs = $this->songs();
        $faq = self::pairs('games.fly.faq');

        return [
            'page' => self::PATH,
            'play' => self::game(),
            'steps' => self::pairs('games.fly.how.steps'),
            'songs' => $songs,
            'harmony' => $this->harmony(),
            // A flight itself can be shared only while its own switch is on: until then the page says nothing of it.
            'sharing' => $this->flags->on(Flight::FLAG),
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
     * SONGS that can be flown by anyone, anywhere: open, with a part long enough, and protected in no country, so the page is
     * the same for everyone and a song that isn't open is never named.
     *
     * @return list<array{slug: string, title: string, land: string, account: bool, fly: string, url: string}>
     */
    private function songs(): array
    {
        $found = $this->flown(array_keys(self::SONGS));
        $cards = [];

        foreach (self::SONGS as $slug => $land) {
            if (isset($found[$slug])) {
                $cards[] = [
                    'slug' => $slug,
                    'title' => (string) $found[$slug]->title,
                    'land' => $land,
                    'account' => $found[$slug]->access === TemplateAccess::Plus,
                    'fly' => self::game(['song' => $slug]),
                    'url' => '/songs/'.$slug,
                ];
            }
        }

        return $cards;
    }

    /** @return array{title: string, fly: string, learn: string}|null */
    private function harmony(): ?array
    {
        [$slug, $part] = self::HARMONY;
        $song = $this->flown([$slug])[$slug] ?? null;

        return $song === null ? null : ['title' => (string) $song->title, 'fly' => self::game(['song' => $slug, 'part' => $part]), 'learn' => '/songs/'.$slug.'/'.$part];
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
                $this->read[$slug] = $song !== null && FlySong::flies($song) && ! $this->rights->variesByCountry($song) ? $song : null;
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
        $url = Hosts::publicUrl().self::PATH;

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
