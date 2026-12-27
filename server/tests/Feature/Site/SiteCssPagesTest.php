<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Site\SiteCss;
use App\Support\Site\SitemapPaths;
use Illuminate\Cache\Events\KeyWritten;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use ReflectionProperty;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * A page family's stylesheets on the real pages, the real sheets and the real manifest (docs/css-split-plan.md, step 4):
 * every sitemap page links its family's sheets, never the whole site.css for want of a class in the manifest; the route
 * answers only known families, kept a year only at this build's version; and a page showing a class its family can't
 * gets the whole sheets.
 */
final class SiteCssPagesTest extends TestCase
{
    // The page requests write rate-limit rows: in a transaction, so none outlives the test.
    use BetaFixtures;
    use RefreshDatabase;

    /** Pages of one shape (/songs/<song>/<part>) read at most, so the test reads each kind of page without reading them all. */
    private const PER_SHAPE = 4;

    private string $web;

    private string $version;

    protected function setUp(): void
    {
        parent::setUp();
        $this->web = (string) config('app.web_path');
        $this->version = SiteCss::version($this->web);
    }

    /** @return array{0: string|null, 1: string|null} the page's stylesheet link and its game sheet, from its HTML */
    private function linked(string $html): array
    {
        return [
            preg_match('#<link rel="stylesheet" href="(/(?:site-css/[a-z]+|css/site)\.css(?:\?v=[0-9a-f]{12})?)">#', $html, $m) === 1 ? $m[1] : null,
            preg_match('#<meta name="game-css" content="([^"]+)">#', $html, $g) === 1 ? $g[1] : null,
        ];
    }

    /** The pages that show more behind a switch, for some songs or lessons, or once their files are there. */
    private const SOMETIMES = ['site.song-part' => 'songs', 'site.lesson' => 'courses', 'pages.pricing' => 'info', 'site.how-it-works' => 'info'];

    /** A view and the partials it includes, followed through, but the footer's tools: their featured one is for other families' pages. */
    private function source(string $view): string
    {
        $text = (string) file_get_contents(resource_path('views/'.str_replace('.', '/', $view).'.blade.php'));
        preg_match_all("#@include\\('([a-z0-9._-]+)'#", $text, $partials);

        foreach (array_diff(array_unique($partials[1]), ['site.tools._directory']) as $partial) {
            $text .= $this->source($partial);
        }

        return $text;
    }

    /** Every class in their templates, whatever switch shows it. */
    public function test_a_page_keeps_its_familys_sheet_whatever_switch_is_on(): void
    {
        foreach (self::SOMETIMES as $view => $family) {
            $this->assertSame([], SiteCss::missing($this->web, $family, $this->source($view)), "{$view}: add them to SWITCHED in web/tool/site_families.py and to the manifest: without them the page gets the whole site.css");
        }

        // And as rendered, with the switches the site has on.
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();

        foreach (['tracks_plus', 'set_links', 'lend_voice', 'part_welcome_back', 'fly_song', 'choir_seats', 'plus_teams'] as $flag) {
            app(Flags::class)->set($flag, 'on', null, 'test');
        }

        foreach ([
            '/songs/silent-night/tenor' => ['songs', ['pt-take', 'pp-sheet pp-sheet-white pt-voice']],
            '/songs/silent-night' => ['songs', ['sg-voices-note']],
            '/pricing' => ['info', ['s-seat-price']],
        ] as $path => [$family, $classes]) {
            $this->app->forgetInstance(Flags::class);
            $html = (string) $this->get($path)->assertOk()->getContent();

            foreach ($classes as $class) {
                $this->assertStringContainsString("class=\"{$class}", $html, $path);
            }
            $this->assertSame(["/site-css/{$family}.css?v={$this->version}", null], $this->linked($html), $path);
        }
    }

    public function test_every_kind_of_sitemap_page_links_its_familys_sheets(): void
    {
        $this->assertNotSame('', $this->version, 'css/site.css is built');
        $shapes = [];
        $missing = [];
        $checked = 0;

        foreach (app(SitemapPaths::class)->all() as $url) {
            $path = (string) (parse_url($url, PHP_URL_PATH) ?? '/');
            $shape = preg_replace('#/[^/]+$#', '/*', $path);

            if (($shapes[$shape] = ($shapes[$shape] ?? 0) + 1) > self::PER_SHAPE) {
                continue;
            }

            foreach ([$path, '/es'.rtrim($path, '/')] as $page) {
                $response = $this->get($page);

                if ($page !== $path && $response->getStatusCode() !== 200) {
                    continue; // a page not (yet) in Spanish
                }

                $html = (string) $response->assertOk()->getContent();
                // The home page is its own document with its own sheets (App\Support\Site\HomeCss): no family's.
                if (in_array($page, ['/', '/es'], true)) {
                    preg_match_all('#/site-css/([a-z-]+)\.css\?v=[0-9a-f]{12}"#', $html, $sheets);
                    $this->assertSame(['home', 'look'], $sheets[1], $page);
                    $this->assertSame(2, substr_count($html, '/site-css/'), $page);

                    continue;
                }
                $family = SiteCss::family($page);
                [$sheet, $game] = $this->linked($html);
                $lacks = SiteCss::missing($this->web, $family, $html);

                if ($lacks !== []) {
                    $missing[] = "{$page} ({$family}): ".implode(' ', array_slice($lacks, 0, 8));

                    continue;
                }

                $this->assertSame("/site-css/{$family}.css?v={$this->version}", $sheet, "{$page}: its family's sheet");
                $this->assertNull($game, "{$page}: a sheet of the arcade's");
                $checked++;
            }
        }

        $this->assertSame([], $missing, "These pages show classes their family's manifest lacks, so they get the whole site.css. Write the manifest again from a site serving this checkout (docs/css-split-plan.md, step 4):\n    cd web && python3 -I tool/site_families.py http://127.0.0.1:8000\n".implode("\n", $missing));
        $this->assertGreaterThan(20, $checked);
    }

