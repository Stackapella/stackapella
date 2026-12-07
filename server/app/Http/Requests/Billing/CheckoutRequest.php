<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * billing.checkout.
 */
final class CheckoutRequest extends FormRequest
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
            'interval' => ['required', Rule::in(['month', 'year'])],
            'currency' => ['required', Rule::in(['usd', 'eur', 'gbp'])],
            // Optional since the app stopped asking for a trial (2026-11-21): an older app still sends it.
            'trial' => ['sometimes', 'boolean'],
            // Any at all: one we don't know is `other` (StartCheckout), never a 422 for an older or newer app.
            'moment' => ['nullable'],
            // The EU, EEA and UK consent to start at once (billing.prices' startNowConsent).
            'startNowConsent' => ['nullable', 'boolean'],
        ];
    }
}
