<?php

declare(strict_types=1);

namespace App\Support\Accounts;

use Illuminate\Support\Facades\Cache;

/**
 * The six digits in the sign-up email (docs/sign-up-code-plan.md), for typing where the person already is: a link opens in
 * another browser from inside Facebook or Instagram, and what they sang is kept in the first. Worked out from the link's
 * stored hash and the app's key, so nothing new is kept and the database alone doesn't give it. It's nothing without the
 * secret cookie of the browser that signed up (SignUpBrowser), and never logged, audited or reported.
 *
 * Tries are counted twice, each before the code is looked at (the count is atomic, so a burst can't slip past it):
 * - on the code itself: after five it never works again, whatever else is asked;
 * - on the browser: what the person is told. Counted whether or not there is any code (an address that has an account gets
 *   none), so the answers are the same either way. "Send it again" starts this one over, never the first.
 */
final class SignUpCode
{
    public const TRIES = 5;

    /** Longer than any code lives (a day) and as long as the cookie, so waiting never gives more tries. */
    private const SECONDS = 60 * 60 * 48;

    /** The code of the link whose hash this is. */
    public static function of(string $tokenHash): string
    {
        // 60 of the 256 bits: over a million values the remainder's lean is nothing.
        $number = hexdec(substr(hash_hmac('sha256', 'sign-up-code|'.$tokenHash, (string) config('app.key')), 0, 15));

        return str_pad((string) ($number % 1_000_000), 6, '0', STR_PAD_LEFT);
    }

    /** Counts a try against a code (null: there is none, and the same work is done), and answers which one it was. */
    public static function tryCode(?int $id, string $browserHash): int
    {
        return self::count($id !== null ? "sign-up-code:{$id}" : "sign-up-code:none:{$browserHash}");
    }

    /** Counts a try from a browser, and answers which one it was. */
    public static function tryBrowser(string $browserHash): int
    {
        return self::count(self::browserKey($browserHash));
    }

    /** "Send it again": the browser's count starts over. An old code's own count doesn't. */
    public static function startOver(string $browserHash): void
    {
        Cache::forget(self::browserKey($browserHash));
    }

    /**
     * One more, as one atomic step. Not RateLimiter::hit(): of several first tries at once, one of them may write the count
     * back to 1 after the others were counted, which is more tries. A count that can't be read is past the last one.
     */
    private static function count(string $key): int
    {
        Cache::add($key, 0, self::SECONDS);
        $count = Cache::increment($key);

        return is_int($count) && $count > 0 ? $count : self::TRIES + 1;
    }

    private static function browserKey(string $browserHash): string
    {
        return "sign-up-code:browser:{$browserHash}";
    }
}
