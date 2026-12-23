<?php

declare(strict_types=1);

namespace App\Http\Resources\Sharing;

use App\Models\Harmony;
use App\Support\Sharing\Flight;
use App\Support\Sharing\HarmonyFacts;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;

/**
 * contract/schemas/harmonies.flight.json: a shared flight as its page has it. Only for one that's shown (Flight::page). Needs
 * templateVersion.template and user loaded.
 *
 * @property Harmony $resource
 */
final class FlightResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $harmony = $this->resource;
        $facts = app(HarmonyFacts::class);
        $flight = (array) app(Flight::class)->page($harmony);

        return [
            'id' => $harmony->public_id,
            'title' => $facts->title($harmony),
            ...Arr::only($flight, ['template', 'song', 'land', 'shift', 'beatZeroSeconds']),
            'audio' => [
                'url' => Storage::disk('media')->url((string) $harmony->media_audio_key),
                'type' => 'audio/mp4',
                'sampleRate' => $harmony->sample_rate,
                'frames' => $harmony->frames,
            ],
            'flights' => [['name' => $facts->sharerName($harmony), 'open' => $flight['open'] ?? null, ...Arr::only($flight, ['v', 'part', 'fork', 'octave', 'from', 'line', 'rings', 'forks'])]],
            'addsOpen' => false,
        ];
    }
}
