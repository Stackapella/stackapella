// What stands on the land stands on it as it's seen (js/flight-world/lay.js, `rises`). A gorge's walls aren't there from far off: they come up out of the haze
// as you come to them (land.js). A house built on them hung in the sky till then, over the hill it was to stand on (2026-12-24), and grass by their foot with it.
import * as THREE from 'three';
import { frameOf, unitOf } from '/js/flight-frame.js';
import { ALOFT, building, Shapes } from '/js/flight-world/build.js';
import { numbered } from '/js/flight-world/books.js';
import { outlineOf, wayHome } from '/js/flight-world/home.js';
import { unrisen } from '/js/flight-world/land.js';
import { landingOn, pointOf } from '/js/flight-world/landing.js';
import { BEFORE, layOfTheLand } from '/js/flight-world/lay.js';
import { landMap } from '/js/flight-world/life/landmap.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { HELD } from '/js/flight-world/paper.js';
import { openingFor } from '/js/flight-world/opening.js';
import { LANDS, NATURE } from '/js/flight-world/places.js';
import { covers, growth } from '/js/flight-world/trees.js';
import { LENS } from '/js/flight-world/passes.js';
import { fartherOf, wanderFor } from '/js/flight-world/wander.js';
import { stageFor } from '/js/flight-world/wonders/moments.js';
import { dice, journeyFor, pictureSeed, worldFor, WORLDS } from '/js/flight-world/worlds.js';
import { restingPair } from '/js/flight-pair.js';
import { FOUR_SONGS } from '/js/flight-songs.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const [OVER, UNDER] = [1.2, 5]; // world units a thing's foot may be over its ground, or under it, as in the side of a hill or a castle's rock
const FREE = ['amazing-grace', 'are-you-sleeping', 'michael-row', 'happy-birthday', 'twinkle-twinkle-little-star', 'row-row-row', 'los-pollitos-dicen']; // server/config/templates.php, `free`
const templates = Promise.all(FOUR_SONGS.map((id) => fetch(`/templates/${id}.json`).then((r) => r.json())));

/** A flight's land, as index.js lays it: `[lay, morning, today]`. */
function laid(world, course, seed) {
    const today = wanderFor(world, seed);
    const UNIT = unitOf(course);
    const morning = morningFor(world, seed, today.own);
    const opening = openingFor({ seed: pictureSeed(world, seed), course, aspect: 1.6, flip: morning.flip, sea: WORLDS[world].land === 'isle', BEAT });
    return [layOfTheLand({ course, journey: journeyFor(world, course, seed, today.own ? fartherOf(world, seed) : null), seed, nature: NATURE[world], morning, opening, today, avoid: stageFor(world, course, seed).avoid, BEAT, UNIT }), morning, today];
}
const walled = ([lay]) => lay.passes.some(({ kind }) => kind === 'gorge' || kind === 'canyon');

/** And with everything built and grown on it, with no picture: `{ lay, set, trees }`. */
function land(world, course, seed, sown) {
    const UNIT = unitOf(course);
    const [lay, morning, today] = laid(world, course, seed);
    const spots = [];
    const taken = (x, beat, r) => spots.push([x, beat * BEAT, r]);
    const clear = (x, beat, r) => spots.some(([a, z, s]) => Math.hypot(a - x, z - beat * BEAT) < s + r);
    const scene = new THREE.Scene();
    const keep = (thing) => thing;
    const pigments = { ...LANDS[WORLDS[world].land], ...NATURE[world].pigments };
    const bake = { sheet: (width, height) => new THREE.WebGLRenderTarget(width, height), wash() {}, draw() {}, read: ({ width, height }) => new Uint8Array(width * height * 4) };
    const grow = growth(scene, {}, { bake, lay, course, BEAT, UNIT, pigments, keep, clear, forest: NATURE[world].forest });
    const works = building(scene, {}, { wild: !!WORLDS[world].wild, castle: !!NATURE[world].castle, prosper: world !== 'prairie', aspect: 1.6, morning, today, lay, course, BEAT, UNIT, pigments, keep, taken, clear, grow });
    const set = [];
    const { at, dress } = Shapes.prototype;
    Shapes.prototype.at = function (x, y, z, turn) {
        set.push({ x, y, beat: -z / BEAT });
        return at.call(this, x, y, z, turn);
    };
    Shapes.prototype.dress = function (hex, kind, seed) {
        if (set.length) set.at(-1).kind ??= kind;
        return dress.call(this, hex, kind, seed);
    };
    let tracks = [];
    try {
        for (const leg of lay.all) {
            const [start, stop] = leg.phrase && leg.place !== 'dawn' ? leg.phrase : [leg.start, leg.stop];
            works.raise({ ...leg, start, stop }, dice(leg.seed), leg.build);
        }
        works.settle();
        ({ tracks } = works.finish({ pixels: { value: 1000 } }));
    } finally {
        Object.assign(Shapes.prototype, { at, dress });
    }
    if (sown) for (const leg of lay.all) grow.sow(leg, dice(leg.seed ^ 0x2f));
    const trees = sown ? grow.build().map(({ mesh }) => mesh.geometry.attributes) : [];
    // A balloon is aloft, a railway has a bank of its own, and what's put down all in one piece isn't anywhere yet.
    const onLand = set.filter(({ x, beat, kind }) => kind !== ALOFT && (x || beat) && !tracks.some(({ spots }) => spots.some(([a, z]) => Math.hypot(a - x, z + beat * BEAT) < 9)));
    return { lay, set: onLand, trees, scene };
}

