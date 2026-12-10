// One path (docs/big-features-2026-12.md feature 1; docs/practice-plan.md slice 1; Hillel, 2026-12-10: "Yes, build it"):
// past week one, Home's one card is the next six weeks. A day is three pieces (the workout's warm-up, the next lesson, a line
// of Amazing Grace in their key), each opened from Home and ticked when they're back. The days a week are the weekly goal
// that exists (2, 3 or 5). Kept in the synced progress as `path` (contract account.learning; ai-backend's rules):
// `{ round, startedAt, notNowAt, song, phrase, days: [{ date, warmUp, lesson, song }] }`: `song` the template whose lines
// `phrase` counts (Amazing Grace's verse first, then the unit's song), `phrase` past its last line once it was sung whole.
// Pure: no stores, so tests and
// course.js's merge read it.

import { DAY_SECONDS, dayOf, weekOf } from './course.js';

export const PATH_WEEKS = 6;
export const PIECES = ['warmUp', 'lesson', 'song'];
export const FIRST_SONG = 'amazing-grace';
const DAY = 86400000;
const MAX_DAYS = 60; // the days kept (ai-backend's limit)

/** The days of a path as a map by date. */
const byDate = (days = []) => new Map(days.map((d) => [d.date, d]));
const earlier = (a, b) => (a && b ? Math.min(a, b) : (a ?? b ?? null));

/** The song a path's lines are of. */
export const songNow = (path) => path?.song ?? FIRST_SONG;

/** When a path's song was last ticked (ms), or 0. */
const lastSong = (path) => Math.max(0, ...(path?.days ?? []).map((d) => d.song ?? 0));

/**
 * Two devices' paths as one (the contract's rule): the higher round wins; within a round the earlier start, the later Not now,
 * and every date from both, each piece at its earlier time; another song on each, the one further along with its line (ticked
 * later, or just moved on), else the higher line.
 */
export function mergePath(mine, theirs) {
    if (!mine || !theirs) return mine ?? theirs ?? null;
    if ((mine.round ?? 1) !== (theirs.round ?? 1)) return (mine.round ?? 1) > (theirs.round ?? 1) ? mine : theirs;
    // Another song on each: the one ticked later; ticked at the same time, the one that just moved on (its line the lower).
    const later = lastSong(mine) - lastSong(theirs);
    const ahead = songNow(mine) === songNow(theirs) ? null : later ? (later > 0 ? mine : theirs) : (mine.phrase ?? 0) <= (theirs.phrase ?? 0) ? mine : theirs;
    const a = byDate(mine.days);
    const b = byDate(theirs.days);
    const days = [...new Set([...a.keys(), ...b.keys()])].sort().slice(-MAX_DAYS).map((date) => {
        const x = a.get(date) ?? {};
        const y = b.get(date) ?? {};
        return Object.fromEntries([['date', date], ...PIECES.map((p) => [p, earlier(x[p], y[p])]).filter(([, at]) => at)]);
    });
    const notNow = [mine.notNowAt, theirs.notNowAt].filter(Boolean);
    return {
        ...theirs,
        ...mine,
        startedAt: earlier(mine.startedAt, theirs.startedAt),
        notNowAt: notNow.length ? Math.max(...notNow) : null,
        ...(ahead ? { song: ahead.song ?? null, phrase: ahead.phrase ?? 0 } : { phrase: Math.max(mine.phrase ?? 0, theirs.phrase ?? 0) }),
        days,
    };
}

/** Whole days from one local day ('YYYY-MM-DD') to another. */
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / DAY);

/**
 * The week the path is in (1 to 6), or 7 once its six weeks are over. The first round of someone who sang all of their first
 * song starts at week 2: the song was their week 1 (the mock's "Week 2 of 6").
 */
export function pathWeek(path, { songDone = false, at = Date.now() } = {}) {
    if (!path?.startedAt) return null;
    const first = (path.round ?? 1) === 1 && songDone ? 2 : 1;
    return Math.min(PATH_WEEKS + 1, first + Math.floor(daysBetween(dayOf(path.startedAt), dayOf(at)) / 7));
}

/**
 * Which of this week's days today is, read from the same days This week shows (the mock had "Day 2 of 3" beside "No days
 * yet"): the days that count so far, today among them once it counts, else the next. Never past the goal.
 */
export function dayOfWeek(progress, at = Date.now()) {
    const today = dayOf(at);
    const week = weekOf(today);
    const counted = Object.entries(progress?.practice ?? {}).filter(([day, seconds]) => weekOf(day) === week && seconds >= DAY_SECONDS);
    const todayCounts = counted.some(([day]) => day === today);
    const goal = progress?.goal ?? 3;
    return Math.max(1, Math.min(goal, counted.length + (todayCounts ? 0 : 1)));
}

/** Today's pieces done, `{ warmUp, lesson, song }` as booleans. */
export function doneToday(path, at = Date.now()) {
    const day = (path?.days ?? []).find((d) => d.date === dayOf(at)) ?? {};
    return Object.fromEntries(PIECES.map((p) => [p, !!day[p]]));
}

