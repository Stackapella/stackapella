<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Http\Controllers\Public\SitePagesController;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\SingingTest\Scoring;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The singing test's page, /singing-test (SitePagesController::singingTest): not found while the test isn't on for
 * everyone, so its Take the test never leads nowhere; with it on, what the test is, its score's meaning, an example
 * result the test's own rule scored, Take the test into the app tagged singing-test-page, its structured data and its
 * sitemap entry; in Spanish at /es/singing-test.
 */
final class SingingTestPageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
    }

    public function test_the_page_is_not_found_until_the_test_is_on_for_everyone(): void
    {
        $this->get('/singing-test')->assertNotFound()->assertHeader('X-Robots-Tag', 'noindex');
        $this->assertStringNotContainsString('/singing-test<', (string) $this->get('/sitemap.xml')->getContent());
    }

    public function test_the_page_says_what_the_test_is_and_takes_you_to_it(): void
    {
        app(Flags::class)->set('singing_test', 'on', null, 'test');
        $html = (string) $this->get('/singing-test')->assertOk()->getContent();

        $this->assertStringContainsString('<title>Singing Test Online: Test Your Singing Free in 4 Minutes</title>', $html);
        $this->assertStringContainsString('<h1 id="page-h">The singing test</h1>', $html);
        $this->assertStringContainsString('/voice/test?ref=singing-test-page" class="btn-primary btn-lg" data-st-take>Take the test', $html);
        foreach (['Warm up', 'Find your note', 'Match a note', 'Sing it back', 'Hold it', 'Precise', 'Finding your notes', 'never recorded', 'Early version.', 'Free · about 4 minutes · in your browser', 'Five short parts, in this order.', 'Not scored', '45 points', 'Four minutes. One number.'] as $words) {
            $this->assertStringContainsString($words, $html, $words);
        }
        $this->assertStringContainsString('"@type":"WebApplication"', $html);
        $this->assertStringContainsString('/singing-test</loc>', (string) $this->get('/sitemap.xml')->getContent());
        // On production's two hosts the site's host serves only its own paths: this one is one (a split-host check found
        // it a 404 there, as HostsTest reads the sitemap with the switch off).
        $this->assertTrue(Str::is(Hosts::PUBLIC_PATHS, 'singing-test'), 'singing-test is missing from Hosts::PUBLIC_PATHS');
    }

    public function test_the_example_result_is_what_the_test_would_score(): void
    {
        app(Flags::class)->set('singing_test', 'on', null, 'test');
        $sample = SitePagesController::singingTestSample();

        $this->assertSame(Scoring::VERSION, 1, 'a new scoring version: look at the example again');
        $this->assertSame(['total' => 89, 'band' => 'inTune'], ['total' => $sample['total'], 'band' => $sample['band']]);
        $this->assertSame(['match' => 28, 'back' => 34, 'hold' => 14], $sample['cents']);
        $html = (string) $this->get('/singing-test')->assertOk()->getContent();
        $this->assertStringContainsString('<b>89</b> <span>out of 100</span>', $html);
        $this->assertStringContainsString('<p class="s-st-band">In tune</p>', $html);
        $this->assertStringContainsString('28 cents off on average', $html);
        $this->assertStringContainsString('wavered about 14 cents', $html);
        // Hillel's design: each part's points as a bar filled to its share, the example's band marked in the bands.
        $this->assertStringContainsString('style="width: 87.1%"', $html);
        $this->assertMatchesRegularExpression('#<div class="s-st-band-ex">\s*<dt>In tune <a href="\#example" class="s-st-ex">← the example</a></dt>#', $html);
    }

    public function test_it_reads_in_spanish_at_its_spanish_address(): void
    {
        app(Flags::class)->set('singing_test', 'on', null, 'test');
        app(Flags::class)->set('lang_es', 'on', null, 'test');
        $html = (string) $this->get('/es/singing-test')->assertOk()->getContent();

        $this->assertStringContainsString('<title>Test de canto online gratis: prueba tu voz en 4 minutos</title>', $html);
        $this->assertStringContainsString('<h1 id="page-h">La prueba de canto</h1>', $html);
        $this->assertStringContainsString('Hacer la prueba', $html);
        $this->assertStringContainsString('39,2', $html);
        // The parts' names are the app's own (AppWords), as the test names them in Spanish.
        foreach (['Calentamiento', 'Repite la melodía', 'Repite la melodía 40'] as $words) {
            $this->assertStringContainsString($words, $html, $words);
        }
    }
}
