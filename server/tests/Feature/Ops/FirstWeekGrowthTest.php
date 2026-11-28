<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Actions\Growth\FirstWeekGrowth;
use App\Actions\Growth\GrowthExport;
use App\Models\User;
use App\Support\Stats\ReportDay;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Admin > Growth's First week card (admin.growth.firstWeek): returns against new devices and the week's own counts. */
final class FirstWeekGrowthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-11-24 12:00:00', 'UTC'));
    }

    private function counted(string $day, string $kind, int $n): void
    {
        DB::table('usage_counts')->insert(['day' => $day, 'kind' => $kind, 'audience' => 'guest', 'country' => '', 'variant' => '', 'source' => '', 'count' => $n]);
    }

    public function test_the_apps_first_week_counts_are_kept(): void
    {
        config(['counts.enabled' => true]);
        $events = array_map(static fn (string $kind): array => ['kind' => $kind], FirstWeekGrowth::KINDS);

        $this->postJson('/api/counts', ['events' => $events, 'signedIn' => false])->assertNoContent();

        // Every one the app sends (js/usage.js) is kept, the h1_shown ones from a template literal included.
        $this->assertEqualsCanonicalizing(FirstWeekGrowth::KINDS, DB::table('usage_counts')->distinct()->pluck('kind')->all());
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'h1_shown:home')->sum('count'));
    }

    public function test_returns_read_against_the_new_devices_they_follow_and_small_counts_are_too_few(): void
    {
        $day = static fn (int $ago): string => ReportDay::now()->subDays($ago)->toDateString();
        // New devices: 100 yesterday, 60 the day before; 40 a week ago.
        $this->counted($day(1), 'f_arrive', 100);
        $this->counted($day(2), 'f_arrive_start', 60);
        $this->counted($day(7), 'f_arrive', 40);
        $this->counted($day(0), 'back_d1', 30);
        $this->counted($day(1), 'back_d1', 18);
        $this->counted($day(0), 'back_d7', 12);
        $this->counted($day(0), 'chord_again_done', 35);
        $this->counted($day(0), 'h1_done', 4);
        $this->counted($day(20), 'chord_again_done', 31);

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/admin/growth/first-week')->assertForbidden();

        $this->actingAsAdmin();
        $shown = $this->getJson('/api/admin/growth/first-week');
        $this->assertMatchesContract($shown, 'admin.growth.firstWeek', 200);
        $back = collect((array) $shown->json('data.back'))->keyBy('kind');
        // 48 back the next day, against the 200 new devices of the 14 days, each a day before.
        $this->assertSame([48, 200, 0.24], [$back['back_d1']['n'], $back['back_d1']['newDevices'], $back['back_d1']['rate']]);
        // 12 on day 7 is under the floor of 30: too few, and so is its rate.
        $this->assertSame([null, null], [$back['back_d7']['n'], $back['back_d7']['rate']]);
        $counts = collect((array) $shown->json('data.counts'))->keyBy('kind');
        $this->assertSame([35, 31], [$counts['chord_again_done']['n'], $counts['chord_again_done']['before']]);
        $this->assertNull($counts['h1_done']['n']);

        $this->getJson('/api/admin/growth/first-week?period=28d')->assertJsonPath('data.period', '28d');
        $this->getJson('/api/admin/growth/first-week?period=7d')->assertUnprocessable();

        // Its CSV, and the growth pull's section.
        $csv = $this->getJson('/api/admin/growth/export?page=first-week');
        $this->assertMatchesContract($csv, 'admin.growth.export', 200);
        $this->assertStringStartsWith("kind,n,new_devices,rate,before,before_new_devices,before_rate\nback_d1,48,200,0.24,", (string) $csv->json('data.csv'));
        $this->assertArrayHasKey('firstWeek', app(GrowthExport::class)->build('30'));
    }
}
