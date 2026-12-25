// A flight's moments as they're drawn (js/flight-world/wonders/, rare-sky*.js and rare-guests*.js): each made and played by its flight's number
// alone, so it's the same every time it's watched, and leaving every uniform it borrowed as it found it.
import * as THREE from 'three';
import { heightsOf, unitOf } from '/js/flight-frame.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { lightUniforms } from '/js/flight-world/light.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { LANDS, NATURE } from '/js/flight-world/places.js';
import { FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { northernUniforms } from '/js/flight-world/northern.js';
import { wonders, wonderUniforms } from '/js/flight-world/wonders/index.js';
import { flightWith, MOMENTS, stageFor } from '/js/flight-world/wonders/moments.js';
import { dice, journeyFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const template = fetch('/templates/amazing-grace.json').then((r) => r.json());

/** A world's uniforms, a real land and a darkroom with no light in it: enough to play a moment with no picture. */
function studio(course, world, seed, name) {
    const U = {};
    for (const one of ['uTop', 'uMid', 'uLow', 'uSunColor', 'uLightColor', 'uFill', 'uRim']) U[one] = { value: new THREE.Color() };
    for (const one of ['uSun', 'uMoon', 'uLight', 'uPlane']) U[one] = { value: new THREE.Vector3(0.1, 0.4, -0.9) };
    for (const one of ['uNight', 'uDusk', 'uTime', 'uStill', 'uGlowNight', 'uHaze', 'uRingsIn', 'uClear', 'uPlaneDist', 'uUnder']) U[one] = { value: 0 };
    lightUniforms(U);
    wonderUniforms(U);
    northernUniforms(U);
    Object.assign(U, { uNoise: { value: null }, uLand: { value: null }, uLandAt: { value: new THREE.Vector4() }, uBrook: { value: null }, uBrookAt: { value: new THREE.Vector4() } });
    const morning = morningFor(world, seed, true);
    const stage = stageFor(world, course, seed);
    const UNIT = unitOf(course);
    const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world], morning, today: wanderFor(world, seed), avoid: stage.avoid, BEAT, UNIT });
    const moment = stage.moments.find((one) => one.name === name);
    const spb = course.secondsPerBeat;
    const { lead, lasts } = MOMENTS[name] ?? {};
    return {
        moment,
        U,
        kit: {
            scene: new THREE.Scene(), U, keep: (thing) => thing, phone: true, still: false, pixels: { value: 1000 }, roll: dice(seed ^ 0x5e1), lay, course, beat: moment?.beat, BEAT, UNIT, spb, pace: BEAT / spb, high: (course.high - course.low) * UNIT,
            sunSide: morning.dusk < 0 ? -1 : 1, sunset: morning.dusk, sunrise: morning.az, moon: U.uMoon.value, world, pigments: { ...LANDS[WORLDS[world].land], ...NATURE[world].pigments },
            taken() {}, clear: () => false, air: { throw() {} }, range: { moon: () => new THREE.Vector3(0, 0.3, -1), brink: () => 0.08 }, lead, lasts,
            bake: { sheet: (width, height) => new THREE.WebGLRenderTarget(width, height), wash() {}, draw() {}, read: (sheet) => new Uint8Array(sheet.width * sheet.height * 4) },
        },
    };
}

