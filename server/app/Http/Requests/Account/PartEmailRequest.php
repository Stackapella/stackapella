<?php

declare(strict_types=1);

namespace App\Http\Requests\Account;

use App\Models\Template;
use App\Support\FirstSong\PartEmails;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/**
 * account.partEmail.create (the tap) and .update (a part sung). Only the tap needs a song we may name in an email: a
 * part sung of any other is simply not the one they tapped for.
 */
final class PartEmailRequest extends FormRequest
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
        $ours = static function (string $attribute, mixed $value, Closure $fail): void {
            if ($value !== PartEmails::FIRST && Template::query()->listed()->where('slug', $value)->doesntExist()) {
                $fail('validation.exists')->translate();
            }
        };

        return [
            'song' => ['bail', 'required', 'string', 'max:80', ...($this->isMethod('POST') ? [$ours] : [])],
            'sung' => ['required', 'integer', 'between:1,20'],
            'next' => ['nullable', 'string', 'max:40'],
        ];
    }

    public function song(): string
    {
        return (string) $this->validated('song');
    }

    public function sung(): int
    {
        return (int) $this->validated('sung');
    }

    public function next(): ?string
    {
        $next = $this->validated('next');

        return is_string($next) && $next !== '' ? $next : null;
    }
}
