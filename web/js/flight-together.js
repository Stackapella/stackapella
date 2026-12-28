// Singing freely with a flight someone shared (docs/fly-replay-plan.md, "Singing freely"): two planes, and a sky that answers when the voices
// meet. Pure, and fed at the rules' own steps (flight-ears.js, STEP), so it's the same again when both are watched. There's nothing to miss here: no
// rings, no score, and never a word or a color for a note that meets nothing.
//
//   const state = freeFlight(course);
//   soar(state, course, { seconds, midi, dt, theirs })      each step: the plane as kite-game.js flies it, and `state.sky`
//   state.sky.close, .braid, .light    0 to 1: on their note (or an octave from it), in harmony with it, on the song's chord
//   state.sky.stars, .sung             each harmony held a beat, `{ beat, midi, kind }`, and the line that was sung, `[[{ beat, midi }]]`

import { FINE, fly } from './flight-line.js';
import { STEP } from './flight-ears.js';
import { chordAt, flight, step } from './kite-game.js';

export const NEAR = 0.4; // semitones from the interval that still ring as it
export const ANSWERS = 0.3; // seconds the voices agree before the sky says so
const COMES = 0.25; // and how long its answer takes to come,
const GOES = 0.8; // and to go
const CENTER = 0.2; // seconds a voice's pitch is taken over: a turn of vibrato, so a warm voice counts as well as a plain one
const FIRST = 0.1; // seconds of singing before it's drawn at all: the first reading of a note is often an octave out
const SETTLES = 1.5; // and that say which octave it's drawn in
const FAR = 7; // semitones from the picture's middle where another octave would sit better
const OUTSIDE = 0.4; // seconds past the picture's edge before it's drawn in another
const TURN = 0.2; // the glide there
const LAPSE = 0.15; // a gap this short doesn't end a harmony
const SAME = 0.8; // semitones a note may wander and be the same note
const HARMONIES = [3, 4, 5, 7, 8, 9]; // thirds, the fourth, the fifth, sixths
const POINT = 0.1; // beats between the points of the line that was sung

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const around = (x) => ((x % 12) + 12) % 12;
const apart = (a, b) => Math.min(around(a - b), around(b - a)); // semitones between two pitches, whatever their octaves

/** What `line` (flight-line.js) had just sung at `seconds` in the song: its pitch's center, or null while it breathes. */
export function sungBy({ from, heard }) {
    const long = Math.round(CENTER / STEP);
    return (seconds) => {
        const now = Math.round((seconds - from) / STEP);
        const voiced = heard.slice(Math.max(0, now - long + 1), Math.max(0, now + 1)).filter(Boolean);
        return voiced.length > long / 2 ? median(voiced) / FINE : null;
    };
}

/** How two pitches (null for silence) meet over a chord (`tones`, pitch classes): 'close', 'braid', 'light' or null. */
export function meeting(mine, theirs, tones) {
    if (mine === null) return null;
    if (theirs !== null) {
        if (apart(mine, theirs) <= NEAR) return 'close';
        if (HARMONIES.some((interval) => apart(mine - theirs, interval) <= NEAR)) return 'braid';
    }
    return tones?.some((tone) => apart(mine, tone) <= NEAR) ? 'light' : null;
}

/** The octaves, in semitones, that bring `midi` nearest the picture's middle. */
export const foldFor = (course, midi) => 12 * Math.round(((course.low + course.high) / 2 - midi) / 12) || 0;

/** A flight with no rings of its own, over the course the other was flown on. */
export function freeFlight(course) {
    const state = flight(course);
    for (const ring of [...state.rings, ...state.forks]) ring.state = 'other';
    state.sky = { close: 0, braid: 0, light: 0, stars: [], sung: [], mine: [], agreed: 0, held: null, fold: null, first: [], outside: 0 };
    return state;
}

/** One step: `seconds` in the song, `midi` what's sung (null for silence), `theirs` the other voice (sungBy). */
export function soar(state, course, { seconds, midi, dt, theirs }) {
    if (state.done) return state;
    const { sky } = state;
    const beat = seconds / course.secondsPerBeat;
    const level = state.y;
    if (midi !== null) draw(state, course, midi, dt);
    state.farFor = 0; // the octave is the picture's here, never the tune's
    const drawn = sky.fold === null ? null : midi;
    step(state, course, { beat, midi: drawn, dt });
    if (drawn === null) state.y = level; // a silence is a glide: nothing sinks
    // What only rings ask for.
    Object.assign(state, { lane: 0, boost: null, hint: null, score: 0 });

    sky.mine.push(midi);
    if (sky.mine.length > Math.round(CENTER / STEP)) sky.mine.shift();
    const voiced = sky.mine.filter((x) => x !== null);
    const mine = midi !== null && voiced.length > CENTER / STEP / 2 ? median(voiced) : null;
    const other = theirs(seconds);
    const kind = beat < 0 ? null : meeting(mine, other, chordAt(course, beat)?.map((tone) => tone - state.key));
    sky.agreed = Math.max(0, Math.min(ANSWERS + LAPSE, sky.agreed + (kind ? dt : -dt)));
    for (const name of ['close', 'braid', 'light']) {
        const on = kind === name && sky.agreed >= ANSWERS;
        sky[name] = Math.max(0, Math.min(1, sky[name] + (on ? dt / COMES : -dt / GOES)));
    }
    state.glow = Math.max(sky.close, sky.braid, sky.light) > 0.5;
    star(state, course, { kind, mine, other, beat, dt });
    if (beat >= 0) trace(sky, beat, mine === null || sky.fold === null ? null : mine + sky.fold);
    return state;
}

