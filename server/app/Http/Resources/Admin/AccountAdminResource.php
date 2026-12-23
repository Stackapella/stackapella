<?php

declare(strict_types=1);

namespace App\Http\Resources\Admin;

use App\Enums\OwnChoirStatus;
use App\Enums\SecurityEventType;
use App\Models\AuditLog;
use App\Models\BetaSinger;
use App\Models\Group;
use App\Models\Harmony;
use App\Models\OwnChoirMember;
use App\Models\OwnChoirRequest;
use App\Models\Project;
use App\Models\Score;
use App\Models\SecurityEvent;
use App\Models\Take;
use App\Models\Template;
use App\Models\User;
use App\Models\UserLearning;
use App\Support\Billing\BillingState;
use App\Support\Gallery\Gallery;
use App\Support\Http\Hosts;
use App\Support\OwnChoir\OwnChoir;
use App\Support\Trust\TrustLevel;
use App\Support\Usage\Plans;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Someone's account as the admin sees it (contract/schemas/admin.account.json). Load it through
 * query(), which adds when they last signed in.
 *
 * @property User $resource
 */
final class AccountAdminResource extends JsonResource
{
    /** Where a take was sung when it was flown in Fly the Song (takes.source). */
    private const FLIGHT = 'flight';

    /** Seconds after a flight in which its own song and score are still being saved: the flight is what they did. */
    private const FLIGHT_SAVES = 300;

    private bool $detail = false;

    /**
     * @return Builder<User>
     */
    public static function query(): Builder
    {
        return User::query()->select('users.*')->withCount([
            // A flight of Fly the Song is a take too (takes.source): counted by itself, so the two never say one recording twice.
            'takes as ready_takes_count' => fn ($query) => $query->where('status', Take::READY)->whereNull('source'),
            'takes as flights_count' => fn ($query) => $query->where('status', Take::READY)->where('source', self::FLIGHT),
        ])->addSelect(['last_sign_in_at' => SecurityEvent::query()
            ->select('created_at')
            ->whereColumn('security_events.user_id', 'users.id')
            ->where('type', SecurityEventType::SignIn)
            ->orderByDesc('id')
            ->limit(1),
            // Last seen on any of their browsers or devices (each request touches it at most daily).
            'last_active_at' => DB::table('user_devices')->selectRaw('max(last_seen_at)')->whereColumn('user_devices.user_id', 'users.id'),
            // The same for Admin > People's "last seen first", never null (a list pages on by it): never seen is last.
            'active_order' => DB::table('user_devices')->selectRaw("coalesce(max(last_seen_at), '1970-01-01 00:00:00')")->whereColumn('user_devices.user_id', 'users.id'),
            'beta_singer_id' => BetaSinger::query()->select('id')->whereColumn('beta_singers.user_id', 'users.id')->limit(1),
            // Usage, as counts and times only (Hillel's "stats about each person"): never what's in them.
            'songs_count' => Project::query()->selectRaw('count(*)')->whereColumn('projects.user_id', 'users.id')->whereNull('binned_at'),
            'last_take_at' => Take::query()->selectRaw('max(created_at)')->whereColumn('takes.user_id', 'users.id')->whereNull('source'),
            'last_flight_at' => Take::query()->selectRaw('max(created_at)')->whereColumn('takes.user_id', 'users.id')->where('source', self::FLIGHT),
            'last_practice_at' => Score::query()->selectRaw('max(recorded_at)')->whereColumn('scores.user_id', 'users.id'),
            'last_song_at' => Project::query()->selectRaw('max(updated_at)')->whereColumn('projects.user_id', 'users.id'),
            'last_share_at' => Harmony::query()->selectRaw('max(created_at)')->whereColumn('harmonies.user_id', 'users.id'),
            // Their AI choir songs (Hillel, 2026-11-23: "include AI choir and any other relevant features"): their own
            // songs made, not a friend's parts or a remake; and when they last asked for any.
            'choirs_made_count' => self::choirsMade()->selectRaw('count(*)')->whereColumn('own_choir_requests.user_id', 'users.id'),
            'last_choir_at' => OwnChoirRequest::query()->selectRaw('max(created_at)')->whereColumn('own_choir_requests.user_id', 'users.id'),
            // Shares made (a replacement on its way is the same share).
            'shares_count' => Harmony::query()->selectRaw('count(*)')->whereColumn('harmonies.user_id', 'users.id')->whereNull('replaces_id')])
            ->with('learning');
    }

    /**
     * A person's own AI choir songs made: not a friend's parts, not a remake, whatever became of them after.
     *
     * @return Builder<OwnChoirRequest>
     */
    public static function choirsMade(): Builder
    {
        return OwnChoirRequest::query()->whereNull('parent_request_id')->where('remake', false)->whereNotNull('ready_at');
    }

