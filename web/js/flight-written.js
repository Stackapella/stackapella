// Real notes on Fly the Song's staff, for who reads music: whoever has chosen the Staff view in Sing (docs/kite-game-plan.md, "The staff"; Hillel,
// 2026-12-23: "show music notes so sight readers know note length"). Everyone else has the words alone, and never loads this file.
//
// A note's values are the sheet music's own (js/musicxml.js): split at the bar lines and tied, dotted quarters in 6/8, triplets with their 3. A syllable
// that slides has a head for each pitch, close together: on steps this tall a slur would be a slanted line across the staff, and nothing on it slants. The harmony's way is the other voice on the staff: teal, its stems turned the other way.
//
// The note to sing and the next are always there whole, however narrow the screen (`fitted`): written a little smaller first; then the next one, or a
// long slide, as a printed page does where its line ends, by its first head with a tie running on. The rest of it is written when it's its turn.
//
//   const writing = flightWriting(template);            the scene's `written` option
//   writing.headsOf(note)                               a ring as it's written: `[{ midi, beat, until, glyph, flag, dot, triplet, ties, slides, same }]`
//   fitted(first, next, { room, gap, space, beat })     which of their heads are drawn, and how big: `{ scale, first: { from, to }, next: { from, to } }`
//   writing.draw(pen, note, x, how)                     one, its left edge at `x`: where it ends
//
// Pure, but for the pen it's given (flight-notes.js).

import { DIVISIONS, metreOf, piecesFor, quartersAt, tripletsIn } from './musicxml.js';
import { barAt } from './theory.js';

const GLYPH = { whole: 'whole', half: 'half' }; // every other value's head is the black one
const FLAG = { eighth: ['flag8thUp', 'flag8thDown'], '16th': ['flag16thUp', 'flag16thDown'], '32nd': ['flag32ndUp', 'flag32ndDown'] }; // its stem up, and down
/** The signs it's written with, beside the staff's own (flight-notes.js). */
export const WRITTEN = { black: 'noteheadBlack', half: 'noteheadHalf', whole: 'noteheadWhole', flag8thUp: 'flag8thUp', flag8thDown: 'flag8thDown', flag16thUp: 'flag16thUp', flag16thDown: 'flag16thDown', flag32ndUp: 'flag32ndUp', flag32ndDown: 'flag32ndDown', dot: 'augmentationDot', three: 'tuplet3' };

// In spaces of the staff: a head, a whole note's, what comes beside one, what's between two, and two of one slide.
const [HEAD, WHOLE, SIGN, FLAGGED, DOT, BETWEEN, CLOSE, OPEN] = [1.18, 1.69, 1.25, 0.8, 0.66, 0.42, 0.18, 0.85];
const STEM = 3.1;
const LEAST = 0.8; // written smaller than this, it's shortened first
const MIDDLE = 4; // the staff's middle line: under it a stem goes up

