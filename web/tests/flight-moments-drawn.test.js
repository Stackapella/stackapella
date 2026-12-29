// A flight's moments as they're drawn (js/flight-world/wonders/, rare-sky*.js and rare-guests*.js): each made and played by its flight's number
// alone, so it's the same every time it's watched, and leaving every uniform it borrowed as it found it.
import * as THREE from 'three';
import { heightsOf, unitOf } from '/js/flight-frame.js';
import { bookOf, numbered } from '/js/flight-world/books.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { lightUniforms } from '/js/flight-world/light.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { LANDS, NATURE } from '/js/flight-world/places.js';
import { FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { northernUniforms } from '/js/flight-world/northern.js';
import { wonders, wonderUniforms } from '/js/flight-world/wonders/index.js';
import { eyeAt } from '/js/flight-world/wonders/rare-guests-kit.js';
import { sky } from '/js/flight-world/wonders/rare-sky-deep.js';
import { starlings } from '/js/flight-world/wonders/flocks.js';
import { balloons } from '/js/flight-world/wonders/made.js';
import { flightWith, MOMENTS, stageFor } from '/js/flight-world/wonders/moments.js';
import { dice, journeyFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const template = fetch('/templates/amazing-grace.json').then((r) => r.json());

/** A song and a long one to find a moment in; the last is no hymn, for the Light Tube is in none (js/flight-world/tube-way.js). */
const songsOf = (song) => {
    const slow = { ...song, tempo: (song.tempo ?? 80) / 3 };
    return [courseFrom(song), courseFrom(slow), courseFrom({ ...slow, id: 'a-tune-of-its-own', genre: ['folk'] })];
};

/** A world's uniforms, a real land and a darkroom with no light in it: enough to play a moment with no picture. */
function studio(course, world, seed, name) {
    const U = {};
    for (const one of ['uTop', 'uMid', 'uLow', 'uSunColor', 'uLightColor', 'uFill', 'uRim']) U[one] = { value: new THREE.Color() };
    for (const one of ['uSun', 'uMoon', 'uLight', 'uPlane']) U[one] = { value: new THREE.Vector3(0.1, 0.4, -0.9) };
    for (const one of ['uNight', 'uDusk', 'uTime', 'uStill', 'uGlowNight', 'uHaze', 'uRingsIn', 'uClear', 'uPlaneDist', 'uUnder']) U[one] = { value: 0 };
    lightUniforms(U);
    wonderUniforms(U);
    northernUniforms(U);
    for (const one of ['uSeen', 'uBeside']) U[one] = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) };
    U.uPlain = { value: 0 };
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
            scene: new THREE.Scene(), U, keep: (thing) => thing, phone: true, still: false, pixels: { value: 1000 }, roll: dice(seed ^ 0x5e1), lay, course, beat: moment?.beat, BEAT, UNIT, spb, whole: !!bookOf(seed).whole, pace: BEAT / spb, high: (course.high - course.low) * UNIT,
            sunSide: morning.dusk < 0 ? -1 : 1, sunset: morning.dusk, sunrise: morning.az, moon: U.uMoon.value, world, pigments: { ...LANDS[WORLDS[world].land], ...NATURE[world].pigments },
            taken() {}, clear: () => false, air: { throw() {} }, range: { moon: () => new THREE.Vector3(0, 0.3, -1), brink: () => 0.08 }, lead, lasts, aspect: 0.46, far: null, tube: stage.tube, planet: stage.planet,
            bake: { sheet: (width, height) => new THREE.WebGLRenderTarget(width, height), wash() {}, draw() {}, read: (sheet) => new Uint8Array(sheet.width * sheet.height * 4) },
        },
    };
}

