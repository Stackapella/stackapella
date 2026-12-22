<?php

declare(strict_types=1);

namespace App\Support\Sharing;

/**
 * A part's pitch as a share carries it (harmonies.create `tracks[].contour`): one byte per 50 ms of the mix, like its
 * peaks. 0 is no pitch (silence, a breath, a consonant); 1 to 255 climb from C1 (MIDI 24) by a third of a semitone,
 * past the top of any voice. The app packs it (web/js/share.js, trackContour).
 */
final class Contour
{
    public const LOWEST_MIDI = 24;

    public const PER_SEMITONE = 3;

    /** A MIDI pitch as its byte; null (no pitch) is 0. */
    public static function byte(?float $midi): int
    {
        return $midi === null ? 0 : max(1, min(255, 1 + (int) round(($midi - self::LOWEST_MIDI) * self::PER_SEMITONE)));
    }
}
