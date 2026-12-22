<?php

declare(strict_types=1);

namespace Tests\Feature\Beta;

use App\Actions\Templates\CarryVoicesOver;
use App\Enums\SubmissionStatus;
use App\Jobs\PublishGuide;
use App\Models\AuditLog;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\Template;
use App\Models\TemplateGuide;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Support\Beta\GuideOverview;
use App\Support\Templates\SongKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * A part asked for in another key than the song's (Hillel, 2026-12-22): sung and sent in that key, kept for him to
 * download, and never the song's voice, whichever way it's tried.
 */
final class OtherKeyTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private Template $song;

    private ?User $admin = null;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('media', ['url' => 'https://stackapella.test/media']);
        $this->song = $this->catalogue();
    }

    /** The one admin, however often they're needed. */
    private function asAdmin(): static
    {
        $this->admin = $this->actingAsAdmin($this->admin);

        return $this;
    }

    private function asked(BetaSinger $singer, string $part, int $transpose): BetaAssignment
    {
        return BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => $this->song->id, 'part_key' => $part, 'transpose' => $transpose, 'minutes' => 30]);
    }

    /** A take of it waiting for review, with its WAV where the masters are. */
    private function sent(BetaAssignment $assignment, SubmissionStatus $status = SubmissionStatus::Submitted): BetaSubmission
    {
        $wav = Wav::tone(3.0);
        $key = 'beta/masters/'.uniqid('take', true).'.wav';
        Storage::disk('private')->put($key, $wav);

        return BetaSubmission::factory()->create([
            'beta_assignment_id' => $assignment->id, 'template_version_id' => $this->song->current_version_id, 'part_key' => $assignment->part_key,
            'music_key' => $assignment->sungKey('G'), 'status' => $status, 'master_key' => $key, 'sample_rate' => 48000, 'frames' => 144000, 'bytes' => strlen($wav), 'loudness_dbfs' => -20.0,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function take(BetaAssignment $assignment, ?string $key): array
    {
        return ['assignmentId' => $assignment->sqid(), 'templateVersion' => $this->song->currentVersion?->version, 'key' => $key, 'sampleRate' => 48000, 'frames' => 48000, 'latencyFrames' => 960, 'bytes' => 96044, 'sha256' => str_repeat('a', 64), 'scores' => ['pitchPercent' => 95, 'timingPercent' => 95, 'verdict' => 'ready']];
    }

    public function test_keys_move_as_the_app_moves_them(): void
    {
        $this->assertSame('E', SongKey::moved('G', -3));
        $this->assertSame('G', SongKey::moved('G', 0));
        $this->assertSame('Bm', SongKey::moved('Am', 2));
        $this->assertSame('Bb', SongKey::moved('Eb', 7));
        $this->assertSame('C', SongKey::moved('Db', -1));
        $this->assertSame('Db', SongKey::moved('Db', 0));
        $this->assertSame('D dorian', SongKey::moved('D dorian', 2));
    }

    public function test_a_part_is_asked_for_once_in_each_key(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $url = "/api/admin/beta/singers/{$singer->sqid()}/assignments";
        $alto = ['templateId' => 'amazing-grace', 'partKey' => 'alto', 'minutes' => 25];

        $own = $this->asAdmin()->postJson($url, $alto);
        $this->assertMatchesContract($own, 'admin.beta.assignments.create', 201);
        $own->assertJsonPath('data.transpose', 0)->assertJsonPath('data.key', null);

        $lower = $this->asAdmin()->postJson($url, [...$alto, 'transpose' => -3]);
        $this->assertMatchesContract($lower, 'admin.beta.assignments.create', 201);
        $lower->assertJsonPath('data.transpose', -3)->assertJsonPath('data.key', 'E');

        $this->asAdmin()->postJson($url, $alto)->assertStatus(422)->assertJsonValidationErrors('partKey');
        $this->asAdmin()->postJson($url, [...$alto, 'transpose' => -3])->assertStatus(422)->assertJsonValidationErrors('partKey');
        $this->asAdmin()->postJson($url, [...$alto, 'transpose' => 8])->assertStatus(422)->assertJsonValidationErrors('transpose');
        $this->assertSame([-3, 0], BetaAssignment::query()->orderBy('transpose')->pluck('transpose')->all());
    }

    public function test_an_invite_may_ask_for_parts_in_another_key(): void
    {
        $alto = ['templateId' => 'amazing-grace', 'partKey' => 'alto', 'minutes' => 25];
        $form = ['name' => 'Ada Example', 'email' => 'ada@example.com'];

        $this->asAdmin()->postJson('/api/admin/beta/singers', [...$form, 'parts' => [[...$alto, 'transpose' => -3], [...$alto, 'transpose' => -3]]])->assertStatus(422);
        $made = $this->asAdmin()->postJson('/api/admin/beta/singers', [...$form, 'parts' => [[...$alto, 'transpose' => -3], $alto]]);

        $this->assertMatchesContract($made, 'admin.beta.singers.create', 201);
        $this->assertSame(['alto:-3', 'alto:0'], BetaAssignment::query()->orderBy('id')->get()->map(fn (BetaAssignment $a): string => $a->part_key.':'.$a->transpose)->all());
    }

    public function test_my_parts_says_the_key_and_offers_no_voice_sung_in_another(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $this->asked($singer, 'alto', 0);
        $this->asked($singer, 'alto', -3);
        TemplateGuide::factory()->create(['template_version_id' => $this->song->current_version_id, 'part_key' => 'bass']);

        $response = $this->asSinger($singer)->getJson('/api/beta/parts');

        $this->assertMatchesContract($response, 'beta.parts.list', 200);
        $response->assertJsonPath('data.0.key', 'E')->assertJsonPath('data.0.transpose', -3)->assertJsonPath('data.0.template.key', 'G')->assertJsonCount(0, 'data.0.guides')
            ->assertJsonPath('data.1.key', 'G')->assertJsonPath('data.1.transpose', 0)->assertJsonCount(1, 'data.1.guides');
    }

    public function test_a_take_is_sent_in_the_key_it_was_asked_for(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $lower = $this->asked($singer, 'alto', -3);
        $own = $this->asked($singer, 'alto', 0);

        foreach ([[$lower, 'G'], [$lower, 'Eb'], [$lower, null], [$own, 'E']] as [$assignment, $key]) {
            $this->asSinger($singer)->postJson('/api/beta/submissions', $this->take($assignment, $key))->assertStatus(422)->assertJsonValidationErrors('key');
        }

        $this->assertMatchesContract($this->asSinger($singer)->postJson('/api/beta/submissions', $this->take($lower, 'E')), 'beta.submissions.create', 201);
        $this->assertMatchesContract($this->asSinger($singer)->postJson('/api/beta/submissions', $this->take($own, 'G')), 'beta.submissions.create', 201);
        $this->assertSame(['E', 'G'], BetaSubmission::query()->orderBy('id')->pluck('music_key')->all());
    }

    public function test_an_accepted_take_in_another_key_is_kept_to_download_and_never_published(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create(['hourly_rate_cents' => 3000]);
        $take = $this->sent($this->asked($singer, 'alto', -3));
        // Two more takes of the part wait, in the song's own key: neither is passed over for it.
        $waiting = $this->sent($this->asked($singer, 'alto', 0));

        $accepted = $this->asAdmin()->postJson("/api/admin/beta/submissions/{$take->sqid()}/accept", ['makeDefault' => true]);

        $this->assertMatchesContract($accepted, 'admin.beta.submissions.accept', 200);
        $accepted->assertJsonPath('data.status', 'accepted')->assertJsonPath('data.publish', 'none')->assertJsonPath('data.guide', null)->assertJsonPath('data.transpose', -3)->assertJsonPath('data.template.key', 'E');
        $this->assertSame(0, TemplateGuide::withAi()->count());
        $this->assertSame([], Storage::disk('media')->allFiles());
        $this->assertSame(SubmissionStatus::Submitted, $waiting->refresh()->status);
        // Asked for and accepted, so owed as agreed: half an hour at 30 an hour.
        $this->assertSame(1500, $take->refresh()->payable_cents);

        // The clean WAV, as it was sent.
        $shown = $this->asAdmin()->getJson("/api/admin/beta/submissions/{$take->sqid()}");
        $this->assertMatchesContract($shown, 'admin.beta.submissions.show', 200);
        $this->assertStringContainsString($take->master_key, (string) $shown->json('master.downloadUrl'));
        Storage::disk('private')->assertExists($take->master_key);

        // Its singer isn't the part's voice, anywhere.
        $this->asSinger($singer)->getJson('/api/beta/parts')->assertJsonPath('data.1.status', 'accepted');
        $this->getJson('/api/beta/me')->assertJsonPath('data.voiceOfParts', 0);
    }

    public function test_no_other_way_publishes_it_either(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $take = $this->sent($this->asked($singer, 'alto', -3), SubmissionStatus::Accepted);

        // Publish again.
        $refused = $this->asAdmin()->postJson("/api/admin/beta/submissions/{$take->sqid()}/publish");
        $this->assertMatchesContract($refused, 'admin.beta.submissions.publish', 409);

        // The job itself, however it was queued.
        PublishGuide::dispatchSync($take->id, true);

        // A new version of the song with the same notes: voices and waiting takes move to it, this one doesn't.
        $new = TemplateVersion::factory()->create(['template_id' => $this->song->id, 'version' => 99, 'reviewed' => true, 'data' => $this->song->currentVersion?->data]);
        $was = $take->template_version_id;
        $this->song->forceFill(['current_version_id' => $new->id])->save();
        app(CarryVoicesOver::class)->handle();

        $this->assertSame($was, $take->refresh()->template_version_id);
        $this->assertSame(0, TemplateGuide::withAi()->count());
        $this->assertSame([], Storage::disk('media')->allFiles());
        $this->assertSame('none', $take->publish_status);
    }

    public function test_choosing_the_songs_voice_passes_over_no_take_in_another_key(): void
    {
        Queue::fake([PublishGuide::class]);
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $lower = $this->sent($this->asked($singer, 'alto', -3));
        $own = $this->sent($this->asked(BetaSinger::factory()->accepted()->consented()->create(), 'alto', 0));
        $rival = $this->sent($this->asked($singer, 'alto', 0));

        $this->asAdmin()->postJson("/api/admin/beta/submissions/{$own->sqid()}/accept", ['makeDefault' => true])->assertOk()->assertJsonPath('data.publish', 'pending');

        Queue::assertPushed(PublishGuide::class, 1);
        $this->assertSame(SubmissionStatus::NotChosen, $rival->refresh()->status);
        $this->assertSame(SubmissionStatus::Submitted, $lower->refresh()->status);
    }

    public function test_the_part_still_needs_its_own_voice_while_the_take_waits_for_review(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $take = $this->sent($this->asked($singer, 'alto', -3));
        $needs = fn (): array => collect(app(GuideOverview::class)->templates('amazing-grace')[0]['parts'])->firstWhere('key', 'alto')['needs'];

        $this->assertSame([$take->sqid()], array_column($needs()['review'], 'submission'));
        $this->assertSame([false, true, []], [$needs()['voiced'], $needs()['unassigned'], $needs()['singers']]);

        $take->forceFill(['status' => SubmissionStatus::Accepted])->save();
        $this->assertSame([[], false, true], [$needs()['review'], $needs()['changed'], $needs()['unassigned']]);
    }

    public function test_the_review_queue_groups_it_by_its_key(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $lower = $this->sent($this->asked($singer, 'alto', -3));
        $own = $this->sent($this->asked($singer, 'alto', 0));
        TemplateGuide::factory()->create(['template_version_id' => $this->song->current_version_id, 'part_key' => 'alto', 'is_default' => true]);
        TemplateGuide::factory()->create(['template_version_id' => $this->song->current_version_id, 'part_key' => 'bass', 'is_default' => true]);

        $list = $this->asAdmin()->getJson('/api/admin/beta/submissions?status=waiting&groupBy=part');

        $this->assertMatchesContract($list, 'admin.beta.submissions.list', 200);
        $groups = collect((array) $list->json('meta.groups'))->keyBy('transpose');
        $this->assertSame([[$lower->sqid()], 'E', null], [$groups[-3]['takes'], $groups[-3]['key'], $groups[-3]['guide']]);
        $this->assertSame([[$own->sqid()], 'G'], [$groups[0]['takes'], $groups[0]['key']]);
        $this->assertNotNull($groups[0]['guide']);

        // No voice in the song's own key is played beside it.
        $this->asAdmin()->getJson("/api/admin/beta/submissions/{$lower->sqid()}")->assertJsonCount(0, 'otherParts');
        $this->asAdmin()->getJson("/api/admin/beta/submissions/{$own->sqid()}")->assertJsonCount(1, 'otherParts');
    }

    public function test_an_earlier_take_is_handed_to_its_own_singer_only(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $take = $this->sent($this->asked($singer, 'alto', -3));
        $this->asked($singer, 'soprano', -3);
        $other = BetaSinger::factory()->accepted()->consented()->create();
        $this->asked($other, 'soprano', -3);

        // Theirs, before anyone reviews it, by a link that ends.
        $mine = $this->asSinger($singer)->getJson('/api/beta/parts');
        $this->assertMatchesContract($mine, 'beta.parts.list', 200);
        $alto = collect((array) $mine->json('data'))->firstWhere('partKey', 'alto');
        $this->assertStringContainsString($take->master_key, (string) $alto['latestSubmission']['url']);
        $this->assertSame($this->song->currentVersion?->version, $alto['latestSubmission']['templateVersion']);

        // Another singer of the same song and key, someone who sings nothing for us, and nobody.
        $this->assertStringNotContainsString($take->master_key, (string) $this->asSinger($other)->getJson('/api/beta/parts')->assertOk()->getContent());
        $this->assertStringNotContainsString($take->master_key, (string) $this->actingAs(User::factory()->create())->getJson('/api/beta/parts')->assertForbidden()->getContent());

        // Ended: no longer theirs to fetch here.
        $singer->forceFill(['revoked_at' => now()])->save();
        $this->asSinger($singer)->getJson('/api/beta/parts')->assertForbidden();
    }

    public function test_the_singers_list_reads_the_songs_keys_together(): void
    {
        $songs = Template::query()->official()->whereNotNull('current_version_id')->with('currentVersion')->orderBy('id')->limit(6)->get();

        foreach ($songs as $song) {
            BetaAssignment::factory()->create(['beta_singer_id' => BetaSinger::factory()->accepted()->consented()->create()->id, 'template_id' => $song->id, 'part_key' => 'alto', 'transpose' => 2]);
        }

        $list = $this->asAdmin()->getJson('/api/admin/beta/singers'); // the tests refuse the same query again and again

        $this->assertMatchesContract($list, 'admin.beta.singers.list', 200);
        $this->assertSame(
            $songs->map(static fn (Template $song): string => SongKey::moved((string) $song->currentVersion?->data['key'], 2))->reverse()->values()->all(),
            collect((array) $list->json('data'))->pluck('assignments.0.key')->all(),
        );
    }

    public function test_the_key_asked_for_is_written_in_the_log(): void
    {
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $this->asAdmin()->postJson("/api/admin/beta/singers/{$singer->sqid()}/assignments", ['templateId' => 'amazing-grace', 'partKey' => 'alto', 'transpose' => -3])->assertCreated();

        $this->assertSame(-3, AuditLog::query()->where('action', 'beta.assigned')->firstOrFail()->after['transpose']);
    }

    /**
     * The keys (half steps) of the tenor's requests in this singer's own list.
     *
     * @return list<int>
     */
    private function tenorsShown(BetaSinger $singer): array
    {
        $list = $this->asSinger($singer)->getJson('/api/beta/parts');
        $this->assertMatchesContract($list, 'beta.parts.list', 200);

        return collect((array) $list->json('data'))->where('partKey', 'tenor')->pluck('transpose')->map(static fn (mixed $t): int => is_int($t) ? $t : 99)->sort()->values()->all();
    }

    /** The tenor asked for in the song's own key in November, and its one take not used. */
    private function closedInNovember(BetaSinger $singer): BetaAssignment
    {
        $old = $this->asked($singer, 'tenor', 0);
        $old->forceFill(['asked_at' => '2026-11-02 10:00:00', 'created_at' => '2026-11-02 10:00:00'])->save();
        $this->sent($old, SubmissionStatus::Rejected)->forceFill(['created_at' => '2026-11-05 10:00:00', 'reviewed_at' => '2026-11-06 10:00:00'])->save();

        return $old;
    }

    public function test_an_old_request_gives_way_to_the_same_part_asked_for_since_in_another_key(): void
    {
        $this->travelTo('2026-12-22 20:00:00');
        [$singer] = $this->singerWithAlto();
        $old = $this->closedInNovember($singer);
        $this->assertSame([0], $this->tenorsShown($singer), 'nothing newer: it shows, as before');

        $new = $this->asked($singer, 'tenor', -3); // no asked_at: when it was made counts
        $this->assertSame([-3], $this->tenorsShown($singer), 'only what is needed now');
        $new->forceFill(['asked_at' => now()])->save();
        $this->assertSame([-3], $this->tenorsShown($singer));

        // Nothing is deleted, and Admin still shows both.
        $this->assertSame(1, $old->submissions()->count());
        $listed = collect((array) $this->asAdmin()->getJson('/api/admin/beta/singers')->assertOk()->json('data'))->firstWhere('id', $singer->sqid());
        $this->assertCount(2, collect((array) data_get($listed, 'assignments'))->where('partKey', 'tenor'));

        // Asked for again since: it comes back, beside the other.
        $this->travel(1)->hours();
        $old->forceFill(['asked_again_at' => now(), 'asked_again_note' => 'Once more?'])->save();
        $this->assertSame([-3, 0], $this->tenorsShown($singer));
    }

    public function test_another_part_or_song_or_singer_hides_nothing(): void
    {
        $this->travelTo('2026-12-22 20:00:00');
        [$singer] = $this->singerWithAlto();
        $this->closedInNovember($singer);
        $this->asked($singer, 'bass', -3);
        $this->asked(BetaSinger::factory()->create(), 'tenor', -3);
        $this->assertSame([0], $this->tenorsShown($singer));

        $chosen = $this->asked($singer, 'tenor', -2);
        $chosen->forceFill(['chosen_at' => now()])->save();
        $this->assertSame([-2, 0], $this->tenorsShown($singer), 'what they chose themselves replaces nothing Hillel asked for');
    }

    public function test_one_part_asked_for_in_several_keys_together_shows_them_all(): void
    {
        $this->travelTo('2026-12-22 20:00:00');
        [$singer] = $this->singerWithAlto();
        $asked = [];

        foreach ([-4, -2, 0, 3] as $second => $transpose) {
            $asked[$transpose] = $this->asked($singer, 'tenor', $transpose);
            $asked[$transpose]->forceFill(['asked_at' => now()->addSeconds($second), 'created_at' => now()->addSeconds($second)])->save();
        }

        $this->assertSame([-4, -2, 0, 3], $this->tenorsShown($singer));

        // Whatever becomes of one of them, the four stay: sent, asked for again, accepted, or not used after all were asked for.
        $this->travel(2)->days();
        $take = $this->sent($asked[-4]);

        foreach ([SubmissionStatus::Submitted, SubmissionStatus::Retake, SubmissionStatus::Accepted, SubmissionStatus::Rejected] as $status) {
            $take->forceFill(['status' => $status, 'reviewed_at' => $status === SubmissionStatus::Submitted ? null : now()])->save();
            $this->assertSame([-4, -2, 0, 3], $this->tenorsShown($singer), $status->value);
        }
    }

    public function test_a_take_sent_accepted_or_asked_for_again_is_never_left_out(): void
    {
        $this->travelTo('2026-12-22 20:00:00');
        [$singer] = $this->singerWithAlto();
        $take = $this->closedInNovember($singer)->submissions()->firstOrFail();
        $this->asked($singer, 'tenor', -3);

        foreach ([SubmissionStatus::Submitted, SubmissionStatus::InReview, SubmissionStatus::Accepted, SubmissionStatus::Retake] as $status) {
            $take->forceFill(['status' => $status])->save();
            $this->assertSame([-3, 0], $this->tenorsShown($singer), $status->value);
        }
    }
}
