<?php

declare(strict_types=1);

use App\Http\Controllers\Api\Account\AccountController;
use App\Http\Controllers\Api\Account\LearningController;
use App\Http\Controllers\Api\Account\PartEmailController;
use App\Http\Controllers\Api\Admin\AiChoiceGrowthController as AdminAiChoiceGrowth;
use App\Http\Controllers\Api\Admin\AiVoices\AiGuidesController as AdminAiGuides;
use App\Http\Controllers\Api\Admin\AiVoices\AiVoicesController as AdminAiVoices;
use App\Http\Controllers\Api\Admin\AuditController;
use App\Http\Controllers\Api\Admin\Beta\AssignmentsController as AdminBetaAssignments;
use App\Http\Controllers\Api\Admin\Beta\BarController as AdminBetaBar;
use App\Http\Controllers\Api\Admin\Beta\ClipRemovalController;
use App\Http\Controllers\Api\Admin\Beta\ClipsController as AdminBetaClips;
use App\Http\Controllers\Api\Admin\Beta\FeedbackController as AdminBetaFeedback;
use App\Http\Controllers\Api\Admin\Beta\GuidesController as AdminBetaGuides;
use App\Http\Controllers\Api\Admin\Beta\SingersController as AdminBetaSingers;
use App\Http\Controllers\Api\Admin\Beta\SubmissionsController as AdminBetaSubmissions;
use App\Http\Controllers\Api\Admin\BlocklistController;
use App\Http\Controllers\Api\Admin\BoardsController as AdminBoards;
use App\Http\Controllers\Api\Admin\BooksController as AdminBooks;
use App\Http\Controllers\Api\Admin\BreadthController as AdminBreadth;
use App\Http\Controllers\Api\Admin\ChoirGalleryController as AdminChoirGallery;
use App\Http\Controllers\Api\Admin\ChoirGrowthController as AdminChoirGrowth;
use App\Http\Controllers\Api\Admin\ChoirInsightsController as AdminChoirInsights;
use App\Http\Controllers\Api\Admin\ChoirLiveController as AdminChoirLive;
use App\Http\Controllers\Api\Admin\ChoirPlansGrowthController as AdminChoirPlansGrowth;
use App\Http\Controllers\Api\Admin\CoachDirectoryController as AdminCoachDirectory;
use App\Http\Controllers\Api\Admin\CoachingController as AdminCoaching;
use App\Http\Controllers\Api\Admin\CodeWatchController as AdminCodeWatch;
use App\Http\Controllers\Api\Admin\ComingBackController as AdminComingBack;
use App\Http\Controllers\Api\Admin\CorrectionsController as AdminCorrections;
use App\Http\Controllers\Api\Admin\DiagnosticsController as AdminDiagnostics;
use App\Http\Controllers\Api\Admin\DisputesController;
use App\Http\Controllers\Api\Admin\DropoffsController as AdminDropoffs;
use App\Http\Controllers\Api\Admin\EarlyAccessController as AdminEarlyAccess;
use App\Http\Controllers\Api\Admin\EventScheduleController as AdminEventSchedule;
use App\Http\Controllers\Api\Admin\ExperimentsController as AdminExperiments;
use App\Http\Controllers\Api\Admin\FirstWeekGrowthController as AdminFirstWeekGrowth;
use App\Http\Controllers\Api\Admin\FlagsController;
use App\Http\Controllers\Api\Admin\FlightGrowthController as AdminFlightGrowth;
use App\Http\Controllers\Api\Admin\FunnelController as AdminFunnel;
use App\Http\Controllers\Api\Admin\GalleryController as AdminGallery;
use App\Http\Controllers\Api\Admin\GiveSongController;
use App\Http\Controllers\Api\Admin\GroupPlanController as AdminGroupPlan;
use App\Http\Controllers\Api\Admin\GroupsController as AdminGroups;
use App\Http\Controllers\Api\Admin\GrowthController as AdminGrowth;
use App\Http\Controllers\Api\Admin\GrowthExportController as AdminGrowthExport;
use App\Http\Controllers\Api\Admin\IdeasController as AdminIdeas;
use App\Http\Controllers\Api\Admin\LibraryController as AdminLibrary;
use App\Http\Controllers\Api\Admin\LimitsController;
use App\Http\Controllers\Api\Admin\LiveController as AdminLive;
use App\Http\Controllers\Api\Admin\MeController;
use App\Http\Controllers\Api\Admin\MudeoController as AdminMudeo;
use App\Http\Controllers\Api\Admin\NetworkController as AdminNetwork;
use App\Http\Controllers\Api\Admin\OutreachController as AdminOutreach;
use App\Http\Controllers\Api\Admin\OverviewController;
use App\Http\Controllers\Api\Admin\PeopleController;
use App\Http\Controllers\Api\Admin\ReportsController as AdminReports;
use App\Http\Controllers\Api\Admin\SchoolController as AdminSchool;
use App\Http\Controllers\Api\Admin\SecurityEventsController;
use App\Http\Controllers\Api\Admin\SharingController as AdminSharing;
use App\Http\Controllers\Api\Admin\SingingTestFlagsController as AdminSingingTestFlags;
use App\Http\Controllers\Api\Admin\SocialController as AdminSocial;
use App\Http\Controllers\Api\Admin\SupportController as AdminSupport;
use App\Http\Controllers\Api\Auth\AppAuthController;
use App\Http\Controllers\Api\Auth\AppDevicesController;
use App\Http\Controllers\Api\Auth\AuthController;
use App\Http\Controllers\Api\Auth\EarlyAccessController as EarlyAccessShow;
use App\Http\Controllers\Api\Auth\InviteLinkController as InviteLinkShow;
use App\Http\Controllers\Api\Auth\SignInLinkController;
use App\Http\Controllers\Api\Beta\AgreementController;
use App\Http\Controllers\Api\Beta\AiLicenceController as BetaAiLicence;
use App\Http\Controllers\Api\Beta\ConsentController;
use App\Http\Controllers\Api\Beta\FeedbackController;
use App\Http\Controllers\Api\Beta\InvitesController;
use App\Http\Controllers\Api\Beta\PartsController;
use App\Http\Controllers\Api\Beta\SubmissionsController;
use App\Http\Controllers\Api\Billing\BillingController;
use App\Http\Controllers\Api\Billing\RemindersController;
use App\Http\Controllers\Api\Billing\ScoresController;
use App\Http\Controllers\Api\Billing\StoreController;
use App\Http\Controllers\Api\Boards\BoardsController;
use App\Http\Controllers\Api\Books\BooksController;
use App\Http\Controllers\Api\Choirs\ChoirsController as ChoirsApi;
use App\Http\Controllers\Api\Coaching\CoachController;
use App\Http\Controllers\Api\Coaching\CoachesController;
use App\Http\Controllers\Api\Coaching\EngagementsController;
use App\Http\Controllers\Api\Coaching\ReviewsController;
use App\Http\Controllers\Api\Coaching\TeacherController;
use App\Http\Controllers\Api\Collaboration\CollaborationController;
use App\Http\Controllers\Api\CorrectionsController;
use App\Http\Controllers\Api\Counts\CountsController;
use App\Http\Controllers\Api\Courses\ClipsController as CourseClipsController;
use App\Http\Controllers\Api\EventSchedule\ConnectionController;
use App\Http\Controllers\Api\Gallery\BellController as GalleryBell;
use App\Http\Controllers\Api\Gallery\ConsentsController as GalleryConsents;
use App\Http\Controllers\Api\Gallery\GalleryController as GalleryApi;
use App\Http\Controllers\Api\Gallery\OpenPartsController as OpenPartsApi;
use App\Http\Controllers\Api\Groups\GroupsController;
use App\Http\Controllers\Api\Groups\PlanController as GroupPlan;
use App\Http\Controllers\Api\Groups\RehearsalsController;
use App\Http\Controllers\Api\Ideas\IdeasController as IdeasApi;
use App\Http\Controllers\Api\Leagues\LeaguesController as LeaguesApi;
use App\Http\Controllers\Api\Library\LibraryController as LibraryApi;
use App\Http\Controllers\Api\Live\BeatController;
use App\Http\Controllers\Api\Mixes\MixesController;
use App\Http\Controllers\Api\OwnChoir\ChoirTogetherController as ChoirTogetherApi;
use App\Http\Controllers\Api\OwnChoir\Gallery\ChoirGalleryController as ChoirGalleryApi;
use App\Http\Controllers\Api\OwnChoir\OwnChoirController as OwnChoirApi;
use App\Http\Controllers\Api\Projects\EditableController;
use App\Http\Controllers\Api\Projects\PartsController as ProjectParts;
use App\Http\Controllers\Api\Projects\ProjectsController;
use App\Http\Controllers\Api\Projects\SyncController;
use App\Http\Controllers\Api\Projects\TakesController;
use App\Http\Controllers\Api\Projects\UsageController;
use App\Http\Controllers\Api\Requests\RequestsController as RequestsApi;
use App\Http\Controllers\Api\Rights\RightsHereController;
use App\Http\Controllers\Api\School\ClassLicenseController as SchoolLicenses;
use App\Http\Controllers\Api\School\SchoolController as SchoolApi;
use App\Http\Controllers\Api\Sets\SetsController;
use App\Http\Controllers\Api\Sharing\FlightsController;
use App\Http\Controllers\Api\Sharing\FlightVideosController;
use App\Http\Controllers\Api\Sharing\HarmoniesController;
use App\Http\Controllers\Api\Sharing\ReportsController as SharingReports;
use App\Http\Controllers\Api\Sharing\VideosController;
use App\Http\Controllers\Api\SingingTest\SingingTestBoardsController;
use App\Http\Controllers\Api\SingingTest\SingingTestsController;
use App\Http\Controllers\Api\Support\SupportController;
use App\Http\Controllers\Api\Templates\FinishersController;
use App\Http\Controllers\Api\Templates\FlightVoicesController;
use App\Http\Controllers\Api\Templates\OwnTemplatesController;
use App\Http\Controllers\Api\Templates\SongOpeningsController;
use App\Http\Controllers\Api\Templates\TemplateCheckController;
use App\Http\Controllers\Api\TemplatesController;
use App\Http\Controllers\Api\Tracks\TracksController;
use App\Http\Controllers\Api\Voices\VoicesController;
use App\Http\Middleware\GrantBetaPass;
use App\Http\Middleware\PreventRequestForgery;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

