<?php

declare(strict_types=1);

namespace Tests\Feature\AiVoices;

use App\Models\OwnChoirConsent;
use App\Models\OwnChoirRequest;
use App\Models\OwnChoirVoice;
use App\Models\User;
use App\Support\Flags;
use App\Support\OwnChoir\OwnChoir;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The AI choir is for adults: an account whose own birth date says under 18 isn't offered it and can't start one, whatever the app sends
 * ("adult: true" was all the server asked for until 2026-12-23). What such an account might have can still be seen and deleted.
 */
final class ChoirAdultsOnlyTest extends TestCase
{
    use RefreshDatabase;

    private function singer(int $yearsAgo): User
    {
        app(Flags::class)->set('own_choir', 'on', null, 'Adults only');
        $born = now()->subYears($yearsAgo)->subMonths(2);
        $user = User::factory()->create();
        $user->forceFill(['birth_month' => $born->month, 'birth_year' => $born->year])->save();

        return $user->fresh() ?? $user;
    }

    public function test_someone_under_18_is_never_offered_it_and_cant_agree_or_start(): void
    {
        $user = $this->singer(16);
        $this->actingAs($user);

        $this->getJson('/api/auth/config')->assertOk()->assertJsonPath('data.ownChoir', false);
        $this->getJson('/api/own-choir')->assertOk()->assertJsonPath('data', null);
        $this->postJson('/api/own-choir/consent', ['version' => OwnChoir::termsVersion(), 'adult' => true])->assertNotFound();
        $this->assertDatabaseCount('own_choir_consents', 0);

        // Agreed before this rule: still not started, from a new clip or a kept voice.
        OwnChoirConsent::factory()->create(['user_id' => $user->id]);
        OwnChoirVoice::factory()->create(['user_id' => $user->id]);
        $this->postJson('/api/own-choir/requests', ['templateId' => 'amazing-grace'])->assertNotFound();
        $this->assertSame(0, OwnChoirRequest::query()->count());

        // Theirs to see and delete.
        $this->getJson('/api/own-choir')->assertOk()->assertJsonPath('data.requests', []);
        $this->deleteJson('/api/own-choir/voice')->assertSuccessful();
    }

    public function test_an_account_loaded_without_its_birth_date_is_looked_up_not_let_through(): void
    {
        $young = $this->singer(15);
        $this->assertFalse(OwnChoir::on(User::query()->whereKey($young->id)->first(['id', 'name'])));

        $adult = $this->singer(40);
        $this->assertTrue(OwnChoir::on(User::query()->whereKey($adult->id)->first(['id', 'name'])));
    }

    public function test_an_adult_and_an_account_with_no_birth_date_keep_it(): void
    {
        $adult = $this->singer(30);
        $this->actingAs($adult);
        $this->getJson('/api/auth/config')->assertOk()->assertJsonPath('data.ownChoir', true);
        $this->postJson('/api/own-choir/consent', ['version' => OwnChoir::termsVersion(), 'adult' => true])->assertSuccessful();

        $unsaid = User::factory()->create();
        $unsaid->forceFill(['birth_month' => null, 'birth_year' => null])->save();
        $this->assertTrue(OwnChoir::on($unsaid->fresh()));
        $this->assertTrue(OwnChoir::on(null));
    }

    public function test_it_opens_by_itself_once_they_are_18(): void
    {
        $user = $this->singer(17);
        $this->assertFalse(OwnChoir::on($user));
        $this->travel(2)->years();
        $this->assertTrue(OwnChoir::on($user));
    }
}
