// Listen, then your turn (Hillel's "Match a note", screen 8a, 2026-12-08; docs/design-rules.md "Listen, then your turn"): which
// lesson steps have it, and the words it opens with. A step with it says whose turn it is, waits for a tap before they sing,
// ticks each note as it's matched, and has one button that always says what it does (components/exercise.js `turns`).

import { sing2On } from './sing2.js';

/** The beginner course's unit 1, on since the 2026-12-12 launch with the first song (js/your-song-on.js). */
export const TURNS_UNIT_1 = true;
/** Song courses: each line heard, then sung back. On since 2026-12-29 (Hillel: "everything possible live now"). */
export const TURNS_SONGS = true;

/** A step heard first and then sung, and so in turns. Pure. */
export const inTurns = (step) => step?.kind === 'play' && step.exercise?.turn === true && step.exercise.score !== 'heard';

/** Whether this step has it here: `course` an extra course's (none: the beginner one), `unit` its place in it, `song` a song course's step. */
export function turnsOn(step, { course = null, unit = 0, song = false } = {}) {
    if (!inTurns(step)) return false;
    if (song) return TURNS_SONGS;
    if (!course && unit === 0) return TURNS_UNIT_1 || sing2On(); // sing2's unit 1 steps are written for turns
    return true;
}

/** Steps whose singing comes in on the beat (an answer to a call, a rhythm): your turn comes by itself, with no tap to miss it by. */
export const onTheBeat = (exercise) => !!(exercise?.answer || exercise?.rhythm);

const LONGEST_TITLE = 60; // a first sentence longer than this isn't a title

/**
 * A step's words as a short title and a line: its own headline where the course gives one, else its first sentence, then the
 * rest; a step of one sentence is its title. The course's words only: nothing is made up here. Pure.
 */
export function titleAndLine(text, headline = '') {
    const words = String(text ?? '').trim();
    if (headline) return { title: headline, line: words };
    const [, first, rest] = words.match(/^(.+?[.!?…]["”»]?)\s+(\S[\s\S]*)$/) ?? [];
    if (!first || first.length > LONGEST_TITLE) return { title: words, line: '' };
    return { title: first.replace(/\.$/, ''), line: rest };
}
