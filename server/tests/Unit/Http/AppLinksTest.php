<?php

declare(strict_types=1);

namespace Tests\Unit\Http;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Finder\Finder;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

/**
 * Every Hosts::appLink() in the server opens a page: one of the app's (web/js/router.js) or of the server's own. The app
 * sends an address it doesn't know Home, so a button in an email that goes nowhere looks as if it worked
 * ("Your data is ready" and "A new sign-in" did, until 2026-12-26).
 */
final class AppLinksTest extends TestCase
{
    /** Where the path comes in as a variable: the pages it's given are the site's own links into the app. */
    private const PASSED_ON = ['Support/Site/AppPrefetch.php', 'Support/Http/Hosts.php'];

    #[Test]
    public function every_link_into_the_app_opens_a_page_of_its_own(): void
    {
        $links = $this->links();
        $this->assertGreaterThan(25, count($links));

        foreach ($links as [$path, $file]) {
            $this->assertTrue($path === '/' || $this->opens($path), "{$file} links to {$path}, which no page answers: the app would open Home");
        }
    }

    #[Test]
    public function an_address_nothing_answers_is_told_from_one_that_is(): void
    {
        foreach (['/account/nothing', '/settings/nothing', '/nothing', '/calendar/nothing.ics'] as $path) {
            $this->assertFalse($this->opens($path), $path);
        }

        foreach (['/account/export', '/account/password', '/settings/plus', '/groups/x', '/calendar/tomorrow.ics', '/admin/sign-in'] as $path) {
            $this->assertTrue($this->opens($path), $path);
        }
    }

    /**
     * Each path given to appLink() as written, without its query; one that goes on with a variable ends in "x".
     *
     * @return list<array{string, string}>
     */
    private function links(): array
    {
        $links = [];

        foreach (Finder::create()->files()->name('*.php')->in(app_path())->contains('appLink(') as $file) {
            $name = str_replace(app_path().'/', '', $file->getPathname());
            preg_match_all('/appLink(\((?:[^()]++|(?1))*\))/', (string) file_get_contents($file->getPathname()), $calls);

            foreach ($calls[1] as $given) {
                preg_match_all('#\'(/[^\'?]*)(\?[^\']*)?\'#', $given, $paths);
                $this->assertTrue($paths[1] !== [] || in_array($name, self::PASSED_ON, true), "{$name}: appLink{$given} names no path this test can read");

                foreach ($paths[1] as $path) {
                    $links[] = [$path !== '/' && str_ends_with($path, '/') ? $path.'x' : $path, $name];
                }
            }
        }

        return $links;
    }

    private function opens(string $path): bool
    {
        return $this->inTheApp($path) || $this->onTheServer($path);
    }

    private function inTheApp(string $path): bool
    {
        $router = (string) file_get_contents(base_path('../web/js/router.js'));
        preg_match_all("#\\{ name: '([\\w-]+)', pattern: (/.+?/), keys:#", $router, $routes, PREG_SET_ORDER);
        $this->assertGreaterThan(40, count($routes), 'the app\'s routes are read');

        // An address kept for the emails, and the page it opens now.
        preg_match_all("#\\['(/account/[\\w-]+)', '(/[\\w/-]+)\\#[\\w-]+'\\]#", $router, $emailed);
        $path = array_combine($emailed[1], $emailed[2])[$path] ?? $path;

        foreach ($routes as [, $page, $pattern]) {
            if ($page !== 'projects' && preg_match($pattern, $path) === 1) {
                return true;
            }
        }

        return false;
    }

    /** A page of the server's: not the fallback, which is the app itself. */
    private function onTheServer(string $path): bool
    {
        try {
            return ! Route::getRoutes()->match(Request::create($path))->isFallback;
        } catch (HttpException) {
            return false;
        }
    }
}
