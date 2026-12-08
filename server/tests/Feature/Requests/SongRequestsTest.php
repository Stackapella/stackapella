<?php

declare(strict_types=1);

namespace Tests\Feature\Requests;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Actions\Users\DeleteAccount;
use App\Models\BellItem;
use App\Models\SongRequest;
use App\Models\SongRequestVote;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use App\Support\Flags;
use App\Support\Ids;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * Song requests (N7; contract/api.md, "Song requests (N7)"): asked for and voted on, merged and
 * released by Hillel, and everyone who wanted one told when it's ready.
 */
final class SongRequestsTest extends TestCase
{
    use RefreshDatabase;

    private function open(): void
    {
        app(Flags::class)->set('song_requests', 'on', null, 'Opening song requests');
    }

    private function person(string $name): User
    {
        $user = User::factory()->create(['name' => $name, 'trust_level_override' => 2])->fresh() ?? throw new \LogicException;
        $this->actingAs($user);

        return $user;
    }

    public function test_requests_are_closed_until_their_flag_opens(): void
    {
        $this->person('Ana');

        $this->assertMatchesContract($this->getJson('/api/requests'), 'requests.list', 404);
        $closed = $this->postJson('/api/requests', ['title' => 'Danny Boy']);
        $this->assertMatchesContract($closed, 'requests.create', 409);
        $closed->assertJsonPath('code', 'requests_closed');
    }

    public function test_staff_try_requests_before_the_switch_opens_them(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.songRequests', false);

        // Hillel previews them while they're closed to everyone else (frontend2's screens).
        $admin = $this->actingAsAdmin(User::factory()->admin()->create()->refresh());
        $this->getJson('/api/account')->assertJsonPath('data.songRequests', true);
        $this->postJson('/api/requests', ['title' => 'Danny Boy'])->assertCreated();
        $this->getJson('/api/requests')->assertOk()->assertJsonCount(1, 'data');

        $this->person('Ana');
        $this->getJson('/api/account')->assertJsonPath('data.songRequests', false);
        $this->getJson('/api/requests')->assertNotFound();
        $this->assertNotNull($admin->id);
    }

    public function test_people_ask_vote_and_the_same_title_is_a_vote(): void
    {
        $this->open();
        $ana = $this->person('Ana');

        $asked = $this->postJson('/api/requests', ['title' => 'Danny Boy', 'writer' => 'Traditional', 'why' => 'Our choir sings it at Christmas']);
        $this->assertMatchesContract($asked, 'requests.create', 201);
        $asked->assertJsonPath('data.votes', 1)->assertJsonPath('data.voted', true)->assertJsonPath('data.mine', true);
        $id = (string) $asked->json('data.id');
        $this->assertMatchesContract($this->postJson('/api/requests', ['title' => 'See https://spam.example']), 'requests.create', 422);
        $this->postJson('/api/requests', ['title' => '!!!'])->assertStatus(422)->assertJsonValidationErrors('title');

        // Sam asks for the same song: a vote for Ana's.
        $this->person('Sam');
        $same = $this->postJson('/api/requests', ['title' => 'danny boy!']);
        $this->assertMatchesContract($same, 'requests.create', 200);
        $same->assertJsonPath('data.id', $id)->assertJsonPath('data.votes', 2)->assertJsonPath('data.mine', false);
        $this->assertSame(1, SongRequest::query()->count());

        // Kim votes, takes it back.
        $this->person('Kim');
        $voted = $this->putJson('/api/requests/'.$id.'/vote');
        $this->assertMatchesContract($voted, 'requests.vote', 200);
        $voted->assertJsonPath('data.votes', 3);
        $this->putJson('/api/requests/'.$id.'/vote')->assertJsonPath('data.votes', 3);
        $this->assertMatchesContract($this->deleteJson('/api/requests/'.$id.'/vote'), 'requests.unvote', 200);
        $this->assertMatchesContract($this->putJson('/api/requests/nope/vote'), 'requests.vote', 404);
        $this->assertMatchesContract($this->deleteJson('/api/requests/nope/vote'), 'requests.unvote', 404);
        $this->actingAs(User::factory()->create(['trust_level_override' => 0])->fresh() ?? throw new \LogicException);
        $this->assertMatchesContract($this->putJson('/api/requests/'.$id.'/vote'), 'requests.vote', 403);

        // The list: by votes, searchable.
        $this->actingAs($ana);
        $this->postJson('/api/requests', ['title' => 'Shenandoah'])->assertCreated();
        $list = $this->getJson('/api/requests');
        $this->assertMatchesContract($list, 'requests.list', 200);
        $this->assertSame(['Danny Boy', 'Shenandoah'], array_column((array) $list->json('data'), 'title'));
        $this->assertSame(['Shenandoah'], array_column((array) $this->getJson('/api/requests?q=shenan')->json('data'), 'title'));
        $this->assertSame(['Shenandoah', 'Danny Boy'], array_column((array) $this->getJson('/api/requests?sort=newest')->json('data'), 'title'));
        $this->assertMatchesContract($this->getJson('/api/requests?sort=loudest'), 'requests.list', 422);
    }

