<?php

declare(strict_types=1);

namespace App\Http\Requests\Groups;

use App\Support\Groups\ChoirPlans;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * groups.plan.invoice: the plan, the currency, a purchase order number (optional) and where the invoice goes.
 */
final class PlanInvoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        $country = (string) __('validation.billing_country');
        $postal = (string) __('validation.billing_postal_code');

        return [
            'billingAddress.required' => $country, 'billingAddress.array' => $country,
            'billingAddress.country.required' => $country, 'billingAddress.country.string' => $country, 'billingAddress.country.regex' => $country,
            'billingAddress.postalCode.required_if' => $postal, 'billingAddress.postalCode.string' => $postal, 'billingAddress.postalCode.max' => $postal,
        ];
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'plan' => ['required', Rule::in(ChoirPlans::PLANS)],
            'currency' => ['required', Rule::in(['usd', 'eur', 'gbp'])],
            'po' => ['nullable', 'string', 'max:64'],
            'billingEmail' => ['required', 'string', 'email:strict', 'max:254'],
            // The billing organisation's address, for Stripe Tax (Hillel's pick A, 2026-11-30): a country always, a postal
            // code where Stripe Tax needs one (the US and Canada), a street and city if they want them on the invoice.
            'billingAddress' => ['required', 'array:country,postalCode,line1,city'],
            'billingAddress.country' => ['required', 'string', 'regex:/^[A-Z]{2}$/'],
            'billingAddress.postalCode' => ['nullable', 'string', 'max:20', 'required_if:billingAddress.country,US,CA'],
            'billingAddress.line1' => ['nullable', 'string', 'max:200'],
            'billingAddress.city' => ['nullable', 'string', 'max:100'],
            // The organisation billed (the choir, church or school), printed on the invoice and named in our email; optional.
            'organisation' => ['nullable', 'string', 'max:100'],
            'startNowConsent' => ['nullable', 'boolean'],
        ];
    }

    /**
     * The billing address in Stripe's shape, only the parts given.
     *
     * @return array{country?: string, postal_code?: string, line1?: string, city?: string}
     */
    public function address(): array
    {
        $given = (array) $this->validated('billingAddress');
        $address = [];

        foreach (['country' => 'country', 'postal_code' => 'postalCode', 'line1' => 'line1', 'city' => 'city'] as $stripe => $ours) {
            $value = $given[$ours] ?? null;

            if (is_string($value) && trim($value) !== '') {
                $address[$stripe] = trim($value);
            }
        }

        return $address;
    }
}
