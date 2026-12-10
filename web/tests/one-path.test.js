// One path (js/one-path.js): the week it's in, which of this week's days today is (from This week's own days), today's
// pieces, two devices' plans as one, what Home shows, and the read's day-14 counts.
import { OFFER_DAYS, dayComplete, dayOfWeek, doneToday, markDone, mergePath, moveOn, offerOver, offerSeen, pathNotNow, pathState, pathWeek, readDue, songLine, songNow, startPath } from '/js/one-path.js';
import { unitSong } from '/js/components/one-path.js';
import { mergeProgress } from '/js/course.js';
import { assert, test } from './harness.js';

const at = (day, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime();
const WED = '2026-12-16'; // a Wednesday

test('one path: the week counts from the start, the first song being week 1 when it was sung', () => {
    const path = startPath(null, at('2026-12-14'));
    assert(pathWeek(path, { songDone: true, at: at('2026-12-14') }) === 2, 'the song was week 1: it starts at week 2');
    assert(pathWeek(path, { songDone: false, at: at('2026-12-14') }) === 1, 'without the song: week 1');
    assert(pathWeek(path, { songDone: true, at: at('2026-12-20') }) === 2 && pathWeek(path, { songDone: true, at: at('2026-12-21') }) === 3, 'a week is seven days from the start');
    assert(pathWeek(path, { songDone: true, at: at('2027-01-25') }) === 7, 'past week 6: over');
    assert(pathWeek({ ...path, round: 2 }, { songDone: true, at: at('2026-12-14') }) === 1, 'the next six weeks start at week 1');
});

test("one path: today's day of the week agrees with This week (never Day 2 beside no days)", () => {
    const progress = (practice, goal = 3) => ({ goal, practice });
    assert(dayOfWeek(progress({}), at(WED)) === 1, 'nothing this week: day 1');
    assert(dayOfWeek(progress({ '2026-12-14': 300 }), at(WED)) === 2, 'one day counted (Monday): today is day 2');
    assert(dayOfWeek(progress({ '2026-12-14': 120 }), at(WED)) === 1, 'a day short of 5 minutes does not count, as This week has it');
    assert(dayOfWeek(progress({ '2026-12-14': 300, [WED]: 300 }), at(WED)) === 2, 'today counted: still day 2');
    assert(dayOfWeek(progress({ '2026-12-07': 300 }), at(WED)) === 1, 'last week does not count');
    assert(dayOfWeek(progress({ '2026-12-14': 300, '2026-12-15': 300 }, 2), at(WED)) === 2, 'never past the goal');
});

test("one path: a piece done is kept once, and the song's line moves on with it", () => {
    let path = startPath(null, at('2026-12-14'));
    path = markDone(path, 'song', at(WED, 9), { lines: 4 });
    assert(path.phrase === 1 && doneToday(path, at(WED)).song, 'the song ticked, the next line');
    assert(markDone(path, 'song', at(WED, 10), { lines: 4 }) === path, 'a second take today changes nothing');
    path = markDone(markDone(path, 'warmUp', at(WED, 11)), 'lesson', at(WED, 12));
    assert(dayComplete(doneToday(path, at(WED))) && !dayComplete(doneToday(path, at('2026-12-17'))), 'all three today; a new day starts empty');
    let line = markDone({ ...path, phrase: 4 }, 'song', at('2026-12-17'), { lines: 4 });
    assert(line.phrase === 5, 'the whole verse sung: past its last line, once');
    line = markDone(line, 'song', at('2026-12-18'), { lines: 4 });
    assert(line.phrase === 5, 'sung whole again: no further');
});

test("one path: two devices' plans as one", () => {
    const a = { round: 1, startedAt: 200, notNowAt: null, phrase: 2, days: [{ date: '2026-12-14', warmUp: 50 }] };
    const b = { round: 1, startedAt: 100, notNowAt: null, phrase: 1, days: [{ date: '2026-12-14', warmUp: 40, song: 60 }, { date: '2026-12-15', lesson: 70 }] };
    const m = mergePath(a, b);
    assert(m.startedAt === 100 && m.phrase === 2, 'the earlier start, the higher line');
    assert(JSON.stringify(m.days) === JSON.stringify([{ date: '2026-12-14', warmUp: 40, song: 60 }, { date: '2026-12-15', lesson: 70 }]), `every date, each piece's earlier time: ${JSON.stringify(m.days)}`);
    assert(mergePath({ ...a, round: 2 }, b).round === 2 && mergePath(a, { ...b, round: 3 }).round === 3, 'the higher round wins');
    const base = { lessons: {}, xp: { total: 0, days: {} }, practice: {}, weeks: { streak: 0, last: null } };
    assert(mergeProgress({ ...base, path: a }, { ...base, path: b }).path.startedAt === 100, 'the progress merge carries it');
    assert(!('path' in mergeProgress(base, base)), 'nothing added when neither has one');
});

test('one path: what Home shows', () => {
    assert(pathState(null, { pastWeekOne: false }) === null, 'never in week one');
    assert(pathState(null, { pastWeekOne: true }) === 'offer', 'past week one: the offer');
    assert(pathState(pathNotNow(null, 5), { pastWeekOne: true }) === null, 'Not now: it does not come again');
    // Shown on three days and not answered: Home as it was from the fourth; a third showing today still shows today.
    let seen = [];
    for (const day of ['2026-12-14', '2026-12-15', '2026-12-15', '2026-12-17']) seen = offerSeen(seen, at(day));
    assert(seen.length === OFFER_DAYS && seen.join() === '2026-12-14,2026-12-15,2026-12-17', `three days, each once: ${seen}`);
    assert(pathState(null, { pastWeekOne: true, shownDays: seen, at: at('2026-12-17', 20) }) === 'offer', 'the third day: still offered');
    assert(offerOver(seen, at('2026-12-18')) && pathState(null, { pastWeekOne: true, shownDays: seen, at: at('2026-12-18') }) === null, 'the fourth day: Home as it was');
    assert(pathState({ round: 1, startedAt: at(WED), phrase: 0, days: [] }, { pastWeekOne: true, shownDays: seen, at: at(WED) }) === 'day', 'started: the days shown no longer matter');
    const path = startPath(null, at('2026-12-14'));
    assert(pathState(path, { pastWeekOne: true, songDone: true, at: at(WED) }) === 'day', 'started: the day');
    assert(pathState(path, { pastWeekOne: true, songDone: true, at: at('2027-01-25') }) === 'end', 'six weeks over: then and now');
    assert(pathState(pathNotNow(path, at('2027-01-25')), { pastWeekOne: true, songDone: true, at: at('2027-01-26') }) === null, 'Not now at the end: Home as it was');
    const again = startPath(path, at('2027-01-26'));
    assert(again.round === 2 && again.phrase === 0 && pathState(again, { pastWeekOne: true, songDone: true, at: at('2027-01-26') }) === 'day', 'the next six weeks: round 2, from the first line');
});

test("one path: the read's day-14 counts, by the answer", () => {
    const answer = { kind: 'start', day: '2026-12-01', sent: false };
    assert(readDue(answer, at('2026-12-14')).kinds.length === 0, 'day 13: nothing');
    const d14 = readDue(answer, at('2026-12-15'));
    assert(d14.kinds.join() === 'pp_back_d14:start,pp_day14:start' && d14.sent, `day 14: both (${d14.kinds})`);
    assert(readDue({ ...answer, sent: true }, at('2026-12-15')).kinds.join() === 'pp_back_d14:start', 'day14 once only');
    assert(readDue({ ...answer, kind: 'not_now' }, at('2026-12-18')).kinds.join() === 'pp_day14:not_now', 'a first return on day 17: day14, not back_d14');
    assert(readDue(answer, at('2026-12-22')).kinds.length === 0, 'past day 20: nothing');
    assert(readDue(null).kinds.length === 0, 'no answer: nothing');
});

test("one path: the song piece, line by line, then the whole song, then the unit's song", () => {
    const path = (phrase, song = null) => ({ ...startPath(null, at('2026-12-14')), phrase, song });
    assert(JSON.stringify(songLine(path(0), false, 4)) === '{"line":1,"whole":false}', 'the first line');
    assert(JSON.stringify(songLine(path(1), true, 4)) === '{"line":1,"whole":false}', 'ticked today: the line sung, not tomorrow\'s');
    assert(JSON.stringify(songLine(path(4), false, 4)) === '{"line":4,"whole":true}', 'every line in: the whole song');
    assert(JSON.stringify(songLine(path(4), true, 4)) === '{"line":4,"whole":false}', 'the last line ticked today');
    assert(JSON.stringify(songLine(path(5), true, 4)) === '{"line":4,"whole":true}', 'the whole song ticked today');
    assert(songLine(path(2), false, null).line === 3, 'lines unknown: line by line');
    assert(songNow(path(0)) === 'amazing-grace', "Amazing Grace's verse first");
    assert(moveOn(path(4), 4, 'ode-to-joy').song === null, 'not before the whole song is sung');
    const moved = moveOn(path(5), 4, 'ode-to-joy');
    assert(moved.song === 'ode-to-joy' && moved.phrase === 0, "sung whole: the unit's song, from its first line");
    assert(moveOn(path(5), 4, null).phrase === 5 && moveOn(path(5, 'ode-to-joy'), 4, 'ode-to-joy').phrase === 5, 'nowhere to go: it stays, sung whole');
    const course = { units: [{ song: { template: 'michael-row' } }, { song: { template: 'abide-with-me', syllable: 'oo' } }, {}, { song: null }] };
    assert(unitSong(course, { unit: course.units[1] }).template === 'abide-with-me', "the next lesson's unit's song");
    assert(unitSong(course, { unit: course.units[3] }).template === 'abide-with-me', 'a unit without one: the nearest before it');
    assert(unitSong(course, null) === null, 'no next lesson: none');
});

test("one path: two devices on different songs: the one that moved on", () => {
    const a = { round: 1, startedAt: 100, song: 'ode-to-joy', phrase: 1, days: [{ date: '2026-12-15', song: 500 }] };
    const b = { round: 1, startedAt: 100, song: null, phrase: 5, days: [{ date: '2026-12-14', song: 400 }] };
    const m = mergePath(a, b);
    assert(m.song === 'ode-to-joy' && m.phrase === 1, `the later song, with its own line: ${m.song} ${m.phrase}`);
    assert(mergePath(b, a).song === 'ode-to-joy', 'either way round');
    // Moved on this morning, not yet ticked: the same last tick on both, and the move stands.
    const moved = { ...b, song: 'michael-row', phrase: 0 };
    assert(mergePath(b, moved).song === 'michael-row' && mergePath(moved, b).song === 'michael-row', 'a move undone by the other device');
});
