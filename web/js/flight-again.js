// One line of a song flown again (docs/fly-easy-plan.md, "Fly a line again"): which line, a course of that line alone, in the same country, and its
// goes: three at the most, one after another, the tune under them softer each time and gone from the last, so it's theirs when the whole song comes. Pure.
//
//   roughLine(state, course, …)  the line that went worst, { from, to, words, caught }, or null when none did
//   astrayLine(state, course)    the line sung furthest from its notes, the same, however many of its rings were caught
//   lineCourse(course, line)     the course with only its rings: `only` [first, last + 1], `starts` and `ends` in beats
//   firstGo(line)                the first go: { at, of, loud, last, best, more, over }
//   nextGo(go, how)              the one after it, as the last one went; `over` once there's none

import { wordsOf } from './flight-lyrics.js';

const LEAST = 3; // rings: fewer is no line to practice
const ROUGH = 0.5; // of its rings caught, or fewer, in a flight with all its stars; with fewer stars, any line that lost one
const HEARD = 1; // second of a line sung, at the least, to say how near its notes it was
const ALIKE = 0.05; // of what was sung: two lines as far off as each other but for this are the same, and the earlier is taken. Without it a cent here or there chose between them
const LOUD = [1, 0.5, 0]; // the tune under each go, against a first flight's (flight-guide.js)
const GLIDE = 1; // beats flown on past its last note
const WHOLE = 34; // letters: a line this short is named by all its words
const NAMED = 22; // and a longer one by its first, at the most

/** A line's words, as it's named: "Like a diamond in the sky", or its first ones, "And in despair I…". Null when it has none (a hummed part). */
export function wordsFor(course, from, to) {
    const start = course.notes[from].beat;
    const end = course.notes[to - 1].beat;
    const words = wordsOf(course).filter((word) => word.beat >= start - 0.01 && word.beat <= end).map((word) => word.text);
    const all = words.join(' ').replace(/[^\p{L}\p{N}]+$/u, '');
    if (all.length <= WHOLE) return all || null;
    let named = words[0];
    for (const word of words.slice(1, 4)) if (`${named} ${word}`.length <= NAMED) named += ` ${word}`; else break;
    return `${named.replace(/[^\p{L}\p{N}]+$/u, '')}\u2026`;
}

/** The line of `state`'s flight, of so many `stars`, that went worst, if one did and was sung at; the earliest of equals. */
export function roughLine(state, course, { stars = 3 } = {}) {
    let worst = null;
    for (const [a, b] of course.phrases) {
        const from = course.notes.findIndex((note) => note.beat >= a - 0.01 && note.beat < b);
        if (from < 0) continue;
        const to = course.notes.findLastIndex((note) => note.beat < b) + 1;
        const rings = state.rings.slice(from, to);
        const caught = rings.filter((ring) => ring.state === 'through' || ring.state === 'other').length;
        const share = caught / rings.length;
        const sung = rings.some((ring) => ring.closest < Infinity);
        if (rings.length >= LEAST && sung && (stars < 3 || share <= ROUGH) && share < (worst?.share ?? 1)) worst = { from, to, share, caught };
    }
    return worst && { from: worst.from, to: worst.to, words: wordsFor(course, worst.from, worst.to), caught: worst.caught };
}

/** The line of `state`'s flight whose singing was furthest from its notes, the earliest of those as far off (`ALIKE`); null when none was sung enough to say. */
export function astrayLine(state, course) {
    let worst = null;
    for (const [a, b] of course.phrases) {
        const from = course.notes.findIndex((note) => note.beat >= a - 0.01 && note.beat < b);
        if (from < 0) continue;
        const to = course.notes.findLastIndex((note) => note.beat < b) + 1;
        const rings = state.rings.slice(from, to);
        const sung = rings.reduce((sum, ring) => sum + ring.sung, 0);
        const share = sung && rings.reduce((sum, ring) => sum + ring.onNote, 0) / sung;
        if (rings.length >= LEAST && sung >= HEARD && share < (worst ? worst.share - ALIKE : 1)) worst = { from, to, share, caught: rings.filter((ring) => ring.state === 'through' || ring.state === 'other').length };
    }
    return worst && { from: worst.from, to: worst.to, words: wordsFor(course, worst.from, worst.to), caught: worst.caught };
}

/** The same song, key and country with only that line to sing; the rules, the rings and the bars all read `only` (flight-next.js, kite-game.js). */
export function lineCourse(course, { from, to }) {
    const last = course.notes[to - 1];
    return { ...course, forks: [], part: null, only: [from, to], starts: course.notes[from].beat, ends: Math.min(course.beats, last.beat + last.length) + GLIDE };
}

/** Its words alone, for who reads them (flight-words.js). */
export const lineWords = (course) => ({ ...course, notes: course.notes.slice(...course.only), phrases: course.phrases.filter(([a, b]) => b > course.starts && a < course.ends - GLIDE) });

/** `at` of `of`; `loud` the tune under it, 0 to 1; `last` the rings caught the time before, at first in the flight itself (`caught`); `more` how many more this time, or 0. */
export const firstGo = ({ caught = 0 }) => ({ at: 1, of: LOUD.length, loud: LOUD[0], flight: caught, last: caught, best: 0, more: 0, over: false });

/**
 * After a go with `caught` of its `rings`: every ring, and the next is the last, by themselves; every ring with no tune to follow (`alone`: on a speaker none is heard),
 * or nothing `sung`, and that's it.
 */
export function nextGo(go, { caught, rings, sung, alone }) {
    const all = caught === rings;
    const done = { ...go, last: caught, best: Math.max(go.best, caught), more: Math.max(0, caught - go.last) };
    if (!sung || go.at === go.of || (all && alone)) return { ...done, over: true };
    return { ...done, at: go.at + 1, of: all ? go.at + 1 : go.of, loud: all ? 0 : LOUD[go.at] };
}
