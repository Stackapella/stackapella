// What to do better, said with the line that's offered again (docs/kite-game-plan.md, "One thing to do better"): one thing, and only when the flight's own numbers plainly show it.
// A wrong one costs more than none, so a flight that shows nothing plainly, or two things at once, is told nothing. Pure: the course and the line of the voice as it was heard in, a word's name out.
//
//   betterFor(course, line, { octave, from, to })   'high', 'low', 'leaps' or 'long', or null; `from` and `to` the offered line's notes: it has to be so there too
//   againFor(state, course, line, { stars, off })   the line to fly again, with that said of it as `advice`: one that went badly (roughAgain), else, `well`, the one with most of it (wellAgain)

import { astrayLine, roughLine, wordsFor } from './flight-again.js';
import { STEP } from './flight-ears.js';
import { FINE } from './flight-line.js';
import { everyNote } from './kite-game.js';

const LAGS = Array.from({ length: 13 }, (_, i) => i * 0.05); // seconds behind the song they may have sung: found first, or the note before would be taken for this one
const SHORT = 0.3; // seconds: a quicker note says nothing of where it was meant
const [FROM, TO] = [0.4, 0.92]; // of a note: after the slide into it, before it's let go
const VOICED = 0.6; // of that, heard
const [MANY, FEW] = [10, 4]; // notes it takes to say anything, and of the kind it's said of
const OUT = 0.6; // semitones off, in the middle, those notes are, the same way,
const APART = 0.6; // and further than all the others,
const TRUE = 0.45; // which are about right,
const EVEN = 0.6; // and not all over the place themselves
const MOST = 0.75; // of those notes that far the one way
const SURE = 4; // times what chance would make of it
const HIGH = 0.3; // of the notes, by their height
const LEAP = 5; // semitones up from the note before: a fourth
const FOLLOWS = 0.6; // of the tune's own ups and downs, in what they sang: somebody on one note all through is off its top and its foot, and no one kind of note is why
const LONG = 1.2; // seconds
const LETS_GO = 0.25; // of a long note's end, where every voice falls
const LEAST = 3; // rings: fewer is no line to practice

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length;
const spread = (list) => Math.sqrt(mean(list.map((x) => (x - mean(list)) ** 2)) * (list.length / Math.max(1, list.length - 1)));

/** How far off each note was, semitones, in the lag they sang at: `[{ note, i, seconds, off, before, sank }]`, `before` the note before it. */
function sung(course, line, octave) {
    const pace = course.secondsPerBeat;
    const notes = course.notes.flatMap((ring, ringAt) => everyNote(ring.sung ?? [ring]).map((note) => ({ ...note, ringAt })));
    const heard = (from, to) => {
        const [a, b] = [from, to].map((at) => Math.round((at - line.from) / STEP));
        return line.heard.slice(Math.max(0, a), Math.max(0, b)).filter(Boolean).map((reading) => reading / FINE + octave);
    };
    const offs = (lag, [a, b] = [FROM, TO]) => notes.map((note) => {
        const [at, seconds] = [note.beat * pace + lag, note.length * pace];
        if (seconds < SHORT) return null;
        const voice = heard(at + a * seconds, at + b * seconds);
        return voice.length * STEP < VOICED * (b - a) * seconds ? null : middle(voice.map((midi) => midi - note.midi));
    });
    const cost = (list) => {
        const known = list.filter((off) => off !== null);
        return known.length ? mean(known.map((off) => Math.min(3, Math.abs(off)))) + (notes.length - known.length) / notes.length : Infinity;
    };
    const lag = LAGS.reduce((best, one) => {
        const now = cost(offs(one));
        return now < best.cost - 0.01 ? { lag: one, cost: now } : best;
    }, { lag: 0, cost: Infinity }).lag;
    return offs(lag).flatMap((off, i) => {
        if (off === null) return [];
        const seconds = notes[i].length * pace;
        const at = notes[i].beat * pace + lag;
        const [early, late] = seconds < LONG ? [[], []] : [heard(at + 0.2 * seconds, at + 0.5 * seconds), heard(at + 0.65 * seconds, at + seconds - LETS_GO)];
        return [{ note: notes[i], seconds, off, up: i ? notes[i].midi - notes[i - 1].midi : 0, sank: early.length > 5 && late.length > 5 ? middle(late) - middle(early) : null }];
    });
}

