<?php

declare(strict_types=1);

namespace App\Actions\Users;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Jobs\RedrawPersonsCards;
use App\Models\HandleHold;
use App\Models\Harmony;
use App\Models\User;
use App\Support\Accounts\Age;
use App\Support\Accounts\AiChoice;
use App\Support\Gallery\Gallery;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\NewsEmails;
use App\Support\Push\AppPushes;
use App\Support\Sharing\HarmonyFiles;
use App\Support\Trust\Limits;
use App\Support\Usage\Plans;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * The person's own profile (docs/backend-plan.md, B): name, handle, bio, language, time zone, the
 * social handles we credit them by, and the one-time answers (age, how they heard of us). The
 * FormRequest has already checked the handle against the rules.
 */
final class UpdateProfile
{
    private const FIELDS = ['name' => 'name', 'handle' => 'handle', 'bio' => 'bio', 'locale' => 'locale', 'timezone' => 'timezone', 'xHandle' => 'x_handle', 'blueskyHandle' => 'bluesky_handle', 'heardFrom' => 'heard_from', 'ideaEmails' => 'idea_emails', 'choirEmail' => 'choir_email', 'hideProfile' => 'hide_profile', 'initials' => 'initials', 'boardsName' => 'boards_name', 'showPlusBadge' => 'show_plus_badge', 'earlyAccess' => 'early_access'];

