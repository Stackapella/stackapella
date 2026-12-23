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
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Fly the Song's page, /games/fly-the-song (GamePagesController; docs/fly-the-song-launch-page-plan.md): not found, and named
 * nowhere on the site, until the game is open to everyone; then what the game is, the way into it, only songs anyone can fly,
 * sharing only with its own switch, its data for search, its place in the sitemap and on /tools, and in Spanish.
 */
final class FlyPageTest extends TestCase
{
    use RefreshDatabase;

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
        $card = '#^ *<link rel="stylesheet" href="[^"]*/css/fly-page\.css[^"]*">\n *<section class="s-th-grp s-v1" id="play".*?</section>\n#ms';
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
        $this->assertMatchesRegularExpression('#href="[^"]*/fly-the-song\?ref=games-page" class="btn-primary btn-lg fp-play"#', $html);
        $this->assertStringContainsString('icons/og/fly/fly-the-song.png', $html);
        $this->assertStringContainsString('/games/fly-the-song</loc>', (string) $this->get('/sitemap.xml')->getContent());
        // On production's two hosts the site's host serves only its own paths.
        $this->assertTrue(Str::is(Hosts::PUBLIC_PATHS, 'games/fly-the-song'), 'the page is missing from Hosts::PUBLIC_PATHS');
        $this->assertContains(FlyPage::REF, config('counts.sources'));
        // The rare moments are a surprise: said to happen, never which.
        $this->assertStringContainsString('now and then, something rare', $html);
        $this->assertStringNotContainsString('—', $html);
    }

    public function test_the_games_name_typed_on_the_site_goes_to_its_page_while_it_is_open(): void
    {
        config(['app.url' => 'https://app.example.com', 'hosts.public_url' => 'https://example.com']);
        $this->get('https://example.com/fly-the-song')->assertOk()->assertViewIs('public.moving');

        $this->open();
        $this->get('https://example.com/fly-the-song')->assertStatus(302)->assertRedirect('https://example.com/games/fly-the-song');
        $this->get('https://example.com/fly-the-song?ref=reddit')->assertRedirect('https://example.com/games/fly-the-song?ref=reddit');
        // One that asks for a song or a flight is the game's own address: it goes on to the app, as before.
        $this->get('https://example.com/fly-the-song?song=amazing-grace')->assertViewIs('public.moving')->assertViewHas('appUrl', 'https://app.example.com/fly-the-song?song=amazing-grace');
    }

    public function test_every_picture_has_its_size_and_its_file_and_waits_unless_it_is_the_first(): void
    {
        $this->songs();
        $this->open();
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();

        preg_match_all('#<img src="(/icons/fly/page/[^"?]+)[^>]*>#', $html, $images, PREG_SET_ORDER);
        // The clip's own still, or the film's poster in its place once the film is on the site (FlyPitchTest).
        $this->assertCount(FlyFilm::available() ? 12 : 13, $images);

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

    public function test_it_offers_only_songs_anyone_can_fly(): void
    {
        $this->open();
        $none = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        $this->assertStringNotContainsString('class="fp-songs"', $none);

        $this->songs();
        $html = (string) $this->get('/games/fly-the-song')->assertOk()->getContent();
        $this->assertSame(6, substr_count($html, 'Learn the parts of '));
        $this->assertStringContainsString('/fly-the-song?song=amazing-grace&amp;ref=games-page', $html);
        $this->assertStringContainsString('/fly-the-song?song=amazing-grace&amp;part=alto&amp;ref=games-page', $html);
        $this->assertStringContainsString('href="/songs/amazing-grace/alto"', $html);
        $this->assertSame(3, substr_count($html, 'No account needed'));
        // The game's own first song leads them, as the first way in opens on it.
        preg_match('#<ul class="fp-songs".*?</li>#s', $html, $first);
        $this->assertStringContainsString('/fly-the-song?song=twinkle-twinkle-little-star&amp;ref=games-page', $first[0] ?? '');
        $this->assertStringContainsString('No account needed', $first[0] ?? '');

        // A song that isn't open is never named, on its card or in a line of its own.
        Template::query()->where('slug', 'danny-boy')->firstOrFail()->forceFill(['withdrawn_at' => now()])->save();
        $this->assertStringNotContainsString('Danny Boy', (string) $this->get('/games/fly-the-song')->assertOk()->getContent());
    }

    public function test_sharing_a_flight_is_said_only_while_its_own_switch_is_on(): void
    {
        $this->open();
        $this->assertStringNotContainsString('Share a flight', (string) $this->get('/games/fly-the-song')->getContent());
        app(Flags::class)->set('flight_shares', 'on', null, 'test');
        $this->assertStringContainsString('Share a flight', (string) $this->get('/games/fly-the-song')->getContent());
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

    private function open(): void
    {
        app(Flags::class)->set('fly_song', 'on', null, 'test');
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
