<?php

declare(strict_types=1);

namespace App\Support\Cache;

use Illuminate\Cache\DatabaseStore;
use Illuminate\Cache\RateLimiter;

/**
 * Laravel's rate limiter, which every limit of ours counts with (the routes' throttles, PasswordFailures, AddressLimits),
 * without a write that loses counts. Its own increment() ends by writing the first count back as 1, unless this request made
 * the row; of several first tries at once, one can do that after the others were counted, and theirs are gone: 8 wrong
 * passwords at once were kept as 1 in a third of the tries (2026-12-24, on this store). In the database cache the row is only
 * ever made with its end already on it, so that write is never needed. Another store keeps Laravel's way: Redis can make
 * the count anew without an end, which is what the write is for.
 */
final class AtomicRateLimiter extends RateLimiter
{
    /**
     * @param  string  $key
     * @param  \DateTimeInterface|\DateInterval|int  $decaySeconds
     * @param  int  $amount
     */
    public function increment($key, $decaySeconds = 60, $amount = 1): int
    {
        if (! $this->cache->getStore() instanceof DatabaseStore) {
            return (int) parent::increment($key, $decaySeconds, $amount);
        }

        $key = $this->cleanRateLimiterKey($key);
        $this->cache->add($key.':timer', $this->availableAt($decaySeconds), $decaySeconds);
        $this->cache->add($key, 0, $decaySeconds);

        return (int) $this->cache->increment($key, $amount);
    }
}
