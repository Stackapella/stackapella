<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Actions\OwnChoir\ChoirGalleryItems;
use App\Http\Controllers\Controller;
use App\Models\Harmony;
use App\Models\Template;
use App\Support\Admin\StaffDevice;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Languages\SiteLanguages;
use App\Support\Languages\SongWords;
use App\Support\Legal\LegalText;
use App\Support\OwnChoir\ChoirGallery;
use App\Support\OwnChoir\ClipTune;
use App\Support\Pages\Landing;
use App\Support\Pages\MudeoArrival;
use App\Support\Pages\Prices;
use App\Support\Pages\YourChoirStage;
use App\Support\Rights\RightsHere;
use App\Support\SingingTest\Scoring;
use App\Support\Site\HelpGuide;
use App\Support\Site\OpenSource;
use App\Support\Site\SitePages;
use App\Support\Site\WhatsNew;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\HtmlString;
use Illuminate\Support\Str;

/**
 * About, the press kit and what's new (docs/public-site-plan.md). No session. About shows mudeo's
 * story only to mudeo's singers (MudeoArrival), so it's never cached as one visitor's page.
 */
final class SitePagesController extends Controller
{
    /** /ai-harmony-singing's library card (merged-v4): the songs a visitor knows, each as its tune's opening notes. */
    /** The switch for hearing a song of your own as a choir (named by the backend and frontend when they build it). */
    private const OWN_SONGS = 'own_choir_songs';

    /** /ai-harmony-singing's own ref into the app (agreed with the frontend: the app turns AI on by it, as by sa_for=ai). */
    private const AI_REF = 'ai-harmony-singing';

    private const CHOIR_SONGS = ['silent-night', 'amazing-grace', 'happy-birthday', 'joy-to-the-world'];

    public function about(Request $request): Response
    {
        $ref = Landing::ref($request->query('ref'));
        $mudeo = MudeoArrival::is($request, $ref);

        return response()->view('site.about', [
            ...$this->frame('about', '/about', $ref),
            // Hillel's note: the contact address linked where it says :email, his name linked in the signature.
            'note' => array_map(static fn (mixed $paragraph): HtmlString => self::email((string) $paragraph), array_values((array) Lang::get('site.about.note'))),
            'signature' => self::founder((string) __('site.about.signature')),
            'mudeo' => $mudeo ? array_values(array_map('strval', (array) Lang::get('site.about.mudeo.body'))) : [],
            'openSource' => OpenSource::on(),
        ], 200, [...SongPagesController::headers(), 'Cache-Control' => 'no-cache', 'Vary' => 'Cookie']);
    }

    /**
     * How it works, on its own page (Hillel: like Pricing and Help): the landing's steps and its
     * four-voice mixer. There once the landing agent's view is (a missing one is the gone page).
     */
    public function howItWorks(Request $request): Response
    {
        if (! SitePages::hasHowItWorks()) {
            return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, SongPagesController::headers());
        }

        $hero = Landing::hero();

