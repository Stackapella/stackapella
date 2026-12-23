<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

/**
 * takes.delete: `everywhere` when the recording itself is to go (a flight deleted), not only out of the part's kept takes.
 */
final class DeleteTakeRequest extends FormRequest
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
            'everywhere' => ['sometimes', 'boolean'],
        ];
    }
}
