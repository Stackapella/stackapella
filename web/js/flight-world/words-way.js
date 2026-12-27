// Where a flight's words will be in the picture, asked before they're there. What flies goes over or under them as they come (life/rig.js, `keeper`); what stands, runs or swims can't. So from
// the eighth book a word never goes by over it: it isn't there yet while one is about to, and is washed in once it has the picture to itself. Pure sums on the picture's own frame
// (flight-frame.js): no camera, nothing drawn.
//
//   const way = wordsWay(course, { width, height, top, foot }, BEAT);
//   way.fits(picture)                              the picture has another size, or the song another key
//   way.at(beat, dt)                               each frame, where the song is
//   way.holds(one, thing)                          how much of a thing there is, 0 to 1: `{ x, y, z, tall, wide }`, its middle and its size in world units; `one`, its own object, kept by whoever asks.
//                                                `free`: nothing holds it back; `dodges`: it keeps out of the words by itself, and is held back only where it can't
//   way.waits(at, from, to)                        seconds between two beats that a thing is behind the words: `at(beat)` gives it then, or null when it isn't there
//   way.clearest(ways, at, from, to)               the first of some ways of doing it that keeps it clear of them, or null
//   way.behind(now, thing)                         how much of it is at beat `now`, 0 to 1; 0 for a speck
//   way.seen(now, x, y, z)                         where that is in the picture, `[across, down, px a unit]`, or null behind the eye

import { acrossAt, asideFor, frameOf, heightIn, heightsOf, staffIn, unitOf, viewOf } from '../flight-frame.js';
import { startOf, staysAt } from '../flight-notes.js';
import { flightWords } from '../flight-words.js';
import { pathX } from '../kite-game.js';
import { LENS } from './passes.js';

const SPECK = 8; // px: smaller than that, it's a dot on a hill
const WIDE = 0.43; // a letter's width, to its size: near enough, and the same on every device
const ROUND = 5; // px kept clear round a word
const GRID = 0.1; // seconds: where the words are is asked no finer than that
const [STEP, LOOK] = [0.4, 0.2]; // seconds from one look to the next: for what's in the picture, and for a time to come
const [HIDDEN, OFTEN] = [0.08, 0.2]; // how much of it behind them is too much, and how often each is asked about, in seconds
const [CLEAR, WARNED] = [2.6, 0.7]; // seconds it has to itself before it comes; and before a word reaches it, it begins to go
const [COMES, GOES] = [0.7, 0.4]; // seconds it takes to

