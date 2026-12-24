<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Flags;
use App\Support\Sharing\Flight;
use App\Support\Templates\FlySong;
use Illuminate\Support\Facades\Lang;

/**
 * Plus's features, once (Hillel's approved marketing review, 2026-11-22: retyped in ten places, they drifted): the
 * items that apply now, keyed on the switches (unlimited parts while part_limit is on, the choir line while own_choir
 * is on, Fly the Song's while it's open and flights are shared, singing together while plus_teams is on, early access while a feature is in it, seats' wording while
 * choir_seats is), their numbers from config, in
 * marketing's order (lang/<locale>/plus).
 * Every surface that lists Plus reads items() or sentence().
 */
final class PlusFeatures
{
    /** The small extras, last in every list and never in the one-line form (docs/plus-value-plan.md, feature 11). */
    private const EXTRAS = ['badge', 'early'];

    /** Fly the Song's things, in the lists alone: in the one-line form nobody would know what a flight is. */
    private const LISTS_ONLY = [...self::EXTRAS, 'flights'];

    /**
     * Without `$ai`, the choir line (songs sung by AI) is left out: the home says nothing of AI (Hillel, 2026-11-23).
     *
     * @return list<array{0: string, 1: string}> each feature's name, and what it gives as a sentence or two
     */
    public static function items(bool $ai = true): array
    {
        $words = (array) Lang::get('plus.items');

        return array_values(array_map(static function (string $key) use ($words): array {
            $item = array_values(array_filter((array) ($key === 'together' && Teams::seats() ? Lang::get('plus.together_seats') : ($words[$key] ?? [])), is_string(...)));

            return [($item[0] ?? '').'.', strtr(($item[1] ?? '').'. '.($item[2] ?? ''), self::numbers())];
        }, self::keys($ai)));
    }

    /** The same as one line: "Plus adds A, B and C." */
    public static function sentence(): string
    {
        return (string) __('plus.sentence', ['list' => self::list()]);
    }

    /** The features' short names joined ("A, B and C"), for a sentence that names Plus itself (a compare page's answer). */
    public static function list(): string
    {
        $short = (array) Lang::get('plus.short');
        // With choir_seats on, a choir group is its own plan: Plus's part is singing with friends.
        if (Teams::seats()) {
            $short['together'] = (string) Lang::get('plus.together_seats_short');
        }
        $names = array_map(static fn (string $key): string => strtr((string) ($short[$key] ?? $key), self::numbers()), array_values(array_diff(self::keys(), self::LISTS_ONLY)));
        $last = array_pop($names);

        return $names === [] ? (string) $last : implode(', ', $names).(string) Lang::get('plus.and').$last;
    }

    /**
     * What a surface's own words fill from the list (:plus_sentence, :plus_list, :plus_songs, :plus_minutes).
     *
     * @return array<string, string>
     */
    public static function replacements(): array
    {
        return [':plus_sentence' => self::sentence(), ':plus_list' => self::list(), ':plus_songs' => self::numbers()[':songs'], ':plus_minutes' => self::numbers()[':minutes']];
    }

    /**
     * The features that apply now, in marketing's order; without `$ai`, not the choir line (the home's lists).
     *
     * @return list<string>
     */
    public static function keys(bool $ai = true): array
    {
        $flags = app(Flags::class);
        $on = static fn (string $flag): bool => $flags->exists($flag) && $flags->on($flag);

        $keys = array_values(array_filter(array_keys((array) Lang::get('plus.items', [], 'en')), static fn (string $key): bool => match ($key) {
            'parts' => $on('part_limit'),
            'tracks' => Teams::tracks(),
            'choir' => $ai && $on('own_choir'),
            'flights' => $on(FlySong::FLAG) && $on(Flight::FLAG),
            'together' => Teams::on(),
            'early' => $flags->inEarlyAccess() !== [],
            default => true,
        }));

        // With choir seats on, groups start free and are paid by the seat: Plus leads with a singer's own work, and
        // singing with friends comes last, before the small extras.
        return Teams::seats() && in_array('together', $keys, true)
            ? [...array_values(array_diff($keys, ['together', ...self::EXTRAS])), 'together', ...array_values(array_intersect($keys, self::EXTRAS))]
            : $keys;
    }

    /**
     * @return array<string, string>
     */
    private static function numbers(): array
    {
        $limits = self::limits();

        return [
            ':storage' => round($limits['storageBytes'] / 1024 ** 3).' GB',
            ':minutes' => (string) $limits['choirMinutes'],
            ':songs' => (string) $limits['choirSongs'],
        ];
    }

    /**
     * Plus's numbers, the site's words and the app's alike (auth.config `plusLimits`): the AI choir's part-minutes a
     * month, about how many songs that is, and the storage in bytes.
     *
     * @return array{choirMinutes: int, choirSongs: int, storageBytes: int}
     */
    public static function limits(): array
    {
        $minutes = (int) config('own_choir.plus_minutes');

        return [
            'choirMinutes' => $minutes,
            // A song is about four minutes of singing across its parts (marketing's estimate).
            'choirSongs' => max(1, intdiv($minutes, 4)),
            'storageBytes' => (int) config('usage.plans.plus.storage_bytes'),
        ];
    }
}
