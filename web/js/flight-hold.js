// A note held, in Fly the Song (Hillel, 2026-12-23: "part of the challenge is hitting the notes but then there's also the challenge of continuing to sing the
// note in tune ... show you're continuing to do a good job, not that you've done it and the job is over"). Catching a ring begins something the voice keeps
// alive, from then until it lets go or the next note comes. This says how it's going, for the picture alone: nothing here is judged, scored, kept or said,
// and the rules (kite-game.js) never read it.
//
// It's as kind as an ear is, not as a tuner is. The rules' own "steady" asks for the note's center within 0.35 of a half step for half a second, and
// a singer who isn't trained hardly ever gives that, on notes anyone would call in tune.
//
//   const hold = flightHold(course)
//   hold.hear(state, beat, dt)    once a frame, after the rules
//   hold.note                     the note being held, or null; `hold.midi` its height now (a slide's goes with it)
//   hold.right                     whether it has been sung right on for long enough (kite-game.js, rightOn)
//   hold.on                       0 to 1: how well it's in tune this moment, eased: down gently, back quickly
//   hold.good                      the same, not eased, for a picture that eases its own ways
//   hold.held                     seconds of it sung in tune so far
//   hold.grown                    0 to 1: how far what it grows has come. It only ever grows
//   hold.sits                      where this voice sits over the notes, in semitones, as far as that's forgiven
//   hold.off                      semitones over (or under) the note, while a voice is
//   hold.astray, hold.left         seconds the voice has been off it, and seconds till the next note is due (under 0 when it's past)
//   hold.ended                    { note, grown, midi } in the one frame it's over
//   hold.through                  the note let go a moment early, for a breath: near enough its end to be shown as sung to it, till its time is up

import { HOLDS, midiAt } from './kite-game.js';

export const TRUE = [0.3, 1.4]; // semitones from the note: right on it to here, and nothing from there; a slope between, never a gate
const [SITS, MOST] = [6, 0.35]; // a voice sits a little over or under the notes, and that's its own: learned over this many seconds of holding, and this much of it forgiven
const [EVEN, WAVERS] = [0.15, 0.7]; // semitones the voice moves about its center: even, and wavering. A vibrato isn't wavering
const LATE = 0.7; // seconds: a singer behind the song is still on this note when the next is due, and it isn't taken from them
const [COMES, GOES] = [0.12, 0.32]; // seconds to come alive, and to ease off
const NEARLY = 0.6; // of a note's time: let go after this, it was sung through. Nobody who breathes at the end of a line is shown to have failed
const LETS_GO = 0.22; // seconds of silence that are the end of it: longer than any consonant or lost reading
export const QUICK = HOLDS; // seconds: a note shorter than this is only a ring caught, so nothing begins in a quick run
const [SOON, LATER] = [1, 4]; // it grows at two speeds, 7 parts to 3: the first second shows the most, and a long note never arrives

const smooth = (a, b, x) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
};

export function flightHold(course, { written = false } = {}) { // `written`: over with the note's own time, as its note at the staff is (flight-hang.js)
    const pace = course.secondsPerBeat; // its notes are asked for each time: the song moves to the singer's own key as it lifts off
    const seen = new Set(); // the rings already begun or passed over
    let quiet = 0;
    let left = false; // the flight went back to before it
    const hold = { note: null, ring: null, right: false, midi: 0, sits: 0, good: 0, on: 0, held: 0, grown: 0, off: 0, astray: 0, left: 0, ended: null, through: null };

    /** When a note's time is over: as the next one is due, or for a line's last, a rest after it, as long as it's sung. */
    const due = (note) => {
        const next = course.notes.find((one) => one.beat > note.beat + 0.01);
        if (written && next && next.beat > note.beat + note.length) return note.beat + note.length;
        return next ? next.beat : note.beat + note.length + 2;
    };
    const end = () => {
        hold.ended = { note: hold.note, grown: hold.grown, midi: hold.midi };
        hold.note = null;
    };

    hold.hear = (state, beat, dt) => {
        hold.ended = null;
        if (left && hold.note) end();
        if (hold.through && (left || beat >= hold.through.beat + hold.through.length)) hold.through = null;
        left = false;
        for (const [line, rings] of [[course.notes, state.rings], [course.forks, state.forks]]) {
            rings.forEach((ring, i) => {
                if (ring.state !== 'through' || seen.has(ring)) return;
                seen.add(ring);
                const note = line[i];
                if (note.length * pace < QUICK || state.heard === null) return;
                if (hold.note) end();
                Object.assign(hold, { note, ring, through: null, on: 0, held: 0, grown: 0, astray: 0 });
                quiet = 0;
            });
        }
        hold.right = !!hold.note && hold.ring.right === true;
        if (!hold.note) {
            hold.on = 0;
            return hold;
        }
        hold.midi = midiAt(hold.note, Math.min(beat, hold.note.beat + hold.note.length));
        const voiced = state.heard !== null && state.recent.length > 0;
        quiet = voiced ? 0 : quiet + dt;
        // Its center over the last third of a second, so a vibrato is as in tune as a straight tone.
        if (voiced) hold.off = state.recent.reduce((sum, { midi }) => sum + midi, 0) / state.recent.length - hold.midi;
        let good = hold.on; // a reading lost is not a note lost
        if (voiced) {
            const near = 1 - smooth(...TRUE, Math.abs(hold.off - hold.sits));
            if (near > 0.3) hold.sits += (Math.min(MOST, Math.max(-MOST, hold.off)) - hold.sits) * (1 - Math.exp(-dt / SITS));
            good = near * (1 - 0.35 * smooth(EVEN, WAVERS, state.shake * 0.6) * (1 - state.wave.on));
        }
        hold.good = good;
        const past = (beat - due(hold.note)) * pace;
        hold.on += (good - hold.on) * (1 - Math.exp(-dt / (good > hold.on ? COMES : GOES)));
        hold.left = -past;
        if (voiced) hold.astray = good < 0.1 ? hold.astray + dt : 0;
        if (voiced) hold.held += dt * good;
        hold.grown = 0.7 * (1 - Math.exp(-hold.held / SOON)) + 0.3 * (1 - Math.exp(-hold.held / LATER));
        if (quiet >= LETS_GO && past < 0 && good > 0.4 && (beat - hold.note.beat) * pace - quiet >= NEARLY * hold.note.length * pace) hold.through = hold.note;
        if (quiet >= LETS_GO || past >= LATE || (past >= 0 && hold.on < 0.25) || (written && past >= LETS_GO)) end();
        return hold;
    };
    /** The flight is back at an earlier beat (js/flight-pause.js), as `state`: the rings caught before it aren't caught again, and those after it may be. */
    hold.back = (state) => {
        seen.clear();
        for (const ring of [...state.rings, ...state.forks]) if (ring.state === 'through') seen.add(ring);
        left = true;
    };
    return hold;
}
