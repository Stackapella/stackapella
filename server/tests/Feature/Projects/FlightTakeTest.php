<?php

declare(strict_types=1);

namespace Tests\Feature\Projects;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Models\BellItem;
use App\Models\MonthlyScore;
use App\Models\Part;
use App\Models\PartScore;
use App\Models\Project;
use App\Models\Take;
use App\Models\Template;
use App\Models\User;
use App\Support\Boards\Daily;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Support\CloudSave;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * Fly the Song's flight is a take (docs/kite-game-plan.md, "Flight as a take"; Hillel, 2026-12-21: "make sure we build it
 * so any song can be used and it acts like any other recording"): its `source` kept on the take,
 * never a different kind of take. It's no part of the competition, though (Hillel, 2026-12-23): no board, bell or challenge.
 */
final class FlightTakeTest extends TestCase
{
    use CloudSave;
    use RefreshDatabase;

    public function test_a_flights_take_is_kept_as_any_take_and_says_where_it_was_sung(): void
    {
        $this->owner();
        [, $part] = $this->projectWithPart();
        $flown = (string) Str::uuid();

        $created = $this->startTake($flown, $part, Wav::tone(0.5), ['source' => 'flight']);
        $this->assertMatchesContract($created, 'takes.create', 201);
        $created->assertJsonPath('data.source', 'flight')->assertJsonPath('data.played', false);
        $this->assertSame('flight', Take::query()->where('uuid', $flown)->value('source'));

        // Sing's, as ever: no source sent, `sing` said.
        $sung = (string) Str::uuid();
        $this->startTake($sung, $part, Wav::tone(0.5))->assertCreated()->assertJsonPath('data.source', 'sing');
        $this->assertNull(Take::query()->where('uuid', $sung)->value('source'));
        $this->startTake((string) Str::uuid(), $part, Wav::tone(0.5), ['source' => 'karaoke'])->assertJsonValidationErrors('source');
    }

    /** Hillel, 2026-12-23: "we don't show all the rings for quicker notes ... we keep that separate from the competition part". */
    public function test_a_flight_is_never_ranked_even_when_its_take_is_sent_as_sung(): void
    {
        $this->owner();
        [$project, $part] = $this->projectWithPart();
        $song = $this->song();
        Project::query()->where('uuid', $project)->update(['template_slug' => 'amazing-grace']);
        Part::query()->where('uuid', $part)->update(['template_part_key' => 'soprano']);

        $said = $this->postJson('/api/boards/scores', $this->score($song, 90, ['source' => 'flight']));
        $this->assertMatchesContract($said, 'boards.scores.submit', 200);
        $said->assertJsonPath('data.counted', false)->assertJsonPath('data.why', 'flight')->assertJsonPath('data.best', null);

        foreach (['flight' => false, 'sing' => true] as $source => $counts) {
            $take = (string) Str::uuid();
            $this->startTake($take, $part, Wav::tone(0.5), ['source' => $source])->assertCreated();
            Take::query()->where('uuid', $take)->update(['status' => Take::READY]);
            $this->postJson('/api/boards/scores', $this->score($song, 90, ['takeId' => $take]))
                ->assertJsonPath('data.counted', $counts)->assertJsonPath('data.why', $counts ? null : 'flight');
        }

        $this->assertSame(1, PartScore::query()->count());
    }

