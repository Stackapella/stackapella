// The note values a length is written with, and which notes are a triplet's: one rule for the sheet music (js/musicxml.js), the printed parts, the
// song pages' score, Fly the Song's written notes and Sing's staff (js/staff-layout.js). Pure, in divisions of a quarter note.

export const DIVISIONS = 24; // per quarter note: halves, thirds, quarters and eighths of a beat are whole numbers

// The note values a duration is written with (in divisions): longest first. Triplets carry 3:2.
const VALUES = [
    { d: 96, type: 'whole' }, { d: 72, type: 'half', dot: true }, { d: 48, type: 'half' }, { d: 36, type: 'quarter', dot: true },
    { d: 24, type: 'quarter' }, { d: 18, type: 'eighth', dot: true }, { d: 16, type: 'quarter', triplet: true }, { d: 12, type: 'eighth' },
    { d: 9, type: '16th', dot: true }, { d: 8, type: 'eighth', triplet: true }, { d: 6, type: '16th' }, { d: 4, type: '16th', triplet: true }, { d: 3, type: '32nd' },
];
// A triplet's own values, each two thirds of the plain one: every note inside a triplet is written with these, dotted ones too.
const TRIPLET_VALUES = [
    { d: 32, type: 'half' }, { d: 16, type: 'quarter' }, { d: 12, type: 'eighth', dot: true },
    { d: 8, type: 'eighth' }, { d: 6, type: '16th', dot: true }, { d: 4, type: '16th' }, { d: 2, type: '32nd' },
].map((value) => ({ ...value, triplet: true }));
// In 6/8, 9/8 and 12/8 a long note is written in whole beats: a bar of 9/8 is a dotted half tied to a dotted quarter, one of 12/8 a
// dotted whole. A plain whole note, two beats and two thirds, never is.
const COMPOUND_VALUES = [{ d: 144, type: 'whole', dot: true }, ...VALUES.slice(1)];
const THIRD_OF = { 96: 'half', 48: 'quarter', 24: 'eighth', 12: '16th' }; // what a triplet that long is three of

/** The durations (divisions) a length is written with, longest first (`compound`: in 6/8's kind of time); a length no value fits is rounded to the grid. */
export function valuesFor(duration, compound = false) {
    const out = [];
    let left = Math.round(duration);
    for (const value of compound ? COMPOUND_VALUES : VALUES) {
        while (left >= value.d) {
            out.push(value);
            left -= value.d;
        }
    }
    if (left > 0 && out.length) out[out.length - 1] = { ...out.at(-1), d: out.at(-1).d + left, odd: true };
    return out;
}

/**
 * A bar's triplets, `[{ start, length, of, missing }]` in divisions from the bar's start: where notes fall on thirds of a beat that's a
 * quarter. `cuts`: where the part's notes and rests begin and end in it. A triplet is one beat, whatever its notes are (a
 * dotted eighth, a sixteenth and an eighth too); three even notes over two beats, four or half a beat are one as well. In
 * 6/8, 9/8 and 12/8 thirds are plain eighths, and only three even notes in an eighth's time are a triplet. A pickup bar
 * (`pickup`) counts its beats back from its end, and may begin inside a triplet, `missing` its first part. `of`: the note it's
 * three of. A beat that mixes thirds with finer halves has none (valuesFor's best).
 */
export function tripletsIn(cuts, { length, pickup = false, quarters = 1 }) {
    const beat = quarters * DIVISIONS;
    const early = pickup ? (beat - (length % beat)) % beat : 0; // the part of a beat missing before the pickup
    const marks = new Set([...cuts].map((cut) => cut + early));
    const inside = (from, span) => [...marks].filter((mark) => mark > from && mark < from + span);
    const even = (from, span) => marks.has(from) && marks.has(from + span) && inside(from, span).length === 2 && marks.has(from + span / 3) && marks.has(from + (2 * span) / 3);
    const third = (mark) => mark % 3 !== 0; // no half, quarter or eighth of a beat falls there
    const found = [];
    const end = early + length;
    for (let from = 0; from < end;) {
        let span = 12;
        if (quarters !== 1) {
            if (even(from, 12)) found.push({ start: from, length: 12 });
        } else if (even(from, 96) || even(from, 48)) {
            span = even(from, 96) ? 96 : 48;
            found.push({ start: from, length: span });
        } else {
            span = 24;
            const thirds = inside(from, 24).filter(third);
            const halves = [from, from + 12].filter((half) => inside(half, 12).some(third));
            if (marks.has(from + 12) && halves.length && halves.every((half) => even(half, 12))) found.push(...halves.map((start) => ({ start, length: 12 })));
            else if (thirds.length && inside(from, 24).every((mark) => mark % 2 === 0)) found.push({ start: from, length: 24 });
        }
        from += span;
    }
    return found.map(({ start, length: span }) => {
        const missing = Math.max(0, early - start);
        return { start: start - early + missing, length: span - missing, of: THIRD_OF[span], missing };
    });
}

/**
 * What a stretch of a bar is written with, `[{ at, d, type, dot, triplet, group }]`: split where a triplet begins or ends, its
 * own values inside one (`group`, its place in `triplets`) and valuesFor's outside (`compound`, as there).
 */
export function piecesFor(from, to, triplets = [], compound = false) {
    const out = [];
    let at = from;
    const write = (value, group) => {
        out.push({ at, ...value, group });
        at += value.d;
    };
    while (at < to) {
        const group = triplets.findIndex(({ start, length }) => at >= start && at < start + length);
        if (group < 0) {
            const next = Math.min(to, ...triplets.map(({ start }) => start).filter((start) => start > at));
            for (const value of valuesFor(next - at, compound)) write(value, null);
            at = next;
            continue;
        }
        const { start, length, missing } = triplets[group];
        const left = Math.min(to, start + length) - at;
        const off = (at - start + missing) % 8;
        // One value if one fits it, else first to the triplet's next eighth, then the longest that fits.
        const room = TRIPLET_VALUES.some(({ d }) => d === left) || !off ? left : Math.min(left, 8 - off);
        const value = TRIPLET_VALUES.find(({ d }) => d <= room);
        if (value) write(value, group);
        else at += left;
    }
    return out;
}
