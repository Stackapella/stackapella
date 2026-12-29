// Each world's own wonder, set going (docs/fly-worlds-plan.md; which and when: when.js). `wonderUniforms(U)` first, for the sky, the ground
// and the water, which carry out the ones that are light and color alone; then `wonders(...)`, whose `update` runs them all from
// the seconds since each began. Nothing here stands between the plane and its next ring, and nothing is a person.

import * as THREE from 'three';
import { heightsOf } from '../../flight-frame.js';
import { RUN, strideOf } from '../life/beasts.js';
import { clamp, ease } from '../life/rig.js';
import { DROP, RIPPLE, SMOKE } from '../life/spray.js';
import { sunBehind } from '../light.js';
import { pigment } from '../paint.js';
import { butterflies, fireflies, petals, starlings } from './flocks.js';
import { bisonOf, dolphinOf } from './herds.js';
import { fireworks, meteors } from './lights.js';
import { balloons, tallShip } from './made.js';
import { bookOf } from '../books.js';
import { dice, seedOf, WORLDS } from '../worlds.js';
import { BURSTS } from './farewell.js';
import { drawingOf } from './moments.js';

const ROOST = 21; // seconds till the last of the starlings are down in the trees

/** `uIce` the water is frozen; `uStarry` the stars lie in it; `uSeaGlow` it lights where it breaks; `uRafts` petals on it; `uLupin` how far the blue has run, where from, and how much; `uRain` a shower far off, `uBow` its rainbow and `uFlicker` the lightning in it; `uLift` the river's mist getting up (weather.js): the seconds since it began, and how much of it has gathered; `uHearth` how many of the castle's windows are lit; `uFlash` light thrown on the sky low down; `uBurst` the brightest fireworks now, for the water: where (x, z) and how bright, `uBurstInk` their colors; `uMoonDisc` the moon's size. */
export function wonderUniforms(U, { ice = false } = {}) {
    for (const name of ['uStarry', 'uSeaGlow', 'uRafts', 'uRain', 'uBow', 'uFlicker', 'uHearth']) U[name] ??= { value: 0 };
    U.uLift = { value: new THREE.Vector2(-100, 0) };
    U.uIce = { value: ice ? 1 : 0 };
    U.uMoonDisc = { value: 1 };
    U.uLupin = { value: new THREE.Vector4(-1, 0, 0, 0) };
    U.uFlash = { value: new THREE.Color(0, 0, 0) };
    U.uBurst = { value: Array.from({ length: BURSTS }, () => new THREE.Vector4()) };
    U.uBurstInk = { value: Array.from({ length: BURSTS }, () => new THREE.Color(0, 0, 0)) };
    U.uRainAt = { value: 0.3 };
}

/** How far beside the way on `side` there's land a herd can run on, all of twelve units of it dry and clear of an arch's rock (they go round the back of that), from beat `from` to `to`: `(beat)`, an easy line, never less than there has to be. */
export function dryLand(lay, side, from, to) {
    const n = Math.ceil((to - from) * 2) + 1;
    const least = Array(n).fill(4);
    const round = (list, i) => list.slice(Math.max(0, i - 5), i + 6);
    let soft = least;
    // Out to the first such land everywhere, then one easy line no nearer than that; and where the line now meets something further out, round that too.
    for (let again = 0, moved = true; moved && again < 6; again++) {
        moved = false;
        least.forEach((_, i) => {
            const b = from + i / 2;
            let off = soft[i];
            for (let more = 0; more <= 12 && off < 60; more += 1) {
                const x = lay.path(b) + side * (off + more);
                if (lay.shore(x, b) < 1 || lay.stone(x, b, 1.2)) { off += more + 1; more = -1; moved = true; }
            }
            least[i] = Math.max(least[i], off === soft[i] ? 4 : off);
        });
        const most = least.map((_, i) => Math.max(...round(least, i)));
        soft = most.map((_, i) => { const near = round(most, i); return near.reduce((sum, x) => sum + x, 0) / near.length; });
    }
    return (b) => { const f = Math.max(0, Math.min(n - 1.001, (b - from) * 2)); const k = Math.floor(f); return soft[k] + (soft[k + 1] - soft[k]) * (f - k); };
}

