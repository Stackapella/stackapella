<?php

declare(strict_types=1);

namespace App\Http\Requests\Sets;

use App\Support\Sets\SetSongs;
use Illuminate\Foundation\Http\FormRequest;

/**
 * sets.show: `?locale=` picks the language of the pages it links to.
 */
final class ShowSetRequest extends FormRequest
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
            'locale' => ['sometimes', 'string', 'in:'.implode(',', SetSongs::LOCALES)],
            // The app reading a set for Start a group's sheet: not an opening, so not counted.
            'for' => ['sometimes', 'string', 'in:group'],
        ];
    }
}