/** A land of the newest book on a screen of `aspect`, planted and not yet drawn: what `landingOn` asks for. */
function planted(world, course, seed, aspect, sown = true) {
    const UNIT = unitOf(course);
    const [lay, morning, today] = laid(world, course, seed);
    const spots = [];
    const taken = (x, beat, r) => spots.push([x, beat * BEAT, r]);
    const clear = (x, beat, r) => spots.some(([a, z, s]) => Math.hypot(a - x, z - beat * BEAT) < s + r);
    const keep = (thing) => thing;
    const pigments = { ...LANDS[WORLDS[world].land], ...NATURE[world].pigments };
    const grow = growth(new THREE.Scene(), {}, { lay, course, BEAT, UNIT, pigments, keep, clear, forest: NATURE[world].forest, whole: true });
    const works = building(new THREE.Scene(), {}, { wild: !!WORLDS[world].wild, castle: !!NATURE[world].castle, prosper: true, whole: true, aspect, morning, today, lay, course, BEAT, UNIT, pigments, keep, taken, clear, grow });
    for (const leg of lay.all) {
        const [start, stop] = leg.phrase && leg.place !== 'dawn' ? leg.phrase : [leg.start, leg.stop];
        works.raise({ ...leg, start, stop }, dice(leg.seed), leg.build);
    }
    const home = works.settle();
    const point = home ? null : pointOf({ lay, course, aspect, turn: morning.az * 0.47, taken, clear, BEAT });
    if (sown) for (const leg of lay.all) grow.sow(leg, dice(leg.seed ^ 0x2f));
    return { lay, grow, home, point, clear, morning };
}

test('flight planted: nothing built stands off its ground, near or far, in any world on any flight', async () => {
    let gorges = 0;
    let stand = 0;
    for (const [i, template] of (await templates).entries()) {
        const course = courseFrom(template);
        for (const [k, world] of Object.keys(WORLDS).entries()) for (const from of [1 + i, 1000 * (i + 1) + k]) {
            // A flight with a gorge in it, where there's one among the next few.
            const near = Array.from({ length: 12 }, (_, n) => from + n);
            const seed = near.find((one) => walled(laid(world, course, one))) ?? from;
            const { lay, set } = land(world, course, seed, false);
            gorges += walled([lay]) ? 1 : 0;
            for (const { x, y, beat } of set) {
                stand += 1;
                const over = y - lay.height(x, beat);
                const far = over + lay.walls(x, beat);
                assert(Math.max(over, far) <= OVER && over > -UNDER, `${FOUR_SONGS[i]}, ${world} ${seed}: what stands at ${x.toFixed(1)}, beat ${beat.toFixed(1)}, is ${over.toFixed(1)} over its ground, and ${far.toFixed(1)} from far off`);
            }
        }
    }
    assert(gorges > 20 && stand > 3000, `there were gorges to stand on, and things to stand: ${gorges}, ${stand}`);
});

