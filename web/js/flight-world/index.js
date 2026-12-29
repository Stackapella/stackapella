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
//   world.homeward(plane, camera, dawn, card)   the plane's last flight, home to the little house by the water; gives 1 once it has settled there
//   world.height(x, beat), world.floor(beat)      the ground, and the level of the land under the flight
//   world.paper(target, camera, wash, wet)    the material for the paper pass (its uRes, uScale and uAspect are the scene's to set), and
//   world.wash(target), world.wet(wash)       the two that paint its smaller sheets before it (paper.js)
//   world.flood(k)                 how far the paint has run over the first picture's sheet (paper.js), 0 to 1
//   world.pixels.value = height / (2 tan(fov / 2))   set when the picture's size changes
//   world.tier(n)                  how much is drawn: 0 everything, 1 half the grass and no shadows, spray or motes, 2 no grass or mist either;
//                                  `gently` while it's being looked at
//   world.dispose(but)             everything let go, `but` a Set of what's kept a while longer (the scene's brushes)
//
// `turns`: a screen that may be turned while it's flown, a phone's or a tablet's.
// `flightWorldSteps` is the same as a generator that stops for breath between pieces, so a phone can make a world behind the start card
// without freezing it (kite-watercolor.js): a new piece here wants a `yield` after it. `made` gathers what's to be disposed of, so a
// world given up half made is let go too.

import * as THREE from 'three';
import { brushUniforms, nightStrokes, nightWide, touches } from './brush.js';
import { bendsFrom, carriedOver, ribsOf } from './canyon.js';
import { liftOff, misting, stir } from './close.js';
import { bakery } from './bake.js';
import { building } from './build.js';
import { cloudSea, pressClouds, towers } from './clouds.js';
import { greatFalls } from './falls.js';
import { skimmed } from './skimmed.js';
import { ground, unrisen } from './land.js';
import { BEFORE, layOfTheLand } from './lay.js';
import { ledgesOf, ledgesShown, SHOWN } from './ledges.js';
import { landMap } from './life/landmap.js';
import { life } from './life/life.js';
import { listening } from './life/listen.js';
import { meadow } from './life/meadow.js';
import { nearEdge } from './near.js';
import { lightRig, lightUniforms } from './light.js';
import { mixNoise, noiseTexture, pigment } from './paint.js';
import { beside } from './passes.js';
import { paperPass, washPass, wetPass } from './paper.js';
import { LANDS, NATURE, seasoned } from './places.js';
import { lineLights } from './line-lights.js';
import { ALONE, northernLights } from './northern.js';
import { bookOf } from './books.js';
import { openingFor } from './opening.js';
import { greatRange } from './range.js';
import { awayPose, POSE as LIES, RESTS, wayHome } from './home.js';
import { landingOn, pointOf } from './landing.js';
import { AZIMUTH, GARDEN, gardenAt, morningFor } from './mornings.js';
import { skyDome } from './sky.js';
import { growth } from './trees.js';
import { fartherOf, SAME, wanderFor } from './wander.js';
import { mist, weather } from './weather.js';
import { wordsWay } from './words-way.js';
import { farewellFor } from './wonders/farewell.js';
import { wonders, wonderUniforms } from './wonders/index.js';
import { greatSkies, openTo, stageFor } from './wonders/moments.js';
import { scenery } from './scenery.js';
import { tideLevel } from './wonders/when.js';
import { dice, journeyFor, pictureSeed, seedOf, worldFor, worldsOf } from './worlds.js';

const GROWS = 1.3; // how much larger than it flew the plane is by full morning, where it has no house to land by
export const DAWN_SECONDS = 9; // from the first light to full morning
const SEEN = 84; // beats ahead that what's built is drawn from
const FIRST = [0.125, 0.33]; // where the first star stands: so far to the side of the way, so high
const MORNING = 60; // beats of land past the last note that live, for the sunrise

const ease = (t) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
};
const between = (a, b, x) => ease((x - a) / (b - a));

const LEAVES = 0.264; // of the dawn: when the plane is back for its landing, as it's out of the sky (northern.js, SOARS)
const SETTLES = 0.6; // of its way down: from here it turns to how it lies

