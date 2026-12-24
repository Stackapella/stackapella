<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Site\HomeCss;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The home page's stylesheets as they travel (App\Support\Site\HomeCss): its files' rules, in their order, without the comments. */
final class HomeCssTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_comments_and_blank_space_go(): void
    {
        $css = "/* why */\n.a { color: red; } /* it's red */\n\n@media (min-width: 9px) {\n    .b::before { content: '/* kept */'; }\n}\n";

        $this->assertSame(".a { color: red; }\n@media (min-width: 9px) {\n.b::before { content: '/* kept */'; }\n}", HomeCss::plain($css));
    }

    public function test_each_sheet_is_served_with_its_files_rules_in_order(): void
    {
        $web = (string) config('app.web_path');

        foreach (HomeCss::SHEETS as $name => $files) {
            $response = $this->get(HomeCss::url($web, $name))->assertOk();
            $css = (string) $response->getContent();
            $this->assertStringContainsString('text/css', (string) $response->headers->get('Content-Type'));
            $this->assertStringContainsString('max-age=31536000', (string) $response->headers->get('Cache-Control'));
            $this->assertSame(implode("\n", array_map(static fn (string $file): string => HomeCss::plain((string) file_get_contents($web.$file)), $files))."\n", $css);
            $this->assertStringNotContainsString('/*', $css);
            // Every rule is still there: as many braces as the files have outside their comments.
            $whole = (string) preg_replace('#/\*.*?\*/#s', '', implode('', array_map(static fn (string $file): string => (string) file_get_contents($web.$file), $files)));
            $this->assertSame([substr_count($whole, '{'), substr_count($whole, '}')], [substr_count($css, '{'), substr_count($css, '}')]);
        }

        // Another build's address is answered, and never kept.
        $this->assertStringContainsString('no-cache', (string) $this->get('/site-css/home.css?v=000000000000')->assertOk()->headers->get('Cache-Control'));
        $this->get('/site-css/nothing.css')->assertNotFound();
    }
}
