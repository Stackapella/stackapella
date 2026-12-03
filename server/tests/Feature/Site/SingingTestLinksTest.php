<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The singing test's page (/singing-test) is linked from the vocal range test and the guides to singing in tune and to
 * finding your voice type, one line each, only while the test is on for everyone, so no link ever leads to a closed page.
 */
final class SingingTestLinksTest extends TestCase
{
    use RefreshDatabase;

    private const PAGES = ['/tools/vocal-range-test', '/guides/singing-in-tune', '/guides/find-your-voice-type'];

    public function test_the_line_is_there_only_while_the_singing_test_is_on(): void
    {
        foreach (self::PAGES as $path) {
            $this->get($path)->assertOk()->assertDontSee('data-singing-test-line', false)->assertDontSee('href="/singing-test"', false);
        }

        app(Flags::class)->set('singing_test', 'on', null, 'test');
        foreach (self::PAGES as $path) {
            $this->get($path)->assertOk()->assertSee('data-singing-test-line', false)->assertSee('href="/singing-test"', false)
                ->assertSee(e((string) __('pages.guides.singing_test.link')), false);
        }
        $this->get('/guides/what-is-a-cappella')->assertOk()->assertDontSee('data-singing-test-line', false);
        $this->get('/singing-test')->assertOk();
    }

    public function test_the_spanish_pages_link_the_spanish_test_page(): void
    {
        app(Flags::class)->set('singing_test', 'on', null, 'test');

        foreach (['/es/tools/vocal-range-test', '/es/guides/singing-in-tune'] as $path) {
            $this->get($path)->assertOk()->assertSee('href="/es/singing-test"', false)
                ->assertSee('¿Quieres saber cuánto afinas?')->assertSee('Haz la prueba de canto');
        }
        $this->get('/es/singing-test')->assertOk();
    }
}
