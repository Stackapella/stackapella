<?php

declare(strict_types=1);

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

/**
 * An email address (resend the verification, forgot the password).
 */
final class EmailRequest extends FormRequest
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
            // An app's own secret for its sign-up (the web's is a cookie): SignUpBrowser.
            'signupKey' => ['sometimes', 'nullable', 'string', 'min:20', 'max:128'],
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'turnstileToken' => ['nullable', 'string', 'max:4000'],
            // The free course's lessons this device finished with a star, for auth.verification.resend only (forgot ignores it):
            // the verification mail names the next one (frontend's Spanish walk, 2026-11-12).
            // A path in the app to open once verified, for auth.verification.resend only (the lesson the sign-up came from): IntendedUrl::app checks it when the
            // link is made, so anything else becomes /.
            'intended' => ['sometimes', 'nullable', 'string', 'max:8000'],
            'doneLessons' => ['sometimes', 'array', 'max:200'],
            'doneLessons.*' => ['string', 'max:80', 'regex:/^[A-Za-z0-9-]+$/'],
        ];
    }
}