/*
|--------------------------------------------------------------------------
| The API (contract/api.md)
|--------------------------------------------------------------------------
|
| Every route here is an operation in contract/api.md, named after it (ContractTest checks both
| ways). The `api` group (bootstrap/app.php) is the session-cookie stack with CSRF, the app version
| check, read-only mode, the API limiter and no-store.
|
*/

// Accounts and sign-in (contract/api.md, "Accounts and sign-in").
Route::prefix('auth')->name('auth.')->group(function (): void {
    Route::get('/config', [AuthController::class, 'config'])->name('config');
    Route::post('/register', [AuthController::class, 'register'])->middleware(['throttle:sign-up', 'shield'])->name('register');
    Route::post('/verify', [AuthController::class, 'verify'])->name('verify');
    Route::post('/verify-code', [AuthController::class, 'verifyCode'])->middleware('throttle:sign-up-code')->name('verifyCode');
    Route::post('/link', [SignInLinkController::class, 'send'])->middleware(['throttle:sign-up', 'shield'])->name('link.send');
    Route::post('/link/open', [SignInLinkController::class, 'open'])->middleware('throttle:sign-in')->name('link.open');
    Route::post('/verification', [AuthController::class, 'resend'])->middleware('shield')->name('verification.resend');
    Route::post('/sign-in', [AuthController::class, 'signIn'])->middleware(['throttle:sign-in', 'shield'])->name('signin');
    Route::post('/sign-out', [AuthController::class, 'signOut'])->middleware('auth')->name('signout');
    Route::post('/sign-out-everywhere', [AuthController::class, 'signOutEverywhere'])->middleware('auth')->name('signout.everywhere');
    Route::post('/password/forgot', [AuthController::class, 'forgot'])->middleware(['throttle:password-reset', 'shield'])->name('password.forgot');
    Route::post('/password/reset', [AuthController::class, 'reset'])->middleware('throttle:password-reset-link')->name('password.reset');

    // The native apps (contract/api.md, "The apps: device tokens"): the same limits as the web's.
    Route::post('/app/sign-in', [AppAuthController::class, 'signIn'])->middleware(['throttle:sign-in', 'shield'])->name('app.signin');
    Route::post('/app/google', [AppAuthController::class, 'google'])->middleware(['throttle:provider-sign-in', 'shield'])->name('app.google');
    Route::post('/app/apple', [AppAuthController::class, 'apple'])->middleware(['throttle:provider-sign-in', 'shield'])->name('app.apple');
    Route::post('/app/verify', [AppAuthController::class, 'verify'])->name('app.verify');
    Route::post('/app/refresh', [AppAuthController::class, 'refresh'])->middleware('throttle:app-refresh')->name('app.refresh');
    Route::post('/app/sign-out', [AppAuthController::class, 'signOut'])->middleware('auth')->name('app.signout');
});

Route::post('/app-pass', [AppDevicesController::class, 'claimPass'])->middleware('throttle:invite-links')->name('appPass.claim');

Route::post('/account/email/confirm', [AccountController::class, 'confirmEmail'])->name('account.email.confirm');
Route::post('/account/email/revert', [AccountController::class, 'revertEmail'])->name('account.email.revert');

Route::middleware('auth')->prefix('account')->name('account.')->group(function (): void {
    Route::get('/', [AccountController::class, 'show'])->name('show');
    Route::get('/devices', [AppDevicesController::class, 'index'])->name('devices.list');
    Route::delete('/devices/{device}', [AppDevicesController::class, 'destroy'])->name('devices.delete');
    Route::put('/devices/current/push', [AppDevicesController::class, 'setPush'])->middleware('throttle:push-devices')->name('devices.push.update');
    Route::delete('/devices/current/push', [AppDevicesController::class, 'clearPush'])->name('devices.push.delete');
    Route::patch('/', [AccountController::class, 'update'])->name('update');
    Route::post('/terms', [AccountController::class, 'acceptTerms'])->name('terms.accept');
    // A signed-in device starting its day: its return, against the account's first day (the data read's point 2).
    Route::post('/back', [AccountController::class, 'countReturn'])->middleware('throttle:counts')->name('back.create');
    // "Email me when my next part is ready" (docs/first-song-plan.md): the tap, a part sung, and stop.
    Route::get('/part-email', [PartEmailController::class, 'show'])->name('partEmail.show');
    Route::post('/part-email', [PartEmailController::class, 'store'])->middleware('throttle:part-email')->name('partEmail.create');
    Route::put('/part-email', [PartEmailController::class, 'update'])->middleware('throttle:part-email')->name('partEmail.update');
    Route::delete('/part-email', [PartEmailController::class, 'destroy'])->name('partEmail.delete');
    Route::delete('/', [AccountController::class, 'destroy'])->name('delete');
    Route::get('/handle', [AccountController::class, 'handle'])->name('handle.check');
    Route::post('/email', [AccountController::class, 'email'])->middleware('throttle:email-change')->name('email.update');
    Route::put('/password', [AccountController::class, 'password'])->name('password.update');
    Route::delete('/methods/{method}', [AccountController::class, 'removeMethod'])->name('methods.delete');
    Route::post('/avatar', [AccountController::class, 'avatar'])->middleware('throttle:avatar')->name('avatar.update');
    Route::delete('/avatar', [AccountController::class, 'removeAvatar'])->name('avatar.delete');
    Route::post('/export', [AccountController::class, 'requestExport'])->middleware('throttle:data-export')->name('export.create');
    Route::get('/export', [AccountController::class, 'showExport'])->name('export.show');
});

// Projects and cloud save (contract/api.md, "Projects and cloud save").
Route::middleware('auth')->group(function (): void {
    Route::get('/sync', SyncController::class)->name('sync.pull');
    Route::get('/projects/{project}', [ProjectsController::class, 'show'])->whereUuid('project')->name('projects.show');
    Route::put('/projects/{project}', [ProjectsController::class, 'save'])->whereUuid('project')->middleware('throttle:project-saves')->name('projects.save');
    Route::delete('/projects/{project}', [ProjectsController::class, 'destroy'])->whereUuid('project')->name('projects.delete');
    Route::post('/projects/{project}/restore', [ProjectsController::class, 'restore'])->whereUuid('project')->name('projects.restore');
    Route::put('/parts/{part}', [ProjectParts::class, 'save'])->middleware('throttle:project-saves')->name('parts.save');
    Route::delete('/parts/{part}', [ProjectParts::class, 'destroy'])->name('parts.delete');
    Route::post('/takes', [TakesController::class, 'store'])->middleware(['age', 'throttle:take-uploads', 'paused:uploads'])->name('takes.create');
    Route::post('/takes/{take}/complete', [TakesController::class, 'complete'])->middleware('paused:uploads')->name('takes.complete');
    Route::get('/takes/{take}', [TakesController::class, 'show'])->middleware('throttle:take-links')->name('takes.show');
    Route::post('/takes/{take}/restore', [TakesController::class, 'restore'])->name('takes.restore');
    Route::delete('/takes/{take}', [TakesController::class, 'destroy'])->name('takes.delete');
    Route::get('/parts/{part}/takes', [TakesController::class, 'forPart'])->name('parts.takes.list');
    Route::post('/parts/{part}/takes/{take}/use', [TakesController::class, 'use'])->name('parts.takes.use');
    Route::get('/bin', [UsageController::class, 'bin'])->name('bin.list');
    Route::delete('/bin/{kind}/{id}', [UsageController::class, 'purge'])->whereIn('kind', ['project', 'take'])->whereUuid('id')->name('bin.purge');
    Route::delete('/projects/{project}/older-takes', [UsageController::class, 'purgeTakes'])->whereUuid('project')->name('bin.purgeTakes');
    Route::get('/usage', [UsageController::class, 'show'])->name('usage.show');
    Route::get('/account/learning', [LearningController::class, 'show'])->name('account.learning.show');
    Route::put('/account/learning', [LearningController::class, 'update'])->name('account.learning.update');
    Route::post('/account/learning/reset', [LearningController::class, 'reset'])->name('account.learning.reset');
    Route::post('/account/learning/reset/undo', [LearningController::class, 'undoReset'])->name('account.learning.undoReset');
});

// Plus and billing (contract/api.md, "Plus and billing").
Route::get('/billing/prices', [BillingController::class, 'prices'])->middleware('revalidate')->name('billing.prices');
Route::middleware('auth')->group(function (): void {
    Route::get('/billing', [BillingController::class, 'show'])->name('billing.show');
    Route::post('/billing/checkout', [BillingController::class, 'checkout'])->middleware(['throttle:checkout', 'paused:checkout'])->name('billing.checkout');
    Route::post('/billing/store', [StoreController::class, 'sync'])->middleware('throttle:store-sync')->name('billing.store.sync');
    Route::post('/billing/portal', [BillingController::class, 'portal'])->middleware('throttle:checkout')->name('billing.portal');
    Route::put('/projects/editable', [EditableController::class, 'update'])->name('projects.editable.update');
    Route::post('/scores', [ScoresController::class, 'store'])->name('scores.create');
    Route::get('/scores', [ScoresController::class, 'index'])->name('scores.list');
    Route::get('/singing-tests', [SingingTestsController::class, 'index'])->name('singingTests.list');
    Route::get('/singing-tests/boards', SingingTestBoardsController::class)->name('singingTests.boards.show');
    Route::post('/singing-tests', [SingingTestsController::class, 'store'])->middleware('throttle:singing-tests')->name('singingTests.create');
    Route::patch('/singing-tests/{test}', [SingingTestsController::class, 'update'])->name('singingTests.update');
    Route::get('/reminders', [RemindersController::class, 'show'])->name('reminders.show');
    Route::put('/reminders', [RemindersController::class, 'update'])->name('reminders.update');
    Route::post('/reminders/devices', [RemindersController::class, 'addDevice'])->middleware('throttle:push-devices')->name('reminders.devices.create');
});
// The service worker changes or removes its device by the device's token alone.
Route::put('/reminders/devices/{device}', [RemindersController::class, 'updateDevice'])->name('reminders.devices.update');
Route::delete('/reminders/devices/{device}', [RemindersController::class, 'removeDevice'])->name('reminders.devices.delete');

