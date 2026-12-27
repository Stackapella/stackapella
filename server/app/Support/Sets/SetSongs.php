<?php

declare(strict_types=1);

namespace App\Support\Sets;

use App\Models\Template;
use App\Support\Http\Hosts;
use App\Support\Pages\SongPage;
use App\Support\Rights\RightsHere;
use App\Support\Templates\Catalogue;
use Illuminate\Support\Facades\Cache;

/**
 * The songs a director's set may hold where the requester is: official, open (live, reviewed, public domain, so a guest
 * can sing them) and not withheld in that country. One list for the site's picker and for sets.create's check, so the
 * picker never offers what the server refuses.
 */
final class SetSongs
{
    public const LOCALES = ['en', 'es'];

    /**
     * Each song by slug, in title order, with its current parts.
     *
     * @return array<string, array{song: string, title: string, parts: list<array{key: string, name: string, lowName: ?string, highName: ?string}>}>
     */
    public static function forCountry(string $country): array
    {
        $withheld = app(RightsHere::class)->withheldSlugs($country);

        $songs = Cache::remember('sets:songs', 600, static function (): array {
            $songs = [];

            foreach (Template::query()->listed()->with('currentVersion')->orderBy('title')->get() as $template) {
                if (! Catalogue::isOpen($template)) {
                    continue;
                }
                $parts = [];
                $data = (array) $template->currentVersion?->data;

                foreach ((array) ($data['parts'] ?? []) as $part) {
                    if (is_array($part) && is_string($part['key'] ?? null) && $part['key'] !== '') {
                        // Its range named as SongParts names it (SongPage::rangeOf), so the handout and the part page agree.
                        $names = SongPage::rangeOf($data, $part);
                        $parts[] = [
                            'key' => $part['key'],
                            'name' => is_string($part['name'] ?? null) && $part['name'] !== '' ? $part['name'] : $part['key'],
                            'lowName' => is_numeric($part['range']['low'] ?? null) ? $names['low'] : null,
                            'highName' => is_numeric($part['range']['high'] ?? null) ? $names['high'] : null,
                        ];
                    }
                }
                $songs[(string) $template->slug] = ['song' => (string) $template->slug, 'title' => (string) $template->title, 'parts' => $parts];
            }

            return $songs;
        });

        return array_diff_key($songs, array_flip($withheld));
    }

    /** A page on the public site in the language: /songs/<slug>[/<part>], under /es for Spanish. */
    public static function url(string $locale, string $path): string
    {
        return Hosts::public(($locale === 'es' ? '/es' : '').$path);
    }
}
