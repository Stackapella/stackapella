<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Actions\Sets\ShowSet;
use App\Exceptions\Refusal;
use App\Http\Controllers\Controller;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Languages\NoteNames;
use App\Support\Languages\PartNames;
use App\Support\Pages\Landing;
use App\Support\Rights\RightsHere;
use App\Support\Sets\SetSongs;
use App\Support\Site\QrCode;
use App\Support\Site\SitePages;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * A director's set link and handout (the planner's Leader 1; ai-backend's sets.create and sets.show behind set_links):
 * /set, the picker of open songs and parts, which makes the link from the page (js/public/set-picker.js, sets.create);
 * /set/<code>, the page a singer opens, each song's part pages in the director's order; /set/<code>/print, the handout
 * with a QR code a part. Every one ends on Run this as a choir group, is noindex, and keeps nothing about the choir.
 * Not found while set_links is off. In Spanish under /es (config/languages.php).
 */
final class SetPagesController extends Controller
{
    /** The source the handout's links count as (counts.sources). */
    public const REF = 'handout';

    /** The source the set page's links count as, apart from the handout's (director path fix 12). */
    public const PAGE_REF = 'set';

    public function __construct(private readonly Flags $flags) {}

    public function picker(Request $request): Response
    {
        if (! $this->on()) {
            return $this->gone();
        }
        $title = SitePages::title((string) __('site.sets.meta_title'));
        // Each song's parts named in the page's language ("contralto" in Spanish).
        $songs = array_map(static fn (array $song): array => [...$song, 'parts' => array_map(static fn (array $part): array => [...$part, 'name' => PartNames::name($part['key'], $part['name'])], $song['parts'])], array_values(SetSongs::forCountry(RightsHere::country($request))));
        // Opened from a part page's set line (?song=<slug>, next batch 2026-11-30, item 4): that song first, its parts ticked.
        // Only a song the picker offers here; anything else opens the picker as ever.
        $wanted = $request->query('song');
        $pick = null;
        foreach ($songs as $i => $song) {
            if (is_string($wanted) && $song['song'] === $wanted) {
                $pick = $song;
                array_splice($songs, $i, 1);
                array_unshift($songs, $song);

                break;
            }
        }

        return response()->view('site.set-picker', [
            'title' => $title,
            'meta' => ['title' => $title, 'description' => (string) __('site.sets.meta_description'), 'url' => Hosts::publicUrl().'/set'],
            'links' => [...Landing::links(self::REF), 'api' => Hosts::split() ? Hosts::appUrl() : ''],
            'songs' => $songs,
            'pick' => $pick,
            'locale' => $this->locale(),
            'group' => $this->group(),
        ], 200, $this->headers());
    }

    public function show(Request $request, string $code, ShowSet $show): Response
    {
        return $this->set($request, $code, $show, 'site.set');
    }

    public function print(Request $request, string $code, ShowSet $show): Response
    {
        return $this->set($request, $code, $show, 'site.set-print');
    }

