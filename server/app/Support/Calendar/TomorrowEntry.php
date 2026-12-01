<?php

declare(strict_types=1);

namespace App\Support\Calendar;

use App\Support\Http\Hosts;
use DateTimeZone;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * "Add tomorrow to my calendar" from an email (docs/coming-back-plan.md, decision 2, Hillel's yes of 2026-12-01): the
 * same entry the app makes (js/next-up.js calendarEntry), as a file, at 9:00 or 19:00 on the singer's own clock (a
 * floating time, which the calendar reads as local) on the day after the tap, with the next lesson's link tagged
 * back-calendar. The day after is reckoned in the zone the link carries: the singer's device's own (CalendarLinks).
 */
final class TomorrowEntry
{
    public const HOURS = ['morning' => 9, 'evening' => 19];

    public const MINUTES = 15;

    public static function valid(?string $zone): bool
    {
        return is_string($zone) && in_array($zone, DateTimeZone::listIdentifiers(), true);
    }

    /**
     * The email's two links, for the next lesson's id, carrying the singer's own zone.
     *
     * @return array{morning: string, evening: string}
     */
    public static function links(string $lesson, string $zone): array
    {
        $query = static fn (string $at): string => http_build_query(['at' => $at, 'lesson' => $lesson, 'tz' => $zone]);

        return ['morning' => Hosts::appLink('/calendar/tomorrow.ics?'.$query('morning')), 'evening' => Hosts::appLink('/calendar/tomorrow.ics?'.$query('evening'))];
    }

    /** The entry's file. */
    public static function ics(string $at, string $lesson, string $zone, ?Carbon $now = null): string
    {
        $now ??= now();
        $local = $now->copy()->setTimezone($zone);
        $start = $local->copy()->addDay()->setTime(self::HOURS[$at] ?? 9, 0);
        $end = $start->copy()->addMinutes(self::MINUTES);
        $link = Hosts::appLink('/learn/'.$lesson.'?ref=back-calendar');
        $escape = static fn (string $text): string => str_replace(['\\', ';', ',', "\n"], ['\\\\', '\;', '\\,', '\\n'], $text);

        return implode("\r\n", [
            'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stackapella//Tomorrow//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
            'UID:'.Str::uuid().'@stackapella.com', 'DTSTAMP:'.$now->copy()->utc()->format('Ymd\THis\Z'),
            'DTSTART:'.$start->format('Ymd\THis'), 'DTEND:'.$end->format('Ymd\THis'),
            'SUMMARY:'.$escape((string) __('account.mail.calendar.title')),
            'DESCRIPTION:'.$escape((string) __('account.mail.calendar.text')."\n".$link), 'URL:'.$link,
            'END:VEVENT', 'END:VCALENDAR', '',
        ]);
    }
}
