<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Models\Template;
use App\Support\Pages\Hanukkiah;
use App\Support\Pages\JewishSongs;
use App\Support\Pages\SongCollections;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * The Jewish songs page (Hillel, 2026-11-11: "a 'traditional jewish songs' page like we have a carols page"): a song
 * collection with a countdown to the next festival, each song's festival as a tag, the coming festival's songs first,
 * an intro that says whose four parts each song keeps, and a season on /songs around Hanukkah and Passover.
 */
final class JewishSongsPageTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false, 'site.festivals' => [
            ['key' => 'hanukkah', 'collection' => 'jewish-songs', 'from' => '2026-12-04', 'evening' => true, 'days' => 8, 'ahead' => 21],
            ['key' => 'passover', 'collection' => 'jewish-songs', 'from' => '2027-04-21', 'evening' => true, 'days' => 8, 'ahead' => 21],
        ]]);
    }

    public function test_the_countdown_names_the_next_festival_and_the_one_on_now(): void
    {
        $this->travelTo('2026-11-11 12:00:00');
        $this->assertSame(['hanukkah', 23, false], [JewishSongs::festival()['key'] ?? null, JewishSongs::festival()['days'] ?? null, JewishSongs::festival()['on'] ?? null]);

        $this->travelTo('2026-12-04 09:00:00');
        $this->assertSame([0, true], [JewishSongs::festival()['days'] ?? null, JewishSongs::festival()['on'] ?? null]);

        $this->travelTo('2026-12-13 09:00:00');
        $this->assertSame('passover', JewishSongs::festival()['key'] ?? null);

        $this->travelTo('2027-05-01 09:00:00');
        $this->assertNull(JewishSongs::festival(), 'none ahead in the config: no countdown');
    }

    public function test_its_season_on_songs_is_three_weeks_before_hanukkah_and_passover_until_they_end(): void
    {
        $this->travelTo('2026-11-12 12:00:00');
        $this->assertFalse(JewishSongs::inSeason());
        $this->travelTo('2026-11-13 12:00:00');
        $this->assertTrue(JewishSongs::inSeason());
        $this->travelTo('2026-12-12 12:00:00');
        $this->assertTrue(JewishSongs::inSeason());
        $this->travelTo('2027-01-15 12:00:00');
        $this->assertFalse(JewishSongs::inSeason());
        $this->travelTo('2027-04-01 12:00:00');
        $this->assertTrue(JewishSongs::inSeason());
    }

    public function test_the_lamp_is_a_hanukkiah_whose_candles_count_from_the_right_and_whose_script_knows_each_hanukkah(): void
    {
        // Candle 1 is the far right as you face the lamp; night 8 lights the far left too (js/public/hanukkiah.js).
        $x = Hanukkiah::candles();
        $this->assertSame(range(1, 8), array_keys($x));
        $sorted = array_values($x);
        rsort($sorted);
        $this->assertSame($sorted, array_values($x), 'candle 1 rightmost, then leftward');

        config(['site.festivals' => [
            ['key' => 'hanukkah', 'collection' => 'jewish-songs', 'from' => '2026-12-04', 'evening' => true, 'days' => 8, 'ahead' => 21],
            ['key' => 'passover', 'collection' => 'jewish-songs', 'from' => '2027-04-21', 'evening' => true, 'days' => 8, 'ahead' => 21],
            ['key' => 'hanukkah', 'collection' => 'jewish-songs', 'from' => '2027-12-24', 'evening' => true, 'days' => 8, 'ahead' => 21],
        ]]);
        $svg = (string) Hanukkiah::svg('s-hk');
        $this->assertStringContainsString('data-hanukkiah="2026-12-04 2027-12-24"', $svg);
        // Each candle in both skins' drawings, and the shamash and every candle lit as drawn (the script unlights).
        $this->assertSame(2, substr_count($svg, 'data-hk="1"'));
        $this->assertSame(2, substr_count($svg, 'data-hk="8"'));
        $this->assertSame(18, substr_count($svg, 'class="s-hk-flame"'));
        $this->assertStringNotContainsString('data-unlit', $svg);
        // The link card's has no dates to count from: always all lit.
        $this->assertStringNotContainsString('data-hanukkiah', (string) Hanukkiah::svg('hk', false));
    }

    public function test_the_hanukkah_guide_links_the_page_and_every_part_of_its_two_songs(): void
    {
        $this->catalogue();
        $html = (string) $this->get('/guides/hanukkah-songs-for-choir')->assertOk()->getContent();

        $this->assertStringContainsString('href="/songs/jewish-songs"', $html);
        foreach (['maoz-tzur', 'oy-chanukah'] as $song) {
            foreach (['soprano', 'alto', 'tenor', 'bass'] as $part) {
                $this->assertStringContainsString('href="/songs/'.$song.'/'.$part.'"', $html);
            }
        }
        // Its questions, with FAQPage data.
        $this->assertStringContainsString('When is Hanukkah 2026?', $html);
        $this->assertStringContainsString('"@type":"FAQPage"', $html);
    }

    public function test_a_songs_tag_is_its_first_festival_else_every_day(): void
    {
        $this->assertSame('hanukkah', JewishSongs::tag(['jewish', 'hanukkah', 'traditional']));
        $this->assertSame('shabbat', JewishSongs::tag(['Jewish', 'Shabbat']));
        $this->assertSame('every-day', JewishSongs::tag(['jewish', 'traditional']));
    }

    public function test_the_page_shows_its_countdown_tags_and_hanukkah_songs_first_before_hanukkah(): void
    {
        $this->catalogue();
        if (count(app(SongCollections::class)->members(JewishSongs::SLUG)) < SongCollections::MIN) {
            $this->markTestSkipped('fewer than four Jewish songs open in this content');
        }
        $this->travelTo('2026-11-11 12:00:00');
        $html = (string) $this->get('/songs/jewish-songs')->assertOk()->getContent();

        $this->assertStringContainsString('<title>Jewish Songs for Hanukkah, Passover and Shabbat</title>', $html);
        $this->assertStringContainsString('class="s-xhero s-tone s-tone-jewish-songs"', $html);
        $this->assertStringContainsString('Hanukkah', $html);
        $this->assertMatchesRegularExpression('#<p class="s-jcount-d" data-when\s*>23 days</p>#', $html);
        $this->assertStringContainsString('Sundown, Friday 4 December', $html);
        // Hanukkah's songs as rows to learn in time, each to its page (Hillel's redesign of the card).
        $this->assertStringContainsString('Learn in time for the first candle', $html);
        $this->assertMatchesRegularExpression('#<ul class="s-jcount-songs">\s*<li><a href="/songs/maoz-tzur"><b translate="no">Maoz Tzur</b>#', $html);
        // Under the songs, never one of them, a line to our Hanukkah guide before Hanukkah; the intro ends with a For choirs lead-in.
        $this->assertMatchesRegularExpression('#</ul>\s*<p class="s-jcount-learn" data-guide>Singing them with a choir\? <a href="/guides/hanukkah-songs-for-choir" class="s-lk">Read our guide</a></p>\s*</aside>#', $html);
        $this->assertDoesNotMatchRegularExpression('#<li><a href="/guides/#', $html);
        $this->assertStringContainsString('href="/for/choir-directors?ref=for-choirs-collection"', $html);
        // The intro is its own section after the songs, not in the hero.
        $this->assertMatchesRegularExpression('#id="songbook".*<section class="s-wrap s-sec2 s-xfrom" aria-labelledby="from-h">.*Union Hymnal#s', $html);
        preg_match_all('#class="s-xplace">([^<]+)<#', $html, $tags);
        $this->assertNotEmpty($tags[1]);
        $this->assertSame('Hanukkah', $tags[1][0], 'the coming festival\'s songs first');

        // While Hanukkah is on, no guide: there's no time left to plan (2026-12-10).
        $this->travelTo('2026-12-08 12:00:00');
        $on = (string) $this->get('/songs/jewish-songs')->assertOk()->getContent();
        // And its songs are to sing now, not to learn in time; the script has both lines for the visitor's own day.
        $this->assertMatchesRegularExpression('#<p class="s-jcount-learn" data-learn data-t-learn="Learn in time for the first candle" data-t-learn-on="Sing them this week">Sing them this week</p>#', $on);
        $this->assertStringNotContainsString('data-guide', $on);
        $this->assertStringNotContainsString('href="/guides/hanukkah-songs-for-choir" class="s-lk"', $on);
    }

    public function test_its_search_title_leads_with_hanukkah_from_three_weeks_before_to_its_last_day(): void
    {
        // The window is Hanukkah's (21 days ahead of 4 December to 12 December); Passover has no title of its own.
        $this->assertNull(JewishSongs::seasonKey(Carbon::parse('2026-11-12')));
        $this->assertSame('hanukkah', JewishSongs::seasonKey(Carbon::parse('2026-11-13')));
        $this->assertSame('hanukkah', JewishSongs::seasonKey(Carbon::parse('2026-12-12')));
        $this->assertNull(JewishSongs::seasonKey(Carbon::parse('2026-12-13')));
        $this->assertNull(JewishSongs::seasonKey(Carbon::parse('2027-04-01')), 'Passover keeps the page\'s own title');

        $this->catalogue();
        if (count(app(SongCollections::class)->members(JewishSongs::SLUG)) < SongCollections::MIN) {
            $this->markTestSkipped('fewer than four Jewish songs open in this content');
        }
        $season = e(__('site.collections.jewish-songs.season_title.hanukkah'));
        $own = e(__('site.collections.jewish-songs.title'));
        foreach (['2026-11-12 12:00:00' => $own, '2026-11-13 08:00:00' => $season, '2026-12-12 20:00:00' => $season, '2026-12-13 08:00:00' => $own] as $at => $title) {
            $this->travelTo($at);
            $html = (string) $this->get('/songs/jewish-songs')->assertOk()->getContent();
            $this->assertStringContainsString('<meta property="og:title" content="'.$title.'">', $html, $at);
        }
        $this->assertStringContainsString(e(__('site.collections.jewish-songs.description')), $html, 'its own description after the season');
    }

    public function test_the_intro_names_every_song_that_keeps_someone_elses_parts(): void
    {
        $this->catalogue();
        $intro = implode(' ', (array) __('site.collections.jewish-songs.intro'));
        // Ein Keloheinu keeps the Union Hymnal's four parts, as the intro says; every other song's parts are ours (on a
        // printed harmony or not): another arranger's setting joining must change the words first.
        foreach (app(SongCollections::class)->members(JewishSongs::SLUG) as $slug) {
            $template = Template::query()->with('currentVersion')->where('slug', $slug)->firstOrFail();
            $credit = (string) (((array) (((array) $template->currentVersion?->data)['credits'] ?? []))['arrangement'] ?? '');
            if ($slug === 'ein-keloheinu') {
                $this->assertStringContainsString('Union Hymnal', $credit);
                $this->assertStringContainsString('Union Hymnal', $intro);

                continue;
            }
            $this->assertStringStartsWith('Stackapella', $credit, $slug);
            // Our parts on someone's printed harmony ("Stackapella, on Eliezer Gerovitsch's harmony (1897)"): the intro names
            // the song, as it names Maoz Tzur's and Oy Chanukah's.
            if (str_contains($credit, 'harmony')) {
                $this->assertStringContainsString((string) $template->title, $intro, $slug.' keeps a printed harmony, so the intro names it');
            }
        }
        // God's names: the substituted forms where a song names God, as its page says (Hillel; the courses lead's wording).
        $this->assertStringContainsString('substituted forms', $intro);
        $this->assertStringContainsString('adapted from the Union Hymnal', $intro);
    }
}