    private function set(Request $request, string $code, ShowSet $show, string $view): Response
    {
        if (! $this->on()) {
            return $this->gone();
        }
        $print = $view === 'site.set-print';
        $ref = $print ? self::REF : self::PAGE_REF;
        try {
            // The handout counts as set_print, apart from an opening (director path fix 12).
            $set = $show->handle($code, RightsHere::country($request), $this->locale(), kind: $print ? 'set_print' : 'set_opened');
        } catch (Refusal) {
            return response()->view('site.set-missing', [
                'title' => SitePages::title((string) __('site.sets.not_found_title')),
                'meta' => ['title' => SitePages::title((string) __('site.sets.not_found_title')), 'description' => (string) __('site.sets.not_found_line'), 'url' => Hosts::publicUrl().'/set'],
                'links' => Landing::links(self::REF),
                'songs' => $this->prefix().'/songs',
            ], 404, $this->headers());
        }
        // Each item's page, counted as the page's (?ref=set) or the handout's (?ref=handout); its code drawn here for the
        // print view, and its range named beside the part (fix 12), as its part page names it.
        $songs = SetSongs::forCountry(RightsHere::country($request));
        $items = array_map(static function (array $item) use ($print, $ref, $songs): array {
            $url = (string) ($item['partUrl'] ?? $item['songUrl']);
            $link = self::tagged($url, $ref);
            $part = $item['part'] === null ? null : collect($songs[$item['song']]['parts'] ?? [])->firstWhere('key', $item['part']);
            $range = is_array($part) && is_string($part['lowName'] ?? null) && is_string($part['highName'] ?? null)
                ? (string) __('site.song_part.other_range', ['low' => NoteNames::name($part['lowName']), 'high' => NoteNames::name($part['highName'])])
                : null;

            return [
                ...$item,
                'partName' => $item['partName'] === null ? null : PartNames::name((string) $item['part'], (string) $item['partName']),
                'range' => $range,
                'link' => $link,
                'shown' => preg_replace('#^https?://#', '', $url),
                'qr' => $print ? QrCode::svg($link, 132) : null,
            ];
        }, (array) $set['items']);
        // The handout's own code at its top: the whole set, every part on one page (fix 12).
        $whole = self::tagged((string) $set['url'], self::REF);
        $title = SitePages::title((string) __('site.sets.title'));
        $page = $this->prefix().'/set/'.$set['code'];

        return response()->view($view, [
            'title' => $title,
            'meta' => ['title' => $title, 'description' => (string) __('site.sets.lead'), 'url' => Hosts::publicUrl().'/set/'.$set['code']],
            'links' => Landing::links($ref),
            'set' => [...$set, 'items' => $items],
            'whole' => ['qr' => $print ? QrCode::svg($whole, 160) : null, 'shown' => preg_replace('#^https?://#', '', (string) $set['url'])],
            // Run this as a choir group carries the set (director path fix 3): the new group starts with its songs.
            'group' => $this->group((string) $set['code']),
            'groupShown' => preg_replace('#^https?://#', '', self::absolute(Hosts::app('/groups'))),
            'printPath' => $page.'/print',
            'backPath' => $page,
        ], 200, $this->headers());
    }

    /** A page's address with its source tag. */
    private static function tagged(string $url, string $ref): string
    {
        return $url.(str_contains($url, '?') ? '&' : '?').'ref='.$ref;
    }

    /** A link as printed on paper: always with its host (on one host, Hosts::app gives a path). */
    private static function absolute(string $url): string
    {
        return str_starts_with($url, '/') ? Hosts::publicUrl().$url : $url;
    }

    /** The page's language for the set's links: Spanish under /es, else English. */
    private function locale(): string
    {
        return app()->getLocale() === 'es' ? 'es' : 'en';
    }

    private function prefix(): string
    {
        return $this->locale() === 'es' ? '/es' : '';
    }

    /**
     * Run this as a choir group: the app's choir groups, starting one, from a set (from=set, as the choir plans count it),
     * and from a set's page its code (set=, director path fix 3: groups.create shares its songs into the new group and
     * counts set_to_group). The picker has no set yet.
     */
    private function group(?string $code = null): string
    {
        return Hosts::app('/groups?'.http_build_query(['start' => 1, 'from' => 'set', ...($code === null ? [] : ['set' => $code])]));
    }

    private function on(): bool
    {
        return $this->flags->exists('set_links') && $this->flags->on('set_links');
    }

    /** The pages while set_links is off: not found, as the API answers. */
    private function gone(): Response
    {
        return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, [...$this->headers(), 'Cache-Control' => 'no-store']);
    }

    /**
     * A set is a private list behind a code: never indexed, never cached by a shared cache, and the picker's songs follow
     * the visitor's country.
     *
     * @return array<string, string>
     */
    private function headers(): array
    {
        return [...SongPagesController::headers(), 'X-Robots-Tag' => 'noindex', 'Cache-Control' => 'private, no-store', 'Vary' => 'CF-IPCountry, Accept-Language'];
    }
}
