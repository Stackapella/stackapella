<?php

declare(strict_types=1);

namespace App\Http\Requests\Sets;

use App\Support\Sets\SetSongs;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * sets.create: up to 20 songs, each whole or one part, no song and part twice. Which songs a set may hold is CreateSet's
 * (the songs open where the requester is). `locale` only picks the URLs' language.
 */
final class CreateSetRequest extends FormRequest
{
    public const MAX_ITEMS = 20;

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
            'items' => ['required', 'array', 'list', 'min:1', 'max:'.self::MAX_ITEMS],
            'items.*' => ['required', 'array:song,part'],
            'items.*.song' => ['required', 'string', 'regex:/^[a-z0-9-]{1,80}$/'],
            'items.*.part' => ['present', 'nullable', 'string', 'regex:/^[a-z0-9-]{1,40}$/'],
            'locale' => ['sometimes', 'string', 'in:'.implode(',', SetSongs::LOCALES)],
            // The picker's page's ?ref= (part-page-set from a part page's line): set_made's source, never stored.
            'ref' => ['sometimes', 'nullable', 'string', 'regex:/^[a-z0-9-]{1,40}$/'],
        ];
    }

    /**
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $seen = [];

            foreach ((array) $this->input('items', []) as $i => $item) {
                $key = is_array($item) ? ((string) ($item['song'] ?? '')).'|'.((string) ($item['part'] ?? '')) : '';

                if (isset($seen[$key])) {
                    $validator->errors()->add("items.{$i}", __('validation.distinct', ['attribute' => 'items.'.$i]));
                }
                $seen[$key] = true;
            }
        }];
    }
}
