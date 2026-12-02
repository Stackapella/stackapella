<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Site\SitemapPaths;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * About AI voices is indexed while either feature it explains is live, and the sitemap lists it then (the sitemap check
 * found it linked from /ai-harmony-singing but missing on 2026-12-02).
 */
final class AiVoicesSitemapTest extends TestCase
{
    use RefreshDatabase;

    public function test_about_ai_voices_is_in_the_sitemap_only_while_a_feature_it_explains_is_on(): void
    {
        $this->assertNotContains('/about/ai-voices', app(SitemapPaths::class)->all());

        app(Flags::class)->set('own_choir', 'on', null, 'test');
        $this->assertContains('/about/ai-voices', app(SitemapPaths::class)->all());

    }
}