        return response()->view('site.how-it-works', [
            ...$this->frame('how', '/how-it-works', Landing::ref($request->query('ref'))),
            'hero' => $hero,
            'pictures' => $hero !== null ? Landing::pictures($hero) : null,
        ], 200, [...SongPagesController::headers(), 'Cache-Control' => 'no-cache', 'Vary' => 'Cookie']);
    }

    /**
     * About AI voices (docs/ai-voices-build-plan.md, marketing item 2): unlisted. While both the ai_voices and own_choir
     * switches are off (or not yet defined) it is not found, except on an admin's device (StaffDevice::previews, the
     * Spanish preview's key), which sees it kept out of search and kept by nobody (the coordinator, 2026-11-20). "Your voice stays yours" says
     * what's true of own-voice songs while own_choir is on.
     */
    public function aiVoices(Request $request, Flags $flags): Response
    {
        // Live with either feature it explains: AI guides (ai_voices) or own-voice songs (own_choir), whose pages link here.
        $on = self::switchedOn($flags, 'ai_voices') || self::switchedOn($flags, 'own_choir');

        if (! $on && ! StaffDevice::previews($request)) {
            return response()->view('public.page-gone', ['links' => ['app' => '/about']], 404, [...SongPagesController::headers(), 'Cache-Control' => 'no-store', 'X-Robots-Tag' => 'noindex']);
        }

        return response()->view('site.ai-voices', [
            ...$this->frame('ai_voices', '/about/ai-voices', Landing::ref($request->query('ref'))),
            'indexed' => $on,
            'ownChoir' => $ownChoir = self::switchedOn($flags, 'own_choir'),
            // Only the choir is live (no AI guides yet): the page explains it alone (site.ai_voices.choir_only).
            'choirOnly' => $ownChoir && ! self::switchedOn($flags, 'ai_voices'),
            'remove' => self::email((string) __('site.ai_voices.remove.body')),
        ], 200, [...SongPagesController::headers(), ...($on ? [] : ['X-Robots-Tag' => 'noindex', 'Cache-Control' => 'no-store'])]);
    }

    /**
     * The singing test's page (/singing-test, /es/singing-test; docs/singing-test-v1.md, "later"; ai-voice's task,
     * 2026-12-03): what the test is, what its score means, an example result scored by the real rule, and Take the test
     * into the app (?ref=singing-test-page, which also opens the test in a newcomer's first week: singing-test/store.js).
     * Not found while the test isn't on for everyone (singing_test), so its button always works.
     */
    public function singingTest(Request $request): Response
    {
        if (! SitePages::singingTestLive()) {
            return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, [...SongPagesController::headers(), 'X-Robots-Tag' => 'noindex']);
        }

        return response()->view('site.singing-test', [
            ...$this->frame('singing_test', '/singing-test', Landing::ref($request->query('ref'))),
            'take' => Hosts::app('/voice/test?'.http_build_query(['ref' => self::SINGING_TEST_REF])),
            'sample' => self::singingTestSample(),
        ], 200, SongPagesController::headers());
    }

    /** The source a singing test page's Take the test counts as (config counts.sources; singing-test/store.js SITE_REF). */
    public const SINGING_TEST_REF = 'singing-test-page';

    /**
     * The page's example result: one made-up singer's items, scored by the test's own rule (Scoring), so the card can
     * never say what the test wouldn't. Each row's cents are the items' own averages.
     *
     * @return array{total: int|null, band: string|null, scores: array{match: float|null, back: float|null, hold: float|null}, cents: array{match: int, back: int, hold: int}}
     */
    public static function singingTestSample(): array
    {
        $match = array_map(static fn (int $c): array => ['centsOff' => $c], [25, -31, 28, -26, 30, -27, 29, -28, 26, -30, 27, -29]);
        $back = array_fill(0, 6, ['notes' => array_map(static fn (int $c): array => ['centsOff' => $c], [30, -36, 35, -35])]);
        $hold = [['spreadCents' => 11, 'driftCents' => 6], ['spreadCents' => 11, 'driftCents' => -6]];
        $mean = static fn (array $xs): int => (int) round(array_sum(array_map('abs', $xs)) / count($xs));
        $scored = Scoring::score($match, $back, $hold, false);

        return [
            'total' => $scored['total'],
            'band' => $scored['band'],
            'scores' => $scored['scores'],
            'cents' => [
                'match' => $mean(array_column($match, 'centsOff')),
                'back' => $mean(array_merge(...array_map(static fn (array $p): array => array_column($p['notes'], 'centsOff'), $back))),
                'hold' => $mean(array_map(static fn (array $h): float => $h['spreadCents'] + abs($h['driftCents']) / 2, $hold)),
            ],
        ];
    }

    /**
     * Hear yourself as a choir (docs/ai-voices-build-plan.md, phase 3's launch page): ready but unpublished. While the
     * own_choir switch is off (or not yet defined) it is not found, except on an admin's device, which sees it kept out
     * of search and kept by nobody, as About AI voices is.
     */
    public function yourChoir(Request $request, Flags $flags, YourChoirStage $stage): Response
    {
        $on = self::switchedOn($flags, 'own_choir');

        if (! $on && ! StaffDevice::previews($request)) {
            return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, [...SongPagesController::headers(), 'Cache-Control' => 'no-store', 'X-Robots-Tag' => 'noindex']);
        }

        // Its links into the app carry the visitor's own ref (a shared link still counts), else ai-harmony-singing: with it the
        // app knows the visitor came for AI even where the device's note (sa_for=ai, js/public/your-choir.js) is lost.
        $ref = Landing::ref($request->query('ref')) ?? self::AI_REF;
        $frame = $this->frame('your_choir', '/'.YourChoirStage::SLUGS['en'], $ref);
        foreach (['start', 'app', 'plus', 'create'] as $link) {
            $frame['links'][$link] = self::forAi((string) $frame['links'][$link]);
        }
        // A search title of its own (marketing): the page's name, Hear yourself as a choir, stays its heading.
        $frame['title'] = $frame['meta']['title'] = SitePages::title((string) __('site.your_choir.meta_title'));
        // Its link card in the page's language, where one is drawn (tool/link_cards.py: YourChoirStage::CARD, in English and Spanish).
        $card = (app()->getLocale() === 'en' ? '' : app()->getLocale().'-').YourChoirStage::CARD;
        if (is_file(dirname(base_path()).'/web/icons/og/'.$card.'.png')) {
            $frame['meta']['image'] = Hosts::public('/icons/og/'.$card.'.png');
        }

        return response()->view('site.your-choir', [
            ...$frame,
            'indexed' => $on,
            // Silent Night in the app, ready to hear yourself as a choir (the app's `choir` link, agreed with the frontend).
            // The choir page on the tune the app offers first (ClipTune::recommended, Amazing Grace all year: slow tunes make
            // a better voice, and Happy Birthday's quick capture failed most takes; ai-choir-page's read, 2026-12-03), named
            // on the button; the picture and the demo stay PICTURE_SONG's.
            'try' => self::forAi(Hosts::app('/?'.http_build_query(['song' => $startSong = ClipTune::recommended() ?? YourChoirStage::PICTURE_SONG, 'choir' => 1, 'ref' => $ref]))),
            'startSong' => SongWords::title((string) (Template::query()->where('slug', $startSong)->value('title') ?? ''), $startSong),
            // The stage: one real voice becoming the AI's two parts, then four (YourChoirStage, from VoiceDemo's own
            // voices and gating); null, and the page shows no demo, until every voice is there.
            'stage' => $shown = $stage->stage(),
            // Without the demo's voices (track B may open before any singer's voice is licensed for AI; Hillel, 2026-11-21:
            // "lets support starting track B without A ... so there aren't samples"): the arrangement as a picture, no sound.
            'picture' => $shown === null ? $picture = YourChoirStage::picture(self::choirTemplates()->get(YourChoirStage::PICTURE_SONG)) : null,
            // The same song's four parts for the friends section, whichever stage shows.
            'parts' => ($picture ?? YourChoirStage::picture(self::choirTemplates()->get(YourChoirStage::PICTURE_SONG)))['parts'] ?? [],
            // A song of your own (hummed, or with your own words: Hillel, 2026-11-20), only once its switch is on (the
            // coordinator: the page never promises what isn't live); the app's create screen (agreed with the frontend).
            'own' => self::switchedOn($flags, self::OWN_SONGS) ? self::forAi(Hosts::app('/create?'.http_build_query(['ref' => $ref]))) : null,
            // The library card's songs, each with its story's picture, as the songs hub shows them.
            'songs' => self::choirSongs(),
            // The choir gallery, once it's open (docs/choir-gallery-plan.md, 2): See the gallery.
            'gallery' => ChoirGallery::on() ? '/'.YourChoirStage::GALLERY['en'] : null,
            'toolsUrl' => SitePages::toolsHome(),
            // A choir with friends, once its switch is on (docs/choir-together-plan.md): its section and question.
            'together' => self::switchedOn($flags, 'own_choir_together'),
            // Plus's prices in the visitor's currency, for the questions that name them (the marketing review, 2026-11-22).
            'price' => Prices::of(Prices::currency($request)),
        ], 200, [...SongPagesController::headers(), 'Vary' => 'CF-IPCountry, Accept-Language', ...($on ? [] : ['X-Robots-Tag' => 'noindex', 'Cache-Control' => 'no-store'])]);
    }

    /**
     * A link into the app from /ai-harmony-singing with `for=ai` too (agreed with the frontend): the app turns this device's AI
     * on by it where the device's note (sa_for=ai) is lost and the visitor's own ref stands in for ai-harmony-singing. Only a
     * choice, never a source: what counts is the ref.
     */
    private static function forAi(string $url): string
    {
        return $url.(str_contains($url, '?') ? '&' : '?').'for=ai';
    }

    /**
     * The choir gallery (/ai-harmony-singing/gallery, /es/armonias-con-ia/galeria; docs/choir-gallery-plan.md, 2): the
     * approved choirs, newest first, hidden where their song is withheld, each as "A singer" with its song, its parts, the
     * AI label, its player and Report, never a name or a count; each item's own page is its share page. Not found while
     * choir_gallery is off; with nothing approved yet it says the first choirs are on their way, and how to make your own, and
     * is noindex (out of the sitemap too) until a choir anyone can play is in it.
     */
    public function choirGallery(Request $request, ChoirGalleryItems $gallery): Response
    {
        if (! ChoirGallery::on()) {
            return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, [...SongPagesController::headers(), 'Cache-Control' => 'no-store', 'X-Robots-Tag' => 'noindex']);
        }

        ['items' => $items, 'indexed' => $indexed] = $gallery->forPage(RightsHere::country($request));
        // Each choir's own recording, as its share page plays it (its mix on the media disk), and its length.
        $shares = Harmony::query()->whereIn('public_id', array_column($items, 'harmonyId'))->get(['public_id', 'media_audio_key', 'frames', 'sample_rate'])->keyBy('public_id');
        $media = Storage::disk('media');
        $items = array_values(array_filter(array_map(static function (array $item) use ($shares, $media): ?array {
            $share = $shares->get($item['harmonyId']);
            if ($share === null || ! filled($share->media_audio_key)) {
                return null;
            }
            $seconds = (int) round($share->durationSeconds());

            return [...$item, 'audioUrl' => $media->url((string) $share->media_audio_key), 'audioType' => 'audio/mp4', 'seconds' => $seconds, 'length' => intdiv($seconds, 60).':'.str_pad((string) ($seconds % 60), 2, '0', STR_PAD_LEFT)];
        }, $items)));
        $title = SitePages::title((string) __('site.choir_gallery.title'));

        return response()->view('site.choir-gallery', [
            'title' => $title,
            'meta' => ['title' => $title, 'description' => (string) __('site.choir_gallery.description'), 'url' => Hosts::publicUrl().'/'.YourChoirStage::GALLERY['en']],
            'links' => [...Landing::links(self::AI_REF), 'api' => Hosts::split() ? Hosts::appUrl() : null],
            'items' => $items,
            'make' => '/'.YourChoirStage::SLUGS['en'],
        ], 200, [...SongPagesController::headers(), 'Vary' => 'CF-IPCountry, Accept-Language', ...($indexed ? [] : ['X-Robots-Tag' => 'noindex'])]);
    }

    /**
     * /your-choir, the page's first address: moved for good to the page in the same language (/ai-harmony-singing, /es/armonias-con-ia), its query kept (a
     * shared link's ?ref= still counts where it lands).
     */
    public function yourChoirMoved(Request $request): RedirectResponse
    {
        return new RedirectResponse(Landing::withQuery($request, SiteLanguages::path(app()->getLocale(), '/'.YourChoirStage::SLUGS['en'])), 301);
    }

    /**
     * The songs on /ai-harmony-singing's library card: the four of merged-v4, those that are open, each with its title and its
     * tune's opening as a lane of notes (never a photo on this page: Hillel, 2026-11-20, "they look out of place").
     *
     * @return list<array{slug: string, title: string, tune: array{beats: float, notes: list<array{beat: float, length: float, y: float}>}, url: string}>
     */
    private static function choirSongs(): array
    {
        $songs = self::choirTemplates();

        return array_values(array_filter(array_map(static function (string $slug) use ($songs): ?array {
            $song = $songs->get($slug);

            return $song === null ? null : [
                'slug' => $slug,
                'title' => SongWords::title((string) $song->title, $slug),
                'tune' => YourChoirStage::tune($song),
                // Straight into the app's choir for this song (Hillel, 2026-11-22: "go right into their choice"), where the
                // choir can sing it; otherwise, or while the switch is off (an admin's preview), the song's page.
                'url' => ($choir = SongPagesController::choirLink($song, true, self::AI_REF)) !== null ? self::forAi($choir) : '/songs/'.$slug,
            ];
        }, self::CHOIR_SONGS)));
    }

    /**
     * The library card's songs with their current versions, loaded once a request (the picture reuses its song).
     *
     * @return Collection<string, Template>
     */
    private static function choirTemplates(): Collection
    {
        return once(static fn () => Template::query()->official()->whereNull('hidden_at')->whereIn('slug', self::CHOIR_SONGS)->with('currentVersion')->get()->keyBy('slug'));
    }

    /** A switch that may not be defined yet: off until it is. */
    private static function switchedOn(Flags $flags, string $name): bool
    {
        return $flags->exists($name) && $flags->on($name);
    }

    public function press(Request $request): Response
    {
        $price = Prices::of(Prices::currency($request));
        // The site's own pages first (web/icons/press/<id>-light|dark|game.png: the landing, a song page and the courses
        // page, in both skins), then the user guide's screenshots (both themes), those that are shot; each with its
        // downloads in light, dark and, for the site's, game mode.
        $shots = array_map(static fn (array $shot): array => [...$shot, 'downloads' => array_values(array_filter([
            ['label' => (string) __('site.press_words.light'), 'href' => $shot['files']['light']['png'], 'download' => true],
            ['label' => (string) __('site.press_words.dark'), 'href' => $shot['files']['dark']['png'], 'download' => true],
            isset($shot['files']['game']) ? ['label' => (string) __('site.press_words.game'), 'href' => $shot['files']['game']['png'], 'download' => true] : null,
        ]))], [...self::siteShots(), ...array_values(array_filter(array_map(static function (string $id, string $caption): ?array {
            $files = HelpGuide::shot($id);

            return $files === null ? null : ['id' => $id, 'caption' => $caption, 'files' => $files];
        }, array_keys((array) Lang::get('site.press_words.shots')), array_values((array) Lang::get('site.press_words.shots')))))]);
        $wide = static fn (array $shot): bool => $shot['files']['light']['width'] > $shot['files']['light']['height'];

        return response()->view('site.press', [
            ...$this->frame('press', '/press', Landing::ref($request->query('ref'))),
            'shots' => $shots,
            // Wide ones first, then those shot on a phone.
            'shotGroups' => ['wide' => array_values(array_filter($shots, $wide)), 'phone' => array_values(array_filter($shots, static fn (array $shot): bool => ! $wide($shot)))],
            // The logo's files, each "The mark, 1024 square (PNG)" as its name and its kind as a small tag.
            'files' => array_map(static function (array $file): array {
                $words = (string) __('site.press_words.'.$file[0]);

                return preg_match('/^(.*) \((.*)\)$/u', $words, $m) === 1 ? ['label' => $m[1], 'tag' => $m[2], 'href' => $file[1], 'download' => true] : ['label' => $words, 'href' => $file[1], 'download' => true];
            }, [
                ['wordmark_light', '/icons/brand/stackapella-wordmark-light.svg'], ['wordmark_dark', '/icons/brand/stackapella-wordmark-dark.svg'],
                ['stacked_light', '/icons/brand/stackapella-stacked-light.svg'], ['stacked_dark', '/icons/brand/stackapella-stacked-dark.svg'],
                ['wordmark_png', '/icons/brand/stackapella-wordmark-light-1200.png'], ['logo_svg', '/icons/icon.svg'],
                ['mark_png', '/icons/brand/stackapella-mark-1024.png'], ['card', '/icons/og-landing.png'],
            ]),
            'facts' => array_map(static fn (mixed $v): HtmlString => self::founder(str_replace([':price_month', ':price_year', ':price', ':repo'], [$price['month'], $price['year'], $price['yearAsMonth'], OpenSource::repo()], (string) $v)), [
                ...(array) Lang::get('site.press.facts'),
                ...(OpenSource::on() ? [(string) __('site.press.open_source_label') => (string) __('site.press.open_source_fact')] : []),
            ]),
        ], 200, [...SongPagesController::headers(), 'Vary' => 'CF-IPCountry, Accept-Language']);
    }

    public function guides(Request $request, LegalText $text): Response
    {
        $title = SitePages::title((string) __('pages.guides.title'));

        return response()->view('site.guides', [
            'title' => $title,
            'meta' => ['title' => $title, 'description' => (string) __('pages.guides.description'), 'url' => Hosts::publicUrl().'/guides'],
            'links' => Landing::links(Landing::ref($request->query('ref'))),
            'cards' => array_map(static function (string $slug) use ($text): array {
                $guide = $text->read($slug, folder: 'guides');

                return ['slug' => $slug, 'name' => $guide['title'], 'summary' => (string) $guide['description'], 'url' => '/guides/'.$slug, 'soon' => false];
            }, DocumentPagesController::guides()),
        ], 200, SongPagesController::headers());
    }

    public function whatsNew(Request $request): Response
    {
        return response()->view('site.whats-new', [
            ...$this->frame('whats_new', '/whats-new', Landing::ref($request->query('ref'))),
            'entries' => WhatsNew::entries(),
            // Each entry as a row (site/r/_rows), linkable by its title.
            'rows' => array_map(static fn (array $entry): array => ['id' => Str::slug($entry['title']), 'title' => $entry['title'], 'body' => $entry['body']], WhatsNew::entries()),
        ], 200, SongPagesController::headers());
    }

    /**
     * The site's own pages for the press kit (site.press_words.site_shots), each in its light, dark and game files when
     * all three are there, in the app shots' shape.
     *
     * @return list<array{id: string, caption: string, files: array<string, array{png: string, width: int, height: int}>}>
     */
    private static function siteShots(): array
    {
        $shots = [];
        foreach ((array) Lang::get('site.press_words.site_shots') as $id => $caption) {
            $files = [];
            foreach (['light', 'dark', 'game'] as $variant) {
                $path = dirname(base_path()).'/web/icons/press/'.$id.'-'.$variant.'.png';
                $size = is_file($path) ? getimagesize($path) : false;
                if ($size === false) {
                    continue 2;
                }
                $files[$variant] = ['png' => '/icons/press/'.$id.'-'.$variant.'.png', 'width' => (int) $size[0], 'height' => (int) $size[1]];
            }
            $shots[] = ['id' => (string) $id, 'caption' => (string) $caption, 'files' => $files];
        }

        return $shots;
    }

    /**
     * Words with :founder made his name, linked to his site: escaped first, then the name alone linked.
     */
    private static function email(string $words): HtmlString
    {
        $email = (string) config('site.contact_email');
        $link = '<a class="s-lk" href="mailto:'.e($email).'">'.e($email).'</a>';

        return new HtmlString(str_replace(':email', $link, e($words)));
    }

    private static function founder(string $words): HtmlString
    {
        $link = '<a class="s-lk" href="'.e((string) config('site.founder_url')).'">'.e((string) config('site.founder')).'</a>';

        return new HtmlString(str_replace(':founder', $link, e($words)));
    }

    /**
     * @return array{title: string, meta: array{title: string, description: string, url: string}, links: array{start: string, app: string, plus: string, create: string}}
     */
    private function frame(string $key, string $path, ?string $ref): array
    {
        $title = SitePages::title((string) __('site.'.$key.'.title'));

        return [
            'title' => $title,
            'meta' => ['title' => $title, 'description' => (string) __('site.'.$key.'.description'), 'url' => Hosts::publicUrl().$path],
            'links' => Landing::links($ref),
        ];
    }
}