/** A free flight again (flight-line.js, `fly`), beside `other`, the line it was sung with. */
export function flyFree(state, course, line, other) {
    const theirs = sungBy(other);
    return fly(state, course, line, (seconds, midi) => soar(state, course, { seconds, midi, dt: STEP, theirs }));
}

/** The octave this voice is drawn in: by its first note, then by its first moments, then only when it has left the picture. It glides there. */
function draw(state, course, midi, dt) {
    const { sky } = state;
    if (sky.first) {
        sky.first.push(midi);
        if (sky.fold === null && sky.first.length < FIRST / STEP) return;
        if (sky.fold === null) state.octave = sky.fold = foldFor(course, median(sky.first));
        if (sky.first.length >= SETTLES / STEP) {
            const all = median(sky.first);
            if (Math.abs(all + sky.fold - (course.low + course.high) / 2) > FAR) sky.fold = foldFor(course, all);
            sky.first = null;
        }
    } else {
        const at = midi + sky.fold + state.key;
        sky.outside = at < course.low || at > course.high ? sky.outside + dt : 0;
        if (sky.outside >= OUTSIDE) {
            sky.fold = foldFor(course, midi + state.key);
            sky.outside = 0;
        }
    }
    state.octave += (sky.fold - state.octave) * (1 - Math.exp(-dt / TURN));
}

/** Each harmony held for a beat leaves a star; the next is another harmony's. */
function star(state, course, { kind, mine, other, beat, dt }) {
    const { sky } = state;
    const { held } = sky;
    if (!kind) {
        if (held && (held.gap += dt) > LAPSE) sky.held = null;
        return;
    }
    const same = held?.kind === kind && Math.abs(held.mine - mine) < SAME && (held.other === null) === (other === null) && Math.abs((held.other ?? 0) - (other ?? 0)) < SAME;
    if (!same) {
        sky.held = { kind, mine, other, for: dt, gap: 0, beat, starred: false };
        return;
    }
    held.gap = 0;
    held.for += dt;
    if (held.starred || held.for < course.secondsPerBeat) return;
    held.starred = true;
    sky.stars.push({ beat: held.beat, midi: mine + sky.fold, kind });
    state.streamers = Math.min(8, state.streamers + 1);
    state.events.push({ type: 'harmony', kind });
}

/** Whether the song's last note was really sung, where there's no ring on it to catch: a good part of it, never a breath into it. `held`, `{ sung }`, keeps the count, a voice's own. */
export function sangLast(held, course, { beat, heard, dt }) {
    const last = course.notes.at(-1);
    if (beat < last.beat) held.sung = 0;
    else if (heard !== null && beat < last.beat + last.length) held.sung += dt / course.secondsPerBeat;
    return held.sung >= Math.min(1, last.length * 0.4);
}

const EASY = 0.6; // beats either side that a point of the drawn line is taken over, so a step between notes is a curve
const STROKE = 0.5; // beats: a shorter stretch is a breath or a slip, no line

/** The sung line as it's drawn at the end: `[[{ beat, midi }]]`, smooth, and only what was really sung. */
export const drawnLine = ({ sung }) => sung.filter((run) => run.length > 1 && run.at(-1).beat - run[0].beat >= STROKE).map((run) => run
    .filter((point, i) => i % 3 === 0 || i === run.length - 1)
    .map(({ beat }) => {
        let [sum, weight] = [0, 0]; // the nearest count most
        for (const other of run) {
            const w = Math.max(0, 1 - Math.abs(other.beat - beat) / EASY);
            sum += other.midi * w;
            weight += w;
        }
        return { beat, midi: sum / weight };
    }));

/** The line as it's kept for the end, by each moment's settled pitch: a point every so often, a new stretch after a silence or in another octave. */
function trace(sky, beat, midi) {
    const stretch = sky.sung.at(-1);
    if (midi === null) {
        if (stretch?.length) sky.sung.push([]);
    } else if (!stretch || (stretch.length && Math.abs(midi - stretch.at(-1).midi) > 9)) sky.sung.push([{ beat, midi }]);
    else if (!stretch.length || beat - stretch.at(-1).beat >= POINT) stretch.push({ beat, midi });
}
