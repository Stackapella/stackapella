// The world a flight crosses (docs/fly-worlds-plan.md): the sky and its hours, the mountains, the land and its water, what grows, lives
// and stands on it, the weather, the paper it's painted on, and the sunrise at the end. The scene (kite-watercolor.js) keeps the
// plane, the rings, the camera and the clouds it flies among; this is everything behind them. Loaded only by the game.
//
//   const world = flightWorld(scene, U, { renderer, course, phone, still, BEAT, UNIT });
//
// U: the scene's uniforms, shared by every material; the world adds its own to it and sets the hour's in them.
//   world.light(p, dawn)           the hour at the song's progress p (0 to 1), or the dawn after it; returns { night, dusk, height, sun, ... }
//   world.update({ beat, time, dt, camera, plane, state })   each frame, once the camera is placed; `state` the flight's, so the
//                                  land can listen for each ring caught (life/listen.js)
//   world.frame(camera, dawn)      after the last note, once the stars have been read: turns the camera from the sky down to the
//                                  sunrise as `dawn` goes from 0 to 1, over DAWN_SECONDS. The view must keep drawing till then.
//   world.homeward(plane, camera, dawn)   the plane's last flight, down the water toward the sun
//   world.height(x, beat), world.floor(beat)      the ground, and the level of the land under the flight
//   world.paper(target, camera)    the material for the paper pass (its uRes, uScale and uAspect are the scene's to set)
//   world.pixels.value = height / (2 tan(fov / 2))   set when the picture's size changes
//   world.tier(n)                  how much is drawn: 0 everything, 1 half the grass and no shadows, spray or motes, 2 no grass or mist either;
//                                  `gently` while it's being looked at
//   world.dispose(but)             everything let go, `but` a Set of what's kept a while longer (the scene's brushes)
//
// `flightWorldSteps` is the same as a generator that stops for breath between pieces, so a phone can make a world behind the start card
// without freezing it (kite-watercolor.js): a new piece here wants a `yield` after it. `made` gathers what's to be disposed of, so a
// world given up half made is let go too.

import * as THREE from 'three';
import { bakery } from './bake.js';
import { building } from './build.js';
import { cloudSea, pressClouds, towers } from './clouds.js';
import { greatFalls } from './falls.js';
import { ground } from './land.js';
import { BEFORE, layOfTheLand } from './lay.js';
import { landMap } from './life/landmap.js';
import { life } from './life/life.js';
import { listening } from './life/listen.js';
import { meadow } from './life/meadow.js';
import { lightRig, lightUniforms } from './light.js';
import { mixNoise, noiseTexture } from './paint.js';
import { paperPass } from './paper.js';
import { LANDS, NATURE } from './places.js';
import { greatRange } from './range.js';
import { AZIMUTH, morningFor } from './mornings.js';
import { skyDome } from './sky.js';
import { growth } from './trees.js';
import { mist, weather } from './weather.js';
import { wonders, wonderUniforms } from './wonders/index.js';
import { tideLevel } from './wonders/when.js';
import { dice, journeyFor, seedOf, worldFor, WORLDS } from './worlds.js';

export const DAWN_SECONDS = 9; // from the first light to full morning
const SEEN = 84; // beats ahead that what's built is drawn from
const MORNING = 60; // beats of land past the last note that live, for the sunrise

const ease = (t) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
};
const between = (a, b, x) => ease((x - a) / (b - a));

