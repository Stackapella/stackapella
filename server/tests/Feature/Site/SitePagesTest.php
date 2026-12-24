<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Enums\TemplateAccess;
use App\Http\Controllers\Public\DocumentPagesController;
use App\Models\Flag;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Pages\MudeoArrival;
use App\Support\Site\HelpGuide;
use App\Support\Site\PathPages;
use App\Support\Site\Prose;
use App\Support\Site\SitePages;
use App\Support\Site\WhatsNew;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/**
 * The feature and "for" pages (docs/public-site-plan.md): each renders with its words, one h1 and
 * the site's frame; "Coming soon" follows the flags; every link on them goes somewhere real.
 */
final class SitePagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_no_page_shows_the_same_picture_twice(): void
    {
        // Hillel: "same image is shown twice". A page's own picture, its sections' and the cards it
        // shows (the first three) are each a different drawing.
        foreach (['features' => SitePages::FEATURES, 'for' => SitePages::FOR_PAGES] as $area => $slugs) {
            foreach ($slugs as $slug) {
                $page = SitePages::page($area, $slug);
                $shown = SitePages::picturesOf($page);
                $cards = $area === 'features'
                    ? SitePages::related($slug, shown: $shown)
                    : SitePages::unshown(SitePages::cards(array_values(array_filter((array) ($page['features'] ?? []), 'is_string'))), $shown);
                $all = [...$shown, ...array_column(array_slice($cards, 0, 3), 'pic')];
                $twice = array_keys(array_filter(array_count_values($all), static fn (int $n): bool => $n > 1));
                $this->assertSame([], $twice, "/{$area}/{$slug} shows the same picture twice: ".implode(', ', $twice));
            }
        }
    }

    public function test_a_title_carries_the_name_only_while_it_fits_what_search_results_show(): void
    {
        $this->assertSame('Learn a part | Stackapella', SitePages::title('Learn a part'));
        $this->assertSame('Stackapella pricing', SitePages::title('Stackapella pricing'));
        $long = 'Row, Row, Row Your Boat (round) harmony, part by part';
        $this->assertSame($long, SitePages::title($long));
        $this->assertLessThanOrEqual(SitePages::TITLE_FITS, mb_strlen(SitePages::title(str_repeat('a', 46))));
    }

    public function test_course_and_feature_pages_tell_search_what_they_are_and_where_they_sit(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        foreach (SitePages::courses() as $slug) {
            $html = (string) $this->get('/courses/'.$slug)->assertOk()->getContent();
            $this->assertStringContainsString('"@type":"Course"', $html, "/courses/{$slug}: a Course");
            $this->assertStringContainsString('"@type":"BreadcrumbList"', $html, "/courses/{$slug}: its trail");
            $this->assertStringContainsString('"item":"'.Hosts::publicUrl().'/courses/'.$slug.'"', $html, "/courses/{$slug}: the trail ends on the page");
        }
        foreach (SitePages::FEATURES as $slug) {
            $html = (string) $this->get('/features/'.$slug)->assertOk()->getContent();
            $this->assertStringContainsString('"@type":"BreadcrumbList"', $html, "/features/{$slug}: its trail");
        }
    }

    public function test_each_audience_page_links_the_courses_that_fit_it(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        foreach (SitePages::FOR as $slug) {
            $fit = array_intersect((array) Lang::get('site.for.pages.'.$slug.'.courses'), SitePages::courses());
            $this->assertNotEmpty($fit, "/for/{$slug}: has courses that fit");
            $html = (string) $this->get('/for/'.$slug)->assertOk()->getContent();
            foreach ($fit as $course) {
                $this->assertStringContainsString('href="/courses/'.$course.'"', $html, "/for/{$slug} links /courses/{$course}");
            }
        }
    }

    public function test_every_feature_and_for_page_renders_with_its_words(): void
    {
        foreach (SitePages::paths() as $path) {
            $page = $this->get($path)->assertOk();
            $html = (string) $page->getContent();

            $this->assertSame(1, substr_count($html, '<h1'), "{$path}: one h1");
            // Every page opens with the site's header; the free tools add their tool bar under it (Hillel, 2026-11-08).
            $page->assertSee('class="s-wrap s-top"', false)->assertSee('s-footer', false);
            $page->assertSee('<link rel="canonical" href="'.rtrim((string) config('app.url'), '/').$path.'">', false);
            $this->assertMatchesRegularExpression('/<title>[^<]*Stackapella[^<]*<\/title>/', $html, "{$path}: titled with the name");
            preg_match('/<title>([^<]*)<\/title>/', $html, $title);
            $this->assertLessThanOrEqual(SitePages::TITLE_FITS, mb_strlen(html_entity_decode($title[1] ?? '', ENT_QUOTES)), "{$path}: its title fits a search result");
            $this->assertStringNotContainsStringIgnoringCase('mudeo', self::withoutTheMaker($html), "{$path}: nothing about mudeo");
        }

        foreach ([...SitePages::FEATURES] as $slug) {
            $this->assertIsArray(Lang::get('site.features.pages.'.$slug.'.sections'), "{$slug}: its words");
            // A feature with its own designed page (site/features/<slug>) leads with its hero title instead.
            $words = (array) Lang::get('site.features.pages.'.$slug);
            $this->get('/features/'.$slug)->assertSee((string) ($words['hero_title'] ?? $words['headline']));
        }
        foreach (SitePages::FOR_PAGES as $who) {
            $this->get('/for/'.$who)->assertSee(PathPages::split((string) __('site.for.pages.'.$who.'.headline'))[1]);
        }

        $this->get('/features/teleport')->assertNotFound();
        $this->get('/for/nobody')->assertNotFound();
    }

    public function test_coming_soon_follows_the_flags_on_the_pages_and_the_cards(): void
    {
        $label = __('pages.nav.coming_soon');

        $this->get('/features/gallery')->assertSee($label)->assertSee(__('site.features.pages.gallery.soon'));
        $this->get('/features/studio')->assertDontSee($label);

        Flag::query()->create(['name' => 'gallery', 'value' => 'on']);
        $this->app->forgetScopedInstances();

        $this->get('/features/gallery')->assertDontSee(__('site.features.pages.gallery.soon'));
        $this->assertFalse(collect($this->get('/features')->viewData('cards'))->firstWhere('slug', 'gallery')['soon']);

        // Hum a tune needs both halves open.
        Flag::query()->create(['name' => 'ideas', 'value' => 'on']);
        $this->app->forgetScopedInstances();
        $this->assertTrue(SitePages::soon('your-tune'));
        app(Flags::class)->set('your_tune', 'on', null, 'Hum a tune opens');
        $this->assertFalse(SitePages::soon('your-tune'));
    }

    public function test_the_mixer_plays_where_hearing_it_helps(): void
    {
        $template = Template::factory()->create(['slug' => 'amazing-grace', 'title' => 'Amazing Grace']);
        $template->forceFill(['current_version_id' => TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => true])->id])->save();

        $this->get('/features/learn-a-part')->assertSee('class="s-mixer"', false)->assertSee('/js/public/mixer.js', false);
        $this->get('/features/course')->assertDontSee('class="s-mixer"', false)->assertDontSee('/js/public/mixer.js', false);
    }

    public function test_every_link_on_the_site_pages_goes_somewhere_real(): void
    {
        // Hundreds of pages from one address: this checks the links, not the page limiter.
        $this->withoutMiddleware(ThrottleRequests::class);
        $checked = [];
        foreach (['/', ...SitePages::paths()] as $path) {
            preg_match_all('/href="([^"#]+)"/', (string) $this->get($path)->getContent(), $matches);
            foreach (array_unique($matches[1]) as $href) {
                $host = parse_url($href, PHP_URL_HOST);
                // Another site's link (Hillel's own) isn't ours to answer.
                if (isset($checked[$href]) || str_starts_with($href, 'mailto:') || (is_string($host) && ! in_array($host, [Hosts::appHost(), Hosts::publicHost()], true))) {
                    continue;
                }
                $checked[$href] = true;
                $target = parse_url($href, PHP_URL_PATH) ?? '/';
                // A static file (the logo, the link picture) is served by nginx, not Laravel.
                if (is_file(dirname(base_path()).'/web'.$target)) {
                    continue;
                }
                // Links into the app are the app's pages, answered by its shell.
                $this->assertContains($this->get($href)->getStatusCode(), [200], "{$path} links to {$href} ({$target})");
            }
        }

        $this->assertGreaterThan(20, count($checked));
    }

    public function test_the_footer_links_our_networks_that_are_set_and_the_email(): void
    {
        config(['site.social' => ['x' => '', 'bluesky' => 'https://bsky.app/profile/stackapella.com']]);

        $this->get('/about')->assertOk()
            ->assertSee('href="https://bsky.app/profile/stackapella.com"', false)
            ->assertSee(__('pages.nav.social.bluesky'))
            ->assertDontSee(__('pages.nav.social.x'))
            ->assertSee('href="mailto:'.config('site.contact_email').'"', false)
            ->assertSee(__('pages.nav.groups.legal'));

        config(['site.social.x' => 'https://x.com/stackapella']);
        $this->get('/about')->assertSee('href="https://x.com/stackapella"', false)->assertSee(__('pages.nav.social.x'));
    }

    public function test_the_pages_write_the_installs_own_address_and_the_coaching_commission(): void
    {
        config(['site.contact_email' => 'hello@choir.example', 'coaching.commission_percent' => 12]);

        foreach (['/help', '/help/plus-and-billing', '/help/mic', '/for/coaches', '/about'] as $path) {
            $this->get($path)->assertOk()->assertDontSee('contact@stackapella.com')->assertDontSee(':email');
        }
        $this->get('/help')->assertSee('hello@choir.example');
        $this->get('/help/plus-and-billing')->assertSee('hello@choir.example');
        // /for/coaches no longer tells coaches what they'd earn: it's a plain write-to-us page until coaching is built (Hillel,
        // 2026-12-11: "Drop 'soon'"), so it shows the address and no placeholder, and no commission.
        $this->get('/for/coaches')->assertSee('hello@choir.example')->assertDontSee('12%')->assertDontSee(':commission');
    }

    public function test_about_tells_mudeos_story_only_to_mudeos_singers(): void
    {
        $everyone = (string) $this->get('/about')->assertOk()->assertSee(__('site.about.company'))->getContent();
        // Who made this names mudeo for everyone, as one of Hillel's three tries (Hillel, 2026-10-30);
        // the letter to mudeo's singers stays theirs alone.
        $this->assertStringContainsString(__('site.about.maker.steps.1.title'), $everyone);
        $this->assertStringNotContainsStringIgnoringCase('mudeo', self::withoutTheMaker($everyone));

        $this->get('/about?ref=mudeo')->assertOk()->assertSee(__('site.about.mudeo.heading'));
        $this->withUnencryptedCookie(MudeoArrival::COOKIE, '1')->get('/about')->assertSee(__('site.about.mudeo.heading'))
            ->assertHeader('Cache-Control', 'no-cache, private');
    }

    public function test_about_says_who_made_it_with_followed_links_and_videos_that_open_on_youtube(): void
    {
        $html = (string) $this->get('/about')->assertOk()
            ->assertSee(__('site.about.maker.heading'))
            ->assertSee('<a href="https://invoiceninja.com" rel="noopener" class="s-lk">Invoice Ninja</a>', false)
            ->assertSee('<a href="https://eventschedule.com" rel="noopener" class="s-lk">Event Schedule</a>', false)
            ->assertSee('href="https://www.youtube.com/watch?v=DIYLPU__dmk" target="_blank" rel="noopener" aria-label="Watch Music Maker Pro for the iPhone on YouTube, opens in a new tab"', false)
            ->assertSee('href="https://www.youtube.com/watch?v=QFmrgkIwAds" target="_blank" rel="noopener"', false)
            ->getContent();

        // Our own stills, lazy and sized; nothing from YouTube loads with the page.
        $this->assertSame(2, preg_match_all('/<img src="\/icons\/about\/[a-z-]+\.jpg" width="960" height="540" alt="" loading="lazy">/', $html));
        $this->assertDoesNotMatchRegularExpression('/<iframe|ytimg|youtube\.com\/embed|nofollow/i', $html);
        foreach (['music-maker-pro', 'mudeo-boring-show'] as $still) {
            $this->assertFileExists(dirname(base_path())."/web/icons/about/{$still}.jpg");
        }
    }

    /** A page without About's Who made this, which names mudeo for everyone (Hillel, 2026-10-30). */
    private static function withoutTheMaker(string $html): string
    {
        return (string) preg_replace('/<section class="s-wrap s-sec s-maker".*?<\/section>/s', '', $html);
    }

    public function test_the_press_kit_and_whats_new(): void
    {
        $founder = '<a class="s-lk" href="https://hillel.dev">Hillel Coren</a>';
        // About is Hillel's signed note: his name linked, the address linked inside its sentence.
        $this->get('/about')->assertSee('<p class="s-sig">'.$founder.'</p>', false)->assertSee('write to me at <a class="s-lk" href="mailto:contact@stackapella.com">contact@stackapella.com</a>.', false)
            ->assertDontSee(':founder')->assertDontSee(':email');
        $this->get('/press')->assertOk()->assertDontSee('Hillel')->assertSee('$4.99')->assertSee('$39.99')->assertDontSee(':founder')->assertSee('href="/icons/icon.svg"', false);
        $this->get('/press', ['CF-IPCountry' => 'GB'])->assertSee('£4.49');
        // The site's own pages first in the screenshots, each in light, dark and game mode.
        foreach (['landing', 'song-page', 'courses'] as $id) {
            foreach (['light', 'dark', 'game'] as $variant) {
                $this->get('/press')->assertSee('href="/icons/press/'.$id.'-'.$variant.'.png"', false);
            }
        }
        $this->assertFileExists(dirname(base_path()).'/web/icons/icon.svg');

        $entries = WhatsNew::entries();
        $this->assertNotSame([], $entries);
        $this->assertSame($entries, collect($entries)->sortByDesc('date')->values()->all());
        // Newest first, each linkable by its title, and no dates shown (Hillel: changes come in bursts).
        $this->get('/whats-new')->assertOk()->assertSee($entries[0]['title'])
            ->assertSee('id="'.Str::slug($entries[0]['title']).'"', false)
            ->assertDontSee('datetime=', false)->assertDontSee($entries[0]['day']);

        // In Spanish, each line from resources/whats-new/es.json, keyed by the English; a line it lacks stays English.
        app()->setLocale('es');
        $spanish = (array) json_decode((string) file_get_contents(dirname((string) config('content.whats_new')).'/es.json'), true);
        $this->assertNotSame([], $spanish);
        foreach (WhatsNew::entries() as $i => $entry) {
            $this->assertSame($spanish[$entries[$i]['title']] ?? $entries[$i]['title'], $entry['title']);
            $this->assertSame($spanish[$entries[$i]['body']] ?? $entries[$i]['body'], $entry['body']);
        }
        app()->setLocale('en');
    }

    public function test_guides_and_legal_pages_read_as_pages_in_the_sites_frame(): void
    {
        $this->get('/guides')->assertOk()->assertSee('href="/guides/how-to-sing-harmony"', false);

        $guide = $this->get('/guides/how-to-sing-harmony')->assertOk();
        // Its numbered headings are a path of steps, each number in a disc and not in the words.
        $guide->assertSee('class="s-prose"', false)->assertSee('class="s-wrap s-top"', false)
            ->assertSee('<h2 class="s-gstep" id="find-the-third"><span class="s-disc s-v1" aria-hidden="true">1</span><span>Find the third</span></h2>', false)
            ->assertSee('href="#find-the-third"', false)
            ->assertDontSee('1. Find the third');
        $this->assertSame(1, substr_count((string) $guide->getContent(), '<h1'));

        foreach (DocumentPagesController::LEGAL as $page) {
            if (! is_file(resource_path('legal/en/'.$page.'.md'))) {
                continue;
            }
            $legal = $this->get('/legal/'.$page)->assertOk();
            $legal->assertSee('class="s-prose"', false)->assertDontSee('<pre>', false);
            $this->assertSame(1, substr_count((string) $legal->getContent(), '<h1'), $page);
        }
        $this->get('/legal/terms')->assertSee(__('pages.legal.version', ['version' => 1]));
    }

    public function test_every_listed_help_page_and_guide_has_its_words_and_renders(): void
    {
        foreach (HelpGuide::slugs() as $slug) {
            $this->assertTrue(Lang::has('pages.help.pages.'.$slug.'.title'), "help.pages.{$slug} has no words.");
            $this->get('/help/'.$slug)->assertOk();
        }

        foreach (DocumentPagesController::GUIDES as $slug) {
            $this->assertFileExists(resource_path('guides/en/'.$slug.'.md'));
            $page = $this->get('/guides/'.$slug)->assertOk();
            $this->assertSame(1, substr_count((string) $page->getContent(), '<h1'), $slug);
        }
    }

    public function test_a_guides_song_plays_its_opening_line_whenever_it_is_open(): void
    {
        // Two guides sing Amazing Grace. Any open song plays for guests on a public page, bundled or not (Hillel's "Yes,
        // play for guests", 2026-11-08, which the coordinator extended to guides on 2026-11-10); a hidden one never does.
        $template = Template::factory()->create(['slug' => 'amazing-grace', 'title' => 'Amazing Grace', 'access' => TemplateAccess::Plus]);
        $version = TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => true]);
        $template->forceFill(['current_version_id' => $version->id])->save();
        $guides = array_values(array_filter(DocumentPagesController::guides(), static fn (string $slug): bool => str_contains((string) file_get_contents(resource_path('guides/en/'.$slug.'.md')), "\nsong: amazing-grace\n")));
        $this->assertNotSame([], $guides);

        foreach ($guides as $slug) {
            $page = $this->get('/guides/'.$slug)->assertOk();
            $this->assertSame('amazing-grace', $page->viewData('guide')['song']['slug'] ?? null);
            $this->assertNotNull($page->viewData('line'), "{$slug} plays its open song");
        }

        // A version never changes once published: the song goes back to waiting with a new one, not yet reviewed.
        $template->forceFill(['current_version_id' => TemplateVersion::factory()->create(['template_id' => $template->id, 'version' => 2, 'reviewed' => false])->id])->save();
        foreach ($guides as $slug) {
            $this->assertNull($this->get('/guides/'.$slug)->viewData('line'), "{$slug} plays a hidden song");
        }
    }

    public function test_a_plus_stored_songs_page_plays_its_opening_line_for_a_guest(): void
    {
        $template = Template::factory()->create(['slug' => 'amazing-grace', 'title' => 'Amazing Grace', 'access' => TemplateAccess::Plus]);
        $template->forceFill(['current_version_id' => TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => true])->id])->save();

        $page = $this->get('/songs/amazing-grace')->assertOk();
        $html = (string) $page->getContent();

        $this->assertSame(1, substr_count($html, '<h1'));
        // Every library song is free with an account (2026-11-07): none says Plus.
        $page->assertSee('data-learn', false)->assertSee('D4');
        // Free, and it says the account a guest will be asked for (frontend2's newcomer walk).
        $page->assertSee('<li class="s-sg-chip-free">'.__('pages.song.free_account').'</li>', false);
        // Not only the bundled songs: every open song plays on its page (Hillel, 2026-11-13: "it should be easy to hear the
        // song on the song page"), as its collection's page already played it. It replaces the clip-only rule of 2026-10-27.
        $this->assertStringContainsString('data-song', $html);
        $this->assertStringContainsString('"pitch"', $html);
        $this->assertStringContainsString('/js/public/mixer.js', $html);

        $this->get('/songs')->assertOk()->assertSee('href="/songs/amazing-grace"', false);
    }

    public function test_a_free_songs_page_plays_its_opening_line_and_charts_its_parts(): void
    {
        // A song page without a story here (the content's stories would replace its description and its More songs).
        config(['content.stories' => storage_path('framework/testing/no-stories')]);
        foreach (['amazing-grace' => 'Amazing Grace', 'happy-birthday' => 'Happy Birthday'] as $slug => $title) {
            $template = Template::factory()->create(['slug' => $slug, 'title' => $title, 'access' => TemplateAccess::Free]);
            $template->forceFill(['current_version_id' => TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => true])->id])->save();
        }

        $page = $this->get('/songs/amazing-grace')->assertOk();
        $html = (string) $page->getContent();

        $this->assertSame(1, substr_count($html, '<h1'));
        $page->assertSee(__('pages.song.free'))
            ->assertSee('data-song', false)
            ->assertSee('<script type="module" src="/js/public/mixer.js"></script>', false)
            ->assertSee('role="radiogroup"', false)
            // A live song's parts each link to their page, named by the link, and the tune's is the one to learn first.
            ->assertSee(__('pages.song.practise', ['part' => 'soprano']))
            ->assertSee(__('pages.song.learn_part', ['part' => 'soprano']))
            ->assertSee(__('pages.song.end_title', ['title' => 'Amazing Grace']))
            ->assertSee('href="/songs/happy-birthday"', false);
        $this->assertSame(4, substr_count($html, 'class="s-sg-how-row '));
        // The tune's part shows chosen from the start, and is (Hillel's design, 2026-11-16): one staff is yours, one choice is
        // checked, and Learn names that part (twice: the hero and the close).
        $this->assertSame(1, substr_count($html, 's-is-you'));
        $this->assertSame(1, preg_match('/aria-checked="true"[^>]*data-pick="soprano"/', $html));
        $this->assertSame(2, substr_count($html, __('pages.song.learn_part', ['part' => 'soprano'])));
        // Its opening line ends on a phrase's end, not part way through the song.
        $line = json_decode((string) preg_replace('/^.*<script type="application\/json" data-song>(.*?)<\/script>.*$/s', '$1', $html), true);
        $this->assertSame(24, (int) $line['beats']);
        $this->assertSame('soprano', $line['you'], 'Melody first.');
    }

    public function test_text_blocks_are_escaped_with_only_bold_made_bold(): void
    {
        $this->assertSame('a <strong>b</strong> &lt;script&gt;', Prose::inline('a **b** <script>')->toHtml());
        // A link to one of our own pages, and nothing else: another site, a protocol or a script stays words.
        $this->assertSame('try the <a href="/tools/drone" class="s-lk">drone tool</a> now', Prose::inline('try the [drone tool](/tools/drone) now')->toHtml());
        $this->assertSame('[x](https://example.com) [y](//evil.example) [z](javascript:alert(1))', Prose::inline('[x](https://example.com) [y](//evil.example) [z](javascript:alert(1))')->toHtml());
    }

    public function test_each_page_has_its_own_link_card_drawn_from_its_own_words(): void
    {
        foreach (SitePages::linkCards() as $card) {
            $this->assertFileExists(dirname(base_path()).'/web/icons/og/'.$card['key'].'.png', 'Run: cd server && python3 tool/link_cards.py');
        }

        $this->artisan('app:site:link-cards')->expectsOutputToContain('"key": "features-learn-a-part"')->assertSuccessful();

        $this->get('/features/learn-a-part')->assertSee('<meta property="og:image" content="'.url('/icons/og/features-learn-a-part.png').'">', false);
        $this->get('/')->assertSee('<meta property="og:image" content="'.url('/icons/og-landing.png').'">', false);
    }

    #[TestWith(['en', '/help/mic'])]
    #[TestWith(['es', '/es/help/mic'])]
    public function test_the_mic_help_page_says_exactly_what_the_apps_mic_dialog_says(string $language, string $path): void
    {
        $words = json_decode((string) file_get_contents(dirname(base_path())."/web/locales/{$language}.json"), true)['micHelp'];
        $page = (string) $this->get($path)->assertOk()->getContent();

        foreach ($words['steps'] as $device => $steps) {
            foreach ($steps as $step) {
                // The iPhone browsers' steps name the browser; the rest are word for word, a setting's
                // name in bold as the dialog marks it.
                $shown = (string) preg_replace('/\*\*(.+?)\*\*/', '<strong>$1</strong>', e($step));
                foreach (explode('{browser}', $shown) as $piece) {
                    $this->assertStringContainsString(trim($piece), $page, "micHelp.steps.{$device}");
                }
            }
        }
        foreach (['blocked', 'notFound', 'inUse', 'insecure', 'unsupported'] as $cause) {
            $this->assertStringContainsString(e($words['cause'][$cause]), $page, $cause);
        }
        $this->assertStringNotContainsString('{browser}', $page);
    }

    public function test_help_pages_fill_their_numbers_from_config(): void
    {
        foreach (HelpGuide::slugs() as $slug) {
            $this->get('/help/'.$slug)->assertOk()->assertDontSee(':price')->assertDontSee(':days');
        }

        $this->get('/help/plus-and-billing')->assertSee('$4.99')->assertSee('$39.99');
        $this->get('/help/plus-and-billing', ['CF-IPCountry' => 'GB'])->assertSee('£4.49');
    }

    public function test_the_sitemap_lists_every_site_page(): void
    {
        $xml = (string) $this->get('/sitemap.xml')->getContent();

        foreach (SitePages::paths() as $path) {
            $this->assertStringContainsString('<loc>'.rtrim((string) config('app.url'), '/').$path.'</loc>', $xml);
        }
    }

    public function test_a_course_has_a_page_only_once_its_words_are_written(): void
    {
        $this->assertCount(27, SitePages::COURSES);
        $written = array_values(array_filter(SitePages::COURSES, static fn (string $slug): bool => Lang::has('site.courses.pages.'.$slug.'.headline')));
        $this->assertContains(SitePages::courses(), [[], $written]);

        if (SitePages::courses() === []) {
            $this->get('/courses')->assertNotFound();
            $this->get('/courses/vibrato')->assertNotFound();
            $this->assertNotContains('/courses', SitePages::paths());
        }

        // Words for one: once the views are there too, it's in the sitemap and the link cards.
        app('translator')->addLines(['site.courses.pages.vibrato.headline' => 'Vibrato, freely'], 'en');
        if (view()->exists('site.course') && view()->exists('site.courses')) {
            $this->assertContains('vibrato', SitePages::courses());
            $this->assertContains('/courses/vibrato', SitePages::paths());
            $this->assertContains('courses-vibrato', array_column(SitePages::linkCards(), 'key'));
        } else {
            $this->assertSame([], SitePages::courses());
        }
        $this->get('/courses/not-a-course')->assertNotFound();
    }

    public function test_a_course_is_open_once_the_plus_courses_are_and_its_list_says_live(): void
    {
        $this->assertFalse(SitePages::courseOpen('vibrato'));

        app(Flags::class)->set('plus_courses', 'on', null, 'Opening the Plus courses');
        $live = collect((array) json_decode((string) file_get_contents(dirname(base_path()).'/web/course/plus/courses.json'), true)['courses'])->where('status', 'live')->map(fn (array $c): string => $c['slug'] ?? $c['id'])->values()->all();
        foreach (SitePages::COURSES as $slug) {
            // By its slug, or by its page's `app` (the catalogue's id) while the catalogue doesn't name the slug.
            $app = Lang::get('site.courses.pages.'.$slug.'.app');
            $this->assertSame(in_array($slug, $live, true) || (is_string($app) && in_array($app, $live, true)), SitePages::courseOpen($slug), $slug);
        }
    }

    public function test_how_it_works_is_its_own_page_once_its_view_is_there(): void
    {
        if (! SitePages::hasHowItWorks()) {
            // The landing agent's view and words come in their own landing.
            $this->get('/how-it-works')->assertNotFound();
            $this->assertNotContains('/how-it-works', SitePages::paths());

            return;
        }

        $page = $this->get('/how-it-works');
        $page->assertOk()->assertViewIs('site.how-it-works')->assertViewHas('hero');
        $this->assertSame(1, substr_count((string) $page->getContent(), '<h1'));
        $this->assertContains('/how-it-works', SitePages::paths());
    }

    public function test_a_course_outline_comes_from_the_courses_own_file(): void
    {
        $catalogue = collect((array) json_decode((string) file_get_contents(dirname(base_path()).'/web/course/plus/courses.json'), true)['courses']);
        $vibrato = $catalogue->first(fn (array $c): bool => ($c['slug'] ?? $c['id']) === 'vibrato');
        $file = (array) json_decode((string) file_get_contents(dirname(base_path()).'/web/course/plus/'.$vibrato['file']), true);

        $outline = SitePages::courseOutline('vibrato');
        $this->assertNotNull($outline);
        $this->assertCount(count($file['units']), $outline['units']);
        $this->assertSame($file['units'][0]['title']['en'], $outline['units'][0]['title']);
        $this->assertSame($file['units'][0]['lessons'][0]['title']['en'], $outline['units'][0]['lessons'][0]);
        $this->assertSame(array_sum(array_map(fn (array $u): int => count($u['lessons']), $file['units'])), $outline['lessons']);
        $this->assertSame($vibrato['minutes'] ?? null, $outline['minutes']);

        // No file yet, or no such course: nothing.
        $this->assertNull(SitePages::courseOutline('no-such-course'));
        $withoutFile = $catalogue->first(fn (array $c): bool => ! isset($c['file']));
        if ($withoutFile !== null) {
            $this->assertNull(SitePages::courseOutline($withoutFile['slug'] ?? $withoutFile['id']));
        }
    }

    public function test_the_free_courses_outline_comes_from_its_own_file(): void
    {
        $file = (array) json_decode((string) file_get_contents(dirname(base_path()).'/web/course/course.json'), true);

        $outline = SitePages::freeCourseOutline();
        $this->assertNotNull($outline);
        $this->assertCount(count($file['units']), $outline['units']);
        $this->assertSame(array_sum(array_map(fn (array $u): int => count($u['lessons']), $file['units'])), $outline['lessons']);
        $this->assertSame($file['units'][0]['lessons'][0]['title']['en'], $outline['units'][0]['lessons'][0]);
    }

    public function test_the_free_course_has_its_own_page_with_its_units_and_is_listed_first(): void
    {
        $outline = SitePages::freeCourseOutline();
        $this->assertNotNull($outline);
        $page = (array) Lang::get('site.features.pages.course');

        $response = $this->get('/features/course')->assertOk()
            ->assertSee((string) $page['hero_title'])
            ->assertSee('"@type":"FAQPage"', false);
        foreach ($outline['units'] as $unit) {
            $response->assertSee($unit['title'])->assertSee($unit['lessons'][0]);
        }

        $html = (string) $this->get('/courses')->assertOk()->getContent();
        $free = strpos($html, 'href="/features/course"');
        $this->assertNotFalse($free, 'the free course is on /courses');
        $this->assertLessThan(strpos($html, 'href="/courses/'), $free, 'and listed before the other courses');
        $this->assertStringContainsString(e(__('site.courses.index.start_title')), $html, 'the Start here card names it');
    }

    public function test_a_course_page_shows_its_units_from_its_file_how_it_listens_and_its_songs(): void
    {
        $outline = SitePages::courseOutline('vibrato');
        $this->assertNotNull($outline);
        $page = (array) Lang::get('site.courses.pages.vibrato');

        // Vibrato has its own designed page (site/courses/vibrato), with the same facts from the course.
        $response = $this->get('/courses/vibrato')->assertOk()
            ->assertSee((string) $page['titles']['units'])
            ->assertSee(__('pages.site.course_free'))
            ->assertSee((string) $page['measures'])
            ->assertSee((string) $page['scoring']['serious'])
            ->assertSee((string) $page['safety'][0])
            ->assertSee((string) $page['songs'][0][0]);
        foreach ($outline['units'] as $unit) {
            $response->assertSee($unit['title'])->assertSee($unit['lessons'][0]);
        }

        // Barbershop says what's built: its own chorus and original tags, never "classic tags".
        $this->get('/courses/barbershop')->assertOk()
            ->assertSee((string) Lang::get('site.courses.pages.barbershop.titles.inside'))
            ->assertSee('Down by the Old Mill Stream')
            ->assertDontSee('classic tags');
        // The history names the women's society, Sweet Adelines; the song "Sweet Adeline" isn't sung.
        $this->assertStringNotContainsString('Sweet Adeline', (string) json_encode(Lang::get('site.courses.pages.barbershop.songs')));
    }

    public function test_the_course_groups_follow_the_apps_catalogue_and_keep_every_course(): void
    {
        $catalogue = collect((array) json_decode((string) file_get_contents(dirname(base_path()).'/web/course/plus/courses.json'), true)['courses'])
            ->filter(fn (array $c): bool => isset($c['group']))->sortBy('order');
        $groups = SitePages::courseGroups();

        $this->assertSame(array_keys((array) Lang::get('site.courses.groups')), array_keys($groups));

        foreach ($groups as $key => $group) {
            $this->assertNotSame('', $group['name']);
            // A catalogue course without its own page yet isn't listed (it would be a link to a 404).
            $listed = $catalogue->where('group', $key)->map(fn (array $c): string => $c['slug'] ?? $c['id'])
                ->filter(fn (string $slug): bool => in_array($slug, SitePages::courses(), true))->values()->all();
            $this->assertSame($listed, array_slice($group['courses'], 0, count($listed)), $key);
        }

        // Every course with a page is in exactly one group.
        $all = array_merge(...array_values(array_column($groups, 'courses')));
        $this->assertSame(count($all), count(array_unique($all)));
        foreach (SitePages::COURSES as $slug) {
            $this->assertContains($slug, $all, $slug);
            $this->assertNotNull(SitePages::courseGroup($slug));
        }
    }

    public function test_a_few_courses_are_listed_along_their_paths(): void
    {
        // Your voice, then Harmony, then Styles, each by the catalogue's order; one it doesn't know goes last.
        $this->assertSame(
            ['breath-and-stamina', 'vibrato', 'counterpoint', 'barbershop', 'pop-and-country', 'not-a-course'],
            SitePages::inPathOrder(['pop-and-country', 'not-a-course', 'barbershop', 'vibrato', 'counterpoint', 'breath-and-stamina']),
        );
        $this->assertSame([], SitePages::inPathOrder([]));

        // A course page's related courses.
        $html = (string) $this->get('/courses/vibrato')->assertOk()->getContent();
        preg_match_all('#href="/courses/([a-z-]+)"#', (string) preg_replace('#^.*<ul class="cp-related">(.*?)</ul>.*$#s', '$1', $html), $links);
        $this->assertSame(SitePages::inPathOrder((array) Lang::get('site.courses.pages.vibrato.related')), $links[1]);
    }

    public function test_an_open_feature_reads_in_the_present_and_hum_a_tune_needs_no_ideas(): void
    {
        app('translator')->addLines([
            'site.features.pages.your-tune.now.summary' => 'Hum it, and see it as notes.',
            'site.features.pages.your-tune.now.lead' => 'Here now.',
        ], 'en');
        $sections = (array) Lang::get('site.features.pages.your-tune.sections');
        $first = (string) ($sections[0]['heading'] ?? '');

        // Coming: the coming words, whatever `now` says.
        app(Flags::class)->set('your_tune', 'off', null, 'Not yet');
        $this->assertNotSame('Here now.', SitePages::page('features', 'your-tune')['lead'] ?? null);

        // Open, with Ideas still off: the present words, and a section hidden by its heading.
        app(Flags::class)->set('your_tune', 'on', null, 'Hum a tune opens');
        $this->assertFalse(SitePages::soon('your-tune'));
        app('translator')->addLines(['site.features.pages.your-tune.now.sections.'.$first.'.hide' => true], 'en');
        $page = SitePages::page('features', 'your-tune');
        $this->assertSame('Here now.', $page['lead']);
        $this->assertNotContains($first, array_column($page['sections'], 'heading'));
        $this->assertSame('Hum it, and see it as notes.', SitePages::cards(['your-tune'])[0]['summary']);
    }
}
