// Which written part a friend flies beside a shared flight (docs/fly-replay-plan.md, "A written part"): the key is the other singer's and
// stays, so it's the part and its octave that fit the voice, from one comfortable note they hold (or the range the app has for them). Pure.
//
//   partToFollow(template, { shift, taken: ['soprano'], sung: 57 })  →  { part: 'tenor', octave: 0, fits: true, leans: null }, or null
//   courseBeside(template, met, offer)                               →  its rings, with the other singer's line kept in the picture

import { courseFrom, everyNote, harmonyPart } from './kite-game.js';

export const UNDER = 8; // semitones under a comfortable note that are still easy to sing,
export const OVER = 8; // and over it (keyFromNote's own limit, kite-game.js)
export const ENOUGH = 0.9; // of a part's notes in reach: it fits

/** What's easy to sing: around the note held, kept inside the range the app knows; that range alone when no note was found. */
function reachOf(sung, range) {
    if (sung === null) return range;
    const note = Math.round(sung); // a voice is never quite on it: a few cents mustn't cost a part its lowest note
    const around = { low: note - UNDER, high: note + OVER };
    if (!range) return around;
    const both = { low: Math.max(around.low, range.low), high: Math.min(around.high, range.high) };
    return both.high - both.low >= 12 ? both : around; // a held note the range doesn't explain: believe the note
}

/**
 * The part to offer: the harmony the game offers any voice like it (harmonyPart, kite-game.js) while that one is free and fits as written; else every one
 * nobody has sung yet (`taken`), as written and an octave either way, by how many of its notes are in reach. One that
 * fits as written comes before any that must move, since a part an octave down can land under the bass; then the nearer the middle of the voice.
 * `octave` is what's added to the part to sit in the voice; `leans`, when it doesn't fit, is where it goes past it: 'low' or 'high'. `null` when no
 * part is left.
 */
export function partToFollow(template, { shift, taken = [], sung = null, range = null }) {
    const reach = reachOf(sung, range);
    const middle = reach ? (sung ?? (reach.low + reach.high) / 2) : null;
    const usual = harmonyPart(template, shift, reach)?.key;
    let best = null;
    for (const part of template.parts) {
        const notes = (part.guide?.notes ?? []).filter((note) => Number.isFinite(note.pitch)).map((note) => note.pitch + shift);
        if (taken.includes(part.key) || part.kind === 'instrument' || !notes.length) continue;
        const center = notes.reduce((a, b) => a + b, 0) / notes.length;
        for (const octave of [0, -12, 12]) {
            const inReach = reach ? notes.filter((midi) => midi + octave >= reach.low && midi + octave <= reach.high).length / notes.length : octave === 0 ? 1 : 0;
            const off = middle === null ? 0 : Math.abs(center + octave - middle);
            const under = reach ? notes.filter((midi) => midi + octave < reach.low).length / notes.length : 0;
            const fits = inReach >= ENOUGH;
            const one = { part: part.key, octave, fits, leans: fits || !reach ? null : under * 2 >= 1 - inReach ? 'low' : 'high', rank: [fits ? (octave ? 1 : part.key === usual ? 3 : 2) : 0, fits ? 0 : inReach, -off] };
            const first = best ? one.rank.findIndex((value, i) => Math.abs(value - best.rank[i]) > 1e-9) : 0;
            if (!best || (first >= 0 && one.rank[first] > best.rank[first])) best = one;
        }
    }
    if (!best) return null;
    const { part, octave, fits, leans } = best;
    return { part, octave, fits, leans };
}

const APART = 14; // semitones between the two lines' middles that still make one picture

const middleOf = (notes) => notes.reduce((sum, { midi }) => sum + midi, 0) / notes.length;

/**
 * The course of `part` in the key of `met` (flight-friend.js), with the notes they flew in the picture beside it (`course.beside`), so both planes'
 * heights are true. `lift`: the octaves, in semitones, their plane is drawn from where it was sung, only when the parts are too far apart to be
 * seen together (a bass and a soprano). `open`: how open its rings start (flight-reach.js). `octave`: what's added to the part to sit in the voice (partToFollow), for its clef.
 */
export function courseBeside(template, met, part, octave = 0, open = null) {
    const theirs = everyNote([...met.course.notes, ...met.course.forks]);
    const alone = courseFrom(template, { shift: met.course.shift, line: part });
    const gap = middleOf(everyNote(alone.notes)) - middleOf(theirs);
    const lift = Math.sign(gap) * 12 * Math.ceil(Math.max(0, Math.abs(gap) - APART) / 12) || 0;
    const beside = theirs.map(({ beat, length, midi }) => ({ beat, length, midi: midi + lift }));
    return { course: courseFrom(template, { shift: met.course.shift, line: part, beside, octave: -octave || 0, open }), lift };
}
