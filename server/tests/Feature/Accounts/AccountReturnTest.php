<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * A signed-in return counts against the account's first day (ai-voice, 2026-12-01; the data read's point 2: an account
 * back on another browser counted as a new device): once an account a day, the account keeping only that day.
 */
final class AccountReturnTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['counts.enabled' => true, 'admin.report_timezone' => 'UTC']);
        $this->travelTo(Carbon::parse('2026-11-20 12:00:00', 'UTC'));
    }

    /** @return array<string, int> each kind counted, as the account audience */
    private function counted(): array
    {
        return DB::table('usage_counts')->where('audience', 'account')->pluck('count', 'kind')->map(static fn (mixed $n): int => (int) $n)->sortKeys()->all();
    }

    /** @param  array<string, mixed>  $body */
    private function back(User $user, int $after, array $body = []): void
    {
        $this->travelTo(Carbon::parse('2026-11-20 12:00:00', 'UTC')->addDays($after));
        $this->actingAs($user)->postJson('/api/account/back', ['day' => now()->toDateString(), 'how' => 'app', ...$body])->assertNoContent();
    }

    public function test_the_account_keeps_its_devices_earliest_first_day(): void
    {
        $user = User::factory()->create()->fresh();
        $this->assertNotNull($user);
        // Until a device names one: the day it was made.
        $shown = $this->actingAs($user)->getJson('/api/account');
        $this->assertMatchesContract($shown, 'account.show', 200);
        $shown->assertJsonPath('data.firstDay', '2026-11-20');

        $this->assertMatchesContract($this->patchJson('/api/account', ['firstDay' => '2026-11-18']), 'account.update', 200);
        $this->patchJson('/api/account', ['firstDay' => '2026-11-19'])->assertJsonPath('data.firstDay', '2026-11-18');
        $this->patchJson('/api/account', ['firstDay' => '2026-11-17'])->assertJsonPath('data.firstDay', '2026-11-17');
        $this->assertMatchesContract($this->patchJson('/api/account', ['firstDay' => '2026-11-25']), 'account.update', 422);

        // An older account's first device to name a day arrived later: the day it was made stands.
        $older = User::factory()->create(['created_at' => '2026-11-10 09:00:00'])->fresh();
        $this->assertNotNull($older);
        $this->actingAs($older)->patchJson('/api/account', ['firstDay' => '2026-11-15'])->assertJsonPath('data.firstDay', '2026-11-10');
        $this->assertSame('2026-11-10', $older->fresh()?->first_day?->toDateString());
    }

    public function test_a_return_counts_once_a_day_across_the_accounts_devices_by_its_own_first_day(): void
    {
        $user = User::factory()->create(['first_day' => '2026-11-20']);
        // The first day itself is no return.
        $this->back($user, 0, ['step' => 'lesson1']);
        $this->assertSame([], $this->counted());

        // Day 1, from the device that holds day one: the return and week one, each with its tail; a second browser the
        // same day adds nothing.
        $this->back($user, 1, ['step' => 'lesson1']);
        $this->back($user, 1, ['how' => 'browser']);
        $this->assertSame(['back_d1' => 1, 'back_d1:lesson1.app' => 1, 'back_w1' => 1, 'back_w1:lesson1.app' => 1], $this->counted());
        $this->assertSame('2026-11-21', $user->fresh()?->back_on?->toDateString());

        // Day 3: week one was already counted, and 3 is no exact day.
        $this->back($user, 3);
        $this->assertSame(4, count($this->counted()));

        // Day 7 on another browser, with no day one of its own but a week song: no step tail, the song's.
        DB::table('usage_counts')->delete();
        $this->back($user, 7, ['step' => null, 'how' => 'browser', 'song' => true]);
        $this->assertSame(['back_d7' => 1, 'back_d7:song.browser' => 1], $this->counted());
        $this->assertSame([], DB::table('usage_counts')->where('audience', 'guest')->pluck('kind')->all());
    }

    public function test_week_one_counts_on_its_first_return_and_an_admin_and_a_bad_day_are_not_counted(): void
    {
        $user = User::factory()->create(['first_day' => '2026-11-20']);
        $this->back($user, 4, ['step' => 'take', 'form' => 'phone']);
        $this->assertSame(['back_w1' => 1, 'back_w1:phone' => 1, 'back_w1:take.app' => 1], $this->counted());

        $this->assertMatchesContract($this->actingAs($user)->postJson('/api/account/back', ['day' => '2026-11-30', 'how' => 'app']), 'account.back.create', 422);
        $this->actingAs($user)->postJson('/api/account/back', ['day' => now()->toDateString(), 'how' => 'tablet'])->assertUnprocessable();

        DB::table('usage_counts')->delete();
        $this->actingAsAdmin(User::factory()->admin()->create(['first_day' => '2026-11-23']));
        $this->postJson('/api/account/back', ['day' => now()->toDateString(), 'how' => 'app'])->assertNoContent();
        $this->assertSame([], $this->counted());
    }

    public function test_a_guest_cannot_post_a_return(): void
    {
        $this->postJson('/api/account/back', ['day' => now()->toDateString(), 'how' => 'app'])->assertUnauthorized();
    }

    public function test_existing_accounts_start_from_their_earliest_of_the_day_made_and_the_days_they_tried_things(): void
    {
        $made = User::factory()->create(['created_at' => '2026-11-10 23:30:00', 'tried' => ['record' => '2026-11-08']]);
        $plain = User::factory()->create(['created_at' => '2026-11-12 10:00:00', 'tried' => null]);
        $named = User::factory()->create(['first_day' => '2026-11-01']);
        DB::table('users')->whereIn('id', [$made->id, $plain->id])->update(['first_day' => null]);

        $migration = require base_path('database/migrations/2026_12_01_200000_add_first_day_to_users.php');
        $migration->up();
        $migration->up();

        $this->assertSame(['2026-11-08', '2026-11-12', '2026-11-01'], [$made->fresh()?->first_day?->toDateString(), $plain->fresh()?->first_day?->toDateString(), $named->fresh()?->first_day?->toDateString()]);
    }
}
