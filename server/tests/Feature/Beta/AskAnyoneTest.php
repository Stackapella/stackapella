<?php

declare(strict_types=1);

namespace Tests\Feature\Beta;

use App\Actions\Courses\CourseClips;
use App\Jobs\DeleteMediaFiles;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\CourseClip;
use App\Models\User;
use App\Services\DigitalOcean\CdnPurge;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * From Admin > Singers, anyone can be asked to record anything (Hillel, 2026-12-07), and it can be taken back or replaced;
 * and nobody records what they haven't agreed to.
 */
final class AskAnyoneTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private ?User $hillel = null;

    /** The one admin, however often they're needed. */
    private function asAdmin(): void
    {
        $this->hillel = $this->actingAsAdmin($this->hillel);
    }

    /**
     * @param  list<mixed>  $clips
     * @param  mixed  $sessions
     * @return list<string>
     */
    private function sync(array $clips, $sessions = null): array
    {
        $path = storage_path('framework/testing/clips-'.getmypid().'.json');
        file_put_contents($path, (string) json_encode(['clips' => $clips] + ($sessions === null ? [] : ['sessions' => $sessions])));
        config(['templates.clips' => $path]);

        return app(CourseClips::class)->sync();
    }

    /**
     * @param  array<string, mixed>  $with
     * @return array<string, mixed>
     */
    private static function slot(string $id, array $with = []): array
    {
        return ['id' => $id, 'course' => explode('.', $id)[0], 'sing' => ['en' => 'Warm and easy'], 'seconds' => 5, ...$with];
    }

    private static function hello(): array
    {
        return self::slot('stackapella-course.hello', ['say' => 'Hi! Now let\'s find your note.', 'language' => 'en', 'seconds' => 10]);
    }

    /** @return array<string, mixed> */
    private static function take(BetaAssignment $assignment): array
    {
        $wav = Wav::tone(1.0);

        return ['assignmentId' => $assignment->sqid(), 'sampleRate' => 48000, 'frames' => intdiv(strlen($wav) - 44, 2), 'latencyFrames' => 0, 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav), 'scores' => ['verdict' => 'ready']];
    }

    private function volunteer(): BetaSinger
    {
        $singer = BetaSinger::factory()->accepted()->create(['name' => 'A volunteer']);
        $singer->forceFill(['volunteer' => true, 'consent_version' => (int) config('beta.volunteer_agreement_version'), 'consented_at' => now()->subWeek()])->save();

        return $singer->fresh() ?? $singer;
    }

    private function agree(BetaSinger $singer): TestResponse
    {
        return $this->asSinger($singer)->postJson('/api/beta/consent', ['version' => (int) config('beta.agreement_version'), 'adult' => true, 'creditMode' => 'anonymous']);
    }

    /** A link opened, by this account. */
    private function opens(User $user, string $link): TestResponse
    {
        return $this->actingAs(User::query()->findOrFail($user->id))->postJson('/api/beta/invites/'.basename((string) parse_url($link, PHP_URL_PATH)).'/accept');
    }

    /** @param  array<string, mixed>  $with */
    private function invite(array $with): string
    {
        $this->asAdmin();
        $made = $this->postJson('/api/admin/beta/singers', ['name' => 'Someone', 'parts' => [], ...$with]);
        $this->assertMatchesContract($made, 'admin.beta.singers.create', 201);

        return (string) $made->json('link');
    }

    public function test_the_sessions_come_from_the_content_and_bad_ones_are_named(): void
    {
        $good = ['id' => 'welcome', 'name' => ['en' => 'The beginner course', 'es' => 'El curso'], 'minutes' => 30, 'clips' => ['stackapella-course.vowels', 'stackapella-course.hello', 'stackapella-course.gone']];
        $problems = $this->sync([self::hello(), self::slot('stackapella-course.vowels')], [$good, ['id' => 'x', 'name' => ['en' => 'X'], 'minutes' => 0, 'clips' => ['a.b']], ['id' => 'welcome', 'name' => ['en' => 'Again'], 'minutes' => 5, 'clips' => ['stackapella-course.hello']], 'no']);
        $this->assertSame(['clips.json session welcome: no clip called stackapella-course.gone', 'clips.json session x: minutes must be a whole number, 1 to 600', 'clips.json session welcome: the id is used twice', 'clips.json session #3: not an object'], $problems);

        $this->asAdmin();
        $list = $this->getJson('/api/admin/beta/clips');
        $this->assertMatchesContract($list, 'admin.beta.clips.list', 200);
        // In its own order, with only what's there to record.
        $list->assertJsonPath('sessions.0', ['id' => 'welcome', 'name' => 'The beginner course', 'minutes' => 30, 'clips' => ['stackapella-course.vowels', 'stackapella-course.hello']])->assertJsonPath('speech', true)->assertJsonPath('agreementBlanks', 0);

        // A file that lists none yet: the four Admin had, of the clips there are.
        $this->assertSame([], $this->sync([self::slot('vibrato.natural'), self::slot('vibrato.straight')]));
        $this->getJson('/api/admin/beta/clips')->assertJsonPath('sessions', [['id' => 'vibrato', 'name' => 'Vibrato', 'minutes' => 20, 'clips' => ['vibrato.straight', 'vibrato.natural']]]);
    }

    public function test_a_spoken_clip_needs_its_words_and_language(): void
    {
        $problems = $this->sync([self::hello(), self::slot('stackapella-course.a', ['say' => 'Hello']), self::slot('stackapella-course.b', ['say' => ' ', 'language' => 'en']), self::slot('stackapella-course.c', ['language' => 'English']), self::slot('stackapella-course.d', ['check' => 'pitch']), self::slot('stackapella-course.e', ['check' => 'level'])]);

        $this->assertCount(4, $problems, implode("\n", $problems));
        $this->assertSame(['level', 'level'], CourseClip::query()->orderBy('slot')->get()->map(static fn (CourseClip $c): string => $c->brief['check'] ?? '')->all());
        $this->assertSame('Learn to sing harmony', CourseClips::courseTitle('stackapella-course'));
    }

    public function test_nobody_is_asked_to_speak_under_an_agreement_that_doesnt_cover_it(): void
    {
        config(['beta.agreement_version' => 1, 'beta.speech_from_version' => null]);
        $this->sync([self::hello(), self::slot('stackapella-course.vowels')]);
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $ask = fn (string $slot): TestResponse => $this->postJson('/api/admin/beta/singers/'.$singer->sqid().'/assignments', ['clipId' => $slot]);
        $this->asAdmin();

        $refused = $ask('stackapella-course.hello');
        $this->assertMatchesContract($refused, 'admin.beta.assignments.create', 422);
        $refused->assertJsonPath('errors.clipId.0', __('validation.clip_speech'));
        $this->postJson('/api/admin/beta/singers', ['name' => 'Someone', 'parts' => [], 'clips' => [['clipId' => 'stackapella-course.vowels'], ['clipId' => 'stackapella-course.hello']]])->assertUnprocessable()->assertJsonValidationErrors('clips');
        $this->assertSame(0, BetaAssignment::query()->count());
        $this->assertSame(1, BetaSinger::query()->count(), 'No half-made invite.');
        $ask('stackapella-course.vowels')->assertCreated();

        // Asked for somehow, it still can't be sent.
        $hello = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => null, 'part_key' => null, 'course_clip_id' => CourseClip::query()->where('slot', 'stackapella-course.hello')->value('id'), 'asked_at' => now()]);
        $this->asSinger($singer)->postJson('/api/beta/submissions', self::take($hello))->assertForbidden()->assertJsonPath('code', 'not_recordable');
        $hello->delete();

        // A version that covers speech: asked for, and only once they've accepted that version.
        config(['beta.agreement_version' => 2, 'beta.speech_from_version' => 2]);
        $this->asAdmin();
        $this->getJson('/api/admin/beta/clips')->assertJsonPath('speech', true);
        $ask('stackapella-course.hello')->assertCreated();
        $asked = BetaAssignment::query()->latest('id')->firstOrFail();
        $this->asSinger($singer)->postJson('/api/beta/submissions', self::take($asked))->assertForbidden()->assertJsonPath('code', 'consent_required');
        $this->agree($singer)->assertOk();
        $this->asSinger($singer)->postJson('/api/beta/submissions', self::take($asked))->assertCreated();

        $mine = $this->getJson('/api/beta/parts');
        $this->assertMatchesContract($mine, 'beta.parts.list', 200);
        $this->assertContains('Hi! Now let\'s find your note.', array_column(array_column($mine->json('data'), 'clip'), 'say'));
    }

    public function test_a_volunteer_accepts_the_singers_agreement_before_recording_what_they_were_asked_for(): void
    {
        // The two texts count their versions apart: a volunteer's yes to their version 2 is no yes to the singers' 2.
        config(['beta.agreement_version' => 2, 'beta.volunteer_agreement_version' => 2]);
        $this->sync([self::slot('vibrato.natural'), self::slot('vibrato.straight')]);
        $singer = $this->volunteer();
        $own = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => null, 'part_key' => null, 'course_clip_id' => CourseClip::query()->where('slot', 'vibrato.straight')->value('id')]);
        $own->forceFill(['claimed_at' => now(), 'expires_at' => now()->addDays(14)])->save();
        $this->asAdmin();
        $this->postJson('/api/admin/beta/singers/'.$singer->sqid().'/assignments', ['clipId' => 'vibrato.natural'])->assertCreated();
        $asked = BetaAssignment::query()->whereNotNull('asked_at')->sole();
        $this->getJson('/api/admin/beta/singers')->assertJsonPath('data.0.volunteer', true)->assertJsonPath('data.0.consent.current', false);

        $me = $this->asSinger($singer)->getJson('/api/beta/me');
        $this->assertMatchesContract($me, 'beta.me.show', 200);
        $me->assertJsonPath('data.consent', ['version' => null, 'acceptedAt' => null, 'current' => 2]);
        $this->postJson('/api/beta/submissions', self::take($asked))->assertForbidden()->assertJsonPath('code', 'consent_required');
        $this->postJson('/api/beta/submissions', self::take($own))->assertCreated();

        $this->agree($singer)->assertOk()->assertJsonPath('data.consent.version', 2);
        $this->postJson('/api/beta/submissions', self::take($asked))->assertCreated();
        $singer->refresh();
        $this->assertSame([2, 2], [$singer->consent_version, $singer->asked_consent_version]);
        $this->assertTrue($singer->consented_at?->lt(now()->subDays(6)) === true, 'What they agreed to as a volunteer stands as it was.');

        // A new version of either is asked for by itself.
        config(['beta.agreement_version' => 3]);
        $this->postJson('/api/beta/submissions', self::take($asked))->assertForbidden();
        $this->postJson('/api/beta/submissions', self::take($own))->assertCreated();
    }

    public function test_a_clip_the_check_found_fault_with_can_be_sent_anyway_and_the_newest_take_is_the_one_to_hear(): void
    {
        $this->sync([self::slot('vibrato.natural'), self::slot('vibrato.straight')]);
        $singer = BetaSinger::factory()->accepted()->consented()->create();
        $ask = static fn (string $slot): BetaAssignment => BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => null, 'part_key' => null, 'course_clip_id' => CourseClip::query()->where('slot', $slot)->value('id'), 'asked_at' => now()]);
        [$one, $other] = [$ask('vibrato.natural'), $ask('vibrato.straight')];
        $start = fn (BetaAssignment $to, mixed $scores): TestResponse => $this->asSinger($singer)->postJson('/api/beta/submissions', [...self::take($to), 'scores' => $scores]);

        // Saying what it found; never silence, nothing, or something else.
        foreach ([['verdict' => 'anyway'], ['verdict' => 'anyway', 'misses' => []], ['verdict' => 'anyway', 'misses' => ['silent']], ['verdict' => 'anyway', 'misses' => ['quiet', 'silent']], ['verdict' => 'sure'], ['misses' => ['quiet']], null] as $scores) {
            $start($one, $scores)->assertUnprocessable();
        }

        $send = function (BetaAssignment $to, array $scores) use ($start): BetaSubmission {
            $created = $start($to, $scores);
            $this->assertMatchesContract($created, 'beta.submissions.create', 201);
            $this->call('PUT', (string) $created->json('upload.url'), [], [], [], ['CONTENT_TYPE' => 'audio/wav'], Wav::tone(1.0))->assertOk();
            $this->postJson('/api/beta/submissions/'.$created->json('data.id').'/complete')->assertOk();

            return BetaSubmission::query()->latest('id')->firstOrFail();
        };
        $first = $send($one, ['verdict' => 'anyway', 'misses' => ['quiet', 'short']]);
        $elsewhere = $send($other, ['verdict' => 'ready']);
        $this->asAdmin();
        $this->getJson('/api/admin/beta/submissions/'.$first->sqid())->assertOk()->assertJsonPath('data.scores.misses', ['quiet', 'short']);
        $this->postJson('/api/admin/beta/submissions/'.$first->sqid().'/open')->assertOk();

        // Done again, though Hillel had opened it: the newest is the one waiting, and only of that clip.
        $second = $send($one, ['verdict' => 'ready']);
        $this->assertSame(['not_chosen', 'submitted', 'submitted'], array_map(static fn (BetaSubmission $take): ?string => $take->fresh()?->status->value, [$first, $second, $elsewhere]));
        $this->assertSame('submitted', collect((array) $this->getJson('/api/beta/parts')->json('data'))->firstWhere('clip.id', 'vibrato.natural')['status'] ?? null);
        $this->asAdmin();
        $this->getJson('/api/admin/beta/submissions?status=waiting')->assertJsonCount(2, 'data');
        $this->postJson('/api/admin/beta/submissions/'.$second->sqid().'/accept')->assertOk();
    }

    public function test_one_link_works_for_anyone(): void
    {
        $this->catalogue();
        $this->sync([self::slot('vibrato.natural'), self::slot('vibrato.straight')]);
        $session = ['clips' => [['clipId' => 'vibrato.straight', 'minutes' => 10], ['clipId' => 'vibrato.natural', 'minutes' => 10]]];
        $has = static fn (User $user): array => BetaSinger::query()->where('user_id', $user->id)->sole()->assignments()->orderBy('id')->with('clip')->get()->map(static fn (BetaAssignment $a): string => $a->clip->slot ?? $a->part_key ?? '')->all();

        // An ordinary account, with a whole session as their first job, in its order.
        $member = User::factory()->create();
        $this->opens($member, $this->invite($session))->assertOk();
        $this->assertSame(['vibrato.straight', 'vibrato.natural'], $has($member));

        // Someone who sings with us already: it joins what they have, once each, and no second record is left.
        [$singer] = $this->singerWithAlto();
        $this->asSinger($singer);
        $user = User::query()->findOrFail($singer->fresh()?->user_id);
        $this->opens($user, $this->invite([...$session, 'parts' => [['templateId' => 'amazing-grace', 'partKey' => 'alto'], ['templateId' => 'amazing-grace', 'partKey' => 'tenor']], 'hourlyRateCents' => 3000, 'currency' => 'USD']))->assertOk();
        $this->assertSame(['alto', 'tenor', 'vibrato.straight', 'vibrato.natural'], $has($user));

        // A volunteer: the same, and the singers' agreement for it.
        $volunteer = $this->volunteer();
        $this->asSinger($volunteer);
        $person = User::query()->findOrFail($volunteer->fresh()?->user_id);
        $opened = $this->opens($person, $this->invite($session));
        $opened->assertOk()->assertJsonPath('data.consent.version', null);
        $this->assertSame(['vibrato.straight', 'vibrato.natural'], $has($person));
        $this->assertSame(3, BetaSinger::query()->count());

        // Not someone whose singing with us was ended, or who was stopped for abuse.
        foreach (['revoked_at', 'volunteer_blocked_at'] as $why) {
            $volunteer->refresh()->forceFill(['revoked_at' => null, 'volunteer_blocked_at' => null, $why => now()])->save();
            $link = $this->invite($session);
            $this->opens($person, $link)->assertStatus(409)->assertJsonPath('code', 'already_singer');
        }
    }

    public function test_taken_back_and_asked_of_someone_else_and_replaced_without_a_gap(): void
    {
        Bus::fake([DeleteMediaFiles::class]);
        $this->sync([self::slot('vibrato.natural')]);
        $clip = CourseClip::query()->sole();
        [$first, $second] = [BetaSinger::factory()->accepted()->consented()->create(), BetaSinger::factory()->accepted()->consented()->create()];
        $ask = fn (BetaSinger $s): string => (string) $this->postJson('/api/admin/beta/singers/'.$s->sqid().'/assignments', ['clipId' => 'vibrato.natural'])->assertCreated()->json('data.id');
        $this->asAdmin();
        $this->deleteJson('/api/admin/beta/assignments/'.$ask($first))->assertNoContent();
        $this->getJson('/api/admin/beta/clips')->assertJsonPath('data.0.status', 'open');

        $accept = function (BetaSinger $singer) use ($ask): void {
            $this->asAdmin();
            $ask($singer);
            $wav = Wav::tone(1.0);
            $submission = BetaSubmission::factory()->create(['beta_assignment_id' => BetaAssignment::query()->latest('id')->value('id'), 'template_version_id' => null, 'part_key' => null, 'frames' => intdiv(strlen($wav) - 44, 2), 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav), 'loudness_dbfs' => -13.5, 'peaks' => [0.3]]);
            Storage::disk('private')->put($submission->master_key, $wav);
            $this->postJson('/api/admin/beta/submissions/'.$submission->sqid().'/accept')->assertOk();
        };
        $accept($second);
        $old = (string) $clip->refresh()->media_key;
        Storage::disk('media')->assertExists($old);
        Bus::assertNotDispatched(DeleteMediaFiles::class);

        // Someone else's is accepted: learners hear theirs, and a page with the old address still plays, for a day.
        $accept($first);
        $new = (string) $clip->refresh()->media_key;
        $this->assertNotSame($old, $new);
        Storage::disk('media')->assertExists($new);
        Storage::disk('media')->assertExists($old);
        Bus::assertDispatched(DeleteMediaFiles::class, static fn (DeleteMediaFiles $job): bool => $job->keys === [$old] && $job->delay !== null);
        (new DeleteMediaFiles([$old]))->handle(app(CdnPurge::class));
        Storage::disk('media')->assertMissing($old);
        Storage::disk('media')->assertExists($new);
        $this->getJson('/api/courses/vibrato/clips')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.language', 'any');
    }

    public function test_the_beginner_course_and_speech_stay_off_wanted_voices(): void
    {
        app(Flags::class)->set('lend_voice', 'on', null, 'test');
        config(['beta.agreement_version' => 2, 'beta.speech_from_version' => 2]);
        $this->sync([self::hello(), self::slot('stackapella-course.vowels'), self::slot('vibrato.natural'), self::slot('vibrato.talk', ['say' => 'Listen.', 'language' => 'en'])]);
        $user = User::factory()->create(['created_at' => now()->subMonth(), 'email_verified_at' => now(), 'birth_year' => 1980, 'birth_month' => 1, 'adult_confirmed_at' => now()]);
        $this->volunteer()->forceFill(['user_id' => $user->id])->save();
        $this->actingAs($user->fresh() ?? $user);

        $this->assertSame(['vibrato.natural'], array_column((array) $this->getJson('/api/voices/wanted?kind=clips')->assertOk()->json('data.items'), 'clipId'));
        foreach (['stackapella-course.vowels', 'stackapella-course.hello', 'vibrato.talk'] as $slot) {
            $this->postJson('/api/voices/claims', ['item' => 'clip:'.$slot])->assertStatus(409);
        }
        $this->postJson('/api/voices/claims', ['item' => 'clip:vibrato.natural'])->assertCreated();
    }
}