// Friends on a project (contract/api.md, "Collaboration"). The shared list is before
// /projects/{project}, which takes UUIDs only.
Route::middleware('auth')->group(function (): void {
    Route::get('/projects/shared', [CollaborationController::class, 'shared'])->name('projects.shared');
    Route::get('/projects/{project}/members', [CollaborationController::class, 'members'])->whereUuid('project')->name('projects.members.list');
    Route::delete('/projects/{project}/members/{member}', [CollaborationController::class, 'removeMember'])->whereUuid('project')->name('projects.members.delete');
    Route::post('/projects/{project}/invites', [CollaborationController::class, 'createInvite'])->whereUuid('project')->name('invites.create');
    Route::get('/projects/{project}/invites', [CollaborationController::class, 'invites'])->whereUuid('project')->name('invites.list');
    Route::delete('/invites/{invite}', [CollaborationController::class, 'revokeInvite'])->name('invites.revoke');
    Route::post('/join/{token}', [CollaborationController::class, 'acceptInvite'])->middleware(['age', 'throttle:invite-links'])->name('invites.accept');
});
Route::get('/join/{token}', [CollaborationController::class, 'showInvite'])->middleware('throttle:invite-links')->name('invites.show');

// The mudeo email's early-access link (docs/mudeo-transition-plan.md): whether it still lets people in.
Route::get('/early/{code}', EarlyAccessShow::class)->middleware('throttle:invite-links')->name('earlyAccess.show');
// Hillel's shared invite link: the same, for anyone he hands it to.
Route::get('/invite/{code}', InviteLinkShow::class)->middleware('throttle:invite-links')->name('inviteLink.show');

// Coaching, without the directory (contract/api.md, "Coaching").
Route::get('/coaches', [CoachesController::class, 'index'])->middleware('throttle:public-pages')->name('coaches.list');
Route::get('/coaches/{handle}', [CoachesController::class, 'show'])->name('coaches.show');
Route::get('/coaches/{handle}/offerings/{offering}/slots', [CoachesController::class, 'slots'])->middleware('throttle:lesson-slots')->name('coaches.slots');
Route::get('/teacher/{token}', [TeacherController::class, 'show'])->middleware('throttle:invite-links')->name('teacher.links.show');
Route::middleware('auth')->group(function (): void {
    Route::get('/coach/application', [CoachController::class, 'application'])->name('coach.application.show');
    Route::post('/coach/application', [CoachController::class, 'apply'])->middleware('throttle:coach-applications')->name('coach.application.create');
    Route::get('/coach/profile', [CoachController::class, 'profile'])->name('coach.profile.show');
    Route::patch('/coach/profile', [CoachController::class, 'updateProfile'])->name('coach.profile.update');
    Route::post('/coach/connect', [CoachController::class, 'connect'])->name('coach.connect.create');
    Route::get('/coach/connect', [CoachController::class, 'connectStatus'])->name('coach.connect.show');
    Route::get('/coach/offerings', [CoachController::class, 'offerings'])->name('coach.offerings.list');
    Route::post('/coach/offerings', [CoachController::class, 'createOffering'])->name('coach.offerings.create');
    Route::patch('/coach/offerings/{offering}', [CoachController::class, 'updateOffering'])->name('coach.offerings.update');
    Route::get('/coach/packs', [CoachController::class, 'packs'])->name('coach.packs.list');
    Route::put('/coach/packs/{pack}', [CoachController::class, 'savePack'])->whereUuid('pack')->name('coach.packs.save');
    Route::post('/coach/packs/{pack}/submit', [CoachController::class, 'submitPack'])->whereUuid('pack')->name('coach.packs.submit');
    Route::get('/packs/mine', [CoachesController::class, 'myPacks'])->name('packs.mine');
    Route::get('/coach/invoice-ninja', [BooksController::class, 'show'])->name('invoiceNinja.connection.show');
    Route::post('/coach/invoice-ninja', [BooksController::class, 'connect'])->middleware('throttle:books-connect')->name('invoiceNinja.connect');
    Route::patch('/coach/invoice-ninja', [BooksController::class, 'update'])->name('invoiceNinja.connection.update');
    Route::delete('/coach/invoice-ninja', [BooksController::class, 'destroy'])->name('invoiceNinja.connection.delete');
    Route::get('/coach/invoice-ninja/records', [BooksController::class, 'records'])->name('invoiceNinja.records.list');
    Route::post('/coach/invoice-ninja/records/{record}/retry', [BooksController::class, 'retry'])->name('invoiceNinja.records.retry');

    Route::post('/engagements', [EngagementsController::class, 'store'])->middleware(['age', 'throttle:checkout', 'paused:checkout'])->name('engagements.create');
    Route::get('/engagements', [EngagementsController::class, 'index'])->name('engagements.list');
    Route::get('/engagements/{engagement}', [EngagementsController::class, 'show'])->name('engagements.show');
    Route::post('/engagements/{engagement}/accept', [EngagementsController::class, 'accept'])->name('engagements.accept');
    Route::post('/engagements/{engagement}/decline', [EngagementsController::class, 'decline'])->name('engagements.decline');
    Route::post('/engagements/{engagement}/cancel', [EngagementsController::class, 'cancel'])->name('engagements.cancel');
    Route::post('/engagements/{engagement}/report', [EngagementsController::class, 'report'])->middleware('throttle:reports')->name('engagements.report');
    Route::post('/engagements/{engagement}/reviews', [EngagementsController::class, 'sendTake'])->name('reviews.create');
    Route::get('/engagements/{engagement}/messages', [EngagementsController::class, 'messages'])->name('messages.list');
    Route::post('/engagements/{engagement}/messages', [EngagementsController::class, 'message'])->middleware('throttle:coaching-messages')->name('messages.create');
    Route::post('/engagements/{engagement}/rating', [EngagementsController::class, 'rate'])->name('ratings.create');
    Route::put('/reviews/{review}', [ReviewsController::class, 'save'])->name('reviews.save');
    Route::post('/reviews/{review}/deliver', [ReviewsController::class, 'deliver'])->name('reviews.deliver');
    Route::post('/reviews/{review}/unsend', [ReviewsController::class, 'unsend'])->name('reviews.unsend');
    Route::post('/reviews/{review}/follow-up', [ReviewsController::class, 'followUp'])->name('reviews.followup');
    Route::post('/reviews/{review}/answer', [ReviewsController::class, 'answer'])->name('reviews.answer');
    Route::post('/reviews/{review}/media', [ReviewsController::class, 'startMedia'])->middleware(['throttle:take-uploads', 'paused:uploads'])->name('reviews.media.create');
    Route::post('/review-media/{media}/complete', [ReviewsController::class, 'completeMedia'])->middleware('paused:uploads')->name('reviews.media.complete');
    Route::post('/ratings/{rating}/reply', [ReviewsController::class, 'reply'])->name('ratings.reply');
    Route::post('/teacher-links', [TeacherController::class, 'store'])->name('teacher.links.create');
    Route::post('/teacher/{token}', [TeacherController::class, 'accept'])->middleware('throttle:invite-links')->name('teacher.links.accept');
});

// Choir groups (contract/api.md, "Choir groups").
Route::middleware('auth')->group(function (): void {
    Route::get('/groups', [GroupsController::class, 'index'])->name('groups.list');
    Route::post('/groups', [GroupsController::class, 'store'])->name('groups.create');
    Route::get('/groups/{group}', [GroupsController::class, 'view'])->name('groups.show');
    Route::patch('/groups/{group}', [GroupsController::class, 'update'])->name('groups.update');
    Route::delete('/groups/{group}', [GroupsController::class, 'destroy'])->name('groups.delete');
    Route::post('/groups/{group}/link', [GroupsController::class, 'link'])->name('groups.link.create');
    Route::delete('/groups/{group}/members/{member}', [GroupsController::class, 'removeMember'])->name('groups.members.delete');
    Route::post('/groups/{group}/songs', [GroupsController::class, 'addSong'])->name('groups.songs.create');
    Route::delete('/groups/{group}/songs/{template}', [GroupsController::class, 'removeSong'])->name('groups.songs.delete');
    Route::post('/groups/{group}/tracks', [GroupsController::class, 'requestTracks'])->middleware('throttle:support')->name('groups.tracks.create');
    Route::get('/groups/{group}/tracks', [GroupsController::class, 'tracks'])->name('groups.tracks.list');
    Route::post('/groups/{group}/tracks/scores', [GroupsController::class, 'startScore'])->middleware(['throttle:track-scores', 'paused:uploads'])->name('groups.tracks.scores.create');
    Route::post('/groups/{group}/tracks/scores/{score}/complete', [GroupsController::class, 'completeScore'])->middleware('paused:uploads')->name('groups.tracks.scores.complete');
    Route::put('/groups/{group}/songs/{template}/assignments', [GroupsController::class, 'assign'])->name('groups.assignments.update');
    // A choir's plan (docs/plus-sales-plan.md section 1): the director pays by card or invoice, or moves up to Choir 60.
    Route::post('/groups/{group}/plan/checkout', [GroupPlan::class, 'checkout'])->middleware(['throttle:checkout', 'paused:checkout'])->name('groups.plan.checkout');
    Route::post('/groups/{group}/plan/invoice', [GroupPlan::class, 'invoice'])->middleware(['throttle:checkout', 'paused:checkout'])->name('groups.plan.invoice');
    Route::patch('/groups/{group}/plan', [GroupPlan::class, 'update'])->middleware('throttle:checkout')->name('groups.plan.update');
    Route::post('/choir/{token}', [GroupsController::class, 'join'])->middleware(['age', 'throttle:invite-links'])->name('groups.join');
});
Route::get('/choir/{token}', [GroupsController::class, 'joinShow'])->middleware('throttle:invite-links')->name('groups.join.show');