export function flightWriting(template) {
    const known = new WeakMap();
    const at = (beat) => quartersAt(template, beat) * DIVISIONS;
    // Each part's notes in divisions, `[from, to, pitch]`: which triplet a note is in is told by the notes beside it.
    const lines = (template.parts ?? []).map((part) => (part.guide?.notes ?? []).map((one) => [Math.round(at(one.beat)), Math.round(at(one.beat + one.length)), one.pitch]));
    const lineOf = (from, to, pitch) => {
        const same = (exact) => lines.find((line) => line.some(([a, b, p]) => a === from && b === to && (!exact || p === pitch)));
        return same(true) ?? same(false) ?? [[from, to, pitch]];
    };
    /** The triplets of a note's bar (musicxml.js, tripletsIn), and where the bar starts, in divisions. */
    const tripletsBy = (line, bar) => {
        const start = Math.round(at(bar.start));
        const length = Math.round(at(bar.start + bar.beats)) - start;
        const cuts = line.flatMap(([from, to]) => [from - start, to - start]).filter((cut) => cut >= 0 && cut <= length);
        const { quarters } = metreOf(bar.timeSignature);
        return { start, triplets: tripletsIn(new Set([0, length, ...cuts]), { length, quarters }), compound: quarters !== 1 };
    };
    const headsOf = (note) => {
        if (known.has(note)) return known.get(note);
        const heads = [];
        for (const word of note.sung ?? [note]) {
            const pitches = word.slide ?? [word];
            pitches.forEach(({ beat, length, midi }, i) => {
                const end = beat + length;
                const line = lineOf(Math.round(at(beat)), Math.round(at(end)), midi);
                let from = beat;
                while (end - from > 1e-3) {
                    const bar = barAt(template, from + 1e-4);
                    const to = Math.min(end, Math.max(bar.start + bar.beats, from + 1e-2));
                    const { start, triplets, compound } = tripletsBy(line, bar);
                    const first = Math.round(at(from)) - start;
                    const values = piecesFor(first, Math.max(first + 3, Math.round(at(to)) - start), triplets, compound); // a grace note too is written
                    const all = values.reduce((sum, { d }) => sum + d, 0);
                    values.forEach(({ type, dot = false, triplet = false }, k) => {
                        const long = ((to - from) * values[k].d) / all;
                        const before = values.slice(0, k).reduce((sum, { d }) => sum + d, 0);
                        heads.push({
                            midi, beat: from + ((to - from) * before) / all, until: from + ((to - from) * before) / all + long, glyph: GLYPH[type] ?? 'black', flag: FLAG[type] ?? null, dot, triplet,
                            ties: k < values.length - 1 || to < end - 1e-3, slides: i < pitches.length - 1, same: heads.at(-1)?.midi === midi, // `same`: no sign of its own
                        });
                    });
                    from = to;
                }
            });
        }
        known.set(note, heads);
        return heads;
    };
    return { headsOf, fitted, widthOf, partOf, draw: drawnWith(headsOf), signs: WRITTEN };
}

const wideOf = (head) => (head.glyph === 'whole' ? WHOLE : HEAD);
const between = (head) => (head.slides && !head.ties ? CLOSE : BETWEEN);
const upOf = (head, staff, turned) => turned ?? staff.stepOf(head.midi) < MIDDLE;

/** How wide heads `from` to `to` of a note are, in spaces. */
export function widthOf(heads, { from = 0, to = heads.length }, staff, turned = null) {
    let wide = 0;
    for (let i = from; i < to; i++) {
        const head = heads[i];
        const signed = !head.same && staff.signOf(head);
        wide += (signed ? SIGN : 0) + wideOf(head) + (head.dot ? DOT : 0) + (head.flag && upOf(head, staff, turned) ? FLAGGED : 0) + (i < to - 1 ? between(head) : 0);
    }
    return wide + (to < heads.length ? OPEN : 0);
}

/** The heads of one voice that sound with heads `from` to `to` of `longest`, the voice written with the most: a range of its own, never empty. */
export function partOf(heads, { from, to }, longest) {
    if (heads === longest) return { from, to };
    const [start, end] = [longest[from].beat, longest[Math.min(longest.length, Math.ceil(to)) - 1].until];
    const first = Math.max(0, heads.findLastIndex((head) => head.beat <= start + 1e-6));
    return { from: first, to: Math.max(first + 1, heads.filter((head) => head.beat < end - 1e-6).length) };
}

/**
 * How the note to sing and the next are written in `room` px, so both are there whole. Each is `{ heads, wide(range), size }`; `space`, px to a space at
 * full size; `gap`, px between the two; `beat`, now. A note shortened goes on from the head being sung.
 */
