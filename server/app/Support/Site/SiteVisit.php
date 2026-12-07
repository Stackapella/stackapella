<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Http\Hosts;
use Illuminate\Http\Request;

/**
 * A public page's visit, counted once a page load by its section only (sv_<section>): the shared footer
 * (components/site/footer.blade.php) carries the kind and js/public/site.js sends it, no source, no id and
 * no path beyond the section (CLAUDE.md, no tracking). Never on the app's host, and nothing while counts are
 * off. site_visit stays the landing's own, with its ?ref= source.
 */
final class SiteVisit
{
    /** Each section's kind is sv_<section> (config counts.kinds). */
    public const SECTIONS = ['home', 'courses', 'course', 'lesson', 'tools', 'songs', 'part', 'guides', 'ai', 'pricing', 'directors', 'other'];

    /** The section a public path belongs to (as Request::path() gives it: "/" for the home, else no leading slash). */
    public static function section(string $path): string
    {
        $parts = array_values(array_filter(explode('/', trim($path, '/')), static fn (string $part): bool => $part !== ''));
        $english = ($parts[0] ?? null) === 'es' ? array_slice($parts, 1) : $parts;

        return match (true) {
            $parts === [] => 'home',
            $parts[0] === 'courses' => match (count($parts)) {
                1 => 'courses',
                2 => 'course',
                default => 'lesson',
            },
            $parts[0] === 'tools' => 'tools',
            // A song's part page (songs/<song>/<part>) apart from the songbook and the song's own page,
            // so its plays (part_play) can be read against its loads.
            $parts[0] === 'songs' && count($parts) === 3 => 'part',
            in_array($parts[0], ['songs', 'choirs'], true) => 'songs',
            $parts[0] === 'guides' => 'guides',
            // The AI harmony page, in English and Spanish, and what's under it (ai-voice, 2026-12-03: its visits on their own).
            $parts[0] === 'ai-harmony-singing', $parts[0] === 'es' && ($parts[1] ?? null) === 'armonias-con-ia' => 'ai',
            // The price, and the choir directors' page, in English and Spanish (Hillel's sales review, 2026-12-07).
            $english === ['pricing'] => 'pricing',
            $english === ['for', 'choir-directors'] => 'directors',
            default => 'other',
        };
    }

    /** The count this page load sends, or null: counts off, or the app's host (when the site and the app are apart). */
    public static function kind(Request $request): ?string
    {
        if (config('counts.enabled') !== true || (Hosts::split() && ! Hosts::onPublicHost($request))) {
            return null;
        }

        return 'sv_'.self::section($request->path());
    }
}
