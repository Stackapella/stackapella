<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Support\Stats\LaunchGuards;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The first song launch's guards (docs/launch-2026-12-12.md): each rate over the last 7 days against 12-08 to 12-11,
 * flagged when down a fifth, and "can't tell yet" under 10 on either side; in the digest for three weeks after the launch.
 */
final class LaunchGuardsTest extends TestCase
{
    use RefreshDatabase;

    private function counted(string $day, string $kind, int $n): void
    {
        DB::table('usage_counts')->insert(['day' => $day, 'kind' => $kind, 'audience' => 'guest', 'country' => '', 'variant' => '', 'source' => '', 'count' => $n]);
    }

    public function test_a_guard_holds_drops_a_fifth_or_cant_tell_yet(): void
    {
        config(['admin.report_timezone' => 'UTC']);
        $this->travelTo(Carbon::parse('2026-12-16 08:00:00', 'UTC'));
        // Before: lesson 1 finished 60 of 100 started; after, 40 of 100: down a third.
        $this->counted('2026-12-09', 'fl_s:1-comfortable', 100);
        $this->counted('2026-12-09', 'fl_d:1-comfortable', 60);
        $this->counted('2026-12-13', 'fl_s:1-comfortable', 100);
        $this->counted('2026-12-14', 'fl_d:1-comfortable', 40);
        // First notes: 70 of 100 before, 66 of 100 after: holding.
        $this->counted('2026-12-10', 'f_note', 70);
        $this->counted('2026-12-14', 'f_note', 66);
        // Accounts: 4 of 30 before, 1 of 20 after: too few to tell, never flagged.
        $this->counted('2026-12-10', 'ask_acct_course_shown', 30);
        $this->counted('2026-12-10', 'ask_acct_course_yes', 4);
        $this->counted('2026-12-14', 'ask_acct_course_shown', 20);
        $this->counted('2026-12-14', 'ask_acct_course_yes', 1);
        // Counted before the launch but after the baseline (12-11 is in it, 12-12 isn't before): left out of both.
        $this->counted('2026-12-05', 'fl_d:1-comfortable', 500);

        $guards = collect(LaunchGuards::check('2026-12-15'))->keyBy('key');
        $this->assertSame('down', $guards['lesson1']['verdict']);
        $this->assertSame(['n' => 40, 'of' => 100, 'rate' => 0.4], $guards['lesson1']['now']);
        $this->assertSame(['n' => 60, 'of' => 100, 'rate' => 0.6], $guards['lesson1']['before']);
        $this->assertSame('holding', $guards['first_note']['verdict']);
        $this->assertSame('unknown', $guards['accounts']['verdict']);
        $this->assertSame('unknown', $guards['lesson2']['verdict']);

        // In the digest for three weeks after the launch, with its line at the top; not before it.
        $this->assertFalse(LaunchGuards::shownOn('2026-12-12'));
        $this->assertTrue(LaunchGuards::shownOn('2026-12-15'));
        $this->assertFalse(LaunchGuards::shownOn('2027-01-03'));
        $this->artisan('app:digest --print')
            ->expectsOutputToContain('The first song launch\'s guards')
            ->expectsOutputToContain('Launch guard: Lesson 1 finished, of started is down a fifth. The plan switches off the whole plan.')
            ->assertSuccessful();
        $this->artisan('app:launch:guards --day=2026-12-15')->expectsOutputToContain('Can\'t tell yet')->assertSuccessful();
    }
}
