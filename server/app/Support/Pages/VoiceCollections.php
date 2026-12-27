<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Support\Templates\Catalogue;
use Illuminate\Support\Facades\Lang;

/**
 * Collections by voice (docs/next-features-2026-11-29.md, feature 3): /songs/soprano-parts, /songs/alto-parts,
 * /songs/tenor-parts and /songs/bass-parts, each every open song's part of that name (SongParts::within, the same
 * listing the voice-type pages sample six of), easiest first, each with its range on one scale. A page is there only
 * with its words (site.voice_collections.<slug>) and at least SongCollections::MIN parts, so it's never thin. The
 * demand check (2026-11-29, Google's suggestions): "<voice> choir songs" for all four, alto the strongest; what people
 * search most is one part of one named song, so each page names the best-known ones in its lead. The view is
 * marketing's (site.voice-collection).
 */
final class VoiceCollections
{
    /** Each page and the part key it lists, highest voice first. */
    public const VOICES = ['soprano-parts' => 'soprano', 'alto-parts' => 'alto', 'tenor-parts' => 'tenor', 'bass-parts' => 'bass'];

    /** The tag on each part link, so its plays are counted from these pages (config/counts.php sources). */
    public const REF = 'voice-list';

    public const VIEW = 'site.voice-collection';

    public function __construct(private readonly SongParts $parts) {}

    /** @return list<string> */
    public static function slugs(): array
    {
        return array_keys(self::VOICES);
    }

    public static function path(string $slug): string
    {
        return '/songs/'.$slug;
    }

    /**
     * A page's parts, easiest first, or [] when it isn't a page (no words, too few parts, the song pages shut).
     *
     * @return list<array{title: string, name: string, url: string, low: int, high: int, lowName: string, highName: string, key: string, level: string|null}>
     */
    public function parts(string $slug): array
    {
        $key = self::VOICES[$slug] ?? null;
        if ($key === null || ! self::worded($slug) || ! SongParts::open()) {
            return [];
        }

        // Every song's part of this name, wherever its range sits: within() takes the named part first, so a song
        // without one comes back with another part, and is left out here.
        $parts = $this->listed[$slug] ??= array_values(array_filter(
            $this->parts->within(1, 127, [$key], PHP_INT_MAX),
            static fn (array $row): bool => $row['key'] === $key,
        ));

        return count($parts) >= SongCollections::MIN ? $parts : [];
    }

    /** @var array<string, list<array{title: string, name: string, url: string, low: int, high: int, lowName: string, highName: string, key: string, level: string|null}>> */
    private array $listed = [];

    /** Whether the page has its words in this language or English. */
    private static function worded(string $slug): bool
    {
        return Lang::has('site.voice_collections.'.$slug.'.title');
    }

    /**
     * The pages that are open now, each with its path and name, for /songs, the sitemap and the voice-type pages.
     *
     * @param  list<string>|null  $keys  only the pages for these part keys
     * @return list<array{slug: string, path: string, name: string}>
     */
    public function open(?array $keys = null): array
    {
        if (! SongParts::open()) {
            return [];
        }
        // Which pages are open, kept under the catalogue's fingerprint (Catalogue::kept), so /songs and the voice-type
        // pages never read every song's notes for a line of links (OpenIndexTest).
        $catalogue = app(Catalogue::class);
        $slugs = (array) Catalogue::kept('voice-collections.open.'.$catalogue->fingerprint(), function (): array {
            // Counted, not listed: listing put every part of every song into words four times over, for four yes or no answers.
            $songs = $this->parts->songsByPart();

            return array_values(array_filter(self::slugs(), static fn (string $slug): bool => self::worded($slug) && ($songs[self::VOICES[$slug]] ?? 0) >= SongCollections::MIN));
        });

        $open = [];
        foreach (self::VOICES as $slug => $key) {
            if (($keys === null || in_array($key, $keys, true)) && in_array($slug, $slugs, true)) {
                $open[] = ['slug' => $slug, 'path' => self::path($slug), 'name' => (string) __('site.voice_collections.'.$slug.'.crumb')];
            }
        }

        return $open;
    }
}
