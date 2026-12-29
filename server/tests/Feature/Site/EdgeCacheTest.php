<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Http\Controllers\Public\SongPagesController;
use App\Support\Admin\StaffDevice;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Cloudflare's edge keeps only what reads the same for everyone (SongPagesController::edgeHeaders): a page that a later
 * step makes private, as a language preview on an admin's device is, never carries the edge's header.
 */
final class EdgeCacheTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_language_preview_of_an_edge_page_is_never_kept_at_the_edge(): void
    {
        $this->assertNotNull($this->get('/songs')->assertOk()->headers->get('Cloudflare-CDN-Cache-Control'), 'an everyone page says the edge may keep it');

        $this->app->instance('env', 'production');
        $value = StaffDevice::previewCookie(request())->getValue();
        $preview = $this->withUnencryptedCookie(StaffDevice::PREVIEW_COOKIE, $value)->get('/es/songs')->assertOk();

        $this->assertStringContainsString('Preview: ES is off for everyone else', (string) $preview->getContent());
        $this->assertStringContainsString('no-store', (string) $preview->headers->get('Cache-Control'));
        $this->assertSame('no-store', $preview->headers->get('Cloudflare-CDN-Cache-Control'), "one admin's preview never kept for everyone");
        // And a page that already tells the edge no-store keeps saying so (the app's shell).
        $this->assertSame('no-store', $this->get('/sing')->headers->get('Cloudflare-CDN-Cache-Control'));
    }

    /** The cache in front of the app doesn't go by Vary (one copy for every language, 2026-12-29): a page that names a price may not be in it. */
    public function test_a_page_that_names_a_price_is_kept_by_no_cache_outside(): void
    {
        foreach (['/pricing', '/press', '/for', '/for/singers', '/compare', '/help/getting-started'] as $path) {
            $headers = $this->withHeader('CF-IPCountry', 'DE')->get($path)->assertOk()->headers;
            $this->assertSame('max-age=300, private', $headers->get('Cache-Control'), $path);
            $this->assertNull($headers->get('Cloudflare-CDN-Cache-Control'), $path);
            $this->assertSame('country', $headers->get(SongPagesController::KEPT_BY_COUNTRY), $path);
        }

        $this->assertStringContainsString('€', (string) $this->withHeader('CF-IPCountry', 'DE')->get('/pricing')->getContent());
        $this->assertStringNotContainsString('€3', (string) $this->withHeader('CF-IPCountry', 'US')->get('/pricing')->getContent());
    }
}