// Event Schedule together (contract/api.md, "Event Schedule together (M9)").
Route::middleware('auth')->group(function (): void {
    Route::get('/event-schedule/connection', [ConnectionController::class, 'show'])->name('eventSchedule.connection.show');
    Route::post('/event-schedule/connect', [ConnectionController::class, 'start'])->middleware('throttle:event-schedule-connect')->name('eventSchedule.connect.create');
    Route::post('/event-schedule/connect/finish', [ConnectionController::class, 'finish'])->name('eventSchedule.connect.finish');
    Route::post('/event-schedule/connect/key', [ConnectionController::class, 'key'])->middleware('throttle:event-schedule-connect')->name('eventSchedule.connect.key');
    Route::patch('/event-schedule/connection', [ConnectionController::class, 'update'])->name('eventSchedule.connection.update');
    Route::delete('/event-schedule/connection', [ConnectionController::class, 'destroy'])->name('eventSchedule.connection.delete');
    Route::get('/event-schedule/schedules', [ConnectionController::class, 'schedules'])->name('eventSchedule.schedules.list');
    Route::get('/event-schedule/appointment-types', [ConnectionController::class, 'types'])->name('eventSchedule.types.list');
    Route::put('/groups/{group}/event-schedule', [RehearsalsController::class, 'link'])->name('groups.eventSchedule.update');
    Route::delete('/groups/{group}/event-schedule', [RehearsalsController::class, 'unlink'])->name('groups.eventSchedule.delete');
    Route::get('/groups/{group}/event-schedule/members', [RehearsalsController::class, 'members'])->name('groups.eventSchedule.members');
    Route::get('/groups/{group}/rehearsals', [RehearsalsController::class, 'index'])->name('groups.rehearsals.list');
    Route::put('/groups/{group}/rehearsals/{event}/songs', [RehearsalsController::class, 'songs'])->name('groups.rehearsals.songs');
});

// Sharing (contract/api.md, "Sharing: harmonies, videos and reports").
Route::middleware('auth')->group(function (): void {
    // A mix is an upload like a take: the same limiter, and paused with uploads.
    Route::post('/harmonies', [HarmoniesController::class, 'store'])->middleware(['age', 'throttle:take-uploads', 'paused:uploads'])->name('harmonies.create');
    Route::post('/harmonies/{harmony}/complete', [HarmoniesController::class, 'complete'])->middleware('paused:uploads')->name('harmonies.complete');
    Route::get('/harmonies', [HarmoniesController::class, 'index'])->name('harmonies.list');
    Route::get('/harmonies/{harmony}', [HarmoniesController::class, 'show'])->name('harmonies.show');
    Route::patch('/harmonies/{harmony}', [HarmoniesController::class, 'update'])->middleware('throttle:harmony-edits')->name('harmonies.update');
    Route::delete('/harmonies/{harmony}', [HarmoniesController::class, 'destroy'])->name('harmonies.delete');
    Route::post('/harmonies/{harmony}/videos', [VideosController::class, 'store'])->middleware('age')->name('videos.create');
    Route::get('/videos/{video}', [VideosController::class, 'show'])->name('videos.show');
});
// Support (contact and diagnostics) needs no account; notices are read by their private link too.
// A challenge link, before it's accepted: anyone holding it, signed in or not.
Route::get('/boards/challenges/{token}', [BoardsController::class, 'open'])->middleware('throttle:invite-links')->name('boards.challenges.show');
// Today's song and its board: anyone sees the day's pick, the signed in its board.
Route::get('/boards/daily', [BoardsController::class, 'daily'])->middleware('throttle:public-pages')->name('boards.daily.show');
// Anonymous usage counts: no session, no CSRF (a beacon), nothing kept but the day's numbers. Only its own limit
// (limits.counts): a beacon from every public page mustn't spend a shared address's budget for the API itself.
// A director's set link (the set_links switch): open to guests and posted by the public site cross-host, so as the counts,
// no session and no CSRF token (nothing it keeps is anyone's); its own limit (limits.sets).
Route::post('/sets', [SetsController::class, 'store'])->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class, GrantBetaPass::class])->middleware('throttle:sets')->name('sets.create');
Route::get('/sets/{code}', [SetsController::class, 'show'])->where('code', '[A-Za-z0-9]{8}')->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class, GrantBetaPass::class])->middleware('throttle:public-pages')->name('sets.show');
Route::post('/counts', [CountsController::class, 'store'])->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class, GrantBetaPass::class, 'throttle:api'])->middleware('throttle:counts')->name('counts.create');
// Admin > Live's heartbeat (docs/realtime-dashboard-plan.md): as the counts, no session and no CSRF, a quiet 204.
Route::post('/live/beat', BeatController::class)->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class, GrantBetaPass::class, 'throttle:api'])->middleware('throttle:live-beat')->name('live.beat');
Route::post('/support', [SupportController::class, 'store'])->middleware(['throttle:support', 'shield'])->name('support.create');
Route::get('/notices', [SupportController::class, 'notices'])->middleware('auth')->name('notices.list');
Route::get('/notices/{notice}', [SupportController::class, 'notice'])->middleware('throttle:invite-links')->name('notices.show');
Route::post('/notices/{notice}/appeal', [SupportController::class, 'appeal'])->middleware('throttle:invite-links')->name('notices.appeal');

// Reports need no account (the DSA's notice route), with the limiter and shield mode.
Route::post('/reports', SharingReports::class)->middleware(['throttle:reports', 'shield'])->name('reports.create');
// A reader's correction from the public pages (docs/corrections-plan.md): anyone; CSRF-exempt as reports.
Route::post('/corrections', CorrectionsController::class)->middleware(['throttle:corrections', 'shield'])->name('corrections.create');

// A shared flight, for a friend to sing with (docs/fly-replay-plan.md, step 4): anyone with its link, as its page.
Route::get('/harmonies/{harmony}/flight', [FlightsController::class, 'show'])->middleware(['throttle:public-pages', 'revalidate'])->name('harmonies.flight');

// The gallery (N1; contract/api.md, "The gallery (N1)"): anyone reads it once it's open.
Route::get('/explore', [GalleryApi::class, 'explore'])->middleware(['throttle:public-pages', 'revalidate'])->name('explore.list');
Route::get('/profiles/{handle}', [GalleryApi::class, 'profile'])->middleware(['throttle:public-pages', 'revalidate'])->name('profiles.show');
Route::get('/profiles/{handle}/harmonies', [GalleryApi::class, 'profileHarmonies'])->middleware(['throttle:public-pages', 'revalidate'])->name('profiles.harmonies');
Route::get('/harmonies/{harmony}/comments', [GalleryApi::class, 'comments'])->middleware(['throttle:public-pages', 'revalidate'])->name('comments.list');
// Open parts (N5): parts left open, what a filler sings with, and the fills.
Route::get('/harmonies/{harmony}/fills', [OpenPartsApi::class, 'fills'])->middleware(['throttle:public-pages', 'revalidate'])->name('harmonies.fills.list');
Route::middleware('auth')->group(function (): void {
    Route::put('/harmonies/{harmony}/open', [OpenPartsApi::class, 'open'])->middleware('throttle:open-parts')->name('harmonies.open');
    Route::get('/harmonies/{harmony}/stems', [OpenPartsApi::class, 'stems'])->middleware(['age', 'throttle:stems'])->name('harmonies.stems');
});
Route::middleware('auth')->group(function (): void {
    Route::put('/harmonies/{harmony}/like', [GalleryApi::class, 'like'])->middleware('throttle:likes')->name('likes.create');
    Route::delete('/harmonies/{harmony}/like', [GalleryApi::class, 'unlike'])->name('likes.delete');
    Route::post('/harmonies/{harmony}/comments', [GalleryApi::class, 'comment'])->middleware(['throttle:comments', 'paused:comments'])->name('comments.create');
    Route::delete('/comments/{comment}', [GalleryApi::class, 'deleteComment'])->name('comments.delete');
    Route::put('/profiles/{handle}/follow', [GalleryApi::class, 'follow'])->middleware(['throttle:follows', 'paused:follows'])->name('follows.create');
    Route::delete('/profiles/{handle}/follow', [GalleryApi::class, 'unfollow'])->name('follows.delete');
    Route::put('/profiles/{handle}/block', [GalleryApi::class, 'block'])->middleware('throttle:follows')->name('blocks.create');
    Route::delete('/profiles/{handle}/block', [GalleryApi::class, 'unblock'])->name('blocks.delete');
    Route::get('/account/blocks', [GalleryApi::class, 'blocks'])->name('blocks.list');
    Route::delete('/account/blocks/{block}', [GalleryApi::class, 'unblockById'])->name('blocks.remove');
    Route::post('/harmonies/{harmony}/consent', [GalleryConsents::class, 'ask'])->name('harmonies.consent.ask');
    Route::get('/consent-requests', [GalleryConsents::class, 'index'])->name('consentRequests.list');
    Route::post('/consent-requests/{consent}', [GalleryConsents::class, 'decide'])->name('consentRequests.decide');
    Route::get('/notifications', [GalleryBell::class, 'index'])->name('notifications.list');
    // Leagues and friends' leaderboards (N2).
    Route::get('/leagues/current', [LeaguesApi::class, 'current'])->name('leagues.current');
    Route::post('/leagues/membership', [LeaguesApi::class, 'join'])->name('leagues.join');
    Route::delete('/leagues/membership', [LeaguesApi::class, 'leave'])->name('leagues.leave');
    Route::get('/leagues/friends', [LeaguesApi::class, 'friends'])->name('friends.leaderboard');
    Route::post('/notifications/read', [GalleryBell::class, 'read'])->name('notifications.read');
    // Part leaderboards (docs/decisions.md, "part leaderboards"): free, signed in.
    Route::post('/boards/scores', [BoardsController::class, 'submit'])->middleware('throttle:board-scores')->name('boards.scores.submit');
    Route::get('/boards/{template}/{part}', [BoardsController::class, 'show'])->where('part', '[a-z0-9_-]{1,32}')->name('boards.show');
    Route::delete('/boards/{template}/{part}/score', [BoardsController::class, 'takeOff'])->where('part', '[a-z0-9_-]{1,32}')->middleware('throttle:board-scores')->name('boards.scores.remove');
    Route::get('/boards/{template}/{part}/ghost', [BoardsController::class, 'ghost'])->where('part', '[a-z0-9_-]{1,32}')->name('boards.ghost.show');
    Route::put('/boards/{template}/{part}/ghost', [BoardsController::class, 'keepGhost'])->where('part', '[a-z0-9_-]{1,32}')->middleware('throttle:board-scores')->name('boards.ghost.update');
    Route::put('/boards/global', [BoardsController::class, 'global'])->name('boards.global.update');
    Route::post('/boards/challenges', [BoardsController::class, 'challenge'])->middleware('throttle:board-challenges')->name('boards.challenges.create');
    Route::post('/boards/challenges/{token}/accept', [BoardsController::class, 'accept'])->middleware('throttle:invite-links')->name('boards.challenges.accept');
});

