<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Auth;

use App\Actions\Beta\AcceptInvite;
use App\Actions\Counts\Funnel;
use App\Actions\Counts\RecordCounts;
use App\Actions\OwnChoir\ChoirTogether;
use App\Actions\Users\RegisterWithPassword;
use App\Actions\Users\ResendVerification;
use App\Actions\Users\ResetPassword;
use App\Actions\Users\SignInWithPassword;
use App\Actions\Users\StartPasswordReset;
use App\Actions\Users\VerifyByCode;
use App\Actions\Users\VerifyEmail;
use App\Enums\SecurityEventType;
use App\Exceptions\Refusal;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\EmailRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Auth\SignInRequest;
use App\Http\Requests\Auth\TokenRequest;
use App\Http\Requests\Auth\VerifyCodeRequest;
use App\Http\Resources\AccountResource;
use App\Models\User;
use App\Rules\StrongPassword;
use App\Services\Cloudflare\Turnstile;
use App\Services\EventSchedule\EventSchedule;
use App\Support\Accounts\Age;
use App\Support\Accounts\AiChoice;
use App\Support\Accounts\BetaPass;
use App\Support\Accounts\Sessions;
use App\Support\Accounts\SignInProviders;
use App\Support\Accounts\SignInSession;
use App\Support\Accounts\SignUpBrowser;
use App\Support\AiVoices\AiGuides;
use App\Support\AiVoices\AiMark;
use App\Support\Flags;
use App\Support\Gifts\GiftSongs;
use App\Support\Languages\Languages;
use App\Support\Media\Instruments;
use App\Support\Mixes\MixAccess;
use App\Support\OwnChoir\ChoirGallery;
use App\Support\OwnChoir\OwnChoir;
use App\Support\Rights\RightsHere;
use App\Support\Sharing\Flight;
use App\Support\Sharing\FlightVideos;
use App\Support\SingingTest\SingingTests;
use App\Support\Site\PlusFeatures;
use App\Support\Templates\FlySong;
use App\Support\Templates\SheetImport;
use App\Support\Tracks\TrackAccess;
use App\Support\Trust\Blocklist;
use App\Support\Trust\Country;
use App\Support\Trust\SecurityLog;
use App\Support\Usage\PartLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;

/**
 * auth.*: email accounts, signing in and out (contract/api.md, "Accounts and sign-in"). Sign-up,
 * resend and reset answer the same whether or not an address has an account.
 */
final class AuthController extends Controller
{
    public function __construct(private readonly SignInSession $signInSession) {}

