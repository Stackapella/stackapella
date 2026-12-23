<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use App\Rules\JsonSize;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/**
 * takes.create: the numbers must describe a 16-bit mono WAV (a 44-byte header), at most 10
 * minutes, at 8 to 192 kHz.
 */
final class StartTakeRequest extends FormRequest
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
        $maxSeconds = (int) config('usage.take_max_seconds');

        return [
            'id' => ['required', 'uuid'],
            'partId' => ['required', 'uuid'],
            'sampleRate' => ['required', 'integer', 'between:8000,192000'],
            'frames' => ['required', 'integer', 'min:1', function (string $attribute, mixed $value, Closure $fail) use ($maxSeconds): void {
                if (is_numeric($value) && is_numeric($this->input('sampleRate')) && (int) $value > $maxSeconds * (int) $this->input('sampleRate')) {
                    $fail(__('validation.max.numeric', ['attribute' => $attribute, 'max' => $maxSeconds * (int) $this->input('sampleRate')]));
                }
            }],
            'offsetFrames' => ['required', 'integer', 'between:-100000000,100000000'],
            'bytes' => ['required', 'integer', function (string $attribute, mixed $value, Closure $fail): void {
                if (! is_numeric($value) || ! is_numeric($this->input('frames')) || (int) $value !== (int) $this->input('frames') * 2 + 44) {
                    $fail(__('validation.take_size'));
                }
            }],
            'sha256' => ['required', 'string', 'regex:/^[0-9a-fA-F]{64}$/'],
            'scores' => ['nullable', 'array', new JsonSize(16)],
            // Recorded while playing guitar or ukulele (Play along): no stars for it, so its scores aren't kept.
            'played' => ['sometimes', 'boolean'],
            // Where it was sung: flown in Fly the Song (docs/kite-game-plan.md, "Flight as a take"); absent is Sing.
            'source' => ['sometimes', 'nullable', 'in:sing,flight'],
            // Which layer of one flight sung over another it is (PartLimit::ensureMayLayer), read for a flight alone and never kept.
            'layer' => ['sometimes', 'nullable', 'integer', 'between:1,4'],
        ];
    }
}
