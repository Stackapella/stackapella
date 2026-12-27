<?php

declare(strict_types=1);

namespace App\Support\Sharing;

/**
 * A part's color as the app shows it. A part keeps its place among the eight, stored as the first theme's hex (js/colors.js,
 * PART_COLORS); each theme paints that place in its own shade, and so must whatever the server draws: a shared recording's
 * page by the place, its card and video in the shades below, which are the app's own in its dark and its light
 * (css/themes.css; PartShadesTest holds them to it). Any other color, from an older share, stays as it is.
 */
final class PartShades
{
    /** The stored colors, in order. */
    private const STORED = ['#f2a06b', '#c9b456', '#93c26e', '#4ccfb0', '#3ec5e2', '#7db0f7', '#b9a3f5', '#e58fcb'];

    public const DARK = ['#f47b31', '#fddc5b', '#2cdcaf', '#b3a5ff', '#09b4bb', '#3cb5fe', '#4f91f2', '#ad8979'];

    public const LIGHT = ['#a14301', '#8c6606', '#04785d', '#5a3ec8', '#057f9f', '#2e52a5', '#034554', '#5d240e'];

    /** The color's place, 1 to 8, as css names it (--color-part-3); null for a color that isn't a part's. */
    public static function place(string $color): ?int
    {
        $at = array_search(strtolower($color), self::STORED, true);

        return $at === false ? null : $at + 1;
    }

    /**
     * The tracks with each part's color as it shows on a dark ground, or on light paper.
     *
     * @param  list<array{name: string, color: string, peaks: string, kind?: string, contour?: string|null, note?: string|null}>  $tracks
     * @return list<array{name: string, color: string, peaks: string, kind?: string, contour?: string|null, note?: string|null}>
     */
    public static function on(array $tracks, bool $light): array
    {
        return array_map(static function (array $track) use ($light): array {
            $place = self::place($track['color']);

            return $place === null ? $track : [...$track, 'color' => ($light ? self::LIGHT : self::DARK)[$place - 1]];
        }, $tracks);
    }
}
