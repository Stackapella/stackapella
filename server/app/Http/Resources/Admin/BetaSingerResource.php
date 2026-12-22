<?php

declare(strict_types=1);

namespace App\Http\Resources\Admin;

use App\Enums\SubmissionStatus;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A beta singer, for Hillel (contract/schemas/admin.beta.singer.json). Needs
 * assignments.template, assignments.latestSubmission and assignments.submissions loaded
 * (BetaSingerResource::RELATIONS).
 *
 * @property BetaSinger $resource
 */
final class BetaSingerResource extends JsonResource
{
    public const RELATIONS = ['user', 'aiVoices', 'assignments.template', 'assignments.clip', 'assignments.latestSubmission', 'assignments.submissions.guide'];

    /**
     * RELATIONS without the takes' outlines, which the list never shows (one per take, large).
     *
     * @return array<int|string, mixed>
     */
    public static function relationsForList(): array
    {
        $withoutPeaks = static fn ($query) => $query->select(array_values(array_diff((new BetaSubmission)->getConnection()->getSchemaBuilder()->getColumnListing('beta_submissions'), ['peaks'])));

        return ['user', 'aiVoices', 'assignments.template', 'assignments.clip', 'assignments.latestSubmission', 'assignments.submissions' => $withoutPeaks, 'assignments.submissions.guide'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return self::fields($this->resource);
    }

    /**
     * @return array<string, mixed>
     */
    public static function fields(BetaSinger $singer): array
    {
        BetaAssignmentResource::loadKeys($singer->assignments);
        [$owed, $paid] = self::money($singer);
        // A volunteer Hillel asked shows the singers' agreement, which their asked work waits for.
        $asked = $singer->volunteer && $singer->assignments->contains(static fn (BetaAssignment $a): bool => $a->asked_at !== null);
        $version = $asked ? $singer->asked_consent_version : $singer->consent_version;
        $accepted = $asked ? $singer->asked_consented_at : $singer->consented_at;

        return [
            'id' => $singer->sqid(),
            'name' => $singer->name,
            'email' => $singer->email,
            'note' => $singer->note,
            'volunteer' => $singer->volunteer,
            'link' => match (true) {
                ! $singer->isLive() => 'revoked',
                $singer->user_id !== null => 'accepted',
                $singer->inviteOpen() => 'active',
                default => 'expired',
            },
            'expiresAt' => $singer->expires_at?->utc()->toIso8601ZuluString(),
            'consent' => [
                'version' => $version,
                'acceptedAt' => $accepted?->utc()->toIso8601ZuluString(),
                'current' => $accepted !== null && $version === ($asked ? (int) config('beta.agreement_version') : $singer->agreementVersion()),
            ],
            'credit' => ['mode' => $singer->credit_mode?->value, 'name' => $singer->credit()],
            'account' => $singer->user !== null ? ['id' => $singer->user->sqid(), 'email' => $singer->user->email] : null,
            'acceptedAt' => $singer->accepted_at?->utc()->toIso8601ZuluString(),
            'hourlyRateCents' => $singer->hourly_rate_cents,
            'currency' => $singer->currency,
            'owedCents' => $owed,
            'paidCents' => $paid,
            'lastSeenAt' => $singer->last_seen_at?->utc()->toIso8601ZuluString(),
            'createdAt' => $singer->created_at?->utc()->toIso8601ZuluString(),
            'stats' => self::stats($singer),
            // The AI voice licence (phase 1b): the offer, and their newest voice's acceptance and withdrawal.
            'aiLicence' => self::aiLicence($singer),
            'assignments' => $singer->assignments->sortByDesc('id')->map(static fn (BetaAssignment $a): array => BetaAssignmentResource::fields($a))->values()->all(),
        ];
    }

    /**
     * @return array{offeredAt: string|null, version: int|null, acceptedAt: string|null, credited: bool|null, withdrawnAt: string|null}|null
     */
    private static function aiLicence(BetaSinger $singer): ?array
    {
        $voice = $singer->aiVoices->sortByDesc('id')->first();

        if ($singer->ai_licence_offered_at === null && $voice === null) {
            return null;
        }

        return [
            'offeredAt' => $singer->ai_licence_offered_at?->utc()->toIso8601ZuluString(),
            'version' => $voice?->accepted_at !== null ? (int) $voice->consent_version : null,
            'acceptedAt' => $voice?->accepted_at?->utc()->toIso8601ZuluString(),
            'credited' => $voice?->accepted_at !== null ? $voice->credited : null,
            'withdrawnAt' => $voice?->withdrawn_at?->utc()->toIso8601ZuluString(),
        ];
    }

    /**
     * Who did well, at a glance (the first beta: about 10 singers, the best hired for more): their
     * takes, how many were accepted or asked again, the versions published and how many lead,
     * and their takes' own pitch score.
     *
     * @return array{takes: int, accepted: int, retakes: int, published: int, defaults: int, pitchPercent: int|null}
     */
    private static function stats(BetaSinger $singer): array
    {
        $submissions = $singer->assignments->flatMap(static fn (BetaAssignment $a) => $a->submissions);
        $pitch = $submissions->map(static fn ($s): mixed => $s->scores['pitchPercent'] ?? null)->filter(static fn (mixed $p): bool => is_numeric($p));

        return [
            'takes' => $submissions->count(),
            'accepted' => $submissions->filter(static fn ($s): bool => $s->status === SubmissionStatus::Accepted)->count(),
            'retakes' => $submissions->where('status', SubmissionStatus::Retake)->count(),
            'published' => $submissions->filter(static fn ($s): bool => $s->guide !== null)->count(),
            'defaults' => $submissions->filter(static fn ($s): bool => $s->guide?->is_default === true)->count(),
            'pitchPercent' => $pitch->isEmpty() ? null : (int) round((float) $pitch->avg()),
        ];
    }

    /**
     * What's owed and paid, in cents: each part once, at the amount fixed when it was accepted.
     *
     * @return array{0: int, 1: int}
     */
    private static function money(BetaSinger $singer): array
    {
        $owed = 0;
        $paid = 0;

        foreach ($singer->assignments as $assignment) {
            foreach ($assignment->submissions as $submission) {
                /** @var BetaSubmission $submission */
                if ($submission->status !== SubmissionStatus::Accepted || $submission->payable_cents === 0) {
                    continue;
                }

                $submission->paid_at === null ? $owed += $submission->payable_cents : $paid += $submission->payable_cents;
            }
        }

        return [$owed, $paid];
    }
}
