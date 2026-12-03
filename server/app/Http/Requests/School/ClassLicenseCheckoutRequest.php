<?php

declare(strict_types=1);

namespace App\Http\Requests\School;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * school.licenses.checkout: a class licence by card, in which currency, with the EU start-now consent.
 */
final class ClassLicenseCheckoutRequest extends FormRequest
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
            'currency' => ['required', Rule::in(['usd', 'eur', 'gbp'])],
            // The EU, EEA and UK consent to start at once (billing.prices' startNowConsent), as for Plus.
            'startNowConsent' => ['nullable', 'boolean'],
        ];
    }
}
