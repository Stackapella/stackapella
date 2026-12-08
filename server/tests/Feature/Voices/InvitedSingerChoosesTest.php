<?php

declare(strict_types=1);

namespace Tests\Feature\Voices;

use App\Actions\Beta\ForgetSinger;
use App\Actions\Voices\VolunteerAbuse;
use App\Enums\CreditMode;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\Part;
use App\Models\Project;
use App\Models\Take;
use App\Models\Template;
use App\Models\User;
use App\Services\Audio\Ffmpeg;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * A singer Hillel invited may also choose songs themselves (Hillel, 2026-12-08), unpaid, under the volunteers' agreement;
 * what he asked them for stays as it was: its agreement, its version, their credit, their pay.
 */
final class InvitedSingerChoosesTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private Template $song;

    private BetaSinger $singer;

    private BetaAssignment $alto;

    protected function setUp(): void
    {
        parent::setUp();
        app(Flags::class)->set('lend_voice', 'on', null, 'test');
        $this->song = $this->catalogue();
        [$this->singer, $this->alto] = $this->singerWithAlto();
        $this->singer->forceFill(['credit_mode' => CreditMode::Anonymous, 'hourly_rate_cents' => 3000, 'currency' => 'USD'])->save();
        $this->alto->forceFill(['minutes' => 30])->save();
        $this->singer->user?->forceFill(['birth_year' => 1980, 'birth_month' => 1, 'adult_confirmed_at' => now()])->save();
    }

    private function share(string $part, ?BetaSinger $singer = null): TestResponse
    {
        $user = User::query()->findOrFail(($singer ?? $this->singer)->user_id);
        $data = (array) $this->song->currentVersion?->data;
        $project = Project::factory()->create(['user_id' => $user->id, 'template_slug' => $this->song->slug, 'template_version' => $this->song->currentVersion?->version, 'music_key' => (string) $data['key']]);
        $wav = (string) tempnam(sys_get_temp_dir(), 'tone');
        file_put_contents($wav, Wav::tone(1.0));
        app(Ffmpeg::class)->encodeFlac($wav, $wav.'.flac');
        $take = Take::factory()->create(['part_id' => Part::factory()->create(['project_id' => $project->id, 'template_part_key' => $part])->id, 'user_id' => $user->id, 'recorded_by' => $user->id, 'frames' => 48000]);
        Storage::disk('private')->put((string) $take->file_key, (string) file_get_contents($wav.'.flac'));
        @unlink($wav);
        @unlink($wav.'.flac');

        return $this->actingAs($user)->postJson('/api/voices/share', ['takeId' => $take->uuid, 'templateId' => $this->song->slug, 'templateVersion' => $this->song->currentVersion?->version, 'partKey' => $part,
            'credit' => 'name', 'linksProfile' => true, 'agreementVersion' => (int) config('beta.volunteer_agreement_version'), 'adult' => true]);
    }

    /** What Hillel's side of their record must stay. */
    private function assertStillHis(): void
    {
        $singer = $this->singer->refresh();
        $this->assertSame([false, (int) config('beta.agreement_version'), CreditMode::Anonymous, false, null], [$singer->volunteer, $singer->consent_version, $singer->credit_mode, (bool) $singer->credit_links_profile, $singer->revoked_at]);
        $this->assertTrue($singer->agreedFor($this->alto->refresh()));
        $this->assertFalse($singer->chose($this->alto));
    }

    public function test_they_offer_a_song_they_chose_and_what_hillel_asked_for_is_as_it_was(): void
    {
        $shared = $this->share('tenor');
        $this->assertMatchesContract($shared, 'voices.share', 200);
        $this->assertStillHis();
        $this->assertSame((int) config('beta.volunteer_agreement_version'), $this->singer->volunteer_consent_version);
        $this->assertNotNull($this->singer->volunteer_consented_at);

        // Theirs, on My parts, marked as chosen; accepted, it's unpaid, where what he asked for is paid.
        $parts = $this->getJson('/api/beta/parts');
        $this->assertMatchesContract($parts, 'beta.parts.list', 200);
        $this->assertSame(['alto' => false, 'tenor' => true], collect((array) $parts->json('data'))->pluck('chosen', 'partKey')->sortKeys()->all());
        $submission = BetaSubmission::query()->sole();
        $this->actingAsAdmin();
        $this->postJson('/api/admin/beta/submissions/'.$submission->sqid().'/accept')->assertOk();
        $this->assertSame(0, $submission->refresh()->payable_cents);
        $list = $this->getJson('/api/admin/beta/singers');
        $this->assertMatchesContract($list, 'admin.beta.singers.list', 200);
        $this->assertSame(['alto' => false, 'tenor' => true], collect((array) $list->json('data.0.assignments'))->pluck('chosen', 'partKey')->sortKeys()->all());
    }

    public function test_a_part_hillel_asked_for_goes_the_way_he_asked_and_once(): void
    {
        $refused = $this->share('alto');
        $this->assertMatchesContract($refused, 'voices.share', 409);
        $refused->assertJsonPath('code', 'asked_for');
        $this->assertStillHis();
        $this->assertSame([0, 1], [BetaSubmission::query()->count(), BetaAssignment::query()->count()]);
        $this->assertNull($this->singer->volunteer_consented_at, 'Nothing agreed to for it.');
        $this->assertSame([], Storage::disk('private')->files('beta/masters'));

        // The list's way in is the same assignment, and it's still his.
        $this->join();
        $this->postJson('/api/voices/claims', ['item' => 'song:'.$this->song->slug.':alto'])->assertCreated()->assertJsonPath('data.id', $this->alto->sqid());
        $this->assertSame(1, BetaAssignment::query()->count());
        $this->assertStillHis();

        // And one they chose, then asked for, becomes his, not a second.
        $this->postJson('/api/voices/claims', ['item' => 'song:'.$this->song->slug.':bass'])->assertCreated();
        $this->actingAsAdmin();
        $this->postJson('/api/admin/beta/singers/'.$this->singer->sqid().'/assignments', ['templateId' => $this->song->slug, 'partKey' => 'bass', 'minutes' => 20])->assertCreated();
        $bass = BetaAssignment::query()->where('part_key', 'bass')->sole();
        $this->assertSame([20, null, null, null, false], [$bass->minutes, $bass->chosen_at, $bass->claimed_at, $bass->expires_at, $this->singer->chose($bass)]);
    }

    private function join(): TestResponse
    {
        return $this->asSinger($this->singer)->postJson('/api/voices/join', ['agreementVersion' => (int) config('beta.volunteer_agreement_version'), 'credit' => 'name', 'linksProfile' => true]);
    }

    public function test_the_list_takes_them_once_they_accept_its_agreement_however_new_their_account(): void
    {
        $this->asSinger($this->singer)->getJson('/api/beta/me')->assertJsonPath('data.lends', false);
        $this->postJson('/api/voices/claims', ['item' => 'song:'.$this->song->slug.':bass'])->assertForbidden()->assertJsonPath('code', 'not_volunteer');

        // An account as new as its invite.
        $this->singer->user?->forceFill(['created_at' => now()->subHour()])->save();
        $joined = $this->join();
        $this->assertMatchesContract($joined, 'voices.join', 200);
        $joined->assertJsonPath('data.lends', true)->assertJsonPath('data.volunteer', false)->assertJsonPath('data.credit.mode', 'anonymous');
        $this->assertStillHis();

        $claim = $this->postJson('/api/voices/claims', ['item' => 'song:'.$this->song->slug.':bass'])->assertCreated();
        // Only what they claimed is listed there, not what Hillel asked for.
        $this->assertSame([$claim->json('data.id')], array_column((array) $this->getJson('/api/voices/claims')->json('data'), 'id'));

        // Each kind waits for its own agreement: a new volunteers' one leaves his alone, and a new singers' one theirs.
        $bass = BetaAssignment::query()->where('part_key', 'bass')->sole();
        config(['beta.volunteer_agreement_version' => 99]);
        $this->assertSame([true, false], [$this->singer->refresh()->agreedFor($this->alto), $this->singer->agreedFor($bass)]);
        config(['beta.volunteer_agreement_version' => $this->singer->volunteer_consent_version, 'beta.agreement_version' => 99]);
        $this->assertSame([false, true], [$this->singer->agreedFor($this->alto), $this->singer->agreedFor($bass)]);
    }

    public function test_someone_whose_singing_with_us_ended_cant_and_stays_ended(): void
    {
        $this->singer->user?->forceFill(['created_at' => now()->subMonth()])->save();
        $this->singer->forceFill(['revoked_at' => now()])->save();
        $this->share('tenor')->assertStatus(409)->assertJsonPath('code', 'beta_singer');
        $this->join()->assertStatus(409);
        $this->assertNotNull($this->singer->refresh()->revoked_at);
        $this->assertNull($this->singer->volunteer_consented_at);
    }

    public function test_removing_them_takes_both_kinds_and_abuse_stops_only_what_they_choose(): void
    {
        $this->share('tenor')->assertOk();
        $admin = $this->actingAsAdmin();
        $chosen = BetaSubmission::query()->sole();
        $his = BetaSubmission::factory()->create(['beta_assignment_id' => $this->alto->id, 'master_key' => 'beta/masters/his.wav']);
        Storage::disk('private')->put('beta/masters/his.wav', 'x');

        // Over what Hillel asked for, never; over a song they chose, no more choosing, and he can still ask.
        VolunteerAbuse::block($his->load('assignment.singer'), $admin);
        $this->assertNull($this->singer->refresh()->volunteer_blocked_at);
        VolunteerAbuse::block($chosen->load('assignment.singer'), $admin);
        $this->assertNotNull($this->singer->refresh()->volunteer_blocked_at);
        $this->share('bass')->assertForbidden()->assertJsonPath('code', 'volunteer_blocked');
        $this->actingAsAdmin($admin);
        $this->postJson('/api/admin/beta/assignments/'.$this->alto->sqid().'/again', ['note' => 'Once more?'])->assertOk();

        app(ForgetSinger::class)->handle($this->singer->refresh(), $admin);
        Storage::disk('private')->assertMissing('beta/masters/his.wav');
        Storage::disk('private')->assertMissing($chosen->master_key);
        $this->assertSame(['', ''], [$chosen->refresh()->master_key, $his->refresh()->master_key]);
    }
}