    public function test_asking_has_its_own_daily_limit_whatever_the_trust_level(): void
    {
        $this->open();
        $this->actingAs(User::factory()->create(['trust_level_override' => 3])->fresh() ?? throw new \LogicException);

        foreach (range(1, 10) as $n) {
            $this->postJson('/api/requests', ['title' => 'Song number '.$n])->assertCreated();
        }

        $over = $this->postJson('/api/requests', ['title' => 'One too many']);
        $this->assertMatchesContract($over, 'requests.create', 429);
        $over->assertJsonPath('code', 'rate_limited');
    }

    public function test_hillel_merges_and_releases_and_everyone_who_wanted_it_hears(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $this->open();
        $ana = $this->person('Ana');
        $grace = (string) $this->postJson('/api/requests', ['title' => 'Amazing Grace'])->json('data.id');
        $sam = $this->person('Sam');
        $copy = (string) $this->postJson('/api/requests', ['title' => 'Amazing Grace (hymn)'])->json('data.id');

        $admin = $this->actingAsAdmin();
        $list = $this->getJson('/api/admin/requests');
        $this->assertMatchesContract($list, 'admin.requests.list', 200);
        $merged = $this->patchJson('/api/admin/requests/'.$copy, ['mergeInto' => $grace]);
        $this->assertMatchesContract($merged, 'admin.requests.update', 200);
        $merged->assertJsonPath('data.hidden', true)->assertJsonPath('data.mergedInto', $grace);
        $this->assertSame(2, SongRequest::query()->whereKey(Ids::decode($grace))->value('votes_count'));

        $this->assertMatchesContract($this->patchJson('/api/admin/requests/'.$grace, ['status' => 'ready', 'templateId' => 'nope']), 'admin.requests.update', 422);
        $this->assertMatchesContract($this->patchJson('/api/admin/requests/nope', ['status' => 'checking']), 'admin.requests.update', 404);
        $ready = $this->patchJson('/api/admin/requests/'.$grace, ['status' => 'ready', 'templateId' => 'amazing-grace']);
        $ready->assertOk()->assertJsonPath('data.status', 'ready')->assertJsonPath('data.template.id', 'amazing-grace');
        // Told once, both of them; never again.
        $this->patchJson('/api/admin/requests/'.$grace, ['status' => 'ready', 'templateId' => 'amazing-grace'])->assertOk();
        $this->assertSame([$ana->id, $sam->id], BellItem::query()->where('kind', 'request_ready')->orderBy('user_id')->pluck('user_id')->all());
        $this->assertNotNull($admin);

        $this->actingAs($ana);
        $this->getJson('/api/notifications')->assertJsonPath('data.0.request.id', $grace);
        $this->getJson('/api/requests')->assertJsonCount(1, 'data')->assertJsonPath('data.0.template.id', 'amazing-grace');

        // Sam's account goes: his vote with it, the request stays.
        app(DeleteAccount::class)->handle($sam, null);
        $this->assertSame(1, SongRequest::query()->whereKey(Ids::decode($grace))->value('votes_count'));
    }

