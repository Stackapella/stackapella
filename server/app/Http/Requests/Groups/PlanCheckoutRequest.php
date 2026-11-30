<?php

declare(strict_types=1);

namespace App\Http\Requests\Groups;

use App\Support\Groups\ChoirPlans;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * groups.plan.checkout: Choir 25 or 60, in which currency, with the EU start-now consent.
 */
final class PlanCheckoutRequest extends FormRequest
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
            'plan' => ['required', Rule::in(ChoirPlans::PLANS)],
            'currency' => ['required', Rule::in(['usd', 'eur', 'gbp'])],
            // The EU, EEA and UK consent to start at once (billing.prices' startNowConsent), as for Plus.
            'startNowConsent' => ['nullable', 'boolean'],
        ];
    }
}
