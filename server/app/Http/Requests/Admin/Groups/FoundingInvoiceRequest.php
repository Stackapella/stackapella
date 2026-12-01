<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Groups;

use Illuminate\Foundation\Http\FormRequest;

/**
 * admin.groups.founding.create: the founding season's invoice, sent by staff (in sudo) to a director Hillel emailed. The
 * billing contact's email, an optional PO and organisation, the billing organisation's address for Stripe Tax, the
 * currency, and a reason for the audit log.
 */
final class FoundingInvoiceRequest extends FormRequest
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
            'currency' => ['required', 'string', 'in:usd,eur,gbp'],
            'billingEmail' => ['required', 'string', 'email:strict', 'max:254'],
            'po' => ['nullable', 'string', 'max:64'],
            'organisation' => ['nullable', 'string', 'max:100'],
            'billingAddress' => ['required', 'array:country,postalCode,line1,city'],
            'billingAddress.country' => ['required', 'string', 'regex:/^[A-Z]{2}$/'],
            'billingAddress.postalCode' => ['nullable', 'string', 'max:20', 'required_if:billingAddress.country,US,CA'],
            'billingAddress.line1' => ['nullable', 'string', 'max:200'],
            'billingAddress.city' => ['nullable', 'string', 'max:100'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }

    /**
     * @return array{currency: string, billingEmail: string, po: string|null, organisation: string|null, address: array{country?: string, postal_code?: string, line1?: string, city?: string}, reason: string}
     */
    public function founding(): array
    {
        $given = (array) $this->validated('billingAddress');
        $address = [];

        foreach (['country' => 'country', 'postal_code' => 'postalCode', 'line1' => 'line1', 'city' => 'city'] as $stripe => $ours) {
            $value = $given[$ours] ?? null;

            if (is_string($value) && trim($value) !== '') {
                $address[$stripe] = trim($value);
            }
        }

        $text = fn (string $key): ?string => is_string($v = $this->validated($key)) && trim($v) !== '' ? trim($v) : null;

        return [
            'currency' => (string) $this->validated('currency'),
            'billingEmail' => (string) $this->validated('billingEmail'),
            'po' => $text('po'),
            'organisation' => $text('organisation'),
            'address' => $address,
            'reason' => (string) $this->validated('reason'),
        ];
    }
}
