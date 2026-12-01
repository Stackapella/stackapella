<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Welcome back on a part page (part_welcome_back; ai-voice, 2026-12-01): while the switch is on, the page carries one
 * hidden line, "Welcome back: carry on with <song>, <part>.", into the app at that part (ref=part-back), which
 * js/public/part-back.js shows on a later day's return; in Spanish too. Off, no line.
 */
final class PartWelcomeBackTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();
    }

    public function test_the_line_is_there_hidden_only_while_the_switch_is_on(): void
    {
        $this->assertStringNotContainsString('data-part-back', (string) $this->get('/songs/amazing-grace/alto')->assertOk()->getContent());

        app(Flags::class)->set('part_welcome_back', 'on', null, 'test');
        $html = (string) $this->get('/songs/amazing-grace/alto')->assertOk()->getContent();

        $this->assertStringContainsString('<p class="s-spart-note" data-part-back hidden>', $html);
        $this->assertStringContainsString('song=amazing-grace&amp;part=alto&amp;ref=part-back" class="s-lk" data-part-back-go>Welcome back: carry on with Amazing Grace, alto.</a>', $html);
    }

    public function test_it_says_it_in_spanish_on_the_spanish_page(): void
    {
        app(Flags::class)->set('part_welcome_back', 'on', null, 'test');
        app(Flags::class)->set('lang_es', 'on', null, 'test');
        $html = (string) $this->get('/es/songs/amazing-grace/alto')->assertOk()->getContent();

        $this->assertMatchesRegularExpression('#data-part-back-go>Hola de nuevo: sigue con [^<]+, [^<]+\.</a>#u', $html);
    }
}
