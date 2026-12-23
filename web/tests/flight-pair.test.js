// Two planes at rest at the sunrise (js/flight-pair.js): side by side in every land, by a house and on a bare bank, dry, whole and in the picture.
import { unitOf } from '/js/flight-frame.js';
import { pairSearch, restingPair, SLICE } from '/js/flight-pair.js';
import { Shapes } from '/js/flight-world/build.js';
import { bankFor, homeOf, RESTS } from '/js/flight-world/home.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { LENS } from '/js/flight-world/passes.js';
import { NATURE } from '/js/flight-world/places.js';
import { journeyFor, seedOf } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;

/** Every landing there is over a few lands and screens: `{ what, at, size, eye, yaw, edge, lay, house }`. */
async function* landings() {
    const nothing = () => {};
    for (const song of ['/templates/amazing-grace.json', '/tests/templates/twinkle-twinkle-little-star.json', '/tests/templates/silent-night.json']) {
        const course = courseFrom(await fetch(song).then((r) => r.json()));
        for (const world of ['river', 'hills', 'prairie', 'spring', 'valley', 'winter']) for (const aspect of [0.46, 2.16, 1.6]) for (const id of ['a', 'b', 'c']) {
            const seed = seedOf(`${world}-${id}`);
            const morning = morningFor(world, seed);
            const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed), seed, nature: NATURE[world], morning, BEAT, UNIT: unitOf(course) });
            const beat = course.beats + 1;
            const eye = { x: lay.path(beat), y: lay.height(lay.path(beat), beat) + 17, z: -beat * BEAT + 12 };
            const yaw = morning.az * 0.47;
            const common = { eye, yaw, edge: Math.tan(((aspect < 1 ? LENS.tall : LENS.wide) * Math.PI) / 360) * aspect, lay };
            const bank = bankFor({ lay, clear: () => false, eye, aspect, turn: yaw, BEAT });
            if (bank) yield { ...common, what: `${song} ${world} ${id} ${aspect}`, at: bank, size: RESTS * Math.hypot(eye.z - bank.z, eye.y - bank.y), house: false };
            const home = homeOf({ aspect, lay, course, BEAT, morning, winter: false, shapes: new Shapes(), roll: () => 0.5, clear: () => false, grow: { add: nothing }, lamp: nothing, spill: nothing, boat: nothing, taken: nothing, lotFor: nothing, chimney: nothing });
            if (home) yield { ...common, what: `${song} ${world} ${id} ${aspect}, by the house`, at: { ...home, y: home.y + 0.8 }, size: 4 * Math.max(1, (eye.z - home.z) / 61), house: true };
        }
    }
}

test('flight pair: wherever one can land, two lie side by side, neither over the other, dry and in the picture', async () => {
    const wrong = [];
    let [found, whole] = [0, 0];
    for await (const { what, at, size, eye, yaw, edge, lay, house } of landings()) {
        found++;
        const right = Math.min(edge, 0.66);
        const pair = restingPair({ at, house, size, eye, yaw, left: -edge, right, hand: 1, shore: lay.shore, clear: () => false, height: lay.height, BEAT });
        const big = size * pair.shrink;
        whole += pair.shrink === 1;
        const [mine, theirs] = [pair.own, pair.its].map(({ x, z }) => {
            const far = eye.z - z;
            return { left: (x - 0.55 * big - eye.x) / far - yaw, right: (x + 0.55 * big - eye.x) / far - yaw, dry: Math.min(...[-1, 1].map((wing) => lay.shore(x + 0.55 * wing * big, -(z + 0.42 * big) / BEAT))) };
        });
        const between = pair.side > 0 ? theirs.left - mine.right : mine.left - theirs.right;
        const alone = (at.x + 0.55 * size - eye.x) / (eye.z - at.z) - yaw - right; // how far one alone would have been out of it
        const out = Math.max(mine.right, theirs.right) - right - Math.max(0, alone);
        const dry = Math.min(mine.dry, theirs.dry);
        if (between < 0 || out > 0.012 || dry < -0.3) wrong.push(`${what}: ${between.toFixed(3)} apart, ${out.toFixed(3)} out, ${dry.toFixed(1)} from the water, ${pair.shrink} as large`);
    }
    assert(found > 60, `${found} landings`);
    assert(!wrong.length, `${wrong.length} of ${found}, ${whole} at full size:\n${wrong.slice(0, 14).join('\n')}`);
});

test('flight pair: looked for a little in each frame it is the same place, never more than its slice of one, and found while the fireworks are up', async () => {
    let frames = 0;
    for await (const { what, at, size, eye, yaw, edge, lay, house } of landings()) {
        // A slow phone's clock: every look at the ground takes about seven times as long as on the computer it was written on.
        let ms = 0;
        const slow = (look, takes = 0.015) => (...args) => ((ms += takes), look(...args));
        const woods = (x, beat) => Math.sin(Math.floor(x / 2.5) * 12.9 + Math.floor((beat * BEAT) / 2.5) * 78.2) > 0.7; // about one place in four, and every tree is asked
        const where = { at, house, size, eye, yaw, left: -edge, right: Math.min(edge, 0.66), hand: 1, shore: lay.shore, clear: woods, height: lay.height, BEAT };
        const search = pairSearch({ ...where, shore: slow(lay.shore), height: slow(lay.height), clear: slow(woods, 0.3) }, () => ms);
        for (let i = 1; ; i++) {
            const from = ms;
            const done = search.more();
            assert(ms - from <= SLICE, `${what}: ${(ms - from).toFixed(2)} ms of frame ${i}`);
            assert(i <= 200, `${what}: still looking after ${i} frames`);
            frames = Math.max(frames, i);
            if (done) break;
        }
        assert(JSON.stringify(search.pair) === JSON.stringify(restingPair(where)), `${what}: another place`);
    }
    assert(frames > 3, `spread over ${frames} frames`);
});

test('flight pair: where the clock tells nothing it still stops each frame', async () => {
    for await (const { at, size, eye, yaw, edge, lay, house } of landings()) {
        let looks = 0;
        const search = pairSearch({ at, house, size, eye, yaw, left: -edge, right: Math.min(edge, 0.66), hand: 1, shore: (...a) => (looks++, lay.shore(...a)), clear: () => false, height: lay.height, BEAT }, () => 0);
        search.more();
        assert(looks <= 40 * 3, `${looks} looks in one frame`);
        return;
    }
});
