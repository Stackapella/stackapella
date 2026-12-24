<?php

declare(strict_types=1);

namespace Tests\Feature\Admin;

use App\Enums\OwnChoirStatus;
use App\Enums\SecurityEventType;
use App\Mail\Account\RecoveredBySupport;
use App\Mail\Account\ResetPassword;
use App\Models\AuditLog;
use App\Models\BetaSinger;
use App\Models\Group;
use App\Models\GroupMember;
use App\Models\Harmony;
use App\Models\OwnChoirMember;
use App\Models\OwnChoirRequest;
use App\Models\Part;
use App\Models\Project;
use App\Models\Take;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Models\UserLearning;
use App\Support\Trust\SecurityLog;
use App\Support\Trust\TrustLevel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

final class PeopleTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_admin_finds_people_by_email_handle_or_name(): void
    {
        $this->actingAsAdmin();
        $ada = User::factory()->create(['email' => 'ada@example.com', 'handle' => 'ada_sings', 'name' => 'Ada Lovelace']);
        User::factory()->create(['email' => 'bo@example.net', 'apple_id' => 'a-1', 'google_id' => null]);
        app(SecurityLog::class)->record(SecurityEventType::SignIn, $ada, '203.0.113.9', ['method' => 'google']);

        $all = $this->getJson('/api/admin/people');
        $this->assertMatchesContract($all, 'admin.people.list', 200);
        $this->assertCount(3, (array) $all->json('data'));

        $found = $this->getJson('/api/admin/people?q=ada_s');
        $found->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $ada->sqid())->assertJsonPath('data.0.trustLevel', TrustLevel::VERIFIED);
        $this->assertNotNull($found->json('data.0.lastSignInAt'));
        $this->getJson('/api/admin/people?q=%25')->assertJsonCount(0, 'data');

        $shown = $this->getJson('/api/admin/people/'.$ada->sqid());
        $this->assertMatchesContract($shown, 'admin.people.show', 200);
        $this->assertMatchesContract($this->getJson('/api/admin/people/nope'), 'admin.people.show', 404);
    }

    public function test_people_are_the_admins_alone(): void
    {
        $this->actingAsEditor();

        $this->assertMatchesContract($this->getJson('/api/admin/people'), 'admin.people.list', 403);
    }

    public function test_suspending_needs_sudo_a_reason_and_ends_every_session(): void
    {
        $admin = $this->actingAsAdmin(secondFactorPassed: false);
        $person = User::factory()->create();
        $this->postJson('/api/admin/people/'.$person->sqid().'/suspend', ['reason' => 'Spam'])->assertForbidden()->assertJsonPath('code', 'second_factor_required');

        $this->actingAsAdmin($admin);
        $this->assertMatchesContract($this->postJson('/api/admin/people/'.$person->sqid().'/suspend', []), 'admin.people.suspend', 422);

        $token = $person->remember_token;
        $suspended = $this->postJson('/api/admin/people/'.$person->sqid().'/suspend', ['reason' => 'Spam links in every bio']);
        $this->assertMatchesContract($suspended, 'admin.people.suspend', 200);
        $this->assertNotNull($suspended->json('data.suspendedAt'));
        $this->assertNotSame($token, $person->refresh()->remember_token);
        $this->assertSame('Spam links in every bio', AuditLog::query()->where('action', 'person.suspended')->value('reason'));

        $back = $this->postJson('/api/admin/people/'.$person->sqid().'/unsuspend', ['reason' => 'Appeal upheld']);
        $this->assertMatchesContract($back, 'admin.people.unsuspend', 200);
        $back->assertJsonPath('data.suspendedAt', null);
    }

    public function test_staff_accounts_are_changed_only_from_the_console(): void
    {
        $this->actingAsAdmin();
        $editor = User::factory()->editor()->create();

        $this->assertMatchesContract($this->postJson('/api/admin/people/'.$editor->sqid().'/suspend', ['reason' => 'x']), 'admin.people.suspend', 409);
        $this->assertMatchesContract($this->postJson('/api/admin/people/'.$editor->sqid().'/recover', ['email' => 'new@example.com', 'reason' => 'x']), 'admin.people.recover', 409);
        $this->assertFalse($editor->refresh()->isSuspended());
    }

    public function test_the_trust_level_is_set_by_hand_and_given_back(): void
    {
        $this->actingAsAdmin();
        $person = User::factory()->create();

        $this->assertMatchesContract($this->putJson('/api/admin/people/'.$person->sqid().'/trust', ['level' => 5, 'note' => 'x']), 'admin.people.trust.update', 422);

        $set = $this->putJson('/api/admin/people/'.$person->sqid().'/trust', ['level' => 0, 'note' => 'Spam reports upheld twice']);
        $this->assertMatchesContract($set, 'admin.people.trust.update', 200);
        $set->assertJsonPath('data.trustLevel', 0)->assertJsonPath('data.trustOverride', 0);

        $this->putJson('/api/admin/people/'.$person->sqid().'/trust', ['level' => null, 'note' => 'Cleared'])
            ->assertJsonPath('data.trustLevel', TrustLevel::VERIFIED)->assertJsonPath('data.trustNote', null);
    }

    public function test_recovery_gives_a_lost_google_account_a_new_address_and_a_password_link(): void
    {
        Mail::fake();
        $this->actingAsAdmin();
        $person = User::factory()->create(['email' => 'lost@example.com']);
        User::factory()->create(['email' => 'taken@example.com']);

        $this->assertMatchesContract($this->postJson('/api/admin/people/'.$person->sqid().'/recover', ['email' => 'nope', 'reason' => 'x']), 'admin.people.recover', 422);
        $this->assertMatchesContract($this->postJson('/api/admin/people/'.$person->sqid().'/recover', ['email' => 'taken@example.com', 'reason' => 'x']), 'admin.people.recover', 409);

        $token = $person->remember_token;
        $recovered = $this->postJson('/api/admin/people/'.$person->sqid().'/recover', ['email' => 'Found@Example.com', 'reason' => 'Matched the last receipt and two project titles']);
        $this->assertMatchesContract($recovered, 'admin.people.recover', 200);
        $recovered->assertJsonPath('data.email', 'found@example.com')->assertJsonPath('data.emailVerified', true);

        Mail::assertQueued(ResetPassword::class, fn (ResetPassword $mail): bool => $mail->hasTo('found@example.com'));
        Mail::assertQueued(RecoveredBySupport::class, fn (RecoveredBySupport $mail): bool => $mail->hasTo('lost@example.com'));
        $this->assertNotSame($token, $person->refresh()->remember_token);

        $audit = AuditLog::query()->where('action', 'person.recovered')->firstOrFail();
        $this->assertStringNotContainsString('found@example.com', (string) json_encode($audit->after));
    }

    public function test_the_person_page_shows_their_plan_and_age_band_never_their_birth_date_and_the_list_filters(): void
    {
        $admin = $this->actingAsAdmin();
        $adult = User::factory()->create(['name' => 'Ana', 'birth_month' => 5, 'birth_year' => 1990, 'adult_confirmed_at' => now(), 'plan' => 'plus', 'store_tester_at' => now()]);
        $young = User::factory()->create(['name' => 'Ben', 'birth_month' => 5, 'birth_year' => (int) now()->year - 15, 'adult_confirmed_at' => null]);
        $unknown = User::factory()->create(['name' => 'Cal', 'birth_month' => null, 'birth_year' => null, 'adult_confirmed_at' => null]);

        $shown = $this->getJson('/api/admin/people/'.$adult->sqid());
        $this->assertMatchesContract($shown, 'admin.people.show', 200);
        $shown->assertJsonPath('data.adult', true)->assertJsonPath('data.plan.plus', true)->assertJsonPath('data.plan.source', 'demo')->assertJsonPath('data.counts.groups', 0);
        $this->assertStringNotContainsString('1990', (string) $shown->getContent());
        // Usage as counts only: the person page has the fuller set, a list row the few.
        $shown->assertJsonPath('data.stats.songs', 0)->assertJsonPath('data.stats.level', 1)->assertJsonPath('data.stats.lastActivity', null)->assertJsonPath('data.stats.practiceMinutes.total', 0);
        $this->getJson('/api/admin/people/'.$young->sqid())->assertJsonPath('data.adult', false)->assertJsonPath('data.plan.plus', false);
        $this->getJson('/api/admin/people/'.$unknown->sqid())->assertJsonPath('data.adult', null);

        $ids = fn (string $query): array => array_column((array) $this->getJson('/api/admin/people?'.$query)->assertOk()->json('data'), 'id');
        $this->assertSame([$adult->sqid()], $ids('plan=plus'));
        $this->assertSame([$young->sqid()], $ids('adult=0'));
        $this->assertSame([$adult->sqid()], $ids('role=tester'));
        $this->assertNotContains($adult->sqid(), $ids('plan=free'));
        $listed = $this->getJson('/api/admin/people?sort=active');
        $this->assertMatchesContract($listed, 'admin.people.list', 200);
        $this->assertSame(['songs', 'lessonsDone', 'streakWeeks', 'lastActivity', 'choirs', 'flights', 'coursesStarted', 'shares', 'takes'], array_keys((array) $listed->json('data.0.stats')));

        // An account's own audit entries: about them, or done by them.
        $this->putJson('/api/admin/people/'.$young->sqid().'/trust', ['level' => 2, 'note' => 'Known to us.'])->assertOk();
        $entries = (array) $this->getJson('/api/admin/audit?user='.$young->sqid())->assertOk()->json('data');
        $this->assertNotEmpty($entries);
        $this->assertSame([], (array) $this->getJson('/api/admin/audit?user='.$unknown->sqid())->json('data'));
        $this->assertNotNull($admin);
    }

    public function test_the_activity_counts_ai_choirs_courses_shares_and_groups_and_lists_by_choirs(): void
    {
        $this->actingAsAdmin();
        $version = TemplateVersion::factory()->create();
        $ana = User::factory()->create(['name' => 'Ana']);
        $ben = User::factory()->create(['name' => 'Ben']);
        $cal = User::factory()->create(['name' => 'Cal']);
        $song = static fn (User $user, array $with = []): OwnChoirRequest => OwnChoirRequest::factory()->create(['user_id' => $user->id, 'template_version_id' => $version->id, 'status' => OwnChoirStatus::Ready, 'ready_at' => now(), 'tries' => 1, 'first_claimed_at' => now(), 'part_minutes' => 4.0, ...$with]);

        // Ana: three songs made (one deleted since), one failed on her take, a remake and a friend's parts not hers.
        $first = $song($ana);
        $song($ana);
        $song($ana, ['status' => OwnChoirStatus::Deleted]);
        $song($ana, ['status' => OwnChoirStatus::Failed, 'ready_at' => null, 'failure' => 'clip_unusable', 'gpu_seconds' => 20]);
        $song($ana, ['parent_request_id' => $first->id, 'remake' => true]);
        // Ben: one song made, and Ana's choir joined.
        $song($ben);
        OwnChoirMember::factory()->create(['own_choir_request_id' => $first->id, 'user_id' => $ben->id]);
        // Ana leads a group Ben sings in; Ana lends her voice; Ana started two courses and shared once.
        $group = Group::factory()->create(['director_id' => $ana->id]);
        GroupMember::factory()->create(['group_id' => $group->id, 'user_id' => $ben->id]);
        BetaSinger::factory()->create(['user_id' => $ana->id, 'volunteer' => true]);
        UserLearning::factory()->create(['user_id' => $ana->id, 'progress' => ['lessons' => ['l1' => ['stars' => 2]], 'courses' => ['rounds' => ['lessons' => ['r1' => ['stars' => 1]]], 'blend' => ['lessons' => ['b1' => ['stars' => 0]]]]]]);

        $listed = $this->getJson('/api/admin/people?sort=choirs');
        $this->assertMatchesContract($listed, 'admin.people.list', 200);
        $rows = collect($listed->json('data'))->keyBy('id');
        $this->assertSame([$ana->sqid(), $ben->sqid()], array_slice(array_column((array) $listed->json('data'), 'id'), 0, 2), 'Most choirs first.');
        $this->assertSame([3, 2, 'choir'], [$rows[$ana->sqid()]['stats']['choirs'], $rows[$ana->sqid()]['stats']['coursesStarted'], $rows[$ana->sqid()]['stats']['lastActivity']['kind']]);

        $ids = fn (string $query): array => array_column((array) $this->getJson('/api/admin/people?'.$query)->assertOk()->json('data'), 'id');
        $this->assertEqualsCanonicalizing([$ana->sqid(), $ben->sqid()], $ids('uses=choir'));
        $this->assertNotContains($cal->sqid(), $ids('uses=choir'));
        $this->getJson('/api/admin/people?sort=loudest')->assertUnprocessable();

        $ana_ = $this->getJson('/api/admin/people/'.$ana->sqid());
        $this->assertMatchesContract($ana_, 'admin.people.show', 200);
        $ana_->assertJsonPath('data.stats.choir.made', 3)->assertJsonPath('data.stats.choir.failed', 1)->assertJsonPath('data.stats.choir.joined', 0)
            ->assertJsonPath('data.stats.choir.savedVoice', false)->assertJsonPath('data.stats.groups', ['led' => 1, 'member' => 0])->assertJsonPath('data.stats.lendsVoice', true);
        // The free window counts what reached the renderer: the made, the deleted and the take's failure after GPU work.
        $this->assertEquals(16.0, $ana_->json('data.stats.choir.partMinutes'));
        $this->getJson('/api/admin/people/'.$ben->sqid())->assertJsonPath('data.stats.choir.joined', 1)->assertJsonPath('data.stats.groups', ['led' => 0, 'member' => 1])->assertJsonPath('data.stats.lendsVoice', false);
    }

    public function test_flights_of_fly_the_song_count_apart_from_takes_and_find_who_flew(): void
    {
        $this->travelTo(now()->startOfDay()->addHours(12)); // before the sign-in: soon after midnight, noon is past an admin's session
        $this->actingAsAdmin();
        [$ana, $ben, $cal, $dot] = array_map(static fn (string $name): User => User::factory()->create(['name' => $name]), ['Ana', 'Ben', 'Cal', 'Dot']);
        // Each saved with its song, whose change comes a moment after the take, as the app sends them.
        $sing = static function (User $user, ?string $source, int $minutesAgo, array $with = []): Take {
            $at = now()->subMinutes($minutesAgo);
            $project = Project::factory()->create(['user_id' => $user->id, 'created_at' => $at, 'updated_at' => $at->copy()->addSeconds(20)]);

            return Take::factory()->create(['part_id' => Part::factory()->create(['project_id' => $project->id])->id, 'source' => $source, 'created_at' => $at, ...$with]);
        };
        // Ana: two takes, then three flights, one that never arrived; one flight shared, and one take.
        $sing($ana, null, 300);
        $sing($ana, null, 200);
        $flown = $sing($ana, 'flight', 100);
        $sing($ana, 'flight', 90);
        $sing($ana, 'flight', 80, ['status' => Take::UPLOADING]);
        $shared = Harmony::factory()->create(['user_id' => $ana->id, 'project_id' => $flown->project_id, 'created_at' => now()->subMinutes(95)]);
        $shared->forceFill(['flight' => ['v' => 1]])->save();
        Harmony::factory()->create(['user_id' => $ana->id, 'project_id' => $flown->project_id, 'created_at' => now()->subMinutes(190)]);
        // Ben flew, then sang elsewhere; Cal only sang; Dot flew, and came back to that song an hour later.
        $sing($ben, 'flight', 60);
        $sing($ben, null, 30);
        $sing($cal, null, 30);
        $later = $sing($dot, 'flight', 90);
        Project::query()->whereKey($later->project_id)->toBase()->update(['updated_at' => now()->subMinutes(30)]);

        $listed = $this->getJson('/api/admin/people');
        $this->assertMatchesContract($listed, 'admin.people.list', 200);
        $stats = collect($listed->json('data'))->pluck('stats', 'id');
        $this->assertSame([2, 2, 2], [$stats[$ana->sqid()]['flights'], $stats[$ana->sqid()]['takes'], $stats[$ana->sqid()]['shares']], 'no recording in both');
        $this->assertSame([1, 1, 0], [$stats[$ben->sqid()]['flights'], $stats[$ben->sqid()]['takes'], $stats[$cal->sqid()]['flights']]);
        // Saving a flight's own song isn't something they did after it; an hour later it is.
        $this->assertSame(['flight', 'song', 'song'], [$stats[$ana->sqid()]['lastActivity']['kind'], $stats[$cal->sqid()]['lastActivity']['kind'], $stats[$dot->sqid()]['lastActivity']['kind']]);
        $this->assertSame(now()->subMinutes(80)->utc()->toIso8601ZuluString(), $stats[$ana->sqid()]['lastActivity']['at']);

        $found = $this->getJson('/api/admin/people?uses=flight')->assertOk();
        $this->assertEqualsCanonicalizing([$ana->sqid(), $ben->sqid(), $dot->sqid()], array_column((array) $found->json('data'), 'id'));
        // The take gone, the flight they shared still says so.
        Take::query()->where('user_id', $ana->id)->delete();
        $this->assertContains($ana->sqid(), array_column((array) $this->getJson('/api/admin/people?uses=flight')->json('data'), 'id'));

        $page = $this->getJson('/api/admin/people/'.$ana->sqid());
        $this->assertMatchesContract($page, 'admin.people.show', 200);
        $page->assertJsonPath('data.stats.shares', 2)->assertJsonPath('data.stats.flightsShared', 1);
        $this->getJson('/api/admin/people/'.$cal->sqid())->assertJsonPath('data.stats.flightsShared', 0);
    }

    public function test_every_sort_pages_on_and_a_full_page_reads_without_a_query_per_person(): void
    {
        $this->actingAsAdmin();
        $version = TemplateVersion::factory()->create();

        foreach (User::factory()->count(55)->create() as $i => $user) {
            if ($i % 3 === 0) {
                OwnChoirRequest::factory()->create(['user_id' => $user->id, 'template_version_id' => $version->id, 'status' => OwnChoirStatus::Ready, 'ready_at' => now()]);
            }
        }

        // Newest first, the default, pages on too.
        $newest = $this->getJson('/api/admin/people')->assertOk();
        $this->getJson('/api/admin/people?cursor='.urlencode((string) $newest->json('meta.nextCursor')))->assertOk()->assertJsonCount(6, 'data');

        // And last seen first: its cursor names a computed column too.
        $active = $this->getJson('/api/admin/people?sort=active')->assertOk();
        $this->getJson('/api/admin/people?sort=active&cursor='.urlencode((string) $active->json('meta.nextCursor')))->assertOk()->assertJsonCount(6, 'data');

        $first = $this->getJson('/api/admin/people?sort=choirs')->assertOk();
        $this->assertCount(50, $first->json('data'));
        $cursor = (string) $first->json('meta.nextCursor');
        $this->assertNotSame('', $cursor);
        $next = $this->getJson('/api/admin/people?sort=choirs&cursor='.urlencode($cursor))->assertOk();
        $this->assertCount(6, $next->json('data'), 'The admin and the 55 across two pages, none twice.');
        $this->assertSame([], array_intersect(array_column((array) $first->json('data'), 'id'), array_column((array) $next->json('data'), 'id')));
    }
}
