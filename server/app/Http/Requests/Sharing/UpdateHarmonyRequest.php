<?php

declare(strict_types=1);

namespace App\Http\Requests\Sharing;

use App\Models\Harmony;
use App\Rules\NoLinks;
use App\Rules\OneLine;
use Illuminate\Foundation\Http\FormRequest;

/**
 * harmonies.update: a new title, the name shown on it, or who can hear it.
 */
final class UpdateHarmonyRequest extends FormRequest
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
            'title' => ['sometimes', 'nullable', 'string', 'max:120', new NoLinks],
            // The name shown on this share: the rules of an account's name, and empty is the account's.
            'sungBy' => ['sometimes', 'nullable', 'string', 'max:80', new NoLinks, new OneLine],
            'visibility' => ['sometimes', 'string', 'in:'.Harmony::PRIVATE.','.Harmony::UNLISTED],
            'mayFeature' => ['sometimes', 'boolean'],
            'inGallery' => ['sometimes', 'boolean'],
            // The gallery (N1): "Do you have the right to share this song?", and comments off.
            'rightsConfirmed' => ['sometimes', 'boolean'],
            'commentsOff' => ['sometimes', 'boolean'],
            // Open parts (N5): the fill featured on its page, or none.
            'featuredFillId' => ['sometimes', 'nullable', 'string', 'size:12'],
        ];
    }
}
