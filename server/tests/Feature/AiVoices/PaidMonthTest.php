<?php

declare(strict_types=1);

namespace Tests\Feature\AiVoices;

use App\Models\User;
use App\Support\OwnChoir\OwnChoir;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Paid Plus's month is whole months counted from its renewal day, both ends from the day itself: a renewal on the 31st
 * resets on the 31st (or a short month's last day) and never drifts to the 30th after a short month (2026-12-21).
 */
final class PaidMonthTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, array{string, string, string, string}>
     */
    public static function cases(): array
    {
        return [
            // anchor (the renewal day), now, the month's start, its reset
            'the 31st, now in December, renewing at the year end' => ['2026-12-31 09:00:00', '2026-12-21 12:00:00', '2026-11-30 09:00:00', '2026-12-31 09:00:00'],
            'the 31st, now in February' => ['2027-01-31 09:00:00', '2027-02-15 12:00:00', '2027-01-31 09:00:00', '2027-02-28 09:00:00'],
            'the 31st, now in March, back on the 31st after February' => ['2027-01-31 09:00:00', '2027-03-05 12:00:00', '2027-02-28 09:00:00', '2027-03-31 09:00:00'],
            'the 30th across February' => ['2027-01-30 09:00:00', '2027-02-15 12:00:00', '2027-01-30 09:00:00', '2027-02-28 09:00:00'],
            'the 30th after February' => ['2027-01-30 09:00:00', '2027-03-10 12:00:00', '2027-02-28 09:00:00', '2027-03-30 09:00:00'],
            'the 29th of February in a leap year' => ['2028-02-29 09:00:00', '2028-03-15 12:00:00', '2028-02-29 09:00:00', '2028-03-29 09:00:00'],
            'the 29th of February, a year on' => ['2028-02-29 09:00:00', '2029-03-01 12:00:00', '2029-02-28 09:00:00', '2029-03-29 09:00:00'],
            'a renewal still months ahead (a year bought)' => ['2027-12-31 09:00:00', '2027-03-05 12:00:00', '2027-02-28 09:00:00', '2027-03-31 09:00:00'],
            'the renewal moment itself starts the new month' => ['2027-01-31 09:00:00', '2027-03-31 09:00:00', '2027-03-31 09:00:00', '2027-04-30 09:00:00'],
        ];
    }

    #[DataProvider('cases')]
    public function test_the_month_runs_from_the_renewal_day_without_drifting(string $anchor, string $now, string $start, string $resets): void
    {
        $this->travelTo(Carbon::parse($now, 'UTC'));
        $user = User::factory()->create(['store_plus_until' => Carbon::parse($anchor, 'UTC')])->refresh(); // as stored, read back

        [$from, $to] = OwnChoir::paidMonth($user);

        $this->assertSame($start, $from->utc()->format('Y-m-d H:i:s'), 'the month began');
        $this->assertSame($resets, $to->utc()->format('Y-m-d H:i:s'), 'the month resets');
        $this->assertTrue($from->lte(now()) && $to->gt(now()), 'now is inside the month');
        $this->assertSame($start, OwnChoir::paidMonthStart($user)->utc()->format('Y-m-d H:i:s'));
    }
}
