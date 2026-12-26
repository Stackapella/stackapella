<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Site\WhatsNew;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Lang;
use Tests\TestCase;

/**
 * Who it's for, Press and What's new in Hillel's 2026-12 redesign: each keeps what's true (the entries, the facts, the
 * files) in the shared pieces (site/r/), with the search, Show all and the tabs working without script too.
 */
final class RedesignedPagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_whats_new_lists_every_entry_with_a_search_and_the_newest_twelve_first(): void
    {
        $entries = WhatsNew::entries();
        $page = $this->get('/whats-new')->assertOk()
            ->assertSee('data-row-search="whats-new"', false)
            ->assertSee(__('site.whats_new.empty'));

        // Every entry is on the page (the search looks through all of them; without script they all show).
        foreach ($entries as $entry) {
            $page->assertSee($entry['title']);
        }
        if (count($entries) > 12) {
            $page->assertSee('data-search-first="12"', false)->assertSee(__('site.whats_new.show_all'));
        }
    }

    public function test_whats_new_shows_an_entrys_picture_and_link_once_its_switch_is_on_for_everyone(): void
    {
        app(Flags::class)->set('fly_song', 'off', null, 'test');
        $this->get('/whats-new')->assertOk()->assertDontSee('id="fly-the-song"', false);

        app(Flags::class)->set('fly_song', 'on', null, 'test');
        /** @var array{flyNews: array<string, string>} $words */
        $words = json_decode((string) file_get_contents(base_path('../web/locales/en.json')), true, flags: JSON_THROW_ON_ERROR);
        // The same picture and link as its announcement on Home (web/js/components/fly-news.js).
        $this->get('/whats-new')->assertOk()->assertSee('id="fly-the-song"', false)
            ->assertSee('src="/icons/fly/announce-wide.webp"', false)->assertSee(Hosts::app('/fly-the-song?song=twinkle-twinkle-little-star'), false)->assertSee($words['flyNews']['go']);
        $this->assertFileExists(base_path('../web/icons/fly/announce-wide.avif'));
    }

    public function test_press_keeps_its_facts_files_and_copy_buttons(): void
    {
        $page = $this->get('/press')->assertOk()
            ->assertSee('data-copy="press-sentence"', false)
            ->assertSee('data-copy="press-paragraph"', false);
        // The logo's files download.
        foreach (['/icons/brand/stackapella-wordmark-light.svg', '/icons/brand/stackapella-stacked-dark.svg', '/icons/og/home.jpg'] as $file) {
            $this->assertMatchesRegularExpression('#href="'.preg_quote($file, '#').'"\s+download#', (string) $page->getContent(), $file);
        }

        foreach (array_keys((array) Lang::get('site.press.facts')) as $label) {
            $page->assertSee((string) $label);
        }
        // The price is filled in from data, never left as its placeholder.
        $page->assertDontSee(':price_month');
    }

    public function test_who_its_for_shows_the_three_audiences_as_tabs_that_jump_without_script(): void
    {
        $page = $this->get('/for')->assertOk()->assertSee('data-tabs', false);

        foreach (['learners', 'singers', 'choir-directors'] as $who) {
            $page->assertSee('href="#'.$who.'"', false)->assertSee('id="'.$who.'"', false);
        }
        $this->get('/es/for')->assertOk()->assertSee('<html lang="es"', false)->assertSee('data-tabs', false);
    }
}
