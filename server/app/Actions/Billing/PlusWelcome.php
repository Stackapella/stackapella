<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\OwnChoirStatus;
use App\Mail\Account\PlusWelcomeMail;
use App\Models\CheckoutSession;
use App\Models\EmailSuppression;
use App\Models\OwnChoirRequest;
use App\Models\User;
use App\Support\Flags;
use App\Support\OwnChoir\OwnChoir;
use App\Support\Site\PlusFeatures;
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

        Mail::to($user->email)->locale($user->preferredLocale())->send(new PlusWelcomeMail((string) $user->name, $this->items($user), self::numbers(), self::lead($user)));

        return true;
    }

    /**
     * The features to list, in Plus's own order.
     *
     * @return list<string>
     */
    public function items(User $user): array
    {
        $flights = in_array('flights', PlusFeatures::keys(), true);

        return array_values(array_filter([
            $this->flags->exists('part_limit') && $this->flags->on('part_limit') ? 'parts' : null,
            $this->flags->on('tracks_plus') ? 'tracks' : null,
            'mixes',
            'private',
            'stems',
            $this->flags->on('plus_teams') ? ($this->flags->on('choir_seats') ? 'together_seats' : 'together') : null,
            self::okWithAi($user) ? 'choir' : null,
            'storage',
            // Fly the Song's, last: they lead only for someone who came from a flight.
            $flights ? 'flights' : null,
            $flights && $this->flags->on('plus_teams') ? 'flight_friends' : null,
        ]));
    }

    /** What led to the purchase (the upgrade moment checkout kept), as the item to start with; null: the email's own first. */
    private const LEADS = [
        'parts' => ['part_limit', 'flight_voice'],
        'tracks' => ['track', 'pack', 'away', 'part_page', 'guide'],
        'mixes' => ['mp3', 'mix_download', 'video_mark'],
        'stems' => ['stems'],
        'private' => ['private_template', 'private_shared'],
        'together_seats' => ['invite_friend', 'group_start'],
        'flights' => ['video_flight'],
        'flight_friends' => ['flight_friends'],
        'choir' => ['choir_download', 'choir_song', 'choir_settings', 'choir_friends', 'choir_first'],
    ];

    /**
     * The first thing to do in the welcome: from the account's last completed checkout's moment (its own record of the
     * purchase, never anything followed). PlusWelcomeMail keeps it only when it's in the account's items, so the AI choir
     * leads only for someone OK with AI, and inviting friends with either of its words.
     */
    public static function lead(User $user): ?string
    {
        $moment = CheckoutSession::query()->where('user_id', $user->id)->whereNotNull('completed_at')->latest('completed_at')->value('moment');

        return is_string($moment) ? self::leadFor($moment) : null;
    }

    /** A moment's item, or null for one that leads to nothing of its own (Settings, the site's links). */
    private static function leadFor(string $moment): ?string
    {
        foreach (self::LEADS as $item => $moments) {
            if (in_array($moment, $moments, true)) {
                return $item;
            }
        }

        return null;
    }

    /**
     * What they can do now, in the email's own line for what led them to buy: the page after Checkout says it too. Null
     * where the email would start with something they didn't come for.
     */
    public function lineFor(User $user, string $moment): ?string
    {
        $lead = self::leadFor($moment);
        $items = $this->items($user);

        // Inviting friends is one of two words, by the switch on now.
        if ($lead === null || ! in_array(PlusWelcomeMail::leadOf($lead), array_map(PlusWelcomeMail::leadOf(...), $items), true)) {
            return null;
        }

        return (string) __('account.mail.plus_welcome.lead.'.PlusWelcomeMail::leadOf($lead).'.line', self::numbers());
    }

    /** @return array{storage: string, minutes: int} */
    private static function numbers(): array
    {
        return [
            'storage' => intdiv((int) config('usage.plans.plus.storage_bytes'), 1024 ** 3)."\u{a0}GB", // never "50" at a line's end
            'minutes' => (int) config('own_choir.plus_minutes'),
        ];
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
