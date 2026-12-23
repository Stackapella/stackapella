<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\GroupSong;
use App\Models\Project;
use App\Models\Template;
use App\Models\User;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Support\CloudSave;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * Parts on your own songs: 2 free, unlimited with Plus (docs/plus-value-plan.md, feature 1; the part_limit switch, on).
 * Only a new part's first take is gated; a retake, library songs, lessons, someone else's arrangement and a choir
 * plan's songs never are, and nothing made before the switch day is refused.
 */
final class PartLimitTest extends TestCase
{
    use CloudSave;
    use RefreshDatabase;

    /** After the switch day: a part made now. */
    private const NEW = '2026-12-15T10:00:00Z';

    /** Before it: a part made on a device before the limit went on. */
    private const OLD = '2026-10-20T09:05:00Z';

    protected function setUp(): void
    {
        parent::setUp();
        config(['counts.enabled' => true, 'usage.part_limit_since' => '2026-11-01']);
    }

    public function test_a_free_own_song_takes_two_parts_and_a_third_needs_plus_while_a_retake_stays_free(): void
    {
        $this->owner();
        $this->getJson('/api/auth/config')->assertJsonPath('data.partLimit', ['limit' => 2, 'since' => '2026-11-01', 'choirSongs' => []]);
        $usage = $this->getJson('/api/usage');
        $this->assertMatchesContract($usage, 'usage.show', 200);
        $usage->assertJsonPath('data.allowances.parts', ['limit' => 2]);
        $project = $this->ownSong();
        [$a, $b, $c] = $this->parts($project, 3);

        $this->take($a)->assertCreated();
        $this->take($b)->assertCreated();

        $refused = $this->take($c);
        $this->assertMatchesContract($refused, 'takes.create', 403);
        $refused->assertJsonPath('code', 'plus_required')->assertJsonPath('reason', 'part_limit')->assertJsonPath('limit', 2)->assertJsonPath('used', 2);

        // A retake of a part that has one, and the same take sent again: never refused.
        $this->take($a)->assertCreated();
        $this->assertSame(1, $this->counted('part_limit_reached'));
        $this->assertSame(2, $this->counted('own_part_new:free'));
    }

    public function test_a_failed_or_binned_take_doesnt_make_a_part_recorded(): void
    {
        $this->owner();
        $project = $this->ownSong();
        [$a, $b, $c] = $this->parts($project, 3);
        $first = $this->recordTake($a);
        $this->recordTake($b);
        $first->forceFill(['status' => 'failed'])->save();

        $this->take($c)->assertCreated();
        $this->take($a)->assertForbidden()->assertJsonPath('reason', 'part_limit');
    }

    public function test_plus_stacks_as_many_parts_as_it_likes(): void
    {
        $user = $this->owner();
        $user->forceFill(['plan' => 'plus'])->save();
        $this->getJson('/api/auth/config')->assertJsonPath('data.partLimit.limit', null);
        $this->getJson('/api/usage')->assertJsonPath('data.allowances.parts', ['limit' => null]);

        foreach ($this->parts($this->ownSong(), 5) as $part) {
            $this->take($part)->assertCreated();
        }

        $this->assertSame(5, $this->counted('own_part_new:plus'));
        $this->assertSame(0, $this->counted('part_limit_reached'));
    }

    public function test_the_switch_off_allows_every_part(): void
    {
        $this->owner();
        app(Flags::class)->set('part_limit', 'off', null, 'Turned off after the read.');
        $this->getJson('/api/auth/config')->assertJsonPath('data.partLimit', null);
        $this->getJson('/api/usage')->assertJsonPath('data.allowances.parts', null);

        foreach ($this->parts($this->ownSong(), 4) as $part) {
            $this->take($part)->assertCreated();
        }
    }

