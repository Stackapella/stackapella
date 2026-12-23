<?php

declare(strict_types=1);

namespace App\Support\Site;

use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * A film's rendered files on their way to the media CDN, for the landing's film (ShowreelUpload) and Fly the Song's
 * (UploadFlyFilm): they're never in git, so each is checked against the manifest that is, then uploaded to a folder named by
 * that manifest's hash, with its type and a year's cache. A page never mixes two renders, and nothing cached goes stale.
 */
final class RenderFiles
{
    /** What a render may hold, and the type each is served as. */
    public const TYPES = [
        'webm' => 'video/webm',
        'mp4' => 'video/mp4',
        'm4a' => 'audio/mp4',
        'opus' => 'audio/ogg',
        'webp' => 'image/webp',
        'jpg' => 'image/jpeg',
        'vtt' => 'text/vtt; charset=utf-8',
    ];

    private const IMMUTABLE = 'public, max-age=31536000, immutable';

    /**
     * The names the manifest lists, once the folder's manifest is the one in git (`$committed`) and every file is there at its
     * size and sha256, of a type the CDN serves.
     *
     * @return list<string>
     */
    public static function check(string $root, string $committed): array
    {
        if (! is_file($root.'/manifest.json') || ! hash_equals((string) hash_file('sha256', $committed), (string) hash_file('sha256', $root.'/manifest.json'))) {
            throw new RuntimeException("The folder's manifest.json isn't the one in git: commit the render's manifest first, so the pages ask for this render.");
        }

        $manifest = json_decode((string) file_get_contents($committed), true);

        if (! is_array($manifest) || ! is_array($manifest['files'] ?? null) || $manifest['files'] === []) {
            throw new RuntimeException('The manifest needs its files: [{ "name", "bytes", "sha256" }].');
        }

        $names = [];

        foreach ($manifest['files'] as $i => $entry) {
            $name = is_array($entry) && is_string($entry['name'] ?? null) ? $entry['name'] : null;

            if ($name === null || preg_match('/^[a-z0-9][a-z0-9.-]*$/', $name) !== 1 || ! isset(self::TYPES[strtolower(pathinfo($name, PATHINFO_EXTENSION))])) {
                throw new RuntimeException('The manifest lists '.($name ?? "file {$i}").': not a video, sound, picture or captions file, or an odd name.');
            }

            $path = $root.'/'.$name;

            if (! is_file($path) || is_link($path)) {
                throw new RuntimeException("{$name} isn't in the folder.");
            }

            if (($entry['bytes'] ?? null) !== filesize($path) || ! is_string($entry['sha256'] ?? null) || ! hash_equals(strtolower($entry['sha256']), (string) hash_file('sha256', $path))) {
                throw new RuntimeException("{$name} doesn't match the manifest's bytes and sha256.");
            }

            $names[] = $name;
        }

        return $names;
    }

    /**
     * Uploads the files to `$prefix` on the media disk, but for those already there at their size (so a cut-off upload can run
     * again). Returns how many went.
     *
     * @param  list<string>  $names
     */
    public static function send(string $root, array $names, string $prefix): int
    {
        $disk = Storage::disk('media');
        $uploaded = 0;

        foreach ($names as $name) {
            if ($disk->exists($prefix.'/'.$name) && $disk->size($prefix.'/'.$name) === filesize($root.'/'.$name)) {
                continue;
            }

            $stream = fopen($root.'/'.$name, 'rb');
            $disk->writeStream($prefix.'/'.$name, $stream === false ? throw new RuntimeException("Couldn't open {$name}.") : $stream, [
                'visibility' => 'public',
                'ContentType' => self::TYPES[strtolower(pathinfo($name, PATHINFO_EXTENSION))],
                'CacheControl' => self::IMMUTABLE,
            ]);
            $uploaded++;
        }

        return $uploaded;
    }
}
