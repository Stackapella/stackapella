<?php

declare(strict_types=1);

namespace App\Support\Site;

/**
 * Fly the Song's film, whole and as its cards' short silent loop: cut by web/tool/fly_loop.py from the finished film and served
 * as the landing's film is, from the media CDN, never from git. Its manifest is in git (server/public/videos/fly/manifest.json)
 * once the film is approved for the site: until then there is no loop and no film, and every card shows its still alone.
 */
final class FlyFilm
{
    public const PREFIX = 'fly';

    public const LOOP = 'loop.mp4';

    public const WIDE = 'film-wide.mp4';

    public const TALL = 'film-tall.mp4';

    /** The loop's address, null until it can be reached. */
    public static function loop(): ?string
    {
        return self::available() ? self::url(self::LOOP) : null;
    }

    /** @return array{wide: string, tall: string}|null */
    public static function film(): ?array
    {
        return self::available() ? ['wide' => self::url(self::WIDE), 'tall' => self::url(self::TALL)] : null;
    }

    public static function available(): bool
    {
        return is_file(self::manifest()) && (Showreel::origin() !== null || is_file(dirname(self::manifest()).'/'.self::LOOP));
    }

    public static function manifest(): string
    {
        return public_path('videos/'.self::PREFIX.'/manifest.json');
    }

    /** The cut's version: the start of its manifest's hash, a folder on the CDN and a query here, as the showreel's. */
    public static function version(): string
    {
        return is_file(self::manifest()) ? substr((string) hash_file('sha256', self::manifest()), 0, 10) : '';
    }

    /** Beside the showreel's folder on the same host, so the pages' Content-Security-Policy already lets it play. */
    private static function url(string $file): string
    {
        return Showreel::origin() !== null
            ? preg_replace('#/[^/]*$#', '', (string) config('site.showreel.url')).'/'.self::PREFIX.'/'.self::version().'/'.$file
            : '/videos/'.self::PREFIX.'/'.$file.'?v='.self::version();
    }
}
