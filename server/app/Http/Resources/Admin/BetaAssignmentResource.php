<?php

declare(strict_types=1);

namespace App\Http\Resources\Admin;

use App\Models\BetaAssignment;
use App\Support\Beta\PartStatus;
use Illuminate\Database\Eloquent\Collection;

/**
 * An assigned part, for Hillel (contract/schemas/admin.beta.assignment.json). Needs template,
 * latestSubmission and submissions.guide loaded.
 */
final class BetaAssignmentResource
{
    /**
     * Reads the songs' versions, for their keys, of only the parts asked for in another key (few), together.
     *
     * @param  iterable<BetaAssignment>  $assignments
     */
    public static function loadKeys(iterable $assignments): void
    {
        (new Collection($assignments))->reject(static fn (BetaAssignment $a): bool => $a->inSongKey())->loadMissing(['template.currentVersion', 'template.stagedVersion']);
    }

    /**
     * @return array<string, mixed>
     */
    public static function fields(BetaAssignment $assignment): array
    {
        self::loadKeys([$assignment]);
        $template = $assignment->inSongKey() ? null : $assignment->template;

        return [
            'id' => $assignment->sqid(),
            'kind' => $assignment->course_clip_id !== null ? 'clip' : 'part',
            'templateId' => $assignment->template?->slug,
            'templateTitle' => $assignment->template?->title,
            'partKey' => $assignment->part_key,
            // Asked for in another key than the song's: which, and how far from it.
            'key' => $template === null ? null : $assignment->sungKey((string) ($template->recordingVersion()?->data['key'] ?? '')),
            'transpose' => $assignment->transpose,
            'clipId' => $assignment->clip?->slot,
            'minutes' => $assignment->minutes,
            'chosen' => $assignment->chosen_at !== null,
            'status' => PartStatus::of($assignment->latestSubmission, $assignment->isTheVoice(), $assignment->askedAgain()),
        ];
    }
}
