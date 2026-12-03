// Home's Today line (js/home-today.js; docs/home-returning-plan.md): the first case that fits, the
// stuck watch, and the slower tempo.
import { isStuck, nextPhrase, onePick, planSteps, resumeAt, slowed, todayCase, watchNext, weekOnePick, workoutPicked } from '/js/home-today.js';
import { assert, test } from './harness.js';

test('home today: a gap of four days or more offers the warm-up, while a workout can be had', () => {
    assert(todayCase({ away: 4, workoutOpen: true }) === 'gap', 'four days away');
    assert(todayCase({ away: 3, workoutOpen: true }) === null, 'three days is no gap');
    assert(todayCase({ away: 9, workoutOpen: false }) === null, "today's workout already had: nothing to offer");
    assert(todayCase({ away: 5, workoutOpen: true, stuck: true, finished: true, daily: true }) === 'gap', 'the gap comes first');
});

test('home today: then stuck, then the course finished, then the challenge, else nothing', () => {
    assert(todayCase({ stuck: true }) === 'stuck', 'stuck');
    assert(todayCase({ stuck: true, finished: true }) === 'done', 'finished is never stuck');
    assert(todayCase({ finished: true, daily: true }) === 'done', 'finished before the challenge');
    assert(todayCase({ daily: true }) === 'daily', "game mode's challenge on a day with nothing else");
    assert(todayCase({}) === null, 'nothing new');
});

test('home today: the next lesson is watched from the day it became next', () => {
    assert(watchNext(null, 'a1', '2026-11-01').day === '2026-11-01', 'a new watch starts today');
    const kept = { id: 'a1', day: '2026-10-28' };
    assert(watchNext(kept, 'a1', '2026-11-01') === kept, 'the same lesson keeps its day');
    assert(watchNext(kept, 'a2', '2026-11-01').id === 'a2', 'a new next lesson starts again');
});

test('home today: stuck is three days on one lesson with two of them sung, said once a lesson', () => {
    const watch = { id: 'a1', day: '2026-10-29' };
    const sung = { '2026-10-30': 120, '2026-11-01': 60, '2026-10-01': 300 };
    assert(isStuck(watch, sung, '2026-11-01'), 'three days, two sung');
    assert(!isStuck(watch, sung, '2026-10-31'), 'two days is not yet stuck');
    assert(!isStuck(watch, { '2026-11-01': 60, '2026-10-01': 300 }, '2026-11-01'), 'one day sung: a break, not a struggle');
    assert(!isStuck(watch, { '2026-10-30': 0, '2026-11-01': 60 }, '2026-11-01'), 'a day with no seconds is no day sung');
    assert(isStuck(watch, sung, '2026-11-01', { id: 'a1', day: '2026-11-01' }), 'said today: still shown today');
    assert(!isStuck(watch, sung, '2026-11-02', { id: 'a1', day: '2026-11-01' }), 'said on an earlier day: never again for this lesson');
    assert(isStuck(watch, sung, '2026-11-01', { id: 'a0', day: '2026-10-20' }), 'said for another lesson: this one can be said');
});

test('home today: try it slower plays a lesson at 85% of its tempo', () => {
    assert(slowed({ tempo: 80, notes: [] }, true).tempo === 68, '80 to 68');
    assert(slowed({ notes: [] }, true).tempo === 61, 'the default 72 to 61');
    const ex = { tempo: 80 };
    assert(slowed(ex, false) === ex, 'not slower: as written');
    assert(slowed(null, true) === null, 'no exercise: nothing');
});

test('daily challenge: offered past the first week; in it, from its second day once that day is sung (docs/daily-challenge-plan.md)', async () => {
    const { dailyOpen } = await import('/js/daily-pick.js');
    const { dayOf, DAY_SECONDS } = await import('/js/course.js');
    const DAY = 86400000;
    const now = new Date(2026, 10, 7, 18).getTime();
    const today = dayOf(now);
    assert(!dailyOpen({ startedAt: null, practice: {} }, now), 'never before the course starts');
    assert(!dailyOpen({ startedAt: now - 3600000, practice: { [today]: DAY_SECONDS } }, now), 'not on the first day');
    assert(!dailyOpen({ startedAt: now - 2 * DAY, practice: { [today]: DAY_SECONDS - 1 } }, now), "not before the day's five minutes");
    assert(dailyOpen({ startedAt: now - 2 * DAY, practice: { [today]: DAY_SECONDS } }, now), "day 3, today's five minutes sung");
    assert(dailyOpen({ startedAt: now - 8 * DAY, practice: {} }, now), 'past the first week, any day');
});

