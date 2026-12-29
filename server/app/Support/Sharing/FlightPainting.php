<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\TemplateVersion;
use App\Support\Http\StaticVersions;

/**
 * Our own painting of the country a song is flown over, for a shared flight's page and card: one for each of the game's
 * worlds, a wide and a tall (web/icons/og/fly/worlds, painted by web/tool/flight_paintings.py). Nobody's screen is ever sent.
 * Which world is a song's is the game's rule: web/js/flight-world/books, the same lists (FlightPaintingTest holds them together).
 */
final class FlightPainting
{
    public const SONGS = [
        'shenandoah' => 'river', 'shall-we-gather' => 'river', 'lift-every-voice' => 'river',
        'skye-boat-song' => 'sea', 'the-water-is-wide' => 'sea', 'la-paloma' => 'sea', 'asleep-in-the-deep' => 'sea', 'with-cat-like-tread' => 'sea',
        'abide-with-me' => 'evening', 'all-through-the-night' => 'evening', 'o-sacred-head-now-wounded' => 'evening', 'when-i-survey-the-wondrous-cross' => 'evening',
        'caro-mio-ben' => 'hills', 'now-is-the-month-of-maying' => 'spring', 'twinkle-twinkle-little-star' => 'starlit',
        'crown-him-with-many-crowns' => 'sea', 'guide-me-o-thou-great-redeemer' => 'river', 'battle-hymn-of-the-republic' => 'river', 'america-the-beautiful' => 'mountains',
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

    /** The rare moments and legends a flight may have had, the game's own (web/js/flight-world/wonders/rare-*.js): what a shared flight may say it met. */
    public const MOMENTS = [
        'starlings', 'rainbow', 'meteors', 'comet', 'grazer', 'milkyway', 'harvestmoon', 'eclipse',
        'dawnfire', 'greenflash', 'doublebow', 'moonbow', 'silk', 'starshower', 'starstorm', 'starsnow',
        'starwheel', 'starwhale', 'ringedworld', 'watermoon', 'greatsun', 'pearlsky', 'stormtower', 'icelights',
        'skyful', 'stag', 'paperboats', 'companion', 'fox', 'swans', 'owl', 'balloon',
        'kite', 'swanlake', 'hillside', 'mistwhale', 'dawnballoons', 'northern', 'lighttube',
    ];

    /** Whose country a moment is painted in: snow for the carols, land and light alone where nothing is built (and at sea, unless it's only seen there), and the valley for all the rest. */
    private const PAINTED_IN = ['winter' => ['winter'], 'river' => ['river'], 'hills' => ['river'], 'sea' => ['sea', 'river']];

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

    /** The card's: the flight's rare moment if it had one and it's painted in such a country, or the wide one of its world; null while neither is. */
    public static function path(?TemplateVersion $version, ?string $moment = null): ?string
    {
        $web = rtrim((string) config('app.web_path'), '/');
        $met = self::known($moment);
        $lands = $met === null ? [] : self::PAINTED_IN[self::of($version)] ?? [self::DEFAULT];

        foreach ([...array_map(static fn (string $land): string => "/icons/og/fly/moments/{$met}-{$land}.jpg", $lands), self::files($version)[0]] as $file) {
            if (is_file($web.$file)) {
                return $web.$file;
            }
        }

        return null;
    }

    /** A moment's name as it was sent, or null for one the game doesn't have (an older app's, or anything else). */
    public static function known(mixed $moment): ?string
    {
        return is_string($moment) && in_array($moment, self::MOMENTS, true) ? $moment : null;
    }

    /** @return array{0: string, 1: string} */
    private static function files(?TemplateVersion $version): array
    {
        $world = self::of($version);

        return ["/icons/og/fly/worlds/{$world}.jpg", "/icons/og/fly/worlds/{$world}-tall.jpg"];
    }

    private static function of(?TemplateVersion $version): string
    {
        $genres = $version->data['genre'] ?? [];

        return self::world((string) $version?->template->slug, is_array($genres) || is_string($genres) ? $genres : []);
    }
}
