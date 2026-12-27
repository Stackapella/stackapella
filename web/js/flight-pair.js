// Where two planes come down side by side at the sunrise (docs/fly-replay-plan.md, "Singing freely"): wing by wing, neither over the other, both on
// dry ground, clear of what stands there and in the picture. One alone has the best of the bank (flight-world/home.js); two share it, each
// a little to its side of that place, and a little smaller where the bank is narrow.
//
//   const pair = restingPair({ at, house, size, eye, yaw, left, right, hand, shore, clear, hidden, height, BEAT })
//       at, house, size: where the one plane would rest, `{ x, y, z }`, whether by its house, where the grass is kept for it, and how large; eye: the camera's place; yaw: the slope it looks along; left, right: the
//       picture's edges, as slopes from there (what a card covers isn't in it); hand: the side the friend flies on, -1 or 1; the rest is the world's (flight-world/index.js)
//   const search = pairSearch({ ...the same })       the same, a little in each frame: it's a long look on a phone
//   search.more()                                    looks on, for SLICE ms at most; true once it's done, and `search.pair` is what restingPair gives
//   pair, null with no room at all
//   pair.shrink                 how large they are of `size`
//   pair.own, pair.its          `{ x, y, z, leans }` each
//
// Pure, no three.js.

const [SPAN, BACK, NOSE] = [0.55, 0.42, 0.95]; // of its size, a wing to each side, the tail behind and the nose before (flight-plane.js)
const APART = 2 * SPAN * 1.12; // a little air between the two tips
const CLEAR = 0.012; // of the picture's edge, as a slope
const DRY = 0.8; // so far from the water a wing's tip lies well
const SMALLER = [1, 0.88, 0.76, 0.66]; // the last only on a bare bank: by the house they're small already
export const SLICE = 2; // ms of a frame it may take
const [STOPS, MANY] = [1, 40]; // it stops at half of that, as some clocks tell whole ms only, and after so many looks if one tells nothing
const FAIR = DRY * 2; // what a faultless place comes to,
const MOST = FAIR * 2.5; // and two of them
// Tried for room: theirs so much nearer than yours, of their size, and the two so far up or down the bank.
const BANK = [0, 4, -4, 8, -8, 12, -12].flatMap((along) => [[0, along], [0.3, along], [-0.3, along]]);
const GARDEN = [[0.9, 0], [0.6, 0], [0.3, 0], [0, 0]];
/** Every way to lie, what's least like one alone last: `side` 1 is the friend's own. */
const ways = (sizes, spots, near) => sizes.flatMap((shrink) => [1, -1].flatMap((side) => spots.flatMap(([nearer, along]) => [0, 0.2, 0.4, 0.6, 0.8, 1].map((to) => ({
    shrink, side, nearer, along, to, less: (1 - shrink) * 5 + (side === 1 ? 0 : 0.25) + Math.abs(nearer - near) * 0.3 + to * 0.2 + Math.abs(along) * 0.03,
}))))).sort((a, b) => a.less - b.less);
// By a house a garden grows beside its patch of grass: theirs lies in front of that, a little nearer to you.
const WAYS = { bank: ways(SMALLER, BANK, 0), garden: ways(SMALLER.slice(0, 3), GARDEN, 0.9) };

