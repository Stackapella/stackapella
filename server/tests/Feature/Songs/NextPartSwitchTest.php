<?php

declare(strict_types=1);

namespace Tests\Feature\Songs;

use App\Models\User;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The next part of your song behind next_part: off for everyone, on for staff first, then for everyone once the
 * switch is on; its counts are allowed.
 */
final class NextPartSwitchTest extends TestCase
{
    use RefreshDatabase;

    public function test_staff_see_it_before_everyone(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.nextPart', false);
        $this->actingAs(User::factory()->create())->getJson('/api/auth/config')->assertJsonPath('data.nextPart', false);

        $editor = User::factory()->create();
        $editor->forceFill(['is_editor' => true])->save();
        $this->actingAs($editor)->getJson('/api/auth/config')->assertJsonPath('data.nextPart', true);

        app(Flags::class)->set('next_part', 'on', null, 'test');
        $this->actingAs(User::factory()->create())->getJson('/api/auth/config')->assertJsonPath('data.nextPart', true);
    }

    public function test_its_counts_are_allowed(): void
    {
        $kinds = (array) config('counts.kinds');

        foreach (['np_shown', 'np_open', 'np_done', 'parts_n:2', 'parts_n:8'] as $kind) {
            $this->assertContains($kind, $kinds);
        }

        $this->assertNotContains('parts_n:1', $kinds);
        $this->assertNotContains('parts_n:9', $kinds);
    }
}
