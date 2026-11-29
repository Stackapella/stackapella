<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * For choir directors leads to one link for a concert's parts (docs/director-path-v2.md, fix 4) only while set_links
 * is on, and stands as before while the switch is off or not yet there.
 */
final class ForDirectorsSetLinkTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_concert_link_section_shows_only_while_set_links_is_on(): void
    {
        $title = e(__('site.for_directors.set.title'));

        $page = (string) $this->get('/for/choir-directors')->assertOk()->getContent();
        $this->assertStringNotContainsString($title, $page);
        $this->assertStringNotContainsString('/set?ref=for-choirs-set', $page);

        if (! array_key_exists('set_links', (array) config('flags'))) {
            config(['flags' => [...(array) config('flags'), 'set_links' => ['kind' => 'feature', 'values' => ['off', 'on']]]]);
        }
        $this->assertStringNotContainsString($title, (string) $this->get('/for/choir-directors')->getContent(), 'Off until it is turned on.');

        app(Flags::class)->set('set_links', 'on', null, 'test');
        $this->app->forgetScopedInstances();

        $on = (string) $this->get('/for/choir-directors')->assertOk()->getContent();
        $this->assertStringContainsString($title, $on);
        $this->assertStringContainsString('href="/set?ref=for-choirs-set"', $on);
        $this->assertLessThan(strpos($on, e(__('site.for_directors.nogroup.title'))), strpos($on, $title), 'Above "No group yet?".');
        $this->assertContains('for-choirs-set', (array) config('counts.sources'));
    }
}
