<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Models\Harmony;
use App\Models\HarmonyConsent;
use App\Models\User;
use App\Support\Sharing\HarmonyFacts;
use App\Support\Sharing\HarmonyFiles;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * The Plus badge beside the sharer's name on a shared song's page (docs/plus-value-plan.md, feature 11; Hillel,
 * 2026-12-21: on by default, never for minors). Worked out on read: gone when Plus ends or when they turn it off.
 */
final class PlusBadgeTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  array<string, mixed>  $with
     */
    private function sharer(array $with = []): User
    {
        return User::factory()->create(['name' => 'Ana Ruiz', 'plan' => 'plus', 'adult_confirmed_at' => now(), 'birth_month' => 5, 'birth_year' => 1990, ...$with])->fresh() ?? throw new \LogicException;
    }

    /**
     * @param  array<string, mixed>  $with
     */
    private function shared(User $owner, array $with = []): Harmony
    {
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $owner->id, ...$with]);
        Storage::disk('private')->put((string) $harmony->audio_key, 'aac');
        Storage::disk('private')->put((string) $harmony->card_key, 'jpg');
        app(HarmonyFiles::class)->sync($harmony);

        return $harmony->refresh();
    }

    private function badgeOn(Harmony $harmony): bool
    {
        return str_contains((string) $this->get('/h/'.$harmony->public_id)->assertOk()->getContent(), 'data-plus-badge');
    }

    private function counted(string $kind): int
    {
        return (int) DB::table('usage_counts')->where('kind', $kind)->sum('count');
    }

    public function test_a_plus_singers_shared_song_shows_the_badge_right_after_their_name(): void
    {
        $sam = User::factory()->create(['name' => 'Sam Lee', 'adult_confirmed_at' => now()]);
        $harmony = $this->shared($this->sharer(), ['singer_ids' => [$sam->id]]);
        HarmonyConsent::factory()->create(['harmony_id' => $harmony->id, 'user_id' => $sam->id, 'status' => HarmonyConsent::AGREED]);

        $html = (string) $this->get('/h/'.$harmony->public_id)->assertOk()->getContent();
        $this->assertMatchesRegularExpression('/Sung by Ana Ruiz<span class="s-plus-badge" data-plus-badge>.*?<\/span><\/span> and Sam Lee<\/b>/s', $html);
        $this->assertStringContainsString('(has Plus)', $html);

        // The facts keep the whole line for the card, the video and the link previews, with nothing of the badge in them.
        $page = app(HarmonyFacts::class)->page($harmony->refresh());
        $this->assertTrue($page['plusBadge']);
        $this->assertSame('Sung by Ana Ruiz and Sam Lee', $page['creditLine']);
        $this->assertSame(['Sung by Ana Ruiz', ' and Sam Lee'], $page['creditParts']);
        // Not in a player on someone else's page.
        $this->assertStringNotContainsString('plus-badge', (string) $this->get('/embed/h/'.$harmony->public_id)->assertOk()->getContent());
    }

    public function test_a_friend_with_plus_never_puts_a_badge_on_a_free_singers_song(): void
    {
        $sam = $this->sharer(['name' => 'Sam Lee']);
        $harmony = $this->shared($this->sharer(['plan' => 'free']), ['singer_ids' => [$sam->id]]);

        $this->assertFalse($this->badgeOn($harmony));
        $this->assertNull(app(HarmonyFacts::class)->page($harmony->refresh())['creditParts']);
    }

    public function test_the_sharer_turns_it_off_and_on_and_turning_it_off_is_counted_once(): void
    {
        config(['counts.enabled' => true]);
        $ana = $this->sharer();
        $harmony = $this->shared($ana);
        $this->actingAs($ana);
        $this->assertTrue($this->badgeOn($harmony));

        $off = $this->patchJson('/api/account', ['showPlusBadge' => false]);
        $this->assertMatchesContract($off, 'account.update', 200);
        $off->assertJsonPath('data.showPlusBadge', false);
        $this->patchJson('/api/account', ['showPlusBadge' => false])->assertOk();
        $this->assertFalse($this->badgeOn($harmony));
        $this->assertSame(1, $this->counted('plus_badge_off'));

        $this->patchJson('/api/account', ['showPlusBadge' => true])->assertOk()->assertJsonPath('data.showPlusBadge', true);
        $this->assertTrue($this->badgeOn($harmony));
        $this->patchJson('/api/account', ['showPlusBadge' => 'maybe'])->assertUnprocessable();
    }

    public function test_it_goes_when_plus_ends_and_comes_back_with_it(): void
    {
        $ana = $this->sharer(['plan' => 'free', 'plus_paid_until' => now()->addDays(3)]);
        $harmony = $this->shared($ana);
        $this->assertTrue($this->badgeOn($harmony));

        $this->travel(4)->days();
        $this->assertFalse($this->badgeOn($harmony));
        $ana->forceFill(['plus_paid_until' => now()->addMonth()])->save();
        $this->assertTrue($this->badgeOn($harmony));
    }

    public function test_never_for_a_minor_nor_for_someone_whose_age_we_dont_know(): void
    {
        $year = now()->year;

        foreach ([['adult_confirmed_at' => null, 'birth_month' => 1, 'birth_year' => $year - 15], ['adult_confirmed_at' => now(), 'birth_month' => 1, 'birth_year' => $year - 15], ['adult_confirmed_at' => null, 'birth_month' => null, 'birth_year' => null]] as $age) {
            $this->assertFalse($this->badgeOn($this->shared($this->sharer($age))), (string) json_encode($age));
        }
    }

    public function test_only_beside_their_own_name(): void
    {
        $this->assertFalse($this->badgeOn($this->shared($this->sharer(['hide_profile' => true]))), 'beside Anonymous');
        $this->assertFalse($this->badgeOn($this->shared($this->sharer(['name' => 'www.example.com']))), 'beside A singer');
    }

    public function test_none_on_a_self_hosted_install_where_every_account_has_plus(): void
    {
        config(['selfhost.enabled' => true]);

        $this->assertFalse(app(HarmonyFacts::class)->plusBadge($this->shared($this->sharer())));
    }

    public function test_in_spanish(): void
    {
        app()->setLocale('es');
        $page = app(HarmonyFacts::class)->page($this->shared($this->sharer()));

        $this->assertSame(['Cantada por Ana Ruiz', ''], $page['creditParts']);
        $this->assertSame('tiene Plus', __('sharing.page.has_plus'));
    }
}