    public function test_a_page_showing_a_class_its_family_lacks_gets_the_whole_sheets(): void
    {
        // A class a rule needs that no songs page, the chrome or the public JS shows.
        $known = SiteCss::known($this->web);
        $songs = SiteCss::manifest()['songs'] ?? [];
        $lacking = array_values(array_filter(array_map('strval', array_keys($known['styled'])), static fn (string $class): bool => ! isset($songs[$class]) && ! isset($known['words'][$class])));
        $this->assertNotSame([], $lacking);

        $this->assertMatchesRegularExpression('#^/css/site\.css\?v=[0-9a-f]{12}$#', SiteCss::url($this->web, '/songs', '<main class="'.htmlspecialchars($lacking[0]).'"></main>'));
        // One no rule needs changes nothing, whatever sheet it gets.
        $this->assertSame("/site-css/songs.css?v={$this->version}", SiteCss::url($this->web, '/songs', '<main class="flex s-no-such-class-ever"></main>'));
    }

    public function test_the_route_answers_known_families_kept_a_year_at_this_version(): void
    {
        $whole = (string) file_get_contents($this->web.SiteCss::WHOLE);
        $songs = $this->get("/site-css/songs.css?v={$this->version}")->assertOk()->assertHeader('Content-Type', 'text/css; charset=utf-8');
        $this->assertStringContainsString('immutable', (string) $songs->headers->get('Cache-Control'));
        $sheet = (string) $songs->getContent();
        $this->assertLessThan(strlen($whole) * 0.8, strlen($sheet), 'a family sheet leaves out what no page of it can use');
        $this->assertTrue(Cache::has("site-css:{$this->version}:songs"));
        // Kept a week, never forever: each build's sheets leave the cache (and the nightly backup) on their own.
        $this->assertLessThanOrEqual(now()->addDays(8)->timestamp, (int) DB::table('cache')->where('key', 'like', "%site-css:{$this->version}:songs")->value('expiration'));
        $this->get("/site-css/songs.css?v={$this->version}", ['If-None-Match' => (string) $songs->headers->get('ETag')])->assertStatus(304);

        foreach (['/site-css/songs.css?v=000000000000', '/site-css/songs.css'] as $stale) {
            $this->assertStringContainsString('no-cache', (string) $this->get($stale)->assertOk()->headers->get('Cache-Control'), $stale);
        }

        $this->get('/site-css/nope.css')->assertNotFound();
        // The arcade look's sheets went with it (docs/one-look-plan.md).
        $this->get('/site-css/songs-game.css')->assertNotFound();
    }

    public function test_what_every_page_asks_first_is_made_before_the_container_takes_visitors(): void
    {
        // A release of this run's own: it's kept in files, which are still there the next time this checkout is tested.
        $build = 'a-release-'.Str::lower(Str::random(12));
        config(['app.build' => $build]);
        (new ReflectionProperty(SiteCss::class, 'known'))->setValue(null, []); // a new container has read nothing
        $kept = [];
        Event::listen(KeyWritten::class, static function (KeyWritten $write) use (&$kept): void {
            $kept[] = $write->key;
        });
        $this->artisan('app:site:ready')->assertSuccessful();
        $made = array_values(preg_grep("/^site-css:known:{$build}:/", $kept) ?: []);
        $this->assertCount(1, $made);
        // A page's own process finds it kept.
        (new ReflectionProperty(SiteCss::class, 'known'))->setValue(null, []);
        $kept = [];
        SiteCss::known($this->web);
        $this->assertSame([], $kept);
        Cache::store('file')->forget($made[0]);

        // Before php-fpm, with a time limit, and the start goes on whatever comes of it (`set -e` is on).
        $start = (string) file_get_contents(base_path('../.do/start-web.sh'));
        $this->assertMatchesRegularExpression('/^timeout \d+ php artisan app:site:ready \|\| .+\nchown -R www-data:www-data storage\/framework\/cache \|\| true\nphp-fpm -D$/m', $start);
    }

    public function test_a_family_sheet_keeps_every_rule_its_pages_classes_need(): void
    {
        // A tools-only class's rules aren't in the songs sheet, and are in the tools one; the songs' own are in theirs.
        $manifest = SiteCss::manifest();
        $known = SiteCss::known($this->web);
        $toolsOnly = array_values(array_filter(array_keys($manifest['tools'] ?? []), static fn (string $class): bool => str_starts_with($class, 's-tool') && ! isset($manifest['songs'][$class]) && ! isset($known['words'][$class])));
        $this->assertNotSame([], $toolsOnly);
        $songs = SiteCss::sheet($this->web, 'songs');
        $tools = SiteCss::sheet($this->web, 'tools');
        $whole = (string) file_get_contents($this->web.SiteCss::WHOLE);
        $class = null;

        foreach ($toolsOnly as $candidate) {
            if (str_contains($whole, '.'.$candidate.'{')) {
                $class = $candidate;

                break;
            }
        }

        $this->assertNotNull($class, 'a tools-only class with a rule of its own');
        $this->assertStringContainsString('.'.$class.'{', $tools);
        $this->assertStringNotContainsString('.'.$class.'{', $songs);
    }
}
