<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\TemplateVersion;

/**
 * The finished sheet a shared flight's picture is written on (SongCard): the song's own watercolor with the game's plane and paper on it,
 * drawn once by tool/song_cards.py beside the painting itself. A song has none while it has no painting, or where its painting's license
 * asks for a credit the picture can't carry: its flights then keep the land's picture (FlightCard). A song whose painting is a thing or a
 * room has a place painted for the game instead (web/tool/fly_places.py), and its sheet is that one's.
 */
final class SongSheet
{
    public static function path(?TemplateVersion $version): ?string
    {
        // A song's version in another English has the same painting.
        $slug = (string) preg_replace('/-uk$/', '', (string) $version?->template->slug);
        $picture = self::pictures()[$slug] ?? null;
        if ($picture === null) {
            return null;
        }
        foreach (['place', $picture] as $name) {
            $file = config('content.stories')."/media/{$slug}/{$name}-wc-card.jpg";
            if (is_file($file)) {
                return $file;
            }
        }

        return null;
    }

    /** @return array<string, string> each song's picture's name */
    private static function pictures(): array
    {
        $path = config('content.stories').'/paintings.json';

        return once(static function () use ($path): array {
            $list = is_file($path) ? json_decode((string) file_get_contents($path), true) : null;
            $names = array_map(static fn (mixed $its): mixed => is_array($its) ? $its['picture'] ?? null : null, is_array($list) ? $list : []);

            return array_filter($names, static fn (mixed $name): bool => is_string($name) && ctype_digit($name));
        });
    }
}