// The templates people make (contract/api.md, "Your own templates"); before /templates/{template}.
Route::middleware('auth')->group(function (): void {
    Route::get('/templates/mine', [OwnTemplatesController::class, 'index'])->name('templates.mine');
    Route::post('/templates/check', TemplateCheckController::class)->middleware('throttle:template-check')->name('templates.check');
    Route::put('/templates/{template}', [OwnTemplatesController::class, 'save'])->whereUuid('template')->name('templates.save');
    Route::patch('/templates/{template}', [OwnTemplatesController::class, 'update'])->whereUuid('template')->name('templates.update');
    Route::delete('/templates/{template}', [OwnTemplatesController::class, 'destroy'])->whereUuid('template')->name('templates.delete');
    Route::post('/templates/{template}/recordings', [OwnTemplatesController::class, 'startRecording'])->whereUuid('template')->middleware(['age', 'throttle:take-uploads', 'paused:uploads'])->name('templates.recordings.create');
    Route::post('/template-recordings/{recording}/complete', [OwnTemplatesController::class, 'completeRecording'])->middleware('paused:uploads')->name('templates.recordings.complete');
    Route::delete('/template-recordings/{recording}', [OwnTemplatesController::class, 'destroyRecording'])->name('templates.recordings.delete');
    // The template library (N3): publishing your own, and rating someone's.
    Route::put('/templates/{template}/publication', [LibraryApi::class, 'publish'])->whereUuid('template')->middleware('throttle:template-publish')->name('templates.publish');
    Route::delete('/templates/{template}/publication', [LibraryApi::class, 'unpublish'])->whereUuid('template')->name('templates.unpublish');
    Route::put('/templates/{template}/rating', [LibraryApi::class, 'rate'])->whereUuid('template')->middleware('throttle:likes')->name('templates.rate');
    Route::delete('/templates/{template}/rating', [LibraryApi::class, 'unrate'])->whereUuid('template')->name('templates.unrate');
});

// The catalogue: every song, for anyone.
Route::get('/templates', [TemplatesController::class, 'index'])->middleware('revalidate')->name('templates.catalogue');
// How a few songs open, for the app's song tiles in view.
Route::get('/templates/openings', SongOpeningsController::class)->middleware(['throttle:public-pages', 'revalidate'])->name('templates.openings');
// The songs withheld where the visitor is (docs/geo-rights-plan.md, step 3).
Route::get('/rights/here', RightsHereController::class)->middleware('throttle:public-pages')->name('rights.here');
// A course's real-voice clips (CourseClips), for its steps.
Route::get('/courses/{course}/clips', CourseClipsController::class)->where('course', '[a-z0-9-]{1,40}')->middleware('revalidate')->name('courses.clips.list');
Route::get('/library', [LibraryApi::class, 'index'])->middleware('throttle:public-pages')->name('library.list');

// The virtual choir (N6): anyone listens; joining signed in.
Route::get('/choirs/{song}', [ChoirsApi::class, 'show'])->where('song', '[a-z0-9-]{1,80}')->middleware(['throttle:public-pages', 'revalidate'])->name('choirs.show');
Route::get('/choirs/{song}/voices', [ChoirsApi::class, 'voices'])->where('song', '[a-z0-9-]{1,80}')->middleware(['throttle:public-pages', 'revalidate'])->name('choirs.voices.list');
Route::middleware('auth')->group(function (): void {
    Route::post('/choirs/{song}/voices', [ChoirsApi::class, 'join'])->where('song', '[a-z0-9-]{1,80}')->middleware(['age', 'throttle:idea-voices'])->name('choirs.join');
    Route::delete('/choirs/{song}/voices/mine', [ChoirsApi::class, 'leave'])->where('song', '[a-z0-9-]{1,80}')->name('choirs.leave');
});

// Song requests (N7): anyone reads them; asking and voting signed in.
Route::get('/requests', [RequestsApi::class, 'index'])->middleware('throttle:public-pages')->name('requests.list');
Route::middleware('auth')->group(function (): void {
    Route::post('/requests', [RequestsApi::class, 'store'])->middleware('throttle:song-requests')->name('requests.create');
    Route::put('/requests/{id}/vote', [RequestsApi::class, 'vote'])->middleware('throttle:likes')->name('requests.vote');
    Route::delete('/requests/{id}/vote', [RequestsApi::class, 'unvote'])->name('requests.unvote');
});

// Ideas (docs/your-tune-plan.md, step 3): the shelf for anyone; writing and singing signed in.
Route::get('/ideas', [IdeasApi::class, 'index'])->middleware(['throttle:public-pages', 'revalidate'])->name('ideas.list');
// Learning tracks (docs/plus-sales-plan.md section 2): the first song's, free with an account.
Route::post('/tracks/claim', [TracksController::class, 'claim'])->middleware(['auth', 'throttle:api'])->name('tracks.claim');
// Mix downloads (docs/plus-sales-plan.md section 7.4): an own song's mix, the first few free with an account.
Route::post('/mixes/claim', [MixesController::class, 'claim'])->middleware(['auth', 'throttle:api'])->name('mixes.claim');
// A flight of Fly the Song made into a video (docs/features.md): the first one free with an account.
Route::post('/flight-videos/claim', [FlightVideosController::class, 'claim'])->middleware(['auth', 'throttle:api'])->name('flightVideos.claim');
Route::middleware('auth')->group(function (): void {
    Route::get('/ideas/mine', [IdeasApi::class, 'mine'])->name('ideas.mine');
    Route::post('/ideas', [IdeasApi::class, 'store'])->middleware('throttle:ideas-create')->name('ideas.create');
    Route::delete('/ideas/{idea}', [IdeasApi::class, 'destroy'])->where('idea', '[A-Za-z0-9]{12}')->name('ideas.delete');
    Route::post('/ideas/{idea}/voices', [IdeasApi::class, 'startVoice'])->where('idea', '[A-Za-z0-9]{12}')->middleware(['age', 'throttle:idea-voices', 'paused:uploads'])->name('ideas.voices.create');
    Route::post('/idea-voices/{voice}/complete', [IdeasApi::class, 'completeVoice'])->whereUuid('voice')->middleware('paused:uploads')->name('ideas.voices.complete');
    Route::delete('/idea-voices/{voice}', [IdeasApi::class, 'destroyVoice'])->whereUuid('voice')->name('ideas.voices.delete');
});
Route::get('/ideas/{idea}', [IdeasApi::class, 'show'])->where('idea', '[A-Za-z0-9]{12}')->middleware(['throttle:public-pages', 'revalidate'])->name('ideas.show');
Route::get('/templates/{template}/flight-voices', FlightVoicesController::class)->name('templates.flightVoices');
Route::get('/templates/{template}/finishers', FinishersController::class)->name('templates.finishers');
Route::get('/templates/{template}', [TemplatesController::class, 'show'])->name('templates.show');

// Lend your voice (docs/lend-your-voice-plan.md, the lend_voice switch): the Wanted voices, joining
// as a volunteer, and claims; recording a claim is the beta singers' routes below.
// Lend your voice's public numbers, for marketing's page (slice 5): counts only, while it's on.
Route::get('/voices/summary', [VoicesController::class, 'summary'])->middleware(['throttle:public-pages', 'revalidate'])->name('voices.summary');
Route::middleware('auth')->prefix('voices')->name('voices.')->group(function (): void {
    Route::get('/wanted', [VoicesController::class, 'wanted'])->name('wanted');
    Route::post('/join', [VoicesController::class, 'join'])->middleware('age')->name('join');
    Route::post('/share', [VoicesController::class, 'share'])->middleware(['age', 'paused:uploads', 'throttle:voice-shares'])->name('share');
    Route::get('/claims', [VoicesController::class, 'claims'])->name('claims.list');
    Route::post('/claims', [VoicesController::class, 'claim'])->middleware('throttle:voice-claims')->name('claims.create');
    Route::delete('/claims/{claim}', [VoicesController::class, 'release'])->name('claims.delete');
});

