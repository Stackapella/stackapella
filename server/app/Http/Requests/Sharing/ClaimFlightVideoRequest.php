<?php

declare(strict_types=1);

namespace App\Http\Requests\Sharing;

use Illuminate\Foundation\Http\FormRequest;

/**
 * flightVideos.claim: the take (its device UUID, synced or not) whose flight was made into a video.
 */
final class ClaimFlightVideoRequest extends FormRequest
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
            'takeId' => ['required', 'string', 'uuid'],
        ];
    }
}
