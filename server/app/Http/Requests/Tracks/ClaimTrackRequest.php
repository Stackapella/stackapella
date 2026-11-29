<?php

declare(strict_types=1);

namespace App\Http\Requests\Tracks;

use Illuminate\Foundation\Http\FormRequest;

/**
 * tracks.claim: the library song whose practice tracks they're taking.
 */
final class ClaimTrackRequest extends FormRequest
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
            'templateId' => ['required', 'string', 'regex:/^[a-z0-9-]{1,80}$/'],
        ];
    }
}