    public function config(Request $request, Flags $flags, Turnstile $turnstile, EventSchedule $eventSchedule, Languages $languages): JsonResponse
    {
        $paused = $flags->value('pause_signups');

        // The app asks this on every start: once a day, the signed-in account's country.
        if (($user = $request->user()) instanceof User) {
            Country::daily($user, $request);
        }

        // How often the app starts without a country (Cloudflare's XX, Tor's T1), which geo_rights treats by every
        // country's strictest rule: its share against cfg_country decides whether that rule stays (the coordinator,
        // 2026-11-13). The two letters only, as every count keeps them.
        $country = Country::of($request);
        app(RecordCounts::class)->server($country === null ? 'cfg_no_country' : 'cfg_country', $user instanceof User, $country);

        return response()->json(['data' => [
            // Apple and Google only with all their settings (SignInProviders); Event Schedule only once
            // its OAuth client is set up (or locally, its fake).
            'methods' => [...SignInProviders::offered(), ...($eventSchedule->configured() ? ['event_schedule'] : []), 'password'],
            'signups' => match ($paused) {
                'password' => 'password_paused',
                'all' => 'paused',
                default => 'open',
            },
            'turnstileSiteKey' => $turnstile->siteKey(),
            'passwordMinLength' => StrongPassword::MIN,
            // English and each language switched on: the ones the app offers and follows the browser into.
            'languages' => $languages->offered(),
            // The songs withheld where the visitor is (docs/geo-rights-plan.md): the app leaves them out and a course
            // step sings its altSong instead. Never the country itself. Empty while geo_rights is off.
            'withheldSongs' => app(RightsHere::class)->withheldSlugs($country ?? ''),
            // Before launch, for someone not let in yet (no beta pass, not signed in): the app shows
            // only signing in and the invite pages.
            'comingSoon' => config('app.coming_soon') === true && ! BetaPass::valid($request) && $request->user() === null,
            // Before launch, for everyone (comingSoon is false for anyone let in): the app shows
            // the draft songs until then.
            'prelaunch' => config('app.coming_soon') === true,
            // Where the apps find the instrument samples' index; null where instruments are off or none is uploaded yet.
            'instrumentsIndexUrl' => config('templates.instruments') === true ? Instruments::listedIndexUrl() : null,
            // A self-hosted install (config/selfhost.php): every account has Plus, so no Plus screens.
            'selfHosted' => config('selfhost.enabled') === true,
            // Whether the app sends its anonymous usage counts (counts.create).
            'usageCounts' => config('counts.enabled') === true,
            // The funnel's running A/B experiment (App\Actions\Counts\Funnel): a new device draws an arm
            // at its first open while `enrol` is true. Null when none runs or counts are off.
            'experiment' => app(Funnel::class)->current(),
            // Every running experiment, for the app's experiment(id) (docs/experiments-plan.md): its
            // arms and weights, whether new devices still join, who may, and which it excludes.
            'experiments' => app(Funnel::class)->running(),
            // Whether coaches can apply (the coach_signup switch), for the app's and the site's Apply.
            'coachSignup' => $flags->on('coach_signup'),
            // Hum a tune in the app (the your_tune switch, which also turns the site's page to "now").
            'humTune' => $flags->on('your_tune'),
            // Ideas in the app (the ideas switch), so the app never probes ideas.list while it's closed.
            'ideas' => $flags->on('ideas'),
            // The Plus courses (the plus_courses switch), for a signed-out visitor too, who can try
            // a live course's free first lesson (account.plusCourses adds staff before it opens).
            'plusCourses' => $flags->on('plus_courses'),
            // Sheet music import in the app (the sheet_import switch: everyone, or choir directors only); staff see it
            // before (account).
            'sheetImport' => app(SheetImport::class)->open($request->user()),
            // Lend your voice (the lend_voice switch): volunteers claim the missing real voices.
            'lendVoice' => $flags->on('lend_voice'),
            // AI guide voices (the ai_voices switch, read for this account: docs/ai-voices-build-plan.md).
            'aiVoices' => AiGuides::on($request->user() instanceof User ? $request->user() : null),
            // Hear yourself as a choir (the own_choir switch, read for this account: track B).
            'ownChoir' => OwnChoir::on($request->user() instanceof User ? $request->user() : null),
            // On their own songs from the creator too (own_choir_songs).
            'ownChoirSongs' => OwnChoir::songsOn($request->user() instanceof User ? $request->user() : null),
            'ownChoirTogether' => ChoirTogether::on($request->user() instanceof User ? $request->user() : null),
            // The AI marking the app writes into its own exports holding an AI voice (EU AI Act Article 50).
            'aiMark' => AiMark::forApp(),
            // Plus's numbers as the site's Plus words give them, so the app's Plus page never types its own.
            'plusLimits' => PlusFeatures::limits(),
            // AI as a choice (docs/ai-optional-plan.md): while on, the app honours each account's setting.
            'aiOptional' => AiChoice::on(),
            // Send it to someone: the switch and the songs open where the visitor is (none while off). The name stays on the device.
            'gifts' => $flags->on('gifts'),
            'giftSongs' => GiftSongs::forApp($country ?? ''),
            // The choir ready email, and the app's words promising it, come on together (the choir_email switch).
            'choirEmail' => $flags->on('choir_email'),
            // Guided voice capture: the held notes beside the slow tune (the guided_capture switch).
            'guidedCapture' => $flags->on('guided_capture'),
            // Contact us, made easier (docs/feedback-plan.md): guests without an email, and the new ways in.
            'feedback2' => $flags->on('feedback2'),
            // Song pieces, phase 2: the offer of the whole song, never without the pieces it follows.
            'songOffer' => $flags->on('song_offer') && $flags->on('song_pieces'),
            // The singing test and its boards (docs/singing-test-v1.md), for this account first.
            'singingTest' => SingingTests::on($request->user() instanceof User ? $request->user() : null),
            // The choir gallery (docs/choir-gallery-plan.md): its switch for this account, and the sheet's version.
            'choirGallery' => ['on' => ChoirGallery::on($request->user() instanceof User ? $request->user() : null), 'consentVersion' => ChoirGallery::consentVersion()],
            'singingTestBoards' => SingingTests::boardsOn($request->user() instanceof User ? $request->user() : null),
            // Song requests (the song_requests switch); staff see them before (account.songRequests).
            'songRequests' => $flags->on('song_requests'),
            // Practise the set (Brief H): everyone once the switch is on, staff before (Hillel's iPhone pass).
            // Song pieces in lessons (docs/song-snippets-plan.md, phase 1).
            'songPieces' => $flags->on('song_pieces'),
            'practiceSet' => $flags->on('practice_set') || ($request->user() instanceof User && ($request->user()->is_admin || $request->user()->is_editor)),
            // The next part of your song: everyone once the switch is on, staff before.
            'nextPart' => $flags->on('next_part') || ($request->user() instanceof User && ($request->user()->is_admin || $request->user()->is_editor)),
            // A flight of Fly the Song shared as it was sung (the flight_shares switch, read for this account).
            'flightShares' => $flags->onFor(Flight::FLAG, $request->user() instanceof User ? $request->user() : null),
            // Fly the Song open to this visitor (the fly_song switch, read for this account): the game, and the app's ways in.
            'flySong' => $flags->onFor(FlySong::FLAG, $request->user() instanceof User ? $request->user() : null),
            // Its song waits for a new singer on a speaker (the fly_waits switch, on from the start; docs/fly-easy-plan.md, 6).
            'flyWaits' => $flags->onFor('fly_waits', $request->user() instanceof User ? $request->user() : null),
            // And comes to one who has lost its key (the fly_key switch; docs/kite-game-plan.md, "The key follows a singer who has lost it").
            'flyKey' => $flags->onFor('fly_key', $request->user() instanceof User ? $request->user() : null),
            // Play along on guitar or ukulele (docs/play-along-plan.md): everyone once the switch is on, staff before.
            'playAlong' => $flags->on('play_along') || ($request->user() instanceof User && ($request->user()->is_admin || $request->user()->is_editor)),
            'schools' => $flags->on('schools'),
            // Teaming up is Plus (the plus_teams switch, docs/pricing-plan.md): the app asks for Plus before Start a group and
            // Invite singers, and shows paused songs and choirs, only while it's on.
            'plusTeams' => $flags->on('plus_teams'),
            // Shared private arrangements need everyone's own Plus (the plus_private switch, Hillel 2026-11-17): the app
            // shows the Plus sheet on opening one without Plus, and says so on the Plus page, only while it's on.
            'plusPrivate' => $flags->on('plus_private'),
            // A library song's practice-track MP3 is Plus while it's on (the app's gate; playing stays free).
            'tracksPlus' => $flags->on('tracks_plus'),
            // What they may take away (the first song free, their choirs' songs); null for a guest or while it's off.
            'tracks' => TrackAccess::forApp($user instanceof User ? $user : null),
            // Own-song mix downloads (docs/plus-sales-plan.md section 7.4): used, the limit (null with Plus) and which songs.
            'mixes' => app(MixAccess::class)->forApp($user instanceof User ? $user : null),
            // A flight of Fly the Song as a video: the take the free one was made of, and the limit (null with Plus); null for a guest.
            'flightVideo' => app(FlightVideos::class)->forApp($user instanceof User ? $user : null),
            // Parts on your own songs (the part_limit switch; docs/plus-value-plan.md, feature 1): the limit (null with Plus), the
            // day it went on and their own arrangements a choir plan covers, for the Plus sheet before a third part; null while off.
            'partLimit' => app(PartLimit::class)->forApp($user instanceof User ? $user : null),
            // The features in early access now (docs/plus-value-plan.md, feature 11), by their switch's name: Settings offers Try
            // new features early only while there is one, so it never promises what isn't there.
            'earlyAccess' => $flags->inEarlyAccess(),
            // Choir seats (the choir_seats switch, docs/choir-seats-plan.md): the app shows the director's seat panel, the
            // seats moment before Start a group and an unseated member's "Ask your director", only while it's on.
            'choirSeats' => $flags->on('choir_seats'),
            // Teachers buy class licences themselves (docs/class-license-plan.md): both switches on.
            'classLicense' => $flags->on('schools') && $flags->on('class_license'),
            // The browser error reporter's DSN (public by design: its envelopes come to /log/errors).
            'sentryDsn' => is_string($dsn = config('sentry.browser_dsn')) && $dsn !== '' ? $dsn : null,
        ]]);
    }

