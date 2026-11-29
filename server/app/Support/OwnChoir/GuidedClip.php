<?php

declare(strict_types=1);

namespace App\Support\OwnChoir;

use App\Support\Flags;
use Closure;
use Illuminate\Validation\Validator;

/**
 * Guided capture's request rules (the guided_capture switch, Hillel 2026-11-28), shared by a new song's clip and an
 * invite's: `guided: { version: 1, notes: [6 rising MIDI pitches] }` with clipTemplateId voice-capture-guided, no
 * transpose, and a clip of about 21 seconds (the held notes, timed by the server's labels).
 */
final class GuidedClip
{
    public const FLAG = 'guided_capture';

    /**
     * @return array<string, list<mixed>>
     */
    public static function rules(): array
    {
        return [
            'guided' => ['sometimes', 'nullable', 'array:version,notes', 'prohibits:clipTranspose'],
            'guided.version' => ['required_with:guided', 'integer', 'in:1'],
            'guided.notes' => ['required_with:guided', 'array', 'list', 'size:'.ClipTune::GUIDED_NOTES],
            'guided.notes.*' => ['integer', 'between:36,84'],
        ];
    }

    /**
     * The checks across fields: the switch, the notes rising by 1 to 12 semitones, its clip tune, and the clip's length.
     *
     * @param  array<string, mixed>  $input
     * @return Closure(Validator): void
     */
    public static function after(array $input): Closure
    {
        return static function (Validator $validator) use ($input): void {
            $guided = $input['guided'] ?? null;

            if (! is_array($guided)) {
                if (($input['clipTemplateId'] ?? null) === ClipTune::GUIDED) {
                    $validator->errors()->add('guided', __('validation.required', ['attribute' => 'guided']));
                }

                return;
            }

            if (! app(Flags::class)->on(self::FLAG)) {
                $validator->errors()->add('guided', __('validation.prohibited', ['attribute' => 'guided']));

                return;
            }

            if (($input['clipTemplateId'] ?? null) !== ClipTune::GUIDED) {
                $validator->errors()->add('clipTemplateId', __('validation.in', ['attribute' => 'clipTemplateId']));
            }

            $notes = array_values((array) ($guided['notes'] ?? []));

            for ($i = 1; $i < count($notes); $i++) {
                $step = is_int($notes[$i]) && is_int($notes[$i - 1]) ? $notes[$i] - $notes[$i - 1] : 0;

                if ($step < 1 || $step > 12) {
                    $validator->errors()->add('guided.notes', __('validation.choir_guided_notes'));

                    break;
                }
            }

            $rate = $input['sampleRate'] ?? null;
            $frames = $input['frames'] ?? null;
            $seconds = is_int($rate) && $rate > 0 && is_int($frames) ? $frames / $rate : null;

            if ($seconds !== null && ($seconds < ClipTune::guidedSeconds() - 1.0 || $seconds > ClipTune::guidedSeconds() + 1.5)) {
                $validator->errors()->add('frames', __('validation.choir_clip'));
            }
        };
    }
}
