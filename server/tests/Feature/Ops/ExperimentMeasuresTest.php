<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Actions\Counts\Funnel;
use App\Models\Experiment;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * An experiment's shown measures (Hillel, 2026-12-21: "make sure we're tracking overall engagement with this test, not
 * just do they come back"): counted per arm while it runs or is read, shown per enrolled device on its report, under the
 * floor "too few to tell", and never what it is decided on.
 */
final class ExperimentMeasuresTest extends TestCase
{
    use RefreshDatabase;

    private const MEASURES = ['w1_day', 'w1_take', 'w1_min', 'f_song', 'f_song_other', 'ft:course'];

    /**
     * @param  array<string, mixed>  $with
     */
    private function experiment(array $with = []): Experiment
    {
        $experiment = Experiment::factory()->create(['key' => 'eng1', 'metric' => 'f_week1', 'guardrails' => ['f_account'], 'measures' => self::MEASURES, 'starts_on' => now()->subDay()->toDateString(), 'ends_on' => now()->addMonth()->toDateString(), ...$with]);
        Cache::forget(Funnel::CACHE);

        return $experiment;
    }

    /**
     * @param  list<array{kind: string, n?: int}>  $events
     */
    private function send(array $events, string $arm): void
    {
        $this->postJson('/api/counts', ['events' => $events, 'variants' => [$arm]])->assertNoContent();
    }

    private function perArm(string $kind, string $arm): int
    {
        return (int) DB::table('experiment_counts')->where('kind', $kind)->where('variant', $arm)->sum('count');
    }

    public function test_a_measure_counts_per_arm_only_while_the_experiment_runs_or_is_read(): void
    {
        config(['counts.enabled' => true]);
        $experiment = $this->experiment(['starts_on' => null]);

        // A draft measures nothing.
        $this->send([['kind' => 'w1_take', 'n' => 2], ['kind' => 'ft:course']], 'eng1-a');
        $this->assertSame(0, $this->perArm('w1_take', 'eng1-a'));
        $this->assertSame(2, (int) DB::table('usage_counts')->where('kind', 'w1_take')->sum('count'), 'the everyday total counts whatever');

        // Running: each measure counts for the arm the device names, events summed, a first once.
        $experiment->forceFill(['starts_on' => now()->subDay()->toDateString()])->save();
        Cache::forget(Funnel::CACHE);
        // Beyond the funnel's own firsts (always kept per arm): the week-one counts and the feature's first use.
        $this->assertEqualsCanonicalizing(['w1_day', 'w1_take', 'w1_min', 'ft:course'], Funnel::measured());
        $this->send([['kind' => 'w1_take', 'n' => 3], ['kind' => 'w1_min', 'n' => 4], ['kind' => 'w1_day'], ['kind' => 'ft:course'], ['kind' => 'f_song']], 'eng1-a');
        $this->send([['kind' => 'w1_take']], 'eng1-b');
        $this->assertSame([3, 4, 1, 1, 1], [$this->perArm('w1_take', 'eng1-a'), $this->perArm('w1_min', 'eng1-a'), $this->perArm('w1_day', 'eng1-a'), $this->perArm('ft:course', 'eng1-a'), $this->perArm('f_song', 'eng1-a')]);
        $this->assertSame(1, $this->perArm('w1_take', 'eng1-b'));
        // A kind no running test measures keeps no arm.
        $this->send([['kind' => 'take_recorded']], 'eng1-a');
        $this->assertSame(0, $this->perArm('take_recorded', 'eng1-a'));

        // Read after enrolment stopped: still counted, so week one's late days arrive.
        $experiment->forceFill(['ends_on' => now()->subDays(2)->toDateString()])->save();
        Cache::forget(Funnel::CACHE);
        $this->assertSame(Experiment::READING, $experiment->fresh()?->status());
        $this->send([['kind' => 'w1_take']], 'eng1-a');
        $this->assertSame(4, $this->perArm('w1_take', 'eng1-a'));

        // Closed: no longer.
        $experiment->forceFill(['closed_at' => now()])->save();
        Cache::forget(Funnel::CACHE);
        $this->send([['kind' => 'w1_take'], ['kind' => 'ft:course']], 'eng1-a');
        $this->assertSame([4, 1], [$this->perArm('w1_take', 'eng1-a'), $this->perArm('ft:course', 'eng1-a')]);
    }

    public function test_the_report_shows_each_measure_per_enrolled_device_and_too_few_as_nothing(): void
    {
        config(['counts.enabled' => true, 'counts.dropoffs.floor' => 2]);
        $this->experiment();

        // Arm a: two enrolled, five takes, one sang their song. Arm b: one enrolled, under the floor.
        $this->send([['kind' => 'exp_enrol'], ['kind' => 'w1_take', 'n' => 4], ['kind' => 'f_song']], 'eng1-a');
        $this->send([['kind' => 'exp_enrol'], ['kind' => 'w1_take']], 'eng1-a');
        $this->send([['kind' => 'exp_enrol'], ['kind' => 'w1_take', 'n' => 9], ['kind' => 'f_song']], 'eng1-b');

        $this->actingAsAdmin();
        $report = $this->getJson('/api/admin/funnel?experiment=eng1');
        $this->assertMatchesContract($report, 'admin.funnel.show', 200);
        $engagement = collect((array) $report->json('data.engagement'))->keyBy('kind');
        $this->assertSame(self::MEASURES, $engagement->keys()->all(), 'in the registry\'s order');

        $takes = $engagement['w1_take'];
        $this->assertSame('average', $takes['reading']);
        $this->assertSame(['arm' => 'a', 'total' => 5, 'value' => 2.5], $takes['arms'][0]);
        $this->assertSame(['arm' => 'b', 'total' => null, 'value' => null], $takes['arms'][1]);

        $song = $engagement['f_song'];
        $this->assertSame('share', $song['reading']);
        $this->assertEquals(['arm' => 'a', 'total' => 1, 'value' => 0.5], $song['arms'][0]);
        $this->assertSame('share', $engagement['ft:course']['reading']);
        $report->assertJsonPath('data.floor', 2);

        // The registry row carries its measures.
        $this->getJson('/api/admin/experiments')->assertJsonPath('data.0.measures', self::MEASURES);
    }

    public function test_the_migration_fills_part1s_measures_once_and_leaves_others(): void
    {
        $part1 = Experiment::factory()->create(['key' => 'part1', 'measures' => null]);
        $other = Experiment::factory()->create(['key' => 'other1', 'measures' => null]);
        $migration = require database_path('migrations/2026_12_21_100000_add_experiment_measures.php');

        $migration->up();
        $this->assertContains('w1_take', $part1->fresh()?->measureKinds() ?? []);
        $this->assertContains('f_choir', $part1->fresh()?->measureKinds() ?? []);
        $this->assertSame([], $other->fresh()?->measureKinds());

        // Run again over a list changed since: left as it is.
        $part1->forceFill(['measures' => ['w1_day']])->save();
        $migration->up();
        $this->assertSame(['w1_day'], $part1->fresh()?->measureKinds());
    }
}
