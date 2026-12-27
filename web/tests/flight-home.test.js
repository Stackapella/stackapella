// The little house by the water (js/flight-world/home.js): one in a flight, where the plane comes home to, on dry ground by the water, on
// the right, and never passed on the way.
import * as THREE from 'three';
import { frameOf, unitOf } from '/js/flight-frame.js';
import { Shapes, washOf } from '/js/flight-world/build.js';
import { awayPose, bankFor, banksFor, cottage, grassBy, homeOf, RESTS, wayHome } from '/js/flight-world/home.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { NATURE } from '/js/flight-world/places.js';
import { journeyFor, seedOf } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const LANDS = ['valley', 'harvest', 'winter', 'evening', 'highlands', 'mountains', 'spring', 'blossom', 'fair', 'town'];

/** `homeOf` with nothing built: what it put where. */
function settle(world, course, id, aspect = 0.56, whole = false) {
    const seed = seedOf(id);
    const morning = morningFor(world, seed);
    const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed), seed, nature: NATURE[world], morning, BEAT, UNIT: unitOf(course) });
    const shapes = new Shapes();
    const stood = [];
    const nothing = () => {};
    const place = homeOf({ whole, aspect, lay, course, BEAT, morning, winter: false, shapes, roll: () => 0.5, clear: () => false, grow: { add: nothing }, lamp: nothing, spill: nothing, boat: nothing, taken: nothing, lotFor: nothing, chimney: ([x, y, z, beat]) => stood.push({ x, y, z, beat }) });
    return { lay, place, stood, morning, shapes };
}

test('flight home: its walls and roof are whole, and it is crooked but standing', () => {
    const s = new Shapes().at(0, 0, 0);
    const { lights, smoke } = cottage(s);
    assert(s.position.length > 3000 && s.position.every(Number.isFinite) && s.normal.every(Number.isFinite), `${s.position.length}`);
    assert(lights.length === 4 && smoke[1] > 6, `${lights.length} lights, smoke at ${smoke[1]}`);
});

test('flight home: one in a flight, always ahead, by the water on the right and on dry ground', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    let found = 0;
    for (const world of LANDS) for (const [id, aspect, aside] of [['a', 0.56, 0.15], ['b', 0.46, 0.15], ['c', 1.78, 0.38], ['d', 1.6, 0.38]]) {
        const { lay, place, stood, morning, shapes } = settle(world, course, `${world}-${id}`, aspect);
        assert(shapes.position.every(Number.isFinite), `${world} ${id}: whole`);
        assert(stood.length === (place ? 1 : 0), `${world} ${id}: ${stood.length} houses`);
        for (const { x, beat } of stood) {
            assert(beat > course.beats + 8, `${world} ${id}: never flown past, at ${beat}`);
            assert(lay.shore(x, beat) > 1 && lay.height(x, beat) > lay.water(beat) + 0.3, `${world} ${id}: dry at ${beat}`);
        }
        if (!place) continue;
        found += 1;
        assert(lay.height(place.x, -place.z / BEAT) > lay.water(-place.z / BEAT) + 0.05, `${world} ${id}: the plane comes down on dry ground`);
        const across = Math.atan2(place.x - lay.path(course.beats + 1), -place.z - (course.beats + 1) * BEAT + 14) - morning.az * 0.47;
        assert(across > 0 && across < (aspect > 1.2 ? 0.52 : 0.42 * aspect), `${world} ${id}: in the picture, ${across.toFixed(2)}`);
    }
    assert(found >= LANDS.length * 4 * 0.6, `${found} of ${LANDS.length * 4} flights have a house to come home to`);
});

