<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Site\FlyFilm;
use App\Support\Site\FlyPitch;
use App\Support\Templates\FlySong;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Fly the Song's card where new people come in (App\Support\Site\FlyPitch): nowhere until the game is open to everyone, then at
 * most one a page, after what the page is for, with the page's own line, and every one opening the game on Twinkle, or on the
 * page's own song or part; the whole film only on the game's own page, once it's on the site.
 */
final class FlyPitchTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private ?string $public = null;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();
    }

    protected function tearDown(): void
    {
        if ($this->public !== null) {
            File::deleteDirectory($this->public);
        }
        parent::tearDown();
    }

    private function fly(bool $on = true): void
    {
        app(Flags::class)->set(FlySong::FLAG, $on ? 'on' : 'off', null, 'test');
    }

    private function page(string $path): string
    {
        $this->app->forgetInstance(Flags::class);

        return (string) $this->get($path)->assertOk()->getContent();
    }

    /** The film cut for the site, in a public folder of the test's own. */
    private function film(): void
    {
        $this->public = sys_get_temp_dir().'/fly-film-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->public.'/videos/fly');
        $this->app->usePublicPath($this->public);
        $files = [];
        foreach ([FlyFilm::LOOP, FlyFilm::WIDE, FlyFilm::TALL] as $name) {
            File::put($this->public.'/videos/fly/'.$name, 'cut '.$name);
            $files[] = ['name' => $name, 'bytes' => strlen('cut '.$name), 'sha256' => hash('sha256', 'cut '.$name)];
        }
        File::put($this->public.'/videos/fly/manifest.json', (string) json_encode(['files' => $files]));
    }

    /** @return array<string, array{0: string, 1: string, 2: string, 3: string}> a page of each family: its path, its line, and what comes before the card and after it */
    public static function families(): array
    {
        return [
            'a tool' => ['/tools/vocal-range-test', 'tool', 'range', 'data-tool'],
            'a tuner' => ['/tools/guitar-tuner', 'tool', 'strings', 'data-tool'],
            'a tool with no line of its own' => ['/tools/chord-transposer', 'tool', 'plane', 'data-tool'],
            'a warm-up' => ['/warmups', 'warmup', 'warmup', 'id="player-h"'],
            'a reference page' => ['/intervals', 'reference', 'reference', 'id="player-h"'],
            'a voice type' => ['/voice-types/alto', 'reference', 'voices', 'id="hear-h"'],
            'a course' => ['/courses/perfect-your-pitch', 'course', 'pitch', 'id="page-h"'],
            'an ordinary course' => ['/courses/barbershop', 'course', 'course', 'id="page-h"'],
            'the courses' => ['/courses', 'course', 'course', 'data-course-card'],
            'a guide' => ['/guides/singing-in-tune', 'guide', 'pitch', 's-prose'],
            'an ordinary guide' => ['/guides/what-is-harmony', 'guide', 'guide', 's-prose'],
            'the songs' => ['/songs', 'songs', 'songs', 'id="collections-h"'],
            'beginners' => ['/for/beginners', 'for', 'for', 'id="page-h"'],
            'a song' => ['/songs/amazing-grace', 'song', 'song', 'data-learn'],
            "a song's part" => ['/songs/amazing-grace/alto', 'part', 'part', 'data-part-start'],
            'home' => ['/', 'home', 'home', 'id="lnf-h1"'],
        ];
    }

    #[DataProvider('families')]
    public function test_off_nothing_shows_and_on_there_is_one_after_what_the_page_is_for(string $path, string $family, string $line, string $before): void
    {
        $this->fly(false);
        $off = $this->page($path);
        $this->assertStringNotContainsString('fly-pitch', $off);
        $this->assertStringNotContainsString('/icons/fly/pitch', $off);

        $this->fly();
        $on = $this->page($path);
        $this->assertSame(1, substr_count($on, 'data-fly-pitch='), 'one a page');
        $this->assertStringContainsString('data-fly-pitch="'.$family.'"', $on);
        $this->assertStringContainsString('<h2 id="fly-pitch-h">'.e(__('site.fly_pitch.lines.'.$line)).'</h2>', $on);
        // A song's page opens the game on that song and a part's on that part (Hillel, 2026-12-25), any other on Twinkle, unsaid.
        $about = match ($family) {
            'song' => 'song=amazing-grace&',
            'part' => 'song=amazing-grace&part=alto&',
            default => '',
        };
        $this->assertStringContainsString('<a href="'.e(Hosts::app('/fly-the-song?'.$about.'ref='.FlyPitch::ref($family))).'" class="fly-pitch-go" data-fly-pitch-go>', $on);
        $this->assertNotFalse(strpos($on, $before), $before);
        $this->assertTrue(strpos($on, $before) < strpos($on, 'data-fly-pitch='), 'what the page is for comes first');
        // The switch adds the card and changes nothing else.
        $this->assertSame(self::plain($off), self::plain((string) preg_replace('#<aside class="fly-pitch.*?</aside>#s', '', $on)));
        // The painting waits until it's near, and the page itself asks for no film, no sound and no mic for it.
        $card = (string) preg_match('#<aside class="fly-pitch.*?</aside>#s', $on, $found) ? $found[0] : '';
        $this->assertMatchesRegularExpression('#<img src="/icons/fly/pitch-wide\.webp" alt="[^"]+" width="1600" height="655" loading="lazy" decoding="async">#', $card);
        foreach (['<video', '<audio', 'data-loop', ...($about === '' ? ['song='] : [])] as $never) {
            $this->assertStringNotContainsString($never, $card);
        }
    }

    /** The card's script and what it imports, asked for early in the head. */
    private const EARLY = '#<link rel="modulepreload" href="/js/(public/fly-pitch-soon|public/count|automated)\.js">#';

    /** Without the tools' Play group and the game's own links and a part's painting for its end (PartPageFlyTest), which have their tests, the card's script asked for early (PreloadModules), and what differs a request (a drawing's own ids). */
    private static function plain(string $html): string
    {
        $html = (string) preg_replace(['#<meta name="csrf-token"[^>]*>#', '#<link rel="stylesheet" href="/css/fly-page\.css.*?</section>#s', '#<a href="/games/fly-the-song"[^>]*>.*?</a>#s', '#<svg.*?</svg>#s', '#,"fly":\{[^{}]*\}#', self::EARLY], '', $html);

        return (string) preg_replace('#\s+#', '', $html);
    }

    public function test_it_is_nowhere_someone_came_to_choose_or_to_embed(): void
    {
        $this->fly();
        foreach (['/tools/embed', '/tools/tuner/embed', '/compare', '/pricing', '/for/choir-directors', '/for/organizations', '/about', '/help'] as $path) {
            $response = $this->get($path);
            if ($response->getStatusCode() === 200) {
                $this->assertStringNotContainsString('fly-pitch', (string) $response->getContent(), $path);
            }
        }
        $this->assertSame(200, $this->get('/tools/embed')->getStatusCode());
        $this->assertSame(200, $this->get('/for/choir-directors')->getStatusCode());
    }

    public function test_a_card_keeps_its_songs_link_in_each_of_its_forms(): void
    {
        $this->fly();
        $to = Hosts::app('/fly-the-song?song=silent-night&ref=song-fly');
        foreach ([null, 'band', 'mirror', 'ticket'] as $form) {
            $card = FlyPitch::card('song', to: $to, form: $form);
            $this->assertSame($to, $card['url'] ?? null, (string) $form);
            $this->assertSame($form ?? 'band', $card['form'] ?? null);
            $this->assertStringContainsString('<a href="'.e($to).'" class="fly-pitch-go" data-fly-pitch-go>', view('site._fly-pitch', ['card' => $card])->render(), (string) $form);
        }
    }

    public function test_every_line_is_said_in_spanish_and_every_family_is_counted(): void
    {
        $this->fly();
        foreach (array_keys((array) __('site.fly_pitch.lines')) as $line) {
            $english = (string) __('site.fly_pitch.lines.'.$line, [], 'en');
            $this->assertNotSame($english, (string) __('site.fly_pitch.lines.'.$line, [], 'es'), $line);
            $this->assertLessThanOrEqual(64, mb_strlen($english), $line.' is one line on a computer, two or three on a phone');
        }
        $this->assertStringContainsString('<h2 id="fly-pitch-h">Mira tu afinación como un avión de papel</h2>', $this->page('/es/tools/tuner'));
        foreach (FlyPitch::FAMILIES as $family) {
            $this->assertContains('fly_pitch_shown:'.$family, (array) config('counts.kinds'));
            $this->assertContains('fly_pitch_tap:'.$family, (array) config('counts.kinds'));
            $this->assertContains(FlyPitch::ref($family), (array) config('counts.sources'));
        }
        $this->assertContains('fly_pitch_film', (array) config('counts.kinds'));
    }

    public function test_each_word_of_the_line_has_its_place_and_is_only_for_the_eye(): void
    {
        $this->fly();
        $page = $this->page('/tools/vocal-range-test');
        $this->assertSame(['Twinkle,', 'twinkle,', 'little', 'star'], explode(' ', __('site.fly_pitch.sung')));
        $this->assertSame(4, substr_count($page, 'data-fly-pitch-word='));
        $this->assertMatchesRegularExpression('#<p class="fly-pitch-sung" aria-hidden="true">#', $page);
        $this->assertStringContainsString('<canvas data-fly-pitch-canvas aria-hidden="true">', $page);
        $this->assertMatchesRegularExpression('#data-fly-pitch-pause aria-label="[^"]+" hidden>#', $page);
    }

    public function test_the_whole_film_is_on_the_games_own_page_once_its_on_the_site(): void
    {
        $this->fly();
        $this->film();
        $version = FlyFilm::version();
        $game = $this->page('/games/fly-the-song');
        $this->assertStringContainsString('data-wide="/videos/fly/film-wide.mp4?v='.$version.'"', $game);
        $this->assertStringContainsString('/icons/fly/film-wide.webp', $game);
        $this->assertStringNotContainsString('clip-wide.mp4', $game);
        $this->assertStringNotContainsString('/videos/fly/', $this->page('/'), 'no other page asks for it');
    }

    public function test_the_film_comes_from_the_landing_films_own_host_and_its_upload_is_checked(): void
    {
        $this->fly();
        $this->film();
        Storage::fake('media');
        config(['site.showreel.url' => 'https://cdn.example.com/showreel']);
        $version = FlyFilm::version();
        $this->assertSame("https://cdn.example.com/fly/{$version}/loop.mp4", FlyFilm::loop());
        $policy = (string) $this->get('/tools/vocal-range-test')->assertOk()->headers->get('Content-Security-Policy');
        $this->assertMatchesRegularExpression('#media-src [^;]*https://cdn\.example\.com#', $policy);

        $this->assertSame(0, Artisan::call('app:fly-film:upload', ['--check' => true]));
        Storage::disk('media')->assertMissing("fly/{$version}/loop.mp4");
        $this->assertSame(0, Artisan::call('app:fly-film:upload'));
        Storage::disk('media')->assertExists(["fly/{$version}/loop.mp4", "fly/{$version}/film-wide.mp4", "fly/{$version}/film-tall.mp4"]);

        File::put($this->public.'/videos/fly/loop.mp4', 'another cut');
        $this->assertSame(1, Artisan::call('app:fly-film:upload'));
    }

    public function test_its_files_are_light_and_no_film_is_in_git(): void
    {
        foreach (['pitch-wide.avif' => 56, 'pitch-wide.webp' => 64, 'pitch-tall.avif' => 28, 'pitch-tall.webp' => 32, 'pitch-ring.webp' => 14, 'pitch-ring-gold.webp' => 14, 'film-wide.webp' => 80, 'film-tall.webp' => 80] as $name => $most) {
            $this->assertLessThan($most * 1024, (int) filesize(base_path('../web/icons/fly/'.$name)), $name);
        }
        $this->assertStringContainsString('*.mp4', (string) file_get_contents(base_path('public/videos/fly/.gitignore')));
    }
}
