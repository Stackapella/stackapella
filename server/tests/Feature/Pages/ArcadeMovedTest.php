<?php

declare(strict_types=1);

namespace Tests\Feature\Pages;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Support\Site\SitemapPaths;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Game mode is a look on the page you're on, never a page of its own (Hillel, 2026-11-30: "i notice enabling game mode taekes
 * me to an /arcade URL, i expect to stay on the same page"): the arcade home's old address goes to its language's home for
 * good, its query kept, and the home sends nobody anywhere, so turning game mode on (or a stored choice of it) only puts on
 * the home's own game dress.
 */
final class ArcadeMovedTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_old_address_goes_to_its_languages_home_for_good_its_query_kept(): void
    {
        $this->get('/arcade')->assertStatus(301)->assertRedirect('/');
        $this->get('/arcade?ref=reddit')->assertStatus(301)->assertRedirect('/?ref=reddit');
        $this->get('/es/arcade')->assertStatus(301)->assertRedirect('/es');
        $this->assertNotContains('/arcade', app(SitemapPaths::class)->all());
    }

    public function test_the_home_moves_nobody(): void
    {
        app(SyncOfficialTemplates::class)->handle();

        $home = (string) $this->get('/')->assertOk()->getContent();
        $this->assertStringContainsString('id="lnf"', $home);
        $this->assertStringNotContainsString('location.replace', $home);
        $this->assertDoesNotMatchRegularExpression('#href="[^"]*/arcade#', $home, 'no link to the old arcade home');
    }
}
