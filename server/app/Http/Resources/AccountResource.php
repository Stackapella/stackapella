<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\BetaSinger;
use App\Models\EmailToken;
use App\Models\User;
use App\Support\Accounts\Age;
use App\Support\Admin\AdminGate;
use App\Support\Flags;
use App\Support\Gallery\Gallery;
use App\Support\Legal\Terms;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\NewsEmails;
use App\Support\Push\AppPushes;
use App\Support\Usage\Plans;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * The signed-in person's own account (contract/schemas/account.json).
 *
 * @property User $resource
 */
final class AccountResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $this->resource;
        $plan = app(Plans::class)->plan($user);
        $pending = EmailToken::query()->where('user_id', $user->id)->where('purpose', EmailToken::EMAIL_CHANGE)->whereNull('used_at')->where('expires_at', '>', now())->value('email');

        return [
            'id' => $user->sqid(),
            'name' => $user->name,
            'handle' => $user->handle,
            'email' => $user->email,
            'emailVerified' => $user->email_verified_at !== null,
            'pendingEmail' => is_string($pending) ? $pending : null,
            'locale' => $user->locale,
            // Null until they choose a theme (the device's own choice stands until then).
            // (A choice made before accents came reads as the palette's own.)
            'appearance' => $user->appearance !== null ? [...User::APPEARANCE_DEFAULT, ...$user->appearance] : null,
            // Breadth: the features they've tried and the day each was first used ({} when none).
            'tried' => (object) ($user->tried ?? []),
            // The account's first day (Y-m-d): a signed-in device's returns count from it (account.back.create).
            'firstDay' => $user->firstDay(),
            // "What should we call you?" answered or skipped: asked once (Hillel, 2026-12-02).
            'nameAsked' => ($user->getAttributes()['name_asked_at'] ?? null) !== null,
            // Play along's I play: { instrument, leftHanded }, or null for just singing.
            'play' => isset($user->getAttributes()['play']) ? $user->play : null,
            // The gallery (N1): their public profile, and what it lets them do (never their level).
            'publicProfile' => $user->public_profile_at !== null,
            // Hide profile: others see "Anonymous", with no handle, picture or profile page.
            'hideProfile' => (bool) ($user->getAttributes()['hide_profile'] ?? false),
            // The leaderboards: their initials, and whether boards show them or the name.
            'initials' => $user->getAttributes()['initials'] ?? null,
            'boardsName' => (string) ($user->getAttributes()['boards_name'] ?? 'name'),
            'ideaEmails' => (bool) ($user->getAttributes()['idea_emails'] ?? true),
            // Push to the apps (account.devices.push.update): each bell kind, on unless turned off.
            'pushTypes' => (object) AppPushes::settings($user)['types'],
            'quietHours' => AppPushes::settings($user)['quietHours'],
            'gallery' => app(Gallery::class)->abilities($user),
            'timezone' => $user->timezone,
            'bio' => $user->bio,
            'avatarUrl' => $user->avatar_key !== null ? Storage::disk('media')->url($user->avatar_key) : null,
            'xHandle' => $user->x_handle,
            'blueskyHandle' => $user->bluesky_handle,
            'methods' => ['google' => $user->google_id !== null, 'apple' => $user->apple_id !== null, 'eventSchedule' => $user->event_schedule_id !== null, 'password' => $user->password !== null],
            // 18 and over (by their birth month and year, or as they said), and whether they've
            // given when they were born; the date itself is never sent.
            'isAdult' => ($user->getAttributes()['adult_confirmed_at'] ?? null) !== null,
            // On the worldwide part leaderboards (boards.global.update; 18 and over).
            'boardsGlobal' => ($user->getAttributes()['board_global_at'] ?? null) !== null,
            'birthGiven' => Age::given($user),
            // AI features (docs/ai-optional-plan.md): true, false or null (not asked); the band kept for the app's counts.
            'aiFeatures' => $user->ai_features,
            // Where it came from: `existing` is an older account kept on, never a choice (2026-11-24).
            'aiFeaturesSource' => $user->ai_features_source,
            'ageBand' => $user->age_band,
            // Email me when my choir is ready: on unless they turned it off.
            'choirEmail' => (bool) ($user->getAttributes()['choir_email'] ?? true),
            // Which emails come, each a switch in Settings (Hillel, 2026-12-06); what they ask for always comes.
            'emails' => MailPreferences::view($user),
            // News by email, off until they turn it on; null where it isn't offered (NewsEmails).
            'newsEmails' => NewsEmails::view($user),
            'heardFrom' => $user->heard_from,
            'plan' => $plan,
            // The Plus badge beside their name on a shared song's page: on unless they turned it off (HarmonyFacts::plusBadge).
            'showPlusBadge' => (bool) ($user->getAttributes()['show_plus_badge'] ?? true),
            // Trying new features early: their choice, in force only while they have Plus (kept, so it's back when Plus is).
            'earlyAccess' => $plan === 'plus' && (bool) ($user->getAttributes()['early_access'] ?? false),
            // A live beta singer: the app shows "Your beta parts" and sends waiting takes.
            // A display hint only (the admin's version badge); nothing is granted by it.
            'staff' => $user->is_admin ? 'admin' : ($user->is_editor ? 'editor' : null),
            // The Admin link: only for someone passing the whole admin gate in this session (the
            // database flag, the listed Google id, and a verified Google sign-in now). A convenience:
            // /admin checks the gate itself.
            'admin' => app(AdminGate::class)->isAdmin($user, $request->hasSession() ? $request->session() : null),
            // Whether the app shows the Plus courses: everyone once plus_courses is on, staff before.
            // The terms of use they agreed to, and the current version (a new one asks once).
            'terms' => Terms::of($user),
            'plusCourses' => app(Flags::class)->on('plus_courses') || $user->is_admin || $user->is_editor,
            // Song requests: everyone once the switch is on, staff before (Hillel tries them first).
            'songRequests' => app(Flags::class)->on('song_requests') || $user->is_admin || $user->is_editor,
            'betaSinger' => BetaSinger::query()->where('user_id', $user->id)->whereNull('revoked_at')->whereNull('forgotten_at')->exists(),
            'createdAt' => $user->created_at?->utc()->toIso8601ZuluString(),
        ];
    }
}
