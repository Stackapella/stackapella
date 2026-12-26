<?php

declare(strict_types=1);

namespace App\Support\Http;

use FilesystemIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;
use Throwable;

/**
 * The PWA's scripts as the image serves them: without their comments, about a quarter of what a first visit downloads
 * (docs/performance.md, "Scripts served without their comments"). The repository's files stay as they are; the build runs
 * this over its own copy (.do/Dockerfile), before anything there is hashed or compressed. Every line keeps its number, and
 * code after a comment its column, so an error's place is its place in the source.
 *
 * It never guesses: ScriptComments finds the comments, ScriptReadings reads the file another way and must agree on each one
 * and on every token before and after. A file with any doubt is served as it is, with a line in the build's log. Pure (no
 * config, no app), as StaticVersions is.
 */
final class CommentFree
{
    /** What is ours to serve and a browser runs: these folders' scripts and the workers beside them. */
    private const FOLDERS = ['/js', '/engine'];

    /** Read by its comments: AppPrefetch finds its lists between tool/preload_list.py's markers. */
    public const AS_IT_IS = ['/js/preload.js'];

    /** A notice stays, with the comment lines it belongs to: a licence, a copyright, a credit; and a comment that tools read. */
    private const KEPT = '~^/\*!|^//[#@]|@preserve|SPDX|licen[cs]|copyright|\(c\)|©|all rights reserved|public domain|\b(?:MIT|BSD|Apache|OFL|CC0|L?GPL|AGPL|MPL)\b|CC[ -]BY~iu';

    /**
     * Rewrites every script under the web root that can be, and says what happened: a line a file left as it is, then the sum.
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
                $code = (string) file_get_contents($path);
                $made = self::of($code);
                $doubt = $made['doubt'];

                // Whole or not at all: a build stopped halfway never leaves half a script.
                if (file_put_contents($path.'.part', $made['code']) !== strlen($made['code']) || ! chmod($path.'.part', fileperms($path) & 0777) || ! rename($path.'.part', $path)) {
                    $doubt = 'it could not be written';
                }

                $before += strlen($code);
                $after += strlen($doubt === null ? $made['code'] : $code);
            } catch (Throwable $e) {
                $doubt = $e->getMessage();
            }

            if (is_file($path.'.part')) {
                unlink($path.'.part');
            }

            if ($doubt !== null) {
                $said[] = "Served with its comments: {$name} ({$doubt})";
            }
        }

        $said[] = sprintf('%d of %d scripts served without their comments: %d KB, %d KB before', $files - count($said), $files, intdiv($after, 1024), intdiv($before, 1024));

        return $said;
    }

    /**
     * One script without its comments, and each one that's gone (its first byte, the byte after it); or as it came, and why.
     *
     * @return array{code: string, doubt: string|null, gone: list<array{int, int}>}
     */
    public static function of(string $code): array
    {
        $gone = self::gone($code);

        if (is_string($gone)) {
            return ['code' => $code, 'doubt' => $gone, 'gone' => []];
        }

        $made = '';
        $from = 0;

        foreach ($gone as [$at, $end]) {
            $made .= substr($code, $from, $at - $from);
            $lines = explode("\n", substr($code, $at, $end - $at));
            $rest = $code[$end] ?? "\n";

            // The spaces before a comment go with it where its line ends there.
            if (count($lines) > 1 || $rest === "\n") {
                $made = rtrim($made, " \t");
            }

            $made .= str_repeat("\n", count($lines) - 1);

            // Code after it keeps its column (counted as a browser counts, in UTF-16).
            if ($rest !== "\n") {
                $made .= str_repeat(' ', intdiv(strlen(mb_convert_encoding($lines[count($lines) - 1], 'UTF-16LE', 'UTF-8')), 2));
            }

            $from = $end;
        }

        $made .= substr($code, $from);
        $doubt = self::doubt($code, $made, $gone);

        return $doubt === null ? ['code' => $made, 'doubt' => null, 'gone' => $gone] : ['code' => $code, 'doubt' => $doubt, 'gone' => []];
    }

    /**
     * The comments that go, or why none can.
     *
     * @return list<array{int, int}>|string
     */
    public static function gone(string $code): array|string
    {
        // Lines that end some other way, and marks before the first token: none of our files has one, so none is read here.
        if (preg_match('/\r|\x{2028}|\x{2029}|\A\x{FEFF}|\A#!/u', $code) !== 0) {
            return 'its text has a line ending or a first mark this step does not read';
        }

        $comments = ScriptComments::in($code);

        if ($comments === null) {
            return 'the first reading lost its way';
        }

        // Comments with nothing between them but one line's end are one: a notice keeps its other lines.
        $together = [];

        foreach ($comments as $i => $comment) {
            $between = $i > 0 ? substr($code, $comments[$i - 1][1], $comment[0] - $comments[$i - 1][1]) : 'x';

            if (trim($between) === '' && substr_count($between, "\n") <= 1) {
                $together[count($together) - 1][] = $comment;
            } else {
                $together[] = [$comment];
            }
        }

        $gone = array_filter($together, static function (array $group) use ($code): bool {
            foreach ($group as [$at, $end]) {
                if (preg_match(self::KEPT, substr($code, $at, $end - $at)) !== 0) {
                    return false;
                }
            }

            return true;
        });

        return array_merge(...array_values($gone));
    }

    /**
     * What the second reading has against a script made from another by taking these comments out; null when nothing.
     *
     * @param  list<array{int, int}>  $gone
     */
    public static function doubt(string $code, string $made, array $gone): ?string
    {
        $was = ScriptReadings::of($code);

        if ($was === null) {
            return 'the second reading lost its way';
        }

        foreach ($gone as [$at, $end]) {
            if (($was['comments'][$at] ?? null) !== $end) {
                return 'the two readings differ at line '.(substr_count($code, "\n", 0, $at) + 1);
            }
        }

        $is = ScriptReadings::of($made);

        return match (true) {
            $is === null || $is['tokens'] !== $was['tokens'] => 'its tokens would not be the same',
            count($is['comments']) !== count($was['comments']) - count($gone) => 'other comments would have gone too',
            substr_count($made, "\n") !== substr_count($code, "\n") => 'its lines would not be the same',
            default => null,
        };
    }

    /** @return array<string, string> each script's address => its path, those served as they are left out */
    public static function files(string $webPath): array
    {
        $web = rtrim($webPath, '/');
        $found = [];

        foreach (glob($web.'/*.js') ?: [] as $path) {
            $found[substr($path, strlen($web))] = $path;
        }

        foreach (self::FOLDERS as $folder) {
            if (! is_dir($web.$folder)) {
                continue;
            }

            /** @var SplFileInfo $file */
            foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($web.$folder, FilesystemIterator::SKIP_DOTS)) as $file) {
                if ($file->isFile() && $file->getExtension() === 'js') {
                    $found[substr($file->getPathname(), strlen($web))] = $file->getPathname();
                }
            }
        }

        ksort($found);

        return array_diff_key($found, array_flip(self::AS_IT_IS));
    }
}
