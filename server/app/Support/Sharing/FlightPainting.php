<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\TemplateVersion;
use App\Support\Http\StaticVersions;

/**
 * Our own painting of the country a song is flown over, for a shared flight's page and card: one for each of the game's
 * worlds, a wide and a tall (web/icons/og/fly/worlds, painted by web/tool/flight_paintings.py). Nobody's screen is ever sent.
 * Which world is a song's is the game's rule: web/js/flight-world/worlds.js, the same lists (FlightPaintingTest holds them together).
 */
final class FlightPainting
{
    public const SONGS = [
        'shenandoah' => 'river', 'shall-we-gather' => 'river', 'lift-every-voice' => 'river',
        'skye-boat-song' => 'sea', 'the-water-is-wide' => 'sea', 'la-paloma' => 'sea', 'asleep-in-the-deep' => 'sea', 'with-cat-like-tread' => 'sea',
        'abide-with-me' => 'evening', 'all-through-the-night' => 'evening', 'o-sacred-head-now-wounded' => 'evening', 'when-i-survey-the-wondrous-cross' => 'evening',
        'caro-mio-ben' => 'hills', 'now-is-the-month-of-maying' => 'spring',
    ];

    /** The first of these that one of the song's genres names decides. */
    public const GENRES = [
        'hills' => ['jewish', 'yiddish'],
        'winter' => ['christmas', 'carol'],
        'river' => ['spiritual', 'blues'],
        'sea' => ['sea shanty'],
        'evening' => ['lullaby'],
        'highlands' => ['scottish', 'irish'],
        'blossom' => ['japanese'],
        'spring' => ['easter'],
        'harvest' => ['thanksgiving'],
        'fair' => ['birthday', 'celebration', 'round', "children's"],
        'town' => ['barbershop', 'parlor song', 'early popular song'],
        'mountains' => ['classical', 'choral', 'art song', 'comic opera'],
        'prairie' => ['american'],
    ];

    public const DEFAULT = 'valley';

    /** @param  array<array-key, mixed>|string  $genres */
    public static function world(string $slug, array|string $genres): string
    {
        $slug = (string) preg_replace('/-uk$/', '', $slug);

        if (isset(self::SONGS[$slug])) {
            return self::SONGS[$slug];
        }

        $named = array_map(static fn (mixed $genre): string => mb_strtolower(trim(is_string($genre) ? $genre : '')), (array) $genres);

        foreach (self::GENRES as $world => $names) {
            if (array_intersect($names, $named) !== []) {
                return $world;
            }
        }

        return self::DEFAULT;
    }

    /**
     * The page's: a wide one and a tall, or null while they aren't painted (the page has its own sky).
     *
     * @return array{wide: string, tall: string}|null
     */
    public static function urls(?TemplateVersion $version): ?array
    {
        $web = rtrim((string) config('app.web_path'), '/');
        [$wide, $tall] = self::files($version);

        return is_file($web.$wide) && is_file($web.$tall) ? ['wide' => StaticVersions::url($web, $wide), 'tall' => StaticVersions::url($web, $tall)] : null;
    }

    /** The card's: the wide one's file, or null while it isn't painted. */
    public static function path(?TemplateVersion $version): ?string
    {
        $file = rtrim((string) config('app.web_path'), '/').self::files($version)[0];

        return is_file($file) ? $file : null;
    }

    /** @return array{0: string, 1: string} */
    private static function files(?TemplateVersion $version): array
    {
        $genres = $version->data['genre'] ?? [];
        $world = self::world((string) $version?->template->slug, is_array($genres) || is_string($genres) ? $genres : []);

        return ["/icons/og/fly/worlds/{$world}.jpg", "/icons/og/fly/worlds/{$world}-tall.jpg"];
    }
}