test('flight home: from the eighth book it is never cut by an upright picture, and the plane lies clear of its walls', async () => {
    const [half, aspect] = [Math.tan(Math.PI / 6), 0.462];
    let [found, clear, all] = [0, 0, 0];
    for (const song of ['/templates/amazing-grace.json', '/templates/twinkle-twinkle-little-star.json']) {
        const course = courseFrom(await fetch(song).then((r) => r.json()));
        for (const world of LANDS) for (const id of ['a', 'b', 'c', 'd']) {
            all += 1;
            const { lay, place, morning } = settle(world, course, `${world}-${id}`, aspect, true);
            if (!place) continue;
            found += 1;
            const { walls } = place;
            const eye = { x: lay.path(course.beats + 1), y: frameOf(course).middle + 3.6, z: -(course.beats + 1) * BEAT + 14 };
            const [far, turn] = [eye.z - walls.z, morning.az * 0.47];
            for (const looks of [0, turn]) assert(Math.abs(Math.atan2(walls.x - eye.x, far) - looks) + 4.8 / far < half * aspect, `${world} ${id}: whole, looking ${looks.toFixed(2)}`);
            const size = 5 * Math.max(1, far / 61);
            // Its lawn is right under it in the picture, however much nearer: straight before it, it was out past the picture's side, and the plane was put down against the wall (2026-12-27).
            assert(Math.abs((walls.before - eye.x) / (far - walls.lawn) - (walls.x - eye.x) / far) < 1e-6, `${world} ${id}: its lawn in the picture`);
            const dry = (x, z) => Math.min(...[-2.2, 0, 2.2].map((wing) => lay.shore(x + wing, -z / BEAT))) >= 0.8 && Math.abs(lay.height(x, -z / BEAT) - lay.height(place.x, -place.z / BEAT)) <= 1.5 && walls.bare && Math.hypot(x - walls.before, z - walls.z - walls.lawn) < 4.5; // as the game has it: its lawn is the one place that's kept for it
            const search = grassBy(walls, { eye, turn, aspect, size, free: dry });
            let step = search.next();
            while (!step.done) step = search.next();
            if (step.value && step.value.over < 0.05) clear += 1;
        }
    }
    assert(found > all * 0.6, `${found} of ${all} have a house`);
    assert(clear > found * 0.85, `${clear} of ${found} land clear of its walls`);
});

test('flight home: the plane lies before no castle, and with grass to both its sides where there is any', () => {
    const eye = { x: 0, y: 14, z: 0 };
    const walls = { x: 8, y: 1, z: -78, half: 4, wide: 5, high: 9, lawn: 28, before: 5, bare: true, castle: null };
    const lies = (more, how = {}) => {
        const search = grassBy({ ...walls, ...more }, { eye, turn: 0, aspect: 0.462, size: 6, free: () => true, ...how });
        let step = search.next();
        while (!step.done) step = search.next();
        return step.value;
    };
    const alone = lies({});
    assert(alone.over < 0.01, 'clear of the house');
    // A castle that stands right behind where it would lie.
    const far = 94;
    const castle = { x: (alone.x / -alone.z) * far - 9, z: -far, half: 8.5, low: -8, high: 12 };
    const other = lies({ castle });
    assert(other.over < 0.01 && Math.hypot(other.x - alone.x, other.z - alone.z) > 1, `clear of the castle: ${other.over}`);
    const by = (x, z) => (Math.hypot(x - alone.x, z - alone.z) < 1 ? 1 : 0); // water at its wing there
    const dry = lies({}, { tight: by });
    assert(by(dry.x, dry.z) === 0 && dry.over < 0.01, 'and away from the water');
});

test('flight home: it comes home from wholly out of an upright picture, and is in it at once', () => {
    const at = new THREE.Vector3();
    const wide = Math.tan(Math.PI / 6);
    for (const aspect of [0.462, 0.5625]) for (const far of [74, 90, 108]) for (const yaw of [-0.05, 0, 0.08]) {
        const eye = new THREE.Vector3(0, 10, 0);
        const way = wayHome({ eye, to: new THREE.Vector3((yaw + 0.05) * far, 0, -far), yaw, wide, aspect });
        const seen = (k) => { way(k, at); return [(at.x / -at.z - yaw) / (wide * aspect), (0.6 * 1.4 * (1 + 3 * k * k)) / -at.z / (wide * aspect)]; };
        const [x, half] = seen(0);
        assert(x + half < -1.2, `out of it at first: ${x}`);
        let [cut, into] = [0, false];
        for (let k = 0; k < 1; k += 0.002) {
            const [across, wing] = seen(k);
            if (across + wing > -1 && across - wing < -1) cut += 0.002 * 0.56 * 9;
            into ||= across - wing > -1;
            assert(!into || Math.abs(across) + wing < 1, `and never out again: ${across}`);
        }
        assert(into && cut < 0.42, `cut by its edge for ${cut.toFixed(2)} s, ${far} off`);
    }
});