    public function register(RegisterRequest $request, RegisterWithPassword $register, Blocklist $blocklist, SecurityLog $securityLog): JsonResponse
    {
        if (($block = $blocklist->find(email: (string) $request->validated('email'), ip: $request->ip())) !== null) {
            $securityLog->record(SecurityEventType::Blocked, null, $request->ip(), ['where' => 'sign_up', 'block' => $block->id]);

            throw new Refusal(403, 'blocked');
        }

        // Under 13: refused, and nothing kept (not even their answer).
        $birth = ['month' => (int) $request->validated('birthMonth'), 'year' => (int) $request->validated('birthYear')];

        Age::ensureOldEnough($birth['month'], $birth['year']);

        // A bot: the honeypot filled, or the form sent in under 2 seconds (timed on the device, so
        // no clock skew). Same answer, nothing done.
        $elapsedMs = $request->validated('elapsedMs');
        $tooQuick = is_int($elapsedMs) && $elapsedMs < 2000;

        // The browser (or app) that signs up: its confirm link keeps the password only back here.
        [$browserHash, $cookie] = SignUpBrowser::start($request);

        if ($request->validated('nickname') === null && ! $tooQuick) {
            $invite = $request->validated('invite');
            $early = $request->validated('early');
            $register->handle((string) $request->validated('name'), (string) $request->validated('email'), (string) $request->validated('password'), $request->validated('ref'), app()->getLocale(), $request->ip(), $birth, is_string($invite) && $invite !== '' ? $invite : null, is_string($early) && $early !== '' ? $early : null, Country::of($request), $browserHash, self::doneLessons($request->validated('doneLessons')), $request->validated('aiFeatures') !== null ? $request->boolean('aiFeatures') : null, is_string($source = $request->validated('aiFeaturesSource')) ? $source : null, self::intended($request->validated('intended')), is_string($zone = $request->validated('timezone')) ? $zone : null, $cookie !== null);
        }

        // Whether the page can take the email's code goes by the browser alone, never by the address.
        $answer = $this->checkEmail($cookie !== null);

        return $cookie !== null ? $answer->withCookie($cookie) : $answer;
    }