test('home today: arm b has one pick a day, the first that fits, with the workout when nothing else is due', () => {
    const base = { workoutOpen: true };
    assert(onePick({ ...base, away: 5, stuck: true, next: true, daily: true }) === 'gap', 'back after a gap first');
    assert(onePick({ ...base, stuck: true, next: true }) === 'stuck', 'then stuck on a lesson');
    assert(onePick({ ...base, stuck: true, phrases: true }) === 'stuck', 'stuck before the phrases');
    assert(onePick({ ...base, phrases: true, next: true, daily: true }) === 'phrases', "then tomorrow's phrases, before the next part");
    assert(!workoutPicked('phrases'), 'no workout band beside the phrases');
    assert(onePick({ ...base, next: true, finished: true, daily: true }) === 'next', 'then the next part of a song');
    assert(onePick({ ...base, finished: true, daily: true }) === 'done', 'then the course finished');
    assert(onePick({ ...base, daily: true }) === 'daily', "then today's song");
    assert(onePick(base) === 'workout', "else today's workout");
    assert(onePick({}) === null, 'nothing at all');
    assert(workoutPicked('gap') && workoutPicked('workout') && !workoutPicked('next') && !workoutPicked(null), 'the workout band follows the pick');
    // Arm a keeps its own order: the next part and the workout aren't its cases.
    assert(todayCase({ ...base, next: true }) === null, "arm a's line is as it was");
});

test("home today: week one's returns pick the lesson stopped in, then tomorrow's phrases, then the song's next phrase, then today's song, then the workout once the day is sung", () => {
    assert(weekOnePick({ stopped: true, song: true, daily: true, dayDone: true }) === 'resume', 'the lesson stopped in first');
    assert(weekOnePick({ stopped: true, phrases: true, song: true }) === 'resume', 'the lesson stopped in before the phrases');
    assert(weekOnePick({ phrases: true, song: true, daily: true, dayDone: true }) === 'phrases', "then tomorrow's phrases, kept from an earlier day");
    assert(weekOnePick({ song: true, daily: true, dayDone: true }) === 'song', "then the last song's next phrase");
    assert(weekOnePick({ daily: true, dayDone: true }) === 'daily', "then today's song, as week one had it");
    assert(weekOnePick({ dayDone: true }) === 'workout', "then the workout, once the day's minutes are sung");
    assert(weekOnePick({}) === null, 'nothing before the day is sung');
});

test('home today: a lesson picks up where it stopped, never past its last scored step', () => {
    assert(resumeAt(3, 5) === 3, 'before the scored step: where it stopped');
    assert(resumeAt(7, 5) === 5, 'past it: back on the scored step, so the stars can be earned');
    assert(resumeAt(4, -1) === 4, 'a lesson with nothing scored: where it stopped');
});

test("home today: a song's next phrase follows Coach's phrase, or the first a take didn't finish", () => {
    const ends = [4, 8, 12, 16];
    assert(nextPhrase({ phrase: 1, ends }) === 2, "Coach's phrase 2 sung: phrase 3 next");
    assert(nextPhrase({ phrase: 3, ends }) === null, 'the last phrase sung: none left');
    assert(nextPhrase({ ends, upTo: 9 }) === 2, 'a take stopped in phrase 3: phrase 3 again');
    assert(nextPhrase({ ends, upTo: 7.8 }) === 2, 'a take a moment short of a phrase end has sung it');
    assert(nextPhrase({ ends, upTo: 16 }) === null, "a take to the song's end: none left");
});

test('home today: the plan is the lesson then the pick, its one primary the first step not done today', () => {
    const plan = (o) => { const p = planSteps(o); return `${p.steps.join('+')}:${p.primary}${p.carried ? ':carried' : ''}`; };
    assert(plan({ pick: 'daily' }) === 'lesson+pick:lesson', plan({ pick: 'daily' }));
    assert(plan({ pick: 'daily', lessonDone: true }) === 'lesson+pick:pick', 'a lesson done today hands the primary to Step 2');
    assert(plan({ pick: 'daily', lessonDone: true, pickDone: true }) === 'lesson+pick:lesson', 'both done: Next lesson again');
    assert(plan({ pick: 'gap' }) === 'pick+lesson:pick', 'back after days away: the workout first');
    assert(plan({ pick: 'gap', pickDone: true }) === 'pick+lesson:lesson', 'its workout done: the lesson');
    assert(plan({ pick: 'resume' }) === 'lesson:lesson:carried', 'resume rides on the lesson');
    assert(plan({ pick: 'stuck' }) === 'lesson:pick:carried', 'stuck: Try it slower is the primary, inside the lesson');
    assert(plan({ pick: 'done', finished: true }) === 'lesson+pick:pick', 'no lesson waits: the pick (a song, a course)');
    assert(plan({}) === 'lesson:lesson', 'no pick: one step, the lesson');
    assert(plan({ pick: 'daily', director: true }) === 'lesson+pick:null', 'a director: nothing primary, Your choir leads');
});

