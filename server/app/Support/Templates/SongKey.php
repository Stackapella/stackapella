<?php

declare(strict_types=1);

namespace App\Support\Templates;

/**
 * A song's key moved by half steps, named as the app names it (web/js/staff-layout.js transposeKey): "G" three lower is
 * "E", "Am" two higher is "Bm". What a singer asked for a part in another key sings in (BetaAssignment::sungKey).
 */
final class SongKey
{
    /** How far a part may be asked for from the song's own key, either way: as far as Sing's Lower and Higher go. */
    public const MOST = 7;

    private const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

    /** The same notes by their other names, as a song's file may write its key. */
    private const ALSO = ['Db' => 'C#', 'D#' => 'Eb', 'Gb' => 'F#', 'G#' => 'Ab', 'A#' => 'Bb', 'Cb' => 'B'];

    /** A key this can't read, or no move at all, is left exactly as written. */
    public static function moved(string $key, int $halfSteps): string
    {
        if ($halfSteps === 0 || preg_match('/^([A-G][b#]?)(m?)$/', $key, $m) !== 1) {
            return $key;
        }

        $at = array_search(self::ALSO[$m[1]] ?? $m[1], self::NAMES, true);

        return $at === false ? $key : self::NAMES[(($at + $halfSteps) % 12 + 12) % 12].$m[2];
    }
}
