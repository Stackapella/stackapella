<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Models\User;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Learning tracks (Hillel, 2026-11-28; docs/plus-sales-plan.md section 2): the first song's practice tracks free with an
 * account, fixed by its first download, then Plus.
 */
final class TracksClaimTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        app(SyncOfficialTemplates::class)->handle();
        config(['counts.enabled' => true]);
    }

    public function test_off_there_is_nothing_to_claim_and_a_guest_has_no_tracks(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.tracks', null);
        $this->assertMatchesContract($this->postJson('/api/tracks/claim', ['templateId' => 'amazing-grace']), 'tracks.claim', 401);

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/auth/config')->assertJsonPath('data.tracks', null);
        $this->assertMatchesContract($this->postJson('/api/tracks/claim', ['templateId' => 'amazing-grace']), 'tracks.claim', 409);
    }

    public function test_the_first_song_is_free_and_fixed_and_another_is_refused_with_what_they_have(): void
    {
        app(Flags::class)->set('tracks_plus', 'on', null, 'test');
        $ana = User::factory()->create();
        $this->actingAs($ana);
        $this->getJson('/api/auth/config')->assertJsonPath('data.tracks', ['freeSong' => null, 'songs' => []]);

        $claimed = $this->postJson('/api/tracks/claim', ['templateId' => 'amazing-grace']);
        $this->assertMatchesContract($claimed, 'tracks.claim', 200);
        $claimed->assertJsonPath('data.freeSong', 'amazing-grace');
        // The same song again: the same answer, counted once.
        $this->postJson('/api/tracks/claim', ['templateId' => 'amazing-grace'])->assertOk();
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'tracks_claimed')->sum('count'));

        $refused = $this->postJson('/api/tracks/claim', ['templateId' => 'silent-night']);
        $this->assertMatchesContract($refused, 'tracks.claim', 409);
        $refused->assertJsonPath('code', 'free_song_used')->assertJsonPath('tracks.freeSong', 'amazing-grace');
        $this->getJson('/api/auth/config')->assertJsonPath('data.tracks.freeSong', 'amazing-grace');

        $this->assertMatchesContract($this->postJson('/api/tracks/claim', ['templateId' => 'not-a-song']), 'tracks.claim', 422);
    }

    public function test_practise_away_takes_the_same_free_song_counted_apart(): void
    {
        app(Flags::class)->set('tracks_plus', 'on', null, 'test');
        $this->actingAs(User::factory()->create());

        $this->postJson('/api/tracks/claim', ['templateId' => 'amazing-grace', 'for' => 'away'])->assertOk()->assertJsonPath('data.freeSong', 'amazing-grace');
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'away_free_used')->sum('count'));
        $this->assertSame(0, (int) DB::table('usage_counts')->where('kind', 'tracks_claimed')->sum('count'));
        // One song covers both: the tracks for it are the same answer, another song is refused either way.
        $this->postJson('/api/tracks/claim', ['templateId' => 'amazing-grace'])->assertOk();
        $this->postJson('/api/tracks/claim', ['templateId' => 'silent-night', 'for' => 'away'])->assertStatus(409)->assertJsonPath('code', 'free_song_used');
        $this->postJson('/api/tracks/claim', ['templateId' => 'amazing-grace', 'for' => 'later'])->assertStatus(422);
    }
}
