<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\User;
use App\Support\Flags;
use App\Support\Site\PlusFeatures;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Early access (docs/plus-value-plan.md, feature 11): a feature switch at `plus` is on for Plus members who turned on Try
 * new features early, and off for everyone else. While no feature is at `plus`, nothing offers or mentions it.
 */
final class EarlyAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // A feature of the test's own: none of ours may open to early access yet.
        config(['counts.enabled' => true, 'flags' => [...(array) config('flags'), 'new_thing' => ['kind' => 'feature', 'values' => ['off', 'plus', 'on'], 'early' => true]]]);
    }

    private function open(string $value): void
    {
        app(Flags::class)->set('new_thing', $value, null, 'test');
    }

    private function singer(bool $plus, bool $early): User
    {
        return User::factory()->create(['plan' => $plus ? 'plus' : 'free', 'early_access' => $early])->fresh() ?? throw new \LogicException;
    }

    public function test_a_feature_at_plus_is_on_only_for_plus_members_who_try_new_features_early(): void
    {
        $flags = app(Flags::class);
        $early = $this->singer(true, true);
        $this->assertFalse($flags->onFor('new_thing', $early), 'off is off for everyone');

        $this->open('plus');
        $this->assertTrue($flags->early('new_thing'));
        $this->assertTrue($flags->onFor('new_thing', $early));
        $this->assertFalse($flags->onFor('new_thing', $this->singer(true, false)), 'Plus alone');
        $this->assertFalse($flags->onFor('new_thing', $this->singer(false, true)), 'their Plus ended');
        $this->assertFalse($flags->onFor('new_thing', null), 'signed out');
        $this->assertFalse($flags->on('new_thing'), 'never on for everyone, so a public page says nothing of it');

        // A head start, never a gate: then it opens to everyone.
        $this->open('on');
        $this->assertFalse($flags->early('new_thing'));
        $this->assertTrue($flags->onFor('new_thing', $this->singer(false, false)));
        $this->assertTrue($flags->on('new_thing'));
    }

    public function test_turning_it_on_needs_plus_and_turning_it_off_never_does(): void
    {
        $free = $this->singer(false, false);
        $refused = $this->actingAs($free)->patchJson('/api/account', ['earlyAccess' => true, 'bio' => 'Not kept']);
        $this->assertMatchesContract($refused, 'account.update', 403);
        $refused->assertJsonPath('code', 'plus_required')->assertJsonPath('reason', 'early_access');
        $this->assertNull($free->refresh()->bio);
        $this->patchJson('/api/account', ['earlyAccess' => false])->assertOk();
        $this->assertSame(0, (int) DB::table('usage_counts')->where('kind', 'early_access_on')->sum('count'));

        $plus = $this->singer(true, false);
        $on = $this->actingAs($plus)->patchJson('/api/account', ['earlyAccess' => true]);
        $this->assertMatchesContract($on, 'account.update', 200);
        $on->assertJsonPath('data.earlyAccess', true);
        $this->patchJson('/api/account', ['earlyAccess' => true])->assertOk();
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'early_access_on')->sum('count'));

        // Plus ends: not in force, though the choice is kept for when it's back.
        $plus->forceFill(['plan' => 'free'])->save();
        $this->actingAs($plus->fresh() ?? $plus)->getJson('/api/account')->assertOk()->assertJsonPath('data.earlyAccess', false);
        $plus->forceFill(['plan' => 'plus'])->save();
        $this->actingAs($plus->fresh() ?? $plus)->getJson('/api/account')->assertJsonPath('data.earlyAccess', true);
    }

    public function test_nothing_mentions_early_access_until_a_feature_is_in_it(): void
    {
        $none = $this->getJson('/api/auth/config');
        $this->assertMatchesContract($none, 'auth.config', 200);
        $none->assertJsonPath('data.earlyAccess', []);
        $this->assertNotContains('early', PlusFeatures::keys());
        $this->assertStringNotContainsString('New features before everyone', (string) $this->get('/pricing')->assertOk()->getContent());

        $this->open('plus');
        $this->getJson('/api/auth/config')->assertJsonPath('data.earlyAccess', ['new_thing']);
        $this->assertContains('early', PlusFeatures::keys());
        $this->assertStringContainsString('New features before everyone', (string) $this->get('/pricing')->assertOk()->getContent());

        $this->open('on');
        $this->getJson('/api/auth/config')->assertJsonPath('data.earlyAccess', []);
    }

    public function test_a_switch_that_may_open_early_says_so_in_full(): void
    {
        foreach ((array) config('flags') as $name => $definition) {
            if ($definition['early'] ?? false) {
                $this->assertSame('feature', $definition['kind'], (string) $name);
                $this->assertSame(['off', Flags::EARLY, 'on'], $definition['values'], (string) $name);
            }
        }
    }
}
