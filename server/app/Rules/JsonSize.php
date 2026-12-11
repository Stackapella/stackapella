<?php

declare(strict_types=1);

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * An object the app keeps as it is (a project's or part's settings, the course's progress), at
 * most so many KB as JSON.
 */
final class JsonSize implements ValidationRule
{
    public const DEPTH = 64;

    public function __construct(private readonly int $kb) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        // Deeper than MySQL's JSON keeps (100 levels) is refused here as a 422, never a 500 at the save (the security review,
        // 2026-12-11); nothing we keep is more than a few levels deep.
        if (json_encode($value, 0, self::DEPTH) === false) {
            $fail(__('validation.json_depth', ['attribute' => $attribute]));

            return;
        }

        if (strlen((string) json_encode($value)) > $this->kb * 1024) {
            $fail(__('validation.settings_size', ['kb' => $this->kb]));
        }
    }
}
