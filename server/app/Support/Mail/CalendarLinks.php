<?php

declare(strict_types=1);

namespace App\Support\Mail;

use App\Models\User;
use App\Support\Calendar\TomorrowEntry;

/**
 * An email's "Add tomorrow to my calendar: Morning · Evening" for a lesson, on the singer's own clock: the zone their
 * device gave the account (its Intl zone, sent at sign-up and on sign-in, or with practice reminders). An account with
 * none gets no links, never a guess.
 */
final class CalendarLinks
{
    /**
     * @return array{line: string, links: list<array{label: string, url: string}>}|null
     */
    public static function for(string $lesson, ?User $user): ?array
    {
        $attributes = $user?->getAttributes() ?? [];
        $zone = collect([$attributes['timezone'] ?? null, $attributes['reminder_timezone'] ?? null])->first(static fn (mixed $z): bool => TomorrowEntry::valid(is_string($z) ? $z : null));

        if (! is_string($zone)) {
            return null;
        }

        $urls = TomorrowEntry::links($lesson, $zone);

        return [
            'line' => (string) __('account.mail.calendar.line'),
            'links' => [
                ['label' => (string) __('account.mail.calendar.morning'), 'url' => $urls['morning']],
                ['label' => (string) __('account.mail.calendar.evening'), 'url' => $urls['evening']],
            ],
        ];
    }
}
