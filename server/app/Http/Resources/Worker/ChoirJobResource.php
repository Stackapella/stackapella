<?php

declare(strict_types=1);

namespace App\Http\Resources\Worker;

use App\Models\OwnChoirRequest;
use App\Support\OwnChoir\ChoirSettings;
use App\Support\OwnChoir\ClipTune;
use App\Support\OwnChoir\VoicingTransform;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;
use LogicException;

/**
 * A claimed own-choir job for the renderer (contract/schemas/worker.choir.claim.json): its claim token, the song's notes,
 * and exactly one of a new clip or the singer's kept voice, each behind a 30-minute link. Needs `templateVersion.template`
 * and `voice` loaded.
 *
 * @property OwnChoirRequest $resource
 */
final class ChoirJobResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $job = $this->resource;
        $version = $job->templateVersion ?? throw new LogicException('A claimed job has its song.');
        // A song in a key of its own (its singer's lead, 2026-11-23, or a flight's), its remake and a friend's parts of it too.
        $song = VoicingTransform::transpose((array) $version->data, $job->parent_request_id !== null ? (int) ($job->parent->key_shift ?? 0) : $job->key_shift);
        $voiced = match ($job->voicing) {
            'low' => VoicingTransform::low($song),
            'full' => VoicingTransform::full($song),
            default => ['data' => VoicingTransform::inRange($song), 'shifts' => array_fill_keys(array_column(array_filter((array) ($song['parts'] ?? []), 'is_array'), 'key'), 0)],
        };

        return [
            'id' => $job->sqid(),
            // Sent back with every call on this job: only this claim acts on it.
            'claim' => (string) $job->claim_token,
            'template' => (string) $version->template->slug,
            'version' => $version->version,
            'title' => (string) $version->template->title,
            // The singer's own song: no gates re-render (the GPU review).
            'own' => $this->resource->own,
            // The low-voice version (2026-11-23): the transformed song, rendered as given.
            'data' => (object) $voiced['data'],
            'voicing' => $job->voicing,
            // Plus's choir settings (2026-11-23): how it's sung; today's sound unless set. Voicing is in data.
            'settings' => (object) array_diff_key(ChoirSettings::sung($job), ['voicing' => true]),
            'shifts' => array_map(static fn (string $key, int $shift): array => ['partKey' => $key, 'shift' => $shift], array_keys($voiced['shifts']), array_values($voiced['shifts'])),
            'clip' => $job->from_voice ? null : [
                'url' => Storage::disk('private')->temporaryUrl((string) $job->clip_key, now()->addMinutes(30)),
                'sampleRate' => $job->sample_rate,
                'frames' => $job->frames,
                'sha256' => $job->sha256,
                'part' => $job->part_key,
                'offsetFrames' => $job->offset_frames,
                // The tune the clip sang (voice-capture by default, 2026-11-23): prepare the voice against it.
                'template' => (string) ($job->clipVersion() ?? $version)->template->slug,
                'version' => ($job->clipVersion() ?? $version)->version,
                'data' => (object) ClipTune::sung($job->clipVersion() ?? $version, $job->clip_transpose),
                'transpose' => $job->clip_transpose,
                // false: sung with no headphones, the tempo kept by eye: align phrase by phrase.
                'guide' => $job->guide,
            ],
            // Their saved voice: alone (a song from it), or beside a new clip to rank the new voice against (2026-11-29).
            'reference' => ($saved = $job->from_voice ? $job->voice : ($job->againstVoice?->status === 'ready' ? $job->againstVoice : null)) !== null ? [
                'id' => $saved->sqid(),
                'url' => Storage::disk('private')->temporaryUrl((string) $saved->reference_key, now()->addMinutes(30)),
                'sampleRate' => $saved->sample_rate,
                'frames' => $saved->frames,
                'sha256' => $saved->sha256,
                'meta' => (object) $saved->meta,
                'voiceScore' => $saved->score(),
            ] : null,
            // Every part, or a friend's only (choir together): the worker renders exactly these.
            'parts' => array_values($this->resource->only_parts ?? array_column(array_filter((array) ($version->data['parts'] ?? []), 'is_array'), 'key')),
        ];
    }
}
