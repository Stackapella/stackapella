<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Site\SitemapPaths;
use App\Support\Site\SitePages;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\Headings;
use Tests\TestCase;

/**
 * Guitar and ukulele players' page (/for/guitarists-and-ukulele-players, docs/play-along-plan.md "Yes, both"): there,
 * linked from instrumentalists' and in the sitemap only while play_along is on, its way in Play along on Amazing Grace.
 */
final class PlayersForPageTest extends TestCase
{
    use RefreshDatabase;

    private const PAGE = '/for/guitarists-and-ukulele-players';

    public function test_the_page_and_its_links_are_there_only_while_play_along_is_on(): void
    {
        $this->assertFalse(SitePages::forOpen('guitarists-and-ukulele-players'));
        $this->get(self::PAGE)->assertNotFound();
        $this->assertNotContains(self::PAGE, app(SitemapPaths::class)->all());
        $this->get('/for/instrumentalists')->assertOk()->assertDontSee('href="'.self::PAGE.'"', false);

        app(Flags::class)->set('play_along', 'on', null, 'Play along');
        $this->assertTrue(SitePages::forOpen('guitarists-and-ukulele-players'));
        $this->assertContains(self::PAGE, app(SitemapPaths::class)->all());
        $this->get('/for/instrumentalists')->assertOk()->assertSee('href="'.self::PAGE.'"', false);
    }

    public function test_the_home_page_and_features_carry_its_line_only_while_play_along_is_on(): void
    {
        foreach (['/', '/features'] as $path) {
            $this->get($path)->assertOk()->assertDontSee('data-play-along-line', false);
        }

        app(Flags::class)->set('play_along', 'on', null, 'Play along');
        $this->get('/')->assertOk()->assertSee('href="'.self::PAGE.'" class="lnf-arrow lnf-carols" data-play-along-line', false)
            ->assertSee(e((string) __('landing.free.play_along')), false);
        $this->get('/features')->assertOk()->assertSee('data-play-along-line', false)->assertSee('href="'.self::PAGE.'"', false)
            ->assertSee(e((string) __('site.features.index.play_along')), false);
    }

    public function test_its_words_fit_search_and_its_way_in_is_play_along_on_amazing_grace(): void
    {
        app(Flags::class)->set('play_along', 'on', null, 'Play along');
        $words = (array) __('site.for.pages.guitarists-and-ukulele-players');

        $this->assertSame((string) $words['title'].' | '.__('meta.brand'), SitePages::title((string) $words['title']), 'the title carries the name');
        $this->assertLessThanOrEqual(155, mb_strlen((string) $words['description']));

        $html = Headings::plain((string) $this->get(self::PAGE)->assertOk()->getContent());
        $this->assertSame(1, substr_count($html, '<h1'));
        $this->assertStringContainsString(e((string) $words['headline']).'</h1>', $html);
        $this->assertStringContainsString('href="'.e(Hosts::app('/?song=amazing-grace&play=guitar&ref=for-players')).'"', $html);
        $this->assertStringContainsString('href="/tools/ukulele-tuner"', $html);
        $this->assertContains('for-players', (array) config('counts.sources'));
    }
}
