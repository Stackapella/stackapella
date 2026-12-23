// The sign by the plane in Fly the Song: an arrow and "Higher" or "Lower" (docs/design-rules.md, "A sign helps, and then it's gone"; Hillel,
// 2026-12-22, of the signs: "nice, i like the signs providing feedback to help you sing better"). When it comes, when it goes and where it stands, so the
// component (components/flight-height.js) only draws it. Pure: no page, no clock.
//
//   const sign = flightSign()
//   sign.at(state, course, beat)      once a frame: `{ way: 'higher' | 'lower', steps }`, or null
//   signPlace({ ... })                the middle of the sign, clear of the plane, its rings, the notes at the left, Back and the words

import { WAY_SECONDS, wayTo } from './kite-game.js';

export const NEARLY = 0.25; // semitones outside its ring: this close, the picture says it, and a singer nearly there isn't told
export const SOON = 0.4; // seconds the note must still have to be sung in: a word there's no time to act on only scolds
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
                up = hold.astray >= ASTRAY && (up || hold.left >= SOON) ? { way: hold.off < 0 ? 'higher' : 'lower', steps: Math.abs(hold.off) < 2.5 ? 1 : Math.abs(hold.off) < 5 ? 2 : 3 } : null;
                if (up) said = { note: hold.note, beat };
                return up;
            }
            const to = wayTo(state, course, beat);
            // Up, it stays till the voice is in the ring; not up, it takes more than a little to bring it, on this note and not the last, and time to use it.
            const still = to?.way && (up ? true : to.out > NEARLY && to.sung >= WAY_SECONDS && to.left >= SOON);
            if (still) {
                said = { note: to.note, beat };
                up = { way: to.way, steps: to.steps };
            } else if (!(up && to && !to.way && !to.caught && to.out > 0 && to.note === said.note && (beat - said.beat) * course.secondsPerBeat < KEEP)) up = null;
            return up;
        },
    };
}

const GAP = 8; // px of bare picture round it
const TOWARD = 24; // px from the plane's own height, on the side to go

/**
 * Where it stands, px. `plane` and `rings`: boxes to keep off, `{ left, top, right, bottom }`; `room`: the box it may be in; `size`: its own `{ w, h }`;
 * `last`: the place it had (`slot`), kept while it's clear, so it never hops about. Beside the plane and clear of every ring in sight, so an eye on the
 * plane reads it without leaving and it moves only as the plane does; with no room there, past the rings on the side to go. Never on the other side.
 */
export function signPlace({ way, plane, rings = [], room, size, last = null }) {
    const side = way === 'higher' ? -1 : 1;
    const boxes = [plane, ...rings];
    const [w, h] = [size.w / 2, size.h / 2];
    const within = (value, low, high) => Math.max(low, Math.min(high, value));
    const y = within((plane.top + plane.bottom) / 2 + side * TOWARD, room.top + h, room.bottom - h);
    const places = {
        right: { x: Math.max(...boxes.map((box) => box.right)) + GAP + w, y },
        left: { x: Math.min(...boxes.map((box) => box.left)) - GAP - w, y },
        past: { x: within((plane.left + plane.right) / 2, room.left + w, room.right - w), y: side < 0 ? Math.min(...boxes.map((box) => box.top)) - GAP - h : Math.max(...boxes.map((box) => box.bottom)) + GAP + h },
    };
    const fits = (at) => at.x - w >= room.left && at.x + w <= room.right && at.y - h >= room.top && at.y + h <= room.bottom;
    const slot = [last, 'right', 'left', 'past'].find((name) => places[name] && fits(places[name]));
    // No clear place at all (a word far longer than these): at the right edge, over a ring's side before the plane, and never over the notes, Back or the words.
    return slot ? { ...places[slot], slot } : { x: within(places.right.x, room.left + w, room.right - w), y, slot: null };
}
