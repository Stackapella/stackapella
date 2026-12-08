// Your chord again (docs/first-week-plan.md, change 2): on days 2 to 7, the end of the day's first lesson offers
// "Hear yesterday's chord. Sing your note inside it." Two guide voices sound the chord built on the note the singer found
// (it doesn't follow them this time), and they hold their note inside it for 5 seconds. Kept as numbers only, in synced
// progress (`progress.chordAgain`: [{ date, inTuneSeconds, centsOff }], at most 14, day one's included): the seconds in
// tune of 5 and the mean cents off. Never audio. Pure: course.js merges with it.

import { weekStart } from './first-week.js';

export const CHORD_SECONDS = 5; // the chord rings this long; in tune is counted inside it
export const IN_TUNE_CENTS = 50; // the lesson's relaxed band (scoring.js STRICTNESS.relaxed)
export const MOST = 14; // entries kept (the contract)
export const UP_BY = 0.5; // better than day one by at least this many seconds: chord_again_up
const DAY = 86400000;

const dayKey = (at) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** One entry a date, every date from both sides; the same date on both keeps the greater inTuneSeconds. Newest 14. */
export function mergeChordAgain(mine = [], theirs = []) {
    const out = new Map();
    for (const entry of [...(mine ?? []), ...(theirs ?? [])]) {
        if (!entry?.date) continue;
        const had = out.get(entry.date);
        if (!had || entry.inTuneSeconds > had.inTuneSeconds) out.set(entry.date, entry);
    }
    return [...out.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-MOST);
}

/** The list with today's result kept (a better one the same day replaces it). */
export const withResult = (list, entry) => mergeChordAgain(list, [entry]);

/** Whether the step may be offered now: days 2 to 7 of the singer's start, a found note, and not yet sung today. */
export function chordAgainDue(progress, at = Date.now()) {
    const started = weekStart(progress, at);
    if (!started || typeof progress?.home !== 'number') return false;
    const days = Math.round((Date.parse(dayKey(at)) - Date.parse(dayKey(started))) / DAY);
    if (days < 1 || days > 6) return false;
    return !(progress.chordAgain ?? []).some((e) => e.date === dayKey(at));
}

/** Day one's figure: the earliest entry kept (lesson 1's chord), or null. */
export const dayOne = (list = []) => [...list].sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

/** Cents from `midi` to the nearest `target` in any octave (your note sung an octave up or down still counts). */
export function centsFrom(midi, target) {
    const cents = ((midi - target) * 100) % 1200;
    const folded = ((cents % 1200) + 1200) % 1200;
    return Math.min(folded, 1200 - folded);
}

/**
 * The measure while the chord rings: feed each pitch frame (MIDI or null for no clear pitch) with its length in seconds.
 * In tune means within the relaxed band of the found note. Pure; returns the next state.
 */
export function measure(state = { inTune: 0, centsSum: 0, frames: 0 }, midi, dt, target) {
    if (midi === null || midi === undefined || !Number.isFinite(midi)) return state;
    const cents = centsFrom(midi, target);
    return { inTune: state.inTune + (cents <= IN_TUNE_CENTS ? dt : 0), centsSum: state.centsSum + cents, frames: state.frames + 1 };
}

/** The entry kept for today from a finished measure: seconds in tune of 5 (one decimal) and the mean cents off. */
export function resultOf(state, at = Date.now()) {
    return {
        date: dayKey(at),
        inTuneSeconds: Math.round(Math.min(CHORD_SECONDS, state.inTune) * 10) / 10,
        centsOff: state.frames ? Math.round(state.centsSum / state.frames) : 0,
    };
}

/** How today compares with day one, never "worse": 'up' (by UP_BY or more), 'same', or 'first' with no day one. */
export function compare(today, first) {
    if (!first || first.date === today.date) return 'first';
    return today.inTuneSeconds - first.inTuneSeconds >= UP_BY ? 'up' : 'same';
}
