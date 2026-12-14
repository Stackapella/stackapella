<?php

declare(strict_types=1);

namespace Tests\Feature\Beta;

use App\Actions\Beta\ForgetSinger;
use App\Actions\Courses\CourseClips;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\CourseClip;
use App\Models\User;
use App\Services\Audio\Ffmpeg;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * The courses' real-voice clips: synced from clips.json, asked of a beta singer like a part,
 * recorded, accepted and published for the course's steps.
 */
final class CourseClipsTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    /**
     * @param  list<mixed>  $clips
     * @return list<string>
     */
    private function sync(array $clips): array
    {
        $path = sys_get_temp_dir().'/clips-'.getmypid().'.json';
        file_put_contents($path, (string) json_encode(['clips' => $clips]));
        config(['templates.clips' => $path]);

        try {
            return app(CourseClips::class)->sync();
        } finally {
            unlink($path);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function hold(string $id): array
    {
        return ['id' => $id, 'course' => 'vibrato', 'lesson' => 'vib-1-hear', 'step' => 2, 'sing' => ['en' => 'One held "ah" with easy vibrato'], 'pitch' => ['step' => 0], 'seconds' => 3, 'style' => 'vibrato'];
    }

    /**
     * @return array{0: BetaSinger, 1: BetaAssignment, 2: CourseClip}
     */
    private function singerWithClip(): array
    {
        $clip = CourseClip::factory()->create(['slot' => 'vibrato.hold']);
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $assignment = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => null, 'part_key' => null, 'course_clip_id' => $clip->id]);

        return [$singer, $assignment, $clip];
    }

    public function test_the_sync_makes_updates_and_retires_slots_and_names_bad_entries(): void
    {
        $problems = $this->sync([$this->hold('vibrato.hold'), $this->hold('vibrato.wobble'), ['id' => 'Vibrato Bad', 'course' => 'vibrato'], [...$this->hold('vibrato.hold'), 'seconds' => 2], [...$this->hold('vibrato.range'), 'pitch' => ['low' => 3, 'high' => 1]]]);

        $this->assertCount(3, $problems);
        $this->assertStringContainsString('the id is used twice', implode("\n", $problems));
        $this->assertSame(['vibrato.hold', 'vibrato.wobble'], CourseClip::query()->orderBy('slot')->pluck('slot')->all());
        $this->assertSame(3.0, (float) CourseClip::query()->where('slot', 'vibrato.hold')->firstOrFail()->brief['seconds']);

        // The wobble leaves the file: retired, not deleted; it comes back when it's listed again.
        $this->assertSame([], $this->sync([[...$this->hold('vibrato.hold'), 'sing' => ['en' => 'Two held notes']]]));
        $this->assertNotNull(CourseClip::query()->where('slot', 'vibrato.wobble')->firstOrFail()->retired_at);
        $this->assertSame('Two held notes', CourseClip::query()->where('slot', 'vibrato.hold')->firstOrFail()->brief['sing']['en']);

        $this->sync([$this->hold('vibrato.hold'), $this->hold('vibrato.wobble')]);
        $this->assertNull(CourseClip::query()->where('slot', 'vibrato.wobble')->firstOrFail()->retired_at);
    }

    public function test_hillel_asks_a_singer_for_a_clip_once(): void
    {
        $this->actingAsAdmin();
        CourseClip::factory()->create(['slot' => 'vibrato.hold']);
        $singer = BetaSinger::factory()->accepted()->create();

        $created = $this->postJson("/api/admin/beta/singers/{$singer->sqid()}/assignments", ['clipId' => 'vibrato.hold', 'minutes' => 10]);
        $this->assertMatchesContract($created, 'admin.beta.assignments.create', 201);
        $created->assertJsonPath('data.kind', 'clip')->assertJsonPath('data.clipId', 'vibrato.hold')->assertJsonPath('data.templateId', null);

        $again = $this->postJson("/api/admin/beta/singers/{$singer->sqid()}/assignments", ['clipId' => 'vibrato.hold']);
        $this->assertMatchesContract($again, 'admin.beta.assignments.create', 422);
        $again->assertJsonValidationErrors('clipId');
        $this->postJson("/api/admin/beta/singers/{$singer->sqid()}/assignments", ['clipId' => 'vibrato.nope'])->assertJsonValidationErrors('clipId');

        $this->assertMatchesContract($this->getJson('/api/admin/beta/singers'), 'admin.beta.singers.list', 200);

        $list = $this->getJson('/api/admin/beta/clips');
        $this->assertMatchesContract($list, 'admin.beta.clips.list', 200);
        $list->assertJsonPath('data.0.status', 'assigned')->assertJsonPath('data.0.assignee.singerId', $singer->sqid());
    }

    public function test_a_clip_comes_first_on_my_parts_and_takes_only_a_ready_take(): void
    {
        $this->catalogue();
        [$singer] = $this->singerWithAlto();
        $clip = CourseClip::factory()->create(['slot' => 'vibrato.hold']);
        $assignment = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => null, 'part_key' => null, 'course_clip_id' => $clip->id]);

        $parts = $this->asSinger($singer)->getJson('/api/beta/parts');
        $this->assertMatchesContract($parts, 'beta.parts.list', 200);
        $parts->assertJsonPath('data.0.kind', 'clip')->assertJsonPath('data.0.clip.id', 'vibrato.hold')->assertJsonPath('data.0.recordable', true)
            ->assertJsonPath('data.1.kind', 'part')->assertJsonPath('data.1.clip', null);

        $wav = Wav::tone(1.0);
        $take = ['assignmentId' => $assignment->sqid(), 'sampleRate' => 48000, 'frames' => intdiv(strlen($wav) - 44, 2), 'latencyFrames' => 960, 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav), 'device' => 'Mac, Chrome', 'mic' => 'Wired', 'scores' => ['pitchPercent' => 40]];

        $notReady = $this->asSinger($singer)->postJson('/api/beta/submissions', $take);
        $this->assertMatchesContract($notReady, 'beta.submissions.create', 422);
        $notReady->assertJsonValidationErrors('scores');

        $created = $this->asSinger($singer)->postJson('/api/beta/submissions', [...$take, 'scores' => ['verdict' => 'ready']]);
        $this->assertMatchesContract($created, 'beta.submissions.create', 201);
        $created->assertJsonPath('data.templateVersion', null);

        // Retired from the courses: kept, but no longer recordable.
        $clip->forceFill(['retired_at' => now()])->save();
        $this->asSinger($singer)->getJson('/api/beta/parts')->assertJsonPath('data.0.recordable', false);
        $this->asSinger($singer)->postJson('/api/beta/submissions', [...$take, 'scores' => ['verdict' => 'ready']])->assertForbidden();
    }

    public function test_accepting_a_clip_publishes_it_for_the_course_credited_and_forgetting_the_singer_takes_it_down(): void
    {
        [$singer, $assignment, $clip] = $this->singerWithClip();
        $singer->forceFill(['user_id' => User::factory()->create(['name' => 'Sarah K.'])->id])->save();
        $wav = Wav::tone(2.0);
        $submission = BetaSubmission::factory()->create([
            'beta_assignment_id' => $assignment->id,
            'template_version_id' => null,
            'part_key' => null,
            'frames' => intdiv(strlen($wav) - 44, 2),
            'bytes' => strlen($wav),
            'sha256' => hash('sha256', $wav),
            'loudness_dbfs' => -13.5,
            'peaks' => [0.3, 0.3],
        ]);
        Storage::disk('private')->put($submission->master_key, $wav);
        $this->actingAsAdmin();

        $shown = $this->getJson("/api/admin/beta/submissions/{$submission->sqid()}");
        $this->assertMatchesContract($shown, 'admin.beta.submissions.show', 200);
        $shown->assertJsonPath('data.kind', 'clip');

        $accepted = $this->postJson("/api/admin/beta/submissions/{$submission->sqid()}/accept");
        $this->assertMatchesContract($accepted, 'admin.beta.submissions.accept', 200);

        $clip->refresh();
        $this->assertNotNull($clip->media_key);
        $this->assertSame($submission->id, $clip->beta_submission_id);
        Storage::disk('media')->assertExists((string) $clip->media_key);

        $list = $this->getJson('/api/courses/vibrato/clips');
        $this->assertMatchesContract($list, 'courses.clips.list', 200);
        $list->assertJsonPath('data.0.slot', 'vibrato.hold')->assertJsonPath('data.0.credit', 'Sarah K.');
        $this->getJson('/api/courses/counterpoint/clips')->assertExactJson(['data' => []]);
        $this->getJson('/api/admin/beta/clips')->assertJsonPath('data.0.status', 'published');
        $this->asSinger($singer)->getJson('/api/beta/parts')->assertJsonPath('data.0.status', 'guide');

        app(ForgetSinger::class)->handle($singer->fresh() ?? $singer, null);
        $this->assertNull($clip->refresh()->media_key);
        $this->getJson('/api/courses/vibrato/clips')->assertExactJson(['data' => []]);
    }

    public function test_a_clip_is_cut_to_the_voice_and_levelled_by_perceived_loudness_speech_under_singing(): void
    {
        $this->actingAsAdmin();

        foreach (['sung' => -21.0, 'spoken' => -23.0] as $style => $lufs) {
            [, $assignment, $clip] = $this->singerWithClip();
            $clip->forceFill(['slot' => "vibrato.{$style}", 'brief' => [...$clip->brief, 'style' => $style, 'say' => $style === 'spoken' ? 'Hello there.' : null]])->save();
            // A second of the room, two of voice, a second and a half of the room; Hillel's trims leave it all in.
            $wav = Wav::padded(1.0, 2.0, 1.5, level: 0.05);
            $submission = BetaSubmission::factory()->create([
                'beta_assignment_id' => $assignment->id,
                'template_version_id' => null,
                'part_key' => null,
                'frames' => intdiv(strlen($wav) - 44, 2),
                'bytes' => strlen($wav),
                'sha256' => hash('sha256', $wav),
                'loudness_dbfs' => -40.0,
                'peak_dbfs' => -26.0,
                'trim_start_ms' => 0,
                'trim_end_ms' => 0,
                'gain_db' => 0,
            ]);
            Storage::disk('private')->put($submission->master_key, $wav);
            $this->postJson("/api/admin/beta/submissions/{$submission->sqid()}/accept")->assertOk();

            // 0.2 s before the voice and 0.35 s after it are kept: 2.55 s.
            $clip->refresh();
            $this->assertEqualsWithDelta(2.55, $clip->frames / 48000, 0.03, $style);
            $out = (string) tempnam(sys_get_temp_dir(), 'clip');
            file_put_contents($out, Storage::disk('media')->get((string) $clip->media_key));
            $measured = app(Ffmpeg::class)->loudness($out, 0, $clip->frames + 48000);
            @unlink($out);
            $this->assertEqualsWithDelta($lufs, $measured['lufs'], 1.0, $style);
        }
    }

    public function test_relevelling_resets_hand_trims_the_voice_cut_covers_and_keeps_those_that_cut_more(): void
    {
        $this->actingAsAdmin();
        $made = [];

        // The voice runs from 1.0 s to 3.0 s of 4.5. Trimmed by hand to 0.2 s around it: the cut covers that. Trimmed into
        // the voice (a false start taken off): kept.
        foreach (['same' => [800, 1150], 'more' => [1500, 1150]] as $name => [$start, $end]) {
            [, $assignment, $clip] = $this->singerWithClip();
            $clip->forceFill(['slot' => "vibrato.{$name}"])->save();
            $wav = Wav::padded(1.0, 2.0, 1.5, level: 0.05);
            $submission = BetaSubmission::factory()->create([
                'beta_assignment_id' => $assignment->id, 'template_version_id' => null, 'part_key' => null,
                'frames' => intdiv(strlen($wav) - 44, 2), 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav),
                'peak_dbfs' => -26.0, 'trim_start_ms' => $start, 'trim_end_ms' => $end, 'gain_db' => 3.5,
            ]);
            Storage::disk('private')->put($submission->master_key, $wav);
            $this->postJson("/api/admin/beta/submissions/{$submission->sqid()}/accept")->assertOk();
            $made[$name] = [$clip, $submission];
        }

        $this->artisan('app:clips:relevel', ['--dry-run' => true])->expectsOutputToContain('2 clips to publish again.')->assertSuccessful();
        $this->assertSame(800, $made['same'][1]->refresh()->trim_start_ms);

        $this->artisan('app:clips:relevel')->assertSuccessful();
        $same = $made['same'][1]->refresh();
        $this->assertSame([0, 0, 0.0], [$same->trim_start_ms, $same->trim_end_ms, (float) $same->gain_db]);
        $more = $made['more'][1]->refresh();
        $this->assertSame([1500, 1150, 3.5], [$more->trim_start_ms, $more->trim_end_ms, (float) $more->gain_db]);
        // Both published again: the first cut to its voice (2.55 s), the second from its own trim to 0.35 s after (1.85 s).
        $this->assertEqualsWithDelta(2.55, $made['same'][0]->refresh()->frames / 48000, 0.03);
        $this->assertEqualsWithDelta(1.85, $made['more'][0]->refresh()->frames / 48000, 0.03);
    }

    public function test_a_clip_asked_for_again_is_a_retake_with_the_note_and_its_take_stays_until_a_new_one_is_accepted(): void
    {
        [$singer, $assignment, $clip] = $this->singerWithClip();
        $admin = $this->actingAsAdmin();
        $take = function () use ($assignment): BetaSubmission {
            $wav = Wav::tone(2.0);
            $submission = BetaSubmission::factory()->create(['beta_assignment_id' => $assignment->id, 'template_version_id' => null, 'part_key' => null, 'frames' => intdiv(strlen($wav) - 44, 2), 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav)]);
            Storage::disk('private')->put($submission->master_key, $wav);

            return $submission;
        };
        $first = $take();
        $this->postJson("/api/admin/beta/submissions/{$first->sqid()}/accept")->assertOk();
        $live = (string) $clip->refresh()->media_key;

        // Hillel asks for it again, with a note: My parts shows a retake with it; the first take is still what's heard.
        $asked = $this->postJson("/api/admin/beta/assignments/{$assignment->sqid()}/again", ['note' => 'A straighter tone, please.']);
        $this->assertMatchesContract($asked, 'admin.beta.assignments.again', 200);
        $parts = $this->asSinger($singer)->getJson('/api/beta/parts');
        $this->assertMatchesContract($parts, 'beta.parts.list', 200);
        $parts->assertJsonPath('data.0.status', 'retake')->assertJsonPath('data.0.askedAgain.note', 'A straighter tone, please.');
        $this->assertSame([$live, $first->id], [$clip->refresh()->media_key, $clip->beta_submission_id]);

        // A new take sent: no longer asked; accepted, it's the slot's recording, and the first one's file goes a day later.
        $this->travel(1)->minutes();
        $second = $take();
        $this->asSinger($singer)->getJson('/api/beta/parts')->assertJsonPath('data.0.askedAgain', null)->assertJsonPath('data.0.status', 'submitted');
        $this->actingAsAdmin($admin);
        $this->postJson("/api/admin/beta/submissions/{$second->sqid()}/accept")->assertOk();
        $clip->refresh();
        $this->assertSame($second->id, $clip->beta_submission_id);
        $this->assertNotSame($live, $clip->media_key);
        Storage::disk('media')->assertExists((string) $clip->media_key);
    }

    public function test_a_clip_left_unrecorded_answers_no_clips(): void
    {
        $this->singerWithClip();

        $this->getJson('/api/courses/vibrato/clips')->assertOk()->assertExactJson(['data' => []]);
    }
}
