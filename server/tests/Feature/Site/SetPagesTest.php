<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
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

    public function test_opened_from_a_part_page_the_picker_has_that_song_first_its_parts_ticked_and_a_share_for_the_director(): void
    {
        $this->on();

        $html = (string) $this->get(self::SITE.'/set?song=silent-night&ref=part-page-set')->assertOk()->getContent();
        $this->assertStringContainsString('<p class="s-lede">'.e(__('site.sets.lead_with_song', ['song' => 'Silent Night'])).'</p>', $html);
        $this->assertStringContainsString('Silent Night is in. Add any other songs you&#039;re rehearsing, or make the link now.', $html);
        // Share the one primary, Copy outlined (the UX review); the count says parts when only parts are ticked.
        $this->assertMatchesRegularExpression('#class="btn-secondary" data-set-copy#', $html);
        $this->assertMatchesRegularExpression('#class="btn-primary" data-set-share#', $html);
        $this->assertStringContainsString('data-parts-many=":count parts chosen"', $html);
        $this->assertStringContainsString(e(__('site.sets.share_text_more', ['song' => ':song', 'count' => ':count', 'link' => ':link'])), $html);
        // First in the list, every part ticked and the whole song not; another song untouched.
        $this->assertLessThan(strpos($html, '<legend translate="no">It Is Well'), strpos($html, '<legend translate="no">Silent Night</legend>'));
        $this->assertMatchesRegularExpression('#data-song="silent-night" data-part="alto" checked#', $html);
        $this->assertDoesNotMatchRegularExpression('#data-song="silent-night" data-part="" checked#', $html);
        $this->assertDoesNotMatchRegularExpression('#data-song="it-is-well" data-part="[a-z-]*" checked#', $html);
        // Share beside Copy, its message for the director.
        $this->assertStringContainsString('data-set-share', $html);
        $this->assertStringContainsString(e(__('site.sets.share_text_one', ['song' => ':song', 'link' => ':link'])), $html);
        $this->assertContains('page-set', (array) config('counts.share_surfaces'));

        // A song the picker doesn't offer, or none: the picker as ever.
        $plain = (string) $this->get(self::SITE.'/set?song=no-such-song')->assertOk()->getContent();
        $this->assertStringContainsString(e(__('site.sets.lead_picker')), $plain);
        $this->assertMatchesRegularExpression('#class="btn-primary" data-set-copy#', $plain);
        $this->assertStringNotContainsString(' checked', $plain);

        // Spanish.
        $es = (string) $this->get(self::SITE.'/es/set?song=silent-night')->assertOk()->getContent();
        $this->assertStringContainsString('Silent Night ya está. Añade otras canciones que ensayes o crea el enlace ahora.', $es);
        $this->assertStringContainsString('Compartir', $es);
    }

    public function test_run_this_as_a_choir_group_says_who_its_for_and_points_a_teacher_to_the_class_licence(): void
    {
        // Director path fix 14 (Hillel's decision 3): up front, 18 and over, and a class's way in, in the page's language.
        $this->on();

        $html = (string) $this->get(self::SITE.'/set')->assertOk()->getContent();
        $this->assertStringContainsString('<p class="s-set-group-who">'.e(__('site.sets.group_who')).' Teaching a class? <a href="/for/music-teachers" class="s-lk" data-set-class>See the class licence</a></p>', $html);
        $this->assertStringContainsString('For singers 18 and over.', (string) __('site.sets.group_who'));
        $this->assertSame(1, substr_count($html, '18 and over'), 'said once');

        $es = (string) $this->get(self::SITE.'/es/set')->assertOk()->getContent();
        $this->assertStringContainsString('Harás una cuenta gratis; tus cantantes harán la suya. Para cantantes de 18 años o más. ¿Das clase? <a href="/es/for/music-teachers" class="s-lk" data-set-class>Mira la licencia para clases</a>', $es);
    }

    public function test_a_set_lists_its_songs_in_order_each_counted_as_the_sets_and_prints_its_own_code_then_a_code_a_part(): void
    {
        $this->on();
        $code = $this->made();

        $response = $this->get(self::SITE.'/set/'.$code)->assertOk();
        $this->assertSame('noindex', $response->headers->get('X-Robots-Tag'));
        $html = (string) $response->getContent();
        // The page's links count as the set's (ref=set), the handout's as the handout's (director path fix 12).
        $alto = strpos($html, 'href="https://stackapella.test/songs/silent-night/alto?ref=set"');
        $whole = strpos($html, 'href="https://stackapella.test/songs/it-is-well?ref=set"');
        $this->assertNotFalse($alto);
        $this->assertNotFalse($whole);
        $this->assertLessThan($whole, $alto, 'the director\'s order');
        $this->assertStringContainsString(e(__('site.sets.learn_part', ['part' => 'alto'])), $html);
        $this->assertStringContainsString(e(__('site.sets.whole')), $html);
        $this->assertStringContainsString('href="/set/'.$code.'/print"', $html);
        $this->assertStringContainsString(e(__('site.sets.group_button')), $html);
        // Fix 3: from a set's page, the group starts with the set (its code to groups.create); the picker has none.
        $this->assertStringContainsString('/groups?start=1&amp;from=set&amp;set='.$code.'" class="btn-primary btn-lg" data-set-group', $html);

        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'set_opened')->sum('count'));

        $print = (string) $this->get(self::SITE.'/set/'.$code.'/print')->assertOk()->getContent();
        // The handout counts as set_print, never as an opening.
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'set_print')->sum('count'));
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'set_opened')->sum('count'));
        // Fix 12: the set's own code first, "All the parts: scan here", then a code a part, each part with its range.
        $this->assertSame(3, substr_count($print, 'class="s-set-qr-svg"'), 'the set\'s, then a code a part');
        $this->assertMatchesRegularExpression('#<div class="s-set-whole" data-set-whole>.*?<b>'.preg_quote(e(__('site.sets.all_parts')), '#').'</b>\s*<small>stackapella.test/set/'.$code.'</small>.*?<li class="s-set-code"#s', $print);
        $this->assertMatchesRegularExpression('#<span>Alto <i translate="no">[A-G][♯♭]?\d to [A-G][♯♭]?\d</i></span>#u', $print);
        $this->assertStringContainsString('<span>'.e(__('site.sets.whole')).'</span>', $print, 'a whole song has no range');
        $this->assertStringNotContainsString('<?xml', $print);
        $this->assertStringContainsString('<small>stackapella.test/songs/silent-night/alto</small>', $print);
        $this->assertStringContainsString(e(__('site.sets.end', ['link' => 'app.stackapella.test/groups'])), $print);
        $this->assertStringContainsString('href="/set/'.$code.'"', $print);

        // In Spanish: its pages under /es, the links to the Spanish part pages.
        $es = (string) $this->get(self::SITE.'/es/set/'.$code)->assertOk()->getContent();
        $this->assertStringContainsString('href="https://stackapella.test/es/songs/silent-night/alto?ref=set"', $es);
        $this->assertMatchesRegularExpression('#<span>Contralto <i translate="no">(Do|Re|Mi|Fa|Sol|La|Si)[♯♭]?\d a (Do|Re|Mi|Fa|Sol|La|Si)[♯♭]?\d</i></span>#u', (string) $this->get(self::SITE.'/es/set/'.$code.'/print')->assertOk()->getContent());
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