/** The search itself: it stops for breath between one look and the next, and returns the best. */
function* searching({ at, house, size, eye, yaw, left, right, hand, shore, clear, hidden = () => false, height, BEAT }) {
    const over = at.y - height(at.x, -at.z / BEAT);
    /** A plane at `x`, `z` as it's seen: how far across, how wide, and how far out of the picture. */
    const seen = (x, z, big) => {
        const far = eye.z - z;
        const across = (x - eye.x) / far - yaw;
        const wing = (SPAN * big) / far + CLEAR;
        return { x, z, across, wing, out: Math.max(0, across + wing - right, left - across + wing) };
    };
    // The same few places come up again and again, as one's and as the other's: each is looked at once.
    const known = new Map();
    const once = (what, look) => function* ({ x, z, out }, big) {
        const key = `${what} ${x.toFixed(6)} ${z.toFixed(6)} ${big}`;
        if (!known.has(key)) known.set(key, yield* look(x, z, out, big));
        return known.get(key);
    };
    const wingsAt = (x, z, big) => [-1, 1].map((wing) => [x + wing * SPAN * big, -(z + BACK * big) / BEAT]);
    /** What it loses where something stands. */
    const stands = once('stands', function* (x, z, out, big) {
        for (const [a, b] of house ? [] : [[x, -z / BEAT], ...wingsAt(x, z, big)]) {
            yield;
            if (clear(a, b, 0.3 * big)) return 2;
        }
        return hidden(yield* lying({ x, z, out }, big), big) ? 6 : 0; // a wall behind its paper, or a tree over it: worse than a wing's tip out of the picture
    });
    /** And lying there, as the ground lies under its wings, and how good a place it is with nothing standing there. */
    const lying = once('lies', function* (x, z, out, big) {
        yield;
        const wings = wingsAt(x, z, big);
        const [low, high] = wings.map(([a, b]) => height(a, b));
        const beat = -z / BEAT;
        const rises = height(x, -(z - NOSE * big) / BEAT); // under its nose, which it holds up
        const dry = Math.min(DRY, shore(x, beat), ...wings.map(([a, b]) => shore(a, b)));
        const y = Math.max((low + high) / 2 + 0.12 * big, height(x, beat) + over, rises - 0.24 * big);
        // The ground between it and you, if it stands in the way of seeing it.
        const tail = { x, y: y + 0.2 * big, z: z + BACK * big };
        let hides = 0;
        for (const k of [0.04, 0.09, 0.16, 0.26]) hides = Math.max(hides, height(tail.x + (eye.x - tail.x) * k, -(tail.z + (eye.z - tail.z) * k) / BEAT) - tail.y - (eye.y - tail.y) * k);
        return {
            x, y, z, leans: Math.max(-0.3, Math.min(0.3, Math.atan2(high - low, 2 * SPAN * big))),
            good: dry * 2 - out * 100 - Math.abs(high - low) / big - Math.max(0, rises - height(x, beat)) / big - (hides / big) * 6,
        };
    });
    let best = null;
    for (const { shrink, side: way, nearer, along, to, less } of house ? WAYS.garden : WAYS.bank) {
        yield;
        const side = way * hand;
        if (best && MOST - less <= best.good) break; // the best there could be from here on is no better
        const big = size * shrink;
        const mine = seen(at.x - side * APART * big * to, at.z + along - nearer * big * to, big);
        const theirs = seen(at.x + side * APART * big * (1 - to), at.z + along + nearer * big * (1 - to), big);
        if (mine.out > 0.08 || theirs.out > 0.08) continue;
        const air = Math.abs(theirs.across - mine.across) - mine.wing - theirs.wing + 2 * CLEAR; // between their tips, as it's seen
        const lost = Math.max(0, 0.006 - air) * 400 + less;
        const both = (a, b) => Math.min(a, b) * 2 + (a + b) * 0.25 - lost;
        // What takes time is only looked at where it could still be the best: the ground under each, then what stands there.
        const beats = (a, b) => !best || both(a, b) > best.good;
        const [mineAtBest, theirsAtBest] = [mine, theirs].map(({ out }) => FAIR - out * 100);
        if (!beats(mineAtBest, theirsAtBest)) continue;
        const own = yield* lying(mine, big);
        if (!beats(own.good, theirsAtBest)) continue;
        const its = yield* lying(theirs, big);
        if (!beats(own.good, its.good)) continue;
        const ownGood = own.good - (yield* stands(mine, big));
        if (!beats(ownGood, its.good)) continue;
        const itsGood = its.good - (yield* stands(theirs, big));
        if (beats(ownGood, itsGood)) best = { good: both(ownGood, itsGood), shrink, side, own, its };
    }
    return best;
}

export function restingPair(where) {
    const search = searching(where);
    let step = search.next();
    while (!step.done) step = search.next();
    return step.value;
}

export function pairSearch(where, now = () => performance.now()) {
    const steps = searching(where);
    return {
        done: false,
        pair: null,
        more() {
            const from = now();
            for (let i = 0; !this.done && i < MANY && now() - from < STOPS; i++) {
                const { done, value = null } = steps.next();
                Object.assign(this, { done, pair: value });
            }
            return this.done;
        },
    };
}
