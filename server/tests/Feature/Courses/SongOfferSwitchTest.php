<?php

declare(strict_types=1);

namespace Tests\Feature\Courses;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Song pieces, phase 2 (docs/song-snippets-plan.md): the offer of the whole song behind song_offer, and only while
 * song_pieces is on too; its counts are kept.
 */
final class SongOfferSwitchTest extends TestCase
{
    use RefreshDatabase;

    private const KINDS = ['song_offer_shown', 'song_offer_open', 'song_offer_ask_shown', 'song_offer_ask_open', 'song_offer_ask_not', 'song_detour_back', 'song_detour_done'];

    public function test_the_offer_needs_its_switch_and_the_song_pieces(): void
    {
        $config = fn (): bool => (bool) $this->getJson('/api/auth/config')->assertOk()->json('data.songOffer');

        $this->assertFalse($config());

        // Its own switch alone offers nothing: there's no song piece to follow.
        app(Flags::class)->set('song_offer', 'on', null, 'test');
        $this->assertFalse($config());

        app(Flags::class)->set('song_pieces', 'on', null, 'test');
        $this->assertTrue($config());

        app(Flags::class)->set('song_offer', 'off', null, 'test');
        $this->assertFalse($config());
    }

    public function test_the_apps_song_offer_counts_are_kept(): void
    {
        config(['counts.enabled' => true]);

        $this->postJson('/api/counts', ['events' => array_map(static fn (string $kind): array => ['kind' => $kind], [...self::KINDS, 'song_offer_made_up']), 'signedIn' => false])->assertNoContent();

        $this->assertEqualsCanonicalizing(self::KINDS, DB::table('usage_counts')->distinct()->pluck('kind')->all());
    }
}
