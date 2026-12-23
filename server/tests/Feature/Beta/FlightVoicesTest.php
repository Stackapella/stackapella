<?php

declare(strict_types=1);

namespace Tests\Feature\Beta;

use App\Actions\Beta\ForgetSinger;
use App\Actions\Beta\RevokeInvite;
use App\Enums\SubmissionStatus;
use App\Jobs\PublishFlightVoice;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\FlightVoice;
use App\Models\Template;
use App\Models\TemplateGuide;
use App\Models\TemplateVersion;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * A song's real tune in several keys, for Fly the Song only (docs/fly-easy-plan.md): an accepted take in another key, put there by
 * a press and taken out by one, never the song's voice, and gone with its singer.
 */
final class FlightVoicesTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private Template $song;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('media', ['url' => 'https://stackapella.test/media']);
        $this->song = $this->catalogue();
        $this->admin = User::factory()->admin()->create();
    }

    private function take(int $transpose, ?BetaSinger $singer = null, SubmissionStatus $status = SubmissionStatus::Accepted, string $part = 'soprano'): BetaSubmission
    {
        $singer ??= BetaSinger::factory()->accepted()->consented()->create();
        $assignment = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => $this->song->id, 'part_key' => $part, 'transpose' => $transpose]);
        $wav = Wav::tone(3.0);
        $key = 'beta/masters/'.uniqid('take', true).'.wav';
        Storage::disk('private')->put($key, $wav);

        return BetaSubmission::factory()->create([
            'beta_assignment_id' => $assignment->id, 'template_version_id' => $this->song->current_version_id, 'part_key' => $part, 'music_key' => $assignment->sungKey('G'),
            'status' => $status, 'master_key' => $key, 'sample_rate' => 48000, 'frames' => 144000, 'bytes' => strlen($wav), 'loudness_dbfs' => -20.0,
        ]);
    }

    /**
     * @return TestResponse<Response>
     */
    private function press(BetaSubmission $take, string $method = 'POST'): TestResponse
    {
        $this->actingAsAdmin($this->admin);

        return $this->json($method, "/api/admin/beta/submissions/{$take->sqid()}/flight");
    }

    /**
     * @return TestResponse<Response>
     */
    private function read(): TestResponse
    {
        return $this->getJson('/api/templates/amazing-grace/flight-voices');
    }

    public function test_an_accepted_take_in_another_key_plays_in_the_game_and_nowhere_else(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        [$lower, $higher] = [$this->take(-3, $singer), $this->take(3, $singer)];
        $this->assertMatchesContract($this->read(), 'templates.flightVoices', 200);
        $this->read()->assertJsonCount(0, 'data');

        $this->assertMatchesContract($this->press($lower), 'admin.beta.submissions.flight.use', 200);
        $this->press($higher)->assertOk();

        $voices = $this->read();
        $this->assertMatchesContract($voices, 'templates.flightVoices', 200);
        $voices->assertJsonCount(2, 'data')->assertJsonPath('data.0.transpose', -3)->assertJsonPath('data.1.transpose', 3)->assertJsonPath('data.0.frames', 144000)->assertJsonPath('data.0.credit', $singer->credit());
        $this->assertCount(2, Storage::disk('media')->allFiles('flight-voices'));
        $this->assertSame(['published', 'accepted'], [$lower->refresh()->publish_status, $lower->status->value]);

        // Never the song's voice: no guide, nothing in the catalogue or with the song's own.
        $this->assertSame(0, TemplateGuide::withAi()->count());
        $this->assertStringNotContainsString('flight-voices/', (string) $this->getJson('/api/templates')->assertOk()->getContent().$this->getJson('/api/templates/amazing-grace')->assertOk()->getContent());
        // Nothing of the take or its singer but what the game plays and the credit. (By its fields, never by looking for the take's id: a take and
        // a voice may have the same number, so the same id.)
        $this->assertSame(['id', 'partKey', 'transpose', 'url', 'sampleRate', 'frames', 'offsetFrames', 'credit', 'creditHandle'], array_keys((array) $voices->json('data.0')));
        $this->assertStringNotContainsString('beta/masters', (string) $voices->getContent());
    }

    public function test_it_is_taken_out_again_and_the_take_is_kept(): void
    {
        $take = $this->take(-3);
        $this->press($take)->assertOk();

        $gone = $this->press($take, 'DELETE');

        $this->assertMatchesContract($gone, 'admin.beta.submissions.flight.remove', 200);
        $gone->assertJsonPath('data.publish', 'none')->assertJsonPath('data.status', 'accepted');
        $this->read()->assertJsonCount(0, 'data');
        $this->assertSame([], Storage::disk('media')->allFiles());
        Storage::disk('private')->assertExists($take->master_key);
        $this->press($take, 'DELETE')->assertOk();
        // And in again.
        $this->press($take)->assertOk();
        $this->read()->assertJsonCount(1, 'data');
    }

    public function test_a_key_has_one_voice_the_last_one_put_there(): void
    {
        [$first, $second] = [$this->take(-3), $this->take(-3)];
        $this->press($first)->assertOk();
        $was = FlightVoice::query()->firstOrFail()->media_key;

        $this->press($second)->assertOk();

        $this->assertSame($second->id, FlightVoice::query()->sole()->beta_submission_id);
        $this->assertSame('none', $first->refresh()->publish_status);
        Storage::disk('media')->assertMissing($was);
        $this->assertCount(1, Storage::disk('media')->allFiles('flight-voices'));
    }

    public function test_only_an_accepted_take_in_another_key_goes_there(): void
    {
        foreach ([$this->take(0), $this->take(-3, status: SubmissionStatus::Submitted), $this->take(-3, status: SubmissionStatus::Rejected)] as $take) {
            $this->assertMatchesContract($this->press($take), 'admin.beta.submissions.flight.use', 409);
        }

        $pruned = $this->take(-3);
        $pruned->forceFill(['master_key' => ''])->save();
        $this->press($pruned)->assertStatus(409);
        $this->assertMatchesContract($this->press($this->take(0), 'DELETE'), 'admin.beta.submissions.flight.remove', 409);

        // Admins only.
        $take = $this->take(3);
        $this->actingAs(User::factory()->create())->postJson("/api/admin/beta/submissions/{$take->sqid()}/flight")->assertForbidden();
        $this->assertSame(0, FlightVoice::query()->count());
    }

    public function test_taken_back_while_its_file_waits_nothing_is_published(): void
    {
        Queue::fake([PublishFlightVoice::class]);
        $take = $this->take(-3);
        $this->press($take)->assertOk()->assertJsonPath('data.publish', 'pending');
        $this->press($take, 'DELETE')->assertOk();

        app()->call([new PublishFlightVoice($take->id), 'handle']);

        $this->assertSame(0, FlightVoice::query()->count());
        $this->assertSame([], Storage::disk('media')->allFiles());

        // A file that couldn't be made says so, and can be asked for again.
        $this->press($take)->assertOk();
        (new PublishFlightVoice($take->id))->failed();
        $this->assertSame('failed', $take->refresh()->publish_status);
        $this->press($take)->assertOk()->assertJsonPath('data.publish', 'pending');
    }

    public function test_it_goes_with_a_forgotten_singer_and_stays_when_their_access_ends(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $take = $this->take(-3, $singer);
        $this->press($take)->assertOk();

        // As their guides do (RevokeInvite).
        app(RevokeInvite::class)->handle($singer, $this->admin);
        $this->read()->assertJsonCount(1, 'data');

        app(ForgetSinger::class)->handle($singer->refresh(), $this->admin);

        $this->read()->assertJsonCount(0, 'data');
        $this->assertSame([], Storage::disk('media')->allFiles());
        $this->assertSame(0, FlightVoice::query()->count());
        $this->press($take->refresh())->assertStatus(409);
    }

    public function test_only_where_the_song_may_be_sung_and_a_hidden_song_only_for_staff(): void
    {
        $this->press($this->take(-3))->assertOk();

        $this->assertMatchesContract($this->getJson('/api/templates/no-such-song/flight-voices'), 'templates.flightVoices', 404);

        $this->song->forceFill(['withdrawn_at' => now()])->save();
        $this->actingAsAdmin($this->admin);
        $this->read()->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs(User::factory()->create());
        $this->read()->assertNotFound();
    }

    public function test_a_new_version_with_the_same_notes_keeps_them_and_one_with_other_notes_does_not(): void
    {
        $this->press($this->take(-3))->assertOk();
        $data = (array) $this->song->currentVersion?->data;
        $words = TemplateVersion::factory()->create(['template_id' => $this->song->id, 'version' => 98, 'reviewed' => true, 'data' => [...$data, 'description' => 'New words about it']]);
        $this->song->forceFill(['current_version_id' => $words->id])->save();
        $this->read()->assertJsonCount(1, 'data');

        $slower = TemplateVersion::factory()->create(['template_id' => $this->song->id, 'version' => 99, 'reviewed' => true, 'data' => [...$data, 'tempo' => 40]]);
        $this->song->forceFill(['current_version_id' => $slower->id])->save();
        $this->read()->assertJsonCount(0, 'data');
    }

    /** Twinkle's alto, tenor and bass get a new note each (2026-12-23): the tune recorded in other keys still sings the song. */
    public function test_a_new_version_that_moves_another_part_keeps_the_tune_and_drops_that_part(): void
    {
        foreach ([-3, -2, 2] as $transpose) {
            $this->press($this->take($transpose))->assertOk();
        }
        $this->press($this->take(-2, part: 'alto'))->assertOk();
        $this->read()->assertJsonCount(4, 'data');
        $data = (array) $this->song->currentVersion?->data;
        $data['parts'] = array_map(static function (array $part): array {
            if ($part['key'] === 'alto') {
                $part['guide']['notes'][0]['pitch']++;
            }

            return $part;
        }, (array) $data['parts']);
        $moved = TemplateVersion::factory()->create(['template_id' => $this->song->id, 'version' => 98, 'reviewed' => true, 'data' => $data]);
        $this->song->forceFill(['current_version_id' => $moved->id])->save();

        $voices = (array) $this->read()->assertOk()->json('data');
        $this->assertSame([['soprano', -3], ['soprano', -2], ['soprano', 2]], array_map(static fn (array $voice): array => [$voice['partKey'], $voice['transpose']], $voices), 'The tune in every key it was recorded in; the alto sings other notes now.');
    }

    public function test_the_migration_runs_twice_over_rows_already_there(): void
    {
        $this->press($this->take(-3))->assertOk();
        $before = DB::table('flight_voices')->get();

        (require database_path('migrations/2026_12_23_300000_create_flight_voices.php'))->up();

        $this->assertTrue(Schema::hasTable('flight_voices'));
        $this->assertEquals($before, DB::table('flight_voices')->get());
    }
}
