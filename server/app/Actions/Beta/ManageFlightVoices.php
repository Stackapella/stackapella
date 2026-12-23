<?php

declare(strict_types=1);

namespace App\Actions\Beta;

use App\Enums\SubmissionStatus;
use App\Exceptions\Refusal;
use App\Jobs\DeleteMediaFiles;
use App\Jobs\PublishFlightVoice;
use App\Models\AuditLog;
use App\Models\BetaSubmission;
use App\Models\FlightVoice;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * "Use in Fly the Song" (docs/fly-easy-plan.md): an accepted take in another key than its song's, played under the singer in
 * the game, and taken out again. A take in the song's own key is its voice everywhere already, never one of these. As with a
 * song's guides, a singer whose access ended keeps theirs there; one who's forgotten doesn't (ForgetSinger).
 */
final class ManageFlightVoices
{
    public function use(BetaSubmission $submission, User $actor, ?string $ip = null): BetaSubmission
    {
        $singer = $submission->assignment->singer;

        // `master_key` is emptied with a pruned or a forgotten take: nothing to make it from.
        if ($submission->status !== SubmissionStatus::Accepted || $submission->assignment->inSongKey() || $submission->part_key === null || $submission->master_key === '' || $singer->forgotten_at !== null) {
            throw new Refusal(409, 'not_publishable');
        }

        $submission->forceFill(['publish_status' => 'pending'])->save();
        AuditLog::record('beta.flight_voice_used', $submission, $actor, after: ['transpose' => $submission->assignment->transpose], ip: $ip);
        PublishFlightVoice::dispatch($submission->id);

        return $submission;
    }

    /** Out of the game: its file goes from the CDN, and the take is kept as it was. Asked twice, the same. */
    public function remove(BetaSubmission $submission, ?User $actor, ?string $ip = null): BetaSubmission
    {
        if ($submission->assignment->inSongKey()) {
            throw new Refusal(409, 'not_publishable');
        }

        $files = DB::transaction(function () use ($submission, $actor, $ip): array {
            // The take first: a file being made this moment sees it's no longer wanted, or is done and goes here.
            BetaSubmission::query()->whereKey($submission->id)->lockForUpdate()->first(['id']);
            $voices = FlightVoice::query()->where('beta_submission_id', $submission->id)->get();
            FlightVoice::query()->whereKey($voices->modelKeys())->delete();
            BetaSubmission::query()->whereKey($submission->id)->update(['publish_status' => 'none']);
            AuditLog::record('beta.flight_voice_removed', $submission, $actor, ip: $ip);

            return array_values(array_map(strval(...), $voices->pluck('media_key')->all()));
        });

        if ($files !== []) {
            DeleteMediaFiles::dispatch($files);
        }

        return $submission->refresh();
    }
}
