<?php

declare(strict_types=1);

namespace Tests\Unit\Http;

use App\Support\Http\StaticVersions;
use App\Support\Site\CourseCss;
use App\Support\Site\SiteCss;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * The public pages' ?v= files (.do/nginx.conf): nginx keeps a year only this build's exact hash.
 */
final class StaticVersionsTest extends TestCase
{
    // The page request writes rate-limit rows: in a transaction, so none outlives the test (committed,
    // they expired before OpsTest's cache prune and broke its count).
    use RefreshDatabase;

    private string $web;

    protected function setUp(): void
    {
        parent::setUp();
        $this->web = sys_get_temp_dir().'/stk-static-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->web.'/css');
        File::ensureDirectoryExists($this->web.'/js');
        File::put($this->web.'/css/site.css', 'body{}');
        File::put($this->web.'/js/theme-boot.js', '1');
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->web);
        parent::tearDown();
    }

    public function test_the_map_keeps_a_year_only_each_files_exact_hash_and_skips_missing_ones(): void
    {
        $site = substr(hash('xxh128', 'body{}'), 0, 12);
        $this->assertSame($site, StaticVersions::of($this->web, '/css/site.css'));
        $this->assertSame('/css/site.css?v='.$site, StaticVersions::url($this->web.'/', '/css/site.css'));
        // A missing file is linked plainly and never kept.
        $this->assertSame('/css/courses.css', StaticVersions::url($this->web, '/css/courses.css'));

        $map = StaticVersions::nginxMap($this->web);
        $this->assertStringContainsString("map \"\$uri?\$arg_v\" \$static_cache {\n    default \"no-cache, max-age=0, must-revalidate\";\n    \"/js/theme-boot.js?", $map);
        $this->assertStringContainsString("\"/css/site.css?{$site}\" \"public, max-age=31536000, immutable\";", $map);
        $this->assertStringContainsString("\$static_edge {\n    default \"no-store\";", $map);
        $this->assertStringContainsString("\"/css/site.css?{$site}\" \"public, max-age=31536000\";", $map);
        $this->assertStringNotContainsString('courses.css', $map);

        // A changed file is a new address; the old one falls back to revalidating.
        File::put($this->web.'/css/site.css', 'body{color:red}');
        $this->assertStringNotContainsString($site, StaticVersions::nginxMap($this->web));
    }

    public function test_a_public_page_links_this_builds_hashes(): void
    {
        $web = (string) config('app.web_path');
        $page = (string) $this->get('/pricing')->assertOk()->getContent();

        $this->assertMatchesRegularExpression('#^/css/site\.css\?v=[0-9a-f]{12}$#', StaticVersions::url($web, '/css/site.css'));
        // The page's sheet: its family's (docs/css-split-plan.md, step 4), at its own version, or the whole site.css at its hash.
        $sheet = SiteCss::url($web, '/pricing', $page);
        $this->assertMatchesRegularExpression('#^/(site-css/info|css/site)\.css\?v=[0-9a-f]{12}$#', $sheet);
        $this->assertStringContainsString('<link rel="stylesheet" href="'.$sheet.'">', $page);
        $this->assertStringContainsString('<script src="'.StaticVersions::url($web, '/js/theme-boot.js').'"></script>', $page);
    }

    public function test_no_page_names_or_links_the_arcade_sheet_or_its_switch(): void
    {
        // One look since 2026-12-24 (docs/one-look-plan.md): nothing of the other is asked for, whatever the visitor stored.
        foreach (['/', '/pricing', '/help', '/songs', '/courses', '/tools', '/es'] as $path) {
            $page = (string) $this->withUnencryptedCookie('sa_theme', rawurlencode((string) json_encode(['skin' => 'game', 'gameMode' => 'dark', 'at' => 1])))->get($path)->assertOk()->getContent();
            $this->assertDoesNotMatchRegularExpression('#site-game|landing-game|app-game|game-toggle|game-css|site-css/toggle|vt323|bungee|stackapella-pixel|santa-hat-pixel#i', $page, $path);
            $this->assertDoesNotMatchRegularExpression('#>[^<]*\\b(?:game mode|arcade|press start|insert coin|stage select|high scores)\\b[^<]*<#i', $page, $path);
        }
    }

    public function test_the_layout_and_the_build_name_the_same_files(): void
    {
        $nginx = (string) file_get_contents(base_path('../.do/nginx.conf'));
        $docker = (string) file_get_contents(base_path('../.do/Dockerfile'));
        $layout = (string) file_get_contents(resource_path('views/public/layout.blade.php'));

        $this->assertStringContainsString('include /etc/nginx/static-versions.conf;', $nginx);
        $this->assertStringContainsString('add_header Cache-Control $static_cache always;', $nginx);
        $this->assertStringContainsString('StaticVersions::nginxMap("/app/web");\' > /etc/nginx/static-versions.conf', $docker);

        foreach (array_diff(StaticVersions::FILES, [CourseCss::WHOLE, SiteCss::WHOLE, StaticVersions::EARLY_PRESS]) as $file) {
            $this->assertStringContainsString("StaticVersions::url(\$web, '{$file}')", $layout);
        }
        // The early press, in every head of its own that a public page has, before there is a button.
        foreach (['public/layout', 'pages/landing', 'site/your-choir'] as $view) {
            $this->assertMatchesRegularExpression('#StaticVersions::EARLY_PRESS\).*</head>#s', (string) file_get_contents(resource_path('views/'.$view.'.blade.php')), $view);
        }
        // courses.css is the course sheet's fallback (CourseCss::url), and site.css the family sheets'
        // (SiteCss::url, which links it at StaticVersions' hash): the layout links what those pick.
        $this->assertStringContainsString('CourseCss::url($web, ', $layout);
        $this->assertStringContainsString('SiteCss::url($web, ', $layout);
    }
}
