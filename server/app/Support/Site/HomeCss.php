<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Http\StaticVersions;

/**
 * The home page's stylesheets as they travel (the painted home, 2026-12-24): its own sheet and its calm look's in one, and the
 * Game mode switch's, each without the comments its file is explained with. Those were over a third of the bytes that hold
 * the first paint; nothing else is touched, so every rule stands where its file has it. The files themselves
 * (css/landing.css, css/landing-paper.css, css/game-toggle.css) stay the ones to edit. Served at /site-css/<name>.css by
 * Public\SiteCssController, beside the page families' (SiteCss). Game mode's dress, css/landing-game.css, stands between the
 * two, where js/game-css.js links it.
 */
final class HomeCss
{
    /** Each address's name and the files in it, in the order they cascade. */
    public const SHEETS = [
        'home' => ['/css/landing.css', '/css/landing-paper.css'],
        'toggle' => ['/css/game-toggle.css'],
    ];

    /** Goes up when what this class does to the files changes, so the same files get a new address. */
    private const FORMAT = '1';

    /** The sheet's address, at its version. */
    public static function url(string $webPath, string $name): string
    {
        return '/site-css/'.$name.'.css?v='.self::version($webPath, $name);
    }

    /** What the sheet's bytes follow from: its files' own versions and this class's format. */
    public static function version(string $webPath, string $name): string
    {
        $files = array_map(static fn (string $file): string => StaticVersions::of($webPath, $file), self::SHEETS[$name]);

        return substr(hash('xxh128', self::FORMAT.' '.implode(' ', $files)), 0, 12);
    }

    public static function sheet(string $webPath, string $name): string
    {
        $css = '';

        foreach (self::SHEETS[$name] as $file) {
            $path = rtrim($webPath, '/').$file;
            $css .= is_file($path) ? self::plain((string) file_get_contents($path))."\n" : '';
        }

        return $css;
    }

    /** The sheet without its comments, blank lines and indents; whatever stands in quotes is kept as it is. */
    public static function plain(string $css): string
    {
        $css = (string) preg_replace_callback(
            '#"(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'|/\*.*?\*/#s',
            static fn (array $m): string => str_starts_with($m[0], '/*') ? '' : $m[0],
            $css,
        );

        return trim((string) preg_replace('/[ \t]*\n\s*/', "\n", $css));
    }
}