test('flight moments, drawn: each by its flight\'s number alone, and the world as it was when it has gone', async () => {
    const song = await template;
    const songs = songsOf(song);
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

test('a storm of stars has the whole of a phone\'s sky: its sheet goes on past both sides of the picture, where the way stands left of the middle', () => {
    // A phone's picture is about 0.65 across, in a sheet's own measure, the way at 36% of it.
    const { half: [half] } = sky(true);
    assert(half > 0.64 * 0.65 + 0.02, `it ends ${half} to the right`);
    assert(half < 0.5, 'as wide as a computer\'s, it would be painted as one');
});

test('flight moments, drawn: from the eighth book on a moon that\'s hidden leaves no dark place in the northern lights, and everything borrowed is given back', async () => {
    const song = await template;
    const songs = songsOf(song);
    const hid = [];
    for (const [name, { house, draw: fetched, worlds, not = [], built, lead, lasts }] of Object.entries(MOMENTS)) {
        if (house) continue;
        const draw = await fetched();
        const world = (worlds ?? Object.keys(WORLDS)).find((one) => !not.includes(one) && !(built && WORLDS[one].wild));
        const [course, seed] = songs.map((one) => [one, flightWith(name, one, { world, from: numbered(0), most: 20000 })]).find(([, flight]) => flight !== null);
        const { kit, U, moment } = studio(course, world, seed, name);
        assert(kit.whole, 'a flight of the eighth book');
        U.uMoonDisc.value = U.uMoonlit.value = 1;
        const made = draw(kit);
        const kept = JSON.stringify([U.uSun.value, U.uMoon.value, U.uSunUp.value]);
        const alone = U.uMoonDisc.value < 0.5; // hidden all through the flight
        const camera = new THREE.PerspectiveCamera(75, 0.46, 0.1, 900);
        camera.updateProjectionMatrix();
        const plane = new THREE.Vector3();
        for (let t = -lead; t < Math.min(lasts, 30); t += 0.25) {
            const now = moment.beat + t / kit.spb;
            plane.set(kit.lay.path(now), 3, -now * BEAT);
            camera.position.set(plane.x, 5, plane.z + 12);
            made.run(t, now, camera, plane, 0.25, 1);
            if (U.uMoonDisc.value < 0.5) assert(U.uMoonlit.value < 0.01, `${name} at ${t.toFixed(1)} s hides the moon and leaves her place`);
            assert(made.things.every((thing) => thing.position.toArray().every(Number.isFinite)), `${name} at ${t.toFixed(1)} s is nowhere`);
        }
        made.rest?.();
        assert(JSON.stringify([U.uSun.value, U.uMoon.value, U.uSunUp.value]) === kept, `${name} gives back the sun and the moon`);
        if (alone) hid.push(name);
    }
    for (const name of ['moonbow', 'youngmoon', 'silk', 'harvestmoon']) assert(hid.includes(name), `${name} has no moon: ${hid}`);
});

test('flight moments, drawn: from the eighth book on there is never a second sun nor a moon with the great sun, nor a moon through the far storm', async () => {
    const song = await template;
    const songs = songsOf(song);
    for (const name of ['greatsun', 'stormtower']) {
        const { draw: fetched, worlds, not = [], lead, lasts } = MOMENTS[name];
        const draw = await fetched();
        const world = (worlds ?? Object.keys(WORLDS)).find((one) => !not.includes(one));
        for (const from of [1, numbered(0)]) {
            const [course, seed] = songs.map((one) => [one, flightWith(name, one, { world, from, most: 20000 })]).find(([, flight]) => flight !== null);
            const { kit, U, moment } = studio(course, world, seed, name);
            const made = draw(kit);
            const camera = new THREE.PerspectiveCamera(75, 0.46, 0.1, 900);
            const plane = new THREE.Vector3();
            const lights = [];
            for (let t = -lead; t < lasts; t += 0.1) {
                U.uSunUp.value = U.uMoonlit.value = 1;
                const now = moment.beat + t / kit.spb;
                plane.set(kit.lay.path(now), 3, -now * BEAT);
                camera.position.set(plane.x, 5, plane.z + 12);
                made.run(t, now, camera, plane, 0.1, 1);
                lights.push([U.uSunUp.value, U.uMoonlit.value]);
            }
            made.rest?.();
            const gone = lights.filter(([sun, moon]) => moon < 0.001 && (name === 'stormtower' || sun < 0.001)).length;
            assert(kit.whole ? gone > 40 : gone === 0, `${name} ${seed}: alone in the sky for ${gone / 10} s`);
            for (const which of [0, 1]) for (let i = 1; i < lights.length; i++) assert(Math.abs(lights[i][which] - lights[i - 1][which]) < 0.35, `${name} ${seed}: the ${which ? 'moon' : 'sun'} jumps`);
            assert(lights.at(-1)[1] > 0.99, `${name} ${seed}: the moon is back`);
        }
    }
});

test('flight wonders, drawn: from the ninth book on a dolphin that leaps by night is kept as far from the words as it is large, and the flights before it leap where they did', async () => {
    const course = courseFrom(await template);
    for (const [seed, large] of [[7 * 2 ** 32, 2.4], [8 * 2 ** 32, 3.2]]) {
        const { kit, U } = studio(course, 'sea', seed, null);
        const asked = [];
        const way = { clearest: (places, at, from) => (asked.push(at(places[0], from)), places[0]) };
        const stage = { ...stageFor('sea', course, seed), wonders: [{ name: 'glow', beat: 12 }], moments: [] };
        const played = wonders(kit.scene, U, { ...kit, morning: morningFor('sea', seed, true), stage, seed, way });
        for (let beat = 13; beat < 24; beat += 0.25) played.update({ beat, dt: 0.1, camera: new THREE.PerspectiveCamera(), plane: new THREE.Object3D() });
        assert(asked.length > 5 && asked.every(({ tall, wide }) => tall === large && wide === large), `${seed}: ${asked.length} leaps, ${asked[0]?.tall} large`);
    }
});

test('flight wonders, drawn: from the eighth book on a balloon on its way past the words goes out like a wash, and the flights before it have theirs as they were', async () => {
    const course = courseFrom(await template);
    for (const seed of [1, numbered(0)]) {
        const { kit } = studio(course, 'valley', seed, null);
        balloons(kit.scene, kit.U, { ...kit, beat: 12 });
        const { material } = kit.scene.children.find((one) => one.material?.uniforms?.uAside);
        const fades = /vThere = 1\.0 - uBand\.w/.test(material.vertexShader) && /, vThere\);/.test(material.fragmentShader);
        assert(fades === kit.whole && material.transparent === kit.whole, `${seed}: ${fades ? 'fades' : 'stays'}`);
        assert(material.depthWrite, `${seed}: one in front hides one behind`);
    }
});

test('flight moments, drawn: from the eighth book on a phone finds the fox right of the plane and its rings all the while it runs, on dry ground or leaping a stream', async () => {
    const course = courseFrom(await template);
    for (let i = 0, from = numbered(0); i < 5; i++) {
        const seed = flightWith('fox', course, { from, world: 'valley', most: 20000 });
        from = seed + 1;
        const { kit, moment } = studio(course, 'valley', seed, 'fox');
        const made = (await MOMENTS.fox.draw())(kit);
        const [camera, plane] = [new THREE.PerspectiveCamera(75, 0.46, 0.1, 900), new THREE.Vector3()];
        for (let t = 0; t < 6; t += 0.1) {
            const now = moment.beat + t / kit.spb;
            plane.set(kit.lay.path(now), 3, -now * BEAT);
            camera.position.set(plane.x, 5, plane.z + 12);
            made.run(t, now, camera, plane, 0.1, 1);
            const spots = made.things.find((thing) => thing.geometry?.attributes.aSpot)?.geometry.attributes.aSpot;
            const [x, z] = [spots.getX(0), spots.getZ(0)];
            const eye = eyeAt({ lay: kit.lay, high: kit.high, BEAT }, now);
            const slope = (x - eye.x) / (eye.z - z) - eye.turn; // of the way it looks
            assert(slope > 0.1 && slope < 0.36, `flight ${seed} at ${t.toFixed(1)} s: ${slope.toFixed(3)} across`);
            assert(kit.lay.shore(x, -z / BEAT) > 0 || spots.getY(0) > kit.lay.water(-z / BEAT) + 0.2, `flight ${seed} at ${t.toFixed(1)} s: on dry ground, or over the stream in a leap`);
        }
    }
});

test('flight moments, drawn: from the eighth book on the other paper plane is a third larger, and flies against the sky however low you are', async () => {
    const course = courseFrom(await template);
    for (const from of [numbered(0), numbered(400)]) {
        const { kit, moment } = studio(course, 'valley', flightWith('companion', course, { from, world: 'valley', most: 20000 }), 'companion');
        const own = (whole) => { const made = kit.scene.children.length; return MOMENTS.companion.draw().then((draw) => ({ made: draw({ ...kit, whole, roll: dice(4) }), from: made })); };
        const [{ made }, { made: was }] = [await own(true), await own(false)];
        const [camera, plane] = [new THREE.PerspectiveCamera(75, 0.46, 0.1, 900), new THREE.Vector3()];
        for (let t = 0.5; t < kit.lasts - 3.5; t += 0.1) for (const one of [made, was]) {
            const now = moment.beat + t / kit.spb;
            plane.set(kit.lay.path(now), 0.5, -now * BEAT);
            camera.position.set(plane.x, 5, plane.z + 12);
            camera.updateMatrixWorld();
            one.run(t, now, camera, plane, 0.1);
        }
        const [{ position, scale }] = made.things;
        assert(Math.abs(scale.x / was.things[0].scale.x - 4 / 3) < 0.01, 'a third larger');
        assert((position.y - camera.position.y) / (camera.position.z - position.z) > 0.1, `over the hills: ${position.y.toFixed(1)}`);
        assert(position.x > plane.x + 2, 'on the right, where a phone has room');
    }
});

test('flight moments, drawn: from the eighth book on the starlings go over the words as one cloud, and are not parted by them', () => {
    const drawn = (whole) => { const scene = new THREE.Scene(); starlings(scene, {}, { phone: true, pixels: { value: 800 }, roll: dice(3), keep: (thing) => thing, whole }); return scene.children[0].material.vertexShader; };
    const [parted, over] = [/on \*= step\(0\.5, outOfWords\(gl_Position, aOwn\.w\)\)/, /gl_Position\.y \+= pastWords\(heart,/];
    assert(over.test(drawn(true)) && !parted.test(drawn(true)), 'all of it is moved by where its heart is');
    assert(parted.test(drawn(false)) && !over.test(drawn(false)), 'a flight kept from before is as it was');
});
