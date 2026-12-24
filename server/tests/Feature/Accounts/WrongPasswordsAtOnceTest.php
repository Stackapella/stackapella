<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Support\Accounts\PasswordFailures;
use App\Support\Trust\IpHash;
use Illuminate\Cache\DatabaseStore;
use Illuminate\Cache\RateLimiter;
use Illuminate\Cache\Repository;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/**
 * Passwords tried at the same moment are each counted, before they're checked (PasswordFailures, AtomicRateLimiter): no more
 * of them than the limit are answered, and Laravel's own limiter may write the count back to 1. Real processes, each with its own database connection, so nothing here is in a transaction.
 */
final class WrongPasswordsAtOnceTest extends TestCase
{
    use RefreshDatabase;

    /** More than the ten a network gets, so some of each burst have to be refused. */
    private const REQUESTS = 14;

    private const ADDRESSES = 40;

    private const IP = '203.0.113.7';

    /** @var list<string> */
    protected array $connectionsToTransact = [];

    protected function tearDown(): void
    {
        Cache::store('database')->flush();

        parent::tearDown();
    }

    public function test_of_a_burst_no_more_than_the_limit_are_answered_and_one_network_cant_use_up_everyones(): void
    {
        $running = [];

        for ($i = 0; $i < self::REQUESTS; $i++) {
            $go = new InputStream;
            $process = new Process([PHP_BINARY, base_path('tests/Support/wrong-passwords.php'), (string) self::ADDRESSES, self::IP], base_path(), ['DB_DATABASE' => (string) config('database.connections.mysql.database')], $go, 60);
            $process->start();
            $running[] = [$process, $go];
        }

        foreach ($running as [$process]) {
            $process->waitUntil(static fn (string $type, string $output): bool => str_contains($output, 'ready'));
        }

        $start = sprintf("%.4F\n", microtime(true) + 0.5);

        foreach ($running as [, $go]) {
            $go->write($start);
            $go->close();
        }

        // All asked in turn until they're done: a process gets its input only while it's asked, so waiting for the first alone
        // would let them go one after another.
        do {
            usleep(1000);
            $busy = array_filter($running, static fn (array $one): bool => $one[0]->isRunning());
        } while ($busy !== []);

        foreach ($running as [$process]) {
            $this->assertSame(0, $process->wait(), $process->getErrorOutput().$process->getOutput());
        }

        $answered = array_fill(0, self::ADDRESSES, 0);

        foreach ($running as [$process]) {
            preg_match_all('/^answered (\d+)$/m', $process->getOutput(), $found);

            foreach ($found[1] as $address) {
                $answered[(int) $address]++;
            }
        }

        $this->assertSame([PasswordFailures::MAX => self::ADDRESSES], array_count_values($answered));

        $counts = [];

        for ($i = 0; $i < self::ADDRESSES; $i++) {
            $key = 'password-failures:'.IpHash::email("at-once-{$i}@example.com");
            $counts[] = (int) app(RateLimiter::class)->attempts($key);
        }

        $this->assertSame([PasswordFailures::MAX => self::ADDRESSES], array_count_values($counts));
    }

    /** The same, its worst moment made to happen: ours is counted first, and others before we've finished. */
    public function test_a_first_count_never_writes_over_the_ones_after_it(): void
    {
        $store = new class(DB::connection(), (string) config('cache.stores.database.table')) extends DatabaseStore
        {
            public function increment($key, $value = 1): int|false
            {
                $ours = parent::increment($key, $value);
                parent::increment($key, $value);
                parent::increment($key, $value);

                return $ours;
            }
        };
        $class = app(RateLimiter::class)::class;
        $limiter = new $class(new Repository($store));
        // Another request made the row a moment before.
        $store->add('at-once', 0, 60);

        $this->assertSame(1, $limiter->hit('at-once', 60));
        $this->assertSame(3, (int) $limiter->attempts('at-once'));
    }

    public function test_the_wait_is_as_long_as_it_was(): void
    {
        $this->freezeSecond();
        $failures = app(PasswordFailures::class);

        for ($i = 0; $i < PasswordFailures::MAX; $i++) {
            $failures->count('wait@example.com', self::IP);
        }

        $key = 'password-failures:'.IpHash::email('wait@example.com');
        $limiter = app(RateLimiter::class);
        $this->assertTrue($limiter->tooManyAttempts($key.':'.IpHash::of(self::IP), PasswordFailures::MAX));
        $this->assertSame([PasswordFailures::MINUTES * 60, 3600], [$limiter->availableIn($key.':'.IpHash::of(self::IP)), $limiter->availableIn($key)]);

        $this->travel(PasswordFailures::MINUTES * 60 + 1)->seconds();
        $failures->count('wait@example.com', self::IP);
        $this->assertFalse($limiter->tooManyAttempts($key.':'.IpHash::of(self::IP), PasswordFailures::MAX));
    }
}
