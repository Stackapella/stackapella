// Where the plane comes down at the sunrise (docs/fly-worlds-plan.md): on the grass by its own little house, or on the bank where there's none (home.js
// has the places). From the eighth book nothing is drawn over it there: what would grow before it is left out as the land is planted.
//
//   const land = landingOn({ lay, clear, grow, home, whole, turn, pair, BEAT })
//       grow: what grows there (trees.js); home: what `homeOf` gave, or null; whole: from the eighth book; turn: how far the eye is turned;
//       pair: whether a friend's comes down with it
//   land.uncover({ course, aspect })     before the trees are made: leaves out what would cover it, as it comes down and as it lies, and a friend's by it; a generator, as a phone makes a world a piece at a time
//   land.search({ position, aspect })    a generator that stops after each place it looks at, and returns where it lies, `{ x, y, z, leans }`, or null
//   land.sight(eye, lies)                it lying there: `{ eye, size, points }` (trees.js, `covers`)
//   land.hidden(eye, lies, size)         whether it, `size` large, would have a tree over it or a wall behind it there; never before the eighth book
//
// Pure, no pictures.

import { frameOf } from '../flight-frame.js';
import { banksFor, grassBy, outlineOf, RESTS, wallsSeen, wayHome } from './home.js';
import { LENS } from './passes.js';

const OUT = [2.7, 6.8]; // how far from its door it comes down, to the right and toward you
const WINGSPAN = 2.2; // and to each side of it there's dry ground
const BACK = [15.5, 19, 23]; // how far back the eye stands at the last (kite-watercolor.js, `finish`): by how large the screen is, and how wide the song
const BACK_OF_TWO = [...BACK, 27.5, 32]; // and with a second part, whose notes make the picture taller
const DOWN = [0.62, 0.68, 0.74, 0.8, 0.86, 0.92]; // the last of its way, low over the grass (index.js, `glideTo`)
const APART = 1.24; // how far from it a friend's lies, of its size (flight-pair.js)
const [ASIDE, ABOVE] = [0.6, 0.1]; // of its size, what's kept open round it: half its width to each side, for what sways, and for a friend's by it

/** All of a search that stops for breath, at once. */
function all(search) {
    let step = search.next();
    while (!step.done) step = search.next();
    return step.value;
}

export function landingOn({ lay, clear, grow, home, whole, turn, pair = false, BEAT }) {
    const large = (eye, { y, z }) => (home ? 5 * Math.max(1, (eye.z - z) / 61) : RESTS * Math.hypot(eye.z - z, eye.y - y));
    function sight(eye, lies) {
        const size = large(eye, lies);
        return { eye, size, points: outlineOf({ ...lies, size }) };
    }
    /** Where it lies on the grass there, or null: where it's wet, a slope, or something stands on it or before it; what grows there only with `grown`. */
    function grassAt(eye, x, z, grown) {
        const beat = -z / BEAT;
        if (Math.min(lay.shore(x, beat), lay.shore(x - WINGSPAN, beat), lay.shore(x + WINGSPAN, beat)) < 0.8) return null;
        const [ground, by] = [lay.height(x, beat), lay.height(home.x, -home.z / BEAT)];
        if (Math.abs(ground - by) > 1.5 || (clear(x, beat, 0.6) && !(home.walls.bare && Math.hypot(x - home.walls.before, z - home.walls.z - home.walls.lawn) < 4.5))) return null; // its own lawn is kept for it
        const lies = { x, y: home.y + ground - by + 1.15, z, leans: 0 };
        if (!grown) return lies;
        return (whole ? grow.over(sight(eye, lies)) : grow.between(eye, x, ground, z, 1.4)) ? null : lies;
    }
    /** Out from its own door, on the grass toward you and the middle of the picture, where it's seen best: as far as the ground there is dry and nothing stands on it or before it. Null where none is. */
    function nearer(eye, aspect, grown) {
        const reach = aspect > 1.2 ? 0.5 : 0.37 * aspect;
        for (const k of [1, 0.75, 0.5]) {
            const [x, z] = [home.x + OUT[0] * k, home.z + OUT[1] * k];
            const lies = Math.abs(Math.atan2(x - eye.x, eye.z - z) - turn) > reach ? null : grassAt(eye, x, z, grown);
            if (lies) return lies;
        }
        return null;
    }
    function* search({ position, aspect }, grown = true) {
        if (lay.sea) return null;
        const eye = { x: position.x, y: position.y, z: position.z };
        if (home && whole) {
            const size = large(eye, home);
            const tight = (x, z) => Math.min(1, Math.max(0, 0.8 - Math.min(...[-1, 1].flatMap((to) => [0.6, 1.1].map((of) => lay.shore(x + to * of * size, -z / BEAT))))) / 3);
            const spot = yield* grassBy(home.walls, { eye, turn, aspect, size, tight, beside: pair ? APART : 0, free: (x, z) => grassAt(eye, x, z, grown) !== null });
            if (spot) return grassAt(eye, spot.x, spot.z, grown);
        }
        if (home) return nearer(eye, aspect, grown) ?? { x: home.x, y: home.y + 0.8, z: home.z, leans: 0 };
        // A bank's place as `banksFor` asks of it, near enough to how it will lie.
        const covered = (from, x, ground, z) => {
            const size = large(from, { y: ground, z });
            return grow.over(sight(from, { x, y: ground + 0.12 * size, z, leans: 0 }));
        };
        const bank = yield* banksFor({ lay, clear, between: !grown ? () => false : whole ? covered : grow.between, eye, aspect, turn, BEAT });
        return bank && { x: bank.x, y: bank.y, z: bank.z, leans: bank.leans };
    }
    function* uncover({ course, aspect }) {
        if (!whole) return;
        for (const back of pair ? BACK_OF_TWO : BACK) {
            yield;
            const eye = { x: lay.path(course.beats + 1), y: frameOf(course).middle + 3.6, z: -(course.beats + 1) * BEAT + back };
            const lies = all(search({ position: eye, aspect }, false));
            if (!lies) return;
            const seen = sight(eye, lies);
            const way = wayHome({ eye, to: lies, yaw: turn, wide: Math.tan(((aspect < 1 ? LENS.tall : LENS.wide) * Math.PI) / 360), aspect });
            const down = DOWN.map((k) => way(k, { set: (x, y, z) => ({ x, y, z, leans: 0 }) }));
            const beside = pair ? [-1, 1].map((hand) => ({ ...lies, x: lies.x + hand * APART * seen.size })) : [];
            const points = [lies, ...down, ...beside].flatMap((at) => outlineOf({ ...at, size: seen.size }));
            grow.uncover({ eye, points, aside: ASIDE * seen.size, above: ABOVE * seen.size });
        }
    }
    function hidden(eye, lies, size) {
        if (!whole) return false;
        const points = outlineOf({ leans: 0, ...lies, size });
        const walls = home ? wallsSeen(home.walls, eye) : [];
        return grow.over({ eye, points }) || points.some(([x, y, z]) => {
            const [across, up] = [(x - eye.x) / (eye.z - z), (y - eye.y) / (eye.z - z)];
            return walls.some(([left, right, foot, top]) => across > left && across < right && up > foot && up < top);
        });
    }
    return { search, sight, hidden, uncover };
}