    public function test_a_flight_ranked_before_is_on_no_board_and_a_sung_score_takes_its_place(): void
    {
        $song = $this->song();
        [$ana, $ben] = [$this->adult('Ana Ruiz'), $this->adult('Ben Ito')];
        $flown = PartScore::factory()->create(['user_id' => $ana->id, 'template_id' => $song->id, 'template_version_id' => (int) $song->current_version_id, 'part_key' => 'soprano', 'score' => 95]);
        $flown->forceFill(['source' => 'flight'])->save();
        MonthlyScore::factory()->create(['user_id' => $ana->id, 'template_version_id' => (int) $song->current_version_id, 'part_key' => 'soprano', 'score' => 95]);
        $boards = ['scope=friends', 'scope=global', 'scope=friends&period=month', 'scope=global&period=month'];

        // Friends by a challenge, whose link says nothing of the flight.
        $token = $this->actingAs($ana)->postJson('/api/boards/challenges', ['templateId' => 'amazing-grace', 'partKey' => 'soprano'])->json('data.token');
        $this->actingAs($ben)->getJson('/api/boards/challenges/'.$token)->assertOk()->assertJsonPath('data.score', null);
        $this->postJson('/api/boards/challenges/'.$token.'/accept')->assertOk();

        foreach ([$ana, $ben] as $viewer) {
            foreach ($boards as $board) {
                $this->actingAs($viewer)->getJson('/api/boards/amazing-grace/soprano?'.$board)->assertOk()->assertJsonPath('data.entries', [])->assertJsonPath('data.you', null);
            }
        }

        // Nobody is told they were beaten on a flight, nor by one.
        $this->actingAs($ben)->postJson('/api/boards/scores', $this->score($song, 60))->assertJsonPath('data.counted', true);
        $this->actingAs($ana)->postJson('/api/boards/scores', $this->score($song, 99, ['source' => 'flight']))->assertJsonPath('data.why', 'flight');
        $this->assertSame(0, BellItem::query()->where('kind', 'board_beaten')->count());

        // Lower than the flight, and their first here all the same.
        $this->postJson('/api/boards/scores', $this->score($song, 70))->assertJsonPath('data.counted', true)
            ->assertJsonPath('data.improved', true)->assertJsonPath('data.before', null)->assertJsonPath('data.best', 70);
        $this->assertSame([$ben->id], BellItem::query()->where('kind', 'board_beaten')->pluck('user_id')->all());

        foreach ($boards as $board) {
            $shown = $this->getJson('/api/boards/amazing-grace/soprano?'.$board);
            $this->assertMatchesContract($shown, 'boards.show', 200);
            $shown->assertJsonPath('data.entries.0.score', 70)->assertJsonPath('data.you.score', 70)->assertJsonCount(2, 'data.entries');
        }

        $this->getJson('/api/boards/challenges/'.$token)->assertJsonPath('data.score', 70);
    }

    public function test_a_flight_isnt_the_daily_challenge_sung(): void
    {
        $this->song();
        $pick = Daily::pick(Daily::today());
        $this->assertNotNull($pick);
        $this->actingAs($this->adult('Ana Ruiz'));
        $send = fn (array $with): TestResponse => $this->postJson('/api/boards/scores', [...$this->score($pick['template'], 90, $with), 'templateVersion' => $pick['version']->version, 'partKey' => $pick['part'], 'daily' => Daily::today()]);

        $send(['source' => 'flight'])->assertJsonPath('data.daily.counted', false)->assertJsonPath('data.daily.best', null);
        $this->getJson('/api/boards/daily?scope=friends')->assertOk()->assertJsonPath('data.days', []);
        $send([])->assertJsonPath('data.daily.counted', true);
    }

    private function song(): Template
    {
        app(SyncOfficialTemplates::class)->handle();

        return Template::query()->with('currentVersion')->where('slug', 'amazing-grace')->firstOrFail();
    }

    private function adult(string $name): User
    {
        return User::factory()->create(['name' => $name, 'adult_confirmed_at' => now(), 'birth_year' => 1990, 'birth_month' => 5, 'board_global_at' => now()]);
    }

    /**
     * @param  array<string, mixed>  $with
     * @return array<string, mixed>
     */
    private function score(Template $song, int $points, array $with = []): array
    {
        return ['templateId' => $song->slug, 'templateVersion' => (int) $song->currentVersion?->version, 'partKey' => 'soprano', 'scoringVersion' => (int) config('boards.scoring_version'), 'pitchDetectorVersion' => 1, 'score' => $points,
            'mode' => 'record', 'keyOffset' => 0, 'speed' => 1, 'guideMuted' => true, 'timingChecked' => true, 'output' => 'wired', ...$with];
    }
}
