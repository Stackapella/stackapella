<?php

declare(strict_types=1);

namespace App\Support\Usage;

use App\Models\User;
use App\Support\Flags;
use App\Support\Mixes\MixAccess;
use App\Support\OwnChoir\OwnChoir;
use App\Support\Sharing\Flight;
use App\Support\Sharing\FlightVideos;

/**
 * usage.show's `allowances` (UX review ★5, Settings' Free plan list): what the free plan gives and how much of it is
 * used, in one place. Each `limit` is null with Plus (no limit); `choir` is null while own choir isn't on for them,
 * `songs` until the own-songs limit lands, `parts` while the part_limit switch is off, and `flightVideo` while flights
 * aren't shared.
 */
final class Allowances
{
    public function __construct(private readonly Plans $plans, private readonly PartLimit $parts, private readonly Flags $flags) {}

    /**
     * From usage.show's own answer (its plan and storage, read once there, so the screen stays in its query budget).
     *
     * @param  array{plan: string, storage: array{usedBytes: int, limitBytes: int}}  $usage
     * @return array{tracks: array{freeSong: string|null}, mixes: array{used: int, limit: int|null}, flightVideo: array{used: int, limit: int|null}|null, songs: array{used: int, limit: int|null}|null, parts: array{limit: int|null}|null, choir: array{freeLeft: int, free: int}|null, privateSongs: array{used: int, limit: int|null}, storage: array{usedBytes: int, limitBytes: int}}
     */
    public function of(User $user, array $usage): array
    {
        $free = $user->getAttributes()['free_track_song'] ?? null;
        $plus = $usage['plan'] === 'plus';
        $mixLimit = config('usage.plans.'.$usage['plan'].'.mixes');
        $templateLimit = config('usage.plans.'.$usage['plan'].'.templates');
        $partLimit = config('usage.plans.'.$usage['plan'].'.parts');

        return [
            'tracks' => ['freeSong' => is_string($free) ? $free : null],
            'mixes' => ['used' => count(MixAccess::projects($user)), 'limit' => is_int($mixLimit) ? $mixLimit : null],
            // A flight of Fly the Song as a video, the first one free (FlightVideos): null while flights aren't shared (flight_shares).
            'flightVideo' => $this->flags->onFor(Flight::FLAG, $user) ? ['used' => FlightVideos::take($user) === null ? 0 : 1, 'limit' => $plus ? null : FlightVideos::FREE] : null,
            // Your own songs of 5: null until song_limit lands (docs/plus-sales-plan.md 7.7 puts it last); the app hides the row.
            'songs' => null,
            // Parts on each of your own songs (part_limit; docs/plus-value-plan.md, feature 1): null while the switch is off.
            'parts' => $this->parts->on() ? ['limit' => is_int($partLimit) ? $partLimit : null] : null,
            'choir' => OwnChoir::on($user) ? ['freeLeft' => OwnChoir::quota($user)['freeLeft'], 'free' => (int) config('own_choir.free_songs')] : null,
            'privateSongs' => ['used' => $this->plans->countedTemplates($user)->count(), 'limit' => $plus ? null : (is_int($templateLimit) ? $templateLimit : null)],
            'storage' => ['usedBytes' => $usage['storage']['usedBytes'], 'limitBytes' => $usage['storage']['limitBytes']],
        ];
    }
}
