<?php

declare(strict_types=1);

namespace App\Http\Requests\OwnChoir;

use App\Support\OwnChoir\GuidedClip;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/**
 * ownChoir.requests.create: the song, and with a new clip the part sung along to, where beat 0 falls in it, and its
 * numbers (a 16-bit mono WAV recorded in the app, own_choir.clip_min_seconds to clip_max_seconds long), all or none:
 * none makes the song from their kept voice.
 */
final class StartOwnChoirRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            // A library song's slug, or (own_choir_songs) one of their own songs' id.
            'templateId' => ['required', 'string', 'regex:/^[a-z0-9-]{1,80}$/'],
            // A take the app started by itself: it waits 10 seconds before the renderer may take it (2026-11-24).
            'auto' => ['sometimes', 'boolean'],
            'clipTemplateId' => ['sometimes', 'nullable', 'string', 'regex:/^[a-z0-9-]{1,80}$/'],
            // Guided capture's held notes (the guided_capture switch), in place of a tune.
            ...GuidedClip::rules(),
            // The tune transposed to the singer's comfortable first note (2026-11-23).
            'clipTranspose' => ['sometimes', 'nullable', 'integer', 'between:-12,12'],
            // The key the song is made in, in semitones from the written one (a flight of Fly the Song, 2026-12-22); with a
            // lead, the key it was sung in is the song's.
            'transpose' => ['sometimes', 'nullable', 'integer', 'between:-12,12'],
            // false: sung with no headphones, nothing playing (2026-11-23).
            'guide' => ['sometimes', 'nullable', 'boolean'],
            // The whole song sung, as the lead (2026-11-23): with a clip of the song's own tune, never with no headphones.
            'lead' => ['sometimes', 'nullable', 'array', 'required_array_keys:sampleRate,frames,bytes,sha256,offsetFrames', 'prohibited_if:guide,false'],
            'lead.sampleRate' => ['integer', 'in:44100,48000'],
            'lead.frames' => ['integer', 'min:1'],
            'lead.bytes' => ['integer', 'min:45'],
            'lead.sha256' => ['string', 'regex:/^[0-9a-fA-F]{64}$/'],
            'lead.offsetFrames' => ['integer', 'min:0'],
            // The octave the app measured the clip sung in, against the tune as written (2026-11-23).
            'octave' => ['sometimes', 'nullable', 'integer', 'in:-12,0,12'],
            'partKey' => ['required_with:sampleRate', 'string', 'regex:/^[a-z0-9_-]{1,40}$/'],
            'offsetFrames' => ['nullable', 'integer', 'min:-480000', 'max:1440000'],
            'sampleRate' => ['required_with:partKey,frames,bytes,sha256', 'integer', 'min:16000', 'max:48000'],
            'frames' => ['required_with:sampleRate', 'integer', 'min:1', function (string $attribute, mixed $value, Closure $fail): void {
                $rate = $this->input('sampleRate');
                $seconds = is_int($value) && is_int($rate) && $rate > 0 ? $value / $rate : 0;

                if ($seconds < (float) config('own_choir.clip_min_seconds') || $seconds > (float) config('own_choir.clip_max_seconds')) {
                    $fail(__('validation.choir_clip'));
                }
            }],
            'bytes' => ['required_with:sampleRate', 'integer', function (string $attribute, mixed $value, Closure $fail): void {
                $frames = $this->input('frames');

                if (! is_int($frames) || $value !== 44 + $frames * 2) {
                    $fail(__('validation.choir_clip'));
                }
            }],
            'sha256' => ['required_with:sampleRate', 'string', 'regex:/^[0-9a-fA-F]{64}$/'],
            // Turnstile before a person's first song (OwnChoir::checkNeeded): optional, sent only then.
            'turnstileToken' => ['sometimes', 'nullable', 'string', 'max:4096'],
        ];
    }

    /**
     * @return list<Closure>
     */
    public function after(): array
    {
        return [GuidedClip::after(['guided' => $this->input('guided'), 'clipTemplateId' => $this->input('clipTemplateId'), 'sampleRate' => $this->input('sampleRate'), 'frames' => $this->input('frames')])];
    }
}