test('flight planted: what grows on a gorge\'s walls comes up with them, and no grass stands half way up', async () => {
    let up = 0;
    for (const [i, template] of (await templates).entries()) {
        const course = courseFrom(template);
        for (const seed of [2, 38, 41]) {
            const { lay, trees, scene } = land('valley', course, seed, true);
            scene.traverse(({ material }) => {
                const says = material?.vertexShader ?? '';
                assert(!/\bunrisen\(aAt/.test(says) || /float unrisen\(/.test(says), 'a shader asks how much of the walls is there, and is told');
            });
            for (const { aAt, aSize, aWalls } of trees) for (let n = 0; n < aWalls.count; n++) {
                const [x, y, beat, walls] = [aAt.getX(n), aAt.getY(n), -aAt.getZ(n) / BEAT, aWalls.getX(n)];
                const over = y - lay.height(x, beat);
                const far = over + lay.walls(x, beat) - walls;
                up += walls > 1 ? 1 : 0;
                assert(far <= OVER && (over <= OVER || walls > 5 * over), `${FOUR_SONGS[i]} ${seed}: a tree ${aSize.getY(n).toFixed(1)} tall at ${x.toFixed(1)}, beat ${beat.toFixed(1)}, is ${over.toFixed(1)} over its ground, and ${far.toFixed(1)} from far off`); // far more than it stands over: on a canyon's ledge, that comes with its rock
            }
            const U = { uLand: {}, uLandAt: { value: new THREE.Vector4() }, uBrook: {}, uBrookAt: { value: new THREE.Vector4() } };
            landMap(U, { lay, course, BEAT, before: BEFORE, after: 10, phone: true, keep: (thing) => thing });
            const { data, width, height } = U.uLand.value.image;
            for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
                const [x, beat] = [((col + 0.5) / width - 0.5) / U.uLandAt.value.x, (U.uLandAt.value.z + (row + 0.5) / height / U.uLandAt.value.y) / BEAT];
                const off = THREE.DataUtils.fromHalfFloat(data[(row * width + col) * 4]) - (lay.height(x, beat) - lay.walls(x, beat));
                assert(Math.abs(off) < 0.05, `${FOUR_SONGS[i]} ${seed}: the grass at ${x.toFixed(1)}, beat ${beat.toFixed(1)}, is ${off.toFixed(1)} over the ground that's always there`);
            }
        }
    }
    assert(up > 50, `trees grew there: ${up}`);
});

test('flight planted: a gorge\'s walls aren\'t there from far off, and stand by the time you come to them', () => {
    assert(unrisen(-200, -50) === 1 && unrisen(-90, -50) === 0, 'far and near');
    assert(unrisen(-50, 9) > 0.9 && unrisen(-89, -30) < 0.4, 'and never in the first picture');
});

test('flight planted: from the eighth book on no willow stands so near that it fills a good part of the picture', async () => {
    const course = courseFrom((await templates)[0]);
    const roll = () => 0.5;
    for (const phone of [true, false]) {
        const [lay] = laid('valley', course, 7);
        const pigments = { ...LANDS[WORLDS.valley.land], ...NATURE.valley.pigments };
        const bake = { sheet: (width, height) => new THREE.WebGLRenderTarget(width, height), wash() {}, draw() {} };
        const count = (whole, off) => {
            const grow = growth(new THREE.Scene(), {}, { bake, lay, course, BEAT, UNIT: unitOf(course), pigments, phone, keep: (thing) => thing, clear: () => false, whole });
            for (let beat = 8; beat < 40; beat += 1) grow.add('willow', lay.path(beat) + off, beat, 5.5, roll);
            return grow.build().reduce((sum, { mesh }) => sum + mesh.geometry.instanceCount, 0);
        };
        const [near, far] = [3, 45];
        assert(count(true, near) < count(false, near), `${phone ? 'phone' : 'computer'}: none beside the way`);
        assert(count(true, far) === count(false, far), 'and all of them further off');
    }
});

test('flight planted: from the eighth book nothing that grows is over the plane where it lies at the last, on any screen', async () => {
    const [sent] = await templates;
    const COMPUTER = 1.6;
    let [lain, was, gone] = [0, 0, 0];
    for (const world of ['valley', 'river', 'fair', 'spring']) for (const aspect of [0.462, 0.75, COMPUTER, 2.16]) for (const chance of [1, 2]) {
        const course = courseFrom(sent);
        const seed = numbered(chance);
        const { lay, grow, home, point, clear, morning } = planted(world, course, seed, aspect);
        const land = landingOn({ lay, clear, grow, home, point, whole: true, turn: morning.az * 0.47, pair: chance === 2, BEAT });
        const eye = { x: lay.path(course.beats + 1), y: frameOf(course).middle + 3.6, z: -(course.beats + 1) * BEAT + 17.5 };
        const lies = (grown) => {
            const search = land.search({ position: eye, aspect }, grown);
            let step = search.next();
            while (!step.done) step = search.next();
            return step.value;
        };
        const bare = lies(false);
        if (!bare) continue;
        lain += 1;
        was += Number(grow.over(land.sight(eye, bare)));
        const trees = grow.count();
        for (const step of land.uncover({ course, aspect })) void step;
        gone = Math.max(gone, trees - grow.count());
        const at = lies(true);
        assert(at && !grow.over(land.sight(eye, at)), `${world} ${aspect} ${chance}: nothing over it`);
        assert(!home || at.x !== home.x || at.z !== home.z, `${world} ${aspect} ${chance}: on the grass, not at the door`);
        // Nor on the last of its way down, nor over a friend's that lies by it.
        const wide = Math.tan(((aspect < 1 ? LENS.tall : LENS.wide) * Math.PI) / 360);
        const way = wayHome({ eye, to: at, yaw: morning.az * 0.47, wide, aspect });
        for (const k of [0.7, 0.76, 0.82, 0.88, 0.94]) assert(!grow.over(land.sight(eye, { ...way(k, { set: (x, y, z) => ({ x, y, z }) }), leans: 0 })), `${world} ${aspect} ${chance}: seen as it comes down, ${k}`);
        const { size } = land.sight(eye, at);
        const pair = restingPair({ at, house: !!home, size: 0.9 * size, eye, yaw: Math.tan(morning.az * 0.47), left: -wide * aspect, right: Math.min(wide * aspect, 0.66), hand: 1, shore: lay.shore, clear, hidden: (one, big) => land.hidden(eye, one, big), height: lay.height, BEAT });
        if (pair && chance === 2) assert([pair.own, pair.its].every((one) => !land.hidden(eye, one, 0.9 * size * pair.shrink)), `${world} ${aspect} ${chance}: both of a pair are seen`);
    }
    assert(lain > 16 && was > 3, `${lain} landings, ${was} of them overgrown before`);
    assert(gone < 80, `and the land is as wooded as it was: ${gone} left out at most`);
});

test('flight planted: from the ninth book the plane always has somewhere to come home to, on a phone held upright too, but over the open sea', async () => {
    const found = { house: 0, bank: 0, point: 0 };
    const [PHONE, SMALL] = [390 / 844, 320 / 568];
    const land = (course, chance, aspect, world = worldFor(course.song, numbered(chance))) => {
        const seed = numbered(chance);
        const { lay, grow, home, point, clear, morning } = planted(world, course, seed, aspect, false);
        const turn = morning.az * 0.47;
        // From as near as the eye stands in the shortest song, to as far as in the widest.
        let beside = null; // where two come down there together
        const seenFrom = (back, aspect) => {
            const eye = { x: lay.path(course.beats + 1), y: frameOf(course).middle + 3.6, z: -(course.beats + 1) * BEAT + back };
            const search = landingOn({ lay, clear, grow, home, point, whole: true, turn, BEAT }).search({ position: eye, aspect }, false);
            let step = search.next();
            while (!step.done) step = search.next();
            if (point && back > 18 && back < 19) {
                const [size, edge] = [0.09 * Math.hypot(eye.z - point.z, eye.y - step.value.y), Math.tan((LENS.tall * Math.PI) / 360) * aspect];
                beside = restingPair({ at: step.value, house: false, size, eye, yaw: Math.tan(turn), left: -edge, right: edge, hand: 1, shore: lay.shore, clear: (x, beat, r) => Math.hypot(x - point.x, point.z + beat * BEAT) > 7 && clear(x, beat, r), height: lay.height, BEAT });
            }
            return step.value;
        };
        const [onSide, at] = [1 / aspect, aspect].map((held) => [14, 18.3, 25].map((back) => seenFrom(back, held)));
        return { lay, home, point, at, onSide, beside };
    };
    for (const id of FREE) {
        const course = courseFrom(await (await fetch(`/templates/${id}.json`)).json());
        for (let chance = 1; chance <= 60; chance++) {
            const aspect = chance % 4 ? PHONE : SMALL;
            const { lay, home, point, at, onSide, beside } = land(course, chance, aspect);
            assert(at.every(Boolean), `${id} ${chance}: nowhere to land`);
            assert(onSide.every(Boolean), `${id} ${chance}: and nowhere with the phone turned on its side`);
            found[home ? 'house' : point ? 'point' : 'bank'] += 1;
            if (!point) continue;
            assert(beside?.shrink === 1 && [beside.own, beside.its].every(({ x, z }) => lay.shore(x, -z / BEAT) > 0.7), `${id} ${chance}: and room for a friend's by it, no smaller`);
            for (const { x, y, z } of at) {
                assert(x === point.x && z === point.z, `${id} ${chance}: on the middle of the point`);
                assert(lay.shore(x, -z / BEAT) > 3 && y > lay.water(-z / BEAT) + 1, `${id} ${chance}: on dry ground, ${lay.shore(x, -z / BEAT).toFixed(1)} from the water`);
            }
        }
    }
    assert(found.house > 100 && found.bank > 10 && found.point > 50, JSON.stringify(found));
    const sea = courseFrom((await templates)[0]);
    for (let chance = 1; chance <= 3; chance++) {
        const { lay, point, at } = land(sea, chance, PHONE, 'sea');
        assert(lay.sea && !point && at.every((one) => one === null), 'over the open sea it flies on into the light');
    }
});

test('flight planted: what covers the plane is what is drawn over it, seen from the eye', () => {
    const eye = { x: 0, y: 14, z: 0 };
    const points = outlineOf({ x: 0, y: 1, z: -70, size: 6 });
    const tree = { x: 0, y: 0, beat: 60 / BEAT, w: 4, h: 6 };
    assert(covers(tree, { eye, points }, BEAT), 'a tree right before it');
    assert(!covers({ ...tree, beat: 80 / BEAT }, { eye, points }, BEAT), 'not one behind it');
    assert(!covers({ ...tree, x: 9 }, { eye, points }, BEAT) && covers({ ...tree, x: 5.5 }, { eye, points, aside: 3 }, BEAT), 'nor one to its side, but where it is kept open');
    assert(!covers({ ...tree, h: 0.5, beat: 65.5 / BEAT }, { eye, points }, BEAT), 'nor a little grass at its foot');
});

// 2026-12-27: everything well under the plane was taken for its own paint and left out of the watercolor, so as it climbed away a straight line went up the sky.
test('flight planted: only what is by the plane is its own paint, however high it is, and nothing under it once it lies', () => {
    const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas') });
    const uniforms = { uPlane: { value: new THREE.Vector3() }, uLain: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uWing: { value: 1.25 }, uFrom: { value: 0 } };
    const material = new THREE.ShaderMaterial({
        uniforms, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `uniform vec3 uPlane; uniform vec4 uLain[2]; uniform float uWing, uFrom; varying vec2 vUv;\n${HELD}\nvoid main() { gl_FragColor = vec4(heldAt(uPlane + vec3(0.0, uFrom, 0.0)), 0.0, 0.0, 1.0); }`,
    });
    const page = new THREE.PlaneGeometry(2, 2);
    const target = new THREE.WebGLRenderTarget(1, 1);
    const scene = new THREE.Scene().add(new THREE.Mesh(page, material));
    /** How much of a place `from` over the plane is its own, with the plane `high` and `lain` (0 to 1). */
    const own = (from, { high = 12, lain = 0 } = {}) => {
        uniforms.uPlane.value.set(3, high, -70);
        uniforms.uLain.value[0].w = lain;
        uniforms.uFrom.value = from;
        renderer.setRenderTarget(target);
        renderer.render(scene, new THREE.Camera());
        const pixel = new Uint8Array(4);
        renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
        return pixel[0] / 255;
    };
    try {
        for (const high of [2, 12, 466]) {
            for (const lain of [0, 0.5, 1]) assert(own(0, { high, lain }) === 1, `the plane itself, at ${high}, ${lain} lain`);
            for (const from of [-5, -90, -120, -450, 5, 120]) for (const lain of [0, 0.5, 1]) assert(own(from, { high, lain }) === 0, `${from} from a plane at ${high}, ${lain} lain: ${own(from, { high, lain })}`);
        }
        assert(own(-0.8) === 1 && own(-0.8, { lain: 1 }) === 0, 'and just under it: its own in the air, the land\'s once it lies');
    } finally {
        [renderer, material, page, target].forEach((made) => made.dispose());
        renderer.forceContextLoss();
    }
});
