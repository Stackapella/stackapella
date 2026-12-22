<?php

declare(strict_types=1);

namespace App\Actions\Beta;

use App\Enums\SubmissionStatus;
use App\Exceptions\Refusal;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Support\Beta\Speech;
use App\Support\Beta\TakeBar;
use App\Support\Storage\Uploads;
use App\Support\Templates\Staging;
use App\Support\Usage\UploadBytes;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * A singer starts sending a take: what the device measured is recorded, and a presigned PUT for the
 * WAV master comes back. The take stays on the device until completeSubmission confirms it.
 */
final class StartSubmission
{
    public function __construct(private readonly Uploads $uploads, private readonly UploadBytes $uploadBytes) {}

    /**
     * @param  array{templateVersion?: int|null, key?: string|null, sampleRate: int, frames: int, latencyFrames: int, bytes: int, sha256: string, device?: string|null, mic?: string|null, scores?: array<string, mixed>|null, note?: string|null}  $take
     * @return array{submission: BetaSubmission, upload: array{url: string, method: string, headers: array<string, string>, expiresAt: \DateTimeInterface}}
     */
    public function handle(BetaSinger $singer, BetaAssignment $assignment, array $take): array
    {
        if (! $singer->agreedFor($assignment)) {
            // One they chose themselves is under the volunteers' agreement, which they accept where they chose it (/voices).
            throw new Refusal(403, $singer->chose($assignment) && ! $singer->volunteer ? 'not_volunteer' : 'consent_required');
        }

        // A volunteer's claim that ran out takes no more takes (it's back on the Wanted list).
        if ($assignment->claimed_at !== null && $assignment->expires_at !== null && $assignment->expires_at->lte(now())) {
            throw new Refusal(409, 'claim_ended');
        }

        if ($assignment->beta_singer_id !== $singer->id) {
            throw new Refusal(403, 'not_yours');
        }

        $version = null;

        if ($assignment->course_clip_id !== null) {
            // A course clip: no song to match, and no pitch or timing bar (a breathy tone can't be
            // scored), but only what the app's own checks called ready, and never a retired one.
            if ($assignment->clip === null || $assignment->clip->retired_at !== null) {
                throw new Refusal(403, 'not_recordable');
            }

            // Spoken: only under an agreement that covers speech, and only what Hillel asked for.
            if ($assignment->clip->spoken() && (! Speech::agreed() || $assignment->asked_at === null)) {
                throw new Refusal(403, 'not_recordable');
            }

            // Or sent anyway, saying what it found (the request checks which): Hillel hears it and decides.
            if (! in_array($take['scores']['verdict'] ?? null, ['ready', 'anyway'], true)) {
                throw ValidationException::withMessages(['scores' => __('validation.take_not_ready')]);
            }
        } else {
            // The version new recordings are made of: a staged next version when the song has one (never reviewed
            // until it goes live), else the current one.
            $version = $assignment->template?->recordingVersion();

            if ($version === null || $assignment->template === null || ! Staging::recordable($assignment->template, $version)) {
                throw new Refusal(403, 'not_recordable');
            }

            if ($version->version !== ($take['templateVersion'] ?? null)) {
                throw new Refusal(409, 'template_changed');
            }

            if (($take['scores']['verdict'] ?? null) === 'anyway') {
                throw ValidationException::withMessages(['scores' => __('validation.take_not_ready')]);
            }

            // Below the bar: not sent (the app offers Send only above it; this is the server's check).
            TakeBar::ensureCleared($take['scores'] ?? null);

            // The key it was asked for in: the song's own, or the one Hillel chose for this singer.
            $key = $assignment->sungKey((string) ($version->data['key'] ?? ''));

            if (($take['key'] ?? null) !== $key) {
                throw ValidationException::withMessages(['key' => __('validation.take_key', ['key' => $key])]);
            }
        }

        // Counted toward the day's bytes for a singer with an account (an invite-only singer without one has their
        // assignments to bound them).
        if ($singer->user !== null) {
            $this->uploadBytes->count($singer->user, (int) $take['bytes']);
        }

        $submission = new BetaSubmission([
            'music_key' => (string) ($take['key'] ?? ''),
            'sample_rate' => $take['sampleRate'],
            'frames' => $take['frames'],
            'latency_frames' => $take['latencyFrames'],
            'bytes' => $take['bytes'],
            'sha256' => strtolower($take['sha256']),
            'device' => $take['device'] ?? null,
            'mic' => $take['mic'] ?? null,
            'scores' => $take['scores'] ?? null,
            'singer_note' => $take['note'] ?? null,
        ]);
        $submission->forceFill([
            'beta_assignment_id' => $assignment->id,
            'template_version_id' => $version?->id,
            'part_key' => $assignment->part_key,
            'status' => SubmissionStatus::Uploading,
            // Random and immutable, never guessable from the singer or the song.
            'master_key' => 'beta/masters/'.Str::lower(Str::random(32)).'.wav',
        ])->save();

        return ['submission' => $submission, 'upload' => $this->uploads->presign($submission->master_key, 'audio/wav', $submission->bytes)];
    }
}
