// When a voice off its note is told the way in Fly the Song, and when it isn't (docs/design-rules.md, "The plane says sharp or flat, and nothing else does"; Hillel,
// 2026-12-22, of the signs: "nice, i like the signs providing feedback to help you sing better"). A screen reader hears "Higher"
// or "Lower" by it (components/flight-height.js); in the picture the plane says it itself, by where it is in its ring (flight-middle.js). Pure: no page, no clock.
//
//   const sign = flightSign()
//   sign.at(state, course, beat, hold)      once a frame: `{ way: 'higher' | 'lower' }`, or null

import { WAY_SECONDS, wayTo } from './kite-game.js';

export const NEARLY = 0.25; // semitones outside its ring: this close, a singer nearly there isn't told
export const SOON = 0.4; // seconds the note must still have to be sung in: a sign there's no time to act on only scolds
export const ASTRAY = 0.45; // seconds off a note already caught before the way back to it is told
export const KEEP = 0.4; // a gap in a breathy voice this short keeps the sign up

export function flightSign() {
    let up = null; // the sign up now
    let said = null; // the note it was last true of, and when
    return {
        at(state, course, beat, hold = null) {
            // A note caught and then lost is a way back, once the voice has been off it a while: a slip mends itself, and nobody is told of it. The next note
            // due, it's that one's way that's told, whatever light is left of this one.
            if (hold?.note && hold.left > 0) {
                up = hold.astray >= ASTRAY && (up || hold.left >= SOON) ? { way: hold.off < 0 ? 'higher' : 'lower' } : null;
                if (up) said = { note: hold.note, beat };
                return up;
            }
            const to = wayTo(state, course, beat);
            // Up, it stays till the voice is in the ring; not up, it takes more than a little to bring it, on this note and not the last, and time to use it.
            const still = to?.way && (up ? true : to.out > NEARLY && to.sung >= WAY_SECONDS && to.left >= SOON);
            if (still) {
                said = { note: to.note, beat };
                up = { way: to.way };
            } else if (!(up && to && !to.way && !to.caught && to.out > 0 && to.note === said.note && (beat - said.beat) * course.secondsPerBeat < KEEP)) up = null;
            return up;
        },
    };
}
