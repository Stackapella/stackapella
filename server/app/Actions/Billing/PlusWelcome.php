<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\OwnChoirStatus;
use App\Mail\Account\PlusWelcomeMail;
use App\Models\EmailSuppression;
use App\Models\OwnChoirRequest;
use App\Models\User;
use App\Support\Flags;
use App\Support\OwnChoir\OwnChoir;
use Illuminate\Support\Facades\Mail;

/**
 * Welcome to Plus, to the buyer (Hillel, 2026-11-30): once an account, on its first paid Plus, never a trial's start or a
 * renewal. Its list is only what this account has now. The AI choir is named only when the person is OK with AI
 * (Hillel: "only include AI if user is ok with AI"): they chose it themselves (the card or Settings), or have made an AI
 * choir; never when AI is merely on by default (an /ai-singing arrival's carried setting included), never under 18.
 */
final class PlusWelcome
{
    /** Where a person turned AI on themselves (AiChoice::SOURCES less the arrival's carried setting and hide). */
    public const CHOSE_AI = ['card', 'settings'];

    public function __construct(private readonly Flags $flags) {}

    public function send(User $user): bool
    {
        if ($user->email === null || $user->email_verified_at === null || EmailSuppression::isSuppressed((string) $user->email)) {
            return false;
        }

        Mail::to($user->email)->locale($user->preferredLocale())->send(new PlusWelcomeMail((string) $user->name, $this->items($user), [
            'storage' => intdiv((int) config('usage.plans.plus.storage_bytes'), 1024 ** 3).' GB',
            'minutes' => (int) config('own_choir.plus_minutes'),
        ]));

        return true;
    }

    /**
     * The features to list, in Plus's own order.
     *
     * @return list<string>
     */
    public function items(User $user): array
    {
        return array_values(array_filter([
            $this->flags->on('tracks_plus') ? 'tracks' : null,
            'mixes',
            'private',
            'stems',
            $this->flags->on('plus_teams') ? ($this->flags->on('choir_seats') ? 'together_seats' : 'together') : null,
            self::okWithAi($user) ? 'choir' : null,
            'storage',
        ]));
    }

    public static function okWithAi(User $user): bool
    {
        $choice = $user->getAttributes()['ai_features'] ?? null;

        if (! OwnChoir::on($user) || $user->age_band === 'u18' || $choice === false || $choice === 0) {
            return false;
        }

        $chose = ($choice === true || $choice === 1) && in_array($user->getAttributes()['ai_features_source'] ?? null, self::CHOSE_AI, true);

        return $chose || OwnChoirRequest::query()->where('user_id', $user->id)->where('status', OwnChoirStatus::Ready)->exists();
    }
}
