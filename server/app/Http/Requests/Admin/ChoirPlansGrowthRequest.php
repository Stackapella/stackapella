<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/** admin.growth.choirPlans: the report day to read (YYYY-MM-DD, at most yesterday); yesterday by default, as the digest. */
final class ChoirPlansGrowthRequest extends FormRequest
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
        return ['day' => ['sometimes', 'nullable', 'date_format:Y-m-d']];
    }
}
