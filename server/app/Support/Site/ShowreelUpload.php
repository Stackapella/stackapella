<?php

declare(strict_types=1);

namespace App\Support\Site;

use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * Puts the landing's film on the media CDN (app:showreel:upload): the renders in a folder (they're
 * never in git), checked against the manifest that is (server/public/videos/showreel/manifest.json),
 * then uploaded to showreel/<version>/ with their types, cached for a year. A new render is a new
 * manifest, so a new folder: a page never mixes two renders, and nothing cached goes stale.
 */
final class ShowreelUpload
{
    public const PREFIX = 'showreel';

    /**
     * The render's files in `$folder`, checked: the folder's manifest is the one in git (so the
     * pages ask for this render), and every file it lists is there, at its size and sha256, of a
     * type the CDN serves, with every file the pages use among them.
     *
     * @return list<string> the file names, in upload order
     */
    public static function files(string $folder, string $language = 'en'): array
    {
        $root = realpath($folder);

        if ($root === false || ! is_dir($root)) {
            throw new RuntimeException("{$folder} isn't a folder.");
        }

        $committed = Showreel::manifest($language);

        if (! is_file($committed) || Showreel::language($language) !== $language) {
            throw new RuntimeException('There is no manifest.json in server/public/videos/showreel'.($language === 'en' ? '' : '/'.$language).': render the film first.');
        }

        $names = RenderFiles::check($root, $committed);
        $wanted = array_map(static fn (string $url): string => basename((string) parse_url($url, PHP_URL_PATH)), self::pageFiles($language));

        if (($missing = array_values(array_diff($wanted, $names))) !== []) {
            throw new RuntimeException('The manifest is missing what the pages use: '.implode(', ', $missing).'.');
        }

        sort($names);

        return $names;
    }

    /**
     * Uploads the render, skipping files already there at their size (so a cut-off upload can
     * run again).
     *
     * @return array{uploaded: int, skipped: int, url: string}
     */
    public static function upload(string $folder, string $language = 'en'): array
    {
        $names = self::files($folder, $language);
        $root = (string) realpath($folder);
        $uploaded = RenderFiles::send($root, $names, self::PREFIX.'/'.Showreel::version($language));

        return ['uploaded' => $uploaded, 'skipped' => count($names) - $uploaded, 'url' => self::baseUrl()];
    }

    /** What SHOWREEL_URL is set to: the CDN's showreel folder (each render is a folder in it). */
    public static function baseUrl(): string
    {
        return rtrim(Storage::disk('media')->url(self::PREFIX), '/');
    }

    /**
     * Every file URL the landing uses.
     *
     * @return list<string>
     */
    private static function pageFiles(string $language = 'en'): array
    {
        $files = Showreel::files($language);
        $urls = [$files['captions']];
        // game's cuts and calm's (calm's are game's own files until its manifest lists its own)
        foreach (['dark', 'light', 'calm-dark', 'calm-light'] as $cut) {
            $urls = [...$urls, ...array_values(array_diff_key($files[$cut], ['posterSet' => 1])),
                ...array_map(static fn (string $entry): string => explode(' ', $entry)[0], explode(', ', $files[$cut]['posterSet']))];
        }

        return array_values(array_unique($urls));
    }
}