/** How much further out than `ground` a herd is at each beat: it runs in long bends, so you see its flanks and not only a row of backs, as wide as the land is dry for. */
export function sweepOf(lay, side, ground, beat) {
    const bend = (wide) => (b) => wide * (0.5 - 0.5 * Math.cos(((b - beat) * Math.PI * 2) / 19));
    const fits = (wide) => {
        for (let b = beat - 4; b < beat + 60; b += 0.7) for (const across of [1, 6.5, 12]) {
            const x = lay.path(b) + side * (ground(b) + bend(wide)(b) + across);
            if (lay.shore(x, b) < 0.5 || lay.stone(x, b, 1.2)) return false;
        }
        return true;
    };
    return bend([10, 8, 6, 4, 2.5].find(fits) ?? 0);
}

/** The valley's own: mist gathers on the river while the tune climbs, and on the note it lets go of the water and gets up, gold, from under the plane to far ahead (weather.js draws it). */
export const lifting = (U, still) => ({
    early: 7,
    run(t) {
        const light = (1 - U.uNight.value) * (U.uDawn.value > 0 ? 0 : 1);
        U.uLift.value.set(still ? 2.6 : t, light * ease((t + 6) / 5) * (1 - ease((t - 8) / 3)));
        U.uRays.value = Math.max(U.uRays.value, 0.5 * light * ease((t - 0.4) / 3) * (1 - ease((t - 7) / 4)));
    },
});

