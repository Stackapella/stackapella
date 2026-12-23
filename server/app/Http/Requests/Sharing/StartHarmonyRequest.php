<?php

declare(strict_types=1);

namespace App\Http\Requests\Sharing;

use App\Models\Harmony;
use App\Rules\NoLinks;
use App\Support\Sharing\Flight;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * harmonies.create: the numbers must describe a 16-bit WAV (a 44-byte header), mono or stereo, at
 * 8 to 48 kHz and at most 10 minutes, and each part's outline a byte per 50 ms of it.
 */
final class StartHarmonyRequest extends FormRequest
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
        [$minRate, $maxRate] = (array) config('sharing.sample_rates');
        $maxSeconds = (int) config('sharing.max_seconds');
        $rate = is_numeric($this->input('sampleRate')) ? max(1, (int) $this->input('sampleRate')) : 1;
        $frames = is_numeric($this->input('frames')) ? (int) $this->input('frames') : 0;

        // A byte per 50 ms of the mix, as base64: a part's peaks, and its pitch.
        $outline = function (string $attribute, mixed $value, Closure $fail) use ($frames, $rate): void {
            $bytes = is_string($value) ? base64_decode($value, true) : false;
            $most = (int) ceil($frames / $rate * 20) + 40;

            if ($bytes === false || strlen($bytes) > $most) {
                $fail(__('validation.track_peaks'));
            }
        };

        return [
            'changeId' => ['required', 'uuid'],
            // "Update that link": the id of their own live share of this project to give this mix (2026-11-23).
            'replaces' => ['sometimes', 'nullable', 'string', 'max:32'],
            'projectId' => ['required', 'uuid'],
            'partId' => ['nullable', 'uuid'],
            'title' => ['nullable', 'string', 'max:120', new NoLinks],
            'visibility' => ['required', 'string', 'in:'.Harmony::PRIVATE.','.Harmony::UNLISTED],
            'sampleRate' => ['required', 'integer', "between:{$minRate},{$maxRate}"],
            'channels' => ['required', 'integer', 'in:1,2'],
            'frames' => ['required', 'integer', 'min:1', function (string $attribute, mixed $value, Closure $fail) use ($maxSeconds, $rate): void {
                if (is_numeric($value) && (int) $value > $maxSeconds * $rate) {
                    $fail(__('validation.harmony_length', ['minutes' => intdiv($maxSeconds, 60)]));
                }
            }],
            'bytes' => ['required', 'integer', function (string $attribute, mixed $value, Closure $fail) use ($frames): void {
                if (! is_numeric($value) || ! is_numeric($this->input('channels')) || (int) $value !== $frames * (int) $this->input('channels') * 2 + 44) {
                    $fail(__('validation.harmony_size'));
                }
            }],
            'sha256' => ['required', 'string', 'regex:/^[0-9a-fA-F]{64}$/'],
            'beatZeroSeconds' => ['nullable', 'numeric', 'between:0,60'],
            // A flight of Fly the Song (App\Support\Sharing\Flight): its lengths are checked before anything in it is read.
            'flight' => ['sometimes', 'nullable', 'array:v,land,octave,shift,open,part,fork,from,line,rings,forks,moment'],
            'flight.v' => ['required_with:flight', 'integer', Rule::in(Flight::VERSIONS)],
            'flight.land' => ['required_with:flight', 'integer', 'between:0,'.Flight::MOST_LAND],
            'flight.octave' => ['required_with:flight', 'integer', 'in:-24,-12,0,12,24'],
            'flight.shift' => ['required_with:flight', 'integer', 'between:-24,24'],
            'flight.open' => ['nullable', 'numeric', 'between:'.Flight::CLOSEST.','.Flight::WIDEST],
            'flight.part' => ['required_with:flight', 'string', 'max:40'],
            'flight.fork' => ['nullable', 'string', 'max:40'],
            'flight.from' => ['required_with:flight', 'numeric', 'between:-30,30'],
            'flight.line' => ['bail', 'required_with:flight', 'string', 'max:'.Flight::MOST_LINE, function (string $attribute, mixed $value, Closure $fail): void {
                if (! Flight::isLine((string) $value)) {
                    $fail(__('validation.track_peaks'));
                }
            }],
            'flight.rings' => ['bail', 'required_with:flight', 'string', 'max:'.Flight::MOST_RINGS, 'regex:'.Flight::RINGS],
            'flight.forks' => ['bail', 'nullable', 'string', 'max:'.Flight::MOST_RINGS, 'regex:'.Flight::RINGS],
            // The rare moment it had, for the link's picture: one the game doesn't have is left out (Flight::kept), never a reason not to share.
            'flight.moment' => ['nullable', 'string', 'max:40'],
            'guides' => ['nullable', 'array', 'max:16'],
            // Hear yourself as a choir: the sharer's own AI parts in the mix (ownChoir.show's parts[].id), credited as AI.
            'choirParts' => ['nullable', 'array', 'max:16'],
            // Their own real voice in the mix (2026-11-23): their lead take, their original clip.
            'realVoice' => ['sometimes', 'nullable', 'array', 'max:2'],
            'realVoice.*' => ['string', 'in:take,clip'],
            'choirParts.*' => ['string', 'max:32'],
            // Open parts (N5): a fill of someone's harmony, and the part it sings.
            'parentId' => ['nullable', 'string', 'size:12', 'required_with:fillPart'],
            'fillPart' => ['nullable', 'string', 'max:40', 'required_with:parentId'],
            'guides.*' => ['string', 'max:32'],
            'tracks' => ['required', 'array', 'min:1', 'max:12'],
            'tracks.*' => ['required', 'array:name,color,peaks,kind,contour,partId'],
            // A voice unless it's an instrument (the credits say "played by").
            'tracks.*.kind' => ['sometimes', 'string', 'in:voice,instrument'],
            'tracks.*.name' => ['required', 'string', 'min:1', 'max:60'],
            'tracks.*.color' => ['required', 'string', 'regex:/^#[0-9a-f]{6}$/'],
            // Which of the project's parts it is, for the grid video's tile (who sang it, "AI voice"); one it doesn't have is ignored.
            'tracks.*.partId' => ['sometimes', 'nullable', 'uuid'],
            'tracks.*.peaks' => ['required', 'string', $outline],
            // Its pitch, a byte per 50 ms too (App\Support\Sharing\Contour), for the grid video.
            'tracks.*.contour' => ['sometimes', 'nullable', 'string', $outline],
        ];
    }
}
