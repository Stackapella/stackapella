<?php

declare(strict_types=1);

namespace App\Http\Requests\Account;

use App\Support\Stats\ReturnTails;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** account.back.create: a signed-in device starting its day, with its return's tail. */
final class CountReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $utc = now()->utc();

        return [
            // The device's own local day: within a day of ours either way (every zone is), else refused.
            'day' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$utc->copy()->subDay()->toDateString(), 'before_or_equal:'.$utc->copy()->addDay()->toDateString()],
            // Day one's furthest step on this device, or null when it kept none (it arrived before steps were kept).
            'step' => ['sometimes', 'nullable', Rule::in(ReturnTails::STEPS)],
            'how' => ['required', Rule::in(ReturnTails::HOW)],
            // A week song picked on this device (retention item 4).
            'song' => ['sometimes', 'boolean'],
            // Phone or desktop (decision 5 of docs/coming-back-plan.md): two values only.
            'form' => ['sometimes', 'nullable', Rule::in(['phone', 'desktop'])],
        ];
    }
}
