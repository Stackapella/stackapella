<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * A director's set link and handout (SetPagesController, behind set_links): the picker of open songs and their parts; the
 * set's page in the director's order, each to its page counted as the handout's; the print view with a QR code a part;
 * Run this as a choir group on each; noindex and not cached; Spanish under /es; not found while off or for a code that
 * isn't a set.
 */
final class SetPagesTest extends TestCase
{
    use RefreshDatabase;

    /** The public site's host: the set pages are its pages, and the API is the app's. */
    private const SITE = 'https://stackapella.test';

    protected function setUp(): void
    {
        parent::setUp();
        // Silent Night and It Is Well, both open, synced from their real files.
        $folder = storage_path('framework/testing/set-pages-'.uniqid());
        File::ensureDirectoryExists($folder);
        File::copy(database_path('templates/silent-night.json'), $folder.'/silent-night.json');
        File::copy(database_path('templates/it-is-well.json'), $folder.'/it-is-well.json');
        config(['templates.folders' => [$folder], 'hosts.public_url' => 'https://stackapella.test', 'app.url' => 'https://app.stackapella.test', 'app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->artisan('app:templates:sync')->assertSuccessful();
        File::deleteDirectory($folder);
        Cache::forget('sets:songs');
    }

    private function on(): void
    {
        app(Flags::class)->set('set_links', 'on', null, 'test');
        app(Flags::class)->set('lang_es', 'on', null, 'test');
    }

    private function made(string $locale = 'en'): string
    {
        $made = $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'alto'], ['song' => 'it-is-well', 'part' => null]], 'locale' => $locale])->assertCreated();

        return (string) $made->json('data.code');
    }

    public function test_off_every_set_page_is_not_found(): void
    {
        $this->get(self::SITE.'/set')->assertNotFound();
        $this->get(self::SITE.'/set/Xk4pQ9tB')->assertNotFound();
        $this->get(self::SITE.'/set/Xk4pQ9tB/print')->assertNotFound();
    }

    public function test_the_picker_lists_the_open_songs_with_their_parts_and_ends_on_a_choir_group(): void
    {
        $this->on();

        $response = $this->get(self::SITE.'/set')->assertOk();
        $this->assertSame('noindex', $response->headers->get('X-Robots-Tag'));
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
        $html = (string) $response->getContent();
        $this->assertStringContainsString('<legend translate="no">Silent Night</legend>', $html);
        $this->assertStringContainsString('data-song="silent-night" data-part="alto"', $html);
        $this->assertStringContainsString('data-song="it-is-well" data-part=""', $html);
        $this->assertStringContainsString(e(__('site.sets.privacy')), $html);
        $this->assertStringContainsString('data-api="https://app.stackapella.test"', $html);
        $this->assertStringContainsString(e(__('site.sets.group_title')), $html);
        $this->assertStringContainsString('/groups?start=1&amp;from=set', $html);
        $this->assertStringContainsString('/js/public/set-picker.js', $html);

        // Spanish: its words, and the parts named as the Spanish site names them.
        $es = (string) $this->get(self::SITE.'/es/set')->assertOk()->getContent();
        $this->assertStringContainsString('Crea un enlace a las voces de tu coro', $es);
        $this->assertStringContainsString('data-locale="es"', $es);
        $this->assertStringContainsString('<span>Contralto</span>', $es);
    }

    public function test_a_set_lists_its_songs_in_order_each_counted_as_the_handouts_and_prints_a_code_a_part(): void
    {
        $this->on();
        $code = $this->made();

        $response = $this->get(self::SITE.'/set/'.$code)->assertOk();
        $this->assertSame('noindex', $response->headers->get('X-Robots-Tag'));
        $html = (string) $response->getContent();
        $alto = strpos($html, 'href="https://stackapella.test/songs/silent-night/alto?ref=handout"');
        $whole = strpos($html, 'href="https://stackapella.test/songs/it-is-well?ref=handout"');
        $this->assertNotFalse($alto);
        $this->assertNotFalse($whole);
        $this->assertLessThan($whole, $alto, 'the director\'s order');
        $this->assertStringContainsString(e(__('site.sets.learn_part', ['part' => 'alto'])), $html);
        $this->assertStringContainsString(e(__('site.sets.whole')), $html);
        $this->assertStringContainsString('href="/set/'.$code.'/print"', $html);
        $this->assertStringContainsString(e(__('site.sets.group_button')), $html);

        $print = (string) $this->get(self::SITE.'/set/'.$code.'/print')->assertOk()->getContent();
        $this->assertSame(2, substr_count($print, 'class="s-set-qr-svg"'), 'a code a part');
        $this->assertStringNotContainsString('<?xml', $print);
        $this->assertStringContainsString('<small>stackapella.test/songs/silent-night/alto</small>', $print);
        $this->assertStringContainsString(e(__('site.sets.end', ['link' => 'app.stackapella.test/groups'])), $print);
        $this->assertStringContainsString('href="/set/'.$code.'"', $print);

        // In Spanish: its pages under /es, the links to the Spanish part pages.
        $es = (string) $this->get(self::SITE.'/es/set/'.$code)->assertOk()->getContent();
        $this->assertStringContainsString('href="https://stackapella.test/es/songs/silent-night/alto?ref=handout"', $es);
        $this->assertStringContainsString('Aprende la voz de contralto', $es);
        $this->assertStringContainsString('href="/es/set/'.$code.'/print"', $es);
    }

    public function test_a_code_that_isnt_a_set_says_so_with_the_library(): void
    {
        $this->on();

        $response = $this->get(self::SITE.'/set/Zz9Zz9Zz')->assertNotFound();
        $this->assertSame('noindex', $response->headers->get('X-Robots-Tag'));
        $response->assertSee(__('site.sets.not_found_title'))->assertSee('href="/songs"', false);
    }
}
