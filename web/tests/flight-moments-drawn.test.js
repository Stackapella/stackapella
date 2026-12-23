// A flight's moments as they're drawn (js/flight-world/wonders/, rare-sky*.js and rare-guests*.js): each made and played by its flight's number
// alone, so it's the same every time it's watched, and leaving every uniform it borrowed as it found it.
import * as THREE from 'three';
import { unitOf } from '/js/flight-frame.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { lightUniforms } from '/js/flight-world/light.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { LANDS, NATURE } from '/js/flight-world/places.js';
import { FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { wonderUniforms } from '/js/flight-world/wonders/index.js';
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
    Object.assign(U, { uNoise: { value: null }, uLand: { value: null }, uLandAt: { value: new THREE.Vector4() }, uBrook: { value: null }, uBrookAt: { value: new THREE.Vector4() } });
    const morning = morningFor(world, seed, true);
    const stage = stageFor(world, course, seed);
    const UNIT = unitOf(course);
    const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world], morning, today: wanderFor(world, seed), avoid: stage.avoid, BEAT, UNIT });
    const moment = stage.moments.find((one) => one.name === name);
    const spb = course.secondsPerBeat;
    const { lead, lasts } = MOMENTS[name];
    return {
        moment,
        U,
        kit: {
            scene: new THREE.Scene(), U, keep: (thing) => thing, phone: true, still: false, pixels: { value: 1000 }, roll: dice(seed ^ 0x5e1), lay, course, beat: moment.beat, BEAT, UNIT, spb, pace: BEAT / spb, high: (course.high - course.low) * UNIT,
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
