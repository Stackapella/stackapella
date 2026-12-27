<?php

declare(strict_types=1);

use App\Exceptions\Refusal;
use App\Http\Controllers\Auth\ProviderController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\Internal\CorrectionsExportController;
use App\Http\Controllers\Internal\GrowthDataController;
use App\Http\Controllers\Ops\SecurityTxtController;
use App\Http\Controllers\PreviewLinkController;
use App\Http\Controllers\Public\CarolsPageController;
use App\Http\Controllers\Public\ChordPagesController;
use App\Http\Controllers\Public\CoachesPageController;
use App\Http\Controllers\Public\CoachPageController;
use App\Http\Controllers\Public\ComparePagesController;
use App\Http\Controllers\Public\CourseCssController;
use App\Http\Controllers\Public\CoursePagesController;
use App\Http\Controllers\Public\DocumentPagesController;
use App\Http\Controllers\Public\EmbedHarmonyController;
use App\Http\Controllers\Public\FeaturePagesController;
use App\Http\Controllers\Public\ForPagesController;
use App\Http\Controllers\Public\GalleryPagesController;
use App\Http\Controllers\Public\GamePagesController;
use App\Http\Controllers\Public\HarmonyPageController;
use App\Http\Controllers\Public\IndexNowKeyController;
use App\Http\Controllers\Public\InfoPagesController;
use App\Http\Controllers\Public\IntegrationPagesController;
use App\Http\Controllers\Public\LessonPagesController;
use App\Http\Controllers\Public\OEmbedController;
use App\Http\Controllers\Public\OpenSourcePagesController;
use App\Http\Controllers\Public\PublicDomainPageController;
use App\Http\Controllers\Public\ReferencePagesController;
use App\Http\Controllers\Public\SetPagesController;
use App\Http\Controllers\Public\ShareVideoLinkController;
use App\Http\Controllers\Public\SingTogetherPagesController;
use App\Http\Controllers\Public\SiteCssController;
use App\Http\Controllers\Public\SitemapController;
use App\Http\Controllers\Public\SitePagesController;
use App\Http\Controllers\Public\SongCollectionPageController;
use App\Http\Controllers\Public\SongMediaController;
use App\Http\Controllers\Public\SongPagesController;
use App\Http\Controllers\Public\SongPartPagesController;
use App\Http\Controllers\Public\TodayController;
use App\Http\Controllers\Public\ToolEmbedController;
use App\Http\Controllers\Public\ToolManifestController;
use App\Http\Controllers\Public\ToolPagesController;
use App\Http\Controllers\Public\VoiceCollectionPageController;
use App\Http\Controllers\Public\WarmupPagesController;
use App\Http\Controllers\UnsubscribeController;
use App\Http\Controllers\WebAppController;
use App\Http\Middleware\AuthenticateAiWorker;
use App\Http\Middleware\AuthenticateAppDevice;
use App\Http\Middleware\CheckAppVersion;
use App\Http\Middleware\CountForeignOrigins;
use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\EnsureAgeAnswered;
use App\Http\Middleware\EnsureBetaSinger;
use App\Http\Middleware\EnsureEditor;
use App\Http\Middleware\EnsureSameAccount;
use App\Http\Middleware\EnsureSecondFactor;
use App\Http\Middleware\EnsureSudo;
use App\Http\Middleware\FlySongSite;
use App\Http\Middleware\GrantBetaPass;
use App\Http\Middleware\HostRouting;
use App\Http\Middleware\NexusOnly;
use App\Http\Middleware\NoStore;
use App\Http\Middleware\PausedFeature;
use App\Http\Middleware\PreloadModules;
use App\Http\Middleware\PreventRequestForgery;
use App\Http\Middleware\ReadOnlyMode;
use App\Http\Middleware\RedirectToCanonicalHost;
use App\Http\Middleware\RenewRememberCookie;
use App\Http\Middleware\RequestLanguage;
use App\Http\Middleware\ResolveClientIp;
use App\Http\Middleware\Revalidate;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\SessionlessAnonymousReads;
use App\Http\Middleware\Shield;
use App\Http\Middleware\SignedInHint;
use App\Http\Middleware\Throttle;
use App\Http\Middleware\VisitorLanguage;
use App\Services\EventSchedule\EventScheduleError;
use App\Support\Accounts\BetaPass;
use App\Support\Admin\IntendedUrl;
use App\Support\Admin\StaffDevice;
use App\Support\Http\ApiError;
use App\Support\Languages\LanguageMenu;
use App\Support\Languages\SiteLanguages;
use App\Support\Pages\ChordPages;
use App\Support\Pages\LandingStage;
use App\Support\Pages\MudeoArrival;
use App\Support\Pages\SongCollections;
use App\Support\Pages\VoiceCollections;
use App\Support\Pages\YourChoirStage;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Contracts\Session\Middleware\AuthenticatesSessions;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\HandlePrecognitiveRequests;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery as LaravelPreventRequestForgery;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Illuminate\View\Middleware\ShareErrorsFromSession;
use Sentry\Laravel\Integration;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        using: function (): void {
            Route::get('/up', HealthController::class)->middleware('throttle:health')->name('health');
            Route::get('/up/scheduler', [HealthController::class, 'scheduler'])->middleware('throttle:health')->name('health.scheduler');
            // The growth data for app:pull-growth (docs/growth-data.md): a bearer token, no session.
            Route::get('/api/internal/growth', GrowthDataController::class)->middleware('throttle:growth-data')->name('internal.growth');
            Route::get('/api/internal/corrections', CorrectionsExportController::class)->middleware('throttle:corrections-export')->name('internal.corrections');
            // The AI voices worker (contract/api.md, "The AI voices worker"): its bearer token, no session; limited first.
            Route::prefix('api/worker/ai')->name('worker.ai.')->middleware(['throttle:ai-worker', AuthenticateAiWorker::class, ReadOnlyMode::class, NoStore::class, SubstituteBindings::class])->group(base_path('routes/worker.php'));
            Route::prefix('api/worker/choir')->name('worker.choir.')->middleware(['throttle:ai-worker', AuthenticateAiWorker::class.':choir', ReadOnlyMode::class, NoStore::class, SubstituteBindings::class])->group(base_path('routes/worker-choir.php'));
            Route::get('/.well-known/security.txt', SecurityTxtController::class)->middleware('throttle:public-pages')->name('security.txt');

            Route::middleware('web')->group(base_path('routes/web.php'));

            Route::group([], base_path('routes/uploads.php'));

            Route::middleware('api')->prefix('api')->group(base_path('routes/api.php'));

            // The public pages: no session and no cookies, so a visit leaves nothing behind and the
            // page can be cached (contract/api.md, "Public pages").
            Route::get('/h/{harmony}', HarmonyPageController::class)->middleware(['throttle:public-pages', VisitorLanguage::class])->name('harmony.page');
            // A share video's end card: a short link to type, counted as the video's when it opens the page.
            Route::get('/v/{harmony}', ShareVideoLinkController::class)->where('harmony', '[A-Za-z0-9_-]{4,40}')->middleware('throttle:public-pages')->name('share-video.link');
            Route::get('/coaches', CoachesPageController::class)->middleware('throttle:public-pages')->name('coaches.page');
            Route::get('/coach/{handle}', CoachPageController::class)->where('handle', '[a-z][a-z0-9_]{2,19}')->middleware('throttle:public-pages')->name('coach.page');
            // Songs, guides and legal pages for search, and the sitemap (no session; cacheable).
            // The day's part (TodayController): a fixed link to something new each day.
            Route::get('/today', TodayController::class)->middleware(['nexus', 'throttle:public-pages'])->name('today.page');
            Route::get('/songs', [SongPagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('songs.index');
            // The songs in the public domain, and the songs that will be (App\Support\Pages\PublicDomain), before a song's own address.
            Route::get('/songs/public-domain', PublicDomainPageController::class)->middleware(['nexus', 'throttle:public-pages'])->name('songs.public-domain');
            // The Christmas carols page (App\Support\Pages\Carols), before a song's own address.
            Route::get('/songs/christmas-carols', CarolsPageController::class)->middleware(['nexus', 'throttle:public-pages'])->name('songs.carols');
            // The collections by voice (App\Support\Pages\VoiceCollections: alto parts), before a song's own address too.
            Route::get('/songs/{voice}', VoiceCollectionPageController::class)->whereIn('voice', VoiceCollections::slugs())->middleware(['nexus', 'throttle:public-pages'])->name('songs.voice');
            // The song collections (App\Support\Pages\SongCollections: hymns), before a song's own address too.
            Route::get('/songs/{collection}', SongCollectionPageController::class)->whereIn('collection', SongCollections::slugs())->middleware(['nexus', 'throttle:public-pages'])->name('songs.collection');
            Route::get('/songs/{slug}', [SongPagesController::class, 'show'])->where('slug', '[a-z0-9-]{1,80}')->middleware(['nexus', 'throttle:public-pages'])->name('songs.page');
            // A song's chords for guitar and ukulele (App\Support\Pages\ChordPages), before its parts: no part is named chords.
            Route::get('/songs/{slug}/'.ChordPages::SLUG, [ChordPagesController::class, 'show'])->where('slug', '[a-z0-9-]{1,80}')->middleware(['nexus', 'throttle:public-pages'])->name('songs.chords');
            // Each part of a song (docs/seo-growth-plan.md): live, reviewed, public-domain songs only.
            Route::get('/songs/{slug}/{part}', [SongPartPagesController::class, 'show'])->where(['slug' => '[a-z0-9-]{1,80}', 'part' => '[a-z0-9-]{1,40}'])->middleware(['nexus', 'throttle:public-pages'])->name('songs.part');
            Route::get('/guides/{slug}', [DocumentPagesController::class, 'guide'])->where('slug', '[a-z0-9-]{1,80}')->middleware(['nexus', 'throttle:public-pages'])->name('guides.page');
            Route::get('/legal/{page}', [DocumentPagesController::class, 'legal'])->where('page', '[a-z0-9-]{1,80}')->middleware('throttle:public-pages')->name('legal.page');
            // The gallery's public pages (N1, behind its flag).
            Route::get('/@{handle}', [GalleryPagesController::class, 'profile'])->where('handle', '[A-Za-z][A-Za-z0-9_]{2,19}')->middleware('throttle:public-pages')->name('profile.page');
            Route::get('/explore', [GalleryPagesController::class, 'explore'])->middleware('throttle:public-pages')->name('explore.page');
            Route::get('/ideas/{idea}', [SingTogetherPagesController::class, 'idea'])->where('idea', '[A-Za-z0-9]{12}')->middleware('throttle:public-pages')->name('idea.page');
            Route::get('/choirs/{song}', [SingTogetherPagesController::class, 'choir'])->where('song', '[a-z0-9-]{1,80}')->middleware('throttle:public-pages')->name('choir.page');
            // The landing (at / for a first-time visitor, from the app shell), pricing and help.
            // What it does and who it's for (docs/public-site-plan.md).
            Route::get('/features', [FeaturePagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('features.index');
            Route::get('/features/{slug}', [FeaturePagesController::class, 'show'])->where('slug', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name('features.page');
            Route::get('/compare', [ComparePagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('compare.index');
            Route::get('/compare/{slug}', [ComparePagesController::class, 'show'])->where('slug', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name('compare.page');
            // The singing test's page (SitePagesController::singingTest): not found while the test isn't on for everyone.
            Route::get('/singing-test', [SitePagesController::class, 'singingTest'])->middleware(['nexus', 'throttle:public-pages'])->name('singing-test.page');
            // Fly the Song's page (GamePagesController): not found while fly_song isn't on for everyone. /fly-the-song on the site's
            // own host, where the first address goes on to it; elsewhere that's the game (FlySongSite).
            Route::get('/fly-the-song', [GamePagesController::class, 'flyTheSong'])->middleware([FlySongSite::class, 'nexus', 'throttle:public-pages'])->name('games.fly.site');
            Route::get('/games/fly-the-song', [GamePagesController::class, 'flyTheSong'])->middleware(['nexus', 'throttle:public-pages'])->name('games.fly');
            Route::get('/about', [SitePagesController::class, 'about'])->middleware(['nexus', 'throttle:public-pages'])->name('about.page');
            // About AI voices (docs/ai-voices-build-plan.md): unlisted, noindex until ai_voices is on.
            Route::get('/about/ai-voices', [SitePagesController::class, 'aiVoices'])->middleware(['nexus', 'throttle:public-pages'])->name('ai-voices.page');
            // Hear yourself as a choir (docs/ai-voices-build-plan.md, phase 3): not found until own_choir is on. The AI
            // landing (YourChoirStage::SLUGS: /ai-harmony-singing, /es/armonias-con-ia; Hillel, 2026-11-23: the home says nothing of AI); its first address, /your-choir,
            // moved there for good, a shared link's ?ref= kept.
            Route::get('/'.YourChoirStage::SLUGS['en'], [SitePagesController::class, 'yourChoir'])->middleware(['nexus', 'throttle:public-pages'])->name('ai-landing.page');
            // The choir gallery's page (docs/choir-gallery-plan.md, 2): not found while choir_gallery is off.
            Route::get('/'.YourChoirStage::GALLERY['en'], [SitePagesController::class, 'choirGallery'])->middleware(['nexus', 'throttle:public-pages'])->name('ai-gallery.page');
            // A director's set link and handout (SetPagesController): not found while set_links is off; noindex.
            Route::get('/set', [SetPagesController::class, 'picker'])->middleware(['nexus', 'throttle:public-pages'])->name('sets.picker');
            Route::get('/set/{code}', [SetPagesController::class, 'show'])->where('code', '[A-Za-z0-9]{8}')->middleware(['nexus', 'throttle:public-pages'])->name('sets.page');
            Route::get('/set/{code}/print', [SetPagesController::class, 'print'])->where('code', '[A-Za-z0-9]{8}')->middleware(['nexus', 'throttle:public-pages'])->name('sets.print');
            Route::get('/your-choir', [SitePagesController::class, 'yourChoirMoved'])->middleware(['nexus', 'throttle:public-pages'])->name('your-choir.moved');
            Route::get('/ai-singing', [SitePagesController::class, 'yourChoirMoved'])->middleware(['nexus', 'throttle:public-pages'])->name('ai-singing.moved');
            // The arcade home's old address: game mode is a look on the page you're on, never a page of its own (Hillel,
            // 2026-11-30), so /arcade (and /es/arcade) goes to the home for good, its query kept.
            Route::get('/arcade', [InfoPagesController::class, 'arcadeMoved'])->middleware(['nexus', 'throttle:public-pages'])->name('arcade.moved');
            Route::get('/how-it-works', [SitePagesController::class, 'howItWorks'])->middleware(['nexus', 'throttle:public-pages'])->name('how.page');
            Route::get('/press', [SitePagesController::class, 'press'])->middleware(['nexus', 'throttle:public-pages'])->name('press.page');
            // Open source (docs/open-source-plan.md, 5.2 and 5.3): there only with the open_source flag on.
            Route::get('/open-source', [OpenSourcePagesController::class, 'openSource'])->middleware(['nexus', 'throttle:public-pages'])->name('open-source.page');
            Route::get('/selfhost', [OpenSourcePagesController::class, 'selfHost'])->middleware(['nexus', 'throttle:public-pages'])->name('selfhost.page');
            Route::permanentRedirect('/self-host', '/selfhost')->middleware('nexus')->name('selfhost.moved');
            Route::permanentRedirect('/self-host-stackapella', '/selfhost')->middleware('nexus')->name('selfhost.moved-long');
            Route::get('/guides', [SitePagesController::class, 'guides'])->middleware(['nexus', 'throttle:public-pages'])->name('guides.index');
            Route::get('/whats-new', [SitePagesController::class, 'whatsNew'])->middleware(['nexus', 'throttle:public-pages'])->name('whats-new.page');
            // The integrations (IntegrationPagesController): the hub and a page for each other app.
            Route::get('/integrations', [IntegrationPagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('integrations.index');
            Route::get('/integrations/{slug}', [IntegrationPagesController::class, 'show'])->where('slug', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name('integrations.page');
            // Who it's for (Hillel, 2026-11-24): the page for the three audiences, before any one of them.
            Route::get('/for', [ForPagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('for.index');
            Route::get('/for/{who}', [ForPagesController::class, 'show'])->where('who', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name('for.page');
            // Free tools for musicians (docs/tools-plan.md): the hub and one page per tool.
            Route::get('/tools', [ToolPagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('tools.index');
            Route::get('/tools/embed', [ToolPagesController::class, 'embed'])->middleware(['nexus', 'throttle:public-pages'])->name('tools.embed');
            Route::get('/tools/{tool}', [ToolPagesController::class, 'show'])->where('tool', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name('tools.page');
            // The free warm-ups (docs/seo-growth-plan.md item 8): the list and one page per warm-up.
            Route::get('/warmups', [WarmupPagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('warmups.index');
            Route::get('/warmups/{warmup}', [WarmupPagesController::class, 'show'])->where('warmup', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name('warmups.page');
            // The reference pages (docs/seo-growth-plan.md item 4): each family's index and one page per item.
            foreach (['intervals', 'chords', 'voice-types'] as $kind) {
                Route::get('/'.$kind, [ReferencePagesController::class, 'index'])->defaults('kind', $kind)->middleware(['nexus', 'throttle:public-pages'])->name($kind.'.index');
                Route::get('/'.$kind.'/{slug}', [ReferencePagesController::class, 'show'])->defaults('kind', $kind)->where('slug', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name($kind.'.page');
            }
            Route::get('/courses', [CoursePagesController::class, 'index'])->middleware(['nexus', 'throttle:public-pages'])->name('courses.index');
            // The free course has one canonical page (marketing, 2026-11-07); its lesson pages sit under /courses/harmony.
            Route::get('/courses/harmony', [CoursePagesController::class, 'free'])->name('courses.free');
            Route::get('/courses/{slug}', [CoursePagesController::class, 'show'])->where('slug', '[a-z0-9-]{1,40}')->middleware(['nexus', 'throttle:public-pages'])->name('courses.page');
            // Each course's lesson pages (docs/seo-lesson-pages-plan.md); a lesson's or unit's id 301s to its page.
            Route::get('/courses/{course}/{page}', [LessonPagesController::class, 'show'])->where(['course' => '[a-z0-9-]{1,40}', 'page' => '[a-z0-9-]{1,80}'])->middleware(['nexus', 'throttle:public-pages'])->name('courses.lesson');
            Route::get('/pricing', [InfoPagesController::class, 'pricing'])->middleware(['nexus', 'throttle:public-pages'])->name('pricing.page');
            Route::get('/help', [InfoPagesController::class, 'help'])->middleware('throttle:public-pages')->name('help.index');
            Route::get('/help/search-index.json', [InfoPagesController::class, 'helpSearch'])->middleware('throttle:public-pages')->name('help.search');
            Route::get('/help/{slug}', [InfoPagesController::class, 'helpPage'])->where('slug', '[a-z0-9-]{1,40}')->middleware('throttle:public-pages')->name('help.page');
            // Each free tool installs as its own app (docs/tools-plan.md): its manifest; the pages are marketing's.
            Route::get('/tools/{tool}/manifest.webmanifest', ToolManifestController::class)->where('tool', '[a-z0-9-]{1,40}')->middleware('throttle:public-pages')->name('tools.manifest');
            Route::get('/sitemap.xml', [SitemapController::class, 'sitemap'])->middleware(['nexus', 'throttle:public-pages'])->name('sitemap');
            Route::get('/robots.txt', [SitemapController::class, 'robots'])->middleware('throttle:public-pages')->name('robots');
            // IndexNow's key file (SubmitToIndexNow): only its own name answers.
            Route::get('/{key}.txt', IndexNowKeyController::class)->where('key', '[A-Za-z0-9-]{8,128}')->middleware('throttle:public-pages')->name('indexnow.key');
            // A page's course stylesheet, only the courses it shows (CourseCss; no session, kept a year at its ?v=).
            Route::get('/song-media/{slug}/{file}', SongMediaController::class)->where(['slug' => '[a-z0-9-]{1,80}', 'file' => '[a-z0-9-]{1,40}\.webp'])->middleware('throttle:public-pages')->name('song.media');
            Route::get('/course-css/{key}.css', CourseCssController::class)->where('key', '[a-z0-9.]{1,200}')->middleware('throttle:public-pages')->name('course.css');
            // A page family's stylesheets, only the rules the family can use (SiteCss; no session, kept a year at its ?v=).
            Route::get('/site-css/{sheet}.css', SiteCssController::class)->where('sheet', '[a-z]{1,20}(-[a-z]{1,20})?')->middleware('throttle:public-pages')->name('site.css');

            // The mudeo email's one-click unsubscribe (RFC 8058): signed, no session. GET shows the
            // button (no data-changing GET); the POST, from it or from the mail provider, does it.
            // Hillel's preview link: opens the app before launch without an account (the beta pass).
            Route::get('/preview/{code}', [PreviewLinkController::class, 'show'])->middleware('throttle:invite-links')->name('preview.link');
            Route::post('/preview/{code}', [PreviewLinkController::class, 'open'])->middleware('throttle:invite-links')->name('preview.open');

            Route::get('/unsubscribe/{contact}', [UnsubscribeController::class, 'show'])->middleware(['signed:relative', 'throttle:public-pages'])->name('mudeo.unsubscribe');
            Route::post('/unsubscribe/{contact}', [UnsubscribeController::class, 'store'])->middleware(['signed:relative', 'throttle:public-pages'])->name('mudeo.unsubscribe.store');
            // Ideas' emails to their writer (docs/your-tune-plan.md): the same one click turns them off.
            Route::get('/unsubscribe/ideas/{user}', [UnsubscribeController::class, 'showIdeas'])->middleware(['signed:relative', 'throttle:public-pages'])->name('ideas.unsubscribe');
            Route::post('/unsubscribe/ideas/{user}', [UnsubscribeController::class, 'storeIdeas'])->middleware(['signed:relative', 'throttle:public-pages'])->name('ideas.unsubscribe.store');
            // The choir's ready email (the choir wait, 2026-11-24): the same one click turns them off.
            Route::get('/unsubscribe/choir/{user}', [UnsubscribeController::class, 'showChoir'])->middleware(['signed:relative', 'throttle:public-pages'])->name('choir-emails.unsubscribe');
            Route::post('/unsubscribe/choir/{user}', [UnsubscribeController::class, 'storeChoir'])->middleware(['signed:relative', 'throttle:public-pages'])->name('choir-emails.unsubscribe.store');

            // Every email's footer link and one click (Hillel, 2026-12-06): one kind, or all they didn't ask for.
            Route::get('/unsubscribe/email/{kind}/{who}', [UnsubscribeController::class, 'showMail'])->where(['kind' => '[a-z_]{1,20}', 'who' => '[A-Za-z0-9_-]{1,600}'])->middleware(['signed:relative', 'throttle:public-pages'])->name('mail.unsubscribe');
            Route::post('/unsubscribe/email/{kind}/{who}', [UnsubscribeController::class, 'storeMail'])->where(['kind' => '[a-z_]{1,20}', 'who' => '[A-Za-z0-9_-]{1,600}'])->middleware(['signed:relative', 'throttle:public-pages'])->name('mail.unsubscribe.store');

            // A harmony played on other sites (Event Schedule's event pages): oEmbed and its player.
            Route::get('/oembed', OEmbedController::class)->middleware('throttle:public-pages')->name('oembed');
            Route::get('/embed/h/{harmony}', EmbedHarmonyController::class)->middleware('throttle:public-pages')->name('embed.harmony');
            // The free tools for other sites (docs/seo-growth-plan.md, item 2).
            Route::get('/embed/tools/{tool}', ToolEmbedController::class)->where('tool', '[a-z0-9-]{1,40}')->middleware('throttle:public-pages')->name('embed.tool');

            // Everything else is the PWA: its index.html for app routes, and locally its files. No
            // session: an anonymous visit never makes a session row or sets a cookie (the app's
            // first /api call gets the XSRF-TOKEN cookie when it needs one).
            // The next landing page's candidates are gone, and the one chosen is the home page (Hillel, 2026-11-16: "remove
            // all the /next pages and make next-final the main home page"): each old address goes to its language's home
            // for good, so a link that was shared still lands.
            foreach (LandingStage::GONE as $gone) {
                Route::permanentRedirect('/'.$gone, '/')->name($gone.'.gone');
                Route::permanentRedirect('/es/'.$gone, '/es')->name('es.'.$gone.'.gone');
            }
            // The pages in other languages (config/languages.php), each under /<lang>/.
            SiteLanguages::register(app('router'));

            Route::fallback(WebAppController::class);
        },
        commands: __DIR__.'/../routes/console.php',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // First of all: the client's real IP, so everything after it (limits, security events,
        // the audit log) sees the person, not a proxy (App\Support\Trust\ClientIp).
        $middleware->prepend(ResolveClientIp::class);
        // The launch domain's other names go to the one in APP_URL before anything else.
        $middleware->prepend(RedirectToCanonicalHost::class);
        $middleware->append(SecurityHeaders::class);
        // A public page's module scripts' import chains, named in its <head> so a phone fetches each at once.
        $middleware->append(PreloadModules::class);
        // The app's host and the public site's (docs/app-subdomain-plan.md).
        $middleware->append(HostRouting::class);

        // Only the protocol comes from the proxy (App Platform terminates TLS). The client IP is
        // ResolveClientIp's job, so a forged X-Forwarded-For can never dodge a limit.
        $middleware->trustProxies(at: '*', headers: Request::HEADER_X_FORWARDED_PROTO);

        // Before the api group copies the web group, so the API checks CSRF with ours too.
        $middleware->web(append: [RenewRememberCookie::class, SignedInHint::class], replace: [LaravelPreventRequestForgery::class => PreventRequestForgery::class]);

        // The API is the web stack (the session cookie and CSRF on one origin; contract/api.md),
        // plus the app version check, read-only mode, the backstop limiter and no-store.
        $middleware->group('api', [
            // The native apps' bearer token first, so the session and CSRF know it's an app.
            AuthenticateAppDevice::class,
            // An anonymous read starts no session (auth.config apart), so cookie-less clients
            // don't write a session row each time.
            SessionlessAnonymousReads::class,
            ...$middleware->getMiddlewareGroups()['web'],
            CheckAppVersion::class,
            ReadOnlyMode::class,
            'throttle:api',
            NoStore::class,
            // A request that says whose it is, for anyone but the signed-in account: refused (another tab signed in as someone else).
            EnsureSameAccount::class,
            GrantBetaPass::class,
            // The request's language: the account's, or the browser's among the open ones (RequestLanguage).
            RequestLanguage::class,
            // Code watch: another website calling the API, a domain's daily count, after the answer.
            CountForeignOrigins::class,
        ]);

        // Laravel's order, except that a too-old app is told so first, the limiters count before sign-in
        // is checked, so floods of signed-out requests are limited too, and staff's checks come before
        // the route's models are looked up.
        $middleware->priority([
            CheckAppVersion::class,
            HandlePrecognitiveRequests::class,
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
            ShareErrorsFromSession::class,
            ThrottleRequests::class,
            AuthenticatesRequests::class,
            AuthenticatesSessions::class,
            // Staff's checks before any {id} is looked up: someone who isn't let in is told 403, never whether it exists.
            EnsureEditor::class,
            EnsureSecondFactor::class,
            EnsureAdmin::class,
            SubstituteBindings::class,
            Authorize::class,
        ]);

        $middleware->alias([
            'admin' => EnsureAdmin::class,
            'age' => EnsureAgeAnswered::class,
            'beta' => EnsureBetaSinger::class,
            'editor' => EnsureEditor::class,
            'second-factor' => EnsureSecondFactor::class,
            'sudo' => EnsureSudo::class,
            'no-store' => NoStore::class,
            'revalidate' => Revalidate::class,
            'paused' => PausedFeature::class,
            'shield' => Shield::class,
            'nexus' => NexusOnly::class,
            // Laravel's throttle, with the public pages' limiter counting on this instance (no database write a view).
            'throttle' => Throttle::class,
        ]);

        // Webhooks are signed instead (Stripe, Event Schedule, from later milestones), and Apple's
        // sign-in returns by a cross-site POST, checked by its own state cookie.
        // Read by the app shell's coming-soon gate, which runs without the cookie middleware: the
        // beta pass is signed by us, and the app's own marker holds nothing.
        $middleware->encryptCookies(except: [BetaPass::COOKIE, MudeoArrival::COOKIE, MudeoArrival::USED_COOKIE, StaffDevice::COOKIE, StaffDevice::PREVIEW_COOKIE, 'sa_app', SignedInHint::COOKIE, LanguageMenu::COOKIE]);

        // Reports also come from the public site's pages, across origins and without the app's
        // XSRF cookie (docs/app-subdomain-plan.md, "Report from a shared page").
        $middleware->validateCsrfTokens(except: ['webhooks/*', 'auth/apple/callback', 'api/reminders/devices/*', 'api/reports', 'api/corrections', 'preview/*', 'unsubscribe/*']);

        $middleware->redirectGuestsTo(fn (Request $request): string => route('admin.sign-in', ['intended' => $request->getRequestUri()]));
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Errors to Sentry when it's set up (config/sentry.php scrubs them first).
        Integration::handles($exceptions);

        // A stale CSRF token on a sign-in form (POST /auth/google or /auth/apple) goes back to the
        // app's page with ?authError=expired, not to a 419 page outside the app.
        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if ($e->getStatusCode() !== 419 || ! $request->routeIs('auth.provider')) {
                return null;
            }

            $intended = $request->input('intended');

            return ProviderController::back(str_starts_with(is_string($intended) ? $intended : '', '/admin') ? IntendedUrl::admin($intended) : IntendedUrl::app($intended), 'expired');
        });

        // The API's one error shape (contract/schemas/error.json), with a stable code the app
        // words itself. Never a raw exception message.
        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api', 'api/*') && ! $request->expectsJson()) {
                return null;
            }

            return match (true) {
                // A response someone built on purpose (a limiter's refusal) goes out as it is.
                $e instanceof HttpResponseException => $e->getResponse(),
                $e instanceof Refusal => ApiError::response($e->getStatusCode(), $e->refusalCode, $e->extra, $e->getHeaders()),
                // Event Schedule refused or is out of reach (contract/api.md, M9).
                $e instanceof EventScheduleError => ApiError::response($e->status(), $e->reason),
                $e instanceof ValidationException => ApiError::response(422, 'validation_failed', ['errors' => $e->errors()]),
                $e instanceof AuthenticationException => ApiError::response(401, 'unauthenticated'),
                // No such route or method: nothing there. (A missing record, a refused policy and a
                // stale CSRF token reach here already turned into 404, 403 and 419 by Laravel.)
                $e instanceof MethodNotAllowedHttpException => ApiError::response(404, 'not_found'),
                $e instanceof ThrottleRequestsException => ApiError::response(429, 'rate_limited', ['retryAfter' => (int) ($e->getHeaders()['Retry-After'] ?? 60)], array_map('strval', $e->getHeaders())),
                $e instanceof HttpExceptionInterface => ApiError::response($e->getStatusCode(), ApiError::codeFor($e->getStatusCode()), [], array_map('strval', $e->getHeaders())),
                default => ApiError::response(500, 'server_error'),
            };
        });

        // Never flashed into the session on a failed validation: second-factor codes and secrets.
        $exceptions->dontFlash(['code', 'credential', 'secret', 'token', 'password', 'password_confirmation']);

        $exceptions->dontReportDuplicates();
    })->create();
