<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Beta;

use App\Models\CourseClip;
use App\Rules\TemplatePart;
use App\Support\Templates\SongKey;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * admin.beta.singers.create: the singer, their rate, and the parts they're asked to record.
 */
final class StoreSingerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** Room for every clip in one link (Hillel: nothing in the way of asking for all of them): 115 since 2026-12-14. */
    private const MOST_CLIPS = 300;

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        // Every clip asked for that's there to record, in one read: all of them may be asked for at once.
        $asked = array_values(array_filter(array_map(static fn (mixed $clip): mixed => is_array($clip) ? ($clip['clipId'] ?? null) : null, array_slice((array) $this->input('clips'), 0, self::MOST_CLIPS)), is_string(...)));
        $slots = $asked === [] ? [] : CourseClip::query()->whereNull('retired_at')->whereIn('slot', $asked)->pluck('slot')->all();

        $rules = [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:255'],
            'note' => ['nullable', 'string', 'max:1000'],
            'expiresAt' => ['nullable', 'date', 'after:now'],
            'hourlyRateCents' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'currency' => ['nullable', 'string', 'size:3', 'alpha'],
            'parts' => ['present', 'array', 'max:100'],
            'parts.*.templateId' => ['required', 'string', 'exists:templates,slug'],
            // Half steps from the song's own key (0, or left out: the song's own).
            'parts.*.transpose' => ['nullable', 'integer', 'between:-'.SongKey::MOST.','.SongKey::MOST],
            'parts.*.minutes' => ['nullable', 'integer', 'min:1', 'max:600'],
            // Course clips by slot (a whole session's, in its order), in place of a song's part or beside one.
            'clips' => ['sometimes', 'array', 'max:'.self::MOST_CLIPS],
            'clips.*.clipId' => ['required', 'string', 'distinct', Rule::in($slots)],
            'clips.*.minutes' => ['nullable', 'integer', 'min:1', 'max:600'],
        ];

        foreach (array_keys((array) $this->input('parts')) as $i) {
            $rules["parts.{$i}.partKey"] = ['required', 'string', new TemplatePart($this->input("parts.{$i}.templateId"))];
        }

        return $rules;
    }

    /**
     * The same part of the same song twice, in the same key, is one part.
     *
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $seen = [];

                foreach ((array) $this->input('parts') as $i => $part) {
                    $pair = (is_array($part) ? ($part['templateId'] ?? '') : '').':'.(is_array($part) ? ($part['partKey'] ?? '') : '').':'.(int) (is_array($part) ? ($part['transpose'] ?? 0) : 0);

                    if (isset($seen[$pair])) {
                        $validator->errors()->add("parts.{$i}.partKey", __('validation.part_twice'));
                    }

                    $seen[$pair] = true;
                }
            },
        ];
    }
}
