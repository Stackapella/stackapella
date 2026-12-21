<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Site\PlusFeatures;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
        $this->get('/pricing')->assertOk()->assertDontSee('Learning tracks to take with you');
        $this->get('/songs/amazing-grace/alto')->assertSee('<title>Amazing Grace Alto Part: Free Learning Track | Stackapella</title>', false);
        $this->get('/features/share')->assertOk()->assertSee('Learning tracks, everything but your part or your part louder: free');

        config(['flags.tracks_plus' => ['kind' => 'feature', 'values' => ['off', 'on']]]);
        $this->assertNotContains('tracks', PlusFeatures::keys());
    }

    public function test_with_the_switch_on_taking_your_part_with_you_is_a_plus_benefit_everywhere(): void
    {
        config(['flags.tracks_plus' => ['kind' => 'feature', 'values' => ['off', 'on']]]);
        app(Flags::class)->set('tracks_plus', 'on', null, 'test');

        // First after unlimited parts (part_limit, on since 2026-12-21, leads).
        $this->assertSame(['parts', 'tracks'], array_slice(PlusFeatures::keys(), 0, 2));
        $this->assertSame(['Learning tracks.', 'Every song, your way. Your part louder, or the song without it, to download as MP3 or WAV.'], PlusFeatures::items()[1]);

        // /pricing: the row and the free answer say first song free with an account, then Plus; nothing by the song
        // and no pass (Hillel, 2026-11-28).
        $pricing = html_entity_decode((string) $this->get('/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5);
        $this->assertStringContainsString('Plus lets you take every part with you', $pricing);
        $this->assertStringContainsString('Learning is free.', $pricing);
        $this->assertStringContainsString('Plus is for what you make.', $pricing);
        $this->assertStringNotContainsString('Plus for what you make', $pricing);
        $this->assertStringContainsString('Learning tracks to take with you', $pricing);
        $this->assertStringContainsString('Your first song, with an account', $pricing);
        $this->assertStringContainsString('free for your first song with an account; after that it comes with Plus.', $pricing);
        $this->assertStringNotContainsString('Plus is only for what you make.', $pricing);
        foreach (['$2.99', 'by the song', 'through December'] as $gone) {
            $this->assertStringNotContainsString($gone, $pricing);
        }

        // Hearing a part stays free: its page says so, and promises no free track to take.
        $this->get('/songs/amazing-grace/alto')->assertSee('<title>Amazing Grace Alto Part: Hear It Free | Stackapella</title>', false);
        $this->get('/features/share')->assertOk()->assertSee('your first song free with an account, then Plus')->assertDontSee('your part louder: free');
        $this->get('/for/choir-singers')->assertOk()->assertSee('your first song is free with an account')->assertDontSee('Both are free.');
        $this->get('/help/plus-and-billing')->assertOk()->assertSee('learning tracks of every song to take with you');
        $this->get('/')->assertOk()->assertSee('lets you take every part with you and is for what you make')->assertDontSee('is only for what you make');
        $this->get('/help/plus-and-billing')->assertSee('Plus lets you take every song&#039;s learning tracks with you', false);
        $this->get('/help/studio')->assertOk()->assertSee('learning tracks are free for your first song with an account, then come with Plus')->assertDontSee('by the song');

        $es = (string) $this->get('/es/pricing')->assertOk()->getContent();
        $this->assertStringContainsString('Todas las canciones, a tu manera.', $es);
        $this->assertStringContainsString('Pistas de estudio para llevarte', $es);
        $this->assertStringContainsString('Tu primera canción, con una cuenta', $es);
        $this->assertStringNotContainsString('por canción', $es);
        $this->get('/es/songs/amazing-grace/alto')->assertSee('escúchala gratis', false);
    }

    public function test_while_starting_a_choir_group_is_plus_too_the_pricing_lede_keeps_saying_so(): void
    {
        $switch = ['kind' => 'feature', 'values' => ['off', 'on']];
        config(['flags.tracks_plus' => $switch, 'flags.plus_teams' => $switch, 'flags.choir_seats' => $switch]);
        $flags = app(Flags::class);
        $flags->set('tracks_plus', 'on', null, 'test');
        $flags->set('plus_teams', 'on', null, 'test');
        $flags->set('choir_seats', 'off', null, 'test');
        $this->app->forgetScopedInstances();

        $lede = 'Plus lets you take every part with you, and is for singers who record a lot, keep their arrangements private, or start a choir group.';
        $this->assertStringContainsString($lede, html_entity_decode((string) $this->get('/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5));
        $this->assertStringContainsString('o crea un grupo de coro.', html_entity_decode((string) $this->get('/es/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5));

        // With choir plans on, a choir group is the choir's plan, not Plus.
        $flags->set('choir_seats', 'on', null, 'test');
        $this->app->forgetScopedInstances();
        $pricing = html_entity_decode((string) $this->get('/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5);
        $this->assertStringNotContainsString($lede, $pricing);
        $this->assertStringContainsString('Plus lets you take every part with you, and is for singers who record a lot or keep their arrangements private.', $pricing);
    }
}
