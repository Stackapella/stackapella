<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** "What should we call you?" (Hillel, 2026-12-02): asked once, remembered on the account whether answered or skipped. */
final class NameAskedTest extends TestCase
{
    use RefreshDatabase;

    public function test_name_asked_is_false_until_answered_or_skipped_then_stays_true(): void
    {
        $user = User::factory()->create(['name' => '']);
        $this->actingAs($user->fresh() ?? $user);

        $shown = $this->getJson('/api/account');
        $this->assertMatchesContract($shown, 'account.show', 200);
        $shown->assertJsonPath('data.nameAsked', false);

        $skipped = $this->patchJson('/api/account', ['nameAsked' => true]);
        $this->assertMatchesContract($skipped, 'account.update', 200);
        $skipped->assertJsonPath('data.nameAsked', true)->assertJsonPath('data.name', '');
        $at = $user->fresh()?->name_asked_at;
        $this->assertNotNull($at);

        // Asked again later keeps the first time; a name saves as before; false isn't taken.
        $this->travel(1)->days();
        $this->patchJson('/api/account', ['nameAsked' => true, 'name' => 'Lin'])->assertOk()->assertJsonPath('data.name', 'Lin');
        $this->assertSame($at->toIso8601String(), $user->fresh()?->name_asked_at?->toIso8601String());
        $this->patchJson('/api/account', ['nameAsked' => false])->assertUnprocessable();
    }
}
