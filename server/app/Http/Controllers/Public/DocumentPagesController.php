<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Template;
use App\Support\Http\Hosts;
use App\Support\Legal\LegalText;
use App\Support\Pages\Landing;
use App\Support\Pages\SongPage;
use App\Support\Pages\SongParts;
use App\Support\Site\OpenSource;
use App\Support\Site\SitePages;
use App\Support\Templates\Catalogue;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Lang;
use RuntimeException;

/**
 * /guides/<slug> (short guides people search for, each ending in a song to try) and
 * /legal/<page> (the legal pages), from their Markdown in resources/ (as headings, paragraphs and
 * lists; never HTML). No session, cached 5 minutes.
 */
final class DocumentPagesController extends Controller
{
    private const HEADERS = ['Cache-Control' => 'public, max-age=300'];

    /**
     * @return array<string, string>
     */
    public static function headers(): array
    {
        return [...self::HEADERS, ...(config('ops.indexing') === true ? [] : ['X-Robots-Tag' => 'noindex'])];
    }

    /** The guides, in the order a learner meets them. */
    public const GUIDES = [
        // In the order a beginner meets them: what it is, the parts, your voice, then practising.
        'what-is-harmony', 'satb-explained', 'find-your-voice-type', 'how-to-sing-harmony', 'find-your-part', 'hold-your-part',
        'practise-a-choir-part', 'a-round-for-beginners', 'ear-training', 'singing-in-tune', 'practise-intonation-with-a-drone', 'breathing-basics', 'arranging-a-cappella',
        // An a cappella group's drum kit (docs/search-content-plan.md, item 1): the search the dropped course was found for.
        'vocal-percussion',
        // The choir set (docs/search-content-plan.md, item 5), each checked for demand first: the voicings, a descant.
        'choir-voicings', 'what-is-a-descant', 'find-your-starting-note',
        // Written and checked on 2026-11-08 but never listed until now: sight-singing (retitled for the solfege
        // searches, docs/search-content-plan.md) and vibrato.
        'sight-reading-for-singers', 'how-to-sing-with-vibrato',
        // The season's (the coordinator, 2026-11-12: "hanukkah songs for choir" has demand, and Hanukkah begins 4 December).
        'hanukkah-songs-for-choir',
        // Singing together (docs/search-content-plan.md, item 5, marketing2 2026-11-13), each checked for demand first
        // and fact-checked by the courses lead: blend, a sectional, starting a group, barbershop tags.
        'how-to-blend-in-a-choir', 'how-to-run-a-sectional', 'how-to-start-an-a-cappella-group', 'barbershop-tags',
        // Singing every part yourself (docs/search-content-plan.md, 2026-11-23): "sing harmony with yourself", "one-person
        // a cappella", "layering your own voice" have demand, answered today only by music-software tutorials.
        'sing-harmony-with-yourself',
        // Choirs search for SATB learning and practice tracks, answered mostly by paid tracks (2026-11-23): what they
        // are, how to use them, and the library's part pages as free ones.
        'free-satb-learning-tracks',
        // "choir audition tips" / "how to prepare for a choir audition" (2026-11-23), answered mostly by single schools' pages.
        'choir-audition-tips',
        // In carol season (2026-11-23): "easy christmas carols for choir" and "for small choir", answered mostly by sheet-music shops.
        'easy-christmas-carols-for-choir',
        // Discovering and understanding harmony (Hillel's message, 2026-11-23): "how to hear harmony in a song" has demand.
        'how-to-hear-harmony',
        // "what is a cappella" / "a cappella meaning" (2026-11-23): a large search, and a way into hearing harmony.
        'what-is-a-cappella',
        // "how to record vocal harmonies at home" (2026-11-24), answered by DAW and gear blogs: the setup, the timing,
        // the order and a simple mix, in the browser, for the Singers' page.
        'record-vocal-harmonies-at-home',
        // December's part searches (2026-11-29): "and the glory of the lord alto part", "for unto us a child is born alto
        // part" and the Hallelujah's parts, for singers getting ready for a Messiah sing-along.
        'messiah-sing-along',
        // "how to sing a cappella" (2026-12-03): the home page and /for are shown for it just off page one, with no page
        // that answers it; the habits of singing with no instruments, linked from what-is-a-cappella.
        'how-to-sing-a-cappella',
        // The spring season (the coordinator, 2026-12-10): choirs choose Lent and Easter music in January. The library's songs
        // for each day of Holy Week, Easter and Pentecost; each Easter hymn joins it as it opens.
        'lent-and-easter-songs-for-choir',
    ];

    /**
     * The guides this install has (an install without the content has none).
     *
     * @return list<string>
     */
    public static function guides(): array
    {
        $text = app(LegalText::class);

        return array_values(array_filter(self::GUIDES, static fn (string $slug): bool => $text->exists($slug, 'guides')));
    }

    /** The legal pages that are public (the beta agreement is shown in the app). */
    public const LEGAL = ['terms', 'privacy', 'refunds', 'community-guidelines', 'copyright', 'coach-agreement', 'marketplace-terms', 'accessibility', 'security'];

    /** Legal pages there only once Stackapella is open source (the open_source flag). */
    public const OPEN_SOURCE_LEGAL = ['self-hosting-terms'];

