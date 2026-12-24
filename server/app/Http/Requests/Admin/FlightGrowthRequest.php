<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use App\Actions\Growth\FlightGrowth;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** admin.growth.flights: the period, today so far, 7 days (the default) or 4 weeks. */
final class FlightGrowthRequest extends FormRequest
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
        return ['period' => ['sometimes', 'nullable', Rule::in(FlightGrowth::PERIODS)]];
    }
}