// The school offer (docs/school-offer-plan.md, the schools switch): a teacher's class codes, and a
// student redeeming one for a free year of Plus.
Route::middleware('auth')->prefix('school')->name('school.')->group(function (): void {
    Route::get('/classes', [SchoolApi::class, 'index'])->name('classes.list');
    Route::post('/classes', [SchoolApi::class, 'store'])->middleware('age')->name('classes.create');
    Route::patch('/classes/{class}', [SchoolApi::class, 'update'])->name('classes.update');
    Route::post('/redeem', [SchoolApi::class, 'redeem'])->middleware(['age', 'throttle:school-redeem'])->name('redeem');
    // A teacher's class licences (docs/class-license-plan.md), behind class_license.
    Route::get('/licenses', [SchoolLicenses::class, 'index'])->name('licenses.list');
    Route::post('/licenses/checkout', [SchoolLicenses::class, 'checkout'])->middleware(['throttle:checkout', 'paused:checkout'])->name('licenses.checkout');
    Route::post('/licenses/invoice', [SchoolLicenses::class, 'invoice'])->middleware(['throttle:checkout', 'paused:checkout'])->name('licenses.invoice');
});

// The beta singers: an invite attaches the singer to their own account; then their parts and takes.
// Hear yourself as a choir (docs/ai-voices-build-plan.md, track B phase 3), behind own_choir (OwnChoir::ensureOn).
// A choir with friends' invite, opened signed in or not (choir together).
Route::get('/own-choir/join/{token}', [ChoirTogetherApi::class, 'show'])->middleware('throttle:public-pages')->where('token', '[A-Za-z0-9]{24,32}')->name('ownChoir.invites.show');

// The choir gallery, for anyone (docs/choir-gallery-plan.md; behind choir_gallery).
Route::get('/own-choir/gallery', [ChoirGalleryApi::class, 'index'])->middleware('throttle:public-pages')->name('ownChoir.gallery.list');
Route::get('/own-choir/gallery/{item}', [ChoirGalleryApi::class, 'show'])->middleware('throttle:public-pages')->name('ownChoir.gallery.show');
Route::middleware('auth')->prefix('own-choir')->name('ownChoir.')->group(function (): void {
    Route::post('/requests/{song}/gallery', [ChoirGalleryApi::class, 'add'])->middleware('throttle:choir-gallery-adds')->name('gallery.add');
    Route::delete('/requests/{song}/gallery', [ChoirGalleryApi::class, 'remove'])->name('gallery.remove');
    Route::post('/requests/{song}/invites', [ChoirTogetherApi::class, 'invite'])->name('invites.create');
    Route::delete('/invites/{invite}', [ChoirTogetherApi::class, 'revoke'])->name('invites.delete');
    Route::post('/join/{token}', [ChoirTogetherApi::class, 'accept'])->middleware(['age', 'throttle:take-uploads', 'paused:uploads'])->where('token', '[A-Za-z0-9]{24,32}')->name('invites.accept');
    Route::post('/members/{member}/complete', [ChoirTogetherApi::class, 'complete'])->middleware('paused:uploads')->name('members.complete');
    Route::delete('/members/{member}', [ChoirTogetherApi::class, 'leave'])->name('members.delete');
    Route::get('/', [OwnChoirApi::class, 'show'])->name('show');
    Route::delete('/', [OwnChoirApi::class, 'forget'])->name('delete');
    Route::post('/consent', [OwnChoirApi::class, 'consent'])->name('consent');
    Route::post('/requests', [OwnChoirApi::class, 'store'])->middleware(['age', 'throttle:take-uploads', 'paused:uploads'])->name('requests.create');
    Route::post('/requests/{song}/complete', [OwnChoirApi::class, 'complete'])->middleware('paused:uploads')->name('requests.complete');
    Route::post('/requests/{song}/seen', [OwnChoirApi::class, 'seen'])->name('requests.seen');
    // The choir wait (2026-11-24): held while they listen back, or started now.
    Route::post('/requests/{song}/hold', [OwnChoirApi::class, 'hold'])->middleware('throttle:60,1')->name('requests.hold');
    Route::post('/requests/{song}/start', [OwnChoirApi::class, 'start'])->name('requests.start');
    // Plus's choir settings (2026-11-23): the mix, saved at once; the singing, by a remake.
    Route::patch('/requests/{song}/sound', [OwnChoirApi::class, 'sound'])->name('requests.sound');
    Route::post('/requests/{song}/remake', [OwnChoirApi::class, 'remake'])->middleware('throttle:6,1')->name('requests.remake');
    Route::get('/requests/{song}/download', [OwnChoirApi::class, 'download'])->middleware('throttle:take-links')->name('requests.download');
    Route::delete('/requests/{song}', [OwnChoirApi::class, 'destroy'])->name('requests.delete');
    Route::delete('/voice', [OwnChoirApi::class, 'deleteVoice'])->name('voice.delete');
    Route::post('/voice/use-new', [OwnChoirApi::class, 'useNewVoice'])->name('voice.useNew');
});

Route::prefix('beta')->name('beta.')->group(function (): void {
    Route::get('/invites/{token}', [InvitesController::class, 'show'])->middleware('throttle:beta-link')->name('invite.show');
    Route::post('/invites/{token}/accept', [InvitesController::class, 'accept'])->middleware(['auth', 'throttle:beta-link'])->name('invite.accept');
    // Signed in: its blanks (the rate, the terms) are filled for the singers, not for anyone.
    Route::get('/agreement', AgreementController::class)->middleware('auth')->name('agreement.show');

    Route::middleware(['auth', 'beta'])->group(function (): void {
        Route::get('/me', [InvitesController::class, 'me'])->name('me.show');
        Route::post('/consent', [ConsentController::class, 'store'])->name('consent.create');
        Route::put('/credit', [ConsentController::class, 'update'])->name('credit.update');
        Route::get('/parts', PartsController::class)->name('parts.list');
        Route::post('/submissions', [SubmissionsController::class, 'store'])->middleware(['throttle:take-uploads', 'paused:uploads'])->name('submissions.create');
        Route::post('/submissions/{submission}/complete', [SubmissionsController::class, 'complete'])->middleware('paused:uploads')->name('submissions.complete');
        Route::post('/feedback', FeedbackController::class)->middleware('throttle:contact')->name('feedback.create');
    });

    // The AI voice licence (docs/ai-voices-build-plan.md, phase 1b): a singer whose role ended can still see it, change
    // its credit and withdraw it (accepting needs an offer, which a revoked singer no longer has).
    Route::middleware(['auth', 'beta:revoked'])->group(function (): void {
        Route::get('/ai-licence', [BetaAiLicence::class, 'show'])->name('aiLicence.show');
        Route::post('/ai-licence', [BetaAiLicence::class, 'accept'])->name('aiLicence.accept');
        Route::patch('/ai-licence', [BetaAiLicence::class, 'update'])->name('aiLicence.update');
        Route::post('/ai-licence/withdraw', [BetaAiLicence::class, 'withdraw'])->name('aiLicence.withdraw');
    });
});

