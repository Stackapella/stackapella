<?php

declare(strict_types=1);

namespace App\Support\Tracks;

use App\Models\Group;
use App\Models\GroupSong;
use App\Models\User;
use App\Support\Flags;
use App\Support\Groups\ChoirSeats;

/**
 * Which library songs' practice tracks an account may take away (Hillel, 2026-11-28; docs/plus-sales-plan.md section 2;
 * behind tracks_plus): the first song free with an account (tracks.claim fixes it), the songs of each choir group they
 * sing in whose plan is in its trial or paid, and every song with Plus (account.show's plan, which the app reads).
 */
final class TrackAccess
{
    public const FLAG = 'tracks_plus';

    /**
     * auth.config's `tracks`: null for a guest and while the switch is off.
     *
     * @return array{freeSong: string|null, songs: list<string>}|null
     */
    public static function forApp(?User $user): ?array
    {
        if ($user === null || ! app(Flags::class)->on(self::FLAG)) {
            return null;
        }

        // Read from what was loaded (a model made in this request, before the column came, has none of its own).
        $free = $user->getAttributes()['free_track_song'] ?? null;

        return ['freeSong' => is_string($free) ? $free : null, 'songs' => self::groupSongs($user)];
    }

    /**
     * The library songs of their choir groups whose plan is in its trial or paid (a choir's own songs have no practice
     * tracks to take away); none while choir_seats is off. Until the flat plans land, a group counts while the singer is
     * seated in it (ChoirSeats); the plans' landing reads the group's plan instead.
     *
     * @return list<string>
     */
    public static function groupSongs(User $user): array
    {
        $seats = app(ChoirSeats::class);

        if (! $seats->on()) {
            return [];
        }

        $groups = Group::query()->whereHas('members', fn ($query) => $query->where('user_id', $user->id))->get()
            ->filter(fn (Group $group): bool => $seats->seated($user, $group));

        if ($groups->isEmpty()) {
            return [];
        }

        // A list, each library song once, sorted (the app compares it as one).
        return array_values(GroupSong::query()->with('template')->whereIn('group_id', $groups->pluck('id'))->get()
            ->map(fn (GroupSong $song): ?string => $song->template?->owner_id === null ? $song->template?->slug : null)
            ->filter()->unique()->sort()->all());
    }
}
