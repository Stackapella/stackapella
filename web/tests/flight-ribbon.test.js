// The streamer behind Fly the Song's paper airplane (js/flight-ribbon.js; docs/kite-game-plan.md, "The plane").
import { flightRibbon } from '/js/flight-ribbon.js';
import { assert, test } from './harness.js';

const DISTANCE = 11;
const GOING = 4.67; // world units a second

/** Flies a plane for `seconds` at the heights `to(t)`, and gives `see` its links, its wings and where the camera sees each link, from the foot. */
function fly(seconds, to, see, { count = 28, every = 1, side = 1, dt = 1 / 60, turn = () => 0 } = {}) {
    const links = Array.from({ length: count }, () => ({ p: { x: 0, y: 0, z: 0 }, out: 0 }));
    const ribbon = flightRibbon(links, { every });
    let y = to(0);
    let v = 0;
    for (let t = 0; t < seconds; t += dt) {
        const [x, e] = [y - to(t), Math.exp(-20 * dt)];
        const c = v + 20 * x;
        [y, v] = [to(t) + (x + c * dt) * e, (v - 20 * c * dt) * e];
        const foot = { x: 0, y, z: -t * GOING };
        const eye = { x: 0, y: 1.1, z: foot.z + DISTANCE };
        const wings = { turn: turn(t), high: 0.75 + Math.max(-0.65, Math.min(0.6, v * 0.06)) };
        ribbon.step({ foot, wings, eye, side, time: t, dt });
        const seen = links.map(({ p }) => {
            const size = DISTANCE / (eye.z - p.z);
            return [(p.x - eye.x) * size + eye.x - foot.x, (p.y - eye.y) * size + eye.y - foot.y];
        });
        see({ t, links, wings, seen });
    }
}
const DROP = (t) => (t < 1 ? 3.5 : t < 2.4 ? -3 : t < 3.6 ? 1.5 : 3.8);

test('flight ribbon: never over the wings, whatever way it goes round and however they are banked', () => {
    for (const side of [1, -1]) for (const [count, every] of [[28, 1], [14, 27 / 13]]) fly(5, DROP, ({ t, wings, seen }) => {
        const [cos, sin] = [Math.cos(wings.turn), Math.sin(wings.turn)];
        for (const [x, y] of seen.slice(1)) {
            const [u, v] = [x * cos + y * sin, -x * sin + y * cos];
            assert(!(v > 0.03 && v < wings.high * (1 - Math.abs(u) / 0.77)), `side ${side}, ${count} links, at ${t.toFixed(2)}: ${u.toFixed(2)}, ${v.toFixed(2)}`);
        }
    }, { side, count, every, turn: (t) => 0.2 * Math.sin(t * 2) });
});

test('flight ribbon: one easy curve, with no corner in it', () => {
    fly(5, DROP, ({ t, links }) => {
        for (let i = 1; i < links.length - 1; i++) {
            const [a, b, c] = [links[i - 1].p, links[i].p, links[i + 1].p];
            const [p, q] = [[b.x - a.x, b.y - a.y, b.z - a.z], [c.x - b.x, c.y - b.y, c.z - b.z]];
            const bend = Math.acos(Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / Math.hypot(...p) / Math.hypot(...q)));
            assert(bend < 0.8, `at ${t.toFixed(2)}, link ${i}: ${Math.round(bend * 57.3)} degrees`);
        }
    });
});

test('flight ribbon: as it is seen, a fast drop never folds it into a V', () => {
    const LEAP = (t) => (t < 1.5 ? 1 : t < 2.3 ? 4 : 1); // up, and down again before it has settled
    for (const height of [DROP, LEAP]) for (const side of [1, -1]) fly(5, height, ({ t, seen }) => {
        // Between the way it goes a little before a point and a little after, never most of the way back.
        for (let i = 4; i < seen.length - 4; i++) {
            const [a, b, c] = [seen[i - 4], seen[i], seen[i + 4]];
            const [p, q] = [[b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]]];
            if (Math.min(Math.hypot(...p), Math.hypot(...q)) < 0.12) continue;
            const bend = Math.abs(Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]));
            assert(bend < 1, `side ${side}, at ${t.toFixed(2)}, link ${i}: ${Math.round(bend * 57.3)} degrees`);
        }
    }, { side });
});

