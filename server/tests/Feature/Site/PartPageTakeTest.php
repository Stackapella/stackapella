<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Take your part with you on a part page (docs/plus-sales-plan.md; Hillel, 2026-11-28): while tracks_plus is on, the
 * button under the player (to the app's practice track export for that part) and the play-through line, hidden until
 * the part has played through (js/public/part-plus.js), in English and Spanish. Off, undefined or self-hosted, neither.
 */
final class PartPageTakeTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();
    }

    private function tracksPlus(bool $on): void
    {
        app(Flags::class)->set('tracks_plus', $on ? 'on' : 'off', null, 'test');
    }

    public function test_while_tracks_plus_is_on_the_part_page_offers_take_your_part_with_you_and_the_play_through_line(): void
    {
        $this->tracksPlus(true);

        $html = (string) $this->get('/songs/amazing-grace/alto')->assertOk()->getContent();
        $this->assertMatchesRegularExpression('#<a href="[^"]*\?song=amazing-grace&amp;part=alto[^"]*&amp;take=louder" class="s-lk s-spart-take-go" data-pp-take-go>#', $html);
        $this->assertStringContainsString(e(__('site.song_part.take')), $html);
        // The line waits, hidden, for the part to play through; it names the part in lower case and the song.
        $this->assertStringContainsString('<p class="s-spart-take-offer s-spart-plus" role="status" data-pp-plus hidden>'.e(__('site.song_part.plus_line', ['part' => 'alto', 'song' => 'Amazing Grace'])), $html);
        // In the card's foot row, the line where the offer is: the button stays the one action.
        $this->assertSame(1, substr_count($html, 'take=louder'), 'one way to take it');
        // The UX review (2026-11-29): a link in its own offer line under the foot's words; the buttons are Learn and Share.
        $this->assertMatchesRegularExpression('#<div class="s-spart-foot"\s+data-pp-take\s*>.*<p class="s-spart-take-line">.*data-pp-take-go.*data-pp-take-offer.*data-pp-plus hidden.*<div class="s-spart-foot-go">#s', $html);
        $this->assertStringContainsString('data-pp-plus-not>'.e(__('site.song_part.plus_not')).'</button>', $html);

    }

    public function test_the_offer_says_the_first_song_is_free_with_an_account_then_plus_with_no_price_of_its_own(): void
    {
        $this->tracksPlus(true);

        // Hillel, 2026-11-28: no one-song price and no December pass; the first song free, then Plus.
        $this->get('/songs/amazing-grace/alto')->assertOk()
            ->assertSee('<span class="s-spart-take-offer" data-pp-take-offer>'.e(__('site.song_part.take_offer')).'</span>', false)
            ->assertDontSee('$2.99')->assertDontSee('$4.99')->assertDontSee('December');
    }

    public function test_off_undefined_or_self_hosted_the_part_page_is_as_before(): void
    {
        $this->get('/songs/amazing-grace/alto')->assertOk()->assertDontSee('data-pp-take', false)->assertDontSee('data-pp-plus', false);

        $this->tracksPlus(false);
        $this->get('/songs/amazing-grace/alto')->assertOk()->assertDontSee('data-pp-take', false)->assertDontSee('data-pp-plus', false);

        $this->tracksPlus(true);
        config(['selfhost.enabled' => true]);
        $this->get('/songs/amazing-grace/alto')->assertOk()->assertDontSee('data-pp-take', false)->assertDontSee('data-pp-plus', false);
    }
}
