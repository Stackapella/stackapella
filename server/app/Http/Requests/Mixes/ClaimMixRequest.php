<?php

declare(strict_types=1);

namespace App\Http\Requests\Mixes;

use Illuminate\Foundation\Http\FormRequest;

/**
 * mixes.claim: the own song (its device UUID, synced or not) whose mix they're downloading.
 */
final class ClaimMixRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'projectId' => ['required', 'string', 'uuid'],
        ];
    }
}
