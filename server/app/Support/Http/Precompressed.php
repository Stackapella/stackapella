<?php

declare(strict_types=1);

namespace App\Support\Http;

use FilesystemIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use RuntimeException;
use SplFileInfo;

/**
 * The PWA's text files compressed once, as the image is built, for nginx's gzip_static: it sends the file's own .gz where it
 * compressed the same bytes again for every visitor, more than half of a first visit's processor time (docs/performance.md,
 * "Files compressed in advance"). A .gz must always hold its file exactly, or a browser runs another build's module: so
 * make() is the build's last word on /app/web, and stale() fails the build otherwise. Pure (no config, no app), as
 * StaticVersions is.
 */
final class Precompressed
{
    /** The kinds nginx compresses (.do/nginx.conf, gzip_types), by their file names. */
    public const KINDS = ['js', 'css', 'json', 'webmanifest', 'svg', 'ttf'];

    /** Writes every file's .gz beside it, dated as the file is (nginx's Last-Modified and ETag come from the .gz). How many. */
    public static function make(string $webPath): int
    {
        $files = self::files($webPath);

        foreach ($files as $file) {
            $packed = gzencode((string) file_get_contents($file), 9);

            if ($packed === false || file_put_contents($file.'.gz', $packed) === false || ! touch($file.'.gz', (int) filemtime($file))) {
                throw new RuntimeException("Could not compress {$file}");
            }
        }

        return count($files);
    }

    /**
     * What must not ship: a file with no .gz, a .gz whose bytes or date aren't its file's, or one whose file is gone.
     *
     * @return list<string>
     */
    public static function stale(string $webPath): array
    {
        $files = self::files($webPath);
        $wrong = [];

        foreach ($files as $file) {
            $packed = is_file($file.'.gz') ? (string) file_get_contents($file.'.gz') : '';

            if ($packed === '' || @gzdecode($packed) !== file_get_contents($file) || filemtime($file.'.gz') !== filemtime($file)) {
                $wrong[] = $file;
            }
        }

        $orphans = array_diff(self::files($webPath, 'gz'), array_map(static fn (string $file): string => $file.'.gz', $files));

        return [...$wrong, ...array_values($orphans)];
    }

    /**
     * @return list<string>
     */
    private static function files(string $webPath, string ...$kinds): array
    {
        $found = [];

        /** @var SplFileInfo $file */
        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($webPath, FilesystemIterator::SKIP_DOTS)) as $file) {
            if ($file->isFile() && in_array($file->getExtension(), $kinds ?: self::KINDS, true)) {
                $found[] = $file->getPathname();
            }
        }

        sort($found);

        return $found;
    }
}
