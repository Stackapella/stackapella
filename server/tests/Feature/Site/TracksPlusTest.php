<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Site\PlusFeatures;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Taking a part away as Plus (the tracks_plus switch, lang/<locale>/tracks.php): off, and while the switch isn't defined,
 * the site says what it says today; on, Plus leads with taking your part with you, /pricing has its row, and no page
 * promises a free practice track to take away. Hearing every part stays free.
 */
final class TracksPlusTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();
    }

    public function test_while_the_switch_is_off_or_undefined_nothing_changes(): void
    {
        $this->assertNotContains('tracks', PlusFeatures::keys());
        $this->get('/pricing')->assertOk()->assertDontSee('Practice tracks to take with you');
        $this->get('/songs/amazing-grace/alto')->assertSee('<title>Amazing Grace Alto Part: Free Learning Track | Stackapella</title>', false);
        $this->get('/features/share')->assertOk()->assertSee('Practice tracks, everything but your part or your part louder: free');

        config(['flags.tracks_plus' => ['kind' => 'feature', 'values' => ['off', 'on']]]);
        $this->assertNotContains('tracks', PlusFeatures::keys());
    }

    public function test_with_the_switch_on_taking_your_part_with_you_is_a_plus_benefit_everywhere(): void
    {
        config(['flags.tracks_plus' => ['kind' => 'feature', 'values' => ['off', 'on']]]);
        app(Flags::class)->set('tracks_plus', 'on', null, 'test');

        $this->assertSame('tracks', PlusFeatures::keys()[0]);
        $this->assertSame(['Take your part with you.', 'Your part louder, or the song without it, for every song in the library, as MP3 or WAV.'], PlusFeatures::items()[0]);

        // /pricing: the row and the free answer with the one-song price, and the December pass while it's on sale.
        $this->travelTo(Carbon::parse('2026-12-10 12:00', 'UTC'));
        $pricing = html_entity_decode((string) $this->get('/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5);
        $this->assertStringContainsString('Plus lets you take every part with you', $pricing);
        $this->assertStringContainsString('Practice tracks to take with you', $pricing);
        $this->assertStringContainsString('Your first song, then $2.99 a song', $pricing);
        $this->assertStringContainsString('after that it comes with Plus, or $2.99 for one song.', $pricing);
        $this->assertStringContainsString('Or $4.99 for every song through December.', $pricing);
        $this->assertStringNotContainsString('Plus is only for what you make.', $pricing);
        $this->travelTo(Carbon::parse('2027-01-02 12:00', 'UTC'));
        $this->get('/pricing')->assertOk()->assertSee('for one song.')->assertDontSee('through December');
        $this->travelBack();

        // Hearing a part stays free: its page says so, and promises no free track to take.
        $this->get('/songs/amazing-grace/alto')->assertSee('<title>Amazing Grace Alto Part: Hear It Free | Stackapella</title>', false);
        $this->get('/features/share')->assertOk()->assertSee('your first song free, then Plus or by the song')->assertDontSee('your part louder: free');
        $this->get('/for/choir-singers')->assertOk()->assertSee('your first song is free with an account')->assertDontSee('Both are free.');
        $this->get('/help/plus-and-billing')->assertOk()->assertSee('practice tracks of every song to take with you');
        $this->get('/help/studio')->assertOk()->assertSee('free for your first song, then comes with Plus or by the song');

        $es = (string) $this->get('/es/pricing')->assertOk()->getContent();
        $this->assertStringContainsString('Llévate tu voz.', $es);
        $this->assertStringContainsString('Pistas de estudio para llevarte', $es);
        $this->assertStringContainsString('Tu primera canción, luego', $es);
        $this->get('/es/songs/amazing-grace/alto')->assertSee('escúchala gratis', false);
    }
}