    public function test_whoever_asked_stays_counted_and_hears_even_without_a_vote(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $this->open();
        $ana = $this->person('Ana');
        $id = (string) $this->postJson('/api/requests', ['title' => 'Amazing Grace'])->json('data.id');

        // A second tap on the vote isn't a change of mind.
        $tapped = $this->deleteJson('/api/requests/'.$id.'/vote');
        $this->assertMatchesContract($tapped, 'requests.unvote', 200);
        $tapped->assertJsonPath('data.votes', 1)->assertJsonPath('data.voted', true);

        // The live one, from before: its asker's vote gone. Counted again (and again), still one; a voter makes two.
        $request = SongRequest::query()->sole();
        SongRequestVote::query()->delete();
        $request->forceFill(['votes_count' => 0])->save();
        foreach ([1, 2] as $time) {
            (require database_path('migrations/2026_12_09_100000_count_the_askers_of_song_requests.php'))->up();
            $this->assertSame(1, $request->refresh()->votes_count, "run {$time}");
        }
        $this->getJson('/api/requests')->assertJsonPath('data.0.voted', true)->assertJsonPath('data.0.votes', 1);
        $sam = $this->person('Sam');
        $this->putJson('/api/requests/'.$id.'/vote')->assertJsonPath('data.votes', 2);

        // Merged into another, they're wanted there too; ready, each hears once.
        $kim = $this->person('Kim');
        $other = (string) $this->postJson('/api/requests', ['title' => 'Amazing Grace (hymn)'])->json('data.id');
        $this->actingAsAdmin();
        $this->patchJson('/api/admin/requests/'.$id, ['mergeInto' => $other])->assertOk();
        $this->assertSame(3, SongRequest::query()->whereKey(Ids::decode($other))->value('votes_count'));
        foreach ([1, 2] as $ignored) {
            $this->patchJson('/api/admin/requests/'.$other, ['status' => 'ready', 'templateId' => 'amazing-grace'])->assertOk();
        }
        $this->assertEqualsCanonicalizing([$ana->id, $sam->id, $kim->id], BellItem::query()->where('kind', 'request_ready')->pluck('user_id')->all());

        // An asker whose account goes is no longer counted.
        app(DeleteAccount::class)->handle($kim, null);
        $this->assertSame(2, SongRequest::query()->whereKey(Ids::decode($other))->value('votes_count'));
    }

