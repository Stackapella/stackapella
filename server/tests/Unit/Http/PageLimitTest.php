<?php

declare(strict_types=1);

namespace Tests\Unit\Http;

use App\Support\Site\SitemapFetch;
use Tests\TestCase;

/**
 * The limit on one visitor's pages (.do/nginx.conf, 2026-12-31): who a visitor is, and what counts as a page. How nginx itself
 * answers is tried by .do/test-page-limits.sh, in a container.
 */
final class PageLimitTest extends TestCase
{
    private static function nginx(): string
    {
        return (string) file_get_contents(base_path('../.do/nginx.conf'));
    }

    public function test_an_address_is_believed_from_cloudflares_own_ranges_only(): void
    {
        $this->assertSame(1, preg_match('/geo \$http_do_connecting_ip \$through_cloudflare \{(.*?)\n    \}/s', self::nginx(), $geo));
        preg_match_all('/^\s+(\S+) 1;$/m', $geo[1], $ranges);
        $this->assertSame(config('proxies.cloudflare'), $ranges[1], 'nginx.conf and config/proxies.php name the same ranges');
    }

    public function test_the_sites_pages_count_and_nothing_else_does(): void
    {
        $this->assertSame(1, preg_match('/map "\$request_method \$host \$request_uri" \$page_asked \{(.*?)\n    \}/s', self::nginx(), $map));
        preg_match_all('/^\s+"~(.+)" 1;$/m', $map[1], $rules);
        $this->assertCount(2, $rules[1]);
        $counts = static fn (string $asked): bool => array_filter($rules[1], static fn (string $rule): bool => preg_match('#'.$rule.'#', $asked) === 1) !== [];

        foreach (['/', '/es', '/es/', '/?ref=x', '/songs', '/songs?x=1', '/es/songs/amazing-grace/alto', '/songs/amazing-grace/bass?version=us', '/help/timing', '/chords/major', '/pricing', '/fly-the-song'] as $path) {
            $this->assertTrue($counts("GET stackapella.com {$path}"), $path);
        }
        $this->assertTrue($counts('GET app.stackapella.com /fly-the-song?song=x'));
        foreach (['GET stackapella.com /api/templates', 'GET app.stackapella.com /', 'GET app.stackapella.com /sing', 'GET app.stackapella.com /api/worker/choir/claim', 'POST app.stackapella.com /api/worker/choir/claim', 'GET stackapella.com /up', 'GET stackapella.com /song-media/amazing-grace', 'GET stackapella.com /sitemap.xml', 'GET stackapella.com /robots.txt', 'GET stackapella.com /embed/h', 'GET stackapella.com /songsheet', 'GET other.example /songs'] as $asked) {
            $this->assertFalse($counts($asked), $asked);
        }
    }

    public function test_our_own_check_asks_for_fewer_pages_than_a_visitor_may(): void
    {
        $this->assertSame(1, preg_match('#zone=visitors:\S+ rate=(\d+)r/m;#', self::nginx(), $rate));
        $this->assertLessThan((int) $rate[1], 60_000 / SitemapFetch::DELAY);
    }

    public function test_both_groups_of_workers_together_are_what_the_instance_holds(): void
    {
        $fpm = (string) file_get_contents(base_path('../.do/php-fpm.conf'));
        preg_match_all('/^\[(\w+)\].*?^pm\.max_children = (\d+)$/ms', $fpm, $pools);
        $this->assertSame(['www' => '8', 'pages' => '4', 'health' => '2'], array_combine($pools[1], $pools[2]));
        foreach (['9000', '9001', '9002'] as $port) {
            $this->assertStringContainsString("127.0.0.1:{$port};", self::nginx());
        }
    }
}
