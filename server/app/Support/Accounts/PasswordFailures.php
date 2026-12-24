<?php

declare(strict_types=1);

namespace App\Support\Accounts;

use App\Exceptions\Refusal;
use App\Support\Trust\IpHash;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Wrong passwords (docs/trust-and-safety-plan.md, "Accounts and admin, hardened"), counted twice:
 * per address and network, 10 in 15 minutes, then that network waits; and per address whatever
 * the network, 50 in an hour, so guessing from many networks still stops. One network can't keep
 * the owner out by failing on purpose (docs/security-review.md): the owner's own network has its
 * own count. Counted the same for an address with no account, so the wait never tells whether one
 * exists. A try is counted before its password is checked, so of many sent at the same moment no
 * more than the limit are answered (each counted: AtomicRateLimiter); the right one is given back.
 * Signing in and re-entering the password share it.
 */
final class PasswordFailures
{
    public const MAX = 10;

    public const MINUTES = 15;

    /** Wrong passwords for one address from every network together, in an hour. */
    public const MAX_EVERYWHERE = 50;

    /** Count a try, before its password is checked; past a limit it's refused, whatever the password. */
    public function count(string $email, ?string $ip): void
    {
        $limits = [[self::networkKey($email, $ip), self::MAX, self::MINUTES * 60], [self::addressKey($email), self::MAX_EVERYWHERE, 3600]];

        foreach ($limits as [$key, $max]) {
            if (RateLimiter::tooManyAttempts($key, $max)) {
                self::refuse($key);
            }
        }

        // The network first: a try past its limit never reaches the address's own count, so a burst from one network can't
        // use up everyone's.
        foreach ($limits as [$key, $max, $seconds]) {
            if (RateLimiter::hit($key, $seconds) > $max) {
                self::refuse($key);
            }
        }
    }

    /** The password was right: its try, counted before anyone knew, is given back. */
    public function right(string $email, ?string $ip): void
    {
        RateLimiter::decrement(self::networkKey($email, $ip), self::MINUTES * 60);
        RateLimiter::decrement(self::addressKey($email), 3600);
    }

    /** Signed in: this network's count starts again (other networks' stay). */
    public function clear(string $email, ?string $ip): void
    {
        RateLimiter::clear(self::networkKey($email, $ip));
    }

    /** A new password set from the inbox: the count across networks starts again. */
    public function clearEverywhere(string $email): void
    {
        RateLimiter::clear(self::addressKey($email));
    }

    private static function refuse(string $key): never
    {
        $wait = max(1, RateLimiter::availableIn($key));

        throw new Refusal(429, 'rate_limited', ['retryAfter' => $wait], ['Retry-After' => (string) $wait]);
    }

    private static function networkKey(string $email, ?string $ip): string
    {
        return self::addressKey($email).':'.IpHash::of((string) $ip);
    }

    private static function addressKey(string $email): string
    {
        return 'password-failures:'.IpHash::email($email);
    }
}
