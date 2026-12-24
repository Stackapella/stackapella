<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Models\EmailToken;
use App\Models\User;
use App\Support\Accounts\EmailTokens;
use App\Support\Accounts\SignUpCode;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/**
 * The code's five tries and its one use hold when many requests come at the same moment: real processes, each with its own
 * database connection. So nothing here is in a transaction, and what it writes is taken out after.
 */
final class SignUpCodeRaceTest extends TestCase
{
    use RefreshDatabase;

    private const TABS = 8;

    /** @var list<string> */
    protected array $connectionsToTransact = [];

    private const BROWSER = 'a-browser-of-its-own';

    protected function tearDown(): void
    {
        User::query()->where('email', 'race@example.com')->get()->each(fn (User $user) => $user->delete());
        Cache::store('database')->flush();

        parent::tearDown();
    }

    private function code(): string
    {
        $user = User::factory()->create(['email' => 'race@example.com', 'email_verified_at' => null]);

        return SignUpCode::of(hash('sha256', app(EmailTokens::class)->issue($user, EmailToken::VERIFY, 'race@example.com', 24, browserHash: self::BROWSER)));
    }

    /**
     * What each tab was told, all of them let go at once.
     *
     * @param  list<list<string>>  $tabs  the codes each one types
     * @return array<string, int> how many of each answer
     */
    private function atOnce(array $tabs): array
    {
        $running = [];

        foreach ($tabs as $codes) {
            $go = new InputStream;
            $process = new Process([PHP_BINARY, base_path('tests/Support/type-sign-up-codes.php'), self::BROWSER, ...$codes], base_path(), ['DB_DATABASE' => (string) config('database.connections.mysql.database')], $go, 60);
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

        $told = [];

        foreach ($running as [$process]) {
            $this->assertSame(0, $process->wait(), $process->getErrorOutput().$process->getOutput());
            array_push($told, ...array_slice(explode("\n", trim($process->getOutput())), 1));
        }

        $counts = array_count_values($told);
        ksort($counts);

        return $counts;
    }

    public function test_many_tabs_guessing_at_once_have_five_tries_between_them(): void
    {
        $code = $this->code();
        $wrong = static fn (int $by): string => str_pad((string) (((int) $code + $by) % 1_000_000), 6, '0', STR_PAD_LEFT);

        // Four wrong and the fifth, wrong too, ends it, however many come: 24 here.
        $told = $this->atOnce(array_map(static fn (int $tab): array => [$wrong($tab * 3 + 1), $wrong($tab * 3 + 2), $wrong($tab * 3 + 3)], range(0, self::TABS - 1)));
        $this->assertSame(['code_ended' => self::TABS * 3 - 4, 'code_wrong' => 4], $told);

        // And the right one after is no better, even with the browser's own count started over.
        SignUpCode::startOver(self::BROWSER);
        $this->assertSame(['code_wrong' => 1], $this->atOnce([[$code]]));
        $this->assertNull(User::query()->where('email', 'race@example.com')->value('email_verified_at'));
    }

    public function test_the_right_code_from_many_tabs_at_once_is_used_once(): void
    {
        $code = $this->code();
        $told = $this->atOnce(array_fill(0, self::TABS, [$code]));

        $this->assertSame(1, $told['ok'] ?? 0, (string) json_encode($told));
        $this->assertSame(self::TABS, array_sum($told));
        $this->assertSame([], array_diff(array_keys($told), ['ok', 'code_used', 'code_ended']));
    }
}
