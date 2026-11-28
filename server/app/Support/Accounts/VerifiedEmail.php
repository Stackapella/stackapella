<?php

declare(strict_types=1);

namespace App\Support\Accounts;

use App\Models\User;

/**
 * A verification link used: the account, and the path in the app its sign-up (or resend) asked to open next (`/` when
 * none was kept).
 */
final readonly class VerifiedEmail
{
    public function __construct(public User $user, public string $intended) {}
}