    /**
     * @param  array<string, mixed>  $changes  validated, in the contract's names
     */
    public function handle(User $user, array $changes): User
    {
        // Trying new features early is Plus (docs/plus-value-plan.md, feature 11); turning it off never is.
        if (($changes['earlyAccess'] ?? null) === true && ! app(Plans::class)->isPlus($user)) {
            throw new Refusal(403, 'plus_required', ['reason' => 'early_access']);
        }

        // A yes to news: from an adult, and only while it's offered. A no is always taken.
        $news = is_array($changes['newsEmails'] ?? null) ? (bool) ($changes['newsEmails']['on'] ?? false) : null;

        if ($news === true && ! NewsEmails::adult($user)) {
            throw new Refusal(403, 'adult_required');
        }

        if ($news === true && ! NewsEmails::offered($user)) {
            throw ValidationException::withMessages(['newsEmails' => __('validation.prohibited', ['attribute' => 'newsEmails'])]);
        }

        $fields = [];

        foreach (self::FIELDS as $from => $to) {
            if (array_key_exists($from, $changes)) {
                $value = $changes[$from];
                $fields[$to] = is_string($value) ? trim($value) : $value;
            }
        }

        // A new name, or the profile hidden or shown: each redraws every card that names them, so about ten a day
        // (the CPU review, config limits profile-changes), counted once saved.
        $redraws = (array_key_exists('name', $fields) && $fields['name'] !== $user->name)
            || (array_key_exists('hide_profile', $fields) && (bool) $fields['hide_profile'] !== (bool) $user->hide_profile);
        $limitKey = 'profile-changes:u'.$user->id;

        if ($redraws && RateLimiter::tooManyAttempts($limitKey, app(Limits::class)->max('profile-changes', 'account'))) {
            $wait = max(1, RateLimiter::availableIn($limitKey));

            throw new Refusal(429, 'rate_limited', ['retryAfter' => $wait], ['Retry-After' => (string) $wait]);
        }

        // A public profile (the gallery, N1): 18 or over, with a handle (this change's or theirs).
        if (array_key_exists('publicProfile', $changes)) {
            if ($changes['publicProfile'] === true) {
                Gallery::ensureAdult($user);

                if (($fields['handle'] ?? $user->handle) === null) {
                    throw ValidationException::withMessages(['handle' => __('validation.handle_for_profile')]);
                }
            }

            $fields['public_profile_at'] = $changes['publicProfile'] ? ($user->public_profile_at ?? now()) : null;
        }

        // Initials are kept in capitals; showing them needs them set (this change's or theirs).
        if (array_key_exists('initials', $fields)) {
            $fields['initials'] = is_string($fields['initials']) && $fields['initials'] !== '' ? strtoupper($fields['initials']) : null;
        }

        if (($fields['boards_name'] ?? $user->getAttributes()['boards_name'] ?? 'name') === 'initials' && (array_key_exists('initials', $fields) ? $fields['initials'] : ($user->getAttributes()['initials'] ?? null)) === null) {
            throw ValidationException::withMessages(['boardsName' => __('validation.initials_required')]);
        }

        // How they heard of us is asked once: a later answer doesn't replace the first.
        if ($user->heard_from !== null) {
            unset($fields['heard_from']);
        }

        // A theme chosen: what's sent replaces its part, the rest stays (and the first choice
        // fills the other part with the default).
        if (is_array($changes['appearance'] ?? null)) {
            $appearance = [...User::APPEARANCE_DEFAULT, ...($user->appearance ?? []), ...array_intersect_key($changes['appearance'], User::APPEARANCE_DEFAULT)];

            // Their own accent goes with accent "custom", and only with it.
            if ($appearance['accent'] === 'custom' && ! is_string($appearance['customAccent'])) {
                throw ValidationException::withMessages(['appearance.customAccent' => __('validation.required', ['attribute' => 'customAccent'])]);
            }

            $appearance['customAccent'] = $appearance['accent'] === 'custom' ? strtolower((string) $appearance['customAccent']) : null;
            $appearance['rewards'] = $appearance['rewards'] === null ? null : (bool) $appearance['rewards'];
            $fields['appearance'] = $appearance;
        }

        // Features tried (breadth): a union with the account's, each feature keeping the earliest day it was first used,
        // so two devices add up and nothing is ever taken away.
        if (is_array($changes['tried'] ?? null)) {
            $tried = (array) ($user->tried ?? []);
            foreach ($changes['tried'] as $feature => $day) {
                if (in_array($feature, (array) config('counts.features'), true) && is_string($day)) {
                    $tried[$feature] = isset($tried[$feature]) ? min($tried[$feature], $day) : $day;
                }
            }
            ksort($tried);
            $fields['tried'] = $tried;
        }

        // Play along's I play: the instrument and left-handed, or null for just singing (a device's choice, kept for the
        // account's other devices).
        if (array_key_exists('play', $changes)) {
            $play = $changes['play'];
            $fields['play'] = is_array($play) && is_string($play['instrument'] ?? null) ? ['instrument' => $play['instrument'], 'leftHanded' => (bool) ($play['leftHanded'] ?? false)] : null;
        }

        // "What should we call you?" answered or skipped: kept from the first time, so it's asked once.
        if (($changes['nameAsked'] ?? false) && ($user->getAttributes()['name_asked_at'] ?? null) === null) {
            $fields['name_asked_at'] = now();
        }

        // The account's first day (the data read's point 2): a device's own arrival day, kept when it's earlier than the
        // account's, so a return on any of its devices counts from the earliest (account.back.create). An account no device
        // has named yet reads the day it was made, in our zone unless it has its own; the first device to name a day
        // within one of that (the zones' difference) or before it sets it, and a later one leaves the day it was made.
        if (is_string($changes['firstDay'] ?? null)) {
            $given = $changes['firstDay'];
            $made = $user->firstDay();

            $kept = $user->getAttributes()['first_day'] ?? null;

            if ($kept === null) {
                $fields['first_day'] = $made === null || $given <= Carbon::parse($made)->addDay()->toDateString() ? $given : $made;
            } elseif ($given < (string) $made) {
                $fields['first_day'] = $given;
            }
        }

        // Push to the apps: the kinds sent change, the rest stay; quiet hours are replaced (or null).
        if (is_array($changes['pushTypes'] ?? null) || array_key_exists('quietHours', $changes)) {
            $push = AppPushes::settings($user);
            $types = [...$push['types'], ...array_map(static fn (mixed $on): bool => (bool) $on, array_intersect_key((array) ($changes['pushTypes'] ?? []), $push['types']))];
            $quiet = array_key_exists('quietHours', $changes) ? $changes['quietHours'] : $push['quietHours'];
            $fields['push_settings'] = ['types' => $types, 'quietHours' => is_array($quiet) ? ['start' => (string) $quiet['start'], 'end' => (string) $quiet['end']] : null];
        }

        // When they were born, once: a later answer doesn't replace it (support can). Under 13 is
        // refused and nothing is kept.
        if (isset($changes['birthMonth'], $changes['birthYear']) && ! Age::given($user)) {
            $fields = [...$fields, ...Age::fields($user, (int) $changes['birthMonth'], (int) $changes['birthYear'])];
        }

        // The AI features setting: chosen on the card, in Settings, or carried from an /ai-singing arrival.
        $aiBefore = $user->ai_features;

        $aiSource = in_array($changes['aiFeaturesSource'] ?? null, AiChoice::SOURCES, true) ? (string) $changes['aiFeaturesSource'] : 'settings';

        if (array_key_exists('aiFeatures', $changes) && is_bool($changes['aiFeatures']) && $changes['aiFeatures'] !== $aiBefore) {
            $fields = [...$fields, 'ai_features' => $changes['aiFeatures'], 'ai_features_at' => now(), 'ai_features_source' => $aiSource];
        }

        $before = $user->handle;
        $choirEmailBefore = (bool) $user->choir_email;
        // (Read from the row as loaded: a user made in memory may not carry the columns yet.)
        $badgeBefore = (bool) ($user->getAttributes()['show_plus_badge'] ?? true);
        $earlyBefore = (bool) ($user->getAttributes()['early_access'] ?? false);

        try {
            DB::transaction(function () use ($user, $fields, $before): void {
                $user->forceFill($fields)->save();

                if ($user->handle !== $before) {
                    HandleHold::query()->where('handle', $user->handle)->where('user_id', $user->id)->delete();

                    // Only the latest handle is held, so changing again and again can't hoard names.
                    HandleHold::query()->where('user_id', $user->id)->delete();

                    if ($before !== null) {
                        $hold = HandleHold::query()->firstOrNew(['handle' => $before]);
                        // A deleted account's hold (no owner) stays forever.
                        if (! $hold->exists || $hold->user_id !== null) {
                            $hold->forceFill(['user_id' => $user->id, 'held_until' => now()->addDays(HandleHold::HOLD_DAYS)])->save();
                        }
                    }
                }
            });
        } catch (UniqueConstraintViolationException) {
            // Someone took the handle a moment ago.
            throw ValidationException::withMessages(['handle' => __('validation.handle.taken')]);
        }

        // A change in Settings is counted here; the card's answers are the device's own counts.
        if (array_key_exists('ai_features', $fields) && $aiSource === 'settings') {
            AiChoice::switched($user, $aiBefore, (bool) $user->ai_features);
        }

        // Which emails come (Settings' switches): each named kind on or off; choir and ideas land in their columns too.
        if (is_array($changes['emails'] ?? null)) {
            $on = [];

            foreach (MailKinds::OFFABLE as $kind) {
                if (is_bool($changes['emails'][MailPreferences::field($kind)] ?? null)) {
                    $on[$kind] = $changes['emails'][MailPreferences::field($kind)];
                }
            }

            MailPreferences::set($user, $on);
        }

        // News by email: their answer, counted by where it was given when it's a new one (never who).
        if ($news === false && ($changes['newsEmails']['closed'] ?? false)) {
            NewsEmails::close($user);
        } elseif ($news !== null) {
            $place = (string) ($changes['newsEmails']['place'] ?? NewsEmails::SETTINGS);

            if ($news ? NewsEmails::agree($user, (string) $changes['newsEmails']['wording'], $place) : NewsEmails::stop($user)) {
                app(RecordCounts::class)->serverAmount(($news ? 'news_yes:' : 'news_no:').$place, 1);
            }
        }

        // Choir emails turned off in the app (Settings, or the take review's Don't email me), counted as the email's
        // one-click unsubscribe is: one count however it's done, and only a real change.
        if ($choirEmailBefore && ! $user->choir_email) {
            app(RecordCounts::class)->serverAmount('choir_email_off', 1);
        }

        // The badge turned off and early access turned on (feature 11's read), only a real change.
        if ($badgeBefore && ($fields['show_plus_badge'] ?? null) === false) {
            app(RecordCounts::class)->serverAmount('plus_badge_off', 1);
        }

        if (! $earlyBefore && ($fields['early_access'] ?? null) === true) {
            app(RecordCounts::class)->serverAmount('early_access_on', 1);
        }

        // Hidden, shown again or renamed: the share cards that name them are drawn again.
        if ($user->wasChanged(['hide_profile', 'name'])) {
            RateLimiter::hit($limitKey, 86400);
            RedrawPersonsCards::dispatch($user->id);
        }

        // A profile made private takes its songs out of the gallery: their guide voices go. (Hiding
        // it keeps them in, as Anonymous; showing it again without a public profile takes them out.)
        if (($changes['publicProfile'] ?? null) === false || ($changes['hideProfile'] ?? null) === false) {
            foreach (Harmony::query()->where('user_id', $user->id)->whereNotNull('gallery_opt_in_at')->get() as $harmony) {
                app(HarmonyFiles::class)->dropGuidesUnlessPublic($harmony);
            }
        }

        return $user;
    }
}