    /**
     * The lessons a signed-out device finished, for the verification mail's next lesson.
     *
     * @return list<string>
     */
    private static function doneLessons(mixed $sent): array
    {
        return array_values(array_filter(is_array($sent) ? $sent : [], 'is_string'));
    }

    /** The path in the app to open once verified, as sent (EmailTokens checks it when the link is made). */
    private static function intended(mixed $sent): ?string
    {
        return is_string($sent) && $sent !== '' ? $sent : null;
    }

    public function verify(TokenRequest $request, VerifyEmail $verify, AcceptInvite $acceptInvite): JsonResponse
    {
        // "Sign in as x@y?" first, when another account is signed in here or it's opened elsewhere.
        if (! $request->boolean('confirm') && ($email = $verify->confirmFor((string) $request->validated('token'), $request->user(), SignUpBrowser::hash($request))) !== null) {
            throw new Refusal(409, 'confirm_sign_in', ['email' => $email]);
        }

        $verified = $verify->handle((string) $request->validated('token'), SignUpBrowser::hash($request));
        $this->signInSession->start($request, $verified->user, 'verify');
        // The beta invite the sign-up carried, now that the address is proven.
        $acceptInvite->pending($verified->user);

        // And where to go next: the lesson the sign-up came from (a new tab has lost the app's own `next`).
        return (new AccountResource($verified->user))->additional(['intended' => $verified->intended])->response();
    }

