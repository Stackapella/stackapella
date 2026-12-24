<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Models\Template;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Pages\FlyPage;
use App\Support\Site\FlyFilm;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Fly the Song's page, /fly-the-song on the site's own host and /games/fly-the-song where one host serves the app too (GamePagesController; docs/fly-the-song-launch-page-plan.md): not found, and named
 * nowhere on the site, until the game is open to everyone; then what the game is, the way into it, only songs anyone can fly,
 * sharing only with its own switch, its data for search, its place in the sitemap and on /tools, and in Spanish.
 */
final class FlyPageTest extends TestCase
{
    use RefreshDatabase;

    private const SITE = 'https://example.com';

    private const APP = 'https://app.example.com';

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
    }

    public function test_the_page_is_not_found_and_named_nowhere_until_the_game_is_open(): void
    {
        $this->get('/games/fly-the-song')->assertNotFound()->assertHeader('X-Robots-Tag', 'noindex')->assertDontSee('Fly the Song');

        foreach (['/sitemap.xml', '/', '/tools', '/songs'] as $path) {
            $html = (string) $this->get($path)->assertOk()->getContent();
            $this->assertStringNotContainsString('games/fly-the-song', $html, $path);
            $this->assertStringNotContainsString('fly-page', $html, $path);
        }
    }

    public function test_opening_the_game_adds_its_card_to_the_tools_and_changes_nothing_else_there(): void
    {
        $before = (string) $this->get('/tools')->assertOk()->getContent();
        $this->open();
        $after = (string) $this->get('/tools')->assertOk()->getContent();

        $this->assertStringContainsString('<a href="/games/fly-the-song" class="s-th-card">', $after);
        // Taken out again, it's the page as it was.
        $card = '#^ *<link rel="stylesheet" href="[^"]*/css/fly-card\.css[^"]*">\n *<section class="s-th-grp s-v1" id="play".*?</section>\n#ms';
        $plain = static fn (string $html): string => (string) preg_replace('/\s+/', ' ', $html);
        $this->assertSame($plain($before), $plain((string) preg_replace($card, '', $after, 1)));
    }

    public function test_the_page_says_what_the_game_is_and_takes_you_to_it(): void
    {
        $this->songs();
        $this->open();
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();

        $this->assertStringContainsString('<title>Free Singing Game: Fly a Paper Airplane With Your Voice</title>', $html);
        $this->assertStringContainsString('<h1 id="page-h">Fly the Song</h1>', $html);
        $this->assertSame(1, substr_count($html, '<h1'));
        // The first way in names no song, so the game starts on its own first one.
        $this->assertMatchesRegularExpression('#href="[^"]*/fly-the-song\?ref=games-page" class="fp-btn fp-btn-ink fp-play"#', $html);
        $this->assertStringContainsString('/icons/og/fly/fly-the-song.jpg?v=', $html);
        $this->assertStringContainsString('/games/fly-the-song</loc>', (string) $this->get('/sitemap.xml')->getContent());
        // On production's two hosts the site's host serves only its own paths.
        $this->assertTrue(Str::is(Hosts::PUBLIC_PATHS, 'games/fly-the-song'), 'the page is missing from Hosts::PUBLIC_PATHS');
        $this->assertContains(FlyPage::REF, config('counts.sources'));
        // The rare moments are a surprise: said to happen, never which.
        $this->assertStringContainsString('now and then, something rare', $html);
        $this->assertStringNotContainsString('—', $html);
    }

    public function test_on_the_sites_own_host_the_games_name_is_its_page(): void
    {
        $this->songs();
        $this->split();
        app(Flags::class)->set('lang_es', 'on', null, 'test');
        $this->open();
        $html = (string) $this->get(self::SITE.'/fly-the-song')->assertOk()->assertViewIs('site.fly-the-song')->getContent();

        $this->assertStringContainsString('<link rel="canonical" href="'.self::SITE.'/fly-the-song">', $html);
        $this->assertStringContainsString('<meta property="og:url" content="'.self::SITE.'/fly-the-song">', $html);
        $this->assertStringContainsString('hreflang="es" href="'.self::SITE.'/es/fly-the-song"', $html);
        $this->assertStringContainsString('hreflang="x-default" href="'.self::SITE.'/fly-the-song"', $html);
        $this->assertStringContainsString('"url":"'.self::SITE.'/fly-the-song"', stripslashes($html));
        // The ways into the game lead to the app's host.
        $this->assertStringContainsString('href="'.self::APP.'/fly-the-song?ref=games-page"', $html);
        // Looked at as a link checker does, and kept as long as the other public pages.
        $this->call('HEAD', self::SITE.'/fly-the-song')->assertOk();
        $this->assertStringContainsString('public', (string) $this->get(self::SITE.'/fly-the-song?ref=reddit')->assertOk()->headers->get('Cache-Control'));

        $spanish = (string) $this->get(self::SITE.'/es/fly-the-song')->assertOk()->getContent();
        $this->assertStringContainsString('<link rel="canonical" href="'.self::SITE.'/es/fly-the-song">', $spanish);
        $this->assertStringContainsString('hreflang="en" href="'.self::SITE.'/fly-the-song"', $spanish);
        $this->assertStringContainsString('href="'.self::APP.'/fly-the-song?ref=games-page"', $spanish);

        // Its first address is said nowhere: not on the page, in the sitemap or on the tools' card.
        $sitemap = (string) $this->get(self::SITE.'/sitemap.xml')->assertOk()->getContent();
        $this->assertStringContainsString('<loc>'.self::SITE.'/fly-the-song</loc>', $sitemap);
        $this->assertStringContainsString(self::SITE.'/es/fly-the-song', $sitemap);
        $tools = (string) $this->get(self::SITE.'/tools')->assertOk()->getContent();
        $this->assertStringContainsString('<a href="/fly-the-song" class="s-th-card">', $tools);
        $this->assertStringContainsString('<a href="/es/fly-the-song" class="s-th-card">', (string) $this->get(self::SITE.'/es/tools')->assertOk()->getContent());

        foreach ([$html, $spanish, $sitemap, $tools] as $said) {
            $this->assertStringNotContainsString('games/fly-the-song', stripslashes($said));
        }
    }

    public function test_its_first_address_goes_on_to_it_for_good_with_the_query_kept(): void
    {
        $this->split();
        $this->get(self::SITE.'/games/fly-the-song')->assertNotFound();
        $this->open();

        foreach (['', '/es'] as $language) {
            $this->get(self::SITE.$language.'/games/fly-the-song')->assertStatus(301)->assertRedirect(self::SITE.$language.'/fly-the-song');
            $moved = $this->get(self::SITE.$language.'/games/fly-the-song?ref=reddit')->assertStatus(301)->assertRedirect(self::SITE.$language.'/fly-the-song?ref=reddit');
            // Kept by no browser, so it can't turn in a circle with a version from before the move.
            $this->assertStringContainsString('no-store', (string) $moved->headers->get('Cache-Control'));
            // From the app's host too in one step, not by way of the site's own old address.
            $this->get(self::APP.$language.'/games/fly-the-song?ref=x')->assertStatus(301)->assertRedirect(self::SITE.$language.'/fly-the-song?ref=x');

            // And one that asks for a song or a flight is at the game in one step, whichever host and address it was sent with.
            foreach ([self::SITE.$language.'/games', self::APP.$language.'/games', ...($language === '' ? [] : [self::APP.$language])] as $old) {
                $this->get($old.'/fly-the-song?song=amazing-grace')->assertStatus(302)->assertRedirect(self::APP.'/fly-the-song?song=amazing-grace');
            }
        }
    }

    public function test_the_games_own_address_stays_the_game(): void
    {
        $this->split();
        $this->open();

        // On the site, a link that asks for a song or a flight goes straight to the app, whole.
        foreach (['song=amazing-grace&part=alto&ref=x', 'with=abc123def456', 'flown=abc'] as $query) {
            foreach (['', '/es'] as $language) {
                $away = $this->get(self::SITE.$language.'/fly-the-song?'.$query)->assertStatus(302)->assertHeader('Cache-Control', 'no-store, private');
                parse_str((string) parse_url((string) $away->headers->get('Location'), PHP_URL_QUERY), $kept);
                parse_str($query, $asked);
                $this->assertStringStartsWith(self::APP.'/fly-the-song?', (string) $away->headers->get('Location'));
                $this->assertEquals($asked, $kept);
            }
        }

        // The app's host is the game, whatever it's asked and whether the switch is on or off.
        foreach (['on', 'off'] as $switch) {
            app(Flags::class)->set('fly_song', $switch, null, 'test');

            foreach (['', '?song=amazing-grace', '?ref=games-page'] as $query) {
                $this->assertTheGame($this->get(self::APP.'/fly-the-song'.$query));
            }
        }
        $this->get(self::APP.'/es/fly-the-song')->assertRedirect(self::SITE.'/es/fly-the-song');
    }

    public function test_with_the_switch_off_both_addresses_are_as_before_the_game(): void
    {
        $this->split();
        $this->get(self::SITE.'/fly-the-song')->assertOk()->assertViewIs('public.moving');
        $this->get(self::SITE.'/fly-the-song?song=amazing-grace')->assertViewIs('public.moving')->assertViewHas('appUrl', self::APP.'/fly-the-song?song=amazing-grace');
        $this->get(self::SITE.'/es/fly-the-song')->assertNotFound();
        $this->get(self::SITE.'/games/fly-the-song')->assertNotFound();
        $this->get(self::SITE.'/es/games/fly-the-song')->assertNotFound();
    }

    public function test_where_one_host_serves_both_the_games_name_is_the_game_and_the_page_is_under_games(): void
    {
        $this->songs();
        $this->open();
        $this->assertTheGame($this->get('/fly-the-song'));
        $this->assertTheGame($this->get('/fly-the-song?song=amazing-grace'));
        $this->get('/es/fly-the-song')->assertNotFound();
        $this->get('/games/fly-the-song')->assertOk();
        // The Spanish page's ways in lead to the game, which picks its own language, never to a Spanish address of it.
        $spanish = (string) $this->get('/es/games/fly-the-song')->assertOk()->getContent();
        $this->assertStringContainsString('href="/fly-the-song?ref=games-page"', $spanish);
        $this->assertStringNotContainsString('/es/fly-the-song', $spanish);

        // An install of the app alone has no page of ours, and the game all the same.
        config(['app.is_nexus' => false]);
        $this->get('/games/fly-the-song')->assertNotFound();
        $this->assertTheGame($this->get('/fly-the-song'));
    }

    public function test_every_picture_has_its_size_and_its_file_and_waits_unless_it_is_the_first(): void
    {
        $this->songs();
        $this->open();
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();

        preg_match_all('#<img src="(/icons/fly/page/[^"?]+)[^>]*>#', $html, $images, PREG_SET_ORDER);
        // The clip's own still, or the film's poster in its place once the film is on the site (FlyPitchTest).
        $this->assertCount(FlyFilm::available() ? 10 : 11, $images);

        foreach ($images as $n => $image) {
            $this->assertMatchesRegularExpression('/ width="\d+" height="\d+" alt="[^"]{20,}"/', $image[0]);
            $this->assertStringContainsString($n === 0 ? 'fetchpriority="high"' : 'loading="lazy"', $image[0]);
        }

        preg_match_all('#/icons/fly/page/([a-z0-9.-]+)#', $html, $files);

        foreach (array_unique($files[1]) as $file) {
            $this->assertFileExists(base_path('../web/icons/fly/page/'.$file));
        }

        // The clip is only ever asked for: no video in the page as it comes.
        $this->assertStringNotContainsString('<video', $html);
        $this->assertStringContainsString('data-fly-watch', $html);
        // Where the game sends someone whose mic can't be used (js/components/flight-mic.js).
        $this->assertStringContainsString('<figure id="watch"', $html);
    }

    public function test_it_offers_the_games_own_four_songs_and_never_one_that_is_not_open(): void
    {
        $this->open();
        $this->assertStringNotContainsString('class="fp-songs"', (string) $this->get('/games/fly-the-song')->assertOk()->getContent());

        $this->songs();
        // As in production: Happy Birthday's words are still protected in some countries, and it's named all the same.
        app(Flags::class)->set('geo_rights', 'on', null, 'test');
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        $this->assertSame(array_keys(FlyPage::SONGS), $this->offered($html));
        preg_match_all('#<li>.*?</li>#s', (string) strstr($html, '<ul class="fp-songs">'), $cards);

        foreach (array_keys(FlyPage::SONGS) as $i => $slug) {
            $free = in_array($slug, (array) config('templates.free'), true);
            $this->assertStringContainsString($free ? 'No account needed' : 'With a free account', $cards[0][$i], $slug);
            $this->assertStringContainsString('href="/songs/'.$slug.'"', $cards[0][$i]);
        }
        // Named as the game names it (flownTitle, js/flight-songs.js): a flight is one voice.
        $this->assertStringContainsString('>Row, Row, Row Your Boat</h3>', $html);
        // And one way on to all the others.
        $this->assertSame(1, preg_match_all('#<a href="/songs" class="fp-link">All songs</a>#', $html));

        $this->close('row-row-row');
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        $this->assertSame(array_slice(array_keys(FlyPage::SONGS), 0, 3), $this->offered($html));
        $this->assertStringNotContainsString('Row, Row', $html);
    }

    public function test_every_one_of_its_songs_is_free_without_an_account_and_ships_with_the_app(): void
    {
        $free = (array) config('templates.free');
        $web = base_path('../web/templates');
        $shipped = json_decode((string) file_get_contents($web.'/index.json'), true, 512, JSON_THROW_ON_ERROR)['templates'];

        foreach (array_keys(FlyPage::SONGS) as $slug) {
            $this->assertContains($slug, $free, "The page offers {$slug} to everyone, and it isn't in config templates.free.");
            $this->assertContains($slug, $shipped, "The page says {$slug} needs no account, and the content pinned in .do/content.lock doesn't have it among the app's free songs.");
            $this->assertFileExists("{$web}/{$slug}.json");
        }

        $this->open();
        $this->songs();
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        $this->assertSame(count(FlyPage::SONGS), substr_count($html, (string) __('games.fly.songs.open')));
        $this->assertStringNotContainsString((string) __('games.fly.songs.account'), $html);
    }

    public function test_its_songs_are_the_ones_the_game_names_first_in_the_same_order(): void
    {
        $game = (string) file_get_contents(base_path('../web/js/flight-songs.js'));

        if (preg_match('/export const FOUR_SONGS = \[([^\]]+)\]/', $game, $list) !== 1) {
            $this->markTestSkipped('The game names no songs of its own yet.');
        }
        $named = array_map(static function (string $name) use ($game): string {
            if (preg_match("/^'([a-z0-9-]+)'$/", $name, $slug) !== 1) {
                preg_match("/export const {$name} = '([a-z0-9-]+)'/", $game, $slug);
            }

            return $slug[1] ?? $name;
        }, array_map('trim', explode(',', trim($list[1], ', '))));
        $this->assertSame($named, array_keys(FlyPage::SONGS));
    }

    public function test_the_verse_it_draws_and_plays_is_the_songs_own(): void
    {
        $this->open();
        $none = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        // Without the song, the day's four pictures and their words, and nothing to play or to fly.
        $this->assertStringContainsString('was blind, but now I see.', $none);
        $this->assertStringNotContainsString('data-fly-verse', $none);
        $this->assertStringNotContainsString('data-verse-play', $none);
        $this->assertStringNotContainsString('data-fly-harmony', $none);

        $this->songs();
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        $this->assertSame(1, preg_match('/data-fly-verse="([^"]+)"/', $html, $found));
        $verse = json_decode(html_entity_decode($found[1]), true, 512, JSON_THROW_ON_ERROR);
        $song = json_decode((string) file_get_contents(base_path('../web/templates/amazing-grace.json')), true, 512, JSON_THROW_ON_ERROR);
        $this->assertEquals($song['tempo'], $verse['tempo']);
        $this->assertEquals(array_column($song['sections'][0]['phrases'], 0), $verse['lines']);
        $this->assertSame(array_map(static fn (array $part): array => array_column($part['guide']['notes'], 'pitch'), $song['parts']), array_map(static fn (array $part): array => array_column($part, 2), $verse['parts']));
        // Every one of its words under its own hour.
        $words = strtolower((string) preg_replace('/[^a-z]/i', '', implode('', array_column($song['parts'][0]['guide']['notes'], 'lyric'))));
        $this->assertSame($words, strtolower((string) preg_replace('/[^a-z]/i', '', implode('', FlyPage::HOURS))));
        // It waits for the script, which starts it from a tap: nothing in the page plays by itself.
        $this->assertMatchesRegularExpression('/<button[^>]* data-verse-play [^>]* hidden>/', $html);
        $this->assertStringNotContainsString('<audio', $html);

        foreach (['alto' => '', 'tenor' => 'hidden', 'bass' => 'hidden'] as $part => $hidden) {
            $this->assertMatchesRegularExpression('/<p class="fp-ways" data-part="'.$part.'" *'.$hidden.' *>/', $html);
            $this->assertStringContainsString('/fly-the-song?song=amazing-grace&amp;part='.$part.'&amp;ref=games-page', $html);
            $this->assertStringContainsString('href="/songs/amazing-grace/'.$part.'"', $html);
        }
    }

    public function test_the_verse_whose_notes_it_carries_is_free_in_every_country(): void
    {
        $this->songs();
        $this->open();
        app(Flags::class)->set('geo_rights', 'on', null, 'test');
        $this->assertStringContainsString('data-fly-verse', (string) $this->get('/games/fly-the-song')->assertOk()->getContent());

        // A song that isn't would never be drawn: its notes and words are in the page.
        $song = Template::query()->where('slug', 'amazing-grace')->whereNull('owner_id')->with('currentVersion')->firstOrFail();
        $version = $song->currentVersion;
        $data = [...$version->data, 'makers' => [['name' => 'A maker', 'role' => 'words', 'died' => (int) now()->year - 20, 'nationality' => 'US']]];
        DB::table($version->getTable())->where('id', $version->getKey())->update(['data' => json_encode($data, JSON_THROW_ON_ERROR)]);
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        $this->assertStringNotContainsString('data-fly-verse', $html);
        $this->assertStringNotContainsString('data-fly-harmony', $html);
    }

    public function test_sharing_a_flight_is_said_only_while_its_own_switch_is_on(): void
    {
        $this->open();
        $before = (string) $this->get('/games/fly-the-song')->getContent();
        $this->assertStringNotContainsString('Share a flight', $before);
        $this->assertStringNotContainsString('first flight video', $before);
        app(Flags::class)->set('flight_shares', 'on', null, 'test');
        $after = (string) $this->get('/games/fly-the-song')->getContent();
        $this->assertStringContainsString('Share a flight', $after);
        // In the question as shown and as search reads it: an account's first flight video is free, and Plus is for more.
        $this->assertSame(2, substr_count($after, 'so is your first flight video'));
    }

    public function test_search_reads_the_game_and_the_questions_as_shown(): void
    {
        $this->open();
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        preg_match_all('#<script type="application/ld\+json"[^>]*>(.*?)</script>#s', $html, $blocks);
        $data = [];

        foreach ($blocks[1] as $block) {
            $read = json_decode($block, true, 512, JSON_THROW_ON_ERROR);
            $data = [...$data, ...(array_is_list($read) ? $read : [$read])];
        }

        $byType = array_column($data, null, '@type');
        $this->assertSame('Fly the Song', $byType['VideoGame']['name']);
        $this->assertStringEndsWith('/games/fly-the-song', $byType['VideoGame']['url']);
        $this->assertArrayHasKey('BreadcrumbList', $byType);

        foreach ($byType['FAQPage']['mainEntity'] as $question) {
            $this->assertStringContainsString(e($question['name']), $html);
            $this->assertStringContainsString(e($question['acceptedAnswer']['text']), $html);
        }
    }

    public function test_it_reads_in_spanish_at_its_spanish_address(): void
    {
        $this->songs();
        $this->open();
        app(Flags::class)->set('flight_shares', 'on', null, 'test');
        app(Flags::class)->set('lang_es', 'on', null, 'test');
        $html = (string) $this->get('/es/games/fly-the-song')->assertOk()->getContent();

        $this->assertStringContainsString('<title>Juego de canto gratis: vuela un avión de papel con tu voz</title>', $html);
        $this->assertStringContainsString('<h1 id="page-h">Vuela la canción</h1>', $html);
        $this->assertStringContainsString('hreflang="en"', $html);
        $words = json_decode((string) file_get_contents(lang_path('es/games.json')), true, 512, JSON_THROW_ON_ERROR);

        foreach (array_filter(self::flat(require lang_path('en/games.php')), static fn (string $line): bool => mb_strlen($line) > 12) as $line) {
            $this->assertArrayHasKey($line, $words);
            $this->assertStringNotContainsString(e($line), $html);
        }
    }

    public function test_the_game_has_one_name_in_spanish_wherever_it_is_said(): void
    {
        $read = static fn (string $path): array => json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        $games = $read(lang_path('es/games.json'));
        $name = $games['Fly the Song'];
        $app = $read(base_path('../web/locales/es.json'));
        $this->assertSame($name, $app['kite']['title'], 'the game itself');

        foreach ([...$games, ...$read(lang_path('es/site.json'))] as $english => $spanish) {
            // The film's first picture has the English name painted on it, so its description keeps it.
            if (str_contains((string) $english, 'Fly the Song') && ! str_contains((string) $english, 'the title Fly the Song')) {
                $this->assertStringContainsString($name, (string) $spanish, (string) $english);
            }
        }
    }

    private function split(): void
    {
        config(['app.url' => self::APP, 'hosts.public_url' => self::SITE]);
    }

    /** The app's shell, as every page of the app: never the site's page. */
    private function assertTheGame(TestResponse $response): void
    {
        $response->assertOk()->assertSee('<div id="app">', false)->assertDontSee('fp-play', false);
        $this->assertStringContainsString('no-cache', (string) $response->headers->get('Cache-Control'));
    }

    private function open(): void
    {
        app(Flags::class)->set('fly_song', 'on', null, 'test');
    }

    private function close(string $slug): void
    {
        Template::query()->where('slug', $slug)->whereNull('owner_id')->firstOrFail()->forceFill(['withdrawn_at' => now()])->save();
    }

    /**
     * The songs on its cards, in their order.
     *
     * @return list<string>
     */
    private function offered(string $html): array
    {
        preg_match_all('#/fly-the-song\?song=([a-z0-9-]+)&amp;ref=games-page" class="fp-btn fp-btn-paper"#', $html, $found);

        return $found[1];
    }

    private function songs(): void
    {
        app(SyncOfficialTemplates::class)->handle();
    }

    /**
     * @param  array<int|string, mixed>  $words
     * @return list<string>
     */
    private static function flat(array $words): array
    {
        $lines = [];
        array_walk_recursive($words, static function (mixed $line) use (&$lines): void {
            $lines[] = (string) $line;
        });

        return $lines;
    }
}
