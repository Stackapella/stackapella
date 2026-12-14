<?php

declare(strict_types=1);

namespace Tests\Feature\Beta;

use App\Actions\Courses\CourseClips;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\CourseClip;
use App\Models\User;
use App\Support\Legal\LegalText;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * The singers' agreement since version 2 (Hillel, 2026-12-08: "please get the new contract live"): lesson clips, sung and
 * spoken, all the way from asking for every one to a learner hearing it; and someone who said yes to version 1 is asked
 * again, with nothing lost.
 */
final class SingersAgreementTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private const SPOKEN = 'stackapella-course.hello';

    private const SUNG = 'stackapella-course.vowels';

    /** @return array<string, mixed> */
    private static function take(BetaAssignment $assignment, string $wav): array
    {
        return ['assignmentId' => $assignment->sqid(), 'sampleRate' => 48000, 'frames' => intdiv(strlen($wav) - 44, 2), 'latencyFrames' => 0, 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav), 'scores' => ['verdict' => 'ready']];
    }

    private function finish(TestResponse $created, string $wav): void
    {
        $this->assertMatchesContract($created, 'beta.submissions.create', 201);
        $this->call('PUT', (string) $created->json('upload.url'), [], [], [], ['CONTENT_TYPE' => 'audio/wav'], $wav)->assertOk();
        $this->postJson('/api/beta/submissions/'.$created->json('data.id').'/complete')->assertOk();
    }

    public function test_every_clip_asked_for_agreed_to_recorded_accepted_and_heard(): void
    {
        $this->assertSame([], app(CourseClips::class)->sync());
        $admin = $this->actingAsAdmin();

        // Hillel: nothing in the way of asking for all of them, spoken and sung, in one link.
        $clips = $this->getJson('/api/admin/beta/clips');
        $this->assertMatchesContract($clips, 'admin.beta.clips.list', 200);
        $clips->assertJsonPath('speech', true)->assertJsonPath('agreementBlanks', 0);
        $all = array_column((array) $clips->json('data'), 'id');
        $this->assertContains(self::SPOKEN, $all);
        $this->assertGreaterThan(40, count($all));
        // In the order to record them: the beginner course as its lessons go, the first song's days after lesson 1, then each
        // course in its session's order, where a clip may lean on the one before; within a lesson, its session's order too.
        $this->assertSame(['song-harmony', 'back-1', 'back-2', 'back-3', 'hello', 'lesson1-end', 'song-tune', 'song-low', 'song-high', 'song-done', 'unit-1-match', 'unheard', 'unit-1-high-low', 'breath'], array_map(static fn (string $id): string => explode('.', $id)[1], array_slice($all, 0, 14)));
        $this->assertLessThan(array_search('vibrato.straight-high', $all, true), array_search('vibrato.straight', $all, true));
        // One in a session comes before one that's in none, whatever their names.
        $this->assertLessThan(array_search('breath.end-steady', $all, true), array_search('breath.onset-hard', $all, true));
        $made = $this->postJson('/api/admin/beta/singers', ['name' => 'Sam', 'parts' => [], 'clips' => array_map(static fn (string $id): array => ['clipId' => $id, 'minutes' => 5], $all)]);
        $this->assertMatchesContract($made, 'admin.beta.singers.create', 201);

        // The singer: the link, every clip there with a spoken one's words, and nothing sent before they agree.
        $user = User::factory()->create(['name' => 'Sam Green']);
        $this->actingAs(User::query()->findOrFail($user->id));
        $this->postJson('/api/beta/invites/'.basename((string) parse_url((string) $made->json('link'), PHP_URL_PATH)).'/accept')->assertOk()->assertJsonPath('data.consent', ['version' => null, 'acceptedAt' => null, 'current' => 3]);
        $parts = collect((array) $this->getJson('/api/beta/parts')->assertOk()->json('data'));
        $this->assertEqualsCanonicalizing($all, $parts->pluck('clip.id')->all());
        $this->assertTrue($parts->every(static fn (array $part): bool => $part['recordable'] === true));
        // For them, a session at a time, however they were asked for: the hour's, all its singing and then its speaking, the hello
        // and lesson 1's end line last; then the extras, another day, and the style and skills courses' sessions (114 in all).
        $sessions = array_merge(...array_column((array) $clips->json('sessions'), 'clips'));
        $this->assertSame([...$sessions, ...array_values(array_diff(collect($all)->sort()->values()->all(), $sessions))], $parts->pluck('clip.id')->all());
        $this->assertSame([self::SUNG, self::SPOKEN, 'stackapella-course.lesson1-end', 'stackapella-course.unit-6', 114], [$sessions[0], $sessions[25], $sessions[26], $sessions[27], count($sessions)]);
        // One no lesson plays yet (held until its lesson is ready) is still there to ask for: Recordings lists a clip by its lessons.
        $this->assertSame(['pop-3-colours'], array_column(collect((array) $clips->json('data'))->firstWhere('id', 'pop.twang')['lessons'] ?? [], 'id'));
        $this->assertNotEmpty($parts->firstWhere('clip.id', self::SPOKEN)['clip']['say'] ?? '');

        $assignments = BetaAssignment::query()->with('clip')->get()->keyBy(static fn (BetaAssignment $a): string => (string) $a->clip?->slot);
        $wavs = [self::SPOKEN => Wav::tone(1.5), self::SUNG => Wav::tone(2.0)];
        $this->postJson('/api/beta/submissions', self::take($assignments[self::SPOKEN], $wavs[self::SPOKEN]))->assertForbidden()->assertJsonPath('code', 'consent_required');

        $agreement = $this->getJson('/api/beta/agreement');
        $this->assertMatchesContract($agreement, 'beta.agreement.show', 200);
        $agreement->assertJsonPath('data.version', 3)->assertJsonPath('data.reviewed', false)->assertJsonPath('data.draft', false);
        $this->assertStringContainsString('sung or spoken', (string) $agreement->getContent());
        $agree = ['adult' => true, 'creditMode' => 'name'];
        $this->postJson('/api/beta/consent', ['version' => 1, ...$agree])->assertStatus(409)->assertJsonPath('code', 'agreement_changed');
        $this->postJson('/api/beta/consent', ['version' => 3, ...$agree])->assertOk()->assertJsonPath('data.consent.version', 3);

        foreach ($wavs as $slot => $wav) {
            $this->finish($this->postJson('/api/beta/submissions', self::take($assignments[$slot], $wav)), $wav);
        }

        // Hillel hears both and accepts them.
        $this->actingAsAdmin($admin);
        foreach (BetaSubmission::query()->get() as $submission) {
            $this->postJson('/api/admin/beta/submissions/'.$submission->sqid().'/accept')->assertOk();
        }
        $this->assertSame([self::SPOKEN => 'live', self::SUNG => 'live'], array_intersect_key(array_column((array) $this->getJson('/api/admin/beta/clips')->json('data'), 'state', 'id'), $wavs));

        // A learner, signed out: both in the lesson's list, with a file to play, its words and language, and who it is.
        Auth::logout();
        $heard = $this->getJson('/api/courses/stackapella-course/clips');
        $this->assertMatchesContract($heard, 'courses.clips.list', 200);
        $list = collect((array) $heard->json('data'))->keyBy('slot');
        $this->assertEqualsCanonicalizing(array_keys($wavs), $list->keys()->all());
        $this->assertSame([CourseClip::query()->where('slot', self::SPOKEN)->sole()->brief['say'] ?? '', 'en', 'Sam Green', true], [$list[self::SPOKEN]['say'], $list[self::SPOKEN]['language'], $list[self::SPOKEN]['credit'], $list[self::SPOKEN]['asked']]);
        $this->assertSame([null, 'any'], [$list[self::SUNG]['say'], $list[self::SUNG]['language']]);

        // And a step of the course names each, so the lesson plays it (web/js/components/voice-clips.js; flow voice_clips).
        $course = (string) file_get_contents(base_path('../web/course/course.json'));
        $steps = collect((array) json_decode($course, true)['units'])->flatMap(static fn (array $unit): array => $unit['lessons'])->flatMap(static fn (array $lesson): array => $lesson['steps'])->flatMap(static fn (array $step): array => $step['voice'] ?? []);
        foreach (array_keys($wavs) as $slot) {
            Storage::disk('media')->assertExists((string) CourseClip::query()->where('slot', $slot)->value('media_key'));
            $this->assertContains($slot, $steps);
        }
    }

    public function test_accepting_one_clip_leaves_every_other_clip_waiting(): void
    {
        app(CourseClips::class)->sync();
        $send = static function (string $slot): BetaSubmission {
            $assignment = BetaAssignment::factory()->create(['beta_singer_id' => BetaSinger::factory()->accepted()->consented(), 'template_id' => null, 'part_key' => null, 'course_clip_id' => CourseClip::query()->where('slot', $slot)->value('id'), 'asked_at' => now()]);
            $wav = Wav::tone(1.0);
            $take = BetaSubmission::factory()->create(['beta_assignment_id' => $assignment->id, 'template_version_id' => null, 'part_key' => null, 'frames' => intdiv(strlen($wav) - 44, 2), 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav), 'loudness_dbfs' => -13.5, 'peaks' => [0.3]]);
            Storage::disk('private')->put($take->master_key, $wav);

            return $take;
        };
        [$chosen, $same, $other] = [$send(self::SPOKEN), $send(self::SPOKEN), $send(self::SUNG)];
        $this->actingAsAdmin();

        $this->postJson('/api/admin/beta/submissions/'.$chosen->sqid().'/accept')->assertOk();
        // Another take of that clip isn't the one; a different clip still waits, and can be accepted.
        $this->assertSame(['accepted', 'not_chosen', 'submitted'], array_map(static fn (BetaSubmission $take): ?string => $take->fresh()?->status->value, [$chosen, $same, $other]));
        $this->postJson('/api/admin/beta/submissions/'.$other->sqid().'/accept')->assertOk();
    }

    public function test_someone_who_agreed_to_version_1_is_asked_again_and_loses_nothing(): void
    {
        config(['beta.agreement_version' => 1, 'beta.speech_from_version' => null]);
        app(CourseClips::class)->sync();
        $singer = BetaSinger::factory()->accepted()->consented(1)->create(['credit_mode' => 'anonymous']);
        $ask = static fn (string $slot): BetaAssignment => BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => null, 'part_key' => null, 'course_clip_id' => CourseClip::query()->where('slot', $slot)->value('id'), 'asked_at' => now()]);
        [$one, $two] = [$ask(self::SUNG), $ask('stackapella-course.hold')];
        $wav = Wav::tone(1.0);

        // Part way through an upload as the new version arrives: it finishes.
        $started = $this->asSinger($singer)->postJson('/api/beta/submissions', self::take($one, $wav));
        config(['beta.agreement_version' => 3, 'beta.speech_from_version' => 2]);
        $this->finish($started, $wav);
        $this->assertSame('submitted', BetaSubmission::query()->sole()->status->value);

        // The next waits on their device (a refusal the app keeps the take for), and goes once they've said yes.
        $this->getJson('/api/beta/me')->assertJsonPath('data.consent.version', 1)->assertJsonPath('data.consent.current', 3)->assertJsonPath('data.credit.mode', 'anonymous');
        $this->postJson('/api/beta/submissions', self::take($two, $wav))->assertForbidden()->assertJsonPath('code', 'consent_required');
        $this->getJson('/api/beta/parts')->assertOk()->assertJsonCount(2, 'data');
        $this->postJson('/api/beta/consent', ['version' => 3, 'adult' => true, 'creditMode' => 'anonymous'])->assertOk();
        $this->finish($this->postJson('/api/beta/submissions', self::take($two, $wav)), $wav);
        $this->assertSame(2, BetaSubmission::query()->where('status', 'submitted')->count());
    }

    public function test_the_text_is_finished_and_the_volunteers_own_is_as_it_was(): void
    {
        $legal = app(LegalText::class);
        $this->assertSame([3, false, 0], [$legal->read('beta-agreement')['version'], $legal->read('beta-agreement')['reviewed'], $legal->blanks('beta-agreement')]);
        $this->assertSame((int) config('beta.agreement_version'), $legal->read('beta-agreement')['version']);
        $this->assertSame((int) config('beta.volunteer_agreement_version'), $legal->read('lend-your-voice')['version']);

        // No "beta" left in what they agree to: the app is live (Hillel, 2026-12-08).
        $this->assertDoesNotMatchRegularExpression('/\bbeta\b/i', (string) json_encode($legal->read('beta-agreement')));

        // Binding, so never called a draft, even to staff; the volunteers', unreviewed too, still is to them.
        $this->actingAsAdmin();
        $this->getJson('/api/beta/agreement')->assertJsonPath('data.draft', false);
        $this->getJson('/api/beta/agreement?for=volunteer')->assertJsonPath('data.draft', true);
    }
}