    public function test_songs_from_before_the_switch_day_stay_usable_and_only_a_new_part_needs_plus(): void
    {
        $this->owner();
        $project = $this->ownSong();
        // Four parts recorded before the limit (a guest's offline song, say): every one records, retakes included.
        $old = $this->parts($project, 4, self::OLD);

        foreach ($old as $part) {
            $this->take($part)->assertCreated();
            $this->take($part)->assertCreated();
        }

        // A part made on the device before the day, with no take yet, is exempt too.
        [$quiet] = $this->parts($project, 1, self::OLD);
        $this->take($quiet)->assertCreated();

        // A new part made since: the Plus sheet, with every part kept and playable.
        [$new] = $this->parts($project, 1);
        $this->take($new)->assertForbidden()->assertJsonPath('reason', 'part_limit')->assertJsonPath('used', 5);
        foreach ($old as $part) {
            $this->take($part)->assertCreated();
        }
    }

    public function test_library_songs_lessons_and_someone_elses_arrangement_are_never_limited(): void
    {
        $this->owner();

        // A library song (the bundled Amazing Grace).
        $library = (string) Str::uuid();
        $this->saveProject($library)->assertOk();

        // A song kept from a course.
        $kept = $this->ownSong(['settings' => ['fromLesson' => 'harmony-1-finale']]);

        // Someone else's public arrangement: learning.
        $theirs = Template::factory()->create();
        $theirs->forceFill(['owner_id' => User::factory()->create()->id, 'visibility' => 'public'])->save();
        $learning = $this->ownSong();
        Project::query()->where('uuid', $learning)->update(['template_slug' => $theirs->slug]);

        foreach ([$library, $kept, $learning] as $project) {
            foreach ($this->parts($project, 4) as $part) {
                $this->take($part)->assertCreated();
            }
        }

        $this->assertSame(0, $this->counted('part_limit_reached'));
    }

    /** Hillel, 2026-12-23: flights sung over each other in the game, "the 3rd track requires plus"; the same parts sung in Sing stay free. */
    public function test_a_third_flight_over_the_others_needs_plus_and_the_same_part_in_sing_never_does(): void
    {
        $user = $this->owner();
        $library = (string) Str::uuid();
        $this->saveProject($library)->assertOk();
        $parts = [];

        foreach (['soprano', 'alto', 'tenor', 'bass'] as $i => $key) {
            $parts[$i + 1] = $part = (string) Str::uuid();
            $this->savePart($part, $library, 0, ['order' => $i, 'name' => ucfirst($key), 'templatePartKey' => $key, 'createdAt' => self::NEW])->assertOk();
        }

        $over = fn (int $layer, string $source = 'flight'): TestResponse => $this->startTake((string) Str::uuid(), $parts[$layer], Wav::tone(0.5), ['source' => $source, 'layer' => $layer]);

        $over(1)->assertCreated();
        $over(2)->assertCreated();
        $refused = $over(3);
        $this->assertMatchesContract($refused, 'takes.create', 403);
        $refused->assertJsonPath('code', 'plus_required')->assertJsonPath('reason', 'part_limit')->assertJsonPath('limit', 2)->assertJsonPath('used', 2);
        $this->assertSame(1, $this->counted('part_limit_reached'));

        // The same third part learned in Sing, and flown on its own, as before.
        $over(3, 'sing')->assertCreated();
        $this->startTake((string) Str::uuid(), $parts[3], Wav::tone(0.5), ['source' => 'flight'])->assertCreated();
        // There's no fifth, on any plan.
        $this->startTake((string) Str::uuid(), $parts[4], Wav::tone(0.5), ['source' => 'flight', 'layer' => 5])->assertUnprocessable()->assertJsonValidationErrors('layer');

        // With Plus, up to four; and nobody is refused while the switch is off.
        $user->forceFill(['store_plus_until' => now()->addDays(10)])->save();
        $over(3)->assertCreated();
        $over(4)->assertCreated();
        $user->forceFill(['store_plus_until' => null])->save();
        $over(4)->assertForbidden();
        app(Flags::class)->set('part_limit', 'off', null, 'Testing');
        $over(4)->assertCreated();
    }

