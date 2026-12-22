// Evening Kite in watercolor (docs/kite-game-plan.md; Hillel picked it, 2026-12-21: "I like watercolor best but i want it
// more beautiful ... make it breathtaking", then "lets use one look for both and make it great"). The song is a day: a
// bright afternoon at its first note, golden hour, a blazing sunset, and the first stars at its last phrase, tied to the
// song's own position so the last ring and the stars land under them. Painted clouds at several depths (they keep to the
// side), fireflies at dusk, a bloom of colour at each phrase's end, and the
// tune painted as light across the night. Everything behind the flight, from the land and the light to the paper it's all
// painted on and the sunrise after the stars, is the song's own world (flight-world/index.js; docs/fly-worlds-plan.md).
// How it moves (the animation review, 2026-12-22): the picture holds and the plane moves in it, one long lens at one
// distance framed by the song itself; what's past dissolves; nothing pops in, out, or between the lens and the plane.
// Our own shaders on three.js, no art files. A phone that can't keep up drops the shadows, the mist and the
// particles, then the paper pass. Kites, birds, hills and sky only, never a person.

import * as THREE from 'three';
import { flightFeel } from './flight-camera.js';
import { distanceOf, frameOf, heightIn, shiftOf, unitOf, viewOf } from './flight-frame.js';
import { pace, startingTier } from './flight-pace.js';
import { flightNotes, reachFor } from './flight-notes.js';
import { flightPlanes, NOISE, spring, strokeMaterial } from './flight-plane.js';
import { arrives, FIRST_LIGHT, READ, RISE } from './flight-victory.js';
import { nearCloud } from './flight-world/clouds.js';
import { DAWN_SECONDS, flightWorldSteps } from './flight-world/index.js';
import { LENS } from './flight-world/passes.js';
import { farewellFor } from './flight-world/wonders/farewell.js';
import { finale } from './flight-world/wonders/finale.js';
import { dice, seedOf } from './flight-world/worlds.js';
import { everyNote, inBreath, pathX, ringBeat } from './kite-game.js';

const hex = (h) => new THREE.Color(h);

export const BEAT = 3.5; // world units a beat, forward

const BLOOMS = [0xe07a8f, 0xf0b14a, 0xe8785a, 0x8a6fd0]; // a phrase's last ring: rose, ochre, coral, violet (teal is the harmony's)

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);

// Paint laid over the picture: it also takes its cover out of the picture's alpha, which the paper pass reads as how much of
// the ink lines behind still shows (they used to be drawn over the clouds).
const OVER = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

/**
 * A ring as a loose brush stroke, its reach the wind's tolerance. Those to come own the picture: warm paint in an ink line
 * (gold by dusk, so they never sink into the sunset), the very next one the clearest (`uNext`), two more behind it, the
 * rest faint dots (`uEmph`); the next fills with light while the sight line runs through it (`uFillAmount`). Caught, it
 * flashes with light (`uLitAmount`), then its paint washes out into the paper (`uWash`). Missed, it never lights: it dries
 * to a broken pencil line and is gone (`uDry`). A harmony fork's ring is teal (`uFork`), and nothing else is. `uDraw`
 * draws it round (the liftoff ring).
 */