export function fitted(first, next, { room, gap, space, beat }) {
    const ranges = [first, next].map((one) => one && { from: 0, to: one.heads.length });
    const need = () => [first, next].reduce((sum, one, i) => sum + (one ? one.wide(ranges[i]) * one.size * space : 0), 0);
    const free = room - (next ? gap : 0);
    const scale = () => free / need();
    // The next one shortened first, from its end; then what's been sung of this one goes, and then its end.
    while (next && scale() < LEAST && ranges[1].to > 1) ranges[1].to -= 1;
    const sung = first ? Math.max(0, first.heads.findLastIndex((head) => head.beat <= beat + 1e-6)) : 0;
    while (scale() < LEAST && ranges[0].from < sung) ranges[0].from += 1;
    while (scale() < LEAST && ranges[0].to > ranges[0].from + 1) ranges[0].to -= 1;
    return { scale: Math.min(1, scale()), first: ranges[0], next: ranges[1] };
}

/**
 * One note, its left edge at `x`: the bare paper round it all first, then the paint. `how`: `{ space, staff, heightOf, levelOf, strength, light, from, to }`, `to`
 * may be between two heads while one is coming in; `turned`: its stems all up (true) or down, two voices on one staff; `harmony`: in the harmony's own paint.
 */
const drawnWith = (headsOf) => (pen, note, x, { space, staff, heightOf, levelOf, strength, light = 0, from = 0, to = Infinity, turned = null, harmony = false }) => {
    const heads = headsOf(note);
    const last = Math.min(heads.length, to);
    const [bare, ledger, paint] = [0, 2, harmony ? 3 : 1];
    let end = x;
    for (const body of [bare, paint]) {
        let at = x;
        for (let i = from; i < last; i++) {
            const head = heads[i];
            const here = strength * Math.min(1, last - i);
            const y = heightOf(head.midi);
            const up = upOf(head, staff, turned);
            const wide = wideOf(head) * space;
            const sign = head.same ? null : staff.signOf(head);
            if (sign) {
                if (body) pen.sign(sign, at, y, space, here);
                at += SIGN * space;
            }
            if (!body) for (const step of staff.ledgers(head.midi)) pen.line(at + wide / 2, levelOf(step), wide * 0.85, 0.5, here * 0.7, 0, ledger);
            if (head.glyph !== 'whole') {
                const stem = up ? at + wide - 0.09 * space : at + 0.09 * space;
                pen.line(stem, y + ((up ? -1 : 1) * (STEM + 0.16) * space) / 2, 0.085 * space, (STEM / 2 - 0.1) * space, here, light, body);
                if (head.flag) pen.sign(head.flag[up ? 0 : 1], stem - 0.06 * space, y + (up ? -STEM : STEM) * space, space, here, [light, body]);
                if (head.triplet) pen.sign('three', at + wide / 2 - 0.45 * space, y + (up ? -STEM - 0.45 : STEM + 1.35) * space, space * 0.8, here, [light, body]);
            } else if (head.triplet) pen.sign('three', at + wide / 2 - 0.45 * space, y - 1.2 * space, space * 0.8, here, [light, body]);
            pen.sign(head.glyph, at, y, space, here, [light, body]);
            const middle = at + wide / 2;
            end = at + wide + (head.flag && up ? FLAGGED * space : 0);
            if (head.dot) {
                // Beside the head, or past its flag, which comes down to it on stems this short; a hair over the head's own line.
                pen.sign('dot', end + 0.26 * space, y - 0.28 * space, space * 1.25, here, [light, body]);
                end += DOT * space;
            }
            const under = up ? 1 : -1; // away from the stem
            const whole = i + 1 < last;
            if (i < heads.length - 1 && (head.ties || (head.slides && !whole))) {
                // To the next head, or where the note is shortened, running on.
                const next = whole ? end + (BETWEEN + 0.45) * space : end + OPEN * space;
                pen.arc(middle, next, y + under * 0.95 * space, 0.34 * space * under, here, light, body);
            }
            at = end + between(head) * space;
        }
    }
    return end;
};
