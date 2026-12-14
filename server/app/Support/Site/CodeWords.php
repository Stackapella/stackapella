<?php

declare(strict_types=1);

namespace App\Support\Site;

use Illuminate\Support\HtmlString;

/**
 * A line of a technical page (Self-host) with its commands, settings and paths set as code (Hillel's 2026-12 design):
 * the words stay plain in the language files, in every language, and the view marks what a reader types or looks
 * for. The line is escaped first; only the marks are markup.
 */
final class CodeWords
{
    /** What reads as code: an artisan or composer command, a setting (with its value), a .env file, a path. */
    private const PATTERN = '~php artisan [a-z][a-z-]*(?::[a-z-]+)*(?: --[a-z-]+)*|composer install(?: --[a-z-]+)*|\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+(?:=[a-z0-9]+)?\b|(?<![\w/.])\.env\b(?:\.example\b)?|\b(?:server|web|voices)/(?:[\w./-]*[\w/])?~';

    public static function mark(string $line): HtmlString
    {
        $escaped = e($line);

        return new HtmlString((string) preg_replace_callback(self::PATTERN, static fn (array $m): string => '<code translate="no">'.$m[0].'</code>', $escaped));
    }
}