    /** The songs staff gave on the person page, newest first, at most this many. */
    public const GIVEN_MAX = 50;

    /**
     * The person page's own fields too: their plan, what they've made public, and the songs staff
     * gave them (never their recordings, their own private songs or birth date).
     */
    public function detailed(): self
    {
        $this->detail = true;

        return $this;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $this->resource;
        $lastSignIn = $user->getAttribute('last_sign_in_at');
        $lastActive = $user->getAttribute('last_active_at');

        return [
            'id' => $user->sqid(),
            'name' => $user->name,
            'handle' => $user->handle,
            'email' => $user->email,
            'emailVerified' => $user->email_verified_at !== null,
            // Apple's Hide My Email: support can see the relay address (the operations plan).
            'appleRelay' => $user->email !== null && str_ends_with($user->email, '@privaterelay.appleid.com'),
            'methods' => ['google' => $user->google_id !== null, 'apple' => $user->apple_id !== null, 'eventSchedule' => $user->event_schedule_id !== null, 'password' => $user->password !== null],
            'staff' => $user->is_admin ? 'admin' : ($user->is_editor ? 'editor' : null),
            'plan' => $this->detail ? $this->planNow($user) : self::rowPlan($user),
            // Plus paid by invoice (M10), until this time.
            'plusPaidUntil' => $user->plus_paid_until?->utc()->toIso8601ZuluString(),
            // Their sandbox store purchases give Plus (App Review, TestFlight), since then.
            'storeTesterSince' => $user->store_tester_at?->utc()->toIso8601ZuluString(),
            'trustLevel' => app(TrustLevel::class)->of($user),
            'trustOverride' => $user->trust_level_override,
            'trustNote' => $user->trust_note,
            'suspendedAt' => $user->suspended_at?->utc()->toIso8601ZuluString(),
            'ref' => $user->ref,
            'heardFrom' => $user->heard_from,
            'createdAt' => $user->created_at?->utc()->toIso8601ZuluString(),
            'lastSignInAt' => $lastSignIn !== null ? Carbon::parse((string) $lastSignIn)->utc()->toIso8601ZuluString() : null,
            'lastActiveAt' => $lastActive !== null ? Carbon::parse((string) $lastActive)->utc()->toIso8601ZuluString() : null,
            // 18 or over, under, or not known (no birth date given): never the date itself.
            'adult' => $user->adult_confirmed_at !== null ? true : ($user->birth_year !== null ? false : null),
            'betaSinger' => $user->getAttribute('beta_singer_id') !== null,
            'country' => $user->country,
            'stats' => $this->stats($user),
            ...($this->detail ? $this->detail($user) : []),
        ];
    }

    /**
     * How much they use the app, never what they made: the list's few, the person page's more.
     *
     * @return array<string, mixed>
     */
    private function stats(User $user): array
    {
        $progress = (array) ($user->relationLoaded('learning') ? $user->learning?->progress : UserLearning::query()->where('user_id', $user->id)->value('progress'));
        $lessons = array_filter((array) ($progress['lessons'] ?? []), 'is_array');
        $weeks = (array) ($progress['weeks'] ?? []);
        // Weeks in a row as the app shows them: a run that ended before last week is none.
        $monday = now()->startOfWeek();
        $streak = in_array($weeks['last'] ?? null, [$monday->toDateString(), $monday->copy()->subWeek()->toDateString()], true) ? (int) ($weeks['streak'] ?? 0) : 0;
        $times = array_filter(['take' => $user->getAttribute('last_take_at'), 'practice' => $user->getAttribute('last_practice_at'), 'song' => $user->getAttribute('last_song_at'), 'share' => $user->getAttribute('last_share_at'), 'choir' => $user->getAttribute('last_choir_at'), 'sign_in' => $user->getAttribute('last_sign_in_at')]);
        arsort($times);
        $kind = self::lastKind($times, $user->getAttribute('last_flight_at'));
        $times = [...$times, 'flight' => $user->getAttribute('last_flight_at')];

        $stats = [
            'songs' => (int) $user->getAttribute('songs_count'),
            'lessonsDone' => count(array_filter($lessons, static fn (array $lesson): bool => (int) ($lesson['stars'] ?? 0) > 0)),
            'streakWeeks' => $streak,
            'lastActivity' => $kind !== null ? ['kind' => $kind, 'at' => Carbon::parse((string) $times[$kind])->utc()->toIso8601ZuluString()] : null,
            'choirs' => (int) $user->getAttribute('choirs_made_count'),
            'flights' => (int) $user->getAttribute('flights_count'),
            'coursesStarted' => self::coursesStarted($progress),
            'shares' => (int) $user->getAttribute('shares_count'),
            'takes' => (int) $user->getAttribute('ready_takes_count'),
        ];

        if (! $this->detail) {
            return $stats;
        }

        $xp = (int) ($progress['xp']['total'] ?? 0);
        $practice = array_map('intval', array_filter((array) ($progress['practice'] ?? []), 'is_numeric'));
        $week = now()->subDays(6)->toDateString();

        return [
            ...$stats,
            'choir' => self::choir($user),
            // Of `shares`, the flights of Fly the Song.
            'flightsShared' => Harmony::query()->where('user_id', $user->id)->whereNull('replaces_id')->whereNotNull('flight')->count(),
            'groups' => [
                'led' => Group::query()->where('director_id', $user->id)->count(),
                'member' => Group::query()->where('director_id', '!=', $user->id)->whereHas('members', fn ($q) => $q->where('user_id', $user->id))->count(),
            ],
            // Lend your voice: a beta singer who volunteered, not blocked.
            'lendsVoice' => BetaSinger::query()->where('user_id', $user->id)->where(fn ($q) => $q->where('volunteer', true)->orWhereNotNull('volunteer_consented_at'))->whereNull('volunteer_blocked_at')->exists(),
            'stars' => array_sum(array_map(static fn (array $lesson): int => (int) ($lesson['stars'] ?? 0), $lessons)),
            'xp' => $xp,
            // The app's voice level: level n starts at 50 x (n - 1) x n XP (web/js/course.js).
            'level' => (int) floor((1 + sqrt(1 + $xp / 12.5)) / 2),
            'practiceMinutes' => [
                'lastWeek' => intdiv(array_sum(array_filter($practice, static fn (string $day): bool => $day >= $week, ARRAY_FILTER_USE_KEY)), 60),
                'total' => intdiv(array_sum($practice), 60),
            ],
            'storageBytes' => app(Plans::class)->storageUsed($user),
        ];
    }

