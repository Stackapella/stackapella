<?php

declare(strict_types=1);

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

/**
 * The six digits from the sign-up email, spaces allowed ("123 456"). Nothing else is taken: which sign-up it's for is the
 * browser's own secret (SignUpBrowser).
 */
final class VerifyCodeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $code = $this->input('code');

        if (is_string($code) && strlen($code) <= 40) {
            $this->merge(['code' => preg_replace('/[\s-]+/', '', $code)]);
        }
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'regex:/\A[0-9]{6}\z/'],
        ];
    }
}
