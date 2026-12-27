<?php

declare(strict_types=1);

namespace Tests\Feature\Languages;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Mail\Account\ResetPassword;
use App\Mail\Account\VerifyEmailAddress;
use App\Models\Template;
use App\Models\User;
use App\Support\Admin\SecondFactor;
use App\Support\Admin\StaffDevice;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Languages\Dates;
use App\Support\Languages\Languages;
use App\Support\Languages\NoteNames;
use App\Support\Languages\SongWords;
use App\Support\Languages\TranslationMaps;
use App\Support\Legal\LegalText;
use App\Support\Pages\Carols;
use App\Support\Pages\Prices;
use App\Support\Pages\SongCredit;
use App\Support\Site\HelpGuide;
use App\Support\Site\SitemapPaths;
use App\Support\Templates\Catalogue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Mail;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

/**
 * Languages, slice 1 (docs/languages-plan.md; Hillel, 2026-11-11: Spanish first, then German): an account keeps its
 * language, and the app is told which languages are open to everyone, each behind its own switch.
 */
final class LanguagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_app_is_offered_english_and_each_language_switched_on(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.languages', ['en']);

        app(Flags::class)->set('lang_de', 'on', null, 'German checked');
        $this->getJson('/api/auth/config')->assertJsonPath('data.languages', ['en', 'de']);

        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $config = $this->getJson('/api/auth/config');
        $this->assertMatchesContract($config, 'auth.config', 200);
        $config->assertJsonPath('data.languages', ['en', 'es', 'de']);
    }

    public function test_an_account_keeps_any_of_the_three_even_before_its_switch_and_nothing_else(): void
    {
        $ada = User::factory()->create()->fresh() ?? throw new \RuntimeException('no user');
        $this->actingAs($ada);

        // Spanish is still off, but a person checking the draft can keep it.
        $this->patchJson('/api/account', ['locale' => 'es'])->assertOk()->assertJsonPath('data.locale', 'es');
        $this->assertSame('es', $ada->refresh()->preferredLocale());
        $this->patchJson('/api/account', ['locale' => 'de'])->assertOk()->assertJsonPath('data.locale', 'de');
        $this->patchJson('/api/account', ['locale' => 'fr'])->assertJsonValidationErrors('locale');
        $this->assertSame('de', $ada->refresh()->locale);
    }

    public function test_a_sentence_not_yet_in_the_language_is_the_english_one(): void
    {
        app()->setLocale('es');

        // Admin stays English (the courses lead's maps leave it out).
        $this->assertSame(__('admin.sign_out', [], 'en'), __('admin.sign_out'));
    }

    public function test_a_translation_stands_in_only_for_its_own_english_with_the_same_placeholders(): void
    {
        $english = ['body' => 'Learning tracks, please: :piece.', 'saved' => ['title' => 'The mic is silent', 'gone' => 'Changed English'], 'count' => 'One song|:count songs'];
        $map = ['Learning tracks, please: :piece.' => 'Pistas de estudio, por favor: :piece.', 'The mic is silent' => 'El micrófono no suena', 'Old English' => 'Viejo', 'One song|:count songs' => 'Una canción'];

        // The English it was made from, or nothing: a changed sentence, a lost placeholder or plural falls back to English.
        $this->assertSame(['body' => 'Pistas de estudio, por favor: :piece.', 'saved' => ['title' => 'El micrófono no suena', 'gone' => 'Changed English'], 'count' => 'One song|:count songs'], TranslationMaps::translate($english, $map));
        $this->assertFalse(TranslationMaps::fits('Hi :name', 'Hola'));

        // The same English meaning two things: one key may have its own, only while its English is the one named.
        $levels = ['tuner' => ['low' => 'Low'], 'warmups' => ['card' => ['low' => 'Low']]];
        $this->assertSame(['tuner' => ['low' => 'Baja'], 'warmups' => ['card' => ['low' => 'Grave']]], TranslationMaps::translate($levels, ['Low' => 'Baja', '@warmups.card.low:Low' => 'Grave']));
        $this->assertSame(['tuner' => ['low' => 'Baja'], 'warmups' => ['card' => ['low' => 'Baja']]], TranslationMaps::translate($levels, ['Low' => 'Baja', '@warmups.card.low:Lower' => 'Grave']));
        // A name the code reads (a drawing, a part's key, an anchor) stays English, even where the word is text elsewhere.
        $named = ['card' => ['title' => 'groups', 'pic' => 'groups', 'song' => 'About the song'], 'demo' => ['part' => 'alto', 'label' => 'alto'], 'links' => [['guide' => 'mic', 'at' => 'before-you-record']]];
        $this->assertSame(['card' => ['title' => 'grupos', 'pic' => 'groups', 'song' => 'Sobre la canción'], 'demo' => ['part' => 'alto', 'label' => 'contralto'], 'links' => [['guide' => 'mic', 'at' => 'before-you-record']]], TranslationMaps::translate($named, ['groups' => 'grupos', 'alto' => 'contralto', 'mic' => 'micro', 'before-you-record' => 'antes', 'About the song' => 'Sobre la canción']));

        // A list asked for whole keeps every item, the untranslated ones in English.
        $this->assertSame(['card' => ['tie' => 'Tie it', 'low' => 'Grave']], TranslationMaps::translate(['card' => ['tie' => 'Tie it', 'low' => 'Low']], ['@card.low:Low' => 'Grave']));
        $this->assertSame(['warmups.card.low', 'Low'], TranslationMaps::entry('@warmups.card.low:Low'));
        $this->assertSame([null, 'Note: hold it'], TranslationMaps::entry('Note: hold it'));
        $this->assertFalse(TranslationMaps::fits('Hi', '   '));
        $this->assertTrue(TranslationMaps::fits('At 10:30, :name', 'A las 10:30, :name'));
    }

    public function test_a_lesson_page_in_spanish_answers_in_spanish_with_english_addresses_and_its_links_kept_in_spanish(): void
    {
        $page = $this->get('/es/courses/harmony/find-your-voice')->assertOk()->assertHeader('Content-Language', 'es');
        $html = (string) $page->getContent();
        $this->assertStringContainsString('<html lang="es"', $html);
        $this->assertStringContainsString('Encuentra tu voz', $html);
        // The next page is in Spanish too; a page Spanish doesn't serve keeps its English address.
        $this->assertStringContainsString('/es/courses/harmony/steady-notes"', $html);
        $this->assertStringNotContainsString('/es/legal/', $html);
        $this->assertStringNotContainsString('href="/courses/harmony/steady-notes"', $html);

        // The English page is as it was, and the language stays English for it.
        $english = (string) $this->get('/courses/harmony/find-your-voice')->assertOk()->getContent();
        $this->assertStringContainsString('<html lang="en"', $english);
        $this->assertStringContainsString('Find your voice', $english);
        // No alternates while Spanish is off.
        $this->assertStringNotContainsString('hreflang', $english);
        $this->assertStringNotContainsString('/es/', (string) $this->get('/sitemap.xml')->getContent());

        // A page Spanish doesn't serve has no Spanish address.
        $this->get('/es/legal/terms')->assertNotFound();
    }

    public function test_a_song_page_and_its_spanish_pair_name_each_other_and_their_open_graph_locales(): void
    {
        // The Spanish parity pass (2026-11-13): hreflang both ways, one og:locale for the page's own language and the
        // other's as an alternate (it was on the landing, courses and tools only), and the Spanish title's pattern.
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        foreach (['/songs/amazing-grace' => ['en_US', 'es_ES'], '/es/songs/amazing-grace' => ['es_ES', 'en_US']] as $path => [$own, $other]) {
            $html = (string) $this->get($path)->assertOk()->getContent();
            $this->assertStringContainsString('hreflang="en" href="'.Hosts::publicUrl().'/songs/amazing-grace"', $html, $path);
            $this->assertStringContainsString('hreflang="es" href="'.Hosts::publicUrl().'/es/songs/amazing-grace"', $html, $path);
            $this->assertSame(1, substr_count($html, 'property="og:locale"'), $path);
            $this->assertStringContainsString('<meta property="og:locale" content="'.$own.'">', $html, $path);
            $this->assertStringContainsString('<meta property="og:locale:alternate" content="'.$other.'">', $html, $path);
        }
        $this->assertMatchesRegularExpression('#<title>Amazing Grace: voces(, letra y significado| y letra)?#u', (string) $this->get('/es/songs/amazing-grace')->getContent());
    }

    public function test_spanish_pages_open_with_their_switch_named_in_hreflang_and_the_sitemap(): void
    {
        // On the live site, Spanish pages answer only once Spanish is open.
        $this->app->instance('env', 'production');
        $this->get('/es/courses/harmony/find-your-voice')->assertNotFound();

        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $this->get('/es/courses/harmony/find-your-voice')->assertOk();

        foreach (['/courses/harmony/find-your-voice', '/es/courses/harmony/find-your-voice'] as $path) {
            $html = (string) $this->get($path)->getContent();
            $this->assertStringContainsString('hreflang="en" href="'.Hosts::publicUrl().'/courses/harmony/find-your-voice"', $html, $path);
            $this->assertStringContainsString('hreflang="es" href="'.Hosts::publicUrl().'/es/courses/harmony/find-your-voice"', $html, $path);
            $this->assertStringContainsString('hreflang="x-default" href="'.Hosts::publicUrl().'/courses/harmony/find-your-voice"', $html, $path);
        }
        // A page only in English (legal, by Hillel's decision) names no other language.
        $this->assertStringNotContainsString('rel="alternate" hreflang', (string) $this->get('/legal/terms')->getContent());

        $sitemap = (string) $this->get('/sitemap.xml')->getContent();
        $this->assertStringContainsString(Hosts::publicUrl().'/es/courses/harmony/find-your-voice</loc>', $sitemap);
        $this->assertStringNotContainsString('/es/legal/', $sitemap);
    }

    public function test_the_status_names_what_is_left_to_translate_and_what_is_stale(): void
    {
        // On a copy: the real map (the courses lead's) is put back as it was.
        $dir = lang_path('es');
        $made = ! is_dir($dir);
        File::ensureDirectoryExists($dir);
        $file = $dir.'/support.json';
        $kept = is_file($file) ? (string) file_get_contents($file) : null;
        try {
            File::put($file, (string) json_encode(['Learning tracks, please: :piece.' => 'Pistas de estudio, por favor: :piece.', 'An English sentence that was changed' => 'Vieja']));

            $this->artisan('app:languages:status', ['language' => 'es', '--list' => true])
                ->expectsOutputToContain('support: The mic is silent')
                ->doesntExpectOutputToContain('support: Learning tracks, please')
                ->expectsOutputToContain('stale.')
                ->assertSuccessful();

            // The map's sentence is used, through the translator, key by key.
            app('translator')->setLoaded([]);
            app()->setLocale('es');
            $this->assertSame('Pistas de estudio, por favor: X.', __('support.tracks.body', ['piece' => 'X']));
            $this->assertSame(__('support.saved.silent_mic.title', [], 'en'), __('support.saved.silent_mic.title'));
        } finally {
            if ($kept !== null) {
                File::put($file, $kept);
            } else {
                File::delete($file);
            }
            if ($made) {
                File::deleteDirectory($dir);
            }
            app('translator')->setLoaded([]);
        }

        $this->artisan('app:languages:status', ['language' => 'fr'])->assertFailed();
    }

    public function test_emails_go_in_the_accounts_language_and_a_newcomer_gets_the_browsers_open_one(): void
    {
        Mail::fake();
        $form = ['name' => 'Ana Ruiz', 'email' => 'ana@example.com', 'password' => 'a-fine-long-passphrase-42', 'birthMonth' => 5, 'birthYear' => 1990, 'elapsedMs' => 30000];

        // Spanish isn't open yet: a Spanish browser signs up in English.
        $this->withHeaders(['Accept-Language' => 'es-ES,es;q=0.9'])->postJson('/api/auth/register', $form)->assertStatus(202);
        $this->assertSame('en', User::query()->where('email', 'ana@example.com')->value('locale'));
        Mail::assertQueued(VerifyEmailAddress::class, static fn (VerifyEmailAddress $mail): bool => $mail->locale === 'en');

        // Open, the same browser's account is Spanish, and so is its email.
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        Mail::fake();
        $this->withHeaders(['Accept-Language' => 'es-ES,es;q=0.9'])->postJson('/api/auth/register', [...$form, 'email' => 'bo@example.com'])->assertStatus(202);
        $this->assertSame('es', User::query()->where('email', 'bo@example.com')->value('locale'));
        Mail::assertQueued(VerifyEmailAddress::class, static fn (VerifyEmailAddress $mail): bool => $mail->locale === 'es');

        // An account's own language wins over the browser's, and its reset link comes in it.
        $de = User::factory()->create(['email' => 'cy@example.com', 'locale' => 'de', 'email_verified_at' => now()]);
        Mail::fake();
        $this->withHeaders(['Accept-Language' => 'es'])->postJson('/api/auth/password/forgot', ['email' => 'cy@example.com'])->assertSuccessful();
        Mail::assertQueued(ResetPassword::class, static fn (ResetPassword $mail): bool => $mail->locale === 'de');
        $this->assertSame('de', $de->refresh()->locale);

        // A Spanish account's email reads Spanish where the map has it (lang/es/account.json).
        $spanish = (string) json_decode((string) file_get_contents(lang_path('es/account.json')), true)['Set a new Stackapella password'];
        app()->setLocale('es');
        $this->assertSame($spanish, (new ResetPassword('token', 'ana@example.com'))->envelope()->subject);
        app()->setLocale('en');
        $this->assertSame('Set a new Stackapella password', (new ResetPassword('token', 'ana@example.com'))->envelope()->subject);
    }

    public function test_every_translation_in_every_map_fits_its_english(): void
    {
        // A translation that drops a placeholder or a plural would never be shown: the drafts must fix it before landing.
        // An entry whose English has since changed (stale) is allowed: it's simply unused until re-translated.
        $checked = 0;
        foreach (File::directories(lang_path()) as $dir) {
            $language = basename($dir);
            if ($language === 'en') {
                continue;
            }
            $this->assertContains($language, Languages::ALL, "lang/{$language} isn't a language we have.");

            foreach (File::files($dir) as $file) {
                $this->assertSame('json', $file->getExtension(), "lang/{$language}/{$file->getFilename()}: translations are maps from the English, <group>.json.");
                $group = $file->getFilenameWithoutExtension();
                $this->assertFileExists(lang_path("en/{$group}.php"), "lang/{$language}/{$group}.json has no English group.");
                $map = json_decode((string) file_get_contents($file->getPathname()), true);
                $this->assertIsArray($map, "lang/{$language}/{$group}.json isn't a JSON map.");

                foreach ($map as $english => $translation) {
                    $this->assertIsString($translation, "lang/{$language}/{$group}.json: {$english}");
                    $this->assertTrue(TranslationMaps::fits(TranslationMaps::entry((string) $english)[1], $translation), "lang/{$language}/{$group}.json: \"{$translation}\" doesn't keep the placeholders or plural forms of \"{$english}\".");
                    $this->assertStringNotContainsString("\u{2014}", $translation, "lang/{$language}/{$group}.json: no em dashes.");
                    $checked++;
                }
            }
        }

        $this->assertGreaterThanOrEqual(0, $checked);
    }

    public function test_a_help_sections_anchor_is_its_english_headings_in_every_language_and_every_link_finds_its_section(): void
    {
        foreach (HelpGuide::slugs() as $slug) {
            if (! HelpGuide::written($slug)) {
                continue;
            }
            app()->setLocale('en');
            $english = array_column(HelpGuide::sections($slug), 'id');
            app()->setLocale('es');
            $this->assertSame($english, array_column(HelpGuide::sections($slug), 'id'), "help/{$slug}: the anchors are the English headings' in Spanish too");
        }
        app()->setLocale('en');

        // Every link to a section names one that's there (a missing one would only lead to its page).
        $links = [];
        $walk = static function (mixed $node) use (&$walk, &$links): void {
            if (is_array($node)) {
                if (is_string($node['guide'] ?? null) && is_string($node['at'] ?? null)) {
                    $links[] = [$node['guide'], $node['at']];
                }
                array_map($walk, $node);
            }
        };
        $walk((array) __('pages.help'));
        $this->assertNotSame([], $links);
        foreach ($links as [$guide, $at]) {
            $this->assertContains($at, array_column(HelpGuide::sections($guide), 'id'), "help: {$guide}#{$at}");
        }
    }

    public function test_a_guide_answers_in_spanish_only_once_its_spanish_file_is_written(): void
    {
        $written = collect(glob(resource_path('guides/es/*.md')) ?: [])->map(static fn (string $f): string => basename($f, '.md'))->first();
        $this->assertIsString($written);
        $page = (string) $this->get('/es/guides/'.$written)->assertOk()->getContent();
        $this->assertStringContainsString('<html lang="es"', $page);
        $this->assertStringNotContainsString('translatedFrom', $page);

        // A guide with no Spanish file has no Spanish address.
        File::ensureDirectoryExists(storage_path('framework/testing'));
        File::move(resource_path('guides/es/'.$written.'.md'), storage_path('framework/testing/'.$written.'.md'));
        try {
            $this->get('/es/guides/'.$written)->assertNotFound();
        } finally {
            File::move(storage_path('framework/testing/'.$written.'.md'), resource_path('guides/es/'.$written.'.md'));
        }
    }

    public function test_every_kind_of_spanish_page_answers_in_spanish(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        app(Flags::class)->set('compare_pages', 'on', null, 'In search');

        // Two of each kind the sitemap lists in Spanish: each answers, in Spanish, with no error.
        $paths = collect(app(SitemapPaths::class)->all())->filter(static fn (string $p): bool => str_starts_with($p, '/es/'))
            ->groupBy(static fn (string $p): string => explode('/', $p)[2] ?? '')->flatMap(static fn ($group) => $group->take(2))->values()->all();
        $this->assertGreaterThan(15, count($paths));

        $wrong = [];
        foreach ($paths as $path) {
            $response = $this->get($path);
            if ($response->getStatusCode() !== 200 || ! str_contains((string) $response->getContent(), '<html lang="es"')) {
                $wrong[] = $path.' '.$response->getStatusCode();
            }
        }
        $this->assertSame([], $wrong);
    }

    public function test_the_home_page_is_in_spanish_at_es_and_the_landing_names_it(): void
    {
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');

        $home = (string) $this->get('/es')->assertOk()->getContent();
        $this->assertStringContainsString('<html lang="es"', $home);
        $this->assertStringContainsString('hreflang="es" href="'.Hosts::publicUrl().'/es"', $home);
        // Its link to the Spanish pricing page stays Spanish.
        $this->assertStringContainsString('/es/pricing', $home);

        $this->assertStringContainsString(Hosts::publicUrl().'/es</loc>', (string) $this->get('/sitemap.xml')->getContent());
        $landing = (string) $this->get(Hosts::publicUrl().'/?landing=1')->getContent();
        $this->assertStringContainsString('hreflang="es" href="'.Hosts::publicUrl().'/es"', $landing);
    }

    public function test_an_admins_device_previews_spanish_before_it_opens_and_no_one_else_does(): void
    {
        $this->app->instance('env', 'production');
        $value = StaffDevice::previewCookie(request())->getValue();

        // Anyone else: not found, and never kept.
        $closed = $this->get('/es/courses/harmony/find-your-voice')->assertNotFound();
        $this->assertStringContainsString('no-store', (string) $closed->headers->get('Cache-Control'));
        // The staff cookie's plain "1" (anyone can set it) is no key to a preview.
        $this->withUnencryptedCookie(StaffDevice::PREVIEW_COOKIE, '1')->get('/es/courses/harmony/find-your-voice')->assertNotFound();

        // An admin's device: the page in Spanish, saying it's a preview, kept by nobody, named by no alternates.
        $page = $this->withUnencryptedCookie(StaffDevice::PREVIEW_COOKIE, $value)->get('/es/courses/harmony/find-your-voice')->assertOk();
        $html = (string) $page->getContent();
        $this->assertStringContainsString('<html lang="es"', $html);
        $this->assertStringContainsString('Preview: ES is off for everyone else', $html);
        $this->assertStringContainsString('no-store', (string) $page->headers->get('Cache-Control'));
        $this->assertStringNotContainsString('rel="alternate" hreflang', $html);
        // The header's language menu shows on the preview, for the admin to move between the two.
        $this->assertStringContainsString('data-lang-menu', $html);
        $this->assertStringNotContainsString('/es/', (string) $this->get('/sitemap.xml')->getContent());

        // Once it's open: no note, and the page is everyone's.
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $open = (string) $this->get('/es/courses/harmony/find-your-voice')->assertOk()->getContent();
        $this->assertStringNotContainsString('Preview:', $open);
    }

    public function test_passing_the_second_factor_gives_an_admins_device_the_preview(): void
    {
        $preview = static fn ($response): ?string => collect($response->headers->getCookies())->first(static fn ($c): bool => $c->getName() === StaffDevice::PREVIEW_COOKIE)?->getValue();
        $pass = function (User $user) use ($preview): ?string {
            $secret = app(SecondFactor::class)->newTotpSecret();
            app(SecondFactor::class)->enableTotp($user, $secret);
            $this->actingAs($user)->withSession($this->adminSession($user, secondFactorPassed: false));

            $value = $preview($this->post('/admin/second-factor/challenge/code', ['code' => app(Google2FA::class)->getCurrentOtp($secret)])->assertRedirect());
            // A queued cookie belongs to its own request (each a new process outside tests).
            Cookie::flushQueuedCookies();

            return $value;
        };

        // Given once, when the second factor passes (no admin request after it checks or mints one).
        $value = $pass(User::factory()->admin()->create());
        $this->assertNotNull($value);
        $this->assertTrue(StaffDevice::previews(Request::create('/', 'GET', [], [StaffDevice::PREVIEW_COOKIE => $value])));
        $this->assertNull($preview($this->getJson('/api/admin/flags')->assertOk()));

        // An editor passing it is staff (the counts leave the device out) but gets no preview.
        $this->assertNull($pass(User::factory()->editor()->create()));
    }

    public function test_a_preview_cookie_stops_at_its_expiry_and_when_an_admin_or_a_second_factor_is_removed(): void
    {
        $previews = static fn (string $value): bool => StaffDevice::previews(Request::create('/', 'GET', [], [StaffDevice::PREVIEW_COOKIE => $value]));
        $mint = static fn (): string => (string) StaffDevice::previewCookie(request())->getValue();
        $admin = User::factory()->admin()->create();
        $other = User::factory()->create();
        $other->forceFill(['is_admin' => true])->save();
        app(SecondFactor::class)->enableTotp($admin, app(SecondFactor::class)->newTotpSecret());
        app(SecondFactor::class)->enableTotp($other, app(SecondFactor::class)->newTotpSecret());

        // The server checks its own signed expiry: a copied value stops after thirty days, whatever the browser keeps.
        $value = $mint();
        $this->assertTrue($previews($value));
        $this->travel(31)->days();
        $this->assertFalse($previews($value));
        $this->travelBack();
        // Nor can the expiry be pushed out by hand, and the old fixed value (one for every admin, forever) is refused.
        [$expires, $signature] = explode('.', $mint());
        $this->assertFalse($previews(((int) $expires + 86400).'.'.$signature));
        $this->assertFalse($previews(hash_hmac('sha256', 'staff-preview', (string) config('app.key'))));

        // An admin removed: every device's cookie stops (the remaining admin gets a new one when they next pass the second factor).
        $value = $mint();
        $other->forceFill(['is_admin' => false])->save();
        $this->assertFalse($previews($value));
        // A second factor removed, or an admin suspended: the same.
        $value = $mint();
        $admin->secondFactor()->delete();
        $this->assertFalse($previews($value));
        $this->assertTrue($previews($mint()));
        $value = $mint();
        $admin->forceFill(['suspended_at' => now()])->save();
        $this->assertFalse($previews($value));
    }

    public function test_a_date_is_written_as_each_language_writes_it(): void
    {
        $twelfth = Carbon::parse('2027-01-06');
        $mixed = Carbon::parse('2026-11-03');
        foreach (['en' => ['6 January', '3 November 2026'], 'es' => ['6 de enero', '3 de noviembre de 2026'], 'de' => ['6. Januar', '3. November 2026']] as $language => [$dayMonth, $dayMonthYear]) {
            app()->setLocale($language);
            $this->assertSame([$dayMonth, $dayMonthYear], [Dates::dayMonth($twelfth), Dates::dayMonthYear($mixed)], $language);
        }
        // The Jewish songs page's countdown: "Hasta el domingo 14 de diciembre", "Primera noche: ..." (courses, 2026-11-12).
        $sunday = Carbon::parse('2025-12-14');
        foreach (['en' => 'Sunday 14 December', 'es' => 'domingo 14 de diciembre', 'de' => 'Sonntag, 14. Dezember'] as $language => $words) {
            app()->setLocale($language);
            $this->assertSame($words, Dates::weekdayDayMonth($sunday), $language);
        }
        app()->setLocale('en');
    }

    public function test_a_course_page_lists_its_units_and_lessons_in_the_pages_language(): void
    {
        // /es/courses/perfect-your-pitch showed "Land it" (courses, 2026-11-12): the outline read English only.
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');

        $this->get('/es/courses/perfect-your-pitch')->assertOk()->assertSee('Aterriza')->assertDontSee('Land it');
        $this->get('/courses/perfect-your-pitch')->assertOk()->assertSee('Land it')->assertDontSee('Aterriza');
    }

    public function test_a_spanish_song_page_opens_the_song_in_the_app_not_the_spanish_landing(): void
    {
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();
        // /es/songs/michael-row's "Learn this song" went to /es/?song=..., which is only ever the landing.
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $html = (string) $this->get('/es/songs/michael-row')->assertOk()->getContent();

        $this->assertMatchesRegularExpression('#/\?song=michael-row&amp;part=[a-z]+&amp;ref=song-page"#', $html);
        $this->assertStringNotContainsString('/es/?song=', $html);
        // Its other links still stay in Spanish.
        $this->assertStringContainsString('href="/es/songs"', $html);
    }

    public function test_the_site_names_keys_and_notes_as_each_language_does(): void
    {
        // Spanish names notes in fixed Do, as the app does: "Do mayor", not "C mayor" (frontend's Spanish walk).
        foreach (['en' => ['Eb', 'E♭4', 'Fm', 'C♯ major'], 'es' => ['Mi♭', 'Mi♭4', 'Fa menor', 'Do♯ mayor']] as $language => $names) {
            app()->setLocale($language);
            $this->assertSame($names, [NoteNames::name('Eb'), NoteNames::name('E♭4'), NoteNames::name('Fm'), Carols::meta(['key' => 'C#'])[0]], $language);
        }
        app()->setLocale('en');

        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $page = (string) $this->get('/es/songs/hymns')->assertOk()->getContent();
        $this->assertMatchesRegularExpression('/(Do|Re|Mi|Fa|Sol|La|Si)[♭♯]? mayor/u', $page);
        $this->assertDoesNotMatchRegularExpression('/\b[A-G][♭♯]? mayor/u', $page);
    }

    public function test_a_validation_message_names_its_field_in_the_language(): void
    {
        // "El campo password es obligatorio." (frontend's Spanish walk): the field's name is in Spanish too.
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $form = ['name' => 'Ana', 'email' => 'ana@example.com', 'birthMonth' => 5, 'birthYear' => 1990, 'elapsedMs' => 45000, 'nickname' => ''];

        $this->withHeaders(['Accept-Language' => 'es'])->postJson('/api/auth/register', $form)->assertStatus(422)
            ->assertJsonPath('errors.password.0', 'El campo contraseña es obligatorio.');
        $this->withHeaders(['Accept-Language' => 'en'])->postJson('/api/auth/register', $form)->assertStatus(422)
            ->assertJsonPath('errors.password.0', 'The password field is required.');
    }

    public function test_a_signed_in_persons_own_language_wins_over_the_menu_and_the_browser(): void
    {
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $long = str_repeat('a', 5000);
        $says = function (string $own, string $elsewhere) use ($long): string {
            $this->actingAs(User::factory()->create(['locale' => $own]));

            return (string) $this->withCredentials()->withUnencryptedCookie('sa_lang', $elsewhere)->withHeaders(['Accept-Language' => $elsewhere])
                ->patchJson('/api/account', ['name' => $long])->assertStatus(422)->json('errors.name.0');
        };

        $this->assertStringStartsWith('El campo', $says('es', 'en'));
        $this->assertStringStartsWith('The name', $says('en', 'es'));
    }

    public function test_the_spanish_landing_is_one_address_in_its_canonical_hreflang_links_and_the_sitemap(): void
    {
        // The switch-on rehearsal (2026-11-12): hreflang and the sitemap named /es, the page's canonical /es/.
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $landing = Hosts::publicUrl().'/es';

        foreach (['/es', '/es/'] as $path) {
            $html = (string) $this->get($path)->assertOk()->getContent();
            $this->assertStringContainsString('<link rel="canonical" href="'.$landing.'"', $html, $path);
            $this->assertStringContainsString('hreflang="es" href="'.$landing.'"', $html, $path);
        }
        $this->assertStringContainsString('<loc>'.$landing.'</loc>', (string) $this->get('/sitemap.xml')->getContent());
        $this->assertStringNotContainsString('href="/es/"', (string) $this->get('/es/songs')->getContent());
    }

    public function test_spanish_pages_name_parts_units_and_related_guides_in_spanish(): void
    {
        // A song page without a story here (the content's stories would replace its description and its More songs).
        config(['content.stories' => storage_path('framework/testing/no-stories')]);
        // The coordinator's native read of the Spanish site (2026-11-12): four places still read the English.
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');

        // A part as Spanish names it: "alto" reads as "high", so the alto is the contralto (the courses lead).
        $alto = (string) $this->get('/es/songs/amazing-grace/alto')->assertOk()->getContent();
        $this->assertStringContainsString('voz de contralto', $alto);
        $this->assertStringContainsString('<b class="pp-t">Bajo</b>', $alto);
        $this->assertStringNotContainsString('<b class="pp-t">Alto</b>', $alto);
        $this->assertStringContainsString('<b class="pp-t">Alto</b>', (string) $this->get('/songs/amazing-grace/alto')->getContent());

        // Its description under the title (the courses lead's map, by its English), and English on the English page.
        $english = (string) (((array) Template::query()->where('slug', 'amazing-grace')->firstOrFail()->currentVersion?->data)['description'] ?? '');
        $spanish = (array) json_decode((string) file_get_contents(resource_path('data/song_descriptions/es.json')), true);
        $this->assertArrayHasKey($english, $spanish);
        $this->get('/es/songs/amazing-grace')->assertOk()->assertSee($spanish[$english])->assertDontSee($english);
        $this->get('/songs/amazing-grace')->assertOk()->assertSee($english);

        // The landing's stages, and the guides a page points to, in Spanish.
        $this->get('/es')->assertOk()->assertSee('Armonía,')->assertSee('Las cuatro voces');
        $guides = (string) $this->get('/es/courses/ear-training')->assertOk()->getContent();
        $this->assertStringContainsString(e(app(LegalText::class)->read('singing-in-tune', 'es', 'guides')['title']), $guides);
        $this->assertStringNotContainsString(e(app(LegalText::class)->read('singing-in-tune', 'en', 'guides')['title']), $guides);
    }

    public function test_the_header_offers_each_open_language_for_the_same_page_and_remembers_only_the_choice(): void
    {
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();

        // Only English open: no languages; the pill is the look's own icon, its menu Appearance alone.
        $this->get('/songs/amazing-grace')->assertOk()->assertDontSee('data-lang-menu', false)
            ->assertSee('class="s-look" data-look-menu', false)->assertSee('aria-label="Language and appearance"', false)->assertSee('s-look-in-light', false);

        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $english = (string) $this->get('/songs/amazing-grace')->assertOk()->getContent();
        $this->assertStringContainsString('data-lang-menu', $english);
        $this->assertStringContainsString('href="'.Hosts::publicUrl().'/es/songs/amazing-grace" hreflang="es" lang="es" data-lang-choice="es"', $english);

        // On the Spanish page, its link to English stays English (a page in a language never rewrites it).
        $spanish = (string) $this->get('/es/songs/amazing-grace')->assertOk()->getContent();
        $this->assertStringContainsString('href="'.Hosts::publicUrl().'/songs/amazing-grace" hreflang="en" lang="en" data-lang-choice="en"', $spanish);
        $this->assertMatchesRegularExpression('/data-lang-choice="es"\s+aria-current="true"/', $spanish);
        // Open the app opens in Spanish too, and the languages and light and dark are one pill just before it (Hillel,
        // 2026-11-16: "combine the two buttons"), named in Spanish with its globe and code.
        $this->assertStringContainsString('lang=es', (string) str($spanish)->before('" class="btn-primary"')->afterLast('href="'));
        $look = (string) str($spanish)->after('class="s-wrap s-top"')->before('class="btn-primary"')->after('data-look-menu');
        $this->assertStringContainsString('</details>', $look);
        $this->assertStringContainsString('data-lang-menu', $look);
        $this->assertStringContainsString('data-look-mode="system"', $look);
        $this->assertStringContainsString('aria-label="Idioma y apariencia: Español"', $look);
        $this->assertStringContainsString('>ES</span>', $look);
        $this->assertStringNotContainsString('data-theme-toggle', $spanish);

        // A page with no Spanish twin offers the Spanish home.
        $this->assertStringContainsString('href="'.Hosts::publicUrl().'/es" hreflang="es"', (string) $this->get('/legal/terms')->getContent());

        // The choice is a newcomer's language for what the server writes them (a new account's emails), while it's open.
        $form = ['name' => 'Ana', 'email' => 'ana@example.com', 'password' => 'a-fine-long-passphrase-42', 'birthMonth' => 5, 'birthYear' => 1990, 'elapsedMs' => 45000, 'nickname' => ''];
        Mail::fake();
        $this->withCredentials()->withUnencryptedCookie('sa_lang', 'es')->withHeaders(['Accept-Language' => 'en'])->postJson('/api/auth/register', $form)->assertStatus(202);
        $this->assertSame('es', User::query()->where('email', 'ana@example.com')->value('locale'));
        app(Flags::class)->set('lang_es', 'off', null, 'Closed again');
        $this->withCredentials()->withUnencryptedCookie('sa_lang', 'es')->withHeaders(['Accept-Language' => 'en'])->postJson('/api/auth/register', [...$form, 'email' => 'bo@example.com'])->assertStatus(202);
        $this->assertSame('en', User::query()->where('email', 'bo@example.com')->value('locale'));
    }

    public function test_spanish_song_pages_name_notes_keys_genres_credits_and_rounds_in_spanish(): void
    {
        // The native read of the Spanish site (the courses lead, 2026-11-12): letter names, English chips and credits.
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');

        $song = (string) $this->get('/es/songs/amazing-grace')->assertOk()->getContent();
        // No Spanish story yet: its kind of song stays a chip (with a story, it's in the story's At a glance).
        $this->assertStringContainsString('<li class="pp-pill">Himno</li>', $song);
        $this->assertStringContainsString('himno popular estadounidense (1829)', $song);
        $this->assertStringContainsString('Aprende: soprano', $song);
        // Each part's range on its Find your part card, in Spanish note names.
        $this->assertMatchesRegularExpression('/class="sg-range"[^>]*>[^<]*Do\d/u', $song);
        $this->assertDoesNotMatchRegularExpression('/class="sg-range"[^>]*>[^<]*\bC\d/u', $song);

        $english = (string) $this->get('/songs/amazing-grace')->assertOk()->getContent();
        $this->assertMatchesRegularExpression('#<dt>Kind of song</dt><dd>[^<]*Hymn#u', $english);
        $this->assertStringContainsString('American folk hymn (1829)', $english);
        $this->assertStringContainsString('Learn the soprano part', $english);

        // The part page's key, and a round's note in the A to Z.
        $this->get('/es/songs/amazing-grace/alto')->assertOk()->assertSee('<dd translate="no">Sol</dd>', false);
        $this->get('/songs/amazing-grace/alto')->assertOk()->assertSee('<dd translate="no">G</dd>', false);
        $this->get('/es/songs')->assertOk()->assertSee('(canon)')->assertDontSee('(round)');

        // Prices as Spanish writes them; English keeps its own.
        app()->setLocale('es');
        $this->assertSame("3,33\u{A0}US$", Prices::format(333, 'usd'));
        app()->setLocale('en');
        $this->assertSame('$3.33', Prices::format(333, 'usd'));
    }

    public function test_every_open_songs_credits_have_a_spanish_line(): void
    {
        // Panis angelicus showed "Thomas Aquinas, the hymn..." on its Spanish page. English words can't be told from names
        // and titles by looking, so every credit shown has a line, and one with nothing to translate ("Charles Wesley
        // (1739)") stands as itself: somebody read it.
        app(SyncOfficialTemplates::class)->handle();
        $lines = (array) json_decode((string) file_get_contents(resource_path('data/song_credits/es.json')), true);
        $songs = Template::query()->with('currentVersion')->get()->filter(Catalogue::isOpen(...));
        $this->assertGreaterThan(100, $songs->count());

        app()->setLocale('es');
        $missing = [];
        foreach ($songs as $song) {
            $data = (array) $song->currentVersion?->data;
            foreach (['words', 'tune', 'arrangement'] as $kind) {
                $credit = $data['credits'][$kind] ?? null;
                if (! is_string($credit) || $credit === '') {
                    continue;
                }
                $credit = $kind === 'arrangement' ? trim((string) preg_replace('/\s*\(draft\)$/', '', $credit)) : $credit;
                if (! is_string($lines[$credit] ?? null)) {
                    $missing[] = "{$song->slug}, {$kind}: {$credit}";
                } elseif ($kind === 'arrangement') {
                    // The harmony line the page shows says it with that very line (SongCredit).
                    $this->assertStringContainsString($lines[$credit], (string) SongCredit::harmony($data));
                }
            }
        }
        app()->setLocale('en');

        $this->assertSame([], $missing, 'Credits with no line in resources/data/song_credits/es.json.');
    }

    public function test_a_song_has_its_own_title_in_spanish_and_the_catalogue_names_its_group_and_titles(): void
    {
        // Are You Sleeping is Frère Jacques in Spanish (the courses lead, for the coordinator), on every page that names it.
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');

        $this->get('/es/songs/are-you-sleeping')->assertOk()->assertSee('Frère Jacques')->assertSee('<title>', false);
        $this->get('/es/songs')->assertOk()->assertSee('Frère Jacques');
        $this->get('/songs/are-you-sleeping')->assertOk()->assertSee('Are You Sleeping');

        $songs = collect((array) $this->getJson('/api/templates')->assertOk()->json('data'))->keyBy('id');
        $this->assertSame(['es' => 'Frère Jacques'], $songs['are-you-sleeping']['titles'] ?? null);
        $this->assertSame('rounds', $songs['are-you-sleeping']['group'] ?? null);
        $this->assertSame('hymns', $songs['amazing-grace']['group'] ?? null);
    }

    public function test_the_catalogue_sends_a_songs_description_in_the_requests_language(): void
    {
        // The app's song sheet (and the Flutter apps) read the catalogue's description; on a Spanish visit, the /es song
        // page's own words (resources/data/song_descriptions/es.json), else the English.
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $english = (string) (Template::query()->where('slug', 'silent-night')->with('currentVersion')->firstOrFail()->currentVersion?->data['description'] ?? '');
        $spanish = (array) json_decode((string) file_get_contents(resource_path('data/song_descriptions/es.json')), true);
        $this->assertArrayHasKey($english, $spanish);

        $description = fn (array $headers): mixed => collect((array) $this->getJson('/api/templates', $headers)->assertOk()->json('data'))->keyBy('id')['silent-night']['description'] ?? null;
        $this->assertSame($spanish[$english], $description(['Accept-Language' => 'es']));
        $this->assertSame($english, $description(['Accept-Language' => 'en']));

        // A Spanish answer never revalidates against the English one.
        $etag = (string) $this->getJson('/api/templates', ['Accept-Language' => 'en'])->headers->get('ETag');
        $this->getJson('/api/templates', ['Accept-Language' => 'es', 'If-None-Match' => $etag])->assertOk();

        // A line its map doesn't have yet stays in English.
        $this->assertSame('Not in any map.', SongWords::description('Not in any map.'));
    }
}
