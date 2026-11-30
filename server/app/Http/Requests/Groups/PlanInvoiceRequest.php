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
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'plan' => ['required', Rule::in(ChoirPlans::PLANS)],
            'currency' => ['required', Rule::in(['usd', 'eur', 'gbp'])],
            'po' => ['nullable', 'string', 'max:64'],
            'billingEmail' => ['required', 'string', 'email:strict', 'max:254'],
            'startNowConsent' => ['nullable', 'boolean'],
        ];
    }
}
