<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Mail\Account\ChoirInvoiceMail;
use App\Mail\Account\ChoirTrialMail;
use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\User;
use App\Support\Flags;
use App\Support\Ids;
use App\Support\Usage\Plans;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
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
    private function planEvent(string $type, Group $group, string $price = 'price_choir_25', string $status = 'active', bool $invoiced = false, ?int $trialEnd = null): TestResponse
    {
        $director = User::query()->findOrFail($group->director_id);
        $director->forceFill(['stripe_id' => $director->stripe_id ?? 'cus_test_'.$director->id])->save();

        return $this->stripeEvent($type, [
            'id' => 'sub_choir_'.$group->id,
            'customer' => $director->stripe_id,
            'status' => $status,
            'collection_method' => $invoiced ? 'send_invoice' : 'charge_automatically',
            'trial_end' => $trialEnd,
            'currency' => 'usd',
            'metadata' => ['type' => 'choir_'.$group->id, 'name' => 'choir_'.$group->id, 'kind' => 'choir_plan'],
            'items' => ['data' => [['id' => 'si_choir_'.$group->id, 'quantity' => 1, 'current_period_end' => $trialEnd ?? now()->addYear()->getTimestamp(), 'price' => ['id' => $price, 'product' => 'prod_choir']]]],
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
        // Above Stripe's button: where a choir plan is canceled, its group's page, never Settings.
        $this->assertStringContainsString("Cancel online any time from your choir group's page, under Billing.", $checkout['terms']);
        $this->assertSame(1, $this->counted('checkout_started:choir_25'));

        $this->planEvent('customer.subscription.created', $c['group'])->assertOk();
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.plan', 'choir_25')->assertJsonPath('data.plan.limit', 25)
            // When it renews and at what, as Stripe says it (the UX review's item 8).
            ->assertJsonPath('data.plan.renewal.price', '$149')->assertJsonPath('data.plan.renewal.taxIncluded', false)->assertJsonPath('data.plan.invoiceDueAt', null);
        $this->assertStringStartsWith(now()->addYear()->utc()->toDateString(), (string) $this->getJson('/api/groups/'.$c['id'])->json('data.plan.renewal.at'));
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

    public function test_a_plan_chosen_in_the_trial_starts_its_paid_year_when_the_trial_ends(): void
    {
        Mail::fake();
        $this->on();
        $c = $this->choir();
        $end = ChoirTrial::query()->firstOrFail()->ends_at;
        // In the trial, the date a plan chosen now would start: the trial's end, for "Nothing is charged until ...".
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.yearStartsAt', $end->utc()->toIso8601ZuluString());

        $this->postJson('/api/groups/'.$c['id'].'/plan/checkout', ['plan' => 'choir_25', 'currency' => 'usd', 'startNowConsent' => true])->assertCreated();
        $this->assertSame($end->toIso8601ZuluString(), $this->stripe->choirCheckouts[0]['trialUntil']?->toIso8601ZuluString());

        // Stripe's subscription, on its trial until then: the plan is active now (no pause, no trial-ending email),
        // counted once; the director's Plus comes with the paid year.
        $this->planEvent('customer.subscription.created', $c['group'], status: 'trialing', trialEnd: $end->getTimestamp())->assertOk();
        $this->planEvent('customer.subscription.created', $c['group'], status: 'trialing', trialEnd: $end->getTimestamp())->assertOk();
        $shown = $this->getJson('/api/groups/'.$c['id']);
        $this->assertMatchesContract($shown, 'groups.show', 200);
        $shown->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.plan', 'choir_25')->assertJsonPath('data.plan.offer', null)->assertJsonPath('data.plan.renewal', null)
            ->assertJsonPath('data.plan.yearStartsAt', $end->utc()->toIso8601ZuluString());
        $this->assertSame(1, $this->counted('choir_paid:choir_25'));
        $this->assertSame('free', app(Plans::class)->plan($c['director']->fresh()));

        // A first rehearsal set after choosing moves the trial's end, and the paid year with it.
        $this->patchJson('/api/groups/'.$c['id'], ['rehearsal' => ['date' => now()->addDays(25)->toDateString(), 'weekly' => false]])->assertOk();
        $later = ChoirTrial::query()->firstOrFail()->ends_at;
        $this->assertTrue($later->gt($end));
        $this->assertSame([['sub_choir_'.$c['group']->id, $later->toIso8601ZuluString()]], $this->stripe->choirTrialsExtended);
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.yearStartsAt', $later->utc()->toIso8601ZuluString());

        $this->travelTo($later->copy()->subDays(2));
        $this->artisan('app:choir-trials:mail')->assertSuccessful();
        Mail::assertNotQueued(ChoirTrialMail::class, fn (ChoirTrialMail $mail): bool => $mail->kind === 'ending');

        // The trial over, the paid year has started: the director's Plus with it.
        $this->travelTo($later->copy()->addHour());
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.yearStartsAt', null);
        $this->assertSame('plus', app(Plans::class)->plan($c['director']->fresh()));
    }

    public function test_with_under_49_hours_of_trial_left_the_year_starts_the_day_its_chosen(): void
    {
        $this->on();
        $c = $this->choir();
        $this->travelTo(ChoirTrial::query()->firstOrFail()->ends_at->copy()->subHours(48));

        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'trial')->assertJsonPath('data.plan.yearStartsAt', null);
        $this->postJson('/api/groups/'.$c['id'].'/plan/checkout', ['plan' => 'choir_25', 'currency' => 'usd', 'startNowConsent' => true])->assertCreated();
        $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', ['plan' => 'choir_25', 'currency' => 'usd', 'billingEmail' => 'office@choir.example.com', 'billingAddress' => ['country' => 'IE'], 'startNowConsent' => true])->assertOk();
        $this->assertSame([null, null], [$this->stripe->choirCheckouts[0]['trialUntil'], $this->stripe->choirInvoices[0]['trialUntil']]);
        $this->assertSame(now()->addDays(30)->toDateString(), $c['group']->fresh()?->invoice_due_at?->toDateString());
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

    public function test_paying_by_invoice_in_the_trial_is_active_now_invoiced_at_its_end_and_pauses_once_overdue(): void
    {
        $this->on();
        $c = $this->choir();

        $this->assertMatchesContract($this->postJson('/api/groups/'.$c['id'].'/plan/invoice', ['plan' => 'choir_25', 'currency' => 'usd', 'billingEmail' => 'not an email']), 'groups.plan.invoice', 422);
        // A country always, and a postal code where Stripe Tax needs one.
        $base = ['plan' => 'choir_25', 'currency' => 'usd', 'billingEmail' => 'office@choir.example.com', 'startNowConsent' => true];
        $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', $base)->assertStatus(422)->assertJsonValidationErrors('billingAddress');
        $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', [...$base, 'billingAddress' => ['country' => 'US']])->assertStatus(422)
            ->assertJsonValidationErrors(['billingAddress.postalCode' => 'Enter the postal code: an invoice to the US or Canada needs one.']);
        $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', [...$base, 'billingAddress' => ['country' => 'ireland']])->assertStatus(422)->assertJsonValidationErrors('billingAddress.country');
        $this->assertSame([], $this->stripe->choirInvoices);
        $made = $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', ['plan' => 'choir_60', 'currency' => 'eur', 'po' => 'PO-4471', 'billingEmail' => 'office@choir.example.com', 'billingAddress' => ['country' => 'IE', 'postalCode' => 'D02 X285', 'line1' => '1 Main Street', 'city' => 'Dublin'], 'startNowConsent' => true]);
        $this->assertMatchesContract($made, 'groups.plan.invoice', 200);
        $made->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.invoiced', true)->assertJsonPath('data.plan.plan', 'choir_60');
        // Chosen in the trial: the invoice comes at the trial's end (Stripe's trial on the subscription), due 30 days after.
        $end = ChoirTrial::query()->firstOrFail()->ends_at;
        $this->assertSame($end->toIso8601ZuluString(), $this->stripe->choirInvoices[0]['trialUntil']?->toIso8601ZuluString());
        $made->assertJsonPath('data.plan.yearStartsAt', $end->utc()->toIso8601ZuluString())->assertJsonPath('data.plan.invoiceDueAt', $end->copy()->addDays(30)->utc()->toIso8601ZuluString())
            ->assertJsonPath('data.plan.renewal', null);
        $this->assertSame($end->copy()->addDays(30)->toDateString(), $c['group']->fresh()?->invoice_due_at?->toDateString());
        $this->assertSame(['price_choir_60', 'eur', 'office@choir.example.com', 'PO-4471', 30], [$this->stripe->choirInvoices[0]['price'], $this->stripe->choirInvoices[0]['currency'], $this->stripe->choirInvoices[0]['billingEmail'], $this->stripe->choirInvoices[0]['po'], $this->stripe->choirInvoices[0]['daysUntilDue']]);
        $this->assertSame(1, $this->counted('choir_invoice_requested'));
        $this->assertNull($this->stripe->choirInvoices[0]['organisation']);
        // The billing organisation's address, for Stripe Tax and the invoice, in Stripe's shape.
        $this->assertSame(['country' => 'IE', 'postal_code' => 'D02 X285', 'line1' => '1 Main Street', 'city' => 'Dublin'], $this->stripe->choirInvoices[0]['address']);
        // Counted as a start like the card path; active from the request, but not paid until its invoice is (fix 8).
        $this->assertSame(1, $this->counted('checkout_started:choir_60'));
        $this->planEvent('customer.subscription.created', $c['group'], 'price_choir_60', 'active', invoiced: true)->assertOk();
        $this->assertSame(0, $this->counted('choir_paid:choir_60'));
        // The billing email and the PO live on Stripe's side only.
        $this->assertStringNotContainsString('office@choir.example.com', (string) json_encode(DB::table('groups')->get()));

        // Stripe's $0 opening invoice for the trial: paid at once, it clears nothing and counts nothing.
        $this->stripeEvent('invoice.paid', ['customer' => $c['director']->fresh()->stripe_id, 'amount_paid' => 0, 'subscription_details' => ['metadata' => ['type' => 'choir_'.$c['group']->id]], 'lines' => ['data' => []]], 'invoice')->assertOk();
        $this->assertSame(0, $this->counted('choir_paid:choir_60'));
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.invoiced', true);

        // Through the trial and the invoice's 30 days, active; overdue, it pauses. Paid (Stripe's invoice.paid): active again.
        $this->travel(59)->days();
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'active');
        $this->travel(2)->days();
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'paused');
        $this->stripeEvent('invoice.paid', ['customer' => $c['director']->fresh()->stripe_id, 'amount_paid' => 24900, 'subscription_details' => ['metadata' => ['type' => 'choir_'.$c['group']->id]], 'lines' => ['data' => []]], 'invoice')->assertOk();
        $this->getJson('/api/groups/'.$c['id'])->assertJsonPath('data.plan.status', 'active')->assertJsonPath('data.plan.invoiced', false);
        $this->assertSame(1, $this->counted('choir_paid:choir_60'));
        // A later invoice (next year's, or Stripe sending the event again) clears nothing and counts nothing more.
        $this->stripeEvent('invoice.paid', ['customer' => $c['director']->fresh()->stripe_id, 'amount_paid' => 24900, 'subscription_details' => ['metadata' => ['type' => 'choir_'.$c['group']->id]], 'lines' => ['data' => []]], 'invoice')->assertOk();
        $this->assertSame(1, $this->counted('choir_paid:choir_60'));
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

    public function test_an_invoiced_plans_invoice_goes_to_its_billing_contact_once_and_the_directors_email_stays(): void
    {
        Mail::fake();
        $this->on();
        $c = $this->choir();
        $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', ['plan' => 'choir_60', 'currency' => 'usd', 'po' => 'PO-4471', 'billingEmail' => 'office@choir.example.com', 'billingAddress' => ['country' => 'IE', 'postalCode' => 'D02 X285', 'line1' => '1 Main Street', 'city' => 'Dublin'], 'startNowConsent' => true])->assertOk();
        $director = $c['director']->fresh();
        $director->forceFill(['stripe_id' => $director->stripe_id ?? 'cus_test_'.$director->id])->save();
        $invoice = static fn (string $id, string $method = 'send_invoice', array $metadata = ['billing_email' => 'office@choir.example.com']): array => [
            'id' => $id,
            'customer' => $director->stripe_id,
            'collection_method' => $method,
            'hosted_invoice_url' => 'https://invoice.stripe.com/i/acct_test/'.$id,
            'amount_due' => 24900,
            'currency' => 'usd',
            'due_date' => now()->addDays(30)->getTimestamp(),
            'subscription_details' => ['metadata' => ['type' => 'choir_'.$c['group']->id, ...$metadata]],
            'lines' => ['data' => [['price' => ['id' => 'price_choir_60']]]],
        ];

        $this->stripeEvent('invoice.finalized', $invoice('in_1'))->assertOk();
        // Stripe sending the event again sends nothing more.
        $this->stripeEvent('invoice.finalized', $invoice('in_1'))->assertOk();
        // A card plan's invoice, and one with no billing email, send nothing.
        $this->stripeEvent('invoice.finalized', $invoice('in_2', 'charge_automatically'))->assertOk();
        $this->stripeEvent('invoice.finalized', $invoice('in_3', 'send_invoice', []))->assertOk();
        // Nor Stripe's $0 opening invoice for a plan chosen in the trial: nothing to pay yet.
        $this->stripeEvent('invoice.finalized', [...$invoice('in_0'), 'amount_due' => 0])->assertOk();

        Mail::assertQueuedCount(1);
        // No organisation given: the opening names no one else.
        Mail::assertQueued(ChoirInvoiceMail::class, fn (ChoirInvoiceMail $mail): bool => str_contains($mail->render(), 'Ana Ruiz asked us to send you this invoice for the Thursday Singers plan'));
        Mail::assertQueued(ChoirInvoiceMail::class, function (ChoirInvoiceMail $mail): bool {
            $html = $mail->render();

            return $mail->hasTo('office@choir.example.com') && $mail->plan === 'choir_60' && $mail->singers === 60 && $mail->amount === '$249'
                && str_contains($html, 'https://invoice.stripe.com/i/acct_test/in_1') && str_contains($html, 'Ana Ruiz') && str_contains($html, 'An invoice for Thursday Singers') && ! str_contains($html, ':choir')
                && $mail->hasReplyTo((string) config('site.contact_email')) && $mail->envelope()->subject === 'Invoice for Thursday Singers from Stackapella';
        });
        // The director's own email is never the billing one: nothing here changes it.
        $this->assertNotSame('office@choir.example.com', $director->fresh()->email);

        // A Spanish director's: the amount as Spanish writes it, though Stripe's webhook runs in English.
        $director->forceFill(['locale' => 'es'])->save();
        $this->stripeEvent('invoice.finalized', $invoice('in_4'))->assertOk();
        Mail::assertQueued(ChoirInvoiceMail::class, fn (ChoirInvoiceMail $mail): bool => $mail->amount === "249\u{A0}US$");
    }

    public function test_an_invoice_names_its_organisation_where_its_sent_and_never_the_choir_twice(): void
    {
        $this->on();
        $c = $this->choir();
        $long = str_repeat('a', 101);
        $body = ['plan' => 'choir_25', 'currency' => 'usd', 'billingEmail' => 'office@choir.example.com', 'billingAddress' => ['country' => 'IE'], 'startNowConsent' => true];
        $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', [...$body, 'organisation' => $long])->assertStatus(422)->assertJsonValidationErrors('organisation');
        $this->postJson('/api/groups/'.$c['id'].'/plan/invoice', [...$body, 'organisation' => " St Paul's Church "])->assertOk();
        $this->assertSame("St Paul's Church", $this->stripe->choirInvoices[0]['organisation']);

        $mail = static fn (?string $org, string $requester = 'Ana Ruiz'): string => (new ChoirInvoiceMail('Thursday Singers', $requester, 'choir_25', 25, '$149', '1 January 2027', 'https://invoice.stripe.com/i/x', $org))->render();
        // The organisation, where it's sent; with no director's name, the choir asks.
        $this->assertStringContainsString('Ana Ruiz asked us to send this invoice to St Paul&#039;s Church, for the Thursday Singers plan', $mail("St Paul's Church"));
        $this->assertStringContainsString('The choir asked us to send this invoice to St Paul&#039;s Church', $mail("St Paul's Church", ''));
        // Never the choir's own name a second time, however it's spaced or cased.
        $this->assertStringContainsString('Ana Ruiz asked us to send you this invoice for the Thursday Singers plan', $mail('thursday  singers'));
    }
}