test('flight ribbon: a move runs down it, and its end is still going when the plane has settled', () => {
    const ends = [];
    const middles = [];
    fly(3, (t) => (t < 1 ? 0 : -3), ({ t, links }) => {
        ends.push([t, links.at(-1).p.y - links[0].p.y]);
        middles.push([t, links[7].p.y - links[0].p.y]);
    });
    const top = (list) => list.reduce((a, b) => (b[1] > a[1] ? b : a));
    assert(top(ends)[1] > 1.1, `it trails above a drop: ${top(ends)[1]}`);
    const settled = (list) => list.findLast(([, y]) => Math.abs(y - list.at(-1)[1]) > 0.1)[0];
    assert(settled(ends) > settled(middles) + 0.2, `the end comes to rest after the middle: ${settled(ends).toFixed(2)}, ${settled(middles).toFixed(2)}`);
    const later = ends.find(([t]) => t >= 1.5)[1];
    assert(later > ends.at(-1)[1] + 0.15, 'still coming down half a second on');
    assert(ends.at(-1)[1] < 0, 'and then it hangs');
});

test('flight ribbon: with reduced motion it hangs still, clear of the wings', () => {
    const links = Array.from({ length: 28 }, () => ({ p: { x: 0, y: 0, z: 0 }, out: 0 }));
    const ribbon = flightRibbon(links);
    const at = { foot: { x: 0, y: 2, z: 0 }, wings: { turn: 0, high: 0.75 }, eye: { x: 0, y: 1.1, z: DISTANCE }, side: 1, bend: () => 0 };
    ribbon.rest(at);
    const first = links.map(({ p }) => ({ ...p }));
    ribbon.rest(at);
    assert(links.every(({ p }, i) => p.x === first[i].x && p.y === first[i].y && p.z === first[i].z), 'the same every time');
});

test('flight ribbon: drawn larger it is the same ribbon, every length of it as much longer, and another size keeps its shape', () => {
    const LARGER = 1.25;
    const make = (size) => {
        const links = Array.from({ length: 28 }, () => ({ p: { x: 0, y: 0, z: 0 }, out: 0 }));
        const ribbon = flightRibbon(links);
        ribbon.size = size;
        return { links, step: (t) => {
            const foot = { x: 0, y: DROP(t) * size, z: -t * GOING * size };
            ribbon.step({ foot, wings: { turn: 0.1, high: 0.75 * size }, eye: { x: 0, y: 1.1 * size, z: foot.z + DISTANCE * size }, side: 1, room: 4 * size, time: t, dt: 1 / 60 });
            return foot;
        }, ribbon };
    };
    const [one, larger] = [make(1), make(LARGER)];
    let foot = null;
    let last = null;
    for (let t = 0; t < 4; t += 1 / 60) {
        last = one.step(t);
        foot = larger.step(t);
        one.links.forEach(({ p, out }, i) => {
            const { p: q, out: other } = larger.links[i];
            assert(['x', 'y', 'z'].every((axis) => Math.abs(p[axis] * LARGER - q[axis]) < 1e-6) && Math.abs(out * LARGER - other) < 1e-6, `at ${t.toFixed(2)}, link ${i}`);
        });
    }
    // Made as large where it is, it hangs as it hung.
    const before = one.links.map(({ p }) => [p.x - last.x, p.y - last.y, p.z - last.z]);
    one.ribbon.size = LARGER;
    one.ribbon.step({ foot: last, wings: { turn: 0.1, high: 0.75 * LARGER }, eye: { x: 0, y: 1.1 * LARGER, z: last.z + DISTANCE * LARGER }, side: 1, time: 4, dt: 1e-4 });
    one.links.forEach(({ p }, i) => assert(Math.hypot(p.x - last.x - before[i][0] * LARGER, p.y - last.y - before[i][1] * LARGER) < 0.4, `link ${i} jumped`));
});
