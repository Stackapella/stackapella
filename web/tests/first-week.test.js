// The first week (js/first-week.js): when it began, for someone Home's Start never dated (they came straight to a lesson, or
// only sing songs), from what's kept; the same answer for everything that waits for it; and the switch for new singers.
import { bossOpen } from '/js/boss.js';
import { chordAgainDue } from '/js/chord-again.js';
import { inFirstWeek } from '/js/components/voice-care.js';
import { dayOf, emptyProgress, mergeProgress, recordLesson, restartedCourse } from '/js/course.js';
import { restartedCourseProgress } from '/js/courses.js';
import { dailyOpen } from '/js/daily-pick.js';
import { DATE_NEW_SINGERS, earliestSong, firstSang, ownSong, pastFirstWeek, weekStart } from '/js/first-week.js';
import { dueNow, homeQuestion } from '/js/home-question.js';
import { readingLevel } from '/js/reading-lines.js';
import { local } from '/js/storage.js';
import { account } from '/js/stores/account.js';
import { learning } from '/js/stores/learning.js';
import { assert, test } from './harness.js';

const DAY = 86400000;
const NOW = new Date(2026, 11, 8, 12).getTime();
const ago = (days) => NOW - days * DAY;
const lesson = (days, id = '1-comfortable') => ({ ...emptyProgress(), lessons: { [id]: { stars: 2, bestPercent: 80, at: ago(days) } } });
const past = (progress, options = {}) => pastFirstWeek(progress, NOW, { songAt: null, everyone: false, ...options });
const start = (progress, options = {}) => weekStart(progress, NOW, { songAt: null, everyone: false, ...options });

test('first week: no date and a lesson eight days old is past it, from that lesson; three days old is as before', () => {
    assert(start(lesson(8)) === ago(8) && past(lesson(8)), 'dated by the lesson itself, never today');
    assert(start(lesson(3)) === null && !past(lesson(3)), 'three days: no date, so week one, as it was');
    assert(past(lesson(7)) && !past({ ...lesson(7), lessons: { a: { stars: 1, at: ago(7) + 1 } } }), 'seven whole days, to the moment');
});

test('first week: an extra course alone, or songs alone, show it too', () => {
    const extra = (days) => ({ ...emptyProgress(), courses: { breath: { lessons: { 'br-1': { stars: 3, at: ago(days) } } }, empty: {} } });
    assert(past(extra(8)) && !past(extra(3)), 'a lesson in any course');
    assert(past(emptyProgress(), { songAt: ago(8) }) && !past(emptyProgress(), { songAt: ago(3) }), 'a song of their own');
    assert(start(lesson(9), { songAt: ago(20) }) === ago(20), 'the earliest of them');
    const songs = [{ createdAt: ago(90), shared: { owner: 'Ana' } }, { createdAt: ago(9) }, { createdAt: ago(2) }, { createdAt: null }];
    assert(earliestSong(songs) === ago(9), "their own: not a friend's, nor one with no date");
    assert(earliestSong([songs[0]]) === null && earliestSong([]) === null, 'none of their own');
});

test('first week: nothing that shows when they sang leaves them in week one', () => {
    assert(start(emptyProgress()) === null && !past(emptyProgress()), 'a new device');
    assert(!past({ ...emptyProgress(), home: 57, lessons: { a: { stars: 2 }, b: { stars: 1, at: 0 }, c: { stars: 1, at: null } }, practice: { [dayOf(ago(9))]: 0 } }), 'undated lessons, and a day with no singing in it');
    assert(!past(null) && !past({}), 'nothing at all');
});

test('first week: a lesson sung again, or a course started over, stays past it by the days practised', () => {
    const sung = { ...lesson(9), practice: { [dayOf(ago(9))]: 120 } };
    const again = recordLesson(sung, '1-comfortable', { stars: 3, percent: 95 }, NOW);
    assert(again.lessons['1-comfortable'].at === NOW && past(again), 'sung again today: the first day still counts');
    const over = restartedCourse(sung);
    assert(!Object.keys(over.lessons).length && past(over), 'started over');
    const course = restartedCourseProgress({ ...sung, lessons: {}, courses: { breath: { lessons: { b: { stars: 1, at: ago(9) } } } } }, 'breath');
    assert(past(course), "and another course's");
    assert(!past({ ...emptyProgress(), practice: { [dayOf(ago(7))]: 300 } }), "a practised day counts from its end, so never too soon");
    assert(dayOf(firstSang({ practice: { [dayOf(ago(9))]: 60 } }, null)) === dayOf(ago(9)), 'and is still that day');
});

