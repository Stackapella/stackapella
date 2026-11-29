<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Mix downloads (docs/plus-sales-plan.md section 7.4): an own song's mix, MP3 or WAV, the first 3 songs free with an
 * account, then Plus; a song already claimed stays free.
 */
final class MixesClaimTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['counts.enabled' => true]);
    }

    public function test_a_guest_has_no_mixes_and_cannot_claim(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.mixes', null);
        $this->assertMatchesContract($this->postJson('/api/mixes/claim', ['projectId' => (string) Str::uuid()]), 'mixes.claim', 401);
    }

    public function test_three_songs_are_free_the_same_song_again_is_free_and_a_fourth_needs_plus(): void
    {
        $this->actingAs(User::factory()->create());
        $this->getJson('/api/auth/config')->assertJsonPath('data.mixes', ['used' => 0, 'limit' => 3, 'projects' => []]);
        [$a, $b, $c, $d] = [(string) Str::uuid(), (string) Str::uuid(), (string) Str::uuid(), (string) Str::uuid()];

        $first = $this->postJson('/api/mixes/claim', ['projectId' => $a]);
        $this->assertMatchesContract($first, 'mixes.claim', 200);
        $first->assertJsonPath('data', ['used' => 1, 'limit' => 3, 'projects' => [$a]]);
        // The same song again: the same answer, nothing more used.
        $this->postJson('/api/mixes/claim', ['projectId' => strtoupper($a)])->assertJsonPath('data.used', 1);
        $this->postJson('/api/mixes/claim', ['projectId' => $b])->assertJsonPath('data.used', 2);
        $this->assertSame(0, $this->counted('mix_free_used'));
        $this->postJson('/api/mixes/claim', ['projectId' => $c])->assertJsonPath('data.projects', [$a, $b, $c]);
        $this->assertSame(1, $this->counted('mix_free_used'));

        $refused = $this->postJson('/api/mixes/claim', ['projectId' => $d]);
        $this->assertMatchesContract($refused, 'mixes.claim', 403);
        $refused->assertJsonPath('code', 'plus_required')->assertJsonPath('reason', 'mix_limit')->assertJsonPath('mixes.used', 3);
        $this->assertSame(1, $this->counted('mix_limit_reached'));
        // A song among the three is still free after the limit.
        $this->postJson('/api/mixes/claim', ['projectId' => $b])->assertOk();
        $this->getJson('/api/auth/config')->assertJsonPath('data.mixes.projects', [$a, $b, $c]);

        $this->assertMatchesContract($this->postJson('/api/mixes/claim', ['projectId' => 'not-a-uuid']), 'mixes.claim', 422);
    }

    public function test_plus_has_no_limit_and_claims_nothing(): void
    {
        $this->actingAs(User::factory()->create(['plan' => 'plus']));

        $this->postJson('/api/mixes/claim', ['projectId' => (string) Str::uuid()])
            ->assertOk()->assertJsonPath('data', ['used' => 0, 'limit' => null, 'projects' => []]);
        $this->getJson('/api/auth/config')->assertJsonPath('data.mixes.limit', null);
    }

    private function counted(string $kind): int
    {
        return (int) DB::table('usage_counts')->where('kind', $kind)->sum('count');
    }
}
