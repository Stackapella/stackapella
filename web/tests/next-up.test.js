// The thread back (js/next-up.js; docs/retention-plan.md, idea 2): tomorrow's calendar entry, made on the device.
import { calendarEntry, tonightAt } from '/js/next-up.js';
import { assert, test } from './harness.js';

test('next-up: tomorrow\'s calendar entry is one event at the hour chosen, holding the lesson\'s tagged link', () => {
    const now = new Date(2026, 10, 11, 21, 30); // 11 November, 21:30 on the singer's clock
    const morning = calendarEntry('2-match', 'morning', now);
    const evening = calendarEntry('2-match', 'evening', now);
    assert(morning.startsWith('BEGIN:VCALENDAR\r\n') && morning.trimEnd().endsWith('END:VCALENDAR'), 'a calendar file');
    assert((morning.match(/BEGIN:VEVENT/g) ?? []).length === 1, 'one entry');
    assert(morning.includes('DTSTART:20261112T090000') && morning.includes('DTEND:20261112T091500'), 'tomorrow morning, a quarter of an hour, floating local time');
    assert(evening.includes('DTSTART:20261112T190000'), 'tomorrow evening');
    assert(morning.includes(`URL:${location.origin}/learn/2-match?ref=back-calendar`), 'the lesson\'s link, tagged as the calendar\'s');
    assert(!/@example|email|ATTENDEE|ORGANIZER/i.test(morning), 'nobody named in it');
});

test('next-up: Sing it tonight is this evening at 7, later in the evening an hour on at the half hour, and from 9:30 tomorrow evening', () => {
    const at = (h, m) => tonightAt(new Date(2026, 10, 29, h, m));
    assert(JSON.stringify(at(14, 5)) === JSON.stringify({ day: 0, hour: 19, minute: 0 }), 'the afternoon: tonight at 7');
    assert(JSON.stringify(at(18, 29)) === JSON.stringify({ day: 0, hour: 19, minute: 0 }), 'just before half six: still 7');
    assert(JSON.stringify(at(18, 40)) === JSON.stringify({ day: 0, hour: 20, minute: 0 }), 'later: an hour or so on, at the half hour');
    assert(JSON.stringify(at(21, 29)) === JSON.stringify({ day: 0, hour: 22, minute: 30 }), 'the last of the evening');
    assert(JSON.stringify(at(21, 30)) === JSON.stringify({ day: 1, hour: 19, minute: 0 }), 'too late: tomorrow evening');
    const entry = calendarEntry('1-comfortable', at(14, 5), new Date(2026, 10, 29, 14, 5));
    assert(entry.includes('DTSTART:20261129T190000'), 'today, not tomorrow');
});
