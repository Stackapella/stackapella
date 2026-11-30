<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Groups;

use Illuminate\Foundation\Http\FormRequest;

/**
 * admin.groups.plan.update: a larger choir's plan or the founding season's, set by hand with its singers and its end,
 * or none (back to the trial or a paid plan); always with a reason.
 */
final class AdminPlanRequest extends FormRequest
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
            'plan' => ['required', 'string', 'in:larger,founding,none'],
            'limit' => ['required_if:plan,larger', 'nullable', 'integer', 'min:1', 'max:1000'],
            'until' => ['required_if:plan,founding', 'nullable', 'date', 'after:now'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }
}
