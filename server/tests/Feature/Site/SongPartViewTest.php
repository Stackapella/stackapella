<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Pages\SongPage;
use App\Support\Pages\SongParts;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * A song's part page as a visitor and a search engine see it (site/song-part.blade.php): the part named in the title
 * and heading, its range and key, the player for a free song with its words from lang, the other parts linked, and the
 * song and its trail in structured data.
 */
final class SongPartViewTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();
    }

    public function test_every_open_songs_part_page_plays_for_a_guest(): void
    {
        // Silent Night isn't one the app bundles, but it's open, so its notes reach a guest and its page plays
        // (Hillel, 2026-11-08). Before, its player met a guest's 403 and collapsed, shifting the page (0.12).
        $this->assertNotContains('silent-night', (array) config('templates.free'));
        $this->get('/songs/silent-night/alto')->assertOk()
            ->assertSee('data-part-player', false)->assertSee('song-part-page.js', false)
            ->assertDontSee(__('site.song_part.plus_note'));
        $this->get('/api/templates/silent-night')->assertOk();
    }

    public function test_a_harmony_part_page_names_the_part_and_plays_it(): void
    {
        $html = (string) $this->get('/songs/amazing-grace/alto')->assertOk()->getContent();

        $this->assertStringContainsString('<title>Amazing Grace Alto Part: Free Learning Track | Stackapella</title>', $html);
        $this->assertSame('Amazing Grace: alto part', $this->heading($html));
        $this->assertStringContainsString('B3 to B4', $html);
        $this->assertStringContainsString('<div class="s-spart-player" data-part-player></div>', $html);
        $this->assertSame(1, preg_match('/<script type="application\/json" data-part-player-data>(.*?)<\/script>/s', $html, $m));
        $player = json_decode($m[1], true, 512, JSON_THROW_ON_ERROR);
        $this->assertIsArray($player);
        $this->assertSame(['amazing-grace', 'alto'], [$player['slug'], $player['part']]);
        $this->assertSame(':hit of :total notes lit', $player['words']['score']);
        // Is this part for me? (docs/next-features-2026-11-29.md, feature 2): the part's range and the others', each with its
        // page, and the app's way in tagged part-fit; nothing else is fetched for it.
        $this->assertSame([59, 71], [$player['fit']['low'], $player['fit']['high']]);
        $this->assertSame(['soprano', 'tenor', 'bass'], array_column($player['fit']['parts'], 'key'));
        $this->assertStringEndsWith('/songs/amazing-grace/tenor', $player['fit']['parts'][1]['url']);
        $this->assertStringContainsString('ref=part-fit', $player['fit']['app']);
        $this->assertContains('part-fit', (array) config('counts.sources'));
        $this->assertSame('This part sits high for you.', $player['words']['fitHigh']);
        // Hear yourself with the other parts (next batch 2026-11-30, item 1): after a Sing it run, the app's way in tagged
        // part-sung, the line's words, and the run's end counted ps_end.
        $this->assertStringEndsWith('/?song=amazing-grace&part=alto&ref=part-sung', $player['sungApp']);
        $this->assertContains('part-sung', (array) config('counts.sources'));
        $this->assertContains('ps_end', (array) config('counts.kinds'));
        $this->assertSame('Now hear yourself with the other parts.', $player['words']['sungNext']);
        // The page's own way into the app, which the fit retags (song-part-page.js), never a second link.
        $this->assertStringContainsString('data-part-start>', $html);
        $this->assertArrayNotHasKey('fitApp', $player['words']);
        foreach (['soprano', 'tenor', 'bass'] as $other) {
            $this->assertStringContainsString('/songs/amazing-grace/'.$other.'"', $html, $other);
        }
        $this->assertStringContainsString('"@type":"MusicComposition"', $html);
        $this->assertStringContainsString('"@type":"BreadcrumbList"', $html);
        $this->assertStringContainsString('<link rel="canonical" href="', $html);
    }

    public function test_a_choir_songs_part_and_song_pages_point_directors_to_their_page_but_a_rounds_dont(): void
    {
        $link = 'href="/for/choir-directors?ref=for-choirs-songs"';
        foreach (['/songs/amazing-grace/alto', '/songs/amazing-grace'] as $path) {
            $this->get($path)->assertOk()->assertSee($link, false);
        }
        // The Spanish page's link is localised by the renderer.
        $this->get('/es/songs/amazing-grace/alto')->assertOk()->assertSee('choir-directors?ref=for-choirs-songs', false);
        $this->get('/es/songs/amazing-grace/alto')->assertSee('Pistas de estudio para tus', false);
        $this->get('/songs/row-row-row/alto')->assertOk()->assertDontSee($link, false);
    }

    public function test_with_set_links_on_a_part_page_offers_one_link_to_every_part_with_its_song_in_it_under_the_directors_line(): void
    {
        // Director path fix 4: a quiet line under "for choir directors", tagged part-page-set; never while set_links is off.
        $this->get('/songs/amazing-grace/alto')->assertOk()->assertDontSee('data-part-set', false);

        config(['flags.set_links' => ['kind' => 'feature', 'values' => ['off', 'on']]]);
        app(Flags::class)->set('set_links', 'on', null, 'Set links and handouts');
        $html = (string) $this->get('/songs/amazing-grace/alto')->assertOk()->getContent();
        $this->assertMatchesRegularExpression('#choir-directors\?ref=for-choirs-songs".*?</p>\s*<p><a href="/set\?song=amazing-grace&amp;ref=part-page-set" class="pp-lk" data-part-set>'.preg_quote(e(__('site.song_part.set_way')), '#').'</a></p>#s', $html);
        $this->assertContains('part-page-set', (array) config('counts.sources'));
        // Send your director this song (next batch 2026-11-30, item 4): the Spanish picker, with this song in it.
        $this->get('/es/songs/amazing-grace/alto')->assertOk()->assertSee('<a href="/es/set?song=amazing-grace&amp;ref=part-page-set" class="pp-lk" data-part-set>¿Lo cantas en un coro? Envía a quien lo dirige un enlace con todas las voces</a>', false);
        // A round's page has no directors' line, so no set line either.
        $this->get('/songs/row-row-row/alto')->assertOk()->assertDontSee('data-part-set', false);
    }

    public function test_learn_this_part_says_a_free_account_outside_the_songs_a_guest_sings_whole(): void
    {
        // The whole-app UX review, item 15: what it costs, said before the tap. Amazing Grace is one of them (templates.free).
        $this->assertContains('amazing-grace', (array) config('templates.free'));
        $this->get('/songs/amazing-grace/alto')->assertOk()->assertDontSee('data-part-cost', false);
        // Row, Row, Row Your Boat, a round, since 2026-12-23.
        $this->get('/songs/row-row-row/alto')->assertOk()->assertDontSee('data-part-cost', false);
        // And Los pollitos dicen, since 2026-12-27.
        $this->get('/es/songs/los-pollitos-dicen/alto')->assertOk()->assertDontSee('data-part-cost', false);
        $this->assertNotContains('silent-night', (array) config('templates.free'));
        $this->get('/songs/silent-night/alto')->assertOk()->assertSee('<p class="pt-cost" data-part-cost>'.e(__('site.song_part.start_cost')).'</p>', false);
        $this->get('/es/songs/silent-night/alto')->assertOk()->assertSee('Con una cuenta gratis', false);
    }

    public function test_the_melody_part_says_so(): void
    {
        $html = (string) $this->get('/songs/amazing-grace/soprano')->assertOk()->getContent();

        $this->assertSame('Amazing Grace: the melody (soprano)', $this->heading($html));
    }

    /** The page's one h1 as it's read: its second half is in the painted red, a span of its own. */
    private function heading(string $html): string
    {
        $this->assertSame(1, preg_match('#<h1 id="page-h"[^>]*>(.*?)</h1>#s', $html, $h1));

        return trim((string) preg_replace('/\s+/', ' ', strip_tags($h1[1])));
    }

    public function test_the_page_has_hillels_part_tiles_panel_steps_and_about(): void
    {
        // Hillel's drawings (2026-12-24): every part a tile to switch to, this one filled, "your part" and not a link; the
        // player on one sheet with the way into the app at its foot; the steps named as the player names its ways; the
        // About with the song's page.
        $html = (string) $this->get('/songs/amazing-grace/alto')->assertOk()->getContent();

        $this->assertStringContainsString('<span class="pt-tile s-v2" aria-current="page"><b class="pp-t">Alto</b>', $html);
        foreach (['soprano', 'tenor', 'bass'] as $other) {
            $this->assertMatchesRegularExpression('#<a href="[^"]*/songs/amazing-grace/'.$other.'" class="pt-tile s-v\\d">#', $html);
        }
        $this->assertStringNotContainsString('/songs/amazing-grace/alto" class="pt-tile', $html);
        $this->assertMatchesRegularExpression('#<div class="pp-sheet pp-sheet-white pt-panel">\s*<div class="s-spart-player" data-part-player></div>#', $html);
        $this->assertStringContainsString(e(__('site.song_part.foot')), $html);
        foreach (['Your part', 'With the others', 'Sing it'] as $n => $step) {
            $this->assertStringContainsString('<span aria-hidden="true">'.($n + 1).'</span> '.$step.'</p>', $html);
        }
        $this->assertStringContainsString('sg-ruled', $html);
        $this->assertStringContainsString(e(__('site.song_part.song_page', ['song' => 'Amazing Grace'])), $html);
    }

    public function test_a_song_page_tells_its_story_as_its_part_pages_do(): void
    {
        // A song page without a story here (a story gives the page its own title, description and About).
        config(['content.stories' => storage_path('framework/testing/no-stories')]);
        $about = __('song_about.amazing-grace');
        $this->assertIsString($about);
        $first = trim(explode("\n\n", $about)[0]);

        $this->get('/songs/amazing-grace')->assertOk()
            ->assertSee('id="about-song-h"', false)
            ->assertSee(e($first), false)
            ->assertDontSee('sg-ruled', false);
    }

    public function test_every_part_page_title_is_how_people_search_it_within_sixty_characters(): void
    {
        $checked = 0;
        foreach (app(SongParts::class)->songs() as $template) {
            $song = ['slug' => (string) $template->slug];
            $songPage = (string) $this->get('/songs/'.$song['slug'])->getContent();
            foreach (array_column(SongPage::of($template)['parts'], 'key') as $part) {
                $html = (string) $this->get('/songs/'.$song['slug'].'/'.$part)->assertOk()->getContent();
                $this->assertSame(1, preg_match('#<title>(.*?)</title>#s', $html, $m));
                $title = html_entity_decode(str_replace(' | '.__('meta.brand'), '', $m[1]), ENT_QUOTES | ENT_HTML5);
                $this->assertLessThanOrEqual(60, mb_strlen($title), "{$song['slug']}/{$part}: {$title}");
                $this->assertStringContainsString(' Part', $title, "{$song['slug']}/{$part} names its part");
                $this->assertStringNotContainsString('SATB', $title);
                $this->assertMatchesRegularExpression('#<meta name="description" content="[^"]*Range [A-G]#', $html, "{$song['slug']}/{$part}: its range");
                $this->assertStringContainsString('href="/songs/'.$song['slug'].'/'.$part.'"', $songPage, "{$song['slug']} links its {$part} page");
                $checked++;
            }
        }
        $this->assertGreaterThan(0, $checked);
    }
}
