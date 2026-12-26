<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Actions\Counts\RecordCounts;
use App\Actions\Growth\FlightGrowth;
use App\Models\Take;
use App\Models\Template;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Admin > Flights (admin.growth.flights): Fly the Song from its anonymous daily counts alone. Every number here is invented.
 */
final class FlightGrowthTest extends TestCase
{
    use RefreshDatabase;

    /** A day's count, and the hour (UTC) all of it came in. */
    private static function counted(string $day, string $kind, int $n, int $hour = 9, string $audience = 'guest'): void
    {
        DB::table('usage_counts')->insert(['day' => $day, 'kind' => $kind, 'audience' => $audience, 'country' => '', 'variant' => '', 'source' => '', 'count' => $n]);
        DB::table('usage_count_hours')->insert(['hour' => sprintf('%s %02d:00:00', $day, $hour), 'kind' => $kind, 'audience' => $audience, 'source' => '', 'count' => $n]);
    }

    /**
     * @return array<string, mixed>
     */
    private function flights(string $period): array
    {
        $shown = $this->getJson('/api/admin/growth/flights?period='.$period)->assertOk();
        $this->assertMatchesContract($shown, 'admin.growth.flights', 200);

        return (array) $shown->json('data');
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private static function metric(array $data, string $key): array
    {
        return array_column($data['metrics'], null, 'key')[$key];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{n: int|null, since: string|null}
     */
    private static function kind(array $data, string $kind): array
    {
        $row = array_column($data['counts'], null, 'kind')[$kind];

        return ['n' => $row['n'], 'since' => $row['since']];
    }

    public function test_a_week_against_the_week_before_cut_at_the_same_time(): void
    {
        config(['admin.report_timezone' => 'UTC']);
        $this->travelTo(Carbon::parse('2027-01-14 12:00:00', 'UTC'));
        $this->actingAsAdmin();
        // This week (01-08 to 01-14), guests and accounts together.
        self::counted('2027-01-09', 'kite_start', 40);
        self::counted('2027-01-09', 'kite_start', 20, 9, 'account');
        self::counted('2027-01-14', 'kite_start', 10);
        self::counted('2027-01-09', 'kite_end', 35);
        self::counted('2027-01-10', 'flight_link', 6);
        self::counted('2027-01-10', 'flight_video', 3);
        // The week before (01-01 to 01-07): its last day counts only up to 12:00.
        self::counted('2027-01-02', 'kite_start', 25);
        self::counted('2027-01-07', 'kite_start', 5, 8);
        self::counted('2027-01-07', 'kite_start', 30, 18, 'account');
        // The songs: ours by their own titles, the most flown first.
        Template::factory()->create(['slug' => 'song-1', 'title' => 'The First Song (round)']);
        foreach (range(1, 12) as $i) {
            self::counted('2027-01-09', 'fly_s:song-'.$i, 40 - $i);
        }
        self::counted('2027-01-09', 'fly_d:song-1', 21);
        self::counted('2027-01-09', 'fly_d:song-12', 4);

        $data = $this->flights('7d');

        $this->assertSame(['key' => '7d', 'from' => '2027-01-08', 'to' => '2027-01-14', 'cut' => '12:00'], $data['period']);
        $this->assertSame(['from' => '2027-01-01', 'to' => '2027-01-07'], $data['previous']);
        $flights = self::metric($data, 'flights');
        $this->assertSame(70, $flights['now']);
        $this->assertEquals(['expected' => 30, 'estimated' => false, 'verdict' => 'up', 'change' => ['kind' => 'percent', 'value' => 133], 'comparesFrom' => null], $flights['previous']);
        $this->assertSame(9, self::metric($data, 'flightShares')['now']);
        // Nobody has made an account yet and nothing was counted before: said as it is, not compared.
        $this->assertSame(0, self::metric($data, 'flightSignUps')['now']);

        // The chart: each day beside the day a week earlier, whole.
        $chart = $data['chart']['metrics']['flights'];
        $this->assertSame('days', $data['chart']['kind']);
        $this->assertSame([0, 60, 0, 0, 0, 0, 10], $chart['now']);
        $this->assertSame([0, 25, 0, 0, 0, 0, 35], $chart['previous']);
        $this->assertSame(60, $chart['previousTotal']);

        $this->assertCount(10, $data['songs']['top']);
        $this->assertSame(['song' => 'song-1', 'title' => 'The First Song (round)', 'started' => 39, 'finished' => 21], $data['songs']['top'][0]);
        $this->assertNull($data['songs']['top'][1]['title']); // no longer in the library
        $this->assertSame(['songs' => 2, 'started' => 57, 'finished' => 4], $data['songs']['rest']);
    }

    public function test_the_first_days_read_nothing_from_before_the_game_opened_and_compare_with_nothing(): void
    {
        config(['admin.report_timezone' => 'UTC']);
        $this->travelTo(Carbon::parse('2026-12-24 15:30:00', 'UTC'));
        $this->actingAsAdmin();
        // Staff's own test plays, before the game opened to everyone.
        self::counted('2026-12-22', 'kite_start', 500);
        self::counted('2026-12-22', 'fly_s:amazing-grace', 500);
        self::counted('2026-12-23', 'kite_start', 12);
        self::counted('2026-12-24', 'kite_start', 8);
        self::counted('2026-12-24', 'fly_s:amazing-grace', 7);

        $data = $this->flights('7d');

        $this->assertSame('2026-12-23', $data['opened']);
        $flights = self::metric($data, 'flights');
        $this->assertSame([20, '2026-12-23'], [$flights['now'], $flights['since']]);
        // The first whole day is 24 December, so a whole week before a whole week is there on 6 January.
        $this->assertSame(['noHistory', '2027-01-06'], [$flights['previous']['verdict'], $flights['previous']['comparesFrom']]);
        $chart = $data['chart']['metrics']['flights'];
        $this->assertSame([null, null, null, null, null, 12, 8], $chart['now']);
        $this->assertSame([null, array_fill(0, 7, null)], [$chart['previousTotal'], $chart['previous']]);
        $this->assertSame([['song' => 'amazing-grace', 'title' => null, 'started' => 7, 'finished' => 0]], $data['songs']['top']);
        // Counted since the opening and nobody did it: 0. Begun a day later: from that day. Never reached: null, not 0.
        $this->assertSame(['n' => 0, 'since' => '2026-12-23'], self::kind($data, 'flight_mic'));
        $this->assertSame(['n' => 0, 'since' => '2026-12-24'], self::kind($data, 'flight_link'));
        $this->assertSame(['n' => null, 'since' => null], self::kind($data, 'fly_pitch_tap:tool'));
        // The doors, by config counts.breaks: counted from 24 December, so nobody through one is a 0.
        $this->assertSame(['n' => 0, 'since' => '2026-12-24'], self::kind($data, 'flight_from:shared'));
        self::counted('2026-12-24', 'flight_from:card', 3);
        Cache::flush();
        $data = $this->flights('7d');
        $this->assertSame([['n' => 3, 'since' => '2026-12-24'], ['n' => 0, 'since' => '2026-12-24'], ['n' => null, 'since' => null]], [self::kind($data, 'flight_from:card'), self::kind($data, 'flight_from:shared'), self::kind($data, 'fly_pitch_tap:tool')]);

        // Today, by the hour, beside a day that wasn't counted: no earlier line and no earlier total.
        $today = $this->flights('today');
        $line = $today['chart']['metrics']['flights'];
        $this->assertSame(['hours', 8, null], [$today['chart']['kind'], $line['now'][9], $line['now'][16]]);
        $this->assertSame([null, null], [$line['previous'][9], $line['previousTotal']]);
        $this->assertSame('2026-12-31', self::metric($today, 'flights')['previous']['comparesFrom']);
    }

    public function test_today_is_beside_the_same_weekday_last_week(): void
    {
        config(['admin.report_timezone' => 'UTC']);
        $this->travelTo(Carbon::parse('2027-01-14 12:00:00', 'UTC'));
        $this->actingAsAdmin();
        self::counted('2027-01-14', 'kite_start', 9, 10);
        self::counted('2027-01-07', 'kite_start', 8, 11);
        self::counted('2027-01-07', 'kite_start', 4, 20, 'account');

        $data = $this->flights('today');

        $this->assertSame(['from' => '2027-01-07', 'to' => '2027-01-07'], $data['previous']);
        $this->assertEquals([9, 8, 'same'], [self::metric($data, 'flights')['now'], self::metric($data, 'flights')['previous']['expected'], self::metric($data, 'flights')['previous']['verdict']]);
        $line = $data['chart']['metrics']['flights'];
        $this->assertSame([9, 8, 4, 12], [$line['now'][10], $line['previous'][11], $line['previous'][20], $line['previousTotal']]);
    }

    public function test_flights_kept_on_accounts_are_a_total_without_an_admins_or_an_unfinished_one(): void
    {
        $this->travelTo(Carbon::parse('2027-01-14 12:00:00', 'UTC'));
        $singer = User::factory()->create();
        Take::factory()->for($singer)->create(['source' => 'flight', 'status' => Take::READY]);
        Take::factory()->for($singer)->create(['source' => null, 'status' => Take::READY]);
        Take::factory()->for($singer)->create(['source' => 'flight', 'status' => 'pending']);
        $admin = $this->actingAsAdmin();
        Take::factory()->for($admin)->create(['source' => 'flight', 'status' => Take::READY]);

        $this->assertSame(1, $this->flights('7d')['kept']);
    }

    public function test_every_count_it_reads_is_one_we_count(): void
    {
        $counted = [...(array) config('counts.kinds'), ...(array) config('counts.server_kinds'), ...RecordCounts::detailedKinds()];

        $this->assertSame([], array_values(array_diff(FlightGrowth::kinds(), $counted)));
        $this->assertContains('flight_from:shared', FlightGrowth::kinds());
        // The day it opened is the day config counts.breaks first names the game's opening.
        $named = array_filter((array) config('counts.breaks'), static fn (mixed $entry): bool => str_contains((string) json_encode($entry), '"flight_open"'));
        $this->assertSame(FlightGrowth::OPENED, array_key_first($named));
    }

    public function test_only_an_admin_reads_it_and_only_a_period_it_has(): void
    {
        $this->getJson('/api/admin/growth/flights')->assertUnauthorized();
        $this->actingAs(User::factory()->create());
        $this->getJson('/api/admin/growth/flights')->assertForbidden();
        $this->actingAsAdmin();
        $this->getJson('/api/admin/growth/flights?period=12w')->assertUnprocessable()->assertJsonValidationErrors('period');
        $this->getJson('/api/admin/growth/flights')->assertOk()->assertJsonPath('data.period.key', '7d');
    }
}
