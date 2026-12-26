// What waits, named (docs/retention-plan.md, idea 2; Hillel, 2026-11-11: ship to all, read at two weeks): one line
// where a first session can end (the course wall, the lesson's end), and the one quiet way back for a guest not
// making an account: the device's share sheet with the lesson's address, or one calendar entry for tomorrow made on
// the device. Nothing goes through us.

import { localized, t } from './i18n.js';
import { findLesson } from './stores/learning.js';
import { lessonMinutes } from './lesson-sums.js';
import { count } from './usage.js';
import { local } from './storage.js';
import { calendarLine } from './two-phrases.js';

const MORNING = 9; // the calendar entry's hour, morning or evening, on the singer's own clock
const EVENING = 19;
const ENTRY_MINUTES = 15;

/** "Next: Lesson 2, Match a note, about 3 minutes." for the lesson `id` (its place in its unit), or '' if it isn't one. */
export function nextUpLine(id) {
    const entry = id ? findLesson(id) : null;
    if (!entry || entry.boss || entry.cooldown) return '';
    return t('course.nextUp', { number: entry.index + 1, title: localized(entry.lesson.title), minutes: lessonMinutes(entry.lesson) });
}

/** The next lesson in parts, for a block that sets them apart (lesson 1's end, Hillel's design 2): null where there's none. */
export function nextUpParts(id) {
    const entry = id ? findLesson(id) : null;
    if (!entry || entry.boss || entry.cooldown) return null;
    return { number: entry.index + 1, title: localized(entry.lesson.title), minutes: lessonMinutes(entry.lesson) };
}

/**
 * Why the next lesson matters for harmony, in one clause (docs/first-week-plan.md change 1: the lesson's `harmonyWhy`,
 * units 1 to 3 of the free course), or '' where a lesson has none.
 */
export function nextUpWhy(id) {
    const entry = id ? findLesson(id) : null;
    if (!entry || entry.boss || entry.cooldown) return '';
    return localized(entry.lesson.harmonyWhy) || '';
}

/** The lesson's own address, tagged with where the way back came from (a source, never who). */
export const lessonLink = (id, ref) => `${location.origin}/learn/${id}?ref=${ref}`;

/** "Send myself the link": the device's share sheet (to their notes, messages or email, by their own hand). */
export async function sendMyselfTheLink(id) {
    count('back_link_tap');
    const title = localized(findLesson(id)?.lesson.title) || 'Stackapella'; // i18n-ignore: the app's name
    try {
        await navigator.share({ title, text: t('courses.wall.shareText', { title }), url: lessonLink(id, 'back-link') });
    } catch (error) {
        if (error?.name !== 'AbortError') console.warn('The link was not shared', error);
    }
}

const stamp = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
const utc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const escape = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/**
 * One calendar entry for tomorrow (`when`: 'morning' or 'evening', or `{ hour, minute }`, the wrap's "at about this time";
 * `{ day: 0, ... }` for today), on the device's own clock, holding the lesson's link.
 */
