<?php

declare(strict_types=1);

namespace Tests\Feature\Plus;

use App\Support\Flags;
use App\Support\Pages\Prices;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Learning tracks to take away are Plus behind tracks_plus (Hillel, 2026-11-28): the app's gate reads the switch, and
 * the Plus sheet's counts say it was opened from a track.
 */
final class TracksPlusSwitchTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_switch_reaches_the_app(): void
    {
        $this->getJson('/api/auth/config')->assertOk()->assertJsonPath('data.tracksPlus', false);

        app(Flags::class)->set('tracks_plus', 'on', null, 'test');
        $this->getJson('/api/auth/config')->assertJsonPath('data.tracksPlus', true);
    }

    public function test_the_plus_sheet_from_a_track_is_counted(): void
    {
        config(['counts.enabled' => true]);

        $this->postJson('/api/counts', ['events' => [['kind' => 'plus_sheet_shown'], ['kind' => 'plus_sheet_shown:export_tracks'], ['kind' => 'plus_sheet_tap:export_tracks'], ['kind' => 'plus_sheet_tap:made_up']], 'signedIn' => true])->assertNoContent();

        $this->assertEqualsCanonicalizing(['plus_sheet_shown', 'plus_sheet_shown:export_tracks', 'plus_sheet_tap:export_tracks'], DB::table('usage_counts')->pluck('kind')->all());
    }

    public function test_the_one_offs_prices_come_from_the_config_in_each_currency(): void
    {
        $this->assertSame(['currency' => 'usd', 'song' => '$2.99', 'pass' => '$4.99', 'passUntil' => '2026-12-31', 'taxIncluded' => false], Prices::tracks('usd'));
        $this->assertNotNull(Prices::tracks('gbp'));
        $this->assertNull(Prices::tracks('jpy'));
        foreach (['pp_take_shown', 'pp_take_tap', 'pp_plus_shown', 'pp_plus_tap', 'plus_sheet_tap:course_end'] as $kind) {
            $this->assertContains($kind, (array) config('counts.kinds'));
        }
    }
}
