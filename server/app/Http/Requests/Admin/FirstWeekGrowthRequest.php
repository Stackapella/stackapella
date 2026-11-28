<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/** admin.growth.firstWeek: the period, 14 or 28 days (14 by default, the read's own). */
final class FirstWeekGrowthRequest extends FormRequest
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
        return ['period' => ['sometimes', 'nullable', 'in:14d,28d']];
    }
}
