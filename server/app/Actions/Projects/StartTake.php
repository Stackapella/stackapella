<?php

declare(strict_types=1);

namespace App\Actions\Projects;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\Part;
use App\Models\Project;
use App\Models\ProjectMember;
use App\Models\Score;
use App\Models\SyncTombstone;
use App\Models\Take;
use App\Models\Template;
use App\Models\User;
use App\Support\Groups\ChoirPlans;
use App\Support\Storage\Uploads;
use App\Support\Sync\SyncSeq;
use App\Support\Trust\TrustLevel;
use App\Support\Usage\InFlight;
use App\Support\Usage\PartLimit;
use App\Support\Usage\Plans;
use App\Support\Usage\PrivateSongs;
use App\Support\Usage\UploadBytes;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * takes.create: record what the device made and hand back a presigned PUT for the WAV
 * (docs/backend-plan.md C4). Sending the same take again (an outbox retry) answers it as it is,
 * with a fresh upload while it's still waiting for one.
 */
final class StartTake
{
    public function __construct(private readonly Plans $plans, private readonly TrustLevel $trust, private readonly SyncSeq $seq, private readonly Uploads $uploads, private readonly UploadBytes $bytes, private readonly PrivateSongs $private, private readonly ChoirPlans $choirPlans, private readonly PartLimit $parts, private readonly RecordCounts $counts) {}

    /**
     * @param  array{id: string, partId: string, sampleRate: int, frames: int, offsetFrames: int, bytes: int, sha256: string, scores?: array<string, mixed>|null, played?: bool, source?: string|null, layer?: int|null}  $data
     * @return array{take: Take, upload: array{url: string, method: string, headers: array<string, string>, expiresAt: \DateTimeInterface}|null}
     */
    public function handle(User $user, array $data): array
    {
        $data['sha256'] = strtolower($data['sha256']);
        // The new own part this take starts, by its owner's plan (own_part_new:<plan>), counted once it's made.
        $newOwnPart = null;

        try {
            try {
                $take = DB::transaction(function () use ($user, $data, &$newOwnPart): Take {
                    return $this->start($user, $data, $newOwnPart);
                });
            } catch (UniqueConstraintViolationException) {
                // The same take sent twice at once: the other request made it.
                $newOwnPart = null;
                $take = DB::transaction(function () use ($user, $data, &$newOwnPart): Take {
                    return $this->start($user, $data, $newOwnPart);
                });
            }
        } catch (Refusal $refusal) {
            // Counted outside the transaction its refusal rolled back.
            if ($refusal->refusalCode === 'plus_required' && ($refusal->extra['reason'] ?? null) === 'part_limit') {
                $this->counts->server('part_limit_reached', true, null);
            }

            throw $refusal;
        }

        if (is_string($newOwnPart)) {
            $this->counts->server('own_part_new:'.$newOwnPart, true, null);
        }

        return ['take' => $take, 'upload' => $take->status === Take::UPLOADING ? $this->uploads->presign($take->upload_key, 'audio/wav', $take->upload_bytes) : null];
    }