/** `course.song`: `{ id, genre }`, for its world; `world` and `seed` name one outright. */
export function* flightWorldSteps(scene, U, { renderer, course, song = course.song, world = worldFor(song), seed = seedOf(song?.id), phone = false, still = false, BEAT, UNIT, made: disposables = [] }) {
    yield* mixNoise();
    const keep = (thing) => {
        disposables.push(thing);
        return thing;
    };
    const roll = dice(seed);
    const kind = WORLDS[world] ?? WORLDS.valley;
    const nature = NATURE[world] ?? NATURE.valley;
    const pigments = { ...LANDS[kind.land], ...nature.pigments };
    const snow = pigments.snow > 0.5;
    lightUniforms(U);
    wonderUniforms(U, { ice: snow });
    Object.assign(U, {
        uNoise: { value: keep(noiseTexture()) }, uPlane: { value: new THREE.Vector3(0, -1e3, 0) }, uSpan: { value: new THREE.Vector4() }, uWall: { value: new THREE.Vector4() },
        uTerrace: { value: nature.terrace ?? 0 }, uStrata: { value: nature.strata ?? 0 }, uSides: { value: kind.land === 'isle' ? 0 : nature.wall ?? 19 },
    });
    const pixels = { value: 1000 }; // how many pixels a unit is, a unit away
    const journey = journeyFor(world, course, seed);
    const morning = morningFor(world, seed);
    const lay = layOfTheLand({ course, journey, seed, nature, morning, BEAT, UNIT });
    const listen = listening(U, { course, BEAT, before: BEFORE, after: MORNING, still, keep });
    const hour = lightRig(U, { sky: kind.sky, from: kind.from ?? 0, mood: kind.moods[Math.floor(roll() * kind.moods.length)], morning });
    roll(); // kept, so a song's world stays as it was
    yield;

    const bake = bakery(renderer, keep);
    skyDome(scene, U, keep);
    const range = greatRange(scene, U, { bake, roll, pigments, phone, keep, ...nature, flip: morning.flip });
    U.uMoon.value.copy(range.moon());
    yield;
    towers(scene, U, { sheet: pressClouds(bake, U, phone), roll, keep });
    const sea = lay.sea ? null : cloudSea(scene, U, { bake, phone, keep });
    yield;

    // What stands where, so nothing grows through a house or in a herd's way.
    const spots = new Map();
    const taken = (x, beat, r) => {
        for (let b = Math.floor((beat * BEAT - r) / 16); b <= Math.floor((beat * BEAT + r) / 16); b++) spots.set(b, [...(spots.get(b) ?? []), [x, beat * BEAT, r]]);
    };
    const clear = (x, beat, r) => (spots.get(Math.floor((beat * BEAT) / 16)) ?? []).some(([a, z, s]) => Math.hypot(a - x, z - beat * BEAT) < s + r);
    const grow = growth(scene, U, { bake, lay, course, BEAT, UNIT, pigments, phone, keep, clear, forest: nature.forest });
    yield;
    const works = building(scene, U, { wild: !!kind.wild, castle: !!nature.castle, morning, lay, course, BEAT, UNIT, pigments, keep, taken, clear, grow });
    lay.all.forEach((leg) => {
        const [start, stop] = leg.phrase && leg.place !== 'dawn' ? leg.phrase : [leg.start, leg.stop];
        if (leg.build) works.raise({ ...leg, start, stop }, dice(leg.seed), leg.build);
    });
    yield;
    const alive = life(scene, U, { lay, journey, course, world, phone, still, pixels, seed, BEAT, UNIT, keep, taken, clear, listen, snow, cross: morning.cross });
    yield;
    const wonder = wonders(scene, U, { world, course, lay, morning, phone, still, pixels, roll: dice(seed ^ 0x77e1), keep, BEAT, UNIT, pigments, taken, air: alive.air });
    yield;
    const land = ground(scene, U, { lay, course, BEAT, pigments, phone, keep });
    yield;
    const built = works.finish({ pixels });
    alive.settle(built);
    yield;
    landMap(U, { lay, course, BEAT, before: BEFORE, after: MORNING, phone, keep });
    yield;
    const grass = meadow(scene, U, { pigments, world, phone, still, keep });
    for (const leg of lay.all) {
        const own = dice(leg.seed ^ 0x2f);
        grow.sow(leg, own);
        if (leg.numbers.fields > 0.5) grow.hedge(leg, own);
        yield;
    }
    const trees = grow.build();
    yield;
    const falls = greatFalls(scene, U, { lay, roll, BEAT, keep });
    const air = still ? null : weather(scene, U, { kind: kind.weather, phone, pixels, seed, keep });
    const fog = mist(scene, U, { lay, course, BEAT, after: MORNING, keep });

    let tier = 0;
    let paper = null;
    const sunAt = new THREE.Vector3();
    const way = new THREE.Vector3();
    const level = new THREE.Quaternion();
    const from = new THREE.Quaternion();
    const turn = new THREE.Matrix4();
    const up = new THREE.Vector3(0, 1, 0);
    const origin = new THREE.Vector3();

    const show = (piece, beat) => {
        const on = piece.to > beat - 5 && piece.from < beat + (piece.seen ?? SEEN);
        piece.mesh.visible = on;
        if (piece.shadow) piece.shadow.visible = on && tier < 1 && piece.from < beat + (piece.shade ?? SEEN);
    };

    let day = null;
    let dawning = 0;
    function light(p, dawn = 0) {
        const brink = range.brink(dawn > 0 ? morning.az : morning.dusk);
        day = hour(p, dawn, brink);
        U.uDisc.value = dawn > 0.1 ? morning.disc : 1;
        U.uHalo.value = dawn > 0 ? morning.halo * between(0.5, 0.85, dawn) : 0;
        // The sun's own height, without the hills it's measured from.
        const above = day.height - brink * (day.height < 0.45 ? 1 : 0);
        U.uLow1.value = 1 - between(0.16, 0.42, above);
        // The line of light climbs the mountains as the sun goes, and comes down them as it returns.
        U.uGlowline.value = above > 0.11 ? -1 : -1 + 5.2 * (1 - between(-0.06, 0.11, above));
        U.uRangeAir.value = 15 - 4 * day.dusk - day.night;
        U.uGrade.value = 1 - 0.5 * day.night;
        U.uCloudShadow.value = 0.55 * (1 - day.night) * (1 - 0.65 * day.dusk);
        dawning = dawn;
        return day;
    }

    // When clouds lie in the valley: beyond the brink as you lift off, and they part as the land falls away under you, before the first
    // phrase is done; then low over the last water in the night, whole by the time the stars are read, for the sun to light and open.
    const brinks = lay.lips.filter((lip) => !lip.up);
    const night = course.beats - 2.5;
    const lake = lay.dawn.numbers.ground;
    function clouding(beat, time) {
        let depth = -100;
        let whole = 0;
        for (const lip of brinks) {
            if (beat < lip.beat - 16 || beat > lip.beat + 9) continue;
            // First they hide what's coming, up to the meadow's own edge; as you reach it they sink and open.
            const k = between(lip.beat - 5.5, lip.beat + 2.8, beat);
            whole = Math.min(lip === brinks[0] ? 1 : between(lip.beat - 16, lip.beat - 9, beat), 1 - between(0.2, 0.96, k)) * 0.96;
            depth = lip.high - 4.6 - 13 * k;
        }
        const ebb = Math.min((wonder.tide ?? 0) + Math.max(8, 17 / course.secondsPerBeat), night - 7);
        if (wonder.tide !== null && beat > wonder.tide - 5 && beat < ebb + 7) {
            // Pouring in between the hills, up to just under the way, holding as the sun goes down on it, and gone before the night's own.
            const k = between(wonder.tide - 4, wonder.tide + 3, beat) * (1 - between(ebb, ebb + 7, beat));
            whole = Math.max(whole, 1.02 * k);
            depth = tideLevel(lay, beat, k);
        }
        if (beat > night) {
            const k = between(night, course.beats + 1, beat);
            whole = Math.max(whole, 0.86 * k * morning.sea);
            depth = lake - 2 + 5.4 * k;
        }
        if (dawning > 0) {
            whole = (0.86 + 0.08 * between(0, 0.14, dawning) - 0.94 * between(0.44, 0.9, dawning)) * morning.sea;
            depth = lake + 3.4 + 3 * between(0, 0.2, dawning) - 6 * between(0.44, 0.95, dawning);
        }
        U.uSea.value.set(depth, Math.max(0, whole), 2.6, still ? 0 : time * 0.0011);
    }
    const walls = lay.lips.filter((lip) => lip.up);

    function update({ beat, time, camera, plane = null, state = null, dt = 0 }) {
        listen.update(state, dt);
        const floor = lay.now(beat + 9).floor;
        range.update(beat / course.beats);
        if (sea) {
            clouding(beat, time);
            sea.visible = U.uSea.value.y > 0.01;
            grass.covered(wonder.tide !== null && U.uSea.value.y > 0.99);
        }
        // The wall ahead, for the water to mirror.
        const wall = walls.find((lip) => lip.beat > beat + 2);
        if (wall) U.uWall.value.set(wall.x, -wall.beat * BEAT, wall.high - wall.low, 1);
        else U.uWall.value.w = 0;
        U.uMistY.value = floor;
        if (plane) U.uPlane.value.copy(plane);
        for (const piece of land) show(piece, beat);
        for (const piece of trees) show(piece, beat);
        for (const piece of built.pieces) show(piece, beat);
        built.move(still ? 0 : time);
        const span = built.spans.find((s) => s[4] > beat - 3);
        if (span && span[4] < beat + SEEN) U.uSpan.value.fromArray(span);
        else U.uSpan.value.set(0, 0, 0, 0);
        grass.update(camera, floor);
        wonder.update({ beat, dt, camera, plane });
        alive.update({ beat, dt, plane, dawn: U.uDawn.value, full: tier < 1 });
        if (falls) falls.spray.visible = tier < 2 && !snow; // nothing smokes under a frozen fall
        if (air) air.visible = tier < (snow ? 2 : 1);
        if (fog) fog.visible = tier < 2 && U.uMist.value > 0.02;
        for (const mesh of built.lights) mesh.visible = tier < 2 && U.uNight.value + U.uDusk.value > 0.05;
        if (!paper) return;
        camera.updateMatrixWorld();
        sunAt.copy(U.uSun.value).multiplyScalar(500).add(camera.position).project(camera);
        camera.getWorldDirection(way);
        paper.uniforms.uSunScreen.value.set(sunAt.x * 0.5 + 0.5, sunAt.y * 0.5 + 0.5);
        paper.uniforms.uSunFacing.value = Math.max(0, way.dot(U.uSun.value)) * U.uSunUp.value;
    }

    // The camera comes down from the stars to the valley as the light does (at once, with reduced motion). The horizon ends a third
    // of the way down, so the sun, the hills and the water's light stand clear of the end card.
    function frame(camera, dawn) {
        const k = still ? (dawn > 0 ? 1 : 0) : ease(dawn / 0.56);
        if (k > 0) {
            const horizon = camera.aspect < 1 ? 0.35 : 0.4;
            const drop = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (1 - 2 * horizon);
            way.set(morning.az * 0.47, -drop, -1).normalize();
            level.setFromRotationMatrix(turn.lookAt(origin, way, up));
            from.copy(camera.quaternion);
            camera.quaternion.slerpQuaternions(from, level, k);
        }
    }

    // The paper plane comes home with the light: in over the singer's shoulder, down along the water and away to the sun.
    const flown = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    function homeward(plane, camera, dawn) {
        const k = still ? 0.72 : (dawn - 0.4) / 0.6;
        plane.visible = dawn > 0 && k > 0;
        if (!plane.visible) return;
        const hand = morning.az < 0 ? 1 : -1; // in from the side away from the sun
        const along = (t, into) => {
            const e = 1 - (1 - t) ** 2;
            const reach = 11 + 14 * t + 34 * t * t;
            const across = morning.az + (0.36 * (1 - e) ** 1.4 - 0.06 * Math.sin(e * 3) - AZIMUTH) * hand;
            return into.set(across * reach, (0.13 - 0.3 * t + 0.21 * t * t) * reach, -reach).add(camera.position);
        };
        plane.position.copy(along(k, flown));
        along(Math.min(1.05, k + 0.02), ahead).sub(flown).normalize();
        // Tipped a little toward us, so the light falls across its wings.
        plane.rotation.set(-0.5, Math.atan2(-ahead.x, -ahead.z) * 0.8, 0.75 * (1 - k) + (still ? 0 : Math.sin(k * 21) * 0.06), 'YXZ');
    }

    return {
        world, journey, light, update, frame, homeward,
        height: lay.height,
        floor: (beat) => lay.now(beat).floor,
        pixels,
        paper(target, camera) {
            paper = keep(paperPass(U, target, camera));
            return paper;
        },
        tier(n, gently = false) {
            tier = n;
            grass.tier(n, gently);
        },
        dispose(but = null) {
            for (const thing of disposables) if (!but?.has(thing)) thing.dispose();
        },
    };
}

/** The whole world at once. */
export function flightWorld(...given) {
    const steps = flightWorldSteps(...given);
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
}