    public function guide(string $slug, LegalText $text): Response
    {
        // In the page's language when the guide is written in it (resources/guides/<lang>/), else English.
        $guide = in_array($slug, self::GUIDES, true) ? $this->read($text, $slug, 'guides', app()->getLocale()) : null;

        if ($guide === null) {
            return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, self::headers());
        }

        $song = $guide['song'] !== null ? Template::query()->listed()->whereNotNull('current_version_id')->with('currentVersion')->where('slug', $guide['song'])->first() : null;
        // A guide names its song only while the site may show it (Catalogue::open()).
        $song = $song !== null && Catalogue::isOpen($song) ? $song : null;
        $url = Hosts::publicUrl().'/guides/'.$slug;
        $songPage = $song !== null ? SongPage::of($song) : null;
        // The next guides, in the list's order after this one.
        $guides = self::guides();
        $at = (int) array_search($slug, $guides, true);
        $next = array_slice([...array_slice($guides, $at + 1), ...array_slice($guides, 0, $at)], 0, 3);

        return response()->view('public.guide', [
            'guide' => [
                'slug' => $slug,
                'title' => $guide['title'],
                'description' => (string) $guide['description'],
                // A heading "1. Hear your part alone" is a step on the guide's path: its number apart.
                'blocks' => array_map(static fn (array $block): array => $block['type'] === 'heading' && preg_match('/^(\d+)\.\s+(.+)$/', (string) $block['text'], $m) === 1
                    ? [...$block, 'step' => (int) $m[1], 'text' => $m[2]]
                    : [...$block, 'step' => null], $guide['blocks']),
                'reviewed' => $guide['reviewed'],
                'song' => $songPage,
                // Its song's part pages while they're open (SongParts::hasPages), so the guide can point at each part.
                'parts' => $song !== null && SongParts::hasPages($song) ? array_map(static fn (array $part): array => [
                    'name' => $part['name'], 'url' => '/songs/'.$song->slug.'/'.$part['key'],
                ], SongParts::parts($song)) : [],
                // The guide's questions (pages.guides.faqs.<slug>), shown after its words, with FAQPage data.
                'faq' => array_values(array_filter((array) Lang::get('pages.guides.faqs.'.$slug, []), 'is_array')),
                // The section a panel of the four parts' ranges follows (pages.guides.ranges.after.<slug>), if any.
                'ranges' => Lang::has('pages.guides.ranges.after.'.$slug) ? (string) Lang::get('pages.guides.ranges.after.'.$slug) : null,
                // One line to the singing test's page after the words of the guides it suits, while that page is live.
                'test' => SitePages::singingTestLive() && in_array($slug, (array) Lang::get('pages.guides.singing_test.guides'), true)
                    ? ['line' => (string) __('pages.guides.singing_test.line'), 'link' => (string) __('pages.guides.singing_test.link')] : null,
                'next' => array_map(fn (string $other): array => ['slug' => $other, 'title' => (string) ($this->read($text, $other, 'guides', app()->getLocale())['title'] ?? $other)], $next),
            ],
            // The guide's own song plays beside it whenever it's open ($song is null otherwise): Hillel's "Yes, play for
            // guests" (2026-11-08) for every open song on a public page, as the part pages do (the coordinator,
            // 2026-11-10). Before, only a bundled song played here (Hillel, 2026-10-27).
            'line' => $song !== null ? Landing::line($song) : null,
            // The page shows its heading; search and link previews get the front matter's title (marketing, 2026-11-24:
            // titles set there never reached the page before).
            'meta' => ['title' => $text->frontTitle($slug, app()->getLocale()) ?? $guide['title'], 'description' => (string) $guide['description'], 'url' => $url],
        ], 200, self::headers());
    }

    public function legal(string $page, LegalText $text): Response
    {
        $listed = in_array($page, self::LEGAL, true) || (in_array($page, self::OPEN_SOURCE_LEGAL, true) && OpenSource::on());
        $doc = $listed ? $this->read($text, $page, 'legal') : null;

        if ($doc === null) {
            return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, self::headers());
        }

        // The other policies, each to its page, so every legal page is a link away (the internal-link audit, 2026-11-13: five
        // had no link to them at all).
        $others = [];
        foreach ([...self::LEGAL, ...(OpenSource::on() ? self::OPEN_SOURCE_LEGAL : [])] as $other) {
            $title = $other === $page ? null : ($this->read($text, $other, 'legal')['title'] ?? null);
            if (is_string($title)) {
                $others[] = ['url' => '/legal/'.$other, 'title' => $title];
            }
        }

        return response()->view('public.legal', [
            'document' => ['page' => $page, 'title' => $doc['title'], 'version' => $doc['version'], 'reviewed' => $doc['reviewed'], 'blocks' => $doc['blocks']],
            'others' => $others,
            'meta' => ['title' => $doc['title'], 'description' => '', 'url' => Hosts::publicUrl().'/legal/'.$page],
        ], 200, self::headers());
    }

    /**
     * @return array{version: int, reviewed: bool, language: string, title: string, description: string|null, song: string|null, blocks: list<array{type: string, level: int|null, text: string|null, items: list<string>|null}>}|null
     */
    private function read(LegalText $text, string $name, string $folder, string $language = 'en'): ?array
    {
        try {
            return $text->read($name, $language, $folder);
        } catch (RuntimeException) {
            // Listed but not written yet (a legal page still with the lawyer): not there.
            return null;
        }
    }
}
