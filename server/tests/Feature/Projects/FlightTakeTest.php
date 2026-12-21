<?php

declare(strict_types=1);

namespace Tests\Feature\Projects;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Models\PartScore;
use App\Models\Take;
use App\Models\Template;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Support\CloudSave;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * Fly the Song's flight is a take (docs/kite-game-plan.md, "Flight as a take"; Hillel, 2026-12-21: "make sure we build it
 * so any song can be used and it acts like any other recording"): its `source` kept on the take and the board's score,
 * never a different kind of take; a flight that took a harmony fork isn't ranked (`paths`), and a ranked one is marked.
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

    public function test_a_flight_ranks_on_sings_terms_marked_and_a_forked_one_doesnt_rank(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $song = Template::query()->with('currentVersion')->where('slug', 'amazing-grace')->firstOrFail();
        $this->actingAs(User::factory()->create(['name' => 'Ana Ruiz', 'adult_confirmed_at' => now(), 'birth_year' => 1990, 'birth_month' => 5]));
        $score = fn (int $points, array $with = []): array => ['templateId' => 'amazing-grace', 'templateVersion' => (int) $song->currentVersion?->version, 'partKey' => 'soprano', 'scoringVersion' => (int) config('boards.scoring_version'), 'pitchDetectorVersion' => 1, 'score' => $points, 'mode' => 'record', 'keyOffset' => 0, 'speed' => 1, 'guideMuted' => true, 'timingChecked' => true, 'output' => 'wired', 'source' => 'flight', ...$with];

        $forked = $this->postJson('/api/boards/scores', $score(90, ['paths' => true]));
        $this->assertMatchesContract($forked, 'boards.scores.submit', 200);
        $forked->assertJsonPath('data.counted', false)->assertJsonPath('data.why', 'paths');
        $this->assertSame(0, PartScore::query()->count());

        // In the singer's own key, ranked as any take is (Hillel, 2026-12-22: "rank in any key").
        $this->postJson('/api/boards/scores', $score(84, ['keyOffset' => 3]))->assertJsonPath('data.counted', true);
        $this->assertSame('flight', PartScore::query()->sole()->source);
        $board = $this->getJson('/api/boards/amazing-grace/soprano?scope=friends');
        $this->assertMatchesContract($board, 'boards.show', 200);
        $board->assertJsonPath('data.entries.0.source', 'flight');
    }
}