    public function test_a_free_account_flies_every_part_of_a_library_song_and_is_never_refused(): void
    {
        // Fly the Song lands on the library song's project (docs/kite-game-plan.md, "Flight as a take"): the alto, then
        // the tenor, then the tune, each kept as a flight's take.
        $this->owner();
        $library = (string) Str::uuid();
        $this->saveProject($library)->assertOk();
        foreach (['alto', 'tenor', 'soprano'] as $i => $key) {
            $part = (string) Str::uuid();
            $this->savePart($part, $library, 0, ['order' => $i, 'name' => ucfirst($key), 'templatePartKey' => $key, 'createdAt' => self::NEW])->assertOk();
            $this->startTake((string) Str::uuid(), $part, Wav::tone(0.5), ['source' => 'flight'])->assertCreated()->assertJsonPath('data.source', 'flight');
        }

        $this->assertSame(0, $this->counted('part_limit_reached'));
    }

    public function test_an_own_arrangement_counts_unless_a_choir_plan_covers_it(): void
    {
        $user = $this->owner();
        $mine = Template::factory()->create();
        $mine->forceFill(['owner_id' => $user->id, 'visibility' => 'private'])->save();
        $project = $this->ownSong();
        Project::query()->where('uuid', $project)->update(['template_slug' => $mine->slug]);
        [$a, $b, $c] = $this->parts($project, 3);
        $this->take($a)->assertCreated();
        $this->take($b)->assertCreated();
        $this->take($c)->assertForbidden()->assertJsonPath('reason', 'part_limit');

        // Shared with a choir group in its trial: the choir's song, never limited, and the app is told so. (A paid plan
        // gives its director Plus, which has no limit anyway.)
        app(Flags::class)->set('choir_seats', 'on', null, 'Choir plans on.');
        $group = Group::factory()->create(['director_id' => $user->id]);
        $trial = ChoirTrial::query()->create(['user_id' => $user->id, 'first_group_id' => $group->id, 'started_at' => now()->subDays(5), 'ends_at' => now()->addDays(25)]);
        GroupSong::factory()->create(['group_id' => $group->id, 'template_id' => $mine->id]);

        $this->take($c)->assertCreated();
        $this->getJson('/api/auth/config')->assertJsonPath('data.partLimit', ['limit' => 2, 'since' => '2026-11-01', 'choirSongs' => [$mine->slug]]);

        // Its trial over with no plan (paused): the song is the director's own again, and a new part asks for Plus.
        $trial->forceFill(['ends_at' => now()->subDay()])->save();
        $this->app->forgetScopedInstances();
        [$d] = $this->parts($project, 1);
        $this->take($d)->assertForbidden()->assertJsonPath('reason', 'part_limit')->assertJsonPath('used', 3);
        $this->getJson('/api/auth/config')->assertJsonPath('data.partLimit.choirSongs', []);
    }

    public function test_a_guest_reads_the_free_plans_limit(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.partLimit', ['limit' => 2, 'since' => '2026-11-01', 'choirSongs' => []]);
    }

    /**
     * A blank song of their own, saved: its id.
     *
     * @param  array<string, mixed>  $with
     */
    private function ownSong(array $with = []): string
    {
        $id = (string) Str::uuid();
        $this->saveProject($id, 0, ['template' => null, 'title' => 'My song', 'createdAt' => self::NEW, ...$with])->assertOk();

        return $id;
    }

    /**
     * `$n` parts made on the device at `$at`, saved: their ids.
     *
     * @return list<string>
     */
    private function parts(string $project, int $n, string $at = self::NEW): array
    {
        $ids = [];

        for ($i = 0; $i < $n; $i++) {
            $ids[] = $id = (string) Str::uuid();
            $this->savePart($id, $project, 0, ['order' => $i, 'name' => 'Track '.($i + 1), 'templatePartKey' => null, 'createdAt' => $at])->assertOk();
        }

        return $ids;
    }

    private function take(string $part): TestResponse
    {
        return $this->startTake((string) Str::uuid(), $part, Wav::tone(0.5));
    }

    private function counted(string $kind): int
    {
        return (int) DB::table('usage_counts')->where('kind', $kind)->sum('count');
    }
}
