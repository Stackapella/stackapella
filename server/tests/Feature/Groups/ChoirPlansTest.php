<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\User;
use App\Support\Flags;
use App\Support\Ids;
use App\Support\Usage\Plans;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Support\CloudSave;
use Tests\Support\Plus;
use Tests\TestCase;

/**
 * Flat choir plans (Hillel, 2026-11-28; docs/plus-sales-plan.md section 1; the choir_seats switch): one free trial per
 * director, Choir 25 or 60 by card or invoice, a plan set by hand, a paused choir's own songs refused, the director of a
 * paid plan on Plus and its singers on the group's features only. Off, nothing changes.
 */
final class ChoirPlansTest extends TestCase
{
    use CloudSave;
    use Plus;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        app(SyncOfficialTemplates::class)->handle();
        $this->fakeStripe();
        config(['billing.choir.plans.choir_25.price' => 'price_choir_25', 'billing.choir.plans.choir_60.price' => 'price_choir_60', 'counts.enabled' => true]);
    }

    private function as(User $user): User
    {
        $user = $user->fresh() ?? $user;
        $this->actingAs($user);

        return $user;
    }

    private function on(): void
    {
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
    }

    private function ownSong(): string
    {
        $id = (string) Str::uuid();
        $data = (array) json_decode((string) file_get_contents(base_path('../web/templates/amazing-grace.json')), true);
        $this->putJson('/api/templates/'.$id, ['changeId' => (string) Str::uuid(), 'template' => [...$data, 'id' => $id, 'version' => 1, 'title' => 'Our Song for Gran', 'reviewed' => true]])->assertOk();

        return $id;
    }

    /**
     * A director, their group with its link and their own song shared, and members joined.
     *
     * @param  list<string>  $names
     * @return array{director: User, id: string, group: Group, song: string, token: string, members: array<string, User>}
     */
    private function choir(array $names = ['Sam', 'Kim'], ?User $director = null, string $name = 'Thursday Singers', ?string $song = null): array
    {
        $director = $this->as($director ?? User::factory()->create(['name' => 'Ana Ruiz']));
        $id = (string) $this->postJson('/api/groups', ['name' => $name, 'adult' => true])->assertCreated()->json('data.id');
        $token = Str::afterLast((string) $this->postJson('/api/groups/'.$id.'/link')->assertCreated()->json('data.url'), '/choir/');
        // A free director keeps one song of their own: a second group of theirs shares the first one's.
        $song ??= $this->ownSong();
        $this->postJson('/api/groups/'.$id.'/songs', ['templateId' => $song])->assertOk();
        $this->postJson('/api/groups/'.$id.'/songs', ['templateId' => 'amazing-grace'])->assertOk();
        $members = [];

        foreach ($names as $member) {
            $members[$member] = $this->as(User::factory()->create(['name' => $member]));
            $this->postJson('/api/choir/'.$token, ['adult' => true])->assertOk();
        }

        $this->as($director);

        return ['director' => $director, 'id' => $id, 'group' => Group::query()->findOrFail(Ids::decode($id)), 'song' => $song, 'token' => $token, 'members' => $members];
    }

    /** Stripe's word on the group's plan subscription, as its webhook sends it. */
    private function planEvent(string $type, Group $group, string $price = 'price_choir_25', string $status = 'active'): TestResponse
    {
        $director = User::query()->findOrFail($group->director_id);
        $director->forceFill(['stripe_id' => $director->stripe_id ?? 'cus_test_'.$director->id])->save();

        return $this->stripeEvent($type, [
            'id' => 'sub_choir_'.$group->id,
            'customer' => $director->stripe_id,
            'status' => $status,
            'metadata' => ['type' => 'choir_'.$group->id, 'name' => 'choir_'.$group->id, 'kind' => 'choir_plan'],
            'items' => ['data' => [['id' => 'si_choir_'.$group->id, 'quantity' => 1, 'price' => ['id' => $price, 'product' => 'prod_choir']]]],
        ]);
    }

    private function counted(string $kind): int
    {
        return (int) DB::table('usage_counts')->where('kind', $kind)->sum('count');
    }

    public function test_with_the_switch_off_there_is_no_plan_and_nothing_is_refused(): void
    {
        $c = $this->choir(['Sam'], User::factory()->create(['plan' => 'plus']));
        $view = $this->getJson('/api/groups/'.$c['id']);
        $this->assertMatchesContract($view, 'groups.show', 200);
        $view->assertJsonPath('data.plan', null);
        $this->getJson('/api/groups')->assertJsonPath('data.0.planStatus', null);
        $this->assertMatchesContract($this->postJson('/api/groups/'.$c['id'].'/plan/checkout', ['plan' => 'choir_25', 'currency' => 'usd']), 'groups.plan.checkout', 423);

        $this->as($c['members']['Sam']);
        $this->getJson('/api/templates/'.$c['song'])->assertOk();
        $this->assertSame(0, ChoirTrial::query()->count());
    }

    public function test_a_directors_one_trial_covers_their_groups_and_a_rehearsal_fixes_its_end(): void
    {
        $this->on();
        $c = $this->choir();
        $view = $this->getJson('/api/groups/'.$c['id']);
        $this->assertMatchesContract($view, 'groups.show', 200);
        $view->assertJsonPath('data.plan.status', 'trial')->assertJsonPath('data.plan.plan', null)->assertJsonPath('data.plan.limit', 60)->assertJsonPath('data.plan.used', 2)
            ->assertJsonPath('data.plan.rehearsalAt', null)->assertJsonPath('data.plan.offer', null)->assertJsonPath('data.plan.invoiced', false);
        $this->assertSame(now()->addDays(30)->toDateString(), substr((string) $view->json('data.plan.trialEndsAt'), 0, 10));
        $this->assertSame(1, $this->counted('choir_trial_started'));

        // The first rehearsal date set fixes the end at 14 days after it, never sooner than the 30 days without one; a
        // later date doesn't move it.
        $rehearsal = now()->addDays(10)->toDateString();
        $this->patchJson('/api/groups/'.$c['id'], ['rehearsal' => ['date' => $rehearsal, 'weekly' => false]])->assertOk();
        $this->patchJson('/api/groups/'.$c['id'], ['rehearsal' => ['date' => now()->addDays(40)->toDateString(), 'weekly' => false]])->assertOk();
        $shown = $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.rehearsalAt', $rehearsal);
        $this->assertSame(now()->addDays(30)->toDateString(), substr((string) $shown->json('data.plan.trialEndsAt'), 0, 10));

        // A member sees the status alone, and practises the choir's own song.
        $this->as($c['members']['Sam']);
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.songs.0.paused', false);
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan', ['status' => 'trial']);
        $this->getJson('/api/templates/'.$c['song'])->assertOk();

        // The day after the rehearsal, the director's sheet; in the last 3 days, the other.
        $this->as($c['director']);
        $this->travelTo(now()->addDays(11));
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.offer', 'trial_rehearsal');
        $this->travelTo(now()->addDays(6));
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.offer', 'trial_rehearsal');
        $this->travelTo(now()->addDays(11));
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.offer', 'trial_end');

        // A second group joins the running trial; once it's over, both pause, the second saying which used it.
        $second = $this->choir(['Lee'], $c['director'], 'Sunday Choir', $c['song']);
        $this->getJson('/api/groups/'.$second['id'])->assertJsonPath('data.plan.status', 'trial');
        $this->travelTo(now()->addDays(3));
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'paused')->assertJsonPath('data.plan.trialUsedWith', null)->assertJsonPath('data.plan.offer', null);
        $paused = $this->getJson('/api/groups/'.$second['id']);
        $this->assertMatchesContract($paused, 'groups.show', 200);
        $paused->assertJsonPath('data.plan.status', 'paused')->assertJsonPath('data.plan.trialUsedWith', 'Thursday Singers');
        $this->assertSame(1, ChoirTrial::query()->count());

        // Paused: the choir's own song is refused calmly; a library song stays free to learn alone.
        $this->as($c['members']['Sam']);
        // groups.show says so per song, as the server refuses it (director path fix 11): the own song, not the library one.
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.songs.0.paused', true)->assertJsonPath('data.songs.1.paused', false);
        $refused = $this->getJson('/api/templates/'.$c['song']);
        $this->assertMatchesContract($refused, 'templates.show', 403);
        $refused->assertJsonPath('code', 'plus_required')->assertJsonPath('reason', 'plan_paused');
        $this->getJson('/api/templates/amazing-grace')->assertOk();
        $this->getJson('/api/groups')->assertJsonPath('data.0.planStatus', 'paused');
    }

    public function test_a_members_choir_songs_for_practice_tracks_follow_the_plan(): void
    {
        $this->on();
        app(Flags::class)->set('tracks_plus', 'on', null, 'test');
        $c = $this->choir();

        // In the trial: the group's library song is theirs to take away; the choir's own song has no tracks to take.
        $this->as($c['members']['Sam']);
        $this->getJson('/api/auth/config')->assertJsonPath('data.tracks.songs', ['amazing-grace']);

        // Paused (the trial over, no plan): none.
        $this->travel(31)->days();
        $this->as($c['members']['Sam']);
        $this->getJson('/api/auth/config')->assertJsonPath('data.tracks.songs', []);
    }

    public function test_a_later_rehearsal_lengthens_the_trial_to_two_weeks_after_it_but_never_past_60_days(): void
    {
        $this->on();
        $c = $this->choir();
        $this->patchJson('/api/groups/'.$c['id'], ['rehearsal' => ['date' => now()->addDays(40)->toDateString(), 'weekly' => false]])->assertOk();
        $this->assertSame(now()->addDays(55)->toDateString(), substr((string) $this->getJson('/api/groups/'.$c['id'])->json('data.plan.trialEndsAt'), 0, 10));

        $far = $this->choir(['Lee'], null, 'Sunday Choir');
        $this->patchJson('/api/groups/'.$far['id'], ['rehearsal' => ['date' => now()->addDays(50)->toDateString(), 'weekly' => false]])->assertOk();
        $this->assertSame(now()->addDays(60)->toDateString(), substr((string) $this->getJson('/api/groups/'.$far['id'])->json('data.plan.trialEndsAt'), 0, 10));
    }

    public function test_the_director_pays_by_card_and_only_the_director_gets_plus(): void
    {
        $this->on();
        $c = $this->choir();

        $made = $this->postJson('/api/groups/'.$c['id'].'/plan/checkout', ['plan' => 'choir_25', 'currency' => 'usd', 'startNowConsent' => true]);
        $this->assertMatchesContract($made, 'groups.plan.checkout', 201);
        $checkout = $this->stripe->choirCheckouts[0];
        $this->assertSame(['choir_'.$c['group']->id, 'price_choir_25', 'usd'], [$checkout['type'], $checkout['price'], $checkout['currency']]);
        $this->assertStringContainsString('?plan=bought', $checkout['successUrl']);
        $this->assertSame(1, $this->counted('checkout_started:choir_25'));

        $this->planEvent('customer.subscription.created', $c['group'])->assertOk();
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.plan', 'choir_25')->assertJsonPath('data.plan.limit', 25);
        $this->assertSame(1, $this->counted('choir_paid:choir_25'));
        $this->assertSame('plus', app(Plans::class)->plan($c['director']->fresh()));
        $this->assertSame('free', app(Plans::class)->plan($c['members']['Sam']->fresh()));

        // Paid already: Checkout refuses, and says why.
        $this->assertMatchesContract($this->postJson('/api/groups/'.$c['id'].'/plan/checkout', ['plan' => 'choir_60', 'currency' => 'usd', 'startNowConsent' => true]), 'groups.plan.checkout', 409);
        $this->assertSame(1, $this->counted('checkout_refused:plan_active'));
        $this->assertSame(1, $this->counted('checkout_refused:choir_60'));

        // Up to Choir 60, prorated by Stripe.
        $up = $this->patchJson('/api/groups/'.$c['id'].'/plan', ['plan' => 'choir_60']);
        $this->assertMatchesContract($up, 'groups.plan.update', 200);
        $this->assertSame([['sub_choir_'.$c['group']->id, 'price_choir_60']], $this->stripe->choirSwaps);
        $up->assertJsonPath('data.plan.plan', 'choir_60')->assertJsonPath('data.plan.limit', 60);

        // A member can't buy it.
        $this->as($c['members']['Sam']);
        $this->assertMatchesContract($this->postJson('/api/groups/'.$c['id'].'/plan/checkout', ['plan' => 'choir_25', 'currency' => 'usd']), 'groups.plan.checkout', 403);
    }

    public function test_choir_25_holds_25_singers(): void
    {
        $this->on();
        $c = $this->choir(['Sam']);
        DB::table('group_members')->insert(array_map(fn (int $i): array => ['group_id' => $c['group']->id, 'user_id' => User::factory()->create()->id, 'role' => 'member', 'created_at' => now(), 'updated_at' => now()], range(1, 25)));

        $this->assertMatchesContract($this->postJson('/api/groups/'.$c['id'].'/plan/checkout', ['plan' => 'choir_25', 'currency' => 'usd', 'startNowConsent' => true]), 'groups.plan.checkout', 409);
        $this->assertSame(1, $this->counted('checkout_refused:too_many_singers'));

        // On Choir 25 with 25 singers... here 26: the next one is refused.
        DB::table('group_members')->where('group_id', $c['group']->id)->where('role', 'member')->limit(1)->delete();
        $this->planEvent('customer.subscription.created', $c['group'])->assertOk();
        $this->as(User::factory()->create());
        $full = $this->postJson('/api/choir/'.$c['token'], ['adult' => true]);
        $this->assertMatchesContract($full, 'groups.join', 409);
        $full->assertJsonPath('code', 'choir_full');
    }

    public function test_paying_by_invoice_is_active_from_the_request_and_pauses_once_overdue(): void
    {
        $this->on();
        $c = $this->choir();

        $this->assertMatchesContract($this->postJson('/api/groups/'.$c['id'].'/plan/invoice', ['plan' => 'choir_25', 'currency' => 'usd', 'billingEmail' => 'not an email']), 'groups.plan.invoice', 422);
        $made = $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', ['plan' => 'choir_60', 'currency' => 'eur', 'po' => 'PO-4471', 'billingEmail' => 'office@choir.example.com', 'startNowConsent' => true]);
        $this->assertMatchesContract($made, 'groups.plan.invoice', 200);
        $made->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.invoiced', true)->assertJsonPath('data.plan.plan', 'choir_60');
        $this->assertSame(['price_choir_60', 'eur', 'office@choir.example.com', 'PO-4471', 30], [$this->stripe->choirInvoices[0]['price'], $this->stripe->choirInvoices[0]['currency'], $this->stripe->choirInvoices[0]['billingEmail'], $this->stripe->choirInvoices[0]['po'], $this->stripe->choirInvoices[0]['daysUntilDue']]);
        $this->assertSame(1, $this->counted('choir_invoice_requested'));
        // The billing email and the PO live on Stripe's side only.
        $this->assertStringNotContainsString('office@choir.example.com', (string) json_encode(DB::table('groups')->get()));

        // Overdue: it pauses. Paid (Stripe's invoice.paid): it's active again.
        $this->travel(31)->days();
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'paused');
        $this->stripeEvent('invoice.paid', ['customer' => $c['director']->fresh()->stripe_id, 'subscription_details' => ['metadata' => ['type' => 'choir_'.$c['group']->id]], 'lines' => ['data' => []]], 'invoice')->assertOk();
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.invoiced', false);
    }

    public function test_staff_set_a_larger_choirs_plan_by_hand_in_sudo(): void
    {
        $this->on();
        $c = $this->choir();
        // Staff in sudo (a fresh second factor).
        $this->actingAsAdmin();

        $shown = $this->getJson('/api/admin/groups/'.$c['id'].'/plan');
        $this->assertMatchesContract($shown, 'admin.groups.plan.show', 200);
        $shown->assertJsonPath('data.plan.status', 'trial');
        $this->postJson('/api/admin/groups/'.$c['id'].'/plan', ['plan' => 'larger', 'reason' => 'Agreed by email'])->assertJsonValidationErrors(['limit']);

        $set = $this->postJson('/api/admin/groups/'.$c['id'].'/plan', ['plan' => 'larger', 'limit' => 120, 'reason' => 'Agreed by email']);
        $this->assertMatchesContract($set, 'admin.groups.plan.update', 200);
        $set->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.plan', 'larger')->assertJsonPath('data.plan.limit', 120);
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'admin.groups.plan_set')->count());
        $this->assertSame('plus', app(Plans::class)->plan($c['director']->fresh()));
    }
}