test('flight moments, drawn: each by its flight\'s number alone, and the world as it was when it has gone', async () => {
    const song = await template;
    const songs = [courseFrom(song), courseFrom({ ...song, tempo: (song.tempo ?? 80) / 3 })];
    const chance = Math.random;
    const told = (value) => (value?.isTexture ? 'a picture' : JSON.stringify(value));
    const kept = (U) => Object.fromEntries(Object.entries(U).map(([key, { value }]) => [key, told(value)]));
    for (const [name, { house, draw: fetched, worlds, not = [], built, lead, lasts }] of Object.entries(MOMENTS)) {
        if (house) continue;
        const draw = await fetched();
        const world = (worlds ?? Object.keys(WORLDS)).find((one) => !not.includes(one) && !(built && WORLDS[one].wild));
        const [course, seed] = songs.map((one) => [one, flightWith(name, one, { world, most: 20000 })]).find(([, flight]) => flight !== null);
        // three.js names each thing it makes with a random number; nobody else may roll one.
        Math.random = () => {
            if (/three\.(core|module)?\.?(min\.)?js/.test(new Error().stack.split('\n')[2] ?? '')) return chance();
            throw new Error(`${name} rolls dice of its own`);
        };
        try {
            const play = () => {
                const { kit, U, moment } = studio(course, world, seed, name);
                const made = draw(kit);
                assert(made.things && kit.scene.children.every((child) => made.things.includes(child)), `${name} tells of all it added`);
                const before = kept(U);
                const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 900);
                const plane = new THREE.Vector3();
                const seen = [];
                for (let t = -lead, i = 0; t < Math.min(lasts, 40); t += 0.1, i++) {
                    const now = moment.beat + t / kit.spb;
                    plane.set(kit.lay.path(now), 3, -now * BEAT);
                    camera.position.set(plane.x, 5, plane.z + 12);
                    U.uTime.value += 0.1;
                    before.uTime = told(U.uTime.value);
                    made.run(t, now, camera, plane, 0.1, 1);
                    if (i % 10) continue;
                    const at = made.things.flatMap((thing) => [...thing.position.toArray(), ...thing.scale.toArray(), ...thing.quaternion.toArray()]);
                    assert(at.every(Number.isFinite), `${name} at ${t.toFixed(1)} s is nowhere`);
                    seen.push(at, kept(U));
                }
                made.rest?.();
                const after = kept(U);
                for (const key of Object.keys(before)) assert(after[key] === before[key], `${name} leaves ${key} at ${after[key]}, found at ${before[key]}`);
                return JSON.stringify(seen);
            };
            assert(play() === play(), `${name}: the same twice`);
        } finally {
            Math.random = chance;
        }
    }
});

test('flight moments, drawn: on a phone the swans and the kites have the right to themselves, and only over the highest note about do the kites cross', async () => {
    const course = courseFrom(await template);
    const RING = 0.12; // how far to the right of the middle a ring reaches on a phone, as a slope (flight-reach.js)
    const at = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    let crossed = 0;
    for (const name of ['swans', 'kite']) for (let i = 0, from = undefined; i < 6; i++) {
        const seed = flightWith(name, course, { from, world: 'valley', most: 20000 });
        from = seed + 1;
        const { kit, moment } = studio(course, 'valley', seed, name);
        const made = (await MOMENTS[name].draw())(kit);
        const camera = new THREE.PerspectiveCamera(75, 0.46, 0.1, 900);
        const plane = new THREE.Vector3();
        let [met, arched] = [0, 0];
        for (let t = -kit.lead; t < kit.lasts; t += 0.1) {
            const now = moment.beat + t / kit.spb;
            plane.set(kit.lay.path(now), 3, -now * BEAT);
            camera.position.set(plane.x, 5, plane.z + 12);
            camera.updateMatrixWorld();
            made.run(t, now, camera, plane, 0.1, 1);
            const [mesh] = made.things;
            const spots = mesh.geometry.attributes.aSpot;
            for (let k = 0; k < (spots ? spots.count : mesh.count); k++) {
                if (spots) at.set(spots.getX(k), spots.getY(k), spots.getZ(k));
                else at.setFromMatrixPosition((mesh.getMatrixAt(k, matrix), matrix));
                at.applyMatrix4(camera.matrixWorldInverse);
                if (at.z > -3) continue;
                met += 1;
                if (name === 'kite' && at.x / -at.z <= RING) {
                    arched += 1;
                    const near = course.notes.filter(({ beat, length }) => beat + length > now && beat < now + 1).map(({ midi }) => heightsOf(course)(midi));
                    const over = Math.max(plane.y, ...near) + 0.6;
                    assert(at.y / -at.z > (over - 5) / 12, `kite ${k}, flight ${seed}, at ${t.toFixed(1)} s: across, and not over the notes`);
                } else assert(at.x / -at.z > RING, `${name} ${k}, flight ${seed}, at ${t.toFixed(1)} s: ${(at.x / -at.z).toFixed(3)}`);
            }
        }
        assert(met > 100, `${name} were there: ${met}`);
        crossed += arched;
    }
    assert(crossed > 100, `and they do cross, where there's sky for it: ${crossed}`);
});

