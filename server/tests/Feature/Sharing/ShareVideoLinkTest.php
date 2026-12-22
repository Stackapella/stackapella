<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A share video's end card link opens the harmony's page counted as the video's (docs/plus-value-plan.md, feature 4). */
final class ShareVideoLinkTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_short_link_opens_the_page_with_the_videos_ref(): void
    {
        $this->get('/v/AbC123xyZ9')->assertRedirect('/h/AbC123xyZ9?ref=share-video');
        $this->assertContains('share-video', (array) config('counts.sources'));
    }
}