export function calendarEntry(id, when, now = new Date(), summary = null) {
    const at = typeof when === 'object' && when ? when : { hour: when === 'evening' ? EVENING : MORNING, minute: 0 };
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (at.day ?? 1), at.hour, at.minute);
    const end = new Date(start.getTime() + ENTRY_MINUTES * 60000);
    const entry = findLesson(id);
    const title = localized(entry?.lesson.title) || '';
    const link = lessonLink(id, 'back-calendar');
    // Tomorrow's two phrases kept today (js/two-phrases.js) are named too: "Tomorrow: bars 9 to 12 in Amazing Grace".
    const phrases = calendarLine(now.getTime());
    return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stackapella//Lesson//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
        `UID:${crypto.randomUUID()}@stackapella.com`, `DTSTAMP:${utc(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
        `SUMMARY:${escape(summary ?? t('courses.wall.calendarTitle', { title }))}`,
        `DESCRIPTION:${escape(`${nextUpLine(id)}${phrases ? `\n${phrases}` : ''}\n${link}`)}`, `URL:${link}`,
        'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n');
}

/**
 * "Sing it tonight" (Train your ear's end): this evening at 7 on the device's clock; from 6:30 an hour or so on, at the
 * next half hour; from 9:30, tomorrow evening at 7 (`day` 1). Pure but for `now`.
 */
export function tonightAt(now = new Date()) {
    const minutes = now.getHours() * 60 + now.getMinutes();
    if (minutes < EVENING * 60 - 30) return { day: 0, hour: EVENING, minute: 0 };
    if (minutes >= 21 * 60 + 30) return { day: 1, hour: EVENING, minute: 0 };
    const at = Math.ceil((minutes + 60) / 30) * 30;
    return { day: 0, hour: Math.floor(at / 60), minute: at % 60 };
}

/** Sing it tonight's calendar entry (tonightAt's time), as a file the device's calendar opens; ear_cal is counted by the caller. */
export function addTonight(id, now = new Date()) {
    addTomorrow(id, tonightAt(now), null, 'stackapella-tonight.ics');
}

/** "Add tomorrow to my calendar": the entry, saved as a file the device's calendar opens. */
export function addTomorrow(id, when, counted = 'back_cal_tap', file = 'stackapella-tomorrow.ics', summary = null) {
    if (counted) count(counted); // the wrap counts its own (cal_tomorrow_tap)
    const url = URL.createObjectURL(new Blob([calendarEntry(id, when, new Date(), summary)], { type: 'text/calendar' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: file });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000); // a page timer for a file, never audio
}

/**
 * The first week's promise (docs/first-week-plan.md change 4): one calendar entry on day 7 of the singer's start (the
 * morning, on their own clock), "Hear day one beside today", holding the app's link. Pure.
 */
export function daySevenEntry(startedAt, now = new Date()) {
    const first = new Date(startedAt);
    const start = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 6, MORNING, 0);
    const end = new Date(start.getTime() + ENTRY_MINUTES * 60000);
    const link = `${location.origin}/?ref=back-calendar`;
    return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stackapella//Week//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
        `UID:${crypto.randomUUID()}@stackapella.com`, `DTSTAMP:${utc(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
        `SUMMARY:${escape(t('wrap.week.thenNow.calendarTitle'))}`, `DESCRIPTION:${escape(`${t('wrap.week.thenNow.calendarText')}\n${link}`)}`, `URL:${link}`,
        'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n');
}

/** "Add day 7 to my calendar": the entry, saved as a file the device's calendar opens. */
export function addDaySeven(startedAt) {
    count('week_cal_add');
    const url = URL.createObjectURL(new Blob([daySevenEntry(startedAt)], { type: 'text/calendar' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'stackapella-day-7.ics' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000); // a page timer for a file, never audio
}

const ADDED = 'stackapella.calTomorrowDay'; // the day an entry for tomorrow was last made from lesson 1's end or the wall

/** Whether an entry for tomorrow was made today, at lesson 1's end or the wall: the wrap doesn't ask for it again that day. */
export const calendarAddedToday = () => local.get(ADDED) === new Date().toDateString();

/**
 * "Add tomorrow to my calendar" at lesson 1's end or the wall (docs/coming-back-plan.md, Now 1): the entry, counted by its
 * place (cal_tomorrow_tap:l1 or :wall) and its time (cal_at:morning or :evening). The free course's entry says what
 * tomorrow holds ("Stackapella: your note in a chord, about a minute"); another course's keeps its lesson's title.
 */
export function addTomorrowFrom(place, id, when, free = true) {
    count(`cal_tomorrow_tap:${place}`);
    count(`cal_at:${when}`);
    local.set(ADDED, new Date().toDateString());
    addTomorrow(id, when, null, undefined, free ? t('courses.wall.tomorrowTitle') : null);
}
