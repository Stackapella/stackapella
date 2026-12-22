<?php

declare(strict_types=1);

namespace App\Actions\Beta;

use App\Enums\SubmissionStatus;
use App\Exceptions\Refusal;
use App\Models\AuditLog;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\CourseClip;
use App\Models\Template;
use App\Models\User;
use App\Support\Beta\Speech;
use Illuminate\Validation\ValidationException;

/**
 * The parts a singer is asked to record: add one, take one off before they've sent a take, or ask
 * for one again when the song changed.
 */
final class AssignPart
{
    /** Something they'd chosen themselves, now asked for: it's Hillel's, not a claim that runs out, and never there twice. */
    private const ASKED = ['chosen_at' => null, 'claimed_at' => null, 'expires_at' => null];

    /**
     * A course clip to record (CourseClips), once per singer.
     */
    public function addClip(BetaSinger $singer, CourseClip $clip, ?int $minutes, User $actor, ?string $ip = null): BetaAssignment
    {
        Speech::ensureAskable($clip);

        $theirs = BetaAssignment::query()->where('beta_singer_id', $singer->id)->where('course_clip_id', $clip->id)->first();

        if ($theirs !== null && $theirs->chosen_at === null) {
            throw ValidationException::withMessages(['clipId' => __('validation.clip_assigned')]);
        }

        $assignment = ($theirs ?? new BetaAssignment)->fill(['minutes' => $minutes]);
        $assignment->forceFill(['course_clip_id' => $clip->id, ...self::ASKED, 'asked_at' => now()]);
        $singer->assignments()->save($assignment);
        AuditLog::record('beta.assigned', $assignment, $actor, after: ['clip' => $clip->slot], ip: $ip);

        return $assignment->setRelation('clip', $clip)->setRelation('template', null)->setRelation('latestSubmission', null)->setRelation('submissions', collect());
    }

    public function add(BetaSinger $singer, Template $template, string $partKey, ?int $minutes, User $actor, ?string $ip = null, int $transpose = 0): BetaAssignment
    {
        $theirs = BetaAssignment::query()->where('beta_singer_id', $singer->id)->where('template_id', $template->id)->where('part_key', $partKey)->where('transpose', $transpose)->whereNotNull('chosen_at')->first();
        $assignment = ($theirs ?? new BetaAssignment)->fill(['template_id' => $template->id, 'part_key' => $partKey, 'transpose' => $transpose, 'minutes' => $minutes]);
        $assignment->forceFill([...self::ASKED, 'asked_at' => now()]);
        $singer->assignments()->save($assignment);
        AuditLog::record('beta.assigned', $assignment, $actor, after: ['template' => $template->slug, 'part' => $partKey, ...($transpose !== 0 ? ['transpose' => $transpose] : [])], ip: $ip);

        return $assignment->setRelation('template', $template)->setRelation('latestSubmission', null)->setRelation('submissions', collect());
    }

    /**
     * Ask for a song's part again (a new version changed it): My parts shows it as a retake with
     * Hillel's note until a take comes. A volunteer's claim is held again for its usual days.
     */
    public function askAgain(BetaAssignment $assignment, ?string $note, User $actor, ?string $ip = null): BetaAssignment
    {
        // A song's part, or a course clip (Hillel, 2026-12-14: a host's demo asked for again): its accepted take stays the
        // slot's recording until a new one is accepted.
        if ($assignment->template_id === null && $assignment->course_clip_id === null) {
            throw new Refusal(409, 'not_a_part');
        }

        $singer = $assignment->singer;

        if ($singer->revoked_at !== null || $singer->forgotten_at !== null || ($singer->volunteer && $singer->volunteer_blocked_at !== null)) {
            throw new Refusal(409, 'singer_gone');
        }

        $note = trim((string) $note);
        $assignment->forceFill([
            'asked_again_at' => now(),
            'asked_again_note' => $note !== '' ? $note : __('admin.beta.asked_again'),
            'expires_at' => $assignment->claimed_at !== null ? now()->addDays((int) config('beta.claim_days')) : $assignment->expires_at,
        ])->save();
        AuditLog::record('beta.asked_again', $assignment, $actor, after: ['part' => $assignment->part_key ?? $assignment->clip?->slot, 'note' => $assignment->asked_again_note], ip: $ip);

        return $assignment;
    }

    public function remove(BetaAssignment $assignment, User $actor, ?string $ip = null): void
    {
        // A take still uploading (perhaps abandoned) doesn't count.
        if ($assignment->submissions()->where('status', '!=', SubmissionStatus::Uploading->value)->exists()) {
            throw new Refusal(409, 'has_submissions');
        }

        AuditLog::record('beta.unassigned', $assignment, $actor, before: ['part' => $assignment->part_key, 'template' => $assignment->template_id], ip: $ip);
        $assignment->submissions()->delete();
        $assignment->delete();
    }
}
