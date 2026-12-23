<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Models\Template;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Site\SiteCss;
use App\Support\Templates\FlySong;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Fly the Song on a song's part page (docs/kite-game-plan.md, "The way in"), behind `fly_song`: the card under the player for
 * this part, only where this part is long enough to fly. These pages carry the site's search traffic, so off, and on a page
 * without it, they're the same to the byte as they were.
 */
final class PartPageFlyTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();
    }

    private function fly(bool $on): void
    {
        app(Flags::class)->set(FlySong::FLAG, $on ? 'on' : 'off', null, 'test');
    }

    private function page(string $path): string
    {
        $this->app->forgetInstance(Flags::class);

        return (string) $this->get($path)->assertOk()->getContent();
    }

    /** The card's script and what it imports, asked for early in the head (PreloadModules): a page may have the last two already. */
    private const EARLY = '#<link rel="modulepreload" href="/js/(public/fly-pitch|public/count|automated)\.js">\n#';

    /** The page with the way in taken out: the card, whole lines of it, and the player's words for the end of a play-through. */
    private static function without(string $html): string
    {
        return (string) preg_replace(['#^ *<aside class="fly-pitch".*?</aside>\n#ms', '#,"fly":\{[^{}]*\}#'], '', $html);
    }

    public function test_off_a_part_page_is_the_same_to_the_byte(): void
    {
        foreach (['/songs/amazing-grace/alto', '/songs/amazing-grace/soprano', '/songs/silent-night/tenor', '/es/songs/amazing-grace/alto'] as $path) {
            $this->fly(false);
            $off = $this->page($path);
            foreach (['data-fly-pitch', 'fly-the-song', '/icons/fly/', 'fly-pitch'] as $trace) {
                $this->assertStringNotContainsString($trace, $off, $path);
            }
            $this->fly(true);
            $on = $this->page($path);
            $this->assertStringContainsString('data-fly-pitch="part"', $on, $path);
            $this->assertSame(preg_replace(self::EARLY, '', $off), preg_replace(self::EARLY, '', self::without($on)), $path.': the switch adds the way in and changes nothing else');
        }
    }

    public function test_on_the_card_flies_this_part_under_the_player_and_learning_it_stays_the_one_primary(): void
    {
        $this->fly(true);
        $html = $this->page('/songs/amazing-grace/alto');

        $this->assertStringContainsString('<a href="'.e(Hosts::app('/fly-the-song?song=amazing-grace&part=alto&ref=part-fly')).'" class="fly-pitch-go" data-fly-pitch-go>Fly the alto</a>', $html);
        $this->assertStringContainsString('<h2 id="fly-pitch-h">Sing the alto, fly a paper airplane</h2>', $html);
        $this->assertStringContainsString(e(__('site.fly_pitch.what')), $html);
        $this->assertSame(1, substr_count($html, 'data-fly-pitch-go'));
        // After the player's panel and Learn this part, before How to learn it.
        $this->assertTrue(strpos($html, 'data-part-start') < strpos($html, 'data-fly-pitch') && strpos($html, 'data-fly-pitch') < strpos($html, 'id="how-h"'));
        // One lazy picture with its size held, so nothing moves and nothing waits for it.
        $this->assertMatchesRegularExpression('#<img src="/icons/fly/pitch\.webp" alt="[^"]+" width="640" height="480" loading="lazy" decoding="async">#', $html);
    }

    public function test_the_melodys_page_says_the_melody_and_the_spanish_page_is_spanish(): void
    {
        $this->fly(true);
        $melody = $this->page('/songs/amazing-grace/soprano');
        $this->assertStringContainsString('<h2 id="fly-pitch-h">Sing the melody, fly a paper airplane</h2>', $melody);
        $this->assertStringContainsString('data-fly-pitch-go>Fly the melody</a>', $melody);
        $this->assertStringContainsString('song=amazing-grace&amp;part=soprano&amp;ref=part-fly', $melody);

        $spanish = $this->page('/es/songs/amazing-grace/alto');
        $this->assertStringContainsString('<h2 id="fly-pitch-h">Canta la voz de contralto y vuela un avión de papel</h2>', $spanish);
        $this->assertStringContainsString('data-fly-pitch-go>Vuela con la voz de contralto</a>', $spanish);
    }

    public function test_a_song_that_needs_an_account_says_so(): void
    {
        $this->fly(true);
        $this->assertNotContains('silent-night', (array) config('templates.free'));
        $html = $this->page('/songs/silent-night/alto');

        $this->assertStringContainsString(e(__('site.fly_pitch.what_account')), $html);
        $this->assertStringNotContainsString(e(__('site.fly_pitch.what')), $html);
    }

    public function test_a_part_too_short_to_fly_shows_nothing_though_its_song_flies(): void
    {
        $this->fly(true);
        // Sakura's alto has 8 notes, its tune plenty.
        $song = Template::query()->where('slug', 'sakura-sakura')->firstOrFail();
        $this->assertTrue(FlySong::flies($song));
        $this->assertStringNotContainsString('data-fly-pitch', $this->page('/songs/sakura-sakura/alto'));
        $this->assertStringContainsString('data-fly-pitch', $this->page('/songs/sakura-sakura/soprano'));
    }

    public function test_the_page_keeps_its_familys_own_stylesheet_with_the_styles_of_the_end(): void
    {
        $this->fly(true);
        // A class the family's list lacks would give the page the whole site.css, twice the size (web/tool/site_families.py).
        $this->assertStringContainsString('<link rel="stylesheet" href="/site-css/songs.css?v=', $this->page('/songs/amazing-grace/alto'));
        $sheet = SiteCss::sheet((string) config('app.web_path'), 'songs', false);
        $this->assertStringContainsString('.s-spart-end-card', $sheet);
    }

    public function test_the_player_gets_the_words_for_the_end_of_a_play_through_only_where_the_part_flies(): void
    {
        $this->fly(true);
        $fly = $this->boot('/songs/amazing-grace/alto')['fly'];
        $this->assertSame(['title', 'line', 'go', 'back', 'url'], array_keys($fly));
        $this->assertSame("That's the alto. Now fly it.", $fly['title']);
        $this->assertSame(Hosts::app('/fly-the-song?song=amazing-grace&part=alto&ref=part-fly-end'), $fly['url']);
        $this->assertSame("That's the melody. Now fly it.", $this->boot('/songs/amazing-grace/soprano')['fly']['title']);
        $this->assertSame(__('site.song_part.fly.end_line_account'), $this->boot('/songs/silent-night/alto')['fly']['line']);
        $this->assertSame('Volver a las notas', $this->boot('/es/songs/amazing-grace/alto')['fly']['back']);
        $this->assertArrayNotHasKey('fly', $this->boot('/songs/sakura-sakura/alto'));
        // Its script comes with the first Play, never with the page.
        $this->assertStringNotContainsString('part-fly.js', $this->page('/songs/amazing-grace/alto'));
    }

    /** @return array<string, mixed> what the page hands the part player */
    private function boot(string $path): array
    {
        $this->assertSame(1, preg_match('#data-part-player-data>(.*?)</script>#s', $this->page($path), $m));

        return (array) json_decode($m[1], true, 16, JSON_THROW_ON_ERROR);
    }

    public function test_its_pictures_are_there_and_its_tap_and_its_source_are_counted(): void
    {
        foreach (['pitch' => 40, 'part-end' => 130, 'part-end-phone' => 130] as $picture => $most) {
            foreach (['avif', 'webp'] as $type) {
                $file = base_path('../web/icons/fly/'.$picture.'.'.$type);
                $this->assertFileExists($file);
                $this->assertLessThan($most * 1024, (int) filesize($file), $picture.'.'.$type.' stays light');
            }
        }
        $this->assertSame([], array_diff(['part_fly_end_shown', 'part_fly_end_tap'], (array) config('counts.kinds')));
        $this->assertSame([], array_diff([FlySong::PART, FlySong::PART_END], (array) config('counts.sources')));
    }
}