/**
 * A path with `piece` done today (kept once: the first time stands), the song's line moving on with it: past the last line
 * (`lines`), once, when the whole song was sung. Pure.
 */
export function markDone(path, piece, at = Date.now(), { lines = null } = {}) {
    const date = dayOf(at);
    const days = path.days ?? [];
    const today = days.find((d) => d.date === date) ?? { date };
    if (today[piece]) return path;
    const phrase = piece === 'song' ? Math.min((path.phrase ?? 0) + 1, Number.isInteger(lines) ? lines + 1 : Infinity) : (path.phrase ?? 0);
    return { ...path, phrase, days: [...days.filter((d) => d.date !== date), { ...today, [piece]: at }].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_DAYS) };
}

/**
 * What the song piece is today, `{ line, whole }`: the line to sing (1 on), or the whole song once every line is in. Ticked
 * today, the one that was sung. `lines` unknown: line by line.
 */
export function songLine(path, done, lines = null) {
    const phrase = path?.phrase ?? 0;
    const known = Number.isInteger(lines);
    if (done) return known && phrase > lines ? { line: lines, whole: true } : { line: Math.max(1, phrase), whole: false };
    return known && phrase >= lines ? { line: lines, whole: true } : { line: phrase + 1, whole: false };
}

/**
 * On a new day, once the song was sung whole: the next song (the unit's, `unitSong`), from its first line. The same song, or
 * none to go to: it stays, sung whole. Pure.
 */
export function moveOn(path, lines, unitSong) {
    if (!path || !Number.isInteger(lines) || (path.phrase ?? 0) <= lines || !unitSong || unitSong === songNow(path)) return path;
    return { ...path, song: unitSong, phrase: 0 };
}

/** The days the offer shows before Home is as it was, unless they answered it (the coordinator, 2026-12-11: forever nags). */
export const OFFER_DAYS = 3;

/** The days the offer was shown (local days, 'YYYY-MM-DD') with today kept once, at most OFFER_DAYS. Pure. */
export const offerSeen = (days, at = Date.now()) => (days.includes(dayOf(at)) ? days : [...days, dayOf(at)]).slice(-OFFER_DAYS);

/** Shown on OFFER_DAYS earlier days and never answered: the offer is over. Today showing it again doesn't count twice. */
export const offerOver = (days = [], at = Date.now()) => days.filter((d) => d !== dayOf(at)).length >= OFFER_DAYS;

/** Every piece done today: a plan day (counted once, pp_day_w<week>). */
export const dayComplete = (done) => PIECES.every((p) => done[p]);

/**
 * What Home shows: `offer` (once week one is over, nothing started, never said Not now, on up to OFFER_DAYS days), `day` (weeks 1 to 6), `end` (past
 * week 6, until the next six weeks are started or Not now), or null (Home as it was). `pastWeekOne` from js/first-week.js.
 */
export function pathState(path, { pastWeekOne = false, songDone = false, shownDays = [], at = Date.now() } = {}) {
    if (!pastWeekOne) return null;
    if (!path?.startedAt) return path?.notNowAt || offerOver(shownDays, at) ? null : 'offer';
    if (pathWeek(path, { songDone, at }) <= PATH_WEEKS) return 'day';
    // Six weeks over: then and now, until they start again (a new round) or say Not now to it.
    return path.notNowAt && path.notNowAt > path.startedAt ? null : 'end';
}

/** Start (or start again): a new round from today. */
export function startPath(path, at = Date.now()) {
    return { round: path?.startedAt ? (path.round ?? 1) + 1 : (path?.round ?? 1), startedAt: at, notNowAt: null, song: null, phrase: 0, days: path?.days ?? [] };
}

/** Not now: on the offer, it doesn't come again; at week 6's end, Home is as it was. */
export const pathNotNow = (path, at = Date.now()) => ({ round: 1, phrase: 0, days: [], ...path, notNowAt: at });

/**
 * The plan's read (ai-backend's, 2026-12-10): with the answer kept on this device (`start` or `not_now`, and its day), the
 * count due today, if any: `pp_back_d14:<answer>` on the 14th day after it, and `pp_day14:<answer>` once, on the first return
 * in days 14 to 20. `sent`: the day14 count already sent. Returns `{ kinds, sent }`.
 */
export function readDue(answer, at = Date.now()) {
    if (!answer?.kind || !answer.day) return { kinds: [], sent: !!answer?.sent };
    const days = daysBetween(answer.day, dayOf(at));
    const kinds = [];
    if (days === 14) kinds.push(`pp_back_d14:${answer.kind}`);
    if (!answer.sent && days >= 14 && days <= 20) kinds.push(`pp_day14:${answer.kind}`);
    return { kinds, sent: !!answer.sent || kinds.some((k) => k.startsWith('pp_day14')) };
}
