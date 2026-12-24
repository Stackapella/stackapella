<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\User;
use App\Support\Usage\Plans;

/**
 * A flight of Fly the Song as a video: each account's first one free, every flight with Plus (Hillel, 2026-12-23). The
 * video is made on the singer's own device and never comes here, so this only remembers which take the free one was
 * made of, across their devices and browsers. What it doesn't do: it can't see a video being made, so it can't stop one. The
 * app keeps the promise, asking for Plus before a second flight's video and saying so here once a file was handed over.
 */
final class FlightVideos
{
    /** Free videos an account gets, ever. */
    public const FREE = 1;

    public function __construct(private readonly Plans $plans) {}

    /**
     * auth.config's `flightVideo` (and flightVideos.claim's answer): null for a guest; `take` the take the free one was made
     * of (null while it's unused), `limit` null with Plus (no limit).
     *
     * @return array{take: string|null, limit: int|null}|null
     */
    public function forApp(?User $user): ?array
    {
        return $user === null ? null : ['take' => self::take($user), 'limit' => $this->plans->isPlus($user) ? null : self::FREE];
    }

    /** The take the free one was made of (a model made in this request, before the column came, has none of its own). */
    public static function take(User $user): ?string
    {
        $take = $user->getAttributes()['free_flight_video'] ?? null;

        return is_string($take) ? $take : null;
    }
}
