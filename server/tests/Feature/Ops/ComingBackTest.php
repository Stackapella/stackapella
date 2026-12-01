<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Models\User;
use App\Support\Stats\DigestTables;
use App\Support\Stats\ReturnTails;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Coming back (Hillel, 2026-11-30): Admin > Growth's panel (admin.growth.comingBack) and the digest's table. */
final class ComingBackTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // A Tuesday: yesterday is Monday 2026-11-23, the newest first week's only day so far.
        $this->travelTo(Carbon::parse('2026-11-24 12:00:00', 'UTC'));
    }

    private function counted(string $day, string $kind, int $n): void
    {
        DB::table('usage_counts')->insert(['day' => $day, 'kind' => $kind, 'audience' => 'guest', 'country' => '', 'variant' => '', 'source' => '', 'count' => $n]);
    }

    public function test_each_first_weeks_returns_show_once_their_window_has_passed_with_a_rate_only_at_the_floor(): void
    {
        // The week of 9 November: 60 new devices; 33 back on exactly day 1, 5 on day 7.
        $this->counted('2026-11-10', 'f_arrive', 40);
        $this->counted('2026-11-12', 'f_arrive_start', 20);
        $this->counted('2026-11-11', 'back_d1', 31);
        $this->counted('2026-11-13', 'back_d1', 2);
        $this->counted('2026-11-17', 'back_d7', 5);
        // Yesterday: 50 opened the app, 20 of them new.
        $this->counted('2026-11-23', 'app_day', 50);
        $this->counted('2026-11-23', 'f_arrive', 20);

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/admin/growth/coming-back')->assertForbidden();

        $this->actingAsAdmin();
        $shown = $this->getJson('/api/admin/growth/coming-back');
        $this->assertMatchesContract($shown, 'admin.growth.comingBack', 200);
        $cohorts = collect((array) $shown->json('data.cohorts'))->keyBy('week');

        $this->assertSame(['2026-11-23', '2026-11-16', '2026-11-09'], array_slice(array_column((array) $shown->json('data.cohorts'), 'week'), 0, 3));
        $nov9 = $cohorts['2026-11-09'];
        $this->assertSame(60, $nov9['newDevices']);
        // 33 of 60: the week reaches the floor of 30, so a rate.
        $this->assertSame(['n' => 33, 'rate' => 0.55], $nov9['d1']);
        // 5 on day 7: a small count, but the week is big enough for its rate too.
        $this->assertSame(['n' => 5, 'rate' => 0.083], $nov9['d7']);
        // Day 14's window (to 29 November) hasn't passed: null, never a falsely low 0.
        $this->assertNull($nov9['d14']);
        // This week's day 1 waits for Sunday's arrivals' next day.
        $this->assertNull($cohorts['2026-11-23']['d1']);

        $daily = collect((array) $shown->json('data.daily'));
        // 56 whole days, then today so far.
        $this->assertCount(57, $daily);
        $this->assertSame(['day' => '2026-11-23', 'returning' => 30, 'sangBack' => 0, 'soFar' => false], $daily[55]);
        $this->assertSame(['day' => '2026-11-24', 'soFar' => true], ['day' => $daily->last()['day'], 'soFar' => $daily->last()['soFar']]);
        $this->assertFalse($shown->json('data.sangBackLive'));
    }

    public function test_the_digest_sums_the_7_days_to_yesterday_against_the_7_before_and_switches_to_singers_with_sang_back(): void
    {
        $this->counted('2026-11-16', 'app_day', 30);
        $this->counted('2026-11-16', 'f_arrive', 10);
        $this->counted('2026-11-22', 'f_arrive', 40);
        $this->counted('2026-11-23', 'back_d1', 31);
        $this->counted('2026-11-23', 'app_day', 50);
        $this->counted('2026-11-23', 'f_arrive', 20);

        $table = DigestTables::comingBack('2026-11-23');
        $this->assertSame(['Coming back', 'Last 7 days', '7 days before'], [$table['title'], $table['head'][1], $table['head'][2]]);
        // 30 returning in the 7 days to yesterday (17 to 23 November) against 20 in the 7 before: up, green.
        $this->assertSame(['Returning devices', '30', '20', '▲ +10 (+50%)'], $table['rows'][0]);
        $this->assertSame('good', $table['tones'][0] ?? null);
        // 31 back on exactly day 1 in those days, of the 50 who arrived on the days they follow (16 to 22 November).
        $this->assertSame(['Back on day 1', '31 of 50 (62%)', '0 of 0', '▲ +31 (new)'], $table['rows'][1]);

        // The 7 before reaching the floor too: the change is the rate's, in points (62% against 60%).
        $this->counted('2026-11-15', 'f_arrive', 50);
        $this->counted('2026-11-16', 'back_d1', 30);
        $this->assertSame(['Back on day 1', '31 of 50 (62%)', '30 of 50 (60%)', '▲ +2 pts'], DigestTables::comingBack('2026-11-23')['rows'][1]);

        // Once the app sends sang_back, the row counts singers who sang, and says since when.
        $this->counted('2026-11-23', 'sang_back', 12);
        $this->assertSame(['Returning singers (counted since Nov 23)', '12', '0'], array_slice(DigestTables::comingBack('2026-11-23')['rows'][0], 0, 3));
    }

    public function test_the_digest_and_admin_read_1_decembers_counts_in_a_few_rows_each_only_once_either_week_has_any(): void
    {
        config(['counts.breaks' => ['2026-11-01' => ['kinds' => '*', 'note' => 'old'], '2026-11-20' => [['kinds' => ['f_*'], 'note' => 'a change']]]]);
        // Phones: 45 arrived on 22 November, 9 back the next day. No desktop at all: its rows stay out.
        $this->counted('2026-11-22', 'f_arrive:phone', 40);
        $this->counted('2026-11-22', 'f_arrive_start:phone', 5);
        $this->counted('2026-11-23', 'back_d1:phone', 9);
        // The site: 2 of 10 back on day 1, against 4 of 8 the week before (too few for a %): down, red.
        $this->counted('2026-11-22', 'site_first', 10);
        $this->counted('2026-11-23', 'site_back_d1', 2);
        $this->counted('2026-11-15', 'site_first', 8);
        $this->counted('2026-11-16', 'site_back_d1', 4);
        // The week song: arrivals of 16 November picked on day 3 (the 19th), 2 of the 5 back on day 7 (the 23rd).
        $this->counted('2026-11-19', 'week_song_pick:d3', 5);
        $this->counted('2026-11-23', 'back_d7:song.app', 2);
        // The way back: lesson 1's calendar shown 40 times and added 6; 2 mornings and 4 evenings; 3 welcome emails; 2 new
        // devices from a calendar entry.
        $this->counted('2026-11-20', 'cal_tomorrow_shown:l1', 40);
        $this->counted('2026-11-20', 'cal_tomorrow_tap:l1', 6);
        $this->counted('2026-11-21', 'cal_at:morning', 2);
        $this->counted('2026-11-21', 'cal_at:evening', 4);
        $this->counted('2026-11-21', 'welcome_sent:google', 3);
        // Returns opened from a calendar entry (5) and the welcome email (1); a link's and a direct open aren't read here.
        $this->counted('2026-11-22', 'back_via:calendar', 5);
        $this->counted('2026-11-23', 'back_via:welcome', 1);
        $this->counted('2026-11-23', 'back_via:direct', 30);
        DB::table('usage_counts')->insert(['day' => '2026-11-23', 'kind' => 'f_arrive', 'audience' => 'guest', 'country' => '', 'variant' => '', 'source' => 'back-calendar', 'count' => 2]);

        $table = DigestTables::comingBack('2026-11-23');
        $rows = collect($table['rows'])->keyBy(0);
        $this->assertSame(['Returning devices', 'Back on day 1', 'Back on day 7', 'Back on day 14', 'Back on day 1, phones', 'Site visitors back on day 1', 'Site visitors back on day 7', 'Week song pickers back on day 7',
            "Calendar at lesson 1's end (shown / added)", 'Calendar times (morning / evening)', 'Welcome emails sent', 'Returns from a calendar entry / the welcome email', 'New devices from a calendar entry'], $rows->keys()->all());
        $tone = static fn (string $label): string => $table['tones'][$rows->keys()->search($label)];
        $this->assertSame(['9 of 45 (20%)', '0 of 0', '▲ +9 (new)'], array_slice($rows['Back on day 1, phones'], 1));
        $this->assertSame(['2 of 10', '4 of 8', '▼ -2 (-50%)'], array_slice($rows['Site visitors back on day 1'], 1));
        $this->assertSame('bad', $tone('Site visitors back on day 1'));
        // Day 7's site row is there: the 8 first visits of 15 November are the days its window follows (none back yet).
        $this->assertSame('0 of 8', $rows['Site visitors back on day 7'][1]);
        $this->assertSame('2 of 5', $rows['Week song pickers back on day 7'][1]);
        $this->assertSame(['40 / 6', '0 / 0', '▲ +6 (new)'], array_slice($rows["Calendar at lesson 1's end (shown / added)"], 1));
        // The times compare by their total (6), not the evening alone.
        $this->assertSame(['2 / 4', '0 / 0', '▲ +6 (new)'], array_slice($rows['Calendar times (morning / evening)'], 1));
        $this->assertSame(['3', '0'], array_slice($rows['Welcome emails sent'], 1, 2));
        $this->assertSame(['5 / 1', '0 / 0', '▲ +6 (new)'], array_slice($rows['Returns from a calendar entry / the welcome email'], 1));
        $this->assertSame('2', $rows['New devices from a calendar entry'][1]);
        // The note names the day counting changed inside the two weeks (10 to 23 November), never one before them.
        $this->assertStringEndsWith('Counting changed on Nov 20, so the 7 days before read differently.', $table['note']);

        // Admin reads the very same table.
        $this->actingAsAdmin();
        $shown = $this->getJson('/api/admin/growth/coming-back');
        $this->assertMatchesContract($shown, 'admin.growth.comingBack', 200);
        $this->assertSame($table, $shown->json('data.week'));
    }

    public function test_each_return_splits_by_what_day_one_held_against_the_devices_whose_day_one_ended_there(): void
    {
        // Arrivals on 20 November (inside d1's 28 days to the 22nd): 100, of whom 60 sang a note, 40 finished lesson 1,
        // 10 lesson 3, none further.
        $this->counted('2026-11-20', 'f_arrive', 100);
        $this->counted('2026-11-20', 'f_step:note', 60);
        $this->counted('2026-11-20', 'f_step:lesson1', 40);
        $this->counted('2026-11-20', 'f_step:lesson3', 10);
        // Back the next day: 3 who never sang, 12 whose day one ended at lesson 1 (8 in the app, 4 in a browser).
        $this->counted('2026-11-21', 'back_d1:none.browser', 3);
        $this->counted('2026-11-21', 'back_d1:lesson1.app', 8);
        $this->counted('2026-11-21', 'back_d1:lesson1.browser', 4);

        $this->actingAsAdmin();
        $shown = $this->getJson('/api/admin/growth/coming-back');
        $this->assertMatchesContract($shown, 'admin.growth.comingBack', 200);
        $d1 = collect((array) $shown->json('data.byStep.d1.steps'))->keyBy('step');
        $this->assertSame(['2026-10-26', '2026-11-22'], [$shown->json('data.byStep.d1.from'), $shown->json('data.byStep.d1.to')]);
        // None: 100 arrivals less 60 who sang. Lesson 1: 40 less the 10 who went on. 30 or more each, so a rate.
        $this->assertSame(['step' => 'none', 'newDevices' => 40, 'n' => 3, 'app' => 0, 'browser' => 3, 'rate' => 0.075], $d1['none']);
        $this->assertSame(['step' => 'lesson1', 'newDevices' => 30, 'n' => 12, 'app' => 8, 'browser' => 4, 'rate' => 0.4], $d1['lesson1']);
        // Note's 20 and lesson 3's 10 are under the floor: counts, no rate.
        $this->assertSame([20, null], [$d1['note']['newDevices'], $d1['note']['rate']]);
        $this->assertSame([10, null], [$d1['lesson3']['newDevices'], $d1['lesson3']['rate']]);
        $this->assertSame([0, 0], [$d1['harmony']['newDevices'], $d1['harmony']['n']]);
    }

    public function test_the_apps_return_tails_and_day_one_steps_are_kept(): void
    {
        config(['counts.enabled' => true]);
        $this->postJson('/api/counts', ['events' => [['kind' => 'back_d1:lesson3.app'], ['kind' => 'f_step:take'], ['kind' => 'back_d14:none.browser']], 'signedIn' => false])->assertNoContent();

        $this->assertEqualsCanonicalizing(['back_d1:lesson3.app', 'f_step:take', 'back_d14:none.browser'], DB::table('usage_counts')->pluck('kind')->all());
        $this->assertCount(63, ReturnTails::kinds());
    }

    public function test_days_7_and_14_split_out_the_devices_that_picked_a_week_song_by_the_arrival_day_they_follow(): void
    {
        // Day 7's arrival days run 20 October to 16 November. Arrivals on 10 November picked on day 1 (20) and day 3 (15);
        // arrivals on 16 November on day 2 (5). Arrivals on 17 November are past the window, so their day-1 pick isn't read.
        $this->counted('2026-11-11', 'week_song_pick:d1', 20);
        $this->counted('2026-11-13', 'week_song_pick:d3', 15);
        $this->counted('2026-11-18', 'week_song_pick:d2', 5);
        $this->counted('2026-11-18', 'week_song_pick:d1', 7);
        // Back on day 7 with a song: 9 in the app, 3 in a browser.
        $this->counted('2026-11-17', 'back_d7:song.app', 9);
        $this->counted('2026-11-17', 'back_d7:song.browser', 3);

        $this->actingAsAdmin();
        $shown = $this->getJson('/api/admin/growth/coming-back');
        $this->assertMatchesContract($shown, 'admin.growth.comingBack', 200);
        $song = collect((array) $shown->json('data.byStep.d7.steps'))->keyBy('step')->get('song');
        $this->assertSame(['step' => 'song', 'newDevices' => 40, 'n' => 12, 'app' => 9, 'browser' => 3, 'rate' => 0.3], $song);
        // Day 14's arrival days end on 9 November, before any of these picks; day 1 and week 1 have no song row.
        $this->assertSame(0, collect((array) $shown->json('data.byStep.d14.steps'))->keyBy('step')->get('song')['newDevices']);
        $this->assertNotContains('song', array_column((array) $shown->json('data.byStep.d1.steps'), 'step'));
        $this->assertNotContains('song', array_column((array) $shown->json('data.byStep.w1.steps'), 'step'));

        config(['counts.enabled' => true]);
        $this->postJson('/api/counts', ['events' => [['kind' => 'back_d7:song.browser'], ['kind' => 'week_song_pick:d4']], 'signedIn' => false])->assertNoContent();
        $this->assertSame(2, DB::table('usage_counts')->where('day', '2026-11-24')->whereIn('kind', ['back_d7:song.browser', 'week_song_pick:d4'])->count());
    }
}
