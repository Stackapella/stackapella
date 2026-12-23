<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\FlightVoice;
use Illuminate\Support\Facades\Storage;

/**
 * A voice for Fly the Song as the app plays it (contract/schemas/templates.flightVoices.json): a guide's recording
 * (GuideRecording), and the key it was sung in. The credit is the singer's choice now, as a guide's is.
 */
final class FlightVoiceResource
{
    /**
     * Needs submission.assignment.singer.user loaded.
     *
     * @return array{id: string, partKey: string, transpose: int, url: string, sampleRate: int, frames: int, offsetFrames: int, credit: string|null, creditHandle: string|null}
     */
    public static function of(FlightVoice $voice): array
    {
        $singer = $voice->submission->assignment->singer;

        return [
            // Never the same as a guide's: the app keeps both kinds of file by their ids.
            'id' => 'flight-'.$voice->sqid(),
            'partKey' => $voice->part_key,
            'transpose' => $voice->transpose,
            'url' => Storage::disk('media')->url($voice->media_key),
            'sampleRate' => $voice->sample_rate,
            'frames' => $voice->frames,
            'offsetFrames' => $voice->offset_frames,
            'credit' => $singer->credit(),
            'creditHandle' => $singer->creditHandle(),
        ];
    }
}
