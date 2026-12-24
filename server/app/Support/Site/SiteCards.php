<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Http\Controllers\Public\DocumentPagesController;
use App\Support\Languages\SiteLanguages;
use App\Support\Legal\LegalText;
use App\Support\Pages\Carols;
use App\Support\Pages\Reference;
use App\Support\Pages\SongCollections;
use App\Support\Pages\Warmups;
use App\Support\Sharing\LinkCard;
use App\Support\Sharing\LinkCards;
use Illuminate\Support\Facades\Lang;

/**
 * What each of the site's own pages says on its link picture (LinkCard): its own headline, in the page's language, on its
 * family's painting. A page with no card of its own takes the nearest page above it that has one (a lesson its course's),
 * else home's picture. The songs' pages have SongCards.
 */
final class SiteCards
{
    /** The picture for a page of the site, by its address. */
    public static function image(string $url): string
    {
        $path = SiteLanguages::englishPath((string) parse_url($url, PHP_URL_PATH), app()->getLocale());
        $parts = array_values(array_filter(explode('/', $path), static fn (string $part): bool => $part !== ''));

        for ($n = count($parts); $n > 0; $n--) {
            $card = self::card('/'.implode('/', array_slice($parts, 0, $n)));

            if ($card !== null) {
                return app(LinkCards::class)->url($card);
            }
        }

        return LinkCards::fallback();
    }

    /** A page's card by its English path, in the language in use; null for a page with none of its own. */
    public static function card(string $path): ?LinkCard
    {
        [$family, $slug] = [...explode('/', trim($path, '/'), 2), ''];

        if ($slug === '') {
            return self::index($family);
        }

        [$place, $label, $headline] = match (true) {
            $family === 'features' => ['lake', __('pages.site.features'), "site.features.pages.{$slug}.headline"],
            $family === 'for' => ['lake', __('pages.site.for'), "site.for.pages.{$slug}.headline"],
            $family === 'integrations' => ['lake', __('site.integrations.index.eyebrow'), "site.integrations.pages.{$slug}.headline"],
            $family === 'courses' => ['golden', __('site.link_card.course'), "site.courses.pages.{$slug}.headline"],
            $family === 'warmups' => ['golden', __('site.warmups.index.eyebrow'), "site.warmups.pages.{$slug}.headline"],
            $path === '/tools/embed' => ['morning', __('site.tools.embed.eyebrow'), 'site.tools.embed.headline'],
            $family === 'tools' => ['morning', __('site.link_card.tool'), isset(SitePages::TOOL_VARIANTS[$slug]) ? "site.tools.variants.{$slug}.headline" : "site.tools.pages.{$slug}.headline"],
            $family === 'help' => ['night', __('pages.nav.help'), "pages.help.pages.{$slug}.title"],
            $family === 'songs' => ['sunset', __('site.link_card.learn'), $path === Carols::PATH ? 'site.carols.headline' : "site.collections.{$slug}.headline"],
            default => ['', '', ''],
        };

        if ($family === 'guides') {
            return in_array($slug, DocumentPagesController::guides(), true)
                ? LinkCard::from('night', (string) __('site.link_card.guide'), app(LegalText::class)->read($slug, app()->getLocale(), 'guides')['title'])
                : null;
        }

        if (isset(Reference::FAMILIES[$family])) {
            return in_array($slug, Reference::slugs($family), true)
                ? LinkCard::from('morning', (string) Reference::index($family)['eyebrow'], (string) Reference::page($family, $slug)['headline'])
                : null;
        }

        if ($headline === '' || ! Lang::has($headline)) {
            return null;
        }

        // A collection's headline goes on in its own accent words ("Hymns in four parts, part by part").
        return $family === 'songs'
            ? new LinkCard($place, (string) $label, rtrim((string) __($headline), ', '), self::capital((string) __($headline.'_em')))
            : LinkCard::from($place, (string) $label, (string) __($headline));
    }

    /**
     * Every page of the site with a card of its own, by its English path: those app:link-cards draws in advance.
     *
     * @return list<string>
     */
    public static function paths(): array
    {
        $under = static fn (string $family, array $slugs): array => $slugs === [] ? [] : ["/{$family}", ...array_map(static fn (string $slug): string => "/{$family}/{$slug}", array_values($slugs))];

        return [
            ...$under('features', SitePages::FEATURES),
            ...array_slice($under('for', SitePages::forPages()), 1),
            ...$under('courses', SitePages::courses()),
            ...($tools = $under('tools', [...(SitePages::embedLive() ? ['embed'] : []), ...SitePages::TOOLS, ...SitePages::variants()])) === [] || SitePages::hubLive() ? $tools : array_slice($tools, 1),
            ...array_merge(...array_map(static fn (string $family): array => $under($family, Reference::slugs($family)), array_keys(Reference::FAMILIES))),
            '/songs',
            ...(app(Carols::class)->slugs() === [] ? [] : [Carols::PATH]),
            ...array_column(app(SongCollections::class)->open(), 'path'),
            ...(SitePages::hasHowItWorks() ? ['/how-it-works'] : []),
            '/pricing', '/about', '/press', '/whats-new',
            ...$under('help', HelpGuide::slugs()),
            ...$under('guides', DocumentPagesController::guides()),
            ...$under('warmups', Warmups::ids()),
            ...$under('integrations', SitePages::INTEGRATIONS),
        ];
    }

    /** A family's own page, or one of the site's single pages. */
    private static function index(string $page): ?LinkCard
    {
        if (isset(Reference::FAMILIES[$page])) {
            return Reference::slugs($page) === [] ? null : LinkCard::from('morning', (string) Reference::index($page)['eyebrow'], (string) Reference::index($page)['headline']);
        }

        // About, press and the guides lead with a sentence too long to read in a chat, so their cards have a short title.
        [$place, $label, $headline] = match ($page) {
            'features' => ['lake', 'pages.site.features', 'site.features.index.headline'],
            'courses' => ['golden', 'pages.site.courses', 'site.courses.index.headline'],
            'tools' => ['morning', 'site.tools.index.eyebrow', 'site.tools.index.headline'],
            'songs' => ['sunset', 'pages.songs.eyebrow', 'pages.songs.headline'],
            'warmups' => ['golden', 'site.warmups.index.eyebrow', 'site.warmups.index.headline'],
            'integrations' => ['lake', 'site.integrations.index.eyebrow', 'site.integrations.index.headline'],
            'help' => ['night', 'pages.nav.help', 'pages.help.meta_title'],
            'guides' => ['night', 'pages.guides.eyebrow', 'site.link_card.guides'],
            'how-it-works' => ['lake', 'site.how.eyebrow', 'site.how.headline'],
            'pricing' => ['lake', 'pages.nav.pricing', 'pages.pricing.headline'],
            'about' => ['lake', 'pages.nav.about', 'site.link_card.about'],
            'press' => ['lake', 'pages.nav.press', 'site.link_card.press'],
            'whats-new' => ['lake', 'pages.nav.whats_new', 'site.whats_new.lead'],
            default => ['', '', ''],
        };

        return $headline === '' || ! Lang::has($headline) ? null : LinkCard::from($place, (string) __($label), (string) __($headline));
    }

    private static function capital(string $words): string
    {
        return mb_strtoupper(mb_substr($words, 0, 1)).mb_substr($words, 1);
    }
}