    public function test_a_new_request_reaches_hillel_as_a_support_message_does_until_he_deals_with_it(): void
    {
        Notification::fake();
        $this->open();
        $hillel = User::factory()->admin()->create()->fresh() ?? throw new \LogicException;
        $this->person('Ana Ruiz');
        $ids = [];

        foreach (['Danny Boy', 'Shenandoah', 'Loch Lomond', 'Annie Laurie'] as $title) {
            $ids[] = (string) $this->postJson('/api/requests', ['title' => $title, 'writer' => 'Traditional', 'why' => 'Our choir loves it'])->json('data.id');
        }

        // An email as each is asked for: the song and why, never who. The same song again is only a vote.
        $sent = fn (): array => Notification::sent($hillel, OpsAlert::class)->map(static fn (OpsAlert $alert): string => $alert->toMail($hillel)->subject)->all();
        $this->assertSame(['Song request: Danny Boy', 'Song request: Shenandoah', 'Song request: Loch Lomond', 'Song request: Annie Laurie'], $sent());
        $mail = (string) Notification::sent($hillel, OpsAlert::class)->first()?->toMail($hillel)->render();
        $this->assertStringContainsString('Our choir loves it', $mail);
        $this->assertStringContainsString('/admin/requests', $mail);
        $this->assertStringNotContainsString('Ana', $mail);
        $this->person('Sam');
        $this->postJson('/api/requests', ['title' => 'danny boy'])->assertOk();
        $this->assertCount(4, $sent());
        // One the filter held says only that; and a flood stops emailing (they're all counted in Admin).
        $this->postJson('/api/requests', ['title' => 'Call me on 555 0101 0101'])->assertCreated();
        $this->postJson('/api/requests', ['title' => 'One more'])->assertCreated();
        $this->assertSame('A song request to check', $sent()[4]);
        $this->assertCount(5, $sent());
        $this->assertStringNotContainsString('555', (string) Notification::sent($hillel, OpsAlert::class)->last()?->toMail($hillel)->render());

        // Counted until a status, hiding or a merge.
        $this->actingAsAdmin($hillel);
        $count = function (): array {
            $overview = $this->getJson('/api/admin/overview');
            $this->assertMatchesContract($overview, 'admin.overview', 200);

            return (array) $overview->json('data.requests');
        };
        $this->assertSame(['waiting' => 6, 'late' => 0], $count());
        $this->patchJson('/api/admin/requests/'.$ids[0], ['status' => 'arranging'])->assertOk();
        $this->patchJson('/api/admin/requests/'.$ids[1], ['status' => 'cant'])->assertOk();
        $this->patchJson('/api/admin/requests/'.$ids[2], ['hidden' => true])->assertOk();
        $this->patchJson('/api/admin/requests/'.$ids[3], ['mergeInto' => $ids[0]])->assertOk();
        $this->assertSame(['waiting' => 2, 'late' => 0], $count());

        // Left too long, it's late, and the morning digest says so.
        $this->travel(3)->days();
        $this->actingAsAdmin($hillel);
        $this->assertSame(['waiting' => 2, 'late' => 2], $count());
        $this->artisan('app:digest --print')->expectsOutputToContain('2 song requests have waited more than 2 days.');
        $this->actingAsEditor();
        $this->getJson('/api/admin/overview')->assertJsonPath('data.requests', null);
    }

    public function test_held_words_and_reports_keep_a_request_out_of_sight(): void
    {
        $this->open();
        $this->person('Ana');
        $held = $this->postJson('/api/requests', ['title' => 'Call me on 555 0101 0101'])->assertCreated();
        $this->getJson('/api/requests')->assertJsonCount(0, 'data');
        // Asking for the same title again never shows the held one's words back.
        $this->person('Sam');
        $again = $this->postJson('/api/requests', ['title' => 'Call me on 555 0101 0101'])->assertCreated();
        $this->assertNotSame($held->json('data.id'), $again->json('data.id'));
        $this->person('Ana');

        $id = (string) $this->postJson('/api/requests', ['title' => 'Shenandoah'])->json('data.id');
        $this->app['auth']->forgetGuards();
        foreach (['203.0.113.1', '203.0.113.2'] as $ip) {
            $this->withServerVariables(['REMOTE_ADDR' => $ip])->postJson('/api/reports', ['requestId' => $id, 'reason' => 'offensive'])->assertNoContent();
        }
        $this->actingAs(User::factory()->create()->fresh() ?? throw new \LogicException);
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.3'])->postJson('/api/reports', ['requestId' => $id, 'reason' => 'offensive'])->assertNoContent();
        $this->getJson('/api/requests')->assertJsonCount(0, 'data');

        $this->actingAsAdmin();
        $this->patchJson('/api/admin/requests/'.$id, ['approve' => true])->assertOk()->assertJsonPath('data.held', false);
        $this->patchJson('/api/admin/requests/'.$held->json('data.id'), ['hidden' => true])->assertOk();
        $this->getJson('/api/requests')->assertJsonCount(1, 'data');
    }
}
