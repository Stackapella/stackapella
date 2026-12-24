<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Actions\Choirs\Choirs;
use App\Actions\Ideas\Ideas;
use App\Actions\OwnChoir\ChoirGalleryItems;
use App\Http\Controllers\Public\DocumentPagesController;
use App\Models\Choir;
use App\Models\PageVersion;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Support\Flags;
use App\Support\Languages\Languages;
use App\Support\Languages\SiteLanguages;
use App\Support\OwnChoir\ChoirGallery;
use App\Support\Pages\Carols;
use App\Support\Pages\ChordPages;
use App\Support\Pages\FlyPage;
use App\Support\Pages\Lessons;
use App\Support\Pages\PublicDomain;
use App\Support\Pages\Reference;
use App\Support\Pages\SongCollections;
use App\Support\Pages\SongParts;
use App\Support\Pages\SongStories;
use App\Support\Pages\VoiceCollections;
use App\Support\Pages\Warmups;
use App\Support\Pages\YourChoirStage;
use App\Support\Templates\Catalogue;
use Illuminate\Support\Carbon;

/**
 * The sitemap's pages (docs/go-to-market-plan.md, "Search"), as paths on the public site, and when
 * each last changed in words (its lastmod): a song's page from its current version, an idea's not
 * at all, and every other page from app:sitemap:dates' hash of what a reader sees (page_versions).
 */
final class SitemapPaths
{
    /** Ideas in the sitemap, newest first, leaving room under its 50,000 for everything else. */
    public const MOST_IDEAS = 45000;

    public function __construct(private readonly Ideas $ideas, private readonly Choirs $choirs) {}

    /**
     * @return list<string>
     */
    public function all(): array
    {
        $paths = ['/', '/songs', '/pricing', '/help', ...array_map(static fn (string $slug): string => '/help/'.$slug, HelpGuide::slugs())];

        // The public site's own pages (docs/public-site-plan.md), coming-soon ones too, and the
        // comparison pages once their switch is on.
        $paths = [...$paths, ...SitePages::paths(), ...SitePages::comparePaths()];
        // The free warm-ups (docs/seo-growth-plan.md item 8), each one that can play.
        // The reference pages (docs/seo-growth-plan.md item 4): each family's index and pages, once written.
        $paths = [...$paths, ...Reference::paths()];
        // The courses' lesson pages (docs/seo-lesson-pages-plan.md), each open course's.
        $paths = [...$paths, ...Lessons::paths()];
        $warmups = Warmups::ids();
        if ($warmups !== []) {
            $paths = [...$paths, '/warmups', ...array_map(static fn (string $id): string => '/warmups/'.$id, $warmups)];
        }

        // Fly the Song's page, once the game is open to everyone.
        if (FlyPage::live()) {
            $paths[] = FlyPage::path();
        }

        // The songs the site may show (Catalogue::open()): one waiting for its Monday isn't listed.
        foreach (app(Catalogue::class)->open()->pluck('slug')->sort()->values() as $slug) {
            $paths[] = '/songs/'.$slug;
        }
        // Each part of a live, reviewed, public-domain song, once its page exists.
        if (SongParts::open()) {
            $paths = [...$paths, ...app(SongParts::class)->paths()];
        }
        // Each checked song's chord page (ChordPages: a musician played its chords through), while chord_pages is on.
        $paths = [...$paths, ...app(ChordPages::class)->paths()];
        // The AI landing (Hillel, 2026-11-23), once hearing yourself as a choir is live.
        if (SongParts::switchedOn('own_choir')) {
            $paths[] = '/'.YourChoirStage::SLUGS['en'];
        }
        // The choir gallery's page, while it's open and has a choir to play (empty, it's noindex); its items' pages (their
        // share pages) stay out (noindex).
        if (ChoirGallery::on() && app(ChoirGalleryItems::class)->anyPlayable()) {
            $paths[] = '/'.YourChoirStage::GALLERY['en'];
        }
        // The songs in the public domain, and the songs that will be.
        $paths[] = PublicDomain::PATH;
        // The Christmas carols page, while a carol is open.
        if (app(Carols::class)->slugs() !== []) {
            $paths[] = Carols::PATH;
        }
        // The song collections that are pages (SongCollections: enough open songs).
        foreach (app(SongCollections::class)->open() as $collection) {
            $paths[] = $collection['path'];
        }
        // The collections by voice that are pages (VoiceCollections: enough parts).
        foreach (app(VoiceCollections::class)->open() as $voice) {
            $paths[] = $voice['path'];
        }

        // Ideas on the shelf and the choirs people have sung in, while each is open.
        // One sitemap holds at most 50,000 addresses: the newest ideas fill what's left.
        if ($this->ideas->isOpen()) {
            foreach ($this->ideas->listed()->orderByDesc('id')->limit(self::MOST_IDEAS)->pluck('public_id') as $id) {
                $paths[] = '/ideas/'.$id;
            }
        }

        if ($this->choirs->isOpen()) {
            $open = app(Catalogue::class)->open()->pluck('slug')->all();
            $slugs = Template::query()->listed()->whereNull('deleted_at')->whereIn('id', Choir::query()->whereHas('voices', fn ($voices) => $voices->whereNotNull('in_mix_at'))->select('template_id'))->orderBy('slug')->pluck('slug')
                ->intersect($open);

            foreach ($slugs as $slug) {
                $paths[] = '/choirs/'.$slug;
            }
        }

        foreach (DocumentPagesController::guides() as $guide) {
            $paths[] = '/guides/'.$guide;
        }

        // Open source's pages, once the flag is on (docs/open-source-plan.md, 5.1).
        // About AI voices, indexed while either feature it explains is live (SitePagesController::aiVoices); its pages link here.
        $flags = app(Flags::class);
        foreach (['ai_voices', 'own_choir'] as $feature) {
            if ($flags->exists($feature) && $flags->on($feature)) {
                $paths[] = '/about/ai-voices';
                break;
            }
        }

        $legal = DocumentPagesController::LEGAL;
        if (OpenSource::on()) {
            $paths = [...$paths, ...OpenSource::PAGES];
            $legal = [...$legal, ...DocumentPagesController::OPEN_SOURCE_LEGAL];
        }

        foreach ($legal as $page) {
            if (is_file(resource_path("legal/en/{$page}.md"))) {
                $paths[] = '/legal/'.$page;
            }
        }

        // Each page again in every language that's open and serves it (config/languages.php), under /<lang>/.
        foreach (app(Languages::class)->offered() as $language) {
            if ($language !== 'en') {
                $paths = [...$paths, ...array_map(static fn (string $path): string => SiteLanguages::path($language, $path), array_values(array_filter(array_map('strval', $paths), static fn (string $path): bool => SiteLanguages::serves($language, $path))))];
            }
        }

        return array_values(array_map('strval', $paths));
    }

