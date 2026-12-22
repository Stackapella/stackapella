<?php

declare(strict_types=1);

namespace App\Support\Beta;

use App\Enums\SubmissionStatus;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;

/**
 * Two hired singers on one song (Hillel, 2026-12-22, of the tenor and bass: "to sing with"): what another was asked to sing
 * in the same song, version and key is heard while this one records, once it's accepted.
 *
 * Only what the singers' agreement already covers: an accepted take, used as a guide voice in the app. Never one still
 * waiting, and never to or from a volunteer, or someone whose link was ended or who was forgotten. It's for a part in
 * another key than the song's: in its own key an accepted take is the song's real voice already (`guides`).
 */
final readonly class OthersTakes
{
    /**
     * @param  Collection<int, BetaSubmission>  $takes  the newest accepted first
     */
    private function __construct(private Collection $takes) {}

    /**
     * Everything another singer's take could be heard with, in one read.
     *
     * @param  Collection<int, BetaAssignment>  $assignments  the singer's own, their template's versions loaded
     */
    public static function for(BetaSinger $singer, Collection $assignments): self
    {
        $asked = $assignments->filter(static fn (BetaAssignment $a): bool => self::mayHear($singer, $a));

        if ($asked->isEmpty()) {
            return new self(collect());
        }

        return new self(BetaSubmission::query()
            ->with('assignment')
            ->where('status', SubmissionStatus::Accepted)
            ->where('master_key', '!=', '')
            ->whereIn('template_version_id', $asked->map(static fn (BetaAssignment $a): ?int => $a->template?->recordingVersion()?->id)->filter()->unique()->values())
            ->whereHas('assignment', static fn (Builder $query) => $query
                ->where('beta_singer_id', '!=', $singer->id)
                ->whereIn('transpose', $asked->pluck('transpose')->unique()->values())
                ->whereNull('chosen_at')
                ->whereHas('singer', static fn (Builder $by) => $by->where('volunteer', false)->whereNull('revoked_at')->whereNull('forgotten_at')))
            ->orderByDesc('reviewed_at')
            ->orderByDesc('id')
            ->get());
    }

    /**
     * The other parts heard with this one: one take a part, by a link that ends in 15 minutes. No name goes with it.
     *
     * @return list<array{partKey: string, id: string, url: string}>
     */
    public function with(BetaAssignment $assignment): array
    {
        if (! self::mayHear($assignment->singer, $assignment)) {
            return [];
        }

        $version = $assignment->template?->recordingVersion()?->id;
        $heard = [];

        foreach ($this->takes as $take) {
            $theirs = $take->assignment;
            $part = (string) $theirs->part_key;

            // Newest accepted first, so the first of a part is the one.
            if ($take->template_version_id !== $version || $theirs->template_id !== $assignment->template_id || $theirs->transpose !== $assignment->transpose || $part === $assignment->part_key || in_array($part, array_column($heard, 'partKey'), true)) {
                continue;
            }

            $heard[] = ['partKey' => $part, 'id' => $take->sqid(), 'url' => Storage::disk('private')->temporaryUrl($take->master_key, now()->addMinutes(15))];
        }

        return $heard;
    }

    /** A song's part Hillel asked a hired singer for, in another key, once they've agreed to sing for him. */
    private static function mayHear(BetaSinger $singer, BetaAssignment $assignment): bool
    {
        return $assignment->template_id !== null
            && ! $assignment->inSongKey()
            && ! $singer->volunteer
            && ! $singer->chose($assignment)
            && $singer->agreedFor($assignment);
    }
}
