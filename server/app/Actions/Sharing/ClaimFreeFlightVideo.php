<?php

declare(strict_types=1);

namespace App\Actions\Sharing;

use App\Actions\Counts\RecordCounts;
use App\Models\User;
use App\Support\Sharing\FlightVideos;
use App\Support\Usage\Plans;

/**
 * flightVideos.claim: the account's free flight video was made and handed over (FlightVideos says what this can and can't
 * protect). The first take told of is kept, once; the same one again, or another told of late or from a second device, gets that
 * one back and changes nothing. With Plus nothing is used, so the free one is still theirs if Plus ends.
 */
final class ClaimFreeFlightVideo
{
    public function __construct(private readonly FlightVideos $videos, private readonly Plans $plans, private readonly RecordCounts $counts) {}

    /**
     * @return array{take: string|null, limit: int|null}
     */
    public function handle(User $user, string $takeId): array
    {
        if (! $this->plans->isPlus($user)) {
            // One statement, so two devices at once still make one free video.
            $first = User::query()->whereKey($user->id)->whereNull('free_flight_video')->update(['free_flight_video' => $takeId]) === 1;
            $user->refresh();

            if ($first) {
                $this->counts->server('flight_video_free_used', true, null);
            }
        }

        /** @var array{take: string|null, limit: int|null} */
        return $this->videos->forApp($user);
    }
}