/** `course.song`: `{ id, genre }`, for its world; `world` names one outright; `seed` is this flight's own number, for a land of its own (wander.js); left out, it's the song's, the same every time. `afar`, for a film: what you fly through is seen from the first; `lights`, for a film too: the northern lights over its night, whatever its number (northern.js); `red`: it goes down the Red Canyon wherever there's room for one, whatever its number; `arches`: with the rings in its ribs, which there aren't yet beside a friend; `ledges`: and the notes' ledges (ledges.js). */
export function* flightWorldSteps(scene, U, { renderer, course, song = course.song, seed: flight = null, world = worldFor(song, flight), phone = false, still = false, afar = false, lights = false, filmed = false, red = false, arches = true, rock = null, ledges = false, aspect = 16 / 9, turns = false, picture = null, opening: named = null, ending = null, BEAT, UNIT, made: disposables = [] }) {
    yield* mixNoise();
    const keep = (thing) => {
        disposables.push(thing);
        return thing;
    };
    const seed = flight === null || flight === undefined ? seedOf(song?.id) : flight; // whole, book and all: the dice take only its last 32 bits
    const dealt = flight === null || flight === undefined ? SAME : wanderFor(world, seed);
    const today = red ? { ...dealt, canyon: true, red: true } : dealt;
    const roll = dice(seed);
    const kind = worldsOf(flight)[world] ?? worldsOf(flight).valley;
    let nature = NATURE[world] ?? NATURE.valley;
    let pigments = { ...LANDS[kind.land], ...nature.pigments };
    if (today.season) ({ pigments, nature } = seasoned(pigments, nature, today.season));
    const snow = pigments.snow > 0.5;
    lightUniforms(U);
    brushUniforms(U);
    wonderUniforms(U, { ice: snow });
    U.uMoonDisc.value = Math.min(1.9, today.moon * (kind.moon?.[0] ?? 1));
    U.uMoonInk = { value: pigment(kind.moon?.[1] ?? 0xfaf5e0) };
    U.uStreaks.value = today.air?.streaks ?? 1;
    Object.assign(U, {
        uNoise: { value: keep(noiseTexture()) }, uPlane: { value: new THREE.Vector3(0, -1e3, 0) }, uLain: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uWing: { value: 1 }, uSpan: { value: new THREE.Vector4() }, uWall: { value: new THREE.Vector4() }, uGate: { value: new THREE.Vector4() },
        uLedges: { value: Array.from({ length: SHOWN }, () => new THREE.Vector3(-1, 0, 0)) }, // the notes' ledges there now: which, how far each is sung, how much of it there is (ledges.js)
        uThin: { value: 0 }, // 1 while a rib is thin, for its line to go with it (paper.js)
        uThinAt: { value: new THREE.Vector3() }, // and where along the way it stands, and the one beyond it, and how much of the paint is the nearer's
        uBand: { value: new THREE.Vector4() }, // where the words are, for what flies to keep out of (paint.js, `OUT_OF_WORDS`)
        uSeen: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // what no rib may hide: the plane, and the rings to come (build.js, `barely`)
        uBeside: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // and in the Light Tube the friends' planes, and a harmony's rings to come
        uLand: { value: null }, uLandAt: { value: new THREE.Vector4() }, uBrook: { value: null }, uBrookAt: { value: new THREE.Vector4() }, // life/landmap.js draws it, once all that reads it is made
        uTerrace: { value: nature.terrace ?? 0 }, uStrata: { value: nature.strata ?? 0 }, uSides: { value: kind.land === 'isle' ? 0 : nature.wall ?? 19 },
    });
    const pixels = { value: 1000 }; // how many pixels a unit is, a unit away
    const journey = journeyFor(world, course, seed, today.own ? fartherOf(world, flight) : null);
    const morning = morningFor(world, seed, today.own);
    const opening = openingFor({ seed: pictureSeed(world, seed), course, aspect, flip: morning.flip, name: named, among: kind.openings, sea: kind.land === 'isle', BEAT });
    const stage = stageFor(world, course, flight, { filmed }); // what happens on this flight, and when
    const { tube } = stage; // where the way goes through the Light Tube (tube-way.js), or null
    const garden = gardenAt(world, flight, ending) && !stage.dawn;
    if (garden) {
        Object.assign(morning, GARDEN);
        touches(U, { dice: dice(seed ^ 0x3e7), keep });
    }
    const lay = layOfTheLand({ course, journey, seed, nature, morning, opening, today, avoid: stage.avoid, herds: stage.herds, BEAT, UNIT });
    for (const pass of lay.passes) if (pass.red) Object.assign(pass, { ribs: arches ? ribsOf({ pass, course, noise: lay.noise, water: lay.water, large: aspect >= 1, rock: today.rock, asked: rock, BEAT }) : [], ledges: ledges ? ledgesOf({ pass, course }) : [] });
    const ribs = lay.passes.flatMap((pass) => pass.ribs ?? []);
    const shelves = ledges ? ledgesShown(lay.passes.flatMap((pass) => pass.ledges ?? []), course.secondsPerBeat) : null;
    const shelf = Array.from({ length: SHOWN }, () => ({ index: -1, sung: 0, on: 0 }));
    const listen = listening(U, { course, BEAT, before: BEFORE, after: MORNING, still, keep });
    const mood = kind.moods[Math.floor(roll() * kind.moods.length)];
    const hour = lightRig(U, { sky: kind.sky, from: kind.from ?? 0, hours: tube?.hours ?? kind.hours, mood: today.mood ?? mood, morning, air: today.air, deep: !!stage.lights });
    roll(); // kept, so a song's world stays as it was
    if (kind.stars) {
        // A night with no moon in it: the Milky Way leans over the valley from the side away from the sun, and the first star stands clear of it.
        const side = morning.dusk < 0 ? 1 : -1;
        U.uMoonlit.value = 0;
        U.uGalaxy.value.set(1, side);
        const star = new THREE.Vector3(side * FIRST[0], FIRST[1], -1).normalize();
        U.uFirst.value.set(star.x, star.y, star.z, 0);
        if (kind.strokes) {
            U.uGogh.value = kind.strokes;
            U.uSwell = U.uHeld;
            nightStrokes(U, { side, star: [Math.atan2(star.x, -star.z), Math.asin(star.y)], wide: nightWide(aspect), dice: dice(seed ^ 0x60c4), phone, keep });
        }
    }
    yield;

    const bake = bakery(renderer, keep);
    skyDome(scene, U, keep);
    const range = greatRange(scene, U, { bake, roll, pigments, phone, keep, ...nature, flip: morning.flip, skyline: today.skyline });
    U.uMoon.value.copy(range.moon());
    yield;
    towers(scene, U, { sheet: pressClouds(bake, U, phone), roll, keep, ...(today.air ? { many: today.air.towers[0], big: today.air.towers[1] } : {}) });
    const sea = lay.sea ? null : cloudSea(scene, U, { bake, phone, keep });
    yield;

    // What stands where, so nothing grows through a house or in a herd's way.
    const spots = new Map();
    const taken = (x, beat, r) => {
        for (let b = Math.floor((beat * BEAT - r) / 16); b <= Math.floor((beat * BEAT + r) / 16); b++) spots.set(b, [...(spots.get(b) ?? []), [x, beat * BEAT, r]]);
    };
    const clear = (x, beat, r, but = null) => (spots.get(Math.floor((beat * BEAT) / 16)) ?? []).some(([a, z, s]) => Math.hypot(a - x, z - beat * BEAT) < s + r && a !== but?.x);
    let eye = null; // the camera's z, once there's a picture
    const seen = { ...lay, height: (x, beat) => lay.height(x, beat) - (eye === null ? 0 : lay.walls(x, beat) * unrisen(-beat * BEAT, eye)) }; // what runs over the land goes by the ground as it's seen (`rises`, lay.js)
    const grow = growth(scene, U, { bake, lay, course, BEAT, UNIT, pigments, phone, keep, clear, forest: nature.forest, whole: !!bookOf(seed).whole });
    yield;
    // A phone or a tablet may be turned on the way: from the ninth book the place to come home to is made for it upright, which is in the picture on its side too.
    const held = bookOf(seed).ground && turns ? Math.min(aspect, 1 / aspect) : aspect;
    const works = building(scene, U, { pond: garden, wild: !!kind.wild, castle: !!nature.castle, prosper: world !== 'prairie', whole: !!bookOf(seed).whole, aspect: held, morning, today, lay, course, BEAT, UNIT, pigments, phone, afar, keep, taken, clear, grow });
    lay.all.forEach((leg) => {
        const [start, stop] = leg.phrase && leg.place !== 'dawn' ? leg.phrase : [leg.start, leg.stop];
        works.raise({ ...leg, start, stop }, dice(leg.seed), bookOf(seed).whole ? openTo(stage, { build: leg.build, start, stop }) : leg.build);
    });
    const home = works.settle();
    const point = bookOf(seed).ground && !home ? pointOf({ lay, course, aspect: held, turn: morning.az * 0.47, taken, clear, BEAT }) : null; // or a point of grass to land on
    const far = scenery(scene, U, { song, passes: lay.passes, aspect, beats: course.beats, snow, still, keep, away: bookOf(seed).whole ? greatSkies(stage) : [] }); // the song's own place, beyond the hills
    yield;
    const words = picture && bookOf(seed).whole ? wordsWay(course, picture, BEAT) : null;
    const alive = life(scene, U, { lay: seen, journey, opening, course, world, phone, still, afar, pixels, seed, BEAT, UNIT, keep, taken, clear, listen, snow, cross: home || stage.dawn ? null : morning.cross, homely: !!home, faces: morning.az * 0.47, today, busy: stage.busy, way: words }); // one thing comes home at a time
    yield;
    const wonder = wonders(scene, U, { world, course, lay: seen, morning, phone, still, pixels, roll: dice(seed ^ 0x77e1), keep, BEAT, UNIT, pigments, taken, clear, air: alive.air, stage, seed, range, bake, way: words, far, aspect });
    yield;
    yield* wonder.paints();
    const every = !!stage.lights && !stage.wonders.some(({ name }) => name === 'aurora'); // the winter has its own on most flights
    const waits = lights ? ALONE : stage.waits; // how much longer the night is, for them
    const north = lights || every || stage.moments.some(({ name }) => name === 'northern') ? northernLights(U, { course, bake, keep, still, phone, film: lights, every: every && !lights, aspect, seed }) : null;
    const lines = lineLights(scene, U, { course, bake, keep, still, phone, aspect, seed, north: !!north, quiet: farewellFor(song) === 'stars', snow });
    yield;
    const built = works.finish({ pixels });
    alive.settle(built);
    yield;
    // After the boats, the rocks in the river and the lily pads: the water is drawn to them (lay.js, `drawn`).
    const land = ground(scene, U, { lay, course, BEAT, pigments, phone, keep, opening });
    yield;
    landMap(U, { lay, course, BEAT, before: BEFORE, after: MORNING, phone, keep, opening });
    yield;
    const grass = meadow(scene, U, { pigments, world, phone, still, keep });
    for (const leg of lay.all) {
        const own = dice(leg.seed ^ 0x2f);
        grow.sow(leg, own);
        if (leg.numbers.fields > 0.5) grow.hedge(leg, own);
        yield;
    }
    grow.open(wonder.sights);
    const landing = landingOn({ lay, clear, grow, home, point, whole: !!bookOf(seed).whole, turn: morning.az * 0.47, pair: !arches, BEAT });
    yield* landing.uncover({ course, aspect: held });
    if (held !== aspect) yield* landing.uncover({ course, aspect });
    const trees = grow.build();
    yield;
    const falls = greatFalls(scene, U, { lay, course, roll, BEAT, keep });
    const lowest = ribs.find(({ over }) => over !== null);
    const dust = lowest ? skimmed(U, { scene, keep }) : null;
    const air = still ? null : weather(scene, U, { kind: kind.weather, phone, pixels, seed, keep });
    const fog = mist(scene, U, { lay, course, BEAT, after: MORNING, lifting: wonder.lifting, keep });

    const edge = nearEdge(scene, U, { opening, world, pigments, y0: lay.now(opening.rest.beat).floor + opening.stand, rise: lay.height(opening.rest.x, opening.rest.beat), BEAT, phone, still, keep });
    yield;

    const stirred = still || snow ? null : stir(alive.air, { lay, roll: dice(seed ^ 0x19b3) }); // ice lies still
    const misted = still || snow ? null : misting(alive.air, { lay, roll: dice(seed ^ 0x3ac7), BEAT });
    const lifted = still ? null : liftOff(alive.air, U, { roll: dice(seed ^ 0x51c7) });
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
        if (garden) U.uMonet.value = 0.45 * between(0.12, 0.4, dawn);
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
        // It's there from the first note if you look; it's the brightest thing in the sky by dusk, and the last to go in the morning.
        if (kind.stars) U.uFirst.value.w = dawn > 0 ? 1 - between(0.62, 0.9, dawn) : 0.5 + 0.5 * between(0.15, 0.6, Math.max(day.dusk, day.night));
        dawning = dawn;
        return day;
    }

    // When clouds lie in the valley: beyond the brink as you lift off, and they part as the land falls away under you, before the first
    // phrase is done; then low over the last water in the night, in banks by the time the stars are read, for the sun to light and open.
    const brinks = lay.lips.filter((lip) => !lip.up && lip.high - lip.low > 5); // a river's own little falls have none
    const night = course.beats - 2.5;
    const lake = lay.lake;
    const lying = morning.sea > 0 ? 0.42 + 0.16 * Math.min(1.1, morning.sea) : 0; // how much of it the night leaves: banks, never a sheet
    // A canyon's bend: the wall on the sun's own side is the one that comes across, so you come out from behind it into the light.
    const canyon = lay.passes.find((pass) => pass.kind === 'canyon');
    const bend = morning.dusk < 0 ? 9.5 : -9.5;
    if (canyon) U.uGorge.value.set(-(canyon.from + 1) * BEAT, -(canyon.to - 1) * BEAT, 0.72);
    const bendFrom = canyon ? bendsFrom({ course, BEAT }) : null;
    const LOW = 0.45; // the swell of it on the last water
    function clouding(beat, time) {
        let depth = -100;
        let whole = 0;
        let swell = 2.6;
        for (const lip of brinks) {
            if (beat < lip.beat - 16 || beat > lip.beat + 9) continue;
            // First they lie in banks over what's coming, up to the meadow's own edge; as you reach it they sink, and go one after another.
            const k = between(lip.beat - 5.5, lip.beat + 2.8, beat);
            whole = Math.min(lip === brinks[0] ? 1 : between(lip.beat - 16, lip.beat - 9, beat), 1 - between(0.3, 1, k)) * 0.6;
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
            whole = Math.max(whole, lying * k);
            // You're low over the lake now, so it's mist lying on the water, flat and thin: any deeper and it stands before you in mounds.
            swell = LOW;
            depth = lake - 1.7 + 2 * k;
        }
        if (dawning > 0) {
            whole = lying * (1 + 0.1 * between(0, 0.14, dawning) - 1.1 * between(0.44, 0.95, dawning));
            swell = LOW;
            depth = lake + 0.3 + 0.5 * between(0, 0.2, dawning) - 2.4 * between(0.44, 0.95, dawning);
        }
        if (north && beat > course.beats) whole *= 1 - 0.5 * U.uNorth.value.x; // it thins under the northern lights, so the lake is open to them
        U.uSea.value.set(depth, Math.max(0, whole), swell, still ? 0 : time * 0.0011);
    }
    const walls = lay.lips.filter((lip) => lip.up);

    function update({ beat, sung = beat, time, camera, plane = null, state = null, dt = 0, left = 1, sails = 0, seen: shown = [], friends = [], hold = null, brushed = 0, round = null, band = null, ring = 1 }) {
        eye = camera.position.z;
        words?.at(beat, dt);
        if (band) {
            camera.updateMatrixWorld();
            U.uBand.value.set(...band);
        } else U.uBand.value.w = 0;
        if (ribs.length || tube) U.uSeen.value.forEach((one, i) => (shown[i] ? one.set(...shown[i]) : one.set(0, 0, 0, 0)));
        if (tube) U.uBeside.value.forEach((one, i) => (friends[i] ? one.set(...friends[i]) : one.set(0, 0, 0, 0)));
        if (shelves) shelves.update({ beat, dt, hold }, shelf).forEach((one, i) => U.uLedges.value[i].set(one.index, -one.sung * BEAT, one.on));
        edge.update(left, plane);
        U.uShade.value.set(opening.eye.x, opening.eye.z, opening.away * (opening.frame.tall ? 0.72 : 0.8), 0.86 * (1 - ease(left * 1.6)));
        listen.update(state, dt);
        const floor = lay.now(beat + 9).floor;
        range.update(beat / course.beats);
        far?.update(beat, dt);
        if (sea) {
            clouding(beat, time);
            U.uSeaShown.value = ease((left - 0.3) / 0.6);
            sea.visible = U.uSea.value.y > 0.01 && U.uSeaShown.value > 0.01;
            grass.covered(wonder.tide !== null && U.uSea.value.y > 0.99);
        }
        if (canyon) {
            // It bends as you go down it, and straightens before the end, so what's beyond comes out from behind its wall. Nothing swings with reduced motion.
            const k = still ? 0 : ease((beat - canyon.from + 7) / 5) * (1 - ease((beat - canyon.to + 10.5) / 5.5));
            U.uBend.value.set(bend * k, bendFrom(beat, -plane?.z / BEAT || beat, camera.position.z));
        }
        // The wall ahead, for the water to mirror.
        const wall = walls.find((lip) => lip.beat > beat + 2);
        if (wall) U.uWall.value.set(wall.x, -wall.beat * BEAT, wall.high - wall.low, 1);
        else U.uWall.value.w = 0;
        U.uMistY.value = floor;
        if (plane) U.uPlane.value.copy(plane);
        if (plane) lifted?.({ plane, left, dt });
        // The shadow of what's overhead, on the ground and over the plane as it goes through.
        const gate = lay.passes.find((pass) => pass.half && pass.beat > beat - 9);
        if (gate && gate.beat < beat + SEEN) U.uGate.value.set(gate.x, -gate.beat * BEAT, gate.half, (1 - U.uNight.value) * between(12, 8, gate.beat - beat));
        else U.uGate.value.w = 0;
        U.uUnder.value = plane && gate ? Math.max(0, 1 - Math.abs(plane.z + gate.beat * BEAT + 0.6) / 4.2) * (1 - U.uNight.value * 0.6) : 0;
        for (const piece of land) show(piece, beat);
        for (const piece of trees) show(piece, beat);
        for (const piece of built.pieces) show(piece, beat);
        const thinAt = built.arch(camera.position.toArray(), plane ? plane.z : -beat * BEAT, shown);
        U.uThin.value = thinAt === null ? 0 : 1;
        if (thinAt) U.uThinAt.value.set(thinAt.near + 1, thinAt.far + 1, thinAt.k); // their faces, a little before their middles
        built.move(still ? 0 : time);
        const span = built.spans.find((s) => s[4] > beat - 3);
        if (span && span[4] < beat + SEEN) U.uSpan.value.fromArray(span);
        else U.uSpan.value.set(0, 0, 0, 0);
        U.uLain.value.forEach((lain) => (lain.w = !lain.z ? 0 : still ? 1 : Math.min(1, lain.w + dt * 0.7)));
        grass.update(camera, floor);
        wonder.update({ beat, dt, camera, plane });
        north?.({ beat, dt, dawn: dawning, camera, plane, sails });
        lines?.({ state, beat: sung, dt, camera, plane, night: U.uNight.value, tier, round, ring });
        if (today.air?.rain && wonder.bow === null) {
            // A shower goes over, out on the side away from the sun, and has rained itself out before the evening.
            const p = beat / course.beats;
            U.uRain.value = still ? 0.45 * (1 - U.uDusk.value) * (1 - U.uNight.value) : 0.8 * between(0.02, 0.14, p) * (1 - between(0.36, 0.5, p));
            U.uRainAt.value = (morning.dusk < 0 ? 1 : -1) * (still ? 0.2 : 0.14 + 0.34 * p);
        }
        alive.update({ beat, dt, camera, plane, grown, lands, full: tier < 1 });
        if (stirred && plane && state && dt && tier < 2) stirred({ beat, plane, dt, boost: state.boost ? 1 : 0 });
        if (misted && dt && tier < 2) misted({ beat, dt });
        if (dust) {
            dust.mesh.visible = beat < lowest.beat + 5;
            if (dt && dust.mesh.visible) dust.update({ plane, much: brushed, dt });
        }
        if (falls) falls.spray.visible = tier < 2 && !snow; // nothing smokes under a frozen fall
        if (air) air.visible = tier < (snow ? 2 : 1);
        if (fog) fog.visible = tier < 2 && U.uMist.value + U.uLift.value.y > 0.02;
        for (const mesh of built.lights) mesh.visible = tier < 2 && U.uNight.value + U.uDusk.value > 0.05;
        if (!paper) return;
        camera.updateMatrixWorld();
        paper.uniforms.uOut.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
        paper.uniforms.uEye.value.copy(camera.position);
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

    // The paper plane comes home with the light: in over the singer's shoulder, round over the water and down to the grass by its own little
    // house (home.js), where it settles. With no house it comes to the bank; over the sea there's only the light to fly to.
    const flown = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    let homeAt = 0;
    let grown = 0; // how many times its flying size it is by now, 0 till it comes: the birds come with it, and keep clear of its wings
    let lands = false; // it's coming down, and they fly on
    let comes = null;
    let rested = false; // it lies, or it's away into the light: the last of what moves
    let leans = 0; // how it lies on a bank's slope
    let place = null; // where that is once it's been asked, `{ to, search, from, aspect }`: from where the eye stood and on what shape of screen, and `to` undefined while it's looked for
    /** Goes on looking till it's found, or till `enough` says to leave the rest for another frame. */
    function placeFor(camera, enough = () => false) {
        if (!place || (!comes && place.aspect !== camera.aspect)) place = { to: undefined, search: landing.search(camera), from: camera.position.clone(), aspect: camera.aspect };
        while (place.to === undefined) {
            const { done, value } = place.search.next();
            if (done) {
                place.to = value && new THREE.Vector3(value.x, value.y, value.z);
                leans = value?.leans ?? 0;
                if (value) lie([{ ...value, size: landing.sight(camera.position, value).size }]);
            } else if (enough()) break;
        }
        return place.to;
    }
    /** Where it comes down, or lies: with the screen turned since, and that out of the picture or nowhere, another place that's in it. */
    function stillSeen(camera) {
        if (comes.aspect === camera.aspect) return comes.to;
        comes.aspect = camera.aspect;
        const eye = camera.position;
        const edge = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect - RESTS / 2;
        if (comes.to && Math.abs((comes.to.x - eye.x) / (eye.z - comes.to.z) - Math.tan(morning.az * 0.47)) < edge) return comes.to;
        place = null;
        return (comes.to = placeFor(camera));
    }
    /** The meadow makes room for the planes that will lie at `spots`, `{ x, z, size }` each (meadow.js): while it's night, before they come. From the eighth book. */
    function lie(spots) {
        if (bookOf(seed).whole) U.uLain.value.forEach((lain, i) => (spots[i] ? lain.set(spots[i].x, spots[i].z, spots[i].size, 0) : lain.set(0, 0, 0, 0)));
    }
    /** How many times its flying `size` it is at rest at `to`: far off it would be a speck, and it's what you came to see. */
    const mostAt = (to, { position: eye }, size) => (home ? 3.58 * Math.max(1, (eye.z - to.z) / 61) : (RESTS * Math.hypot(eye.z - to.z, eye.y - to.y)) / size);
    /** Where the plane will lie at the sunrise, `{ x, y, z, size, house }` (`house`: by its own, not on a bare bank), or null where nobody lands: asked ahead, every frame once the camera stands where it will stay, and undefined till it's known. `size` is its scale in the air. Moves nothing. */
    function rests(camera, size) {
        const until = performance.now() + 1;
        let looks = 24; // some browsers' clocks tell only whole milliseconds
        const to = comes ? stillSeen(camera) : placeFor(camera, () => --looks <= 0 || performance.now() >= until);
        return to && { x: to.x, y: to.y, z: to.z, size: (comes?.size ?? size) * mostAt(to, camera, comes?.size ?? size), house: !!home };
    }
    /** How far to one side of the view is just out of the picture, as a slope: a wide screen's edge is far off, and it would be there from one frame to the next. */
    const outside = (camera) => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect + 0.2;
    /** Gives how far it has settled, 0 in the air to 1 at rest. `card`: how much of the picture's width, from the left, is under one: it's never behind it. */
    function homeward(plane, camera, dawn, card = 0) {
        // Over the sea, or with no dry ground in the picture, on past the end into the light, and away: it never hangs there.
        if (dawn < 1) homeAt = U.uTime.value;
        comes ??= { to: placeFor(camera), aspect: camera.aspect, size: plane.scale.x, wing: U.uWing.value };
        if (stillSeen(camera)) return glideTo(comes.to, plane, camera, still ? 1 : (dawn - LEAVES) / 0.56, card);
        const past = still ? 0 : 0.5 * (1 - Math.exp(-(U.uTime.value - homeAt) * 0.16));
        const k = still ? 0.72 : (dawn - 0.4) / 0.6 + past;
        const goes = ease((past - 0.1) / 0.2);
        rested = still || goes >= 1;
        plane.visible = dawn > 0 && k > 0 && goes < 1;
        if (!plane.visible) return 0;
        const hand = morning.az < 0 ? 1 : -1; // in from the side away from the sun
        const side = card ? 1 : hand;
        const aside = Math.max(0.36, outside(camera) - 0.15 + 0.53 * Math.abs(morning.az));
        const along = (t, into) => {
            const e = 1 - (1 - t) ** 2;
            const reach = 11 + 14 * t + 34 * t * t;
            const across = morning.az + aside * Math.max(0, 1 - e) ** 1.4 * side - (0.06 * Math.sin(e * 3) + AZIMUTH) * hand;
            return into.set(across * reach, (0.13 - 0.3 * t + 0.21 * t * t) * reach, -reach).add(camera.position);
        };
        plane.position.copy(along(k, flown));
        grown = 1 + GROWS * ease(k); // or it was a speck before you'd had time to look; and then it's away into the light, and small
        plane.scale.setScalar(comes.size * grown * (1 - goes));
        along(k + 0.02, ahead).sub(flown).normalize();
        plane.rotation.set(...awayPose(k, ahead.x, ahead.z, still), 'YXZ');
        return 0;
    }
    /** In from the left, low over the lake with the sun on it, a turn toward the door, a flare, and a last little slide on the grass. */
    function glideTo(to, plane, camera, k, card) {
        plane.visible = k > 0;
        if (!plane.visible) return 0;
        const eye = camera.position;
        const yaw = morning.az * 0.47;
        const wide = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const free = yaw + (2 * card - 1 + 0.16) * wide * camera.aspect; // a wing's length clear of the card, as a slope
        const way = wayHome({ eye, to, yaw, wide, aspect: camera.aspect, card, free });
        const now = Math.min(1, Math.max(0, k));
        rested = now === 1;
        plane.position.copy(way(now, flown));
        way(now, ahead, 0.02).sub(flown);
        const landed = ease((now - SETTLES) / (1 - SETTLES));
        lands = now > 0.7;
        grown = 1 + (mostAt(to, camera, comes.size) - 1) * ease(now);
        plane.scale.setScalar(comes.size * grown);
        U.uWing.value = comes.wing * grown;
        if (ahead.lengthSq() > 1e-6) comes.turn = Math.atan2(-ahead.x, -ahead.z);
        const heading = (comes.turn ?? 0) * (1 - landed) + LIES[1] * landed;
        const flare = Math.sin(Math.min(1, Math.max(0, (now - 0.72) / 0.26)) * Math.PI);
        plane.position.y += flare * 0.35 + (still ? 0 : Math.sin(now * 17) * 0.12 * (1 - landed));
        const bank = 0.5 * Math.sin(Math.min(1, now * 1.25) * Math.PI * 1.5) * (1 - landed);
        plane.rotation.set(0.5 + 0.2 * flare + (LIES[0] - 0.5) * landed, heading, bank + (leans + LIES[2]) * landed + (still ? 0 : 0.05 * Math.sin(now * 23) * (1 - landed)), 'YXZ');
        return landed;
    }

    return {
        world, journey, opening, light, update, frame, homeward, rests, lie,
        /** How many seconds later than always the morning comes. */
        waits,
        /** Whether the plane is down, or gone where it had nowhere to land. */
        rested: () => rested,
        height: lay.height,
        /** The picture has another size, or the song another key (kite-watercolor.js): where the words are in it. */
        fits: (picture) => words?.fits(picture),
        /** How far from the water a place is, under 0 in it; and whether something stands within `r` of it, or, once `rests` or `homeward` has been asked, a tree before it. The point of grass is kept for the planes themselves. */
        shore: lay.shore,
        clear: (x, beat, r) => clear(x, beat, r, point) || (!!place && grow.between(place.from, x, lay.height(x, beat), -beat * BEAT, r)),
        /** Whether a plane `size` large at `x`, `y`, `z` would have a tree over it or a wall behind it, once `rests` has been asked (landing.js). */
        hidden: (at, size) => !!place && landing.hidden(place.from, at, size),
        floor: (beat) => lay.now(beat).floor,
        pixels,
        /** When a held note that ends a line was let go before its end, in seconds of the song; null when it wasn't (line-lights.js). */
        left: () => lines?.left() ?? null,
        finale: () => lines?.finale() ?? null, // a line's last note, held (line-lights.js)
        /** Where this flight's near clouds hang, for the scene to scatter them by. */
        scatter: today.scatter,
        /** What the land takes you through (passes.js), and whether a place is in one. */
        passes: lay.passes,
        ribbed: (beat) => (tube && beat > tube.from && beat < tube.gone) || ribs.some((rib) => beat > rib.beat - 26 && beat < rib.beat + 7),
        level: (beat) => tube?.steady(beat) ?? 0, // the picture doesn't lean in the Light Tube: walls all round that tip are what turns a stomach
        keel: lay.keel,
        carried: (beat) => (ribs.length ? carriedOver(ribs, beat, lay.water(beat)) : -Infinity), // over the Red Canyon's low rock
        /** What happens on this flight: `{ wonders, moments }` (wonders/moments.js). */
        stage,
        beside: (x, beat, r) => beside(lay.passes, x, beat, lay.path(beat), r),
        paper(target, camera, wash, wet) {
            paper = keep(paperPass(U, target, camera, wash, wet));
            paper.uniforms.uSheet.value.set(0, opening.sheet.seed, opening.sheet.style, still ? 1 : 0);
            return paper;
        },
        wash: (target) => keep(washPass(target)),
        wet: (wash) => keep(wetPass(wash)),
        /** How much of the first picture's sheet the paint has flooded, 0 to 1. */
        flood(k) {
            if (paper) paper.uniforms.uSheet.value.x = k;
        },
        /** Where the start's words stand, `[x, y, half their width, half their height]` on the sheet, y up from its foot (or null), and how much they're made room for, 0 to 1. */
        words(k, title, foot) {
            if (!paper) return false;
            const { uWords, uTitle, uFoot } = paper.uniforms;
            uWords.value = k;
            if (title !== undefined) uTitle.value.set(...(title ?? [0, 0, 0, 0]));
            if (foot !== undefined) uFoot.value.set(...(foot ?? [0, 0, 0, 0]));
            return true;
        },
        /** How far the first picture has washed in on the bare page, 0 to 1, over `under` ({ texture, amount }), its light underpainting. */
        laid(k, under = null) {
            if (!paper) return;
            const { uLaid, tUnder } = paper.uniforms;
            uLaid.value.x = k;
            if (under) {
                tUnder.value = keep(under.texture);
                uLaid.value.y = under.amount;
            }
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