    /**
     * The pages app:sitemap:dates reads: all but a song's (its version says when it changed) and an
     * idea's (tens of thousands, and no lastmod is better than a guessed one).
     *
     * @param  list<string>  $paths
     * @return list<string>
     */
    public static function hashed(array $paths): array
    {
        return array_values(array_filter($paths, static fn (string $path): bool => ! str_starts_with($path, '/songs/') && ! str_starts_with($path, '/ideas/')));
    }

    /**
     * When the words every song page and part page share last changed (their search titles and descriptions, their
     * steps and links): bumped with each such change (docs/marketing/search-log.md), so the sitemap dates them by it.
     * 2026-11-28: part pages' "Free Learning Track" titles and every song and part page's directors' line.
     */
    public const SONG_WORDS = '2026-11-28';

    /**
     * Each page's lastmod, a W3C date (UTC), for the pages that have one.
     *
     * @return array<string, string>
     */
    public function lastModified(): array
    {
        $dates = [];

        foreach (PageVersion::query()->get(['path', 'changed_at']) as $page) {
            $dates[$page->path] = $page->changed_at->copy()->utc()->toDateString();
        }

        $songs = TemplateVersion::query()->join('templates', 'templates.current_version_id', '=', 'template_versions.id')
            ->whereNotNull('template_versions.created_at')->pluck('template_versions.created_at', 'templates.slug');

        foreach ($songs as $slug => $created) {
            $dates['/songs/'.$slug] = Carbon::parse((string) $created, 'UTC')->toDateString();
        }
        // A song page changes with its story's edits too (its `updated`), whichever is newer.
        foreach (SongStories::slugs() as $slug) {
            $story = SongStories::updated($slug);
            if ($story !== null && isset($dates['/songs/'.$slug]) && $story > $dates['/songs/'.$slug]) {
                $dates['/songs/'.$slug] = $story;
            }
        }

        if (SongParts::open()) {
            $dates = [...$dates, ...app(SongParts::class)->lastModified()];
        }
        // A song's page and its part pages aren't read for their words (hashed() leaves them out), so their shared
        // words' last change (SONG_WORDS) dates them too, whichever is newer: a new title reaches search on recrawl.
        foreach ($dates as $path => $date) {
            if (preg_match('#^/songs/[a-z0-9-]+(/[a-z0-9-]+)?$#', $path) === 1 && $date < self::SONG_WORDS) {
                $dates[$path] = self::SONG_WORDS;
            }
        }
        $carols = app(Carols::class)->lastModified();
        if ($carols !== null) {
            $dates[Carols::PATH] = $carols;
        }
        foreach (app(SongCollections::class)->open() as $collection) {
            $when = app(SongCollections::class)->lastModified($collection['slug']);
            if ($when !== null) {
                $dates[$collection['path']] = $when;
            }
        }

        return $dates;
    }
}