test('flight wonders, drawn: the bison come up beside the plane while the song is sung, and run on ahead of it', async () => {
    const course = courseFrom(await template);
    const seeds = Array.from({ length: 200 }, (_, i) => i + 1).filter((one) => stageFor('prairie', course, one).wonders.some((its) => its.name === 'bison')).slice(0, 5);
    assert(seeds.length === 5, 'five flights with the herd');
    for (const seed of seeds) {
        const { kit, U } = studio(course, 'prairie', seed, null);
        const stage = stageFor('prairie', course, seed);
        const played = wonders(kit.scene, U, { ...kit, morning: morningFor('prairie', seed, true), stage, seed });
        const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 900);
        const { beat: due } = stage.wonders.find((its) => its.name === 'bison');
        const ahead = []; // of the plane, in beats, each time the herd is drawn while there's singing
        for (let beat = 0; beat < course.beats; beat += 0.25) {
            camera.position.set(kit.lay.path(beat), 5, -beat * BEAT + 12);
            played.update({ beat, dt: 0.25 * course.secondsPerBeat, camera, plane: new THREE.Vector3(0, 3, -beat * BEAT) });
            const [mesh] = kit.scene.children.filter((child) => child.material?.uniforms?.uIn && child.visible && child.geometry.instanceCount > 0);
            if (mesh) ahead.push(-mesh.geometry.attributes.aSpot.getZ(0) / BEAT - beat);
        }
        assert(ahead.length > 40, `flight ${seed}, the herd due on beat ${due}: seen for ${ahead.length / 4} beats`);
        assert(ahead[0] < 6 && ahead.at(-1) > 15 && ahead.at(-1) < 40, `flight ${seed}: beside the plane first, far ahead at last: ${ahead[0].toFixed(1)} to ${ahead.at(-1).toFixed(1)}`);
        assert(ahead.every((far, i) => !i || Math.abs(far - ahead[i - 1]) < 1), `flight ${seed}: and never a jump`);
    }
});

test('flight wonders, drawn: the ship and the bison have another place at the sunrise, and are never seen to go there', async () => {
    const course = courseFrom(await template);
    const spb = course.secondsPerBeat;
    for (const [world, name] of [['sea', 'ship'], ['prairie', 'bison']]) for (const still of [false, true]) {
        const seed = Array.from({ length: 200 }, (_, i) => i + 1).find((one) => { const { wonders: own, moments } = stageFor(world, course, one); return !moments.length && own.some((its) => its.name === name); });
        const { kit, U } = studio(course, world, seed, null);
        const morning = morningFor(world, seed, true);
        const played = wonders(kit.scene, U, { ...kit, morning, still, stage: stageFor(world, course, seed), seed });
        const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 900);
        const parts = kit.scene.children.filter((child) => child.material?.uniforms?.uIn);
        assert(parts.length, `${name} can come and go`);
        let before = null;
        let [gone, came] = [false, false];
        const end = course.beats + 1;
        for (let f = -60; f < 60 * 18; f++) {
            const beat = Math.min(end, end + f / 60 / spb);
            U.uDawn.value = Math.min(1, Math.max(0, (f / 60 - 6.8) / 9));
            camera.position.set(kit.lay.path(beat), 5, -beat * BEAT + 12);
            played.update({ beat, dt: 1 / 60, camera, plane: new THREE.Vector3(0, 3, -beat * BEAT) });
            const [mesh] = parts;
            const { aSpot } = mesh.geometry.attributes;
            const at = aSpot ? [aSpot.getX(0), aSpot.getY(0), aSpot.getZ(0)] : mesh.position.toArray();
            const there = mesh.visible ? mesh.material.uniforms.uIn.value : 0;
            // Against the eye, which goes with the plane till the last note.
            const from = at.map((v, i) => v - camera.position.getComponent(i));
            const moved = before ? Math.hypot(...from.map((v, i) => v - before.from[i])) / Math.hypot(...from) : 0;
            if (before && Math.max(there, before.there) > 0.02) assert(moved < 0.02, `${name}${still ? ', at rest' : ''}: ${moved.toFixed(3)} in one frame, ${(f / 60).toFixed(2)} s after the song`);
            if (before) assert(Math.abs(there - before.there) < 0.05, `${name}: neither there nor gone in one frame, at ${(f / 60).toFixed(2)} s`);
            gone ||= f > 0 && !U.uDawn.value && there === 0;
            came ||= U.uDawn.value > 0.5 && there === 1;
            before = { from, there };
        }
        assert(gone && came, `${name} goes, and comes with the light: ${gone}, ${came}`);
    }
});