function ringMaterial(U, seed, { inner, outer, fork = false }) {
    return new THREE.ShaderMaterial({
        ...OVER,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
            ...U, uColor: { value: hex(fork ? 0x1f9a99 : 0xe0702a) }, uDuskColor: { value: hex(fork ? 0x8ff0dc : 0xffd983) }, uSeed: { value: seed }, uInner: { value: inner }, uOuter: { value: outer },
            uLitAmount: { value: 0 }, uWash: { value: 0 }, uDry: { value: 0 }, uEmph: { value: 1 }, uNext: { value: 0 }, uFillAmount: { value: 0 }, uDraw: { value: 1 },
        },
        vertexShader: /* glsl */ `varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor, uDuskColor, uLightColor; uniform float uLitAmount, uWash, uDry, uNext, uSeed, uNight, uDusk, uEmph, uFillAmount, uDraw, uInner, uOuter, uRingsIn, uStill;
varying vec3 vLocal;
${NOISE}
void main() {
    float a = atan(vLocal.y, vLocal.x);
    float r = length(vLocal.xy);
    float t = (r - uInner) / (uOuter - uInner) * 1.45;
    float u = (a + 3.14159) / 6.28318;
    float wobble = noise(vec2(u * 6.0, uSeed)) - 0.5;
    float spread = uWash * (1.0 - uStill);
    float lo = 0.22 + wobble * 0.16 - spread * 0.12, hi = 0.6 + wobble * 0.2 + uNext * 0.05 + uLitAmount * 0.06 + spread * 0.3;
    float soft = 0.06 + uLitAmount * 0.03 + spread * 0.22;
    float stroke = smoothstep(lo - soft, lo + soft, t) * (1.0 - smoothstep(hi - soft, hi + soft, t));
    float gap = fract(u - uSeed);
    stroke *= smoothstep(0.0, 0.05, gap) * mix(0.82, 1.0, smoothstep(0.45, 1.0, gap));
    stroke *= 0.74 + 0.26 * noise(vec2(u * 70.0, t * 5.0 + uSeed));
    stroke *= step(gap, uDraw);
    float dark = clamp(smoothstep(0.12, 0.6, uDusk) + uNight, 0.0, 1.0);
    float mid = (lo + hi) * 0.5;
    float edge = 1.0 - smoothstep(0.0, 0.3, min(t - lo, hi - t) / max(hi - lo, 0.01) + 0.14);
    vec3 c = mix(uColor * mix(vec3(1.0), uLightColor, 0.25), uDuskColor, dark);
    c = mix(c, c * 1.12 + 0.06, uNext);
    // Its ink line: warm brown by day, wine at dusk, so it stands off any sky.
    c = mix(c, mix(c * 0.42, vec3(0.26, 0.09, 0.14), dark * 0.8), edge * (0.55 + 0.3 * uNext) * (1.0 - uNight * 0.55) * (1.0 - uWash));
    // The catch: the paint floods with light.
    c = mix(c, vec3(1.0, 0.96, 0.8), uLitAmount * (0.9 - 0.35 * uWash));
    float halo = exp(-pow((t - mid) * 2.6, 2.0)) * max(dark * (0.2 + 0.25 * uNext), uLitAmount * 0.5 * (1.0 - uWash));
    float alpha = max(stroke * (0.86 + 0.14 * uNext), halo);
    // Far ahead: a faint dot where the ring will be, so the course reads as a contour, not a stack.
    float dot = (1.0 - smoothstep(0.0, 0.22, r)) * 0.55;
    alpha = mix(dot, alpha, uEmph) * mix(0.35, 1.0, uEmph);
    // The sight line in the ring: its middle fills with soft light.
    float fill = (1.0 - smoothstep(uInner * 0.2, uInner, r)) * uFillAmount;
    c = mix(c, vec3(1.0, 0.95, 0.78), fill * (1.0 - stroke));
    alpha = max(alpha, fill * 0.45);
    // Washing out: the paint lifts off in blooms, not as a flat fade (a plain fade with reduced motion).
    if (uStill > 0.5) alpha *= 1.0 - uWash;
    else if (uWash > 0.0) {
        float bloom = fbm(vLocal.xy * 2.4 + uSeed * 9.0);
        alpha *= 1.0 - smoothstep(bloom - 0.12, bloom + 0.12, uWash * 1.1 - 0.1);
    }
    // Drying out: a grey, broken pencil line.
    float pencil = smoothstep(0.35, 0.5, fract(u * 16.0 + uSeed)) * exp(-pow((t - mid) * 9.0, 2.0)) * 0.6;
    c = mix(c, mix(vec3(0.42, 0.4, 0.44), vec3(0.62, 0.62, 0.72), dark), min(1.0, uDry * 2.0));
    alpha = mix(alpha, pencil, min(1.0, uDry * 2.5)) * (1.0 - smoothstep(0.35, 1.0, uDry));
    alpha *= uRingsIn;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
    });
}

const FORK_X = 2.6; // a harmony fork's rings sit this far to the side, like a river parting round an island
const FLECKS = 18; // paper flecks in a catch's burst
const BURSTS = 16; // bursts kept at once

/** The stars at the end, as big as `size` pixels. */
const starMaterial = (U, size) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { ...U, uIn: { value: 0 }, uPale: { value: 0 }, uRatio: { value: size } },
    vertexShader: /* glsl */ `attribute float aHarmony, aSeed; uniform float uIn, uRatio, uTime, uStill; varying float vHarmony; varying float vOn;
        void main() { vHarmony = aHarmony; vOn = smoothstep(aSeed, aSeed + 0.1, uIn); float tw = uStill > 0.5 ? 1.0 : 0.85 + 0.15 * sin(uTime * 2.0 + aSeed * 90.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uRatio * vOn * (1.0 + 0.6 * vOn * (1.0 - vOn)) * tw; }`,
    fragmentShader: /* glsl */ `uniform float uPale; varying float vHarmony; varying float vOn; void main() { vec2 q = gl_PointCoord - 0.5; float r = length(q);
        float rays = max(0.0, 1.0 - abs(q.x) * 14.0) * max(0.0, 1.0 - abs(q.y) * 2.2) + max(0.0, 1.0 - abs(q.y) * 14.0) * max(0.0, 1.0 - abs(q.x) * 2.2);
        float a = (1.0 - smoothstep(0.0, 0.18, r)) + rays * 0.7 + (1.0 - smoothstep(0.0, 0.5, r)) * 0.25; if (a * vOn < 0.01) discard;
        vec3 c = mix(vec3(1.0, 0.86, 0.5), vec3(0.55, 0.95, 0.88), vHarmony); gl_FragColor = vec4(mix(c, vec3(1.0), 1.0 - smoothstep(0.0, 0.12, r)), a * vOn * (1.0 - 0.8 * uPale)); }`,
});

// One renderer to a canvas, kept from flight to flight with its brushes: a material for each compiled program, held back when a
// scene is let go, so the next one (Fly again, another song) finds them ready instead of having a phone compile forty shaders again.
const easels = new WeakMap();
function easelFor(canvas, lite) {
    let easel = easels.get(canvas);
    if (!easel) {
        // The picture is painted on a sheet of its own (`target`) and only laid on the canvas by the paper pass, so the canvas needs no
        // depth and no smoothing: on a tablet those were 60 MB for one rectangle. `lite` paints straight onto it.
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: lite, alpha: false, depth: lite, stencil: lite });
        easel = { renderer, brushes: [], lost: () => (easel.brushes = []) }; // a lost context takes its programs with it
        canvas.addEventListener('webglcontextlost', easel.lost);
        easels.set(canvas, easel);
    }
    return easel;
}

/** The canvas done with for good (the game left): its context is given back at once, as a phone allows a page only a few. */
export function putAway(canvas) {
    const easel = easels.get(canvas);
    if (!easel) return;
    easels.delete(canvas);
    canvas.removeEventListener('webglcontextlost', easel.lost);
    easel.brushes.forEach((material) => material.dispose());
    easel.renderer.dispose();
    easel.renderer.forceContextLoss();
}

/**
 * The paper flight's scene: `update(state, beat, dt)` through the count-in and the flight, `rest(dt, { progress, voiced })`
 * while the plane waits on the grass for the singer's note, `finish(state)` for the constellation ending (it returns the
 * stars, `{ u, v, harmony }` from 0 to 1, for the share card), `project(beat, midi)` for where a pitch is on the screen,
 * `join(state)` when it takes over a flight already under way, and `render`, `resize`, `dispose`. `lite` starts without the reflection, the particles and the paper pass. `phone` is a small
 * screen's lighter world, `touch` a phone or tablet's fewer pixels; `tier` how much to draw to begin with and `screen` the
 * screen's own frame in seconds (flight-pace.js). `sunrise` lets the ending's camera sink back to the hills once the stars
 * have been read and the sun come up. `world` names a world outright (flight-world/worlds.js), else the course's song has
 * its own. `feel` is how much the camera goes with the plane (flight-camera.js: 1 as it is, 0 not at all). `flight`, an unsigned
 * 32-bit number, new each time, makes this flight's own land; left out, it's the song's (the same one every time, for a film or a
 * test). `friends`, `[{ tint, side }]`: planes beside this one, `side` -1 or 1, whose states are `update`'s last argument (flight-together.js); a
 * course that's `free` has no rings. `room()`, CSS px `{ left, top }`: what's kept clear at the left edge (the notch) and at the top (Back).
 *
 * `watercolorScene` makes it at once (a film, a test); the game asks for `watercolorSceneSoon`.
 */
export function watercolorScene(canvas, course, options) {
    const made = [];
    try {
        const steps = sceneSteps(canvas, course, options, made);
        let step = steps.next();
        while (!step.done) step = steps.next();
        step.value.compile();
        return step.value;
    } catch (error) {
        made.forEach((thing) => thing.dispose());
        throw error;
    }
}

const SLICE = 10; // milliseconds of making a scene before the page has a turn

/**
 * The same scene for a phone: made a slice at a time, so the start card stays quick under a finger, then warmed: every shader
 * compiled, every texture and shape sent, and each thing drawn once out of sight, since a phone's graphics chip only finishes a
 * brush at the first stroke, and in the middle of a song that stroke is a stumble. What the first view costs sets the tier it starts
 * on. Rejects with an AbortError once `signal` says it's no longer wanted, having let go of what it had made.
 */
export async function watercolorSceneSoon(canvas, course, options, { signal = null } = {}) {
    const made = [];
    let since = performance.now();
    const breathe = async (now = false) => {
        if (now || performance.now() - since > SLICE) {
            await new Promise((resolve) => setTimeout(resolve, 0)); // a timer for drawing, never audio
            since = performance.now();
        }
        signal?.throwIfAborted();
    };
    let scene = null;
    try {
        const steps = sceneSteps(canvas, course, options, made);
        let step = steps.next();
        while (!step.done) {
            await breathe();
            step = steps.next();
        }
        scene = step.value;
        await scene.warm(breathe);
        return scene;
    } catch (error) {
        if (scene) scene.dispose();
        else made.forEach((thing) => thing.dispose());
        throw error;
    }
}

function* sceneSteps(canvas, course, { world: worldName = undefined, flight = undefined, phone = false, touch = phone, still = false, lite = false, sunrise = false, feel: strength = undefined, opening = null, tier: startTier = 0, screen = 1 / 60, room = null, friends = [], grid = {} } = {}, disposables = []) {
    const easel = easelFor(canvas, lite);
    const { renderer } = easel;
    let ratio = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    renderer.setPixelRatio(ratio);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
    const keep = (thing) => {
        disposables.push(thing);
        return thing;
    };
    let time = 0;
    let tier = lite ? 2 : startTier; // how much is drawn (setTier)
    let full = !lite; // the flecks and the fireflies
    let paper = !lite; // the fullscreen pass

    // The hour's uniforms, shared by every material (one object each, so setting it once relights everything).
    const U = {
        uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() },
        uLight: { value: new THREE.Vector3() }, uLightColor: { value: new THREE.Color() }, uFill: { value: new THREE.Color() }, uRim: { value: new THREE.Color() },
        uNight: { value: 0 }, uDusk: { value: 0 }, uTime: { value: 0 }, uStill: { value: still ? 1 : 0 }, uGlowNight: { value: 0 }, uHaze: { value: 1 }, uRingsIn: { value: 0 }, uClear: { value: 0 }, uPlaneDist: { value: 14 }, uUnder: { value: 0 },
    };
    // Heights are relative to the course's lowest note, so moving the song to the singer's key never moves the world.
    const UNIT = unitOf(course); // world units a semitone, up
    const yOf = (midi) => (midi - course.low) * UNIT;
    const zOf = (beat) => -beat * BEAT;
    const bump = (x, z) => {
        const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
        return (s - Math.floor(s)) * 2 - 1;
    };
    // Everything behind the flight: the sky and its hours, the land and its water, the weather, the sunrise and the paper.
    const world = yield* flightWorldSteps(scene, U, { course, world: worldName, seed: flight, phone, still, opening, aspect: (canvas.clientWidth || window.innerWidth) / (canvas.clientHeight || window.innerHeight), renderer, BEAT, UNIT, made: disposables });
    yield;
    const { height: ground, floor, scatter } = world;

    const phrases = course.phrases.map(([a, b]) => {
        const inside = course.notes.filter((note) => note.beat >= a && note.beat < b);
        return { start: a, stop: b, mean: everyNote(inside).reduce((t, n) => t + n.midi, 0) / Math.max(1, everyNote(inside).length), last: course.notes.indexOf(inside.at(-1)) };
    });

    // Clouds you fly among: a few to a phrase, beside the way and a little under it, never on it.
    const clouds = [];
    {
        const card = keep(new THREE.PlaneGeometry(1, 1));
        const apart = Math.max(9, course.beats / 24);
        for (let i = scatter, beat = 9; beat < course.beats * 0.9; i++, beat += apart * (0.8 + 0.4 * Math.abs(bump(i, 5)))) {
            const wide = 9 + Math.abs(bump(i, 12)) * 8;
            const home = pathX(beat) + (i % 2 ? 1 : -1) * (10 + wide * 0.4 + Math.abs(bump(i, 9)) * 12);
            if (world.beside(home, beat, wide)) continue; // none in a gorge or under a bridge
            const mesh = new THREE.Mesh(card, keep(nearCloud(U, i * 0.37 + 0.2)));
            mesh.scale.set(wide, wide * (0.4 + Math.abs(bump(i, 14)) * 0.12), 1);
            mesh.position.set(home, yOf(course.low + 1 + Math.abs(bump(i, 10)) * 11), zOf(beat));
            mesh.renderOrder = 4;
            scene.add(mesh);
            clouds.push({ mesh, home, drift: bump(i, 3) });
        }
    }

    yield;
    // The rings: the tune's, and the harmony forks' to the side. Their reach is the wind's tolerance.
    const inner = course.tolerance * UNIT - 0.18;
    const outer = course.tolerance * UNIT + 0.62;
    const ringGeometry = keep(new THREE.RingGeometry(inner, outer, 64, 1));
    const makeRing = (note, i, fork) => {
        const material = keep(ringMaterial(U, ((i * 0.618) % 1) + 0.1 + (fork ? 0.3 : 0), { inner, outer, fork }));
        const mesh = new THREE.Mesh(ringGeometry, material);
        const beat = ringBeat(note);
        mesh.position.set(pathX(beat) + (fork ? FORK_X : 0), yOf(note.midi), zOf(beat));
        mesh.rotation.z = i * 1.3;
        mesh.renderOrder = 5;
        mesh.visible = !course.free;
        scene.add(mesh);
        return { mesh, material, home: mesh.position.clone(), turn: i * 1.3, midi: note.midi, beat: note.beat, over: beat, until: note.beat + note.length, fork, gap: 0, wash: 0, litAt: null, washAt: null, dryAt: null, brush: false };
    };
    const rings = course.notes.map((note, i) => makeRing(note, i, false));
    const forks = course.forks.map((note, i) => makeRing(note, i, true));
    const lastOf = new Map(phrases.map((phrase, k) => [phrase.last, BLOOMS[k % BLOOMS.length]]));

    // The liftoff ring, drawn round the plane as the singer's note steadies.
    const liftRing = new THREE.Mesh(ringGeometry, keep(ringMaterial(U, 0.05, { inner, outer })));
    liftRing.material.uniforms.uRingsIn = { value: 1 };
    liftRing.material.uniforms.uNext.value = 1;
    liftRing.renderOrder = 6;
    scene.add(liftRing);

    // A bloom of colour at each phrase's last ring: a wet blot that spreads and fades.
    const blotGeometry = keep(new THREE.PlaneGeometry(1, 1));
    const blots = Array.from({ length: 2 }, (_, i) => {
        const material = keep(new THREE.ShaderMaterial({
            ...OVER,
            depthWrite: false,
            uniforms: { uColor: { value: new THREE.Color() }, uAge: { value: 1 }, uSeed: { value: i * 0.7 } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uAge, uSeed; varying vec2 vUv;
                ${NOISE}
                void main() { vec2 p = vUv - 0.5; float r = length(p) * 2.0; float v = 1.0 - r + (fbm(p * 4.0 + uSeed) - 0.5) * 0.7 - uAge * 0.25;
                float ring = smoothstep(0.0, 0.3, v) * (1.0 - 0.75 * smoothstep(0.2, 0.7, v)); float a = ring * (1.0 - uAge) * smoothstep(0.0, 0.08, uAge);
                if (a < 0.01) discard; gl_FragColor = vec4(uColor, a * 0.5); }`,
        }));
        const mesh = new THREE.Mesh(blotGeometry, material);
        mesh.renderOrder = 4;
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, material, born: -10 };
    });
    let nextBlot = 0;
    const blot = (at, colour) => {
        const b = blots[nextBlot];
        nextBlot = (nextBlot + 1) % blots.length;
        b.mesh.position.set(at.x, at.y, at.z - 3); // behind the plane and its ring, never over them
        b.material.uniforms.uColor.value.set(colour);
        b.born = sway;
    };

    // Paper flecks when a ring is caught, in the hour's light: a pool of bursts.
    let flecks = null;
    {
        const positions = new Float32Array(BURSTS * FLECKS * 3);
        const dirs = [];
        const round = []; // where on the ring's stroke each one starts
        const brush = inner + (outer - inner) * 0.28;
        const born = new Float32Array(BURSTS * FLECKS).fill(-10);
        for (let i = 0; i < BURSTS * FLECKS; i++) {
            const a = ((i % FLECKS) / FLECKS) * Math.PI * 2 + bump(i, 1) * 1.3;
            dirs.push(Math.cos(a) * (0.5 + Math.abs(bump(i, 2)) * 0.6), Math.sin(a) * (0.5 + Math.abs(bump(i, 3)) * 0.6), bump(i, 4) * 0.5);
            round.push(Math.cos(a) * brush, Math.sin(a) * brush);
        }
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aDir', new THREE.Float32BufferAttribute(dirs, 3));
        geometry.setAttribute('aBorn', new THREE.BufferAttribute(born, 1));
        const material = keep(new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { ...U, uRatio: { value: ratio }, uAlong: { value: (BEAT / course.secondsPerBeat) * 0.7 } },
            vertexShader: /* glsl */ `attribute vec3 aDir; attribute float aBorn; uniform float uTime, uRatio, uAlong, uPlaneDist; varying float vLife; varying float vSeed;
                void main() { float age = uTime - aBorn; vLife = clamp(1.0 - age / 0.9, 0.0, 1.0) * step(0.0, age); vSeed = aDir.z;
                vec3 p = position + aDir * age * (2.6 - age * 1.5) + vec3(0.0, -age * age * 1.4, -uAlong * age);
                vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
                gl_PointSize = vLife > 0.0 ? (5.0 + 5.0 * abs(vSeed)) * uRatio * smoothstep(0.02, 0.14, age) * (0.4 + 0.6 * vLife) * uPlaneDist / max(-mv.z, 1.0) : 0.0; }`,
            fragmentShader: /* glsl */ `uniform vec3 uLightColor, uSunColor; uniform float uNight; varying float vLife; varying float vSeed;
                void main() { vec2 q = gl_PointCoord - 0.5; float s = 1.0 - smoothstep(0.25, 0.5, max(abs(q.x + q.y * vSeed), abs(q.y)));
                if (vLife <= 0.0 || s <= 0.0) discard; vec3 c = mix(vec3(0.98, 0.95, 0.88), uSunColor, 0.35) * mix(vec3(1.0), uLightColor, 0.3);
                c = mix(c, vec3(1.0, 0.93, 0.66), uNight * 0.6); gl_FragColor = vec4(c, s * vLife * 0.9); }`,
        }));
        flecks = { geometry, positions, born, round, next: 0, points: new THREE.Points(geometry, material) };
        flecks.points.frustumCulled = false;
        flecks.points.renderOrder = 8;
        scene.add(flecks.points);
    }
    const burst = (at) => {
        if (!full || still) return;
        const k = flecks.next;
        flecks.next = (k + 1) % BURSTS;
        for (let i = 0; i < FLECKS; i++) {
            const j = k * FLECKS + i;
            flecks.positions.set([at.x + flecks.round[j * 2], at.y + flecks.round[j * 2 + 1], at.z], j * 3);
            flecks.born[j] = time;
        }
        flecks.geometry.attributes.position.needsUpdate = true;
        flecks.geometry.attributes.aBorn.needsUpdate = true;
    };

    // The paper airplane and its streamer (flight-plane.js).
    const planes = flightPlanes(U, { scene, keep, still, BEAT, roll: dice((flight ?? seedOf(course.song?.id)) ^ 0xa12e) });
    const own = planes.make();
    const plane = own.mesh;
    const beside = friends.map(({ tint, side }) => ({ side, made: planes.make({ tint, light: true }) }));

    // The light a held note gathers round it: faint on a steady one, full on the boost.
    const aura = new THREE.Mesh(keep(new THREE.PlaneGeometry(7.5, 7.5)), keep(new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uOn: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform float uOn; varying vec2 vUv;
            void main() { float r = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.2) * uOn; if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a, 1.0); }`,
    })));
    aura.renderOrder = 6;
    aura.visible = false;
    scene.add(aura);


    // The notes to come, at the left edge, at the heights they're sung at.
    const notesAhead = flightNotes(U, course, { keep, still, ...grid });
    scene.add(notesAhead.mesh);

    // The night's farewell, once the singer's stars are up: fireworks, or for a quiet song falling stars.
    const farewell = finale(scene, U, { kind: farewellFor(course.song), phone, still, keep, roll: dice((flight ?? seedOf(course.song?.id)) ^ 0xf17e) });

    // Fireflies at dusk and night along the valley (none with reduced motion: they'd flicker).
    let fireflies = null;
    if (!still) {
        const count = phone ? 60 : 110;
        const positions = [];
        const seeds = [];
        for (let i = 0; i < count; i++) {
            const beat = course.beats * (0.5 + Math.abs(bump(i, 21)) * 0.6);
            const x = pathX(beat) + bump(i, 23) * 14;
            positions.push(x, ground(x, beat) + 0.6 + Math.abs(bump(i, 25)) * 3, zOf(beat));
            seeds.push(Math.abs(bump(i, 27)) * 10);
        }
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
        const material = keep(new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: { ...U, uRatio: { value: ratio } },
            vertexShader: /* glsl */ `attribute float aSeed; uniform float uTime, uNight, uDusk, uRatio; varying float vGlow;
                void main() { vec3 p = position + vec3(sin(uTime * 0.7 + aSeed) * 0.6, sin(uTime * 0.9 + aSeed * 2.0) * 0.4, cos(uTime * 0.6 + aSeed) * 0.6);
                vGlow = clamp(uNight * 1.3 + uDusk * 0.3 - 0.2, 0.0, 1.0) * (0.45 + 0.55 * max(0.0, sin(uTime * 1.6 + aSeed * 3.0)));
                vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = vGlow > 0.0 ? 60.0 * uRatio / max(-mv.z, 1.0) : 0.0; }`,
            fragmentShader: /* glsl */ `varying float vGlow; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, d)) * vGlow; if (a < 0.01) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.35), vec3(1.0, 1.0, 0.8), 1.0 - d), a); }`,
        }));
        fireflies = new THREE.Points(geometry, material);
        fireflies.frustumCulled = false;
        fireflies.renderOrder = 8;
        scene.add(fireflies);
    }

    yield;
    // The paper pass.
    const depthTexture = new THREE.DepthTexture(1, 1);
    depthTexture.format = THREE.DepthStencilFormat;
    depthTexture.type = THREE.UnsignedInt248Type;
    const target = keep(new THREE.WebGLRenderTarget(1, 1, { depthTexture, stencilBuffer: true }));
    const paperMat = world.paper(target, camera);
    const paperScene = new THREE.Scene();
    paperScene.add(new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), paperMat));
    const paperCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Four tiers (docs/fly-worlds-plan.md): everything; half the grass, no shadows and fewer pixels; no grass or mist, and fewer still; and
    // the fewest that still read as paint. The one a phone starts on comes from what its first view costs (warm), and it steps down
    // from there with nothing said when it can't keep up (flight-pace.js).
    const FINE = ratio;
    let keeping = null;
    function setTier(n, gently = false) {
        tier = n;
        full = tier < 2;
        world.tier(Math.min(2, n), gently);
        ratio = lite ? 1 : Math.max(Math.min(FINE, 0.8), FINE * [1, 0.84, 0.68, 0.54][n]);
        resize();
    }
    function keepPace(dt) {
        if (lite || !dt) return; // a still picture has no pace: it's counted from the first moving frame, at the tier chosen by then
        keeping ??= pace({ tier, screen: typeof screen === 'function' ? screen() : screen });
        const next = keeping.frame(dt);
        if (next !== null) setTier(next, true);
    }

    // The frame (flight-frame.js): one for the whole song, its lowest note low in the picture and its highest high. The eye's height,
    // the lens and the horizon hold still with it: the plane does all the climbing.
    const UP = LENS.up; // the eye, over the song's middle
    const framing = frameOf(course);
    let view = null; // of it, on this screen
    const sheet = { x: 0, v: 0 }; // how much of the first picture's paper is flooded
    const feel = flightFeel({ reach: framing.reach, still, strength }); // how the eye and the plane answer the voice (flight-camera.js)
    const cam = { distance: 14, shift: 0, bank: 0, lane: { x: 0, v: 0 }, wide: { x: 0, v: 0 } };
    const takeoff = { beat: null, from: null, start: null, k: 1 }; // from the grass into the song's own time, with no cut
    let baseFov = 60;
    let lens = 54; // the first picture's own, that it was composed for
    let finished = null;
    let sway = 0;
    let climb = 0;
    let flownTo = 0;
    const look = new THREE.Vector3();
    const spot = new THREE.Vector3();
    const lensRoll = new THREE.Matrix4();
    // The boost: faked speed, never re-timed rings: strokes of wind, a straighter streamer and, on the full one, a lens a touch wider.
    const boost = { small: { x: 0, v: 0 }, full: { x: 0, v: 0 } };
    const streaks = [];
    if (!still) {
        // Dry-brush strokes of wind in a tube round the plane, never across it: each fades in ahead and out behind.
        const geometry = keep(new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2));
        const material = keep(new THREE.ShaderMaterial({
            ...OVER,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: { ...U, uOn: { value: 0 } },
            vertexShader: /* glsl */ `uniform vec3 uPlane; varying vec2 vUv; varying float vDist; void main() { vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); float arc = 1.0 - pow(uv.y * 2.0 - 1.0, 2.0); w.xy += normalize(instanceMatrix[3].xy - uPlane.xy) * arc * 0.3; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
            fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uOn, uPlaneDist, uNight; varying vec2 vUv; varying float vDist;
                void main() {
                    float along = smoothstep(uPlaneDist - 8.0, uPlaneDist - 2.0, vDist) * (1.0 - smoothstep(uPlaneDist + 9.0, uPlaneDist + 20.0, vDist));
                    // A breath of dry paint, thin at both its ends and broken in the middle, fainter by night: a straight white line is a scratch, or rain.
                    float thin = sin(vUv.y * 3.14159);
                    float dry = smoothstep(0.2, 0.7, texture2D(uNoise, vec2(vUv.x * 0.09 + vDist * 0.01, vUv.y * 0.35)).r);
                    float a = thin * (1.0 - smoothstep(0.1, 1.0, abs(vUv.x - 0.5) * 2.0 / max(thin, 0.05))) * along * uOn * mix(0.5, 0.26, uNight) * (0.35 + 0.65 * dry);
                    if (a < 0.01) discard;
                    gl_FragColor = vec4(1.0, 0.97, 0.9, a);
                }`,
        }));
        const mesh = new THREE.InstancedMesh(geometry, material, 16);
        mesh.frustumCulled = false;
        mesh.renderOrder = 9;
        mesh.visible = false;
        scene.add(mesh);
        for (let i = 0; i < 16; i++) {
            const a = (((i * 0.618 + 0.13) % 1) * 1.28 - 0.14) * Math.PI; // over it and beside it: under it they'd lie on the water as scratches
            const r = 2.7 + Math.abs(bump(i, 2)) * 2.6;
            streaks.push({ ahead: -10 + i * 2.25, x: Math.cos(a) * r, y: Math.sin(a) * r * 0.8, long: 1.9 + Math.abs(bump(i, 9)) * 2, wide: 0.07 + Math.abs(bump(i, 7)) * 0.07 });
        }
        boost.streakMesh = mesh;
        boost.streakMat = material;
    }

    const frame = { width: 1, height: 1, left: 0, top: 0 }; // the picture in CSS px, and what's kept clear at its edges
    function resize() {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        // Only when it's another size: setting a canvas's size clears it, and what's on it may still be looked at.
        if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
            renderer.setPixelRatio(ratio);
            renderer.setSize(w, h, false);
        }
        target.setSize(Math.round(w * ratio), Math.round(h * ratio));
        paperMat.uniforms.uRes.value.set(w * ratio, h * ratio);
        paperMat.uniforms.uScale.value = Math.max(1, ratio);
        paperMat.uniforms.uAspect.value = w / h;
        Object.assign(frame, { width: w, height: h, left: 0, ...room?.() });
        camera.aspect = w / h;
        lens = w < h ? 54 : 40;
        baseFov = w < h ? LENS.tall : LENS.wide;
        camera.fov = baseFov;
        view = viewOf(framing, { width: w, height: h, lens: baseFov, top: frame.top });
        cam.distance = view.distance;
        U.uPlaneDist.value = cam.distance;
        world.pixels.value = (h * ratio) / (2 * Math.tan((baseFov * Math.PI) / 360));
        camera.updateProjectionMatrix();
    }
    setTier(tier);
    world.light(0);

    /** Where the plane is: on the way at `beat`, to the side when it follows a harmony fork. */
    const planeAt = (beat, y, lane) => new THREE.Vector3(pathX(beat) + lane * FORK_X, y, zOf(beat));

    /** How far the voice is ahead of the plane, up. */
    const leadOf = (state) => (state && state.heard !== null ? clamp(state.heard - state.y, -4, 4) * UNIT : 0);

    /** The plane sung to `at`: low over water, a lost voice skims it. Its nose goes first: up or down toward the next note a moment before it's time, while there's a voice to carry it. `resting` on the grass, 0 to 1. */
    function placePlane(at, beat, dt, state, resting = 0) {
        const next = state && state.heard !== null ? course.notes.find((note) => note.beat > beat) : null;
        const soon = next && (next.beat - beat) * course.secondsPerBeat < 0.35 ? clamp(yOf(next.midi) - at.y, -3.1, 3.1) : 0;
        const keel = state ? world.keel(beat) - (1 - takeoff.k) * 1.4 : -Infinity;
        own.fly({ x: at.x, y: at.y, beat, dt, state, lead: leadOf(state), next: soon, wanted: beat >= 0 && !inBreath(course, beat), rest: resting, lean: -feel.bank, keel, camera, distance: cam.distance });
    }
    const streamerFrom = (beat, dt, count, glow, weave = null) => own.trail({ beat, dt, count, glow, weave, pull: Math.max(boost.small.x, boost.full.x), full: boost.full.x, camera });

    // The planes beside it: each at its own voice's height, a wingspan off. In unison they draw in, in harmony the streamers wind round each other.
    const bent = new THREE.Vector3();
    const apart = (sky) => (camera.aspect < 1 ? 1.45 : 2.4) * (1 - (camera.aspect < 1 ? 0.08 : 0.28) * smooth(sky?.close ?? 0));
    const braid = (other, on, turn) => (on < 0.01 ? null : (k, p) => {
        const near = other.links[Math.round(k * (other.links.length - 1))].p;
        const much = smooth(on) * smooth(k * 2.2) * clamp((7 - Math.abs(near.y - p.y)) / 3, 0, 1);
        const round = k * 11 - (still ? 0 : time * 3) + turn;
        return bent.set(p.x + ((near.x - p.x) * 0.5 + Math.cos(round) * 0.2) * much, p.y + ((near.y - p.y) * 0.5 + Math.sin(round) * 0.2) * much, p.z);
    });
    function placeFriends(at, beat, dt, others, sky, heightOf) {
        beside.forEach(({ side, made }, i) => {
            const theirs = others[i] ?? null;
            made.side = side * apart(sky);
            made.fly({ x: at.x, y: heightOf(theirs), beat, dt, state: theirs, lead: leadOf(theirs), wanted: beat >= 0 && !inBreath(course, beat), lean: -feel.bank, keel: world.keel(beat) - (1 - takeoff.k) * 1.4, camera, distance: cam.distance });
            made.trail({ beat, dt, count: Math.max(3, theirs?.streamers ?? 0, sky?.braid > 0.3 ? 8 : 0), weave: braid(own, sky?.braid ?? 0, Math.PI), camera });
        });
    }

    /** The height the plane is drawn at: its own, or for a voice gone over or under the whole song, leaning on the picture's edge. */
    function inPicture(y) {
        const past = (y - framing.middle) * view.pixels;
        const most = past > 0 ? view.center - 30 : view.sinks - view.center; // px from the middle it may go
        const free = Math.min(most - 12, framing.reach * view.pixels + 8);
        const over = Math.abs(past) - free;
        return over <= 0 ? y : framing.middle + (Math.sign(past) * (free + (most - free) * (1 - Math.exp(-over / (most - free))))) / view.pixels;
    }

    // The first picture is composed on its own (flight-world/opening.js): the camera stands where the painter stood till the plane goes, and
    // eases from there into the song's frame.
    const { opening: first } = world;
    const stood = new THREE.Vector3(first.eye.x, floor(first.rest.beat) + first.stand + first.eye.up, first.eye.z);
    const facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(Math.sin(first.eye.yaw), -first.eye.drop, -Math.cos(first.eye.yaw)), new THREE.Vector3(0, 1, 0)));
    const away = () => stood.distanceTo(plane.position);

    /** The camera at `beat`; `grass` (the plane's height at rest) is the opening shot. */
    function cameraFollow(beat, dt, lane, grass = null) {
        spring(cam.lane, lane * FORK_X * 0.5, 2.5, dt);
        // How far the song has taken the camera out of the first picture, 0 to 1.
        const gone = grass !== null ? 0 : takeoff.beat === null ? 1 : takeoff.k;
        const wider = still ? 0 : (2.5 * boost.full.x + feel.wider) * gone;
        const x = pathX(beat) * 0.85 + pathX(beat + 3) * 0.15 + cam.lane.x;
        const z = zOf(beat);
        // The boost's wider lens is from as much further back, so no height moves; the plane's place is exactly that deep in the picture.
        const deep = distanceOf(view, baseFov + wider);
        const turn = Math.atan2((pathX(beat + 4) - x) * 0.5, deep + 14);
        const back = (deep - (pathX(beat) - x) * Math.sin(turn)) / Math.cos(turn);
        U.uPlaneDist.value = back;
        camera.position.set(x, framing.middle + UP + feel.eye, z + back);
        look.set(x + Math.sin(turn) * 28, camera.position.y, camera.position.z - Math.cos(turn) * 28); // level: the lens is shifted, never tipped
        camera.lookAt(look);
        cam.shift = shiftOf(view, framing, camera.position.y) * gone;
        if (gone < 1) {
            U.uPlaneDist.value = THREE.MathUtils.lerp(away(), back, gone);
            camera.position.lerpVectors(stood, camera.position, gone);
            camera.quaternion.slerp(facing, 1 - gone);
        }
        cam.bank = feel.bank * gone;
        shiftLens(baseFov + (lens - baseFov) * (1 - gone) + wider, cam.shift, cam.bank);
    }

    /** The camera's lens, in degrees, how far it's shifted, in half pictures, and how far the picture is rolled round the plane, in radians. */
    function shiftLens(fov, shift, bank = 0) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
        camera.projectionMatrix.elements[9] = -shift;
        if (bank) {
            // Rolled on the sheet itself, round the plane's own upright at the frame's middle, so where the plane flies a pitch keeps its line.
            camera.updateMatrixWorld();
            const px = spot.copy(plane.position).project(camera).x;
            const py = 1 - (2 * view.center) / view.height;
            const [c, s, a] = [Math.cos(bank), Math.sin(bank), camera.aspect];
            lensRoll.set(c, -s / a, 0, px - c * px + (s / a) * py, s * a, c, 0, py - s * a * px - c * py, 0, 0, 1, 0, 0, 0, 0, 1);
            camera.projectionMatrix.premultiply(lensRoll);
        }
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }

    /** The hour, and the world as it is at `beat`, once the camera is placed. */
    function lighting(p, beat, dt = 0, { morning = 0, state = null } = {}) {
        world.light(p, morning);
        world.update({ beat, time, dt, camera, plane: plane.position, state, left: takeoff.beat === null ? 1 : takeoff.start === null ? 0 : takeoff.k });
    }

    /** The plane on the grass before the song: lifting at once with any voice, a ring drawing itself as the note steadies. */
    function rest(dt, { progress = 0, voiced = false } = {}) {
        time += still ? 0 : dt;
        U.uTime.value = time;
        sway += dt;
        keepPace(dt);
        const beat = -course.countIn - 1;
        const grass = ground(pathX(beat), beat) + 0.4;
        const lift = (rest.lift ?? 0) + ((voiced ? 1 : 0) - (rest.lift ?? 0)) * Math.min(1, dt * 4);
        rest.lift = lift;
        takeoff.beat = beat;
        // At rest it sits three-quarters to us on its own bit of ground, its nose to the far peak; the voice levels it.
        const up = still ? (lift < 0.05 ? 0 : 1) : smooth(clamp(lift * 1.6, 0, 1));
        placePlane(planeAt(beat, grass + lift * (1.2 + progress * 1.8), 0), beat, dt, null, 1 - up);
        const { hand } = world.opening;
        const stir = own.breeze * (1 - up); // the wind at a wing's edge, as if it can't wait
        plane.rotation.set(...[[0.34, 'x'], [-0.62 * hand, 'y'], [-0.16 * hand, 'z']].map(([at, axis]) => at + (plane.rotation[axis] - at) * up));
        plane.rotation.x += Math.abs(stir) * 0.03;
        plane.rotation.z += stir * 0.05;
        streamerFrom(beat, dt, 0, false);
        for (const { side, made } of beside) {
            const across = pathX(beat) + side * apart(null);
            made.side = 0;
            made.fly({ x: across, y: ground(across, beat) + 0.4, beat, dt, rest: 1, camera, distance: cam.distance });
            made.mesh.rotation.copy(plane.rotation);
            made.trail({ beat, dt, count: 0, camera });
        }
        liftRing.visible = progress > 0;
        liftRing.position.set(plane.position.x, plane.position.y, plane.position.z - 0.2);
        liftRing.material.uniforms.uDraw.value = progress;
        liftRing.material.uniforms.uLitAmount.value = progress >= 1 ? 1 : 0;
        notesAhead.rest();
        cameraFollow(beat, dt, 0, grass);
        lighting(0, beat, dt);
        U.uRingsIn.value = Math.max(0, U.uRingsIn.value - dt);
        // The held note floods the sheet: the paint runs out past its edges as the singer goes into the picture, and draws back if they stop.
        spring(sheet, voiced || progress >= 1 ? 0.12 + 0.88 * smooth(progress) : 0, voiced ? 7 : 3, dt);
        world.flood(clamp(sheet.x, 0, 1));
    }

    /** Where the plane is along the way: off the grass from standing still, in the song's own time by its first beat. */
    function along(beat) {
        if (takeoff.beat === null || beat >= 0) return beat;
        if (takeoff.start === null) takeoff.start = Math.min(beat, -0.5);
        const span = -takeoff.start;
        const u = clamp((beat - takeoff.start) / span, 0, 1);
        return (2 * u ** 3 - 3 * u ** 2 + 1) * takeoff.beat + (u ** 3 - u ** 2) * span;
    }

    const WASH = 0.45; // seconds a caught ring takes to wash out, less where the notes run quicker
    const DRY = 0.4; // and a missed one to dry up
    const WAIT = 2.1; // how far ahead of the plane a ring waits while its note can still be caught
    const MEET = 0.16; // seconds a caught ring takes to come to the plane
    [rings, forks].forEach((line) => line.forEach((shown, i) => {
        const until = line[i + 1] ? (line[i + 1].over - shown.over) * course.secondsPerBeat : 1;
        shown.wash = clamp(until * 0.8, 0.2, WASH);
    }));
    /**
     * One ring's place and look. To come: its place in the queue. While its note can still be caught it never passes the
     * plane: it slows and waits just ahead, so what's behind the plane is always past. Caught: it floods with light and
     * comes to the plane, then washes out round it. Its note over, uncaught: it dries to a broken line, sinks a little and
     * is gone. Never colour alone: one swells and blooms, the other sags and breaks up. With reduced motion both only fade.
     */
    function showRing(shown, ring, beat, dt, emph, isNext, soon) {
        if (course.free) return;
        const { material, mesh } = shown;
        const u = material.uniforms;
        const side = shown.fork ? FORK_X : 0;
        const planeZ = zOf(beat);
        const place = (ahead) => mesh.position.set(pathX(beat + ahead / BEAT) + side, shown.home.y, planeZ - ahead);
        if (ring.state === 'through' && shown.litAt === null) {
            shown.litAt = sway;
            shown.gap = planeZ - mesh.position.z;
            if (shown.dryAt !== null) {
                // Caught in the moment's grace after its note: it lights where the plane is.
                shown.dryAt = null;
                shown.gap = 0;
                u.uDry.value = 0;
            }
        }
        if (shown.litAt !== null) {
            const since = sway - shown.litAt;
            const k = clamp((since - (still ? 0 : MEET)) / (still ? 0.25 : shown.wash), 0, 1);
            mesh.visible = k < 1;
            if (!still && since <= MEET + dt) place(shown.gap * (1 - smooth(since / MEET)) + 0.05);
            u.uEmph.value = 1;
            u.uFillAmount.value *= 1 - Math.min(1, dt * 14);
            u.uLitAmount.value = still ? 0 : Math.min(1, since / 0.07);
            u.uWash.value = k;
            if (!still) mesh.scale.setScalar(1 + 0.1 * smooth(since / 0.07) + 0.34 * (1 - (1 - k) ** 2));
            return;
        }
        if (shown.dryAt === null && (ring.state !== 'ahead' || beat >= shown.until)) {
            shown.dryAt = sway;
            shown.brush = ring.state !== 'other' && Math.abs(plane.position.y - shown.home.y) <= course.tolerance * UNIT * 2;
        }
        if (shown.dryAt !== null) {
            const k = clamp((sway - shown.dryAt) / DRY, 0, 1);
            mesh.visible = k < 1;
            u.uDry.value = k;
            u.uNext.value = 0;
            u.uFillAmount.value = 0;
            if (!still) {
                mesh.position.y = shown.home.y - 0.45 * k * k;
                mesh.scale.setScalar(1 - 0.08 * k);
                if (shown.brush) mesh.rotation.z = shown.turn + Math.sin(k * 16) * 0.12 * (1 - k); // brushed by: it shivers as it goes
            }
            return;
        }
        const ahead = (shown.over - beat) * BEAT;
        mesh.visible = soon && ahead < 118; // further off it's a dot lost in the haze, and a long song has hundreds
        if (ahead < WAIT + 3) place(WAIT + 0.3 * Math.log1p(Math.exp((ahead - WAIT) / 0.3))); // eased into the wait, never a stop
        u.uEmph.value += (emph - u.uEmph.value) * Math.min(1, dt * 6);
        u.uNext.value += ((isNext ? 1 : 0) - u.uNext.value) * Math.min(1, dt * 7);
        const filled = isNext && Math.abs(plane.position.y - shown.home.y) <= course.tolerance * UNIT ? 1 : 0;
        u.uFillAmount.value += (filled - u.uFillAmount.value) * Math.min(1, dt * 10);
    }

    const streakAt = new THREE.Object3D();

    function update(state, songBeat, dt, others = []) {
        time += still ? 0 : dt;
        U.uTime.value = time;
        sway += dt;
        U.uRingsIn.value = Math.min(1, U.uRingsIn.value + dt * (still ? 10 : 1));
        liftRing.visible = liftRing.visible && U.uRingsIn.value < 1;
        if (liftRing.visible) liftRing.material.uniforms.uWash.value = U.uRingsIn.value;
        if (finished) {
            finishing(dt);
            return;
        }
        keepPace(dt);
        if (sheet.x < 0.999) {
            spring(sheet, 1.02, 6, dt);
            world.flood(clamp(sheet.x, 0, 1));
        }
        const beat = along(songBeat);
        flownTo = beat;
        // The lift-off is one move: the plane's height and the camera's frame leave the grass together, on one curve, and
        // arrive at the first note together, so on the screen the plane only drifts from the one place to the other.
        takeoff.k = takeoff.start === null || songBeat >= 0 ? 1 : smooth((songBeat - takeoff.start) / -takeoff.start);
        if (takeoff.start !== null && !takeoff.from) takeoff.from = { y: own.height.x };
        // On the last note, held steady, the plane climbs gently for as long as it's held.
        const last = course.notes.at(-1);
        climb = beat >= last.beat && state.glow ? climb + dt * 0.9 : climb * (1 - Math.min(1, dt * 2));
        // The rules' height, leading a little toward what's sung to give back the spring's delay.
        const sung = state.heard === null ? state.y : state.y + clamp(state.heard - state.y, -3, 3) * 0.35;
        // A plane sunk in silence skims the grass or the water, never into it. Only ever well under
        // the notes near it, so near a ring the plane is always just where it's sung.
        const under = Math.min(...everyNote([...course.notes, ...course.forks]).filter((note) => note.beat < beat + 3 && note.beat + note.length > beat - 1.5).map((note) => yOf(note.midi)));
        const skim = Math.min(floor(beat) + 0.9, under - course.tolerance * UNIT - 0.9);
        const height = takeoff.k < 1 ? takeoff.from.y + (yOf(sung) - takeoff.from.y) * takeoff.k : yOf(sung) + climb;
        const at = planeAt(beat, takeoff.k < 1 || height > skim + 2 ? inPicture(height) : skim + 0.6 * Math.log1p(Math.exp((height - skim) / 0.6)), state.lane);
        feel.step({
            height: (own.height?.x ?? at.y) - framing.middle, speed: own.height?.v ?? 0,
            held: state.glow, turn: pathX(beat + 0.6) - 2 * pathX(beat) + pathX(beat - 0.6), dt,
        });
        placePlane(at, beat, dt, state);
        const { sky } = state;
        placeFriends(planeAt(beat, 0, 0), beat, dt, others, sky, (theirs) => inPicture(takeoff.k < 1 ? takeoff.from.y + (yOf(theirs?.y ?? sung) - takeoff.from.y) * takeoff.k : yOf(theirs?.y ?? sung)));
        spring(boost.small, state.boost ? 1 : 0, state.boost ? 6 : 3, dt);
        spring(boost.full, state.boost === 'full' ? 1 : 0, state.boost === 'full' ? 3.5 : 2, dt);
        streamerFrom(beat, dt, Math.max(state.streamers, state.boost || sky?.braid > 0.3 ? 8 : sky ? 3 : 0), state.glow, sky && beside[0] ? braid(beside[0].made, sky.braid, 0) : null);
        const shared = sky && beside[0] ? Math.max(sky.close, sky.braid * 0.7) : 0; // one light round both
        const held = Math.max(own.glow * 0.16, boost.full.x * 0.5, shared * 0.45) * (0.66 - 0.3 * U.uDusk.value + 0.34 * U.uNight.value); // over snow or a bright evening it would hide the plane
        aura.visible = held > 0.01;
        aura.material.uniforms.uOn.value = held;
        aura.position.copy(plane.position);
        if (shared) aura.position.lerp(beside[0].made.mesh.position, smooth(shared) * 0.5);
        aura.quaternion.copy(camera.quaternion);
        if (boost.streakMesh) {
            const on = Math.max(boost.small.x * 0.55, boost.full.x, feel.air);
            boost.streakMat.uniforms.uOn.value = on;
            boost.streakMesh.visible = on > 0.02;
            streaks.forEach((streak, i) => {
                streak.ahead -= ((dt * BEAT) / course.secondsPerBeat) * 2.4; // the near layer streams past faster than the way
                if (streak.ahead < -12) streak.ahead += 36;
                streakAt.position.set(at.x + streak.x, framing.middle + streak.y, at.z - streak.ahead);
                streakAt.rotation.x = feel.rise;
                streakAt.scale.set(streak.wide, 1, streak.long);
                streakAt.updateMatrix();
                boost.streakMesh.setMatrixAt(i, streakAt.matrix);
            });
            boost.streakMesh.instanceMatrix.needsUpdate = true;
        }

        // The rings still to come: the next the clearest (one waiting for its note is still the next), two more behind it, the
        // rest faint dots.
        const ahead = [];
        state.rings.forEach((ring, i) => {
            if (ring.state === 'ahead' && beat < rings[i].until) ahead.push(i);
        });
        const emphasis = (i) => [1, 0.68, 0.45][ahead.indexOf(i)] ?? 0.12;
        const next = ahead[0];
        const lastSoon = ahead[15] ?? Infinity; // past the sixteenth to come they'd be dots on dots
        rings.forEach((shown, i) => showRing(shown, state.rings[i], beat, dt, emphasis(i), i === next, i <= lastSoon));
        forks.forEach((shown, i) => showRing(shown, state.forks[i], beat, dt, emphasis(course.forks[i].pair), course.forks[i].pair === next, course.forks[i].pair <= lastSoon));
        for (const event of state.events) {
            if (event.type === 'harmony') {
                burst(beside[0] ? spot.lerpVectors(plane.position, beside[0].made.mesh.position, event.kind === 'light' ? 0 : 0.5) : spot.copy(plane.position));
                own.caught();
            }
            if (event.type !== 'catch') continue;
            const shown = event.fork ? forks[event.index] : rings[event.index];
            burst(spot.set(plane.position.x, shown.home.y, plane.position.z));
            own.caught();
            if (!event.fork && lastOf.has(event.index)) blot(spot, lastOf.get(event.index));
        }
        cameraFollow(beat, dt, state.lane);
        notesAhead.update({ state, beat, ...frame, heightOf: (midi) => heightIn(view, framing, yOf(midi)), on: takeoff.k, dt });

        blots.forEach((b) => {
            const age = Math.min(1, (sway - b.born) / 1.4);
            b.mesh.visible = age < 1;
            b.material.uniforms.uAge.value = age;
            b.mesh.scale.setScalar(still ? 3.4 : 2.4 + 4 * (1 - (1 - age) ** 2));
            b.mesh.quaternion.copy(camera.quaternion);
        });
        clouds.forEach((cloud) => {
            cloud.mesh.visible = Math.abs(cloud.mesh.position.z - at.z + 100) < 130;
            cloud.mesh.quaternion.copy(camera.quaternion);
            if (!still) cloud.mesh.position.x = cloud.home + Math.sin(time * 0.05 + cloud.drift * 6) * 2;
        });
        if (fireflies) fireflies.visible = full;
        flecks.points.visible = full;

        lighting(Math.max(0, beat) / course.beats, beat, dt, { state });
        state.events.length = 0;
    }

    /**
     * Where a pitch at a beat is on the screen now: `{ x, y }`, from 0 to 1, y down from the top (outside them when it's off
     * the screen); `lane` 1 is a harmony path's, to the side. For anything drawn over the picture that has to line up with
     * it. Read it after `update` or `rest`. A ring that waits for its note (showRing) is nearer than its beat's own place.
     */
    function project(beat, midi, lane = 0) {
        spot.set(pathX(beat) + lane * FORK_X, yOf(midi), Math.min(zOf(beat), camera.position.z - 1)).project(camera);
        return { x: spot.x * 0.5 + 0.5, y: 0.5 - spot.y * 0.5 };
    }

    // The ending: night has come. The rings you caught rise and become stars, placed by the beat they were sung on and how
    // high, so the stars are the melody you sang; a stroke of light joins them. Missed rings leave no star.
    let stars = null;
    // The ending's time, in seconds: the rings rise into stars, the tune is left to be read, then (with `sunrise`, for a sky
    // that has one: `dawn` goes 0 to 1) the camera sinks back until the hills hold the lower third and the stars pale.
    const ENDING = { rise: RISE, read: READ, dawn: DAWN_SECONDS };
    let dawn = 0;
    function finish(state, { sung = null } = {}) {
        const caught = [
            ...(sung?.stars ?? []).map(({ beat, midi }) => ({ ring: { state: 'through' }, shown: { beat, midi }, harmony: true, met: true })), // no ring to rise: they only light
            ...state.rings.map((ring, i) => ({ ring, shown: rings[i], harmony: false })),
            ...state.forks.map((ring, i) => ({ ring, shown: forks[i], harmony: true })),
        ].filter((c) => c.ring.state === 'through').sort((a, b) => a.shown.beat - b.shown.beat);
        [...rings, ...forks].forEach((shown) => {
            if (!caught.some((c) => c.shown === shown)) shown.mesh.visible = false;
        });
        const portrait = camera.aspect < 1;
        const endBeat = course.beats + 1;
        const from = camera.position.clone();
        const fromLook = look.clone();
        // The camera only tilts up from where it is and drifts back a little: the land sinks away and the sky fills the frame.
        const half = Math.tan((baseFov * Math.PI) / 360);
        const eye = from.clone().add(new THREE.Vector3(0, 2.5, 3));
        const tilt = Math.atan(half * 0.72);
        const toward = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt));
        const FAR = 140;
        const centre = eye.clone().addScaledVector(toward, FAR);
        const right = new THREE.Vector3(1, 0, 0);
        const up = new THREE.Vector3().crossVectors(right, toward).normalize();
        const tall = FAR * half; // half the picture's height out there
        const W = tall * 2 * camera.aspect * (portrait ? 0.8 : 0.6);
        // A long tune is written in rows, as staves are, or its stars would crowd into one bright block.
        const rows = clamp(Math.round(caught.length / (portrait ? 45 : 70)), 1, 5);
        const H = tall * 2 * (portrait ? 0.22 : 0.3) * (rows > 1 ? 1.25 : 1);
        const lifted = tall * 0.42; // clear of the end's words
        const smaller = Math.min(1, 32 / Math.max(1, caught.length)); // a long song's stars
        const lanterns = Math.ceil(caught.length / 40); // about forty rings rise; in a long song the other stars just light
        /** Where a note is in the sky: along by its beat, up by its pitch, in its row. */
        const inSky = (beat, midi) => {
            const u = clamp(beat / course.beats, 0, 1);
            const v = (midi - course.low) / (course.high - course.low);
            const row = Math.min(rows - 1, Math.floor(u * rows));
            const high = rows === 1 ? v - 0.5 : 0.5 - (row + 0.5) / rows + ((v - 0.5) * 0.8) / rows;
            return { u, v, row, to: centre.clone().addScaledVector(right, (u * rows - row - 0.5) * W).addScaledVector(up, lifted + high * H) };
        };
        const slots = caught.map((c, i) => {
            const { u, v, row, to } = inSky(c.shown.beat, c.shown.midi);
            // Each ring comes back where the valley meets the sky, under its own star, in the order it was sung.
            const from2 = new THREE.Vector3(eye.x + (u - 0.5) * 22 * Math.min(1, camera.aspect), framing.middle - 5 + bump(i, 31) * 0.8, zOf(endBeat) - 16 + bump(i, 33) * 5);
            return { ...c, u, v, x: 2 * (u * rows - row) - 1, row, to, from: from2, rises: !c.met && i % lanterns === 0 };
        });
        for (const slot of slots) {
            if (slot.met) continue;
            const uniforms = slot.shown.material.uniforms;
            uniforms.uWash.value = 0;
            uniforms.uDry.value = 0;
            uniforms.uEmph.value = 1;
            uniforms.uNext.value = 0;
            uniforms.uFillAmount.value = 0;
            uniforms.uLitAmount.value = 0.75;
            uniforms.uDraw.value = 0;
            slot.shown.mesh.visible = false;
        }
        // The stars, and the stroke of light through them.
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(slots.flatMap((s) => [s.to.x, s.to.y, s.to.z]), 3));
        geometry.setAttribute('aHarmony', new THREE.Float32BufferAttribute(slots.map((s) => (sung ? !s.met : s.harmony) ? 1 : 0), 1));
        geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(slots.map((s, i) => arrives(i, slots.length)), 1));
        const material = keep(starMaterial(U, Math.min(renderer.domElement.width, renderer.domElement.height) * (0.028 + 0.042 * smaller)));
        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        points.renderOrder = 10;
        scene.add(points);
        /** A stroke of light through `runs` of places in the sky, drawn left to right; none ever joins two rows, or two runs. */
        const strokeThrough = (runs, color, wide) => {
            const samples = runs.filter((run) => run.length > 1).flatMap((run, n) => new THREE.CatmullRomCurve3(run, false, 'centripetal').getPoints(run.length * 8).map((pt) => Object.assign(pt, { n }))); // on a tight curve, so a leap never loops
            if (!samples.length) return null;
            const together = (a, b) => (samples[a] && samples[b] && samples[a].n === samples[b].n ? a : b);
            const positions = [];
            const uvs = [];
            const index = [];
            const side = new THREE.Vector3();
            samples.forEach((pt, i) => {
                const k = i / (samples.length - 1);
                const w = ((tall * 0.011) / rows ** 0.4) * wide; // as wide on a steep climb as on a level
                side.subVectors(samples[together(i + 1, i)], samples[together(i - 1, i)]).cross(toward).normalize().multiplyScalar(w);
                positions.push(pt.x - side.x, pt.y - side.y, pt.z - side.z, pt.x + side.x, pt.y + side.y, pt.z + side.z);
                uvs.push(k, 0, k, 1);
                if (i && samples[i - 1].n === pt.n) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
            });
            const lineGeometry = keep(new THREE.BufferGeometry());
            lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            lineGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            lineGeometry.setIndex(index);
            const line = new THREE.Mesh(lineGeometry, keep(strokeMaterial(U, color, { light: true })));
            line.material.uniforms.uReveal.value = 0;
            line.material.uniforms.uGlow.value = sung ? 0.8 : 0;
            line.renderOrder = 9;
            line.frustumCulled = false;
            scene.add(line);
            return line;
        };
        const inRows = (list) => Array.from({ length: rows }, (_, row) => list.filter((s) => s.row === row).map((s) => s.to));
        const lines = [strokeThrough(inRows(slots.filter((s) => !s.met)), sung ? 0x5fdccb : 0xffe6a0, 1)];
        // Sung with a friend's flight: theirs in their plane's color, and the line sung beside it, breaths and all, in one's own.
        if (sung) lines.push(strokeThrough(sung.line.flatMap((run) => inRows(run.map(({ beat, midi }) => inSky(beat, midi)))), 0xffa552, 0.6));
        stars = { fov: camera.fov, slots, material, lines: lines.filter(Boolean), beside: beside.map(({ made }) => made.mesh.position.clone().sub(plane.position)), at: 0, seconds: 0, from, fromLook, eye, centre, glide: plane.position.clone(), speed: new THREE.Vector3((pathX(endBeat) - pathX(endBeat - 0.2)) * 5, 0, -BEAT).divideScalar(course.secondsPerBeat) };
        notesAhead.rest();
        farewell.begin({ share: slots.length / Math.max(1, course.notes.length + course.forks.length), seconds: ENDING.rise + ENDING.read - FIRST_LIGHT, center: centre, right, up, tall, aspect: camera.aspect });
        aura.visible = false;
        if (boost.streakMesh) boost.streakMesh.visible = false;
        blots.forEach((b) => (b.mesh.visible = false));
        finished = true;
        lighting(1, course.beats + 1);
        return slots.map((s) => ({ u: s.u, v: s.v, x: s.x, harmony: s.harmony, met: !!s.met })); // `x` -1 to 1 across the sky, for its chime
    }

    function finishing(dt) {
        const s = stars;
        s.seconds += dt;
        s.at = still ? 1 : Math.min(1, s.seconds / ENDING.rise);
        dawn = sunrise ? clamp((s.seconds - (still ? 0 : ENDING.rise) - ENDING.read) / ENDING.dawn, 0, 1) : 0;
        const e = smooth(s.at / 0.8) * (2 - smooth(s.at / 0.8)); // quick to leave the land, long to settle
        camera.position.lerpVectors(s.from, s.eye, e);
        look.lerpVectors(s.fromLook, s.centre, 1 - (1 - e) ** 0.55); // the aim is far off: this keeps the tilt even
        camera.lookAt(look);
        shiftLens(s.fov + (baseFov - s.fov) * e, cam.shift * (1 - e), cam.bank * (1 - e));
        world.frame(camera, dawn);
        U.uClear.value = smooth(s.at / 0.6);
        farewell.update(s.seconds - (still ? 0 : FIRST_LIGHT));
        // The caught rings draw themselves back over the valley, one after another, and float up like lanterns to their stars.
        s.slots.forEach((slot, i) => {
            const end = arrives(i, s.slots.length) + 0.03;
            const k = clamp((s.at - (end - 0.34)) / 0.34, 0, 1);
            if (slot.met) return;
            const { mesh, material } = slot.shown;
            mesh.visible = slot.rises && k > 0 && k < 1;
            if (!mesh.visible) return;
            const way = k * k * (3 - 2 * k);
            mesh.position.lerpVectors(slot.from, slot.to, way ** 2.2); // even on the screen: far off, a unit is small
            mesh.position.y += Math.sin(way * Math.PI) * 1.2;
            // Its size on the screen eases down to its star's.
            const depth = mesh.position.distanceTo(camera.position);
            mesh.scale.setScalar((0.55 - 0.43 * way) * (depth / cam.distance));
            material.uniforms.uDraw.value = Math.min(1, k * 4);
            mesh.quaternion.copy(camera.quaternion);
        });
        s.material.uniforms.uIn.value = still ? 1 : s.at;
        s.material.uniforms.uPale.value = smooth(dawn / 0.5);
        for (const line of s.lines) {
            line.material.uniforms.uPale.value = smooth(dawn / 0.5);
            line.material.uniforms.uReveal.value = clamp((s.at - 0.42) / 0.55, 0, 1) * 1.02;
        }
        // The plane keeps the speed it had, noses up and climbs away into the night.
        s.speed.y += dt * 8;
        if (!still) s.glide.addScaledVector(s.speed, dt);
        plane.position.copy(s.glide);
        spring(own.pitch, 0.75, 3, dt);
        plane.rotation.x = own.pitch.x;
        own.show(s.at < 0.95);
        streamerFrom(flownTo, dt, plane.visible ? 8 * (1 - smooth(s.at / 0.7)) : 0, true);
        beside.forEach(({ made }, i) => {
            made.mesh.position.copy(plane.position).add(s.beside[i]);
            made.mesh.rotation.copy(plane.rotation);
            made.show(plane.visible);
            made.trail({ beat: flownTo, dt, count: 3 * (1 - smooth(s.at / 0.7)), camera });
        });
        if (dawn) world.homeward(plane, camera, dawn);
        lighting(1, course.beats + 1, dt, { morning: dawn });
    }

    function render() {
        if (!paper) {
            renderer.setRenderTarget(null);
            renderer.render(scene, camera);
            // Paint laid over takes its cover from the picture's alpha (OVER), for the paper pass; with none, the page would show through.
            const gl = renderer.getContext();
            gl.colorMask(false, false, false, true);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.colorMask(true, true, true, true);
            return;
        }
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(paperScene, paperCamera);
    }

    const page = paperScene.children[0];
    /** The brushes `what` is painted with, compiled for the sheet they paint on: three.js makes another for another sheet's colors. */
    function compile(what) {
        renderer.setRenderTarget(paper && what !== page ? target : null);
        renderer.compile(what, camera, scene);
        renderer.setRenderTarget(null);
    }

    /** What the ending paints with, made with the rest: the stars and the light through them, a point and a sliver of each. */
    const encore = new THREE.Group();
    {
        const point = keep(new THREE.BufferGeometry());
        point.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -5], 3));
        for (const name of ['aHarmony', 'aSeed']) point.setAttribute(name, new THREE.Float32BufferAttribute([0], 1));
        encore.add(new THREE.Points(point, keep(starMaterial(U, 1))), new THREE.Mesh(own.ribbon.geometry, keep(strokeMaterial(U, 0xffe6a0, { light: true }))));
        encore.visible = false;
        scene.add(encore);
    }
    /** Everything in the scene that's drawn, now or later. */
    const parts = () => {
        const all = [];
        scene.traverse((thing) => (thing.isMesh || thing.isPoints || thing.isLine) && all.push(thing));
        return all;
    };
    const lost = () => renderer.getContext().isContextLost();

    /** Resolves once the graphics chip has done all it was given, without holding up the page. */
    async function caughtUp(breathe) {
        const gl = renderer.getContext();
        const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        for (let i = 0; done && i < 400 && !lost(); i++) {
            await breathe(true);
            if (gl.clientWaitSync(done, 0, 0) !== gl.TIMEOUT_EXPIRED) break;
        }
        if (done) gl.deleteSync(done);
    }

    /** Everything ready before the song (watercolorSceneSoon), and the opening view drawn; `breathe` gives the page its turns. */
    async function warm(breathe) {
        rest(0, {});
        const things = parts();
        for (const thing of [...things, page]) {
            compile(thing);
            await breathe();
        }
        const programs = new Set([...things, page].map((thing) => renderer.properties.get(thing.material).currentProgram).filter(Boolean));
        for (let i = 0; i < 400 && !lost() && [...programs].some((program) => !program.isReady()); i++) await breathe(true);
        easel.brushes.splice(0).forEach((material) => material.dispose()); // the last scene's, now this one has its own hold on them

        // Each shape once with its brush, a few at a time, in one corner pixel of the sheet.
        const seen = new Set();
        const first = things.filter((thing) => {
            const key = `${renderer.properties.get(thing.material).currentProgram?.id}:${thing.geometry.uuid}`;
            return !seen.has(key) && seen.add(key);
        });
        const area = new THREE.Vector4(0, 0, 1, 1);
        while (paper && first.length && !lost()) {
            target.viewport.copy(area);
            target.scissor.copy(area);
            target.scissorTest = true;
            renderer.setRenderTarget(target);
            for (const thing of first.splice(0, 4)) {
                const { geometry } = thing;
                const was = [thing.visible, thing.frustumCulled, geometry.instanceCount];
                Object.assign(thing, { visible: true, frustumCulled: false });
                if (geometry.instanceCount === 0) geometry.instanceCount = 1; // a herd still over the hill
                renderer.render(thing, camera);
                [thing.visible, thing.frustumCulled] = was;
                if (geometry.isInstancedBufferGeometry) geometry.instanceCount = was[2];
            }
            renderer.setRenderTarget(null);
            target.scissorTest = false;
            target.viewport.set(0, 0, target.width, target.height);
            target.scissor.set(0, 0, target.width, target.height);
            await caughtUp(breathe);
        }

        // The opening view, timed to its last pixel: a weak phone starts on what it can draw, instead of stumbling its way there.
        if (lost()) return;
        cost = await priced(breathe);
        if (!lite) setTier(Math.max(tier, startingTier(cost, typeof screen === 'function' ? screen() : screen)));
        rest(0, {});
        render();
    }

    let cost = 0;
    /** What the view costs to draw, in seconds: the best of a few, since a chip at rest takes a moment to wake. */
    async function priced(breathe) {
        const gl = renderer.getContext();
        const pixel = new Uint8Array(4);
        let best = Infinity;
        for (let i = 0, spent = 0; i < 6 && spent < 0.25; i++) {
            const from = performance.now();
            render();
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits for it
            const each = (performance.now() - from) / 1000;
            spent += each;
            best = Math.min(best, each);
            await breathe(true);
        }
        return best;
    }

    /**
     * A flight already under way (the picture was lost, and is back): the plane and the camera are where they'd be by now, not coming
     * up from the grass, what's gone past is past, and nothing blooms twice.
     */
    function join(state) {
        own.reset();
        beside.forEach(({ made }) => made.reset());
        takeoff.beat = null;
        [[rings, state.rings], [forks, state.forks]].forEach(([line, now]) => line.forEach((shown, i) => {
            if (now[i].state === 'through') shown.litAt = -100;
            else if (now[i].state !== 'ahead') shown.dryAt = -100;
        }));
        Object.assign(sheet, { x: 1, v: 0 });
        world.flood(1);
        U.uRingsIn.value = 1;
        liftRing.visible = false;
    }

    return {
        update,
        rest,
        finish,
        resize,
        render,
        project,
        /** The frame on this screen, for a test: px a semitone, the distance to the plane, and where a pitch is, px from the top. */
        framed: () => ({ step: view.pixels * UNIT, distance: view.distance, heightOf: (midi) => heightIn(view, framing, yOf(midi)) }),
        /** How far in from the left the notes to come reach, in CSS px: anything laid over the picture keeps clear of them. */
        notesTo: () => frame.left + reachFor(frame.width, frame.height, frame.left),
        /** All of them at once. */
        compile() {
            compile(scene);
            compile(page);
        },
        warm,
        join,
        painted: () => paper,
        /** What this flight's land takes you through, and when (flight-world/passes.js). */
        passes: world.passes,
        /** For measuring (docs/fly-worlds-plan.md): a tier outright, its pace counted from there. */
        tier(n) {
            keeping = null;
            setTier(n);
        },
        drawn: () => ({ tier, ratio, cost, midi: own.height ? own.height.x / UNIT + course.low : null, programs: renderer.info.programs.length, ...renderer.info.memory }), // and this
        dispose() {
            // One material for each program is held back for the next scene on this canvas (easelFor).
            const held = new Set();
            const programs = new Set();
            for (const { material } of [...parts(), page]) {
                const program = renderer.properties.get(material).currentProgram;
                if (!program || programs.has(program)) continue;
                programs.add(program);
                held.add(material);
            }
            held.forEach((material) => (material.uniforms = {})); // the brush, not the picture it was painting
            easel.brushes.push(...held);
            scene.traverse((thing) => thing.isInstancedMesh && thing.dispose());
            world.dispose(held);
            disposables.forEach((thing) => !held.has(thing) && thing.dispose());
        },
    };
}