Route::middleware(['auth', 'editor', 'second-factor'])->prefix('admin')->name('admin.')->group(function (): void {
    Route::get('/me', MeController::class)->name('me');
    Route::get('/overview', OverviewController::class)->name('overview');

    // Outreach (docs/outreach-plan.md): Hillel's one-to-one emails to organizations. Admin only.
    Route::middleware('admin')->prefix('outreach')->name('outreach.')->group(function (): void {
        Route::get('/', [AdminOutreach::class, 'index'])->name('list');
        Route::post('/', [AdminOutreach::class, 'store'])->name('create');
        Route::post('/import', [AdminOutreach::class, 'import'])->name('import');
        Route::get('/results', [AdminOutreach::class, 'results'])->name('results');
        Route::post('/suppressions', [AdminOutreach::class, 'suppress'])->name('suppressions.create');
        Route::patch('/messages/{message}', [AdminOutreach::class, 'editDraft'])->name('drafts.update');
        Route::delete('/messages/{message}', [AdminOutreach::class, 'discardDraft'])->name('drafts.delete');
        Route::post('/messages/{message}/send', [AdminOutreach::class, 'send'])->name('drafts.send');
        Route::post('/messages/{message}/mark-sent', [AdminOutreach::class, 'markSent'])->name('drafts.sent');
        Route::post('/messages/{message}/test', [AdminOutreach::class, 'test'])->middleware('throttle:10,1')->name('drafts.test');
        Route::post('/replies/{reply}/read', [AdminOutreach::class, 'readReply'])->name('replies.read');
        Route::get('/{target}', [AdminOutreach::class, 'show'])->name('show');
        Route::patch('/{target}', [AdminOutreach::class, 'update'])->name('update');
        Route::post('/{target}/drafts', [AdminOutreach::class, 'draft'])->name('drafts.create');
        Route::post('/{target}/replies', [AdminOutreach::class, 'logReply'])->name('replies.create');
    });

    // The beta review: editors work the queue; accepting, singers, guides and payment are the admin's.
    Route::prefix('beta')->name('beta.')->group(function (): void {
        Route::get('/submissions', [AdminBetaSubmissions::class, 'index'])->name('submissions.list');
        Route::get('/submissions/{submission}', [AdminBetaSubmissions::class, 'show'])->name('submissions.show');
        Route::post('/submissions/{submission}/open', [AdminBetaSubmissions::class, 'open'])->name('submissions.open');
        Route::post('/submissions/{submission}/retake', [AdminBetaSubmissions::class, 'retake'])->name('submissions.retake');
        Route::get('/guides', [AdminBetaGuides::class, 'index'])->name('guides.list');
        Route::get('/needs', [AdminBetaGuides::class, 'needs'])->name('needs.show');
        Route::get('/clips', AdminBetaClips::class)->name('clips.list');
        Route::get('/feedback', [AdminBetaFeedback::class, 'index'])->name('feedback.list');
        Route::post('/feedback/{feedback}/read', [AdminBetaFeedback::class, 'read'])->name('feedback.read');

        Route::middleware('admin')->group(function (): void {
            Route::get('/bar', [AdminBetaBar::class, 'show'])->name('bar.show');
            Route::patch('/bar', [AdminBetaBar::class, 'update'])->name('bar.update');
            Route::get('/singers', [AdminBetaSingers::class, 'index'])->name('singers.list');
            Route::post('/singers', [AdminBetaSingers::class, 'store'])->name('singers.create');
            Route::patch('/singers/{singer}', [AdminBetaSingers::class, 'update'])->name('singers.update');
            Route::post('/singers/{singer}/link', [AdminBetaSingers::class, 'link'])->name('singers.link');
            Route::post('/singers/{singer}/revoke', [AdminBetaSingers::class, 'revoke'])->name('singers.revoke');
            Route::post('/singers/{singer}/paid', [AdminBetaSingers::class, 'paid'])->middleware('sudo')->name('singers.paid');
            Route::post('/singers/{singer}/forget', [AdminBetaSingers::class, 'forget'])->middleware('sudo')->name('singers.forget');
            Route::post('/singers/{singer}/ai-licence', [AdminBetaSingers::class, 'offerAiLicence'])->name('singers.aiLicence.offer');
            Route::post('/singers/{singer}/assignments', [AdminBetaAssignments::class, 'store'])->name('assignments.create');
            Route::delete('/assignments/{assignment}', [AdminBetaAssignments::class, 'destroy'])->name('assignments.delete');
            Route::post('/assignments/{assignment}/again', [AdminBetaAssignments::class, 'again'])->name('assignments.again');
            Route::patch('/submissions/{submission}', [AdminBetaSubmissions::class, 'adjust'])->name('submissions.adjust');
            Route::post('/submissions/{submission}/accept', [AdminBetaSubmissions::class, 'accept'])->name('submissions.accept');
            Route::post('/submissions/{submission}/reject', [AdminBetaSubmissions::class, 'reject'])->name('submissions.reject');
            Route::post('/submissions/{submission}/publish', [AdminBetaSubmissions::class, 'publish'])->name('submissions.publish');
            Route::post('/submissions/{submission}/flight', [AdminBetaSubmissions::class, 'useInFlight'])->name('submissions.flight.use');
            Route::delete('/submissions/{submission}/flight', [AdminBetaSubmissions::class, 'removeFromFlight'])->name('submissions.flight.remove');
            Route::post('/guides/{guide}/default', [AdminBetaGuides::class, 'default'])->name('guides.default');
            Route::delete('/guides/{guide}', [AdminBetaGuides::class, 'destroy'])->middleware('sudo')->name('guides.delete');
            Route::delete('/clips/{clip}', ClipRemovalController::class)->where('clip', '[A-Za-z0-9_.:-]{1,80}')->middleware('sudo')->name('clips.delete');
        });
    });

    // AI guide voices (docs/ai-voices-build-plan.md): editors see them; withdrawing one is the admin's, in sudo.
    Route::get('/ai-voices', [AdminAiVoices::class, 'index'])->name('aiVoices.list');
    Route::post('/ai-voices/{voice}/withdraw', [AdminAiVoices::class, 'withdraw'])->middleware(['admin', 'sudo'])->name('aiVoices.withdraw');
    // The review queue (phase 1c): editors see it; deciding is the admin's.
    Route::get('/ai-guides', [AdminAiGuides::class, 'index'])->name('aiGuides.list');
    Route::post('/ai-guides/approve', [AdminAiGuides::class, 'approve'])->middleware('admin')->name('aiGuides.approve');
    // Rejecting deletes the file and purges the CDN: in sudo, as withdrawing and retiring are.
    Route::post('/ai-guides/reject', [AdminAiGuides::class, 'reject'])->middleware(['admin', 'sudo'])->name('aiGuides.reject');
    // The choir gallery's queue: editors see it; deciding is the admin's.
    Route::get('/choir-gallery', [AdminChoirGallery::class, 'index'])->name('choirGallery.list');
    Route::post('/choir-gallery/{item}', [AdminChoirGallery::class, 'decide'])->middleware('admin')->name('choirGallery.decide');

    // The trust and safety screen: the admin's alone; changes need a fresh second-factor check.
    Route::middleware('admin')->group(function (): void {
        Route::get('/flags', [FlagsController::class, 'index'])->name('flags.list');
        Route::put('/flags/{name}', [FlagsController::class, 'update'])->middleware('sudo')->name('flags.update');
        Route::get('/limits', [LimitsController::class, 'index'])->name('limits.list');
        Route::put('/limits/{limiter}/{rule}', [LimitsController::class, 'update'])->middleware('sudo')->name('limits.update');
        Route::get('/blocklist', [BlocklistController::class, 'index'])->name('blocklist.list');
        Route::post('/blocklist', [BlocklistController::class, 'store'])->middleware('sudo')->name('blocklist.create');
        Route::delete('/blocklist/{block}', [BlocklistController::class, 'destroy'])->middleware('sudo')->name('blocklist.delete');
        Route::get('/security-events', SecurityEventsController::class)->name('securityEvents.list');
        Route::get('/groups', [AdminGroups::class, 'index'])->name('groups.list');
        // A choir's plan: staff see it; a larger or founding plan is set by hand in sudo, with a reason.
        Route::get('/groups/{group}/plan', [AdminGroupPlan::class, 'show'])->name('groups.plan.show');
        Route::post('/groups/{group}/plan', [AdminGroupPlan::class, 'update'])->middleware('sudo')->name('groups.plan.update');
        Route::post('/groups/{group}/founding', [AdminGroupPlan::class, 'founding'])->middleware('sudo')->name('groups.founding.create');
        Route::get('/audit', AuditController::class)->name('audit.list');
        Route::get('/billing/disputes', DisputesController::class)->name('billing.disputes.list');
        Route::get('/reports', [AdminReports::class, 'index'])->name('reports.list');
        Route::get('/corrections', [AdminCorrections::class, 'index'])->name('corrections.list');
        Route::patch('/corrections/{correction}', [AdminCorrections::class, 'update'])->where('correction', '[A-Za-z0-9]{1,20}')->name('corrections.update');
        Route::get('/coaching/applications', [AdminCoaching::class, 'applications'])->name('coaching.applications.list');
        Route::post('/coaching/applications/{application}', [AdminCoaching::class, 'decide'])->middleware('sudo')->name('coaching.applications.decide');
        Route::put('/coaching/coaches/{coach}', [AdminCoaching::class, 'coach'])->middleware('sudo')->name('coaching.coaches.update');
        Route::get('/coaching/packs', [AdminCoaching::class, 'packs'])->name('coaching.packs.list');
        Route::post('/coaching/packs/{pack}', [AdminCoaching::class, 'decidePack'])->name('coaching.packs.decide');
        Route::get('/coaching/disputes', [AdminCoaching::class, 'disputes'])->name('coaching.disputes.list');
        Route::post('/coaching/engagements/{engagement}/refund', [AdminCoaching::class, 'refund'])->middleware('sudo')->name('coaching.refund');
        Route::get('/event-schedule', AdminEventSchedule::class)->name('eventSchedule.show');
        Route::get('/early-access', [AdminEarlyAccess::class, 'show'])->name('earlyAccess.show');
        Route::patch('/early-access', [AdminEarlyAccess::class, 'update'])->name('earlyAccess.update');
        Route::post('/early-access/replace', [AdminEarlyAccess::class, 'replace'])->middleware('sudo')->name('earlyAccess.replace');
        Route::get('/preview', [AdminEarlyAccess::class, 'show'])->defaults('label', 'preview')->name('preview.show');
        Route::patch('/preview', [AdminEarlyAccess::class, 'update'])->defaults('label', 'preview')->name('preview.update');
        Route::post('/preview/replace', [AdminEarlyAccess::class, 'replace'])->defaults('label', 'preview')->middleware('sudo')->name('preview.replace');
        Route::get('/invite', [AdminEarlyAccess::class, 'show'])->defaults('label', 'invite')->name('invite.show');
        Route::patch('/invite', [AdminEarlyAccess::class, 'update'])->defaults('label', 'invite')->name('invite.update');
        Route::post('/invite/replace', [AdminEarlyAccess::class, 'replace'])->defaults('label', 'invite')->middleware('sudo')->name('invite.replace');
        Route::get('/mudeo', [AdminMudeo::class, 'show'])->name('mudeo.show');
        Route::patch('/mudeo', [AdminMudeo::class, 'update'])->middleware('sudo')->name('mudeo.update');
        Route::post('/mudeo/import', [AdminMudeo::class, 'import'])->middleware('sudo')->name('mudeo.import');
        Route::post('/mudeo/send', [AdminMudeo::class, 'start'])->middleware('sudo')->name('mudeo.send');
        Route::post('/mudeo/test', [AdminMudeo::class, 'test'])->name('mudeo.test');
        Route::get('/mudeo/next', [AdminMudeo::class, 'next'])->name('mudeo.next');
        Route::post('/mudeo/batches', [AdminMudeo::class, 'send'])->name('mudeo.batches.create');
        Route::delete('/mudeo/batches/latest', [AdminMudeo::class, 'undo'])->name('mudeo.batches.undo');
        Route::post('/mudeo/mark', [AdminMudeo::class, 'mark'])->name('mudeo.mark');
        Route::get('/mudeo/contacts', [AdminMudeo::class, 'contacts'])->name('mudeo.contacts');
        Route::get('/gallery/held', [AdminGallery::class, 'held'])->name('gallery.held');
        Route::post('/gallery/{kind}/{id}', [AdminGallery::class, 'decide'])->whereIn('kind', ['harmony', 'comment'])->name('gallery.decide');
        Route::put('/harmonies/{harmony}/feature', [AdminGallery::class, 'feature'])->middleware('sudo')->name('harmonies.feature');
        Route::post('/gallery/harmony/{harmony}/guides', [AdminGallery::class, 'guide'])->middleware('sudo')->name('gallery.guides.create');
        Route::get('/library/held', [AdminLibrary::class, 'held'])->name('library.held');
        Route::get('/ideas/held', [AdminIdeas::class, 'held'])->name('ideas.held');
        Route::get('/requests', [RequestsApi::class, 'adminIndex'])->name('requests.list');
        Route::get('/requests/{id}/email', [RequestsApi::class, 'email'])->name('requests.email');
        Route::patch('/requests/{id}', [RequestsApi::class, 'update'])->name('requests.update');
        Route::get('/choir-voices/held', [ChoirsApi::class, 'held'])->name('choirs.voices.held');
        Route::post('/choir-voices/{voice}/approve', [ChoirsApi::class, 'approve'])->whereUuid('voice')->name('choirs.voices.approve');
        Route::post('/choir-voices/{voice}/remove', [ChoirsApi::class, 'remove'])->whereUuid('voice')->name('choirs.voices.remove');
        Route::put('/coaches/{handle}/feature', [AdminCoachDirectory::class, 'feature'])->middleware('sudo')->name('coaches.feature');
        Route::post('/ideas/{idea}', [AdminIdeas::class, 'decide'])->where('idea', '[A-Za-z0-9]{12}')->name('ideas.decide');
        Route::post('/library/{template}', [AdminLibrary::class, 'decide'])->whereUuid('template')->name('library.decide');
        Route::put('/library/{template}/feature', [AdminLibrary::class, 'feature'])->whereUuid('template')->middleware('sudo')->name('library.feature');
        Route::get('/network', [AdminNetwork::class, 'show'])->name('network.show');
        Route::get('/counts', [CountsController::class, 'show'])->name('counts.show');
        Route::get('/funnel', AdminFunnel::class)->name('funnel.show');
        Route::get('/dropoffs', AdminDropoffs::class)->name('dropoffs.show');
        Route::get('/sharing', AdminSharing::class)->name('sharing.show');
        Route::get('/choir', AdminChoirInsights::class)->name('choir.show');
        Route::get('/choir/live', AdminChoirLive::class)->name('choir.live');
        Route::get('/breadth', AdminBreadth::class)->name('breadth.show');
        Route::get('/experiments', [AdminExperiments::class, 'index'])->name('experiments.list');
        Route::get('/school', [AdminSchool::class, 'index'])->name('school.list');
        Route::get('/school/{class}', [AdminSchool::class, 'show'])->name('school.show');
        Route::patch('/school/{class}', [AdminSchool::class, 'update'])->middleware('sudo')->name('school.update');
        Route::post('/school/redemptions/{redemption}/end', [AdminSchool::class, 'end'])->middleware('sudo')->name('school.redemptions.end');
        Route::patch('/school/teachers/{teacher}', [AdminSchool::class, 'teacher'])->middleware('sudo')->name('school.teachers.update');
        Route::post('/school/partners', [AdminSchool::class, 'partner'])->middleware('sudo')->name('school.partners.create');
        Route::post('/experiments', [AdminExperiments::class, 'store'])->middleware('sudo')->name('experiments.create');
        Route::patch('/experiments/{experiment}', [AdminExperiments::class, 'update'])->where('experiment', '[a-z][a-z0-9-]{1,23}')->middleware('sudo')->name('experiments.update');
        Route::get('/live', [AdminLive::class, 'show'])->name('live.show');
        Route::get('/pulse', [AdminLive::class, 'pulse'])->name('pulse.show');
        Route::get('/growth', [AdminGrowth::class, 'overview'])->name('growth.show');
        Route::get('/growth/choirs', AdminChoirGrowth::class)->name('growth.choirs');
        Route::get('/growth/first-week', AdminFirstWeekGrowth::class)->name('growth.firstWeek');
        Route::get('/growth/flights', AdminFlightGrowth::class)->name('growth.flights');
        Route::get('/growth/coming-back', AdminComingBack::class)->name('growth.comingBack');
        Route::get('/growth/choir-plans', AdminChoirPlansGrowth::class)->name('growth.choirPlans');
        Route::get('/growth/export', AdminGrowthExport::class)->name('growth.export');
        Route::get('/growth/ai', AdminAiChoiceGrowth::class)->name('growth.ai');
        Route::get('/sources', [AdminGrowth::class, 'sources'])->name('sources.show');
        Route::get('/active', [AdminGrowth::class, 'active'])->name('active.show');
        Route::get('/reach', [AdminGrowth::class, 'reach'])->name('reach.show');
        Route::get('/revenue', [AdminGrowth::class, 'revenue'])->name('revenue.show');
        Route::get('/search', [AdminGrowth::class, 'search'])->name('search.show');
        Route::get('/cohorts', [AdminGrowth::class, 'cohorts'])->name('cohorts.show');
        Route::get('/churn', [AdminGrowth::class, 'churn'])->name('churn.show');
        Route::get('/activity', [AdminGrowth::class, 'activity'])->name('activity.show');
        Route::get('/code-watch', [AdminCodeWatch::class, 'index'])->name('codeWatch.list');
        Route::patch('/code-watch/{hit}', [AdminCodeWatch::class, 'update'])->where('hit', '[A-Za-z0-9]{1,20}')->name('codeWatch.update');
        Route::get('/diagnostics/country', [AdminDiagnostics::class, 'country'])->name('diagnostics.country');
        Route::get('/boards/flags', [AdminBoards::class, 'flags'])->name('boards.flags.list');
        Route::post('/boards/scores/{score}/review', [AdminBoards::class, 'review'])->name('boards.scores.review');
        Route::delete('/boards/scores/{score}', [AdminBoards::class, 'hide'])->middleware('sudo')->name('boards.scores.delete');
        Route::get('/singing-tests/flags', [AdminSingingTestFlags::class, 'flags'])->name('singingTests.flags.list');
        Route::post('/singing-tests/{test}/review', [AdminSingingTestFlags::class, 'review'])->name('singingTests.review');
        Route::delete('/singing-tests/{test}', [AdminSingingTestFlags::class, 'hide'])->middleware('sudo')->name('singingTests.hide');
        Route::post('/people/{person}/boards/reset', [AdminBoards::class, 'reset'])->middleware('sudo')->name('boards.reset');
        Route::put('/network/{feature}', [AdminNetwork::class, 'update'])->middleware('sudo')->name('network.update');
        Route::get('/support', [AdminSupport::class, 'index'])->name('support.list');
        Route::get('/support/{message}', [AdminSupport::class, 'show'])->name('support.show');
        Route::post('/support/{message}/reply', [AdminSupport::class, 'reply'])->name('support.reply');
        Route::patch('/support/{message}', [AdminSupport::class, 'update'])->name('support.update');
        Route::get('/appeals', [AdminSupport::class, 'appeals'])->name('appeals.list');
        Route::post('/appeals/{notice}', [AdminSupport::class, 'decide'])->middleware('sudo')->name('appeals.decide');
        Route::get('/social', [AdminSocial::class, 'index'])->name('social.list');
        Route::post('/social/harmonies/{harmony}', [AdminSocial::class, 'feature'])->name('social.feature');
        Route::post('/social/{post}/approve', [AdminSocial::class, 'approve'])->middleware('sudo')->name('social.approve');
        Route::post('/social/{post}/cancel', [AdminSocial::class, 'cancel'])->name('social.cancel');
        Route::post('/social/{post}/retry', [AdminSocial::class, 'retry'])->name('social.retry');
        Route::get('/books', [AdminBooks::class, 'show'])->name('books.show');
        Route::post('/books', [AdminBooks::class, 'connect'])->middleware(['sudo', 'throttle:books-connect'])->name('books.connect');
        Route::delete('/books', [AdminBooks::class, 'destroy'])->middleware('sudo')->name('books.delete');
        Route::get('/books/records', [AdminBooks::class, 'records'])->name('books.records.list');
        Route::post('/books/records/{record}/retry', [AdminBooks::class, 'retry'])->name('books.records.retry');
        Route::post('/books/plus-invoices', [AdminBooks::class, 'invoice'])->middleware('sudo')->name('books.plusInvoices.create');
        Route::post('/harmonies/{harmony}/hide', [AdminReports::class, 'hide'])->name('harmonies.hide');
        Route::post('/harmonies/{harmony}/restore', [AdminReports::class, 'restore'])->name('harmonies.restore');
        Route::post('/harmonies/{harmony}/remove', [AdminReports::class, 'remove'])->middleware('sudo')->name('harmonies.remove');

        Route::get('/people', [PeopleController::class, 'index'])->name('people.list');
        Route::get('/people/countries', [PeopleController::class, 'countries'])->name('people.countries');
        Route::get('/people/{person}', [PeopleController::class, 'show'])->name('people.show');
        Route::get('/people/{person}/payment', [PeopleController::class, 'payment'])->name('people.payment');
        Route::post('/people/{person}/songs', GiveSongController::class)->middleware(['admin', 'sudo'])->name('people.songs.create');
        Route::middleware('sudo')->group(function (): void {
            Route::post('/people/{person}/suspend', [PeopleController::class, 'suspend'])->name('people.suspend');
            Route::post('/people/{person}/unsuspend', [PeopleController::class, 'unsuspend'])->name('people.unsuspend');
            Route::put('/people/{person}/trust', [PeopleController::class, 'trust'])->name('people.trust.update');
            Route::put('/people/{person}/store-tester', [PeopleController::class, 'storeTester'])->name('people.storeTester.update');
            Route::get('/store-testers', [PeopleController::class, 'storeTesters'])->name('storeTesters.list');
            Route::post('/people/{person}/recover', [PeopleController::class, 'recover'])->name('people.recover');
            Route::post('/people/{person}/refund', [PeopleController::class, 'refund'])->name('people.refund');
        });
    });
});