    /**
     * What they did last, of `$times` (latest first): a flight when it's the latest, or when only its own song or score was
     * saved since.
     *
     * @param  array<string, mixed>  $times
     */
    private static function lastKind(array $times, mixed $flight): ?string
    {
        $kind = array_key_first($times);

        if ($flight === null) {
            return $kind;
        }

        $since = $kind !== null ? strtotime((string) $times[$kind]) - strtotime((string) $flight) : 0;

        return $since <= 0 || ($since <= self::FLIGHT_SAVES && in_array($kind, ['practice', 'song'], true)) ? 'flight' : $kind;
    }

    /**
     * Courses with a lesson done: the first course's lessons (progress.lessons) and each other course's own.
     *
     * @param  array<mixed>  $progress
     */
    private static function coursesStarted(array $progress): int
    {
        $done = static fn (mixed $lessons): bool => collect(is_array($lessons) ? $lessons : [])->contains(static fn (mixed $l): bool => is_array($l) && (int) ($l['stars'] ?? 0) > 0);
        $others = array_filter((array) ($progress['courses'] ?? []), static fn (mixed $course): bool => is_array($course) && $done($course['lessons'] ?? []));

        return ($done($progress['lessons'] ?? []) ? 1 : 0) + count($others);
    }

    /**
     * The person page's AI choir: songs made and failed, others' choirs they're in, the part-minutes their allowance
     * counted in its window (paid Plus's month, else the last 30 days), and whether they keep a saved voice.
     *
     * @return array{made: int, failed: int, joined: int, partMinutes: float, since: string, savedVoice: bool}
     */
    private static function choir(User $user): array
    {
        $paid = OwnChoir::tier($user) === 'paid';
        $since = $paid ? OwnChoir::paidMonthStart($user) : now()->subDays((int) config('own_choir.window_days'));
        $window = ($paid ? OwnChoir::charged($user) : OwnChoir::counted($user))->where(DB::raw('coalesce(first_claimed_at, created_at)'), '>=', $since);

        return [
            'made' => self::choirsMade()->where('user_id', $user->id)->count(),
            'failed' => OwnChoirRequest::query()->where('user_id', $user->id)->whereNull('parent_request_id')->where('remake', false)->where('status', OwnChoirStatus::Failed->value)->count(),
            'joined' => OwnChoirMember::query()->where('user_id', $user->id)->whereNull('left_at')->count(),
            'partMinutes' => round((float) $window->sum('part_minutes'), 1),
            'since' => $since->utc()->toIso8601ZuluString(),
            'savedVoice' => OwnChoir::voice($user) !== null,
        ];
    }

