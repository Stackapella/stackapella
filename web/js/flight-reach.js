// How far a ring of Fly the Song reaches (docs/fly-easy-plan.md; Hillel, 2026-12-22, after flying it: "i'm not a great singer and found it hard
// but managed to get some rings"). A new singer's rings are open wide and close in a little with each one caught, to what the game always
// had; they open again when it goes badly. Nothing says so: a ring is always a circle, a little bigger while it's open (radiusOf, js/flight-frame.js),
// what it forgives outside that is never drawn, and it keeps the size it came into the picture with. Pure: no page, no picture, no clock.
//
//   reachOf(course, i, open)    { up, down }, semitones from ring `i`'s note that still count as in it
//   after(open, caught)         how open the rings are once another has been caught or missed
//   openFor({ kept, lessons })    where a flight starts: what the last one left, else what the app knows of the singer
//
// However open, a ring stops short of the notes beside it (the last other pitch before, the next one after). So staying on the note before
// never catches a ring, and one note held through a song catches little more than it ever did.

export const CLOSEST = 1.1; // semitones either side: the game's own ring, a good singer's
export const WIDEST = 2.5; // and a new singer's
const TRUE = 1.5; // where the rings of somebody who sings true begin
const SHORT = 0.9; // of the way to a note beside it, at the most
const CLOSES = 0.04; // for one caught,
const OPENS = 0.2; // and for one missed: they hold still for whoever catches five of six

const first = (note) => note.midi;
const last = (note) => (note.slide ?? [note]).at(-1).midi;

/** The nearest pitch in time, either way, that isn't ring `i`'s own: how far it is from the note, up or down; null when there's none. */
function beside(notes, i, way) {
    const [own, theirs] = way < 0 ? [first(notes[i]), last] : [last(notes[i]), first];
    for (let j = i + way; notes[j]; j += way) if (Math.abs(theirs(notes[j]) - own) >= 0.5) return theirs(notes[j]) - own;
    return null;
}

/** Ring `i`'s reach in a flight whose rings are `open`; one with no such thing (null) has them all at the course's own tolerance. */
export function reachOf({ notes, tolerance }, i, open) {
    if (open === null) return { up: tolerance, down: tolerance };
    const reach = { up: open, down: open };
    for (const off of [beside(notes, i, -1), beside(notes, i, 1)]) {
        if (off === null) continue;
        const side = off > 0 ? 'up' : 'down';
        reach[side] = Math.max(Math.min(reach[side], SHORT * Math.abs(off)), tolerance);
    }
    return reach;
}

/** The furthest ring `i` may open in a flight, for whatever in the land has to be clear of it: the same land however the rings start. */
export const widestOf = (course, i) => reachOf(course, i, (course.open ?? null) === null ? null : WIDEST);

/** How open a flown course's rings began, for whoever flies it again; null when every ring was the closest all the way, as they all once were. */
export const openOf = (state, course) => (state.rings.some(({ reach }) => Math.max(reach.up, reach.down) > course.tolerance) ? course.open ?? null : null);

/** How far outside a ring a voice is, `off` semitones from its note (up is more): 0 in it. */
export const outside = ({ up, down }, off) => Math.max(0, off - up, -off - down);

/** Still open wide: a new singer's, or one it goes hard for. The song waits for them on a speaker (flight-waits.js). */
export const stillWide = (open) => (open ?? 0) > TRUE;

/** What a ring caught counts, against the closest one's: a wide one is easier, so scores compare however open the rings were. */
export const worthOf = ({ up, down }, tolerance = CLOSEST) => (2 * tolerance) / (up + down);

const between = (open) => Math.round(Math.min(WIDEST, Math.max(CLOSEST, open)) * 100) / 100; // exact in a share, too
export const after = (open, caught) => between(open + (caught ? -CLOSES : OPENS));

const [LOW, HIGH] = [60, 90]; // lesson scores: at LOW and under a new singer's rings, at HIGH and over TRUE

/**
 * How open a flight's rings start. `kept`: what the last flight left. Before there is one, `lessons`: the lessons' scores of 100, oldest first. They're
 * sung along with a guide, so good ones still leave the rings a little open. Nothing known: a new singer's. (A range says how high someone sings, not how true: it's for the key.)
 */
export function openFor({ kept = null, lessons = [] } = {}) {
    if (Number.isFinite(kept)) return between(kept);
    const scores = lessons.filter(Number.isFinite).slice(-5).sort((a, b) => a - b);
    if (!scores.length) return WIDEST;
    const middle = scores[Math.floor(scores.length / 2)];
    return between(WIDEST + (TRUE - WIDEST) * Math.min(1, Math.max(0, (middle - LOW) / (HIGH - LOW))));
}
