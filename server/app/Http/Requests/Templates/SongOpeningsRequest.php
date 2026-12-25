<?php

declare(strict_types=1);

namespace App\Http\Requests\Templates;

use Illuminate\Foundation\Http\FormRequest;

/**
 * templates.openings: the songs asked for, by id, with commas between; a few at a time.
 */
final class SongOpeningsRequest extends FormRequest
{
    public const MOST = 24;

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
            'songs' => ['required', 'string', 'regex:/\A[A-Za-z0-9-]{1,80}(,[A-Za-z0-9-]{1,80}){0,'.(self::MOST - 1).'}\z/'],
        ];
    }

    /**
     * @return list<string>
     */
    public function songs(): array
    {
        return array_values(array_unique(explode(',', (string) $this->validated('songs'))));
    }
}
