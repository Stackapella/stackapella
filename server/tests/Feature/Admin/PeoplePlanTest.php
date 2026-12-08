<?php

declare(strict_types=1);

namespace Tests\Feature\Admin;

use App\Models\Group;
use App\Models\GroupMember;
use App\Models\StoreSubscription;
use App\Models\User;
use App\Support\Flags;
use App\Support\Groups\ChoirPlans;
use App\Support\Usage\Plans;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Admin > People's plan (Hillel saw someone who pays for Plus by card listed as Free, 2026-12-08): the list's column says
 * what Plans::plan says, the filter agrees, and a Plus that's set to end says its last day.
 */
final class PeoplePlanTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->freezeSecond();
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
    }

    /**
     * @param  array<string, mixed>  $with
     */
    private function card(string $status = 'active', array $with = [], ?User $user = null): User
    {
        $user ??= User::factory()->create();
        $user->subscriptions()->forceCreate(['user_id' => $user->id, 'type' => 'default', 'stripe_id' => 'sub_'.uniqid(), 'stripe_status' => $status, 'stripe_price' => 'price_year', 'quantity' => 1, ...$with]);

        return $user;
    }

    /**
     * @param  array<string, mixed>  $with
     */
    private function store(array $with = []): User
    {
        $user = User::factory()->create(['store_plus_until' => now()->addMonth()->startOfSecond()]);
        StoreSubscription::factory()->create(['user_id' => $user->id, 'expires_at' => $user->store_plus_until, ...$with]);

        return $user;
    }

    /**
     * The director of a choir group, with its plan's subscription (none for null).
     *
     * @param  array<string, mixed>|null  $subscription
     * @param  array<string, mixed>  $group
     */
    private function director(?array $subscription = [], array $group = []): User
    {
        $user = User::factory()->create();
        $choir = Group::factory()->create(['director_id' => $user->id, ...$group]);

        return $subscription === null ? $user : $this->card('active', ['type' => ChoirPlans::type($choir), ...$subscription], $user);
    }

    /** A singer in a choir on a paid plan. */
    private function singer(): User
    {
        $user = User::factory()->create();
        GroupMember::factory()->create(['group_id' => $this->director()->directedGroups()->firstOrFail()->id, 'user_id' => $user->id]);

        return $user;
    }

    /** @return array<string, array{plus: bool, choir: bool, endsAt: string|null}> each person's plan in the list */
    private function listed(string $query = ''): array
    {
        $list = $this->getJson('/api/admin/people'.$query)->assertOk();
        $this->assertMatchesContract($list, 'admin.people.list', 200);

        return array_column((array) $list->json('data'), 'plan', 'id');
    }

    /**
     * Each way to have Plus or not: [the person, Plus?, its last day, only from their choir's plan?].
     *
     * @return array<string, array{0: User, 1: bool, 2: string|null, 3?: bool}>
     */
    private function everyone(): array
    {
        $month = now()->addMonth()->startOfSecond();
        $end = $month->copy()->utc()->toIso8601ZuluString();
        $grace = (int) config('billing.past_due_grace_days');
        // An earlier subscription that ended, then a new one; and the other way round, the latest being the one that counts.
        $back = $this->card('canceled', ['ends_at' => now()->subMonth(), 'created_at' => now()->subYear()]);
        $this->card('active', ['created_at' => now()->subDay()], $back);
        $left = $this->card('active', ['created_at' => now()->subYear()]);
        $this->card('canceled', ['ends_at' => now()->subDay(), 'created_at' => now()->subWeek()], $left);
        $returned = $this->director(['stripe_status' => 'canceled', 'ends_at' => now()->subMonth(), 'created_at' => now()->subYear()]);
        $this->card('active', ['type' => ChoirPlans::type($returned->directedGroups()->firstOrFail())], $returned);
        $twice = $this->card('active', ['ends_at' => $month]);
        StoreSubscription::factory()->create(['user_id' => $twice->id]);
        $twice->forceFill(['store_plus_until' => now()->addYear()])->save();

        return [
            'free' => [User::factory()->create(), false, null],
            'card' => [$this->card(), true, null],
            'card, on a trial' => [$this->card('trialing', ['trial_ends_at' => now()->addWeek()]), true, null],
            'card, cancelled, still running' => [$this->card('active', ['ends_at' => $month]), true, $end],
            'card, cancelled, over' => [$this->card('canceled', ['ends_at' => now()->subDay()]), false, null],
            'card, a payment retried' => [$this->card('past_due', [], User::factory()->create(['past_due_until' => now()->addDay()])), true, null],
            'card, past the last retry, in its grace' => [$this->card('past_due', [], User::factory()->create(['past_due_until' => now()->subDays($grace)->addHour()])), true, null],
            'card, past the grace' => [$this->card('past_due', [], User::factory()->create(['past_due_until' => now()->subDays($grace)->subHour()])), false, null],
            'card, never paid' => [$this->card('incomplete'), false, null],
            'card, unpaid' => [$this->card('unpaid'), false, null],
            'card, back again' => [$back, true, null],
            'card, the latest over' => [$left, false, null],
            'card cancelled, a store renewing' => [$twice, true, null],
            'a choir\'s plan' => [$this->director(), true, null, true],
            'a choir\'s plan, cancelled, still running' => [$this->director(['ends_at' => $month]), true, $end, true],
            'a choir\'s plan, over' => [$this->director(['stripe_status' => 'canceled', 'ends_at' => now()->subDay()]), false, null],
            'a choir\'s plan, a payment retried' => [$this->director(['stripe_status' => 'past_due']), true, null, true],
            'a choir\'s plan, its year not begun' => [$this->director(['stripe_status' => 'trialing', 'trial_ends_at' => now()->addWeek()]), false, null],
            'a choir\'s plan, its invoice not due yet' => [$this->director([], ['invoice_due_at' => now()->addDay()]), true, null, true],
            'a choir\'s plan, its invoice overdue' => [$this->director([], ['invoice_due_at' => now()->subDay()]), false, null],
            'a choir\'s plan set by hand' => [$this->director(null, ['plan_override' => 'founding', 'plan_limit' => 60]), true, null, true],
            'a choir\'s plan set by hand until a day' => [$this->director(null, ['plan_override' => 'larger', 'plan_limit' => 90, 'plan_until' => $month]), true, $end, true],
            'a choir\'s plan set by hand, over' => [$this->director(null, ['plan_override' => 'larger', 'plan_limit' => 90, 'plan_until' => now()->subDay()]), false, null],
            'a choir with no plan' => [$this->director(null), false, null],
            'a choir\'s plan come back to' => [$returned, true, null, true],
            'a choir\'s plan for a choir since handed over' => [$this->card('active', ['type' => 'choir_0']), false, null],
            'their own Plus ending, the choir\'s going on' => [$this->card('active', ['ends_at' => $month], $this->director()), true, null],
            'their own Plus and the choir\'s, both ending' => [$this->card('active', ['ends_at' => $month], $this->director(['ends_at' => now()->addWeek()])), true, $end],
            'a choir\'s singer' => [$this->singer(), false, null],
            'App Store' => [$this->store(), true, null],
            'App Store, cancelled, still running' => [$this->store(['will_renew' => false]), true, $end],
            'Google Play' => [$this->store(['store' => StoreSubscription::GOOGLE]), true, null],
            'a store, over' => [User::factory()->create(['store_plus_until' => now()->subDay()]), false, null],
            'class code' => [User::factory()->create(['school_plus_until' => $month]), true, $end],
            'class code, over' => [User::factory()->create(['school_plus_until' => now()->subDay()]), false, null],
            'invoice' => [User::factory()->create(['plus_paid_until' => $month]), true, $end],
            'invoice, over' => [User::factory()->create(['plus_paid_until' => now()->subDay()]), false, null],
            'coach' => [User::factory()->create(['coach_active_at' => now(), 'plus_paid_until' => $month]), true, null],
            'demo' => [User::factory()->create(['plan' => 'plus']), true, null],
        ];
    }

    public function test_the_list_says_plus_for_every_source_and_the_filter_agrees(): void
    {
        $admin = $this->actingAsAdmin();
        $everyone = $this->everyone();
        $plans = app(Plans::class);
        $rows = $this->listed();

        foreach ($everyone as $what => $one) {
            [$person, $plus, $endsAt] = $one;
            $this->assertSame($plus ? 'plus' : 'free', $plans->plan($person->fresh() ?? $person), "{$what}: the plan itself");
            $this->assertSame(['plus' => $plus, 'choir' => $one[3] ?? false, 'endsAt' => $endsAt], $rows[$person->sqid()], $what);
        }

        $ids = fn (bool $plus): array => collect($rows)->filter(fn (array $plan): bool => $plan['plus'] === $plus)->keys()->sort()->values()->all();
        $this->assertSame($ids(true), collect($this->listed('?plan=plus'))->keys()->sort()->values()->all());
        $this->assertSame($ids(false), collect($this->listed('?plan=free'))->keys()->sort()->values()->all());
        $this->assertContains($admin->sqid(), $ids(false));
    }

    public function test_a_cancelled_plus_says_its_last_day_until_then_and_free_after(): void
    {
        $admin = $this->actingAsAdmin();
        $end = now()->addMonth()->startOfSecond();
        $iso = $end->copy()->utc()->toIso8601ZuluString();
        $card = $this->card('active', ['ends_at' => $end]);
        $store = $this->store(['will_renew' => false]);
        $director = $this->director(['ends_at' => $end]);

        foreach ([$card, $store, $director] as $person) {
            $this->assertSame(['plus' => true, 'choir' => $person->is($director), 'endsAt' => $iso], $this->listed()[$person->sqid()]);
            $this->assertArrayHasKey($person->sqid(), $this->listed('?plan=plus'));
            $this->getJson('/api/admin/people/'.$person->sqid())->assertOk()->assertJsonPath('data.plan.plus', true)->assertJsonPath('data.plan.endsAt', $iso)->assertJsonPath('data.plan.renewsAt', null);
        }

        $this->travelTo($end->copy()->addMinute());
        $this->actingAsAdmin($admin);

        foreach ([$card, $store, $director] as $person) {
            $this->assertSame(['plus' => false, 'choir' => false, 'endsAt' => null], $this->listed()[$person->sqid()]);
            $this->assertArrayHasKey($person->sqid(), $this->listed('?plan=free'));
            $this->assertArrayNotHasKey($person->sqid(), $this->listed('?plan=plus'));
            $this->getJson('/api/admin/people/'.$person->sqid())->assertOk()->assertJsonPath('data.plan.plus', false)->assertJsonPath('data.plan.endsAt', null);
        }
    }

    public function test_the_persons_page_tells_a_plus_that_renews_from_one_that_ends(): void
    {
        $this->actingAsAdmin();
        $renewing = $this->store();
        $renews = $renewing->store_plus_until?->utc()->toIso8601ZuluString();
        $school = User::factory()->create(['school_plus_until' => now()->addMonth()->startOfSecond()]);

        $shown = $this->getJson('/api/admin/people/'.$renewing->sqid());
        $this->assertMatchesContract($shown, 'admin.people.show', 200);
        $shown->assertJsonPath('data.plan.source', 'apple')->assertJsonPath('data.plan.renewsAt', $renews)->assertJsonPath('data.plan.endsAt', null);

        $class = $this->getJson('/api/admin/people/'.$school->sqid());
        $this->assertMatchesContract($class, 'admin.people.show', 200);
        $class->assertJsonPath('data.plan.source', 'school')->assertJsonPath('data.plan.renewsAt', null)->assertJsonPath('data.plan.endsAt', $school->school_plus_until?->utc()->toIso8601ZuluString());
    }

    public function test_choir_plans_switched_off_give_their_directors_nothing(): void
    {
        $this->actingAsAdmin();
        $director = $this->director();
        app(Flags::class)->set('choir_seats', 'off', null, 'test');

        $this->assertSame(['plus' => false, 'choir' => false, 'endsAt' => null], $this->listed('?plan=free')[$director->sqid()]);
        $this->assertSame([], $this->listed('?plan=plus'));
    }

    public function test_a_self_hosted_install_lists_everyone_as_plus(): void
    {
        config(['selfhost.enabled' => true]);
        $admin = $this->actingAsAdmin();

        $this->assertSame([$admin->sqid() => ['plus' => true, 'choir' => false, 'endsAt' => null]], $this->listed('?plan=plus'));
        $this->assertSame([], $this->listed('?plan=free'));
    }

    public function test_a_full_page_makes_as_many_queries_as_one_person(): void
    {
        $this->actingAsAdmin();
        $queries = [];
        DB::listen(function (QueryExecuted $query) use (&$queries): void {
            $queries[] = $query->sql;
        });
        $count = function (int $rows) use (&$queries): int {
            $queries = [];
            $this->assertCount($rows, $this->listed());
            $this->assertCount(2, array_filter($queries, static fn (string $sql): bool => preg_match('/^select \* from `(store_)?subscriptions`/', $sql) === 1), 'the subscriptions, Stripe\'s and the stores\', once each');

            return count($queries);
        };
        $this->director();
        $this->listed(); // what's loaded once
        $few = $count(2);

        foreach (range(1, 16) as $i) {
            $this->card('active', ['ends_at' => now()->addMonth()]);
            $this->director();
            $this->store(['environment' => 'Sandbox']);
        }

        $this->assertSame($few, $count(50));
    }
}
