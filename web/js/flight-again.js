// One line of a song flown again, for practice (docs/fly-easy-plan.md, "Fly a line again"): which line, and a course of that line alone, in
// the same country. Pure.
//
//   roughLine(state, course)     the line that went worst, { from, to, words }, or null when none went badly
//   lineCourse(course, line)     the course with only its rings: `only` [first, last + 1], `starts` and `ends` in beats

import { wordsOf } from './flight-lyrics.js';

const LEAST = 3; // rings: fewer is no line to practice
const ROUGH = 0.5; // of its rings caught, or fewer
const GLIDE = 1; // beats flown on past its last note
const NAMED = 22; // letters of its first words, at the most

/** A line's first words, as it's named: "How I wonder what". Null when it has none (a hummed part). */
export function wordsFor(course, from, to) {
    const start = course.notes[from].beat;
    const end = course.notes[to - 1].beat;
    const words = wordsOf(course).filter((word) => word.beat >= start - 0.01 && word.beat <= end).map((word) => word.text);
    let named = words[0] ?? '';
    for (const word of words.slice(1, 4)) if (`${named} ${word}`.length <= NAMED) named += ` ${word}`; else break;
    return named.replace(/[^\p{L}\p{N}]+$/u, '') || null;
}

/** The line of `state`'s flight that went worst, if one went badly and was sung at; the earliest of equals. */
export function roughLine(state, course) {
    let worst = null;
    for (const [a, b] of course.phrases) {
        const from = course.notes.findIndex((note) => note.beat >= a - 0.01 && note.beat < b);
        if (from < 0) continue;
        const to = course.notes.findLastIndex((note) => note.beat < b) + 1;
        const rings = state.rings.slice(from, to);
        const share = rings.filter((ring) => ring.state === 'through' || ring.state === 'other').length / rings.length;
        const sung = rings.some((ring) => ring.closest < Infinity);
        if (rings.length >= LEAST && sung && share <= ROUGH && share < (worst?.share ?? 1)) worst = { from, to, share };
    }
    return worst && { from: worst.from, to: worst.to, words: wordsFor(course, worst.from, worst.to) };
}

/** The same song, key and country with only that line to sing; the rules, the rings and the bars all read `only` (flight-next.js, kite-game.js). */
export function lineCourse(course, { from, to }) {
    const last = course.notes[to - 1];
    return { ...course, forks: [], part: null, only: [from, to], starts: course.notes[from].beat, ends: Math.min(course.beats, last.beat + last.length) + GLIDE };
}

/** Its words alone, for who reads them (flight-words.js). */
export const lineWords = (course) => ({ ...course, notes: course.notes.slice(...course.only), phrases: course.phrases.filter(([a, b]) => b > course.starts && a < course.ends - GLIDE) });
