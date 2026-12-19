// "I already sing" (docs/feature-ideas.md item 3, Learner; the courses lead's call through ai-voice, 2026-11-29): a quiet
// one-minute check beside lesson 1's start for singers who can already match a note. Their note (which also sets the
// lessons' comfortable note), 3 Match a note items and 1 Sing it back pattern of four, from the singing test's turns
// (js/singing-test/). No scores, bands or boards. A pass starts them at unit 3; units 1 and 2 stay open, shown as
// skipped (no stars), and every lesson in them can still be sung. Kept in progress as `placed` (contract: account.learning).
import { local } from './storage.js';

export const START_UNIT = 3; // a pass starts here (Moving notes)
export const CENTS = 50; // within this of the target is a note matched
export const MATCHES = 3; // Match a note items
export const MATCHES_TO_PASS = 2;
export const PATTERN_TO_PASS = 3; // of the pattern's 4 notes
const DONE = 'stackapella.ias'; // the check, taken on this device (it's offered once a device)
const PART = 'stackapella.arrivalPart'; // a part page's song and part, kept on arrival

const SONG = 'stackapella.arrivalSong'; // a song or part page's song, kept on arrival

const near = (cents) => typeof cents === 'number' && Math.abs(cents) <= CENTS;

/** Whether the check passed: 2 of 3 notes within 50 cents, and 3 of the pattern's 4. `back` is backItem's measures. */
export function passed(matches, back) {
    const matched = matches.filter((m) => near(m?.centsOff)).length;
    const pattern = (back?.notes ?? []).filter((n) => near(n?.centsOff)).length;
    return matched >= MATCHES_TO_PASS && pattern >= PATTERN_TO_PASS;
}

/** The check's items from a run (js/singing-test/run.js createRun): the first 3 Match a note items and 1 pattern, none practice. */
export function checkItems(items) {
    const real = items.filter((s) => !s.practice);
    return [...real.filter((s) => s.event === 'match').slice(0, MATCHES), ...real.filter((s) => s.event === 'back').slice(0, 1)];
}

/** Progress placed at `unit`: the units before it from the second on opened (testedOut), and where it was placed. */
export function placedProgress(progress, units, { unit = START_UNIT, at = Date.now() } = {}) {
    const open = units.slice(1, unit).map((u) => u.id);
    return { ...progress, placed: { at, unit, from: 'ias' }, testedOut: [...new Set([...(progress.testedOut ?? []), ...open])] };
}

/** Whether a unit (by its index) was skipped by the check: before the unit it placed them at. */
export const skippedUnit = (progress, index) => !!progress?.placed && index < progress.placed.unit - 1;

/** Whether the quiet link shows: not taken on this device, no lesson finished yet, and not in an app's own browser. */
export function offered(progress, { inApp = false, done = local.get(DONE) } = {}) {
    return !done && !inApp && !Object.keys(progress?.lessons ?? {}).length && !progress?.placed;
}

/** The check taken on this device: never offered again here. */
export const taken = () => local.set(DONE, '1');

/**
 * A part page's song and part, kept on arrival (ref=part-page), for a pass to offer that part's song course. `picked`: no
 * link named it (part1's arm b chose it for a song page's arrival), so nothing says they came for it.
 */
export function keepArrivalPart(song, part, { picked = false } = {}) {
    if (song && part) local.set(PART, JSON.stringify(picked ? { song, part, picked: true } : { song, part }));
}

/** The song a song or part page brought them to: with a part of it kept, it's their song (js/arrived-song.js). */
export function keepArrivalSong(song) {
    if (song) local.set(SONG, song);
}

export const arrivalSong = () => local.get(SONG) || arrivalPart()?.song || null;

export function arrivalPart() {
    try {
        return JSON.parse(local.get(PART) ?? 'null');
    } catch {
        return null;
    }
}
