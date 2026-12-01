<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * A flag that changes the site's words reaches every cached copy promptly (ai-voice, 2026-12-01: /pricing kept its
 * pre-switch words in a rare country and language's copy after choir_seats went on). The server answers with the new
 * words at once; each Vary copy may be kept fresh 5 minutes and shown stale 10 more, so none outlives a flip by more
 * than 15 minutes.
 */
final class FlagFlipCacheTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_country_and_language_copy_of_pricing_changes_with_the_flag_and_expires_within_fifteen_minutes(): void
    {
        $copies = [['CF-IPCountry' => 'US', 'Accept-Language' => 'en-US'], ['CF-IPCountry' => 'GB', 'Accept-Language' => 'en-GB'], ['CF-IPCountry' => 'IS', 'Accept-Language' => 'is']];
        $pointer = 'Running a choir? Choir plans from';

        foreach ($copies as $headers) {
            $page = $this->withHeaders($headers)->get('/pricing')->assertOk()->assertDontSee($pointer);
            $this->assertSame('CF-IPCountry, Accept-Language', $page->headers->get('Vary'));
            $this->assertSame('max-age=300, public, stale-while-revalidate=600', $page->headers->get('Cache-Control'));
        }

        app(Flags::class)->set('plus_teams', 'on', null, 'test');
        app(Flags::class)->set('choir_seats', 'on', null, 'test');

        // The very next request in each copy has the new words: nothing on the server keeps the old page.
        foreach ($copies as $headers) {
            $this->withHeaders($headers)->get('/pricing')->assertOk()->assertSee($pointer);
        }
    }
}