test('flight home: no two houses side by side in a village have the same roof or the same walls', () => {
    const stood = [];
    for (let i = 0; i < 60; i++) {
        const [x, z] = [(i * 37) % 60, -((i * 53) % 110)];
        const before = [...stood].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).filter((one) => Math.hypot(one.x - x, one.z - z) < 30);
        const { wall, tile } = washOf(x, z, stood, () => 0.3); // dice that always fall the same way
        assert(wall !== undefined && tile !== undefined, `house ${i} has its colors`);
        assert(wall !== before[0]?.wall && !before.slice(0, 2).some((one) => one.tile === tile), `house ${i} is unlike its neighbors`);
        stood.push({ x, z, wall, tile });
    }
});

test('flight home: with no house, it lies on the bank as large in the picture in every song, on dry ground and in view', async () => {
    let found = 0;
    for (const song of ['/templates/amazing-grace.json', '/templates/twinkle-twinkle-little-star.json', '/tests/templates/silent-night.json']) {
        const course = courseFrom(await fetch(song).then((r) => r.json()));
        for (const world of ['river', 'hills', 'prairie', 'spring']) for (const aspect of [0.46, 2.16, 1.6]) for (const id of ['a', 'b', 'c']) {
            const seed = seedOf(`${world}-${id}`);
            const morning = morningFor(world, seed);
            const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed), seed, nature: NATURE[world], morning, BEAT, UNIT: unitOf(course) });
            const beat = course.beats + 1;
            const eye = { x: lay.path(beat), y: lay.height(lay.path(beat), beat) + 17, z: -beat * BEAT + 12 };
            const turn = morning.az * 0.47;
            const bank = bankFor({ lay, clear: () => false, eye, aspect, turn, BEAT });
            if (!bank) continue;
            found += 1;
            const what = `${song} ${world} ${id} ${aspect}`;
            const ground = lay.height(bank.x, -bank.z / BEAT);
            assert(Math.abs(bank.size / Math.hypot(eye.z - bank.z, eye.y - ground) - RESTS) < 1e-6, `${what}: as large as anywhere`);
            assert(lay.shore(bank.x, -bank.z / BEAT) > 1.8 && bank.y > ground + 0.3, `${what}: on dry ground, over it`);
            const across = Math.atan2(bank.x - eye.x, eye.z - bank.z) - turn;
            assert(across > 0 && across < (aspect > 1.2 ? 0.54 : 0.42 * aspect + 0.02), `${what}: in the picture, ${across.toFixed(2)}`);
            // With somebody standing there, it still lands.
            const other = bankFor({ lay, clear: (x, b, r) => Math.hypot(x - bank.x, b * BEAT + bank.z) < r + 1, eye, aspect, turn, BEAT });
            assert(other, `${what}: still a landing`);
            // Nor behind a tree, where there's anywhere else; and with one before every place, the best of them.
            const seen = bankFor({ lay, clear: () => false, between: (_, x, y, z) => Math.hypot(x - bank.x, z - bank.z) < 0.3, eye, aspect, turn, BEAT });
            assert(Math.hypot(seen.x - bank.x, seen.z - bank.z) >= 0.3, `${what}: out from behind the tree`);
            const all = bankFor({ lay, clear: () => false, between: () => true, eye, aspect, turn, BEAT });
            assert(all.x === bank.x && all.z === bank.z, `${what}: the best of them`);
            // A place at a time, for a frame that can't wait: the same one.
            const search = banksFor({ lay, clear: () => false, eye, aspect, turn, BEAT });
            let step = search.next();
            while (!step.done) step = search.next();
            assert(JSON.stringify(step.value) === JSON.stringify(bank), `${what}: the same a place at a time`);
        }
    }
    assert(found > 30, `${found} banks`);
});

test('flight home: away into the light with no place to land, its nose is the highest of it all the way, and its wings are seen', () => {
    const [nose, ...rest] = [[0, 0, -0.95], [-0.55, 0, 0.42], [0.55, 0, 0.42], [0, 0, 0.42]].map((at) => new THREE.Vector3(...at)); // flight-plane.js
    const turned = new THREE.Euler();
    for (const still of [false, true]) for (const x of [-0.9, -0.4, 0]) for (let k = 0; k <= 1; k += 0.02) {
        turned.set(...awayPose(k, x, -1, still), 'YXZ');
        const at = (v) => v.clone().applyEuler(turned);
        const higher = at(nose).y - Math.max(...rest.map((v) => at(v).y));
        const wings = new THREE.Vector3(0, 1, 0).applyEuler(turned); // which way the tops of its wings look
        assert(higher > 0 && wings.z > 0.2, `${k.toFixed(2)} of the way, going ${x}: nose ${higher.toFixed(2)} over the rest, wings ${wings.z.toFixed(2)} to us`);
    }
});