    /** The code from the same email, typed where the sign-up was made: what its link does there. */
    public function verifyCode(VerifyCodeRequest $request, VerifyByCode $verify, AcceptInvite $acceptInvite): JsonResponse
    {
        $verified = $verify->handle((string) $request->validated('code'), SignUpBrowser::cookieHash($request));
        $this->signInSession->start($request, $verified->user, 'verify');
        $acceptInvite->pending($verified->user);

        return (new AccountResource($verified->user))->additional(['intended' => $verified->intended])->response();
    }

    public function resend(EmailRequest $request, ResendVerification $resend): JsonResponse
    {
        $withCode = $request->validated('signupKey') === null && SignUpBrowser::cookieHash($request) !== null;
        $resend->handle((string) $request->validated('email'), $request->ip(), SignUpBrowser::hash($request), self::doneLessons($request->validated('doneLessons')), self::intended($request->validated('intended')), $withCode);

        return $this->checkEmail($withCode);
    }

    public function signIn(SignInRequest $request, SignInWithPassword $signIn, Blocklist $blocklist, SecurityLog $securityLog): AccountResource
    {
        if (($block = $blocklist->find(email: (string) $request->validated('email'), ip: $request->ip())) !== null) {
            $securityLog->record(SecurityEventType::Blocked, null, $request->ip(), ['where' => 'sign_in', 'block' => $block->id]);

            throw new Refusal(403, 'blocked');
        }

        $user = $signIn->handle((string) $request->validated('email'), (string) $request->validated('password'), $request->ip());
        $this->signInSession->start($request, $user, 'password');

        return new AccountResource($user);
    }

    public function signOut(Request $request, Sessions $sessions): Response
    {
        $user = $request->user();

        if ($user instanceof User) {
            $sessions->endHere($user, $request);
        }

        // This device only: the others stay remembered (signing out everywhere rotates the token).
        Auth::logoutCurrentDevice();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    public function signOutEverywhere(Request $request, Sessions $sessions): Response
    {
        $user = $request->user();

        if ($user instanceof User) {
            $sessions->endAll($user);
        }

        return $this->signOut($request, $sessions);
    }

    public function forgot(EmailRequest $request, StartPasswordReset $start, Blocklist $blocklist): JsonResponse
    {
        if ($blocklist->find(email: (string) $request->validated('email'), ip: $request->ip()) === null) {
            $start->handle((string) $request->validated('email'));
        }

        return $this->checkEmail();
    }

    public function reset(ResetPasswordRequest $request, ResetPassword $reset, AcceptInvite $acceptInvite): AccountResource
    {
        $user = $reset->handle((string) $request->validated('email'), (string) $request->validated('token'), (string) $request->validated('password'), $request->ip());
        $this->signInSession->start($request, $user, 'reset');
        // Signing up again over an unverified account ends here (the set-password link).
        $acceptInvite->pending($user);

        return new AccountResource($user);
    }

    private function checkEmail(?bool $code = null): JsonResponse
    {
        return response()->json(['data' => ['status' => 'check_email', ...($code !== null ? ['code' => $code] : [])]], 202);
    }
}
