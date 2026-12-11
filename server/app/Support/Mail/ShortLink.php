<?php

declare(strict_types=1);

namespace App\Support\Mail;

/**
 * A link as the footer writes it out (Hillel's design, 2026-12-11): without its scheme, and without the query when that's
 * only our `ref` tag, so it reads short. A query that does something (a sign-in token, a confirm link) stays in full, since
 * the text is what someone copies when the button doesn't work.
 */
final class ShortLink
{
    public static function of(string $url): string
    {
        $parts = parse_url($url);

        if (! is_array($parts) || ! isset($parts['host'])) {
            return $url;
        }

        parse_str($parts['query'] ?? '', $query);
        $keep = array_diff(array_keys($query), ['ref']) !== [];
        $path = $parts['path'] ?? '';

        return $parts['host'].(isset($parts['port']) ? ':'.$parts['port'] : '').($keep || $path !== '/' ? rtrim($path, '/') : '')
            .($keep ? '?'.($parts['query'] ?? '') : '').(isset($parts['fragment']) && $keep ? '#'.$parts['fragment'] : '');
    }
}