export function wonders(scene, U, { world, course, lay, morning, phone, still, pixels, roll, keep, BEAT, UNIT, pigments, taken, clear: open, air, stage, seed, range, bake, way = null, far = null, aspect = 1 }) {
    const clear = (x, beat, r) => open(x, beat, r) || lay.rises(x, beat, r);
    const spb = course.secondsPerBeat;
    const whole = !!bookOf(seed).whole;
    const { leaps: LEAPS = 2.4 } = bookOf(seed); // how large a dolphin is by night, for the words
    const pace = BEAT / spb; // units a second the flight goes
    const high = heightsOf(course)(course.high);
    const list = [];
    const mid = new THREE.Vector3();
    const sunSide = morning.dusk < 0 ? -1 : 1;

    /** Seconds since the last note, for a wonder `t` seconds after its own, on `beat`. */
    const sinceSung = (t, beat) => Math.max(0, t - (course.beats - beat) * spb);
    /** How much of one is there that has another place at the sunrise: it goes as the rings go up, while everyone's looking at the sky, and comes with the light. It never jumps, nor crosses over. */
    const thereAt = (t, beat) => (U.uDawn.value > 0 ? ease(U.uDawn.value / 0.35) : 1 - ease((sinceSung(t, beat) - 0.6) / 2.6));

    const MAKE = {
        aurora: () => ({ run(t) { U.uAurora.value = still ? 1 : ease(t / 5.5); } }),
        lupins: (beat) => ({ run(t) { U.uLupin.value.set(still ? 1e4 : 6 + 26 * t + 5 * t * t, -beat * BEAT, ease(t / 0.8), 0); } }),
        fireflies(beat) {
            const made = fireflies(scene, U, { phone, pixels, roll, keep, lay, beat, course, BEAT, UNIT });
            return {
                run(t, now) {
                    const on = U.uDawn.value < 0.4;
                    made.beats.value = now;
                    for (const c of [made.air, made.water]) if (c) { c.points.visible = on; c.u.uT.value = still ? 60 : t; }
                    U.uStarry.value = ease(t / 6) * (1 - ease((U.uDawn.value - 0.1) / 0.25));
                },
            };
        },
        starlings(beat) {
            const made = starlings(scene, U, { phone, pixels, roll, keep, whole });
            const left = (course.beats - beat) * spb; // of the song: in a short one they go to roost sooner, never before the fireworks
            const hurry = Math.max(0, ROOST - left);
            made.u.uSide.value = -sunSide;
            return {
                run(at, now, camera) {
                    const t = at + hurry * ease((at - left + 7) / 7);
                    made.points.visible = t < ROOST;
                    if (!made.points.visible) return;
                    made.u.uT.value = still ? 9 : t;
                    // Low in the sky ahead, going slowly across the sun.
                    mid.set(camera.position.x + (still ? 0 : Math.sin(t * 0.16 - 0.8) * -sunSide * (phone ? 5 : 17)) + lay.path(now + 10) - lay.path(now), camera.position.y + 4.6 + (still ? 0 : 1.6 * Math.sin(t * 0.29)), camera.position.z - 74);
                    made.u.uCentre.value.copy(mid);
                },
            };
        },
        butterflies(beat) {
            const made = butterflies(scene, U, { phone, pixels, roll, keep, lay, beat, BEAT });
            made.u.uPace.value = pace;
            return { early: 6, run(t) { made.points.visible = t < 21; made.u.uT.value = still ? 3 : t; } };
        },
        petals() {
            const made = petals(scene, U, { phone, pixels, roll, keep, pigments });
            return {
                run(t, now, camera, plane) {
                    made.points.visible = t < 16.5 && !still;
                    made.u.uT.value = t;
                    if (plane) made.u.uCentre.value.set(lay.path(now + 6), high * 0.5, plane.z + 2);
                    U.uRafts.value = ease((t - 2) / 7); // and it lies on the water ever after
                },
            };
        },
        meteors() {
            const made = meteors(scene, U, { phone, roll, keep, still });
            // On a moonless night the stars fall by themselves.
            if (WORLDS[world].moonless) return { run(t) { made.mesh.visible = t > 0 && !still && t < 24; made.u.uT.value = t; } };
            const home = U.uMoon.value.clone();
            home.x = Math.max(-0.12, Math.min(0.12, home.x)); // all of it in a phone's picture
            U.uMoonDisc.value = 2;
            return {
                early: 40,
                run(t) {
                    // The great moon comes up out of the hills first.
                    const up = still ? 1 : ease((t + 16) / 13);
                    U.uMoon.value.set(home.x, home.y - 0.2 * (1 - up), home.z).normalize();
                    made.mesh.visible = t > 0 && !still && t < 24;
                    made.u.uT.value = t;
                },
            };
        },
        fireworks(beat) {
            const made = fireworks(scene, U, { phone, pixels, roll, keep, lay, course, beat, BEAT });
            return {
                early: 1.2,
                run(t) {
                    const on = t < made.ends && !still;
                    made.points.visible = on;
                    made.u.uT.value = t;
                    if (on) made.flash(t, U.uFlash.value);
                    else U.uFlash.value.setScalar(0);
                },
            };
        },
        balloons(beat) {
            const made = balloons(scene, U, { phone, roll, keep, lay, course, beat, BEAT, UNIT, taken, whole });
            // They go up again as night falls, lit from inside, and are still up there when the sun comes.
            const again = Math.max(beat + 42, 0.75 * course.beats);
            const on = (again - beat) * BEAT;
            const across = lay.path(again + 20) - lay.path(beat + 20);
            const last = course.beats + 1;
            return {
                early: 4,
                run(t, now) {
                    const twice = now >= again;
                    made.mesh.visible = twice || now < beat + 41;
                    made.mesh.position.set(twice ? across : 0, 0, twice ? -on : 0);
                    made.u.uT.value = still ? 60 : twice ? t - (again - beat) * spb + 2.6 : t;
                    const over = now >= last ? t - (last - beat) * spb : 0; // seconds since the last note
                    made.u.uBeat.value = now + over / spb;
                    made.u.uAside.value = ease(over / 2) * (1 - ease((U.uDawn.value - 0.2) / 0.3));
                },
            };
        },
        castle: (beat) => ({ run(t) { U.uHearth.value = still ? 1 : clamp(t / Math.max(4, (course.beats - beat) * spb)); } }), // build.js raises it
        halo: () => ({ early: 60, run(t) { U.uHalo.value = Math.max(U.uHalo.value, (still ? 0.7 : 0.8 * ease((t + 9) / 7) * (1 - ease((t - 9) / 8))) * (1 - U.uDusk.value) * (1 - U.uNight.value)); } }),
        lifting: () => lifting(U, still),
        tide: (beat) => ({ beat, run() {} }), // index.js pours it, with the rest of the low cloud
        northern: () => null, // index.js lights them, with the sky and the water
        rainbow: () => ({
            early: 60,
            run(t, now) {
                // A shower stands ahead as the song opens, comes across and goes; then the light gets under it.
                const away = !whole ? 0 : still ? 1 - Math.max(U.uDusk.value, U.uNight.value, U.uDawn.value) : ease((t + 3) / 3) * (1 - ease((t - 11.5) / 3)); // before the bow, and till it's gone
                if (away > 0) sunBehind(U, away);
                if (still) {
                    // It stands there all day, and goes with the light.
                    U.uRain.value = U.uDawn.value > 0 ? 0 : 0.5 * (1 - U.uDusk.value) * (1 - U.uNight.value);
                    U.uBow.value = 1.6 * U.uRain.value;
                    U.uRainAt.value = -sunSide * 0.17;
                    return;
                }
                U.uRain.value = ease((t + 30) / 9) * (1 - ease((t - 7) / 6));
                U.uRainAt.value = -sunSide * (0.17 + 0.0045 * t);
                U.uBow.value = ease(t / 3.2) * (1 - ease((t - 8.5) / 4)); // gone before the herd comes
                // By night it's still out there, far off, lit from inside now and then, too far for any sound.
                // It goes as the northern lights come (../northern.js), or it would stand before them; a line's own light passes behind it.
                const lights = U.uVeil.value.x ? 0 : Math.min(1, U.uNorth.value.x / 0.55);
                const night = world === 'prairie' ? U.uNight.value * (1 - ease((U.uDawn.value - 0.1) / 0.3)) * (1 - lights) : 0;
                U.uFlicker.value = 0;
                if (night < 0.05) return;
                U.uRain.value = 0.62 * night;
                U.uRainAt.value = sunSide * 0.15;
                const round = (now / 8) % 1;
                U.uFlicker.value = night * (Math.exp(-(((round - 0.1) * 26) ** 2)) + 0.6 * Math.exp(-(((round - 0.2) * 20) ** 2)));
            },
        }),
        ship(beat) {
            const made = tallShip(scene, U, { keep });
            const at = beat + 17;
            const long = phone ? 0.72 : 1;
            let level = null;
            const held = {}; // while words go by over her (words-way.js)
            return {
                early: 30,
                run(t, now, camera) {
                    level ??= lay.water(at);
                    // She holds a course a little slower than ours, so we come up with her and leave her astern.
                    // Hardly slower than we are, so she's there to look at; and with her sails set, no slower at all.
                    const b = at + ((still ? 0 : t < 0 ? t * 0.8 : t * 1.04) * pace) / BEAT;
                    // On an upright picture she's on the left, where no word goes (flight-notes.js, `staysAt`).
                    const aside = !!way?.upright;
                    const side = aside ? -1 : -sunSide;
                    // Always the same way off to the side as we see her, clear of the rings however far ahead.
                    const off = (b - now) * BEAT + 16;
                    let x = camera.position.x + side * Math.max(phone ? 7.5 : 11, off * (aside ? 0.088 : phone ? 0.165 : 0.24));
                    const time = still ? 0 : U.uTime.value;
                    const there = thereAt(t, beat);
                    const on = b > now - 5 && there > 0;
                    const dawn = U.uDawn.value;
                    made.u.uIn.value = there;
                    if (dawn > 0) {
                        // The last of her: all sail set, standing out across the sun as it comes up.
                        const far = 118;
                        x = camera.position.x + far * (morning.az + (still ? 0.03 : 0.17 - 0.2 * dawn) * -sunSide);
                        for (const mesh of [made.mesh, made.image]) {
                            mesh.visible = true;
                            mesh.position.set(x, level + 0.12 * Math.sin(time * 0.6), camera.position.z - far);
                            mesh.rotation.set(0, sunSide * 1.12, 0.03 * Math.sin(time * 0.5));
                            mesh.scale.setScalar(1);
                        }
                        made.u.uT.value = 60;
                        return;
                    }
                    for (const mesh of [made.mesh, made.image]) {
                        mesh.visible = on;
                        mesh.position.set(x, level + 0.12 * Math.sin(time * 0.6), -b * BEAT);
                        mesh.rotation.set(0.02 * Math.sin(time * 0.62), Math.PI - side * 0.42, side * -0.05 + 0.025 * Math.sin(time * 0.47));
                        mesh.scale.setScalar(long);
                    }
                    if (way) made.u.uIn.value = there * way.holds(held, { x, y: level + 10.5 * long, z: -b * BEAT, tall: 21 * long, wide: 17 * long });
                    made.u.uLevel.value = level;
                    made.u.uT.value = still ? 60 : t;
                    if (on && !still && t > -20 && roll() < 0.3 && there === 1) air.throw(DROP, [x + Math.sin(side * 0.42) * 9 + (roll() - 0.5) * 2, level + 0.3, -b * BEAT - 9 + roll() * 2], [(roll() - 0.5) * 3, 1.5 + roll(), 0.5], 0.8, 0.3, 0.1, 5);
                },
            };
        },
        glow(beat) {
            const n = phone ? 5 : 8;
            const herd = dolphinOf(U, keep).herd(scene, n, { shadow: false });
            const pod = Array.from({ length: n }, (_, i) => ({ side: i % 2 ? 1 : -1, out: 4.4 + 1.5 * Math.floor(i / 2) + roll(), lead: 3.2 + roll() * 3.4 + 0.7 * Math.floor(i / 2), late: (i % 4) * 0.5 + roll() * 0.12, size: 2.7 + roll() * 0.5, was: 0 }));
            pod.forEach((_, i) => herd.dress(i, pigment(0x4d6a86), pigment(0x34495f)));
            const every = Math.max(2, 2 * Math.round(1.25 / spb)); // a leap to so many beats
            // With words in the picture each goes up where none is over it: at its own side or the other, near or further on; and when there's no such place it stays under.
            const places = (d) => [d.side, -d.side].flatMap((side) => [0, 2.5, 5, 8].map((more) => ({ side, lead: d.lead + more })));
            const leaps = (d) => ({ side, lead }, at) => {
                const u = at / every + d.late / 2;
                const up = Math.min(1, (u - Math.floor(u)) / 0.62);
                return { x: lay.through(lay.path(at + lead) + side * d.out, 0, at + lead, 1)[0], y: lay.water(at + lead) - 0.5 + 10 * up * (1 - up), z: -(at + lead) * BEAT, tall: LEAPS, wide: LEAPS };
            };
            return {
                run(t, now) {
                    U.uSeaGlow.value = ease(t / 4) * (1 - ease((U.uDawn.value - 0.15) / 0.3));
                    if (now > course.beats + 0.5 || t < 1.5 || still) return herd.commit(0);
                    pod.forEach((d, i) => {
                        const u = now / every + d.late / 2;
                        const k = u - Math.floor(u);
                        const up = k / 0.62; // of each round it's out of the water so long
                        if (way && Math.floor(u) !== d.leap) [d.leap, d.at] = [Math.floor(u), way.clearest(places(d), leaps(d), now, now + 0.62 * every)];
                        const { side, lead } = d.at ?? d;
                        const b = now + lead;
                        const [x] = lay.through(lay.path(b) + side * d.out, 0, b, 1);
                        const level = lay.water(b);
                        const flying = up < 1 && (!way || d.at !== null);
                        const y = level - 0.5 + (flying ? 4 * up * (1 - up) * 2.5 : -1.6);
                        herd.put(i, { x, y, z: -b * BEAT, heading: (lay.path(b) - lay.path(b + 0.5)) * 0.4, size: d.size, pitch: flying ? 0.95 * (1 - 2 * up) : 0, clip: 0, phase: clamp(up, 0, 0.955), ground: level, shade: 0 });
                        const round = Math.floor(u) * 2 + (flying ? 1 : 0);
                        if (round !== d.was) {
                            d.was = round;
                            for (let q = 0; q < 7; q++) air.throw(DROP, [x + (roll() - 0.5) * 0.7, level + 0.05, -b * BEAT], [(roll() - 0.5) * 2.6, 1.6 + roll() * 2.6, -pace * 0.4 * roll()], 0.7, 0.2, 0.07, 6.5);
                            air.throw(RIPPLE, [x, level + 0.06, -b * BEAT], [0, 0, 0], 2.2, 0.6, 6, 0);
                        }
                    });
                    herd.commit(n);
                },
                hide: () => herd.commit(0),
            };
        },
        bison(beat) {
            const near = way && phone; // under the words, on a phone: close by and close together, hardly slower than you
            const n = near ? 26 : phone ? 38 : 64;
            const herd = bisonOf(U, keep, phone && !!bookOf(seed).whole, way).herd(scene, n, { shadow: !phone });
            const side = whole && phone ? 1 : sunSide; // a phone's picture has its room on the right
            const ground = whole ? dryLand(lay, side, beat - 8, beat + 90) : null;
            const sweeps = whole ? sweepOf(lay, side, ground, beat) : null;
            const band = Array.from({ length: n }, (_, i) => ({ back: (near ? 9 : whole ? 21 : 15) * roll() ** 0.9 + (i < 3 ? -1 : 0), across: (roll() - 0.5) * 2, own: roll() * 6, phase: roll(), size: 2.5 * (i % 6 === 5 ? 0.68 : 0.9 + roll() * 0.24) }));
            band.forEach((_, i) => herd.dress(i, pigment([0x8a5a3a, 0x7a4c32, 0x966640, 0x6e4530][i % 4]), pigment(0x33211d)));
            const step = strideOf('bison') * 2.5;
            const strides = near ? 0.5 : Math.max(1, Math.round((0.36 * BEAT) / step * 2) / 2) * (spb < 0.5 ? 0.5 : 1);
            const speed = (step * strides) / BEAT; // beats of land to a beat of song
            let due = 0;
            let first = null; // when the light came, for their last crossing
            return {
                early: 30,
                run(t, sung, camera, plane, dt) {
                    const there = thereAt(t, beat) * (near ? ease((sung - beat + 26) / 3) : 1);
                    herd.mesh.material.uniforms.uIn.value = there;
                    if (U.uDawn.value > 0) {
                        // At first light, far off, they cross in front of the sun and are gone.
                        first ??= t;
                        const far = course.beats + 27;
                        const on = still ? 34 : (t - first) * 1.15 * step;
                        band.forEach((one, i) => {
                            const x = lay.path(far) + sunSide * (30 + (i / n) * 34 + one.across * 3 - on);
                            const b = far + one.across * 4.6 + (i % 5) * 0.9;
                            const y = lay.height(x, b);
                            herd.put(i, { x, y, z: -b * BEAT, heading: sunSide * (Math.PI / 2 - 0.12 * one.across), size: one.size, clip: RUN, phase: (still ? 0 : t * 1.15) + one.phase, ground: y, shade: there });
                        });
                        herd.commit(n);
                        return;
                    }
                    // The song over, they run on, out of sight.
                    const now = sung + (still ? 0 : Math.max(0, sinceSung(t, beat) / spb - Math.max(0, sung - course.beats)));
                    if (!there) return herd.commit(0);
                    // Out on one side of the way, slanting over it far ahead and away; we come up with the last of them.
                    const head = beat + (near ? 8 : 20) + (now - beat) * speed;
                    if (head < now - 4 || now < beat - 26) return herd.commit(0);
                    // From the eighth book on they keep to its bank, near the water where the land is widest, and set no foot in it.
                    const at = (b, across) => { if (whole) return lay.path(b) + side * (ground(b) + (near ? 2.2 + 0.3 * sweeps(b) + 2.4 * across : 6.5 + sweeps(b) + 5.5 * across)); const k = ease((b - beat - 8) / 26); return lay.through(lay.path(b) + side * (17 - 31 * k) + across * (6 + 3.5 * Math.sin(b * 0.2)) + 1.4 * Math.sin(b * 0.31), 0, b, 1.4)[0]; };
                    band.forEach((one, i) => {
                        const b = still ? beat + 14 + one.back * 0.8 : head - one.back + 0.25 * Math.sin(now * 0.4 + one.own);
                        const x = at(b, one.across);
                        const y = lay.height(x, b);
                        const x1 = at(b + 0.3, one.across);
                        const wet = lay.shore(x, b) < 0.3;
                        const phase = now * strides + one.phase;
                        herd.put(i, { x, y: y - (wet ? 0.35 : 0), z: -b * BEAT, heading: Math.atan2(-(x1 - x) * (whole ? 1.4 : 1), 0.3 * BEAT), size: one.size, pitch: clamp((lay.height(x1, b + 0.3) - y) / 1.1, -0.3, 0.3) * 0.7, clip: RUN, phase: still ? 0.2 : phase, ground: y, shade: there });
                    });
                    herd.commit(n);
                    // The dust they raise, gold in the low sun.
                    if (there < 1) return;
                    due += dt * (phone ? 15 : 26);
                    while (due > 1) {
                        due -= 1;
                        const which = Math.floor(roll() * n);
                        const one = band[which];
                        if (!herd.shown(which)) continue;
                        const b = head - one.back - 0.5;
                        const x = at(b, one.across);
                        if (b < now + 3 || lay.shore(x, b) < 0.5) continue;
                        air.throw(SMOKE, [x, lay.height(x, b) + 0.5, -b * BEAT], [(roll() - 0.5) * 1.4, 0.7 + roll(), -pace * speed * 0.3], 2.6 + roll() * 1.6, 1.2, 5.5 + roll() * 3, 0.25);
                    }
                },
                hide: () => herd.commit(0),
            };
        },
    };

    for (const { name, beat } of [...stage.wonders, ...stage.moments.filter(({ name }) => stage.table[name].house)]) {
        const made = MAKE[name](beat);
        if (made) list.push({ name, beat, early: 0, ...made, t: null });
    }

    // This flight's moments (moments.js), each drawn by a file of its own, and in the picture only from its coming to its going.
    const acts = [];
    const unpainted = []; // their own sheets, that `paints` does before the flight
    for (const moment of stage.moments) {
        const { name, beat } = moment;
        const { house, lead, lasts, still: at = null } = stage.table[name];
        const draw = drawingOf(name);
        if (house || !draw || (still && at === null)) continue;
        const made = draw({
            scene, U, keep, later: (steps) => unpainted.push(steps), phone, still, pixels, roll: dice(seed ^ seedOf(name) ^ 0x5e1), lay, course, beat, BEAT, UNIT, spb, pace, high, sunSide, sunset: morning.dusk, sunrise: morning.az, moon: U.uMoon.value, whole, world, pigments, taken, clear, air, range, bake, way, lead, lasts, far, aspect, tube: stage.tube, planet: stage.planet,
        });
        made.things.forEach((thing) => (thing.visible = false));
        acts.push({ ...moment, ...made, lead, lasts, at, t: null, on: 0, shown: false });
    }
    function perform(act, now, dt, camera, plane) {
        if (act.dawn) act.t = U.uDawn.value > 0 ? (act.t === null ? 0 : act.t + dt) : null;
        else act.t = now <= course.beats ? (now - act.beat) * spb : (act.t ?? (now - act.beat) * spb) + dt;
        const here = act.t !== null && act.t >= -act.lead && act.t < act.lasts;
        act.on = still ? clamp(act.on + (here ? dt : -dt) / 1.5) : here ? 1 : 0; // with reduced motion it only comes and goes, as slow as breath
        const shown = here || act.on > 0;
        if (shown !== act.shown) {
            act.shown = shown;
            act.things.forEach((thing) => (thing.visible = shown));
            if (!shown) act.rest?.();
        }
        if (shown) act.run(still ? act.at : act.t, now, camera, plane, still ? 0 : dt, act.on);
    }

    return {
        /** Where the eye is, and what it's to see with no tree before it (trees.js, `open`). */
        sights: acts.flatMap((act) => act.sights ?? []),
        /** The animals' sheets painted (rare-guests-plate.js), a little at a time; each stop says how much of a piece of the world that was. */
        *paints() {
            for (const steps of unpainted.splice(0)) while (!steps.next().done) yield 0.01;
        },
        /** The tide of cloud's beat (index.js), if this world has one. */
        tide: list.find((one) => one.name === 'tide')?.beat ?? null,
        /** The beat the river's mist gets up on (weather.js), if this flight has that. */
        lifting: list.find((one) => one.name === 'lifting')?.beat ?? null,
        bow: list.find((one) => one.name === 'rainbow')?.beat ?? null,
        update({ beat, dt, camera, plane }) {
            for (const one of list) {
                // Seconds since its note, kept by the frames' own time once the song has ended.
                one.t = beat <= course.beats ? (beat - one.beat) * spb : (one.t ?? (beat - one.beat) * spb) + dt;
                if (one.t >= -one.early || still) one.run(one.t, beat, camera, plane, still ? 0 : dt);
            }
            for (const act of acts) perform(act, beat, dt, camera, plane);
        },
    };
}
