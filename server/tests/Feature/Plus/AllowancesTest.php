<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Settings' Free plan list (UX review ★5): usage.show's allowances, each free allowance and how much is used, every
 * limit gone with Plus.
 */
final class AllowancesTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_free_account_sees_each_allowance_and_its_use(): void
    {
        $this->actingAs(User::factory()->create());
        $this->postJson('/api/mixes/claim', ['projectId' => (string) Str::uuid()])->assertOk();

        $shown = $this->getJson('/api/usage');
        $this->assertMatchesContract($shown, 'usage.show', 200);
        $shown->assertJsonPath('data.allowances.tracks', ['freeSong' => null])
            ->assertJsonPath('data.allowances.mixes', ['used' => 1, 'limit' => 3])
            ->assertJsonPath('data.allowances.songs', null)
            ->assertJsonPath('data.allowances.choir', null)
            ->assertJsonPath('data.allowances.privateSongs', ['used' => 0, 'limit' => 1])
            ->assertJsonPath('data.allowances.storage.usedBytes', 0);
    }

    public function test_plus_has_no_limits(): void
    {
        $this->actingAs(User::factory()->create(['plan' => 'plus']));

        $this->getJson('/api/usage')->assertOk()
            ->assertJsonPath('data.allowances.mixes.limit', null)
            ->assertJsonPath('data.allowances.privateSongs.limit', null);
    }
}
