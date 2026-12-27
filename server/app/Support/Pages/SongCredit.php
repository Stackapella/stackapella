<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Support\Languages\SongWords;

/**
 * Whose harmony a library song's full score carries, from the song's own credits, as the app's sheets and files say it
 * (js/song-credit.js, the same rule). "Arranged by Stackapella" is only for parts that are ours ("Stackapella, on Petrie's
 * harmony" too). Parts that are the composer's or a printed book's name them, word for word as the credit does.
 */
final class SongCredit
{
    /** The licence line of a song somebody made or brought in themselves (js/song-credit.js has the same). */
    private const OWN = '/^(made in Stackapella|by someone else)/';

    /**
     * Whether the song is one of ours, or a copy of one; false for a song somebody made or brought in themselves.
     *
     * @param  array<string, mixed>  $data  the song's file
     */
    public static function isLibrarySong(array $data): bool
    {
        $licence = (array) ($data['licence'] ?? []);

        return $licence !== [] && preg_match(self::OWN, (string) ($licence['arrangement'] ?? '')) !== 1;
    }

    /**
     * Whether "arranged by Stackapella" is true of the song, for a place too short for the credit's own words (a shared
     * recording's card and video): the parts are ours, on somebody's harmony or not.
     *
     * @param  array<string, mixed>  $data
     */
    public static function isOurs(array $data): bool
    {
        return self::isLibrarySong($data) && str_starts_with(self::name($data), 'Stackapella');
    }

    /** @param  array<string, mixed>  $data  the song's file */
    public static function harmony(array $data): ?string
    {
        $name = self::name($data);

        return $name === '' ? null : (string) __('pages.song.score.'.match (true) {
            preg_match('/^Stackapella(?![\'’])/u', $name) === 1 => 'arranged',
            str_starts_with($name, 'Stackapella') => 'arrangement',
            default => 'harmony',
        }, ['who' => SongWords::credit($name)]);
    }

    /**
     * The score's rights line: our arrangement, or our edition of parts the credit names.
     *
     * @param  array<string, mixed>  $data
     */
    public static function rights(array $data): string
    {
        return __('pages.song.score.'.(in_array(self::name($data), ['', 'Stackapella'], true) ? 'rights' : 'rights_edition'));
    }

    /** @param  array<string, mixed>  $data */
    private static function name(array $data): string
    {
        $credit = ((array) ($data['credits'] ?? []))['arrangement'] ?? null;

        return is_string($credit) ? trim((string) preg_replace('/\s*\(draft\)$/', '', $credit)) : '';
    }
}