export function wordsWay(course, picture, BEAT) {
    const words = flightWords(course, { wide: (text, size) => text.length * WIDE * size, still: true });
    const spb = course.secondsPerBeat;
    const starts = (course.notes[0]?.beat ?? 0) - 2 / spb; // the first is read a little before it's sung
    const looks = new Map();
    let [now, dt] = [0, 0];
    let [upright, width, view, stays, eye, level, scale, picks] = [];
    function fits({ width: across, height, left = 0, right = 0, top = 0, foot = 0 }) {
        upright = across < height;
        const frame = frameOf(course);
        const edges = { width: across, height, left, right };
        const heightOf = heightsOf(course);
        width = across;
        view = viewOf(frame, { width, height, lens: upright ? LENS.tall : LENS.wide, top, foot });
        const ring = course.tolerance * unitOf() * view.pixels;
        stays = width < 700 || upright ? staysAt(edges, staffIn(course), ring) : width / 2 - asideFor({ ...edges, ring, start: startOf(edges) });
        picks = { width, height, ring: ring * view.size, xOf: () => stays, heightOf: (midi) => heightIn(view, frame, heightOf(midi)) }; // as the words are laid out in it (kite-watercolor.js, `framed`)
        eye = frame.middle + LENS.up;
        level = view.center - LENS.up * view.pixels; // the horizon, px from the top
        scale = view.pixels * view.distance; // px a unit, a unit away
        looks.clear();
    }
    fits(picture);
    /** The eye at a beat, as the camera follows (kite-watercolor.js, cameraFollow), and the words then. */
    function lookAt(when) {
        const key = Math.round((when * spb) / GRID);
        if (looks.has(key)) return looks.get(key);
        const beat = (key * GRID) / spb;
        const x = pathX(beat) * 0.85 + pathX(beat + 3) * 0.15;
        const turn = Math.atan2((pathX(beat + 4) - x) * 0.5, view.distance + 14);
        const back = (view.distance - (pathX(beat) - x) * Math.sin(turn)) / Math.cos(turn);
        const boxes = words.look(beat, picks).filter(({ patch, alpha }) => patch && alpha > 0.2).map(({ x: from, y, patch, tall }) => [from - ROUND, y - tall / 2 - ROUND, from + patch + ROUND, y + tall / 2 + ROUND]);
        const look = { x, z: back - beat * BEAT, sin: Math.sin(turn), cos: Math.cos(turn), over: acrossAt(view, beat) - stays, boxes };
        looks.set(key, look);
        return look;
    }
    const place = ({ x, z, sin, cos, over }, at) => {
        const [dx, dz] = [at.x - x, z - at.z];
        const far = dx * sin + dz * cos;
        if (far < 2) return null;
        const px = scale / far;
        return [width / 2 + (dx * cos - dz * sin) * px - over, level + (eye - at.y) * px, px];
    };
    function behind(beat, at) {
        const look = lookAt(beat);
        if (!look.boxes.length) return 0;
        const spot = place(look, at);
        if (!spot) return 0;
        const [across, y, px] = spot;
        const [wide, tall] = [Math.max(1, at.wide * px), Math.max(1, at.tall * px)];
        if (tall < SPECK) return 0;
        const [left, right, top, foot] = [across - wide / 2, across + wide / 2, y - tall / 2, y + tall / 2];
        let much = 0;
        for (const [from, high, to, low] of look.boxes) {
            const [over, deep] = [Math.min(right, to, width) - Math.max(left, from, 0), Math.min(foot, low) - Math.max(top, high)];
            if (over > 0 && deep > 0) much += (over * deep) / Math.min(wide * tall, (to - from) * (low - high));
        }
        return Math.min(1, much);
    }
    /** Whether a word is over it within `soon` seconds, going on as it's going: so far a beat along the way, and beside it. */
    function comes(one, thing, soon) {
        for (let s = 0; s <= soon; s += STEP) {
            const on = s / spb;
            const along = one.on * on;
            const x = thing.x + one.aside * on + pathX((-thing.z + along) / BEAT) - pathX(-thing.z / BEAT);
            if (behind(now + on, { ...thing, x: along ? x : thing.x, z: thing.z - along }) > HIDDEN) return true;
        }
        return false;
    }
    function holds(one, thing, { free = false, dodges = false } = {}) {
        const fresh = one.there === undefined || now < one.last - 0.01 || now > one.last + 1 / spb; // the first of it, or again after a while
        if (fresh) Object.assign(one, { asked: -Infinity, on: 0, aside: 0, was: null });
        one.last = now;
        if (Math.abs(now - one.asked) * spb >= OFTEN) {
            const since = now - one.asked;
            if (one.was) {
                one.on = Math.abs(one.was.z - thing.z) < 0.02 ? 0 : (one.was.z - thing.z) / since;
                one.aside = one.on ? (thing.x - one.was.x - pathX(-thing.z / BEAT) + pathX(-one.was.z / BEAT)) / since : 0;
            }
            Object.assign(one, { asked: now, was: { x: thing.x, z: thing.z } });
            one.shown = free || !comes(one, thing, dodges || (one.shown && !fresh) ? WARNED : CLEAR);
            if (fresh) one.there = Number(one.shown);
        }
        one.there = Math.max(0, Math.min(1, one.there + (one.shown ? dt / COMES : -dt / GOES)));
        return one.there;
    }
    function waits(at, from, to) {
        const step = LOOK / spb;
        let sum = 0;
        for (let beat = Math.max(from, starts); beat <= Math.min(to, course.beats); beat += step) {
            const thing = at(beat);
            if (thing) sum += behind(beat, thing);
        }
        return sum * LOOK;
    }
    return {
        fits,
        /** Whether the picture's upright: then there are no words left of the plane, near its left edge. */
        get upright() { return upright; },
        at(beat, passed) {
            [now, dt] = [beat, passed];
        },
        holds,
        behind,
        /** The first of `ways` at which a thing is behind none of them from one beat to another, `at(way, beat)` where it'd be then; or null. */
        clearest: (ways, at, from, to) => ways.find((one) => waits((beat) => at(one, beat), from, to) < 0.02) ?? null,
        waits,
        seen: (beat, x, y, z) => place(lookAt(beat), { x, y, z }),
    };
}
