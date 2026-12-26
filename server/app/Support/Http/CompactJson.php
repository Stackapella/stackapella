<?php

declare(strict_types=1);

namespace App\Support\Http;

use FilesystemIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;
use Throwable;

/**
 * The courses, songs and words as the image serves them: without their indentation, about a fifth less of a course to
 * download (docs/performance.md, "What a page fetches ahead"). The files in the repositories stay as people read them; the
 * build runs this over its own copy (.do/Dockerfile), before anything there is hashed or compressed. Only spaces between
 * values go, and a file that wouldn't read exactly the same is served as it is, with a line in the build's log. Pure (no
 * config, no app), as CommentFree is.
 */
final class CompactJson
{
    /** The folders whose files the app fetches as data. */
    public const FOLDERS = ['/course/', '/locales/', '/templates/'];

    /** A string, kept whole; or the spaces between values. */
    private const SPACES = '~"(?:[^"\\\\]++|\\\\.)*+"(*SKIP)(*FAIL)|[ \t\r\n]++~s';

    /**
     * Rewrites every JSON file in those folders that can be, and says what happened: a line a file left as it is, then the sum.
     *
     * @return list<string>
     */
    public static function make(string $webPath): array
    {
        $said = [];
        $files = 0;
        $before = 0;
        $after = 0;

        foreach (self::files($webPath) as $name => $path) {
            $files++;

            try {
                $json = (string) file_get_contents($path);
                $made = self::of($json);
                $doubt = $made['doubt'];

                // Whole or not at all: a build stopped halfway never leaves half a file.
                if ($doubt === null && (file_put_contents($path.'.part', $made['json']) !== strlen($made['json']) || ! chmod($path.'.part', fileperms($path) & 0777) || ! rename($path.'.part', $path))) {
                    $doubt = 'it could not be written';
                }

                $before += strlen($json);
                $after += strlen($doubt === null ? $made['json'] : $json);
            } catch (Throwable $e) {
                $doubt = $e->getMessage();
            }

            if (is_file($path.'.part')) {
                unlink($path.'.part');
            }

            if ($doubt !== null) {
                $said[] = "Served with its indentation: {$name} ({$doubt})";
            }
        }

        $said[] = sprintf('%d of %d data files served without their indentation: %d KB, %d KB before', $files - count($said), $files, intdiv($after, 1024), intdiv($before, 1024));

        return $said;
    }

    /**
     * One file without the spaces between its values; or as it came, and why.
     *
     * @return array{json: string, doubt: string|null}
     */
    public static function of(string $json): array
    {
        $made = preg_replace(self::SPACES, '', $json);

        $doubt = match (true) {
            ! is_string($made) => 'it could not be read',
            ! json_validate($json) => 'it is not JSON',
            ! json_validate($made) || self::read($made) !== self::read($json) => 'it would not read the same',
            default => null,
        };

        return ['json' => $doubt === null ? (string) $made : $json, 'doubt' => $doubt];
    }

    /** What a file says, as one text: its keys in order, its values with their kinds, a list told from an object. */
    private static function read(string $json): string
    {
        return serialize(json_decode($json, false, 512, JSON_BIGINT_AS_STRING | JSON_THROW_ON_ERROR));
    }

    /** @return array<string, string> each file's address => its path */
    private static function files(string $webPath): array
    {
        $web = rtrim($webPath, '/');
        $found = [];

        foreach (self::FOLDERS as $folder) {
            if (! is_dir($web.$folder)) {
                continue;
            }

            /** @var SplFileInfo $file */
            foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($web.rtrim($folder, '/'), FilesystemIterator::SKIP_DOTS)) as $file) {
                if ($file->isFile() && $file->getExtension() === 'json') {
                    $found[substr($file->getPathname(), strlen($web))] = $file->getPathname();
                }
            }
        }

        ksort($found);

        return $found;
    }
}