    /**
     * Their plan now, from the billing state (read here unless given): the person page's, and a support message's sender's.
     *
     * @param  array<string, mixed>|null  $billing
     * @return array{plus: bool, source: string|null, until: string|null}
     */
    public static function plan(User $user, ?array $billing = null): array
    {
        $billing ??= app(BillingState::class)->show($user);
        $subscription = is_array($billing['subscription'] ?? null) ? $billing['subscription'] : [];
        $store = is_array($billing['store'] ?? null) ? $billing['store'] : [];
        $until = $subscription['endsAt'] ?? $subscription['renewsAt'] ?? $store['expiresAt'] ?? $user->plus_paid_until?->utc()->toIso8601ZuluString();

        return ['plus' => $billing['plan'] === 'plus', 'source' => is_string($billing['source'] ?? null) ? $billing['source'] : null, 'until' => is_string($until) ? $until : null];
    }

    /**
     * A list row's plan: Plus or not (as the plan filter has it), whether it's only from directing a choir on a paid plan,
     * and its last day when it's set to end. Read through PeopleController::index's loaded rows, with no query for each
     * person.
     *
     * @return array{plus: bool, choir: bool, endsAt: string|null}
     */
    private static function rowPlan(User $user): array
    {
        $plans = app(Plans::class);
        $plus = $plans->isPlus($user);

        return ['plus' => $plus, 'choir' => $plus && $plans->ownPlan($user) === 'free', 'endsAt' => $plans->plusEndsAt($user)?->utc()->toIso8601ZuluString()];
    }

    /**
     * The person page's plan: where it comes from too, and the day it ends or the day it renews, never both.
     *
     * @return array{plus: bool, source: string|null, until: string|null, choir: bool, endsAt: string|null, renewsAt: string|null}
     */
    private function planNow(User $user): array
    {
        $user->loadMissing(['directedGroups', 'subscriptions']);
        $billing = app(BillingState::class)->show($user);
        $row = self::rowPlan($user);
        $renewsAt = $row['endsAt'] !== null ? null : match ($billing['source']) {
            'stripe' => $billing['subscription']['renewsAt'] ?? null,
            'apple', 'google' => ($billing['store']['willRenew'] ?? false) === true ? $billing['store']['expiresAt'] : null,
            default => null,
        };

        return [...self::plan($user, $billing), ...$row, 'renewsAt' => is_string($renewsAt) && Carbon::parse($renewsAt)->isFuture() ? $renewsAt : null];
    }

    /**
     * @return array{counts: array{publicHarmonies: int, groups: int}}
     */
    private function detail(User $user): array
    {
        $public = Harmony::query()->with('user')->where('user_id', $user->id)->where(fn ($q) => $q->whereNotNull('may_feature_at')->orWhereNotNull('gallery_opt_in_at'))->get()
            ->filter(fn (Harmony $harmony): bool => app(Gallery::class)->isPublic($harmony))->count();

        return [
            'counts' => [
                'publicHarmonies' => $public,
                'groups' => Group::query()->where('director_id', $user->id)->orWhereHas('members', fn ($q) => $q->where('user_id', $user->id))->count(),
            ],
            'given' => self::given($user),
        ];
    }

    /**
     * The songs staff gave them through admin.people.songs.create (docs/choir-tracks-plan.md, stage 1), found by the
     * audit row each give writes (templates.given), never by the rights record alone: a copy the person makes of a
     * given song carries its rights record but is their own song. These are ours, made and given by staff, not the
     * person's own private songs or recordings, so listing them keeps the person page's rule. Still in their
     * account (not deleted), newest first: the title, the id and its /t link, when, and which staff member gave it
     * (null once that account is gone).
     *
     * @return list<array{id: string, title: string, url: string, givenAt: string, givenBy: array{id: string, name: string}|null}>
     */
    private static function given(User $user): array
    {
        $gives = AuditLog::query()->with('actor')->where('action', 'templates.given')->where('subject_type', (new Template)->getMorphClass())
            ->whereIn('subject_id', Template::query()->select('id')->where('owner_id', $user->id)->where('rights_statement', 'partner')->whereNull('deleted_at'))
            ->orderByDesc('id')->limit(self::GIVEN_MAX)->get();
        $templates = Template::query()->whereIn('id', $gives->pluck('subject_id'))->get(['id', 'slug', 'title'])->keyBy('id');

        return array_values($gives->unique('subject_id')->map(static function (AuditLog $give) use ($templates): array {
            /** @var Template $template */
            $template = $templates[$give->subject_id];
            $actor = $give->actor;

            return [
                'id' => $template->slug,
                'title' => $template->title,
                'url' => Hosts::app('/t/'.$template->slug),
                'givenAt' => $give->created_at->utc()->toIso8601ZuluString(),
                'givenBy' => $actor !== null ? ['id' => $actor->sqid(), 'name' => $actor->name] : null,
            ];
        })->all());
    }
}
