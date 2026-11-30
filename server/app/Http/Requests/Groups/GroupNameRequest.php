<?php

declare(strict_types=1);

namespace App\Http\Requests\Groups;

use App\Rules\NoLinks;
use App\Rules\OneLine;
use Illuminate\Foundation\Http\FormRequest;

/**
 * groups.create: the group's name (groups.update has UpdateGroupRequest).
 */
final class GroupNameRequest extends FormRequest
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
        return ['name' => ['required', 'string', 'min:1', 'max:80', new NoLinks, new OneLine], 'adult' => ['nullable', 'boolean'],
            // Started from a set's Run this as a choir group (director path fix 3): its open songs go into the group.
            'set' => ['sometimes', 'nullable', 'string', 'max:20']];
    }
}