/** Whether `some` were off the one way (`sign`), plainly, and `rest` not. */
function plainly(some, rest, sign) {
    if (some.length < FEW || rest.length < FEW) return false;
    const [a, b] = [some.map((off) => off * sign), rest.map((off) => off * sign)];
    const chance = Math.sqrt(spread(a) ** 2 / a.length + spread(b) ** 2 / b.length + 0.1 ** 2);
    return middle(a) >= OUT && a.filter((off) => off >= OUT * 0.75).length >= MOST * a.length && Math.abs(middle(b)) <= TRUE && spread(b) <= EVEN && mean(a) - mean(b) >= Math.max(APART, SURE * chance);
}

/** The one fault a whole flight plainly shows, and the rings of the notes that have it: `{ kind, rings }`, or null. */
function shown(course, line, octave) {
    if (course.free || course.only || !line?.heard?.length) return null;
    const notes = sung(course, line, octave);
    if (notes.length < MANY) return null;
    const heights = notes.map(({ note }) => note.midi).sort((a, b) => a - b);
    const [top, foot] = [heights[Math.floor(notes.length * (1 - HIGH))], heights[Math.floor(notes.length * HIGH)]];
    if (top === foot || spread(notes.map(({ note, off }) => note.midi + off)) < FOLLOWS * spread(heights)) return null;
    const kinds = {
        high: [({ note }) => note.midi >= top, -1],
        low: [({ note }) => note.midi <= foot, 1],
        leaps: [({ up }) => up >= LEAP, 1],
    };
    const offs = (list) => list.map(({ off }) => off);
    const found = Object.entries(kinds).flatMap(([kind, [is, sign]]) => {
        const some = notes.filter(is);
        return plainly(offs(some), offs(notes.filter((one) => !is(one))), sign) ? [[kind, some.filter(({ off }) => off * sign >= OUT * 0.75)]] : [];
    });
    const held = notes.filter(({ sank }) => sank !== null);
    const sank = held.filter((one) => one.sank <= -OUT * 0.75);
    if (held.length >= FEW && sank.length >= MOST * held.length && middle(held.map((one) => one.sank)) <= -OUT && notes.filter(({ seconds, off }) => seconds < LONG && Math.abs(off) <= OUT).length * 2 >= notes.length - held.length) found.push(['long', sank]);
    if (found.length !== 1) return null;
    const [[kind, those]] = found;
    return { kind, rings: those.map(({ note }) => note.ringAt) };
}

export function betterFor(course, line, { octave = 0, from = 0, to = course.notes.length } = {}) {
    const fault = shown(course, line, octave);
    return fault?.rings.some((ring) => ring >= from && ring < to) ? fault.kind : null;
}

/** The line with the most of those notes in it, the earliest of equals. */
function lineWith(state, course, { rings }) {
    let most = null;
    for (const [a, b] of course.phrases) {
        const from = course.notes.findIndex((note) => note.beat >= a - 0.01 && note.beat < b);
        if (from < 0) continue;
        const to = course.notes.findLastIndex((note) => note.beat < b) + 1;
        const those = rings.filter((ring) => ring >= from && ring < to).length;
        if (to - from >= LEAST && those > (most?.those ?? 0)) most = { from, to, those };
    }
    return most && { from: most.from, to: most.to, words: wordsFor(course, most.from, most.to), caught: state.rings.slice(most.from, most.to).filter((ring) => ring.state === 'through' || ring.state === 'other').length };
}

/** The line of this flight to offer again, in the octave it was sung in: the one furthest off when little was in tune (`off`), else the hardest (flight-again.js); null when none went badly. */
export function roughAgain(state, course, line, { stars, off = false }) {
    const { octave } = state;
    const rough = (off && astrayLine(state, course)) || roughLine(state, course, { stars });
    return rough && { ...rough, octave, advice: betterFor(course, line, { octave, ...rough }), well: false };
}

/**
 * When none went badly but the flight as a whole plainly shows one thing to do better: the line with most of it. Somebody who nearly has it is who gets the most from one word (2026-12-28).
 * Some 15 ms on a computer for a long song, so never as the song ends.
 */
export function wellAgain(state, course, line) {
    const { octave } = state;
    const fault = shown(course, line, octave);
    const best = fault && lineWith(state, course, fault);
    return best && { ...best, octave, advice: fault.kind, well: true };
}

export const againFor = (state, course, line, how) => roughAgain(state, course, line, how) ?? wellAgain(state, course, line);