    /**
     * @param  array{id: string, partId: string, sampleRate: int, frames: int, offsetFrames: int, bytes: int, sha256: string, scores?: array<string, mixed>|null, played?: bool, source?: string|null, layer?: int|null}  $data
     * @param  string|null  $newOwnPart  set to the owner's plan when this take starts a new part on an own song
     */
    private function start(User $user, array $data, ?string &$newOwnPart): Take
    {
        // A take counts toward the project's owner (a singer's included), whose account is locked.
        $ownerId = Part::query()->join('projects', 'projects.id', '=', 'parts.project_id')->where('parts.uuid', $data['partId'])->value('projects.user_id');
        $owner = $ownerId !== null ? User::query()->whereKey($ownerId)->firstOrFail() : $user;
        Owned::lockAccount($owner);
        $part = Part::query()->with('project')->where('uuid', $data['partId'])->lockForUpdate()->first();

        if ($part === null) {
            // A shared project's tombstones are on its owner's account.
            $accounts = [$user->id, ...ProjectMember::query()->join('projects', 'projects.id', '=', 'project_members.project_id')->where('project_members.user_id', $user->id)->pluck('projects.user_id')->all()];
            $gone = SyncTombstone::query()->whereIn('user_id', $accounts)->where('kind', 'part')->where('uuid', $data['partId'])->exists();

            throw new Refusal(409, $gone ? 'part_gone' : 'part_missing');
        }

        if (Owned::role($user, $part->project) === null) {
            throw new Refusal(404, 'not_found');
        }

        $existing = Take::query()->where('uuid', $data['id'])->first();

        if ($existing !== null) {
            if ($existing->user_id !== $user->id && $existing->recorded_by !== $user->id) {
                throw new Refusal(404, 'not_found');
            }

            $same = $existing->part_id === $part->id && $existing->sha256 === $data['sha256'] && $existing->frames === $data['frames'] && $existing->sample_rate === $data['sampleRate'] && $existing->upload_bytes === $data['bytes'];

            if (! $same) {
                throw ValidationException::withMessages(['id' => __('validation.take_id')]);
            }

            return $existing->setRelation('part', $part);
        }

        Owned::mayChange($user, $part, $part->project);
        Owned::live($part->project);

        $this->plans->ensureEditable($owner, $part->project);

        // A choir's own song, sung through the group: its plan (choir_seats; docs/plus-sales-plan.md). Before the private
        // arrangements' rule, which leaves choir groups to this one.
        if (($template = $this->choirPlans->on() ? $this->groupSong($part->project) : null) !== null) {
            $this->choirPlans->ensurePlanFor($user, $template);
        }

        // A shared private arrangement: every person's own Plus, the owner's too, and nobody's covers anyone else's
        // (the plus_private switch, Hillel 2026-11-17: "They keep singing" when the creator's Plus ends).
        if ($this->private->needsPlusFor($user, $part->project)) {
            throw PrivateSongs::refusal();
        }

        // A friend singing on someone's song: only while its owner has Plus (docs/pricing-plan.md, 2026-11-12). The
        // owner singing their own song alone is always free. Not a private arrangement while plus_private is on: there
        // each person's own Plus decides, above.
        if ($part->project->user_id !== $user->id && ! $this->private->governs($part->project) && ! $this->plans->sharedOpen($owner)) {
            throw new Refusal(403, 'shared_paused');
        }

        // Parts on your own songs: 2 free, unlimited with Plus (the part_limit switch; docs/plus-value-plan.md, feature 1).
        // Only a new part's first take, on the owner's plan; a retake, a library song or a lesson is never refused.
        if ($this->parts->ensureMayRecord($part, $owner)) {
            $newOwnPart = $this->plans->plan($owner);
        }

        // Fly the Song, sung over their own flights: two free, then Plus, whatever the song.
        if (($data['source'] ?? null) === 'flight') {
            $this->parts->ensureMayLayer((int) ($data['layer'] ?? 1), $owner);
        }

        if ($this->trust->of($user) === TrustLevel::NEW) {
            throw new Refusal(403, 'email_unverified');
        }

        // The part's current take counts as gone, so re-recording at the limit works.
        $current = $part->current_take_id !== null ? Take::query()->whereKey($part->current_take_id)->whereNull('binned_at')->first() : null;

        if ($this->plans->storageUsed($owner) - ($current?->bytes() ?? 0) + $data['bytes'] > $this->plans->storageLimit($owner)) {
            throw $this->plans->storageFull($owner);
        }

        $this->bytes->count($user, $data['bytes']);
        InFlight::ensure($user, Take::class);

        $take = new Take([
            'sample_rate' => $data['sampleRate'],
            'frames' => $data['frames'],
            'offset_frames' => $data['offsetFrames'],
            'upload_bytes' => $data['bytes'],
            'sha256' => $data['sha256'],
        ]);
        $played = (bool) ($data['played'] ?? false);
        $take->forceFill([
            'uuid' => $data['id'],
            // The project's account; who sang it is recorded_by.
            'user_id' => $owner->id,
            'recorded_by' => $user->id === $owner->id ? null : $user->id,
            'part_id' => $part->id,
            'project_id' => $part->project_id,
            'status' => Take::UPLOADING,
            'failure' => null,
            'stored_bytes' => null,
            'frames_per_peak' => 512,
            'peaks' => null,
            'binned_at' => null,
            // Random and immutable, never guessable from the person or the song.
            'upload_key' => 'uploads/takes/'.Str::lower(Str::random(32)).'.wav',
            'seq' => $this->seq->next($owner),
            // Played and sung (docs/play-along-plan.md, item 7): marked for good, so its stars stay off everywhere.
            'played' => $played,
            // Flown in Fly the Song, else Sing (null): kept to tell flights apart, never a different kind of take.
            'source' => ($data['source'] ?? null) === 'flight' ? 'flight' : null,
        ])->save();

        // The take's report joins the score history under the take's own id (shown with Plus).
        if (($data['scores'] ?? null) !== null && ! $played) {
            $project = $part->project;
            $score = new Score(['template_slug' => $project->template_slug, 'template_version' => $project->template_version, 'part_key' => $part->template_part_key, 'recorded_at' => now(), 'summary' => $data['scores']]);
            $score->forceFill(['uuid' => $take->uuid, 'user_id' => $user->id, 'take_uuid' => $take->uuid])->save();
        }

        return $take->setRelation('part', $part);
    }

    /** The person's template the project is made from, when it's one (a choir's own song may be). */
    private function groupSong(Project $project): ?Template
    {
        return $project->template_slug === null ? null : Template::query()->where('slug', $project->template_slug)->whereNotNull('owner_id')->whereNull('deleted_at')->first();
    }
}
