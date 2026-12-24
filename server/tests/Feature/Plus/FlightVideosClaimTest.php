<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\User;
use App\Support\Flags;
use App\Support\Sharing\Flight;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * A flight of Fly the Song as a video (Hillel, 2026-12-23): an account's first one free, then Plus. The server only remembers
 * which take the free one was made of.
 */
final class FlightVideosClaimTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['counts.enabled' => true]);
    }

    public function test_a_guest_has_none_and_cannot_claim(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.flightVideo', null);
        $this->assertMatchesContract($this->postJson('/api/flight-videos/claim', ['takeId' => (string) Str::uuid()]), 'flightVideos.claim', 401);
    }

    public function test_the_first_take_told_of_is_kept_and_a_later_one_changes_nothing(): void
    {
        $this->actingAs(User::factory()->create());
        $config = $this->getJson('/api/auth/config');
        $this->assertMatchesContract($config, 'auth.config', 200);
        $config->assertJsonPath('data.flightVideo', ['take' => null, 'limit' => 1]);
        [$first, $second] = [(string) Str::uuid(), (string) Str::uuid()];

        $claimed = $this->postJson('/api/flight-videos/claim', ['takeId' => strtoupper($first)]);
        $this->assertMatchesContract($claimed, 'flightVideos.claim', 200);
        $claimed->assertJsonPath('data', ['take' => $first, 'limit' => 1]);

        // Told of again, and another one, late or from a second device: the first, with no error, and counted once.
        foreach ([$first, $second] as $take) {
            $this->postJson('/api/flight-videos/claim', ['takeId' => $take])->assertOk()->assertJsonPath('data', ['take' => $first, 'limit' => 1]);
        }
        $this->getJson('/api/auth/config')->assertJsonPath('data.flightVideo.take', $first);
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'flight_video_free_used')->sum('count'));

        $this->assertMatchesContract($this->postJson('/api/flight-videos/claim', ['takeId' => 'not-a-uuid']), 'flightVideos.claim', 422);
    }

    public function test_plus_has_no_limit_and_uses_none_so_the_free_one_is_there_if_plus_ends(): void
    {
        $user = User::factory()->create(['plan' => 'plus']);
        $this->actingAs($user);
        $this->postJson('/api/flight-videos/claim', ['takeId' => (string) Str::uuid()])->assertOk()->assertJsonPath('data', ['take' => null, 'limit' => null]);

        $user->forceFill(['plan' => 'free'])->save();
        $this->actingAs($user->fresh() ?? $user);
        $this->getJson('/api/auth/config')->assertJsonPath('data.flightVideo', ['take' => null, 'limit' => 1]);
    }

    public function test_someone_under_18_gets_it_as_adults_do(): void
    {
        $this->actingAs(User::factory()->create(['age_band' => 'u18']));
        $take = (string) Str::uuid();

        $this->getJson('/api/auth/config')->assertJsonPath('data.flightVideo', ['take' => null, 'limit' => 1]);
        $this->postJson('/api/flight-videos/claim', ['takeId' => $take])->assertOk()->assertJsonPath('data.take', $take);
    }

    public function test_settings_list_says_whether_it_was_used_while_flights_are_shared(): void
    {
        $this->actingAs(User::factory()->create());
        app(Flags::class)->set(Flight::FLAG, 'off', null, 'test');
        $this->getJson('/api/usage')->assertJsonPath('data.allowances.flightVideo', null);

        app(Flags::class)->set(Flight::FLAG, 'on', null, 'test');
        $this->getJson('/api/usage')->assertJsonPath('data.allowances.flightVideo', ['used' => 0, 'limit' => 1]);
        $this->postJson('/api/flight-videos/claim', ['takeId' => (string) Str::uuid()])->assertOk();
        $shown = $this->getJson('/api/usage');
        $this->assertMatchesContract($shown, 'usage.show', 200);
        $shown->assertJsonPath('data.allowances.flightVideo', ['used' => 1, 'limit' => 1]);
    }
}
