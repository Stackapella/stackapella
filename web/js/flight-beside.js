// Flights flown beside one another (docs/fly-replay-plan.md, "Voices of your own"): someone's shared flight, or the singer's own earlier ones, as the
// planes beside the one that leads. Pure, and nothing of the app's, so the game, a shared flight's page and its video draw the same planes.
//
//   const met = ensemble(song, shift, flights)    each as it's kept or shared (flight-share.js), the one whose rings count first
//   met.course, .line, .sang, .lines              that one's course (`free`: nobody's rings to sing), its line, the parts sung, every one's notes
//   const beside = met.setOut(lifts)              their planes from the start: `until(seconds)`, `seen()` as they're drawn, `state` the first's

import { asKept } from './public/flight-follow.js';
import { fly, movesIn, unpackLine } from './flight-line.js';
import { flyFree, freeFlight } from './flight-together.js';
import { courseFlown, everyNote, flight, tuneOf } from './kite-game.js';

// Their planes' edges and streamers, a paint for each voice in the order they were sung: teal, cornflower blue and plain white paper. None is the singer's
// red, the rings' violet or a caught note's gold, and each is told from the others by color-blind eyes too (tests/flight-beside.test.js). They're all light:
// a darker one is lost against the night.
export const TINTS = [0x5fc4bc, 0x5f95e6, 0xfbf5e6];
const SIDES = [-1, 1, -2]; // where each flies, in wingspans off the one that leads: the first on the side away from the notes at the right
const APART = 14; // semitones between two lines' middles that still make one picture

/** The planes as the scene is asked for them (kite-watercolor.js, `friends`). `order`: where each comes in the order they were sung, when that isn't as they're given. */
export const planesFor = (count, order = [0, 1, 2]) => SIDES.slice(0, count).map((side, i) => ({ tint: TINTS[order[i]], side }));

const middleOf = (notes) => notes.reduce((sum, { midi }) => sum + midi, 0) / notes.length;

/** The octaves, in semitones, a line is drawn from where it was sung to be seen with another (a bass and a soprano); mostly none. */
export function liftFor(notes, theirs) {
    const gap = middleOf(notes) - middleOf(theirs);
    return Math.sign(gap) * 12 * Math.ceil(Math.max(0, Math.abs(gap) - APART) / 12) || 0;
}

/** Other lines as a course keeps them in its picture (kite-game.js, `beside`): a line's notes, or null for one sung freely, which goes where the picture is. */
export const inPictureOf = (lines, lifts) => lines.flatMap((notes, i) => (notes ?? []).map(({ beat, length, midi }) => ({ beat, length, midi: midi + lifts[i] })));

export function ensemble(song, shift, flights) {
    const course = (one, beside = []) => courseFlown(song, { shift, harmony: one.fork ?? false, line: one.part, octave: one.octave, rules: one.v ?? null, open: one.open ?? null, beside }, one.rings);
    const [first] = flights;
    const ringed = flights.map((one, i) => (i && !one.part ? null : course(one)));
    const lines = ringed.map((own) => own && everyNote([...own.notes, ...own.forks]));
    const lifts = lines.map((notes, i) => (i && notes ? liftFor(lines[0], notes) : 0));
    const line = unpackLine(first);
    const moves = ringed[0] ? movesIn(ringed[0], line, first.octave) : [];
    const all = { ...course(first, inPictureOf(lines.slice(1), lifts.slice(1))), free: true, ...(moves.length ? { moves } : {}) }; // sung freely over one whose key moved: it moves with it
    return {
        course: all,
        line,
        moves,
        lines,
        lifts,
        sang: flights.filter((one, i) => !i || one.part).map((one) => one.part ?? tuneOf(song).key),
        /** `lifts`: a line's for each, beside another than the first; `from` 1: all but the first, which is flown by whoever asks. */
        setOut(each = lifts, from = 0) {
            const planes = flights.map((one, i) => {
                const own = ringed[i];
                const state = own ? flight(own, { octave: one.octave }) : freeFlight(all);
                const flown = own ? fly(state, own, i ? unpackLine(one) : line) : flyFree(state, all, unpackLine(one), line);
                const lift = each[own ? i : 0] ?? 0;
                const lifted = {};
                if (own) state.flies = { course: own, lift }; // the part it's drawn by: its own, never the one that leads
                return {
                    state,
                    seen: () => (lift ? Object.assign(lifted, state, { y: state.y + lift, heard: state.heard === null ? null : state.heard + lift }) : state),
                    until(seconds) {
                        flown.until(seconds);
                        if (own) asKept(state, one);
                        state.events.length = 0;
                    },
                };
            }).slice(from);
            return { state: planes[0]?.state ?? null, seen: () => planes.map((plane) => plane.seen()), until: (seconds) => planes.forEach((plane) => plane.until(seconds)) };
        },
    };
}