test('first week: a course begun on Home counts from there, and Start never sends anyone back', () => {
    const begun = (days) => ({ ...emptyProgress(), startedAt: ago(days) });
    assert(past(begun(7)) && !past(begun(6)), 'as it was');
    assert(past({ ...begun(0), startedAt: 1 }), 'begun before dates were kept (1)');
    assert(start({ ...begun(2), lessons: { a: { stars: 1, at: ago(5) } } }) === ago(2), 'sung three days before Start: from Start, as it was');
    assert(past({ ...begun(0), practice: { [dayOf(ago(30))]: 300 } }), 'sang songs for a month, then pressed Start: still past it');
    assert(past(mergeProgress(begun(1), begun(10))) && past(mergeProgress(lesson(2, 'a'), lesson(9, 'b'))), 'two devices: the earlier');
});

test('first week: the switch for new singers, off and on', () => {
    assert(DATE_NEW_SINGERS === true, 'on since the 2026-12-12 launch');
    const on = { everyone: true };
    assert(start(lesson(3)) === null && start(lesson(3), on) === ago(3), 'on, they are dated from their first lesson');
    assert(!past(lesson(3), on) && past(lesson(8), on), 'and the week is still a week');
    assert(start(emptyProgress(), { ...on, songAt: ago(1) }) === ago(1), 'or their first song');
    assert(start({ ...emptyProgress(), startedAt: ago(1), courses: { breath: { lessons: { b: { at: ago(4) } } } } }, on) === ago(4), 'or a lesson before Start');
    assert(start(emptyProgress(), on) === null, 'and nothing sung is still no date');
});

test('first week: everything that waits for it gives an undated singer the same answer', () => {
    const unit = { id: 'u1', lessons: [{ id: '1-comfortable', challenge: true }], boss: { id: '1-boss' } };
    const reading = (days) => ({ ...lesson(days), courses: { 'sight-singing': { lessons: { 'ss-1-a': { stars: 1, at: ago(days) } } } } });
    const KEYS = ['stackapella.funnel', 'stackapella.asks', 'stackapella.homeQuestion', 'stackapella.lastVisit'];
    const kept = KEYS.map((key) => local.get(key));
    const song = ownSong.at;
    const had = { progress: learning.progress, me: account.me, question: { ...homeQuestion } };
    try {
        ownSong.at = null;
        assert(bossOpen(unit, lesson(8), NOW) && !bossOpen(unit, lesson(3), NOW), 'the boss');
        assert(dailyOpen(lesson(8), NOW) && !dailyOpen(lesson(3), NOW), "today's song");
        if (DATE_NEW_SINGERS) {
            // Dated from their first lesson (on since the launch): reading lines after week one, chord again inside it.
            assert(readingLevel(reading(8), NOW) === 1 && readingLevel(reading(3), NOW) === null, 'reading lines: after week one, once dated');
            assert(chordAgainDue({ ...lesson(3), home: 57 }, NOW) && !chordAgainDue({ ...lesson(8), home: 57 }, NOW), 'your chord again: in days 2 to 7, once dated');
        } else {
            assert(readingLevel(reading(8), NOW) === 1 && readingLevel(reading(3), NOW) === 1, 'reading lines: already open without a date');
            assert(!chordAgainDue({ ...lesson(3), home: 57 }, NOW) && !chordAgainDue({ ...lesson(8), home: 57 }, NOW), "your chord again: not while new singers aren't dated");
        }
        learning.progress = lesson(3);
        assert(inFirstWeek(NOW), 'Home, the singing test and the rest: three days in');
        learning.progress = lesson(8);
        assert(!inFirstWeek(NOW), 'eight days in');
        learning.progress = emptyProgress();
        ownSong.at = ago(8);
        assert(!inFirstWeek(NOW) && bossOpen(unit, { ...lesson(1) }, NOW), 'by a song alone');
        // Home's question asks a member past it; a guest without a date isn't asked, or it would take keep1's turn.
        ownSong.at = null;
        homeQuestion.state = null;
        for (const key of KEYS) local.remove(key);
        const days = [0, 3, 9].map((n) => dayOf(Date.now() - n * DAY));
        local.set('stackapella.funnel', JSON.stringify({ firsts: {}, arrived: dayOf(Date.now() - 30 * DAY) }));
        learning.progress = { ...emptyProgress(), practice: Object.fromEntries(days.map((day) => [day, 300])) };
        account.me = { id: 'm' };
        assert(dueNow() === 'regular', `a member nine days in is asked: ${dueNow()}`);
        account.me = null;
        assert(dueNow() === null, "a guest without a date isn't");
    } finally {
        ownSong.at = song;
        learning.progress = had.progress;
        account.me = had.me;
        Object.assign(homeQuestion, had.question);
        KEYS.forEach((key, i) => (kept[i] === null ? local.remove(key) : local.set(key, kept[i])));
    }
});
