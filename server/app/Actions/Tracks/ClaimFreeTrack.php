<?php

declare(strict_types=1);

namespace App\Actions\Tracks;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\Template;
use App\Models\User;
use App\Support\Flags;
use App\Support\Tracks\TrackAccess;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * tracks.claim: the first library song whose practice tracks an account takes away, free (docs/plus-sales-plan.md
 * section 2). The same song again is the same answer; another after it is refused with what they have, so the app shows
 * the sheet's choices at once. The app claims before it makes the file, so two devices can't each take a different one.
 * Practise away claims the same free song (`for: away`, docs/plus-sales-plan.md section 7.1): one song covers both.
 */
final class ClaimFreeTrack
{
    public function __construct(private readonly Flags $flags, private readonly RecordCounts $counts) {}

    /**
     * @return array{freeSong: string|null, songs: list<string>}
     */
    public function handle(User $user, string $templateId, string $for = 'tracks'): array
    {
        if (! $this->flags->on(TrackAccess::FLAG)) {
            throw new Refusal(409, 'not_offered');
        }

        if (! Template::query()->listed()->where('slug', $templateId)->whereNull('deleted_at')->exists()) {
            throw ValidationException::withMessages(['templateId' => __('validation.track_song')]);
        }

        $claimed = DB::transaction(function () use ($user, $templateId): bool {
            $fresh = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();

            if ($fresh->free_track_song !== null) {
                return false;
            }

            $fresh->forceFill(['free_track_song' => $templateId])->save();

            return true;
        });

        $user->refresh();
        $tracks = (array) TrackAccess::forApp($user);

        if ($claimed) {
            // The same free song covers both; Practise away taking it is counted apart (away_free_used).
            $this->counts->server($for === 'away' ? 'away_free_used' : 'tracks_claimed', true, null);
        } elseif ($user->free_track_song !== $templateId) {
            throw new Refusal(409, 'free_song_used', ['tracks' => $tracks]);
        }

        /** @var array{freeSong: string|null, songs: list<string>} $tracks */
        return $tracks;
    }
}
