// Evening Kite in watercolor (docs/kite-game-plan.md; Hillel picked it, 2026-12-21: "I like watercolor best but i want it
// more beautiful ... make it breathtaking", then "lets use one look for both and make it great"). The song is a day: a
// bright afternoon at its first note, golden hour, a blazing sunset, and the first stars at its last phrase, tied to the
// song's own position so the last ring lands under them. Painted clouds at several depths (they keep to the
// side), fireflies at dusk, and every
// ring caught going up into the night as a firework. Everything behind the flight, from the land and the light to the paper it's all
// painted on and the sunrise after them, is the song's own world (flight-world/index.js; docs/fly-worlds-plan.md).
// How it moves (the animation review, 2026-12-22): the picture holds and the plane moves in it, one long lens at one
// distance framed by the song itself; what's past dissolves; nothing pops in, out, or between the lens and the plane.
// Our own shaders on three.js, no art files. A phone that can't keep up drops the shadows, the mist and the
// particles, then the paper pass. Kites, birds, hills and sky only, never a person.

import * as THREE from 'three';
import { flightFeel } from './flight-camera.js';
import { inKey } from './flight-key.js';
import { abreast, acrossAt, asideFor, asideOfGroup, between, ceilingAt, distanceOf, frameOf, heightIn, heightOfStep, heightsOf, leaning, midiAtHeight, radiusOf, reachOfRing, shiftOf, staffIn, unitOf, viewOf, WINGS } from './flight-frame.js';
import { pace, startingTier } from './flight-pace.js';
import { dabbed, noDab, timeOf } from './flight-hang.js';
import { flightHeld } from './flight-held.js';
import { flightBangles } from './flight-bangles.js';
import { movesTo, nearRing } from './flight-air.js';
import { flightMiddle, ringAt } from './flight-middle.js';
import { flightHold, QUICK } from './flight-hold.js';
import { byRank, nowNext } from './flight-next.js';
import { homesOf } from './flight-staff.js';
import { clefTo, flightNotes, startOf, staysAt, takenAtLeft, VIOLET } from './flight-notes.js';
import { flightPlanes, NOISE, spring } from './flight-plane.js';
import { pairSearch } from './flight-pair.js';
import { sangLast } from './flight-together.js';
import { flightTwine } from './flight-twine.js';
import { arrives, FIRST_LIGHT, LIGHT, READ, RISE } from './flight-victory.js';
import { nearCloud } from './flight-world/clouds.js';
import { rayAt } from './flight-world/opening.js';
import { startLens } from './flight-world/start-lens.js';
import { DAWN_SECONDS, flightWorldSteps } from './flight-world/index.js';
import { gatheredAt } from './flight-world/line-lights.js';
import { sailing, soaring } from './flight-world/northern.js';
import { LENS } from './flight-world/passes.js';
import { alongWith, APART, farewellFor, scattered, seenRising, sendOff } from './flight-world/wonders/farewell.js';
import { finale } from './flight-world/wonders/finale.js';
import { drawingsFor } from './flight-world/wonders/moments.js';
import { dice, seedOf } from './flight-world/worlds.js';
import { sizeFor, wordsBand } from './flight-words.js';
import { driesAt, everyNote, inBreath, isCaught, isNews, lastBeat, pathX, ringBeat } from './kite-game.js';

const hex = (h) => new THREE.Color(h);

export const BEAT = 3.5; // world units a beat, forward


/** A color as it's to be seen on the next ring, which the shader lifts a little. */
const seenAs = (h) => new THREE.Color().setRGB(...[16, 8, 0].map((by) => Math.max(0, (((h >> by) & 255) / 255 - 0.06) / 1.12)), THREE.LinearSRGBColorSpace);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);

// Paint laid over the picture: it also takes its cover out of the picture's alpha, which the paper pass reads as how much of
// the ink lines behind still shows (they used to be drawn over the clouds).
const OVER = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

const WASH = 0.45; // seconds a caught ring takes to wash out, less where the notes run quicker
const [CLOSE, GOES] = [0.35, 0.12]; // seconds: notes nearer in time than this are a quick run, and there a ring's paint is gone in so many, or they'd lie round the plane together
/** Seconds a caught ring's paint takes to go: `until` the next ring and to the `next` note, in seconds; `kept`, its note is held and gold takes its place. */
export const washOf = (until, next, kept) => (next < CLOSE ? GOES : clamp(until * 0.8, 0.2, kept ? 0.24 : WASH));

/**
 * A ring as a loose brush stroke, always a true circle (`uReach`, its radius; radiusOf in flight-frame.js). Those to come own the picture: violet in its own ink, lilac by night
 * (flight-notes.js, VIOLET), with a soft glow; the very next one the clearest (`uNext`), at most two more behind it
 * (`uEmph`; flight-next.js) and nothing past them; the next fills with light while the sight line runs through it (`uFillAmount`). Caught, it
 * flashes with light (`uLitAmount`), then its paint washes out into the paper (`uWash`). Missed, it never lights: it dries
 * to a broken pencil line and is gone (`uDry`). A harmony fork's ring is teal (`uFork`), with no glow, and nothing else is. `uDraw`
 * draws it round (the liftoff ring). `uDab`: a voice just come inside it, not caught yet: the gold's first touch at the plane's nose, how long and how wet (flight-hang.js).
 */
function ringMaterial(U, seed, { inner, outer, circle, fork = false }) {
    return new THREE.ShaderMaterial({
        ...OVER,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
            ...U, uColor: { value: fork ? hex(0x1f9a99) : seenAs(0x5a2fb8) }, uDuskColor: { value: fork ? hex(0x8ff0dc) : seenAs(0xe2d2ff) }, uFork: { value: fork ? 1 : 0 }, uSeed: { value: seed }, uInner: { value: inner }, uOuter: { value: outer },
            uLitAmount: { value: 0 }, uWash: { value: 0 }, uKept: { value: 0 }, uGilt: { value: 0 }, uRich: { value: 0 }, uDry: { value: 0 }, uEmph: { value: 1 }, uNext: { value: 0 }, uFillAmount: { value: 0 }, uDraw: { value: 1 }, uDab: { value: new THREE.Vector2() },
            uTurn: { value: 0 }, uCircle: { value: circle }, uReach: { value: new THREE.Vector3(circle, circle, circle) },
            uBehind: { value: -1 }, uPlaneAt: { value: new THREE.Vector4(0, 0, 0, 1) }, uFoot: { value: 0 }, // caught: no nearer than this; where the plane is in it, how much that's kept clear, and how far out; and how high the ground is there
        },
        vertexShader: /* glsl */ `
uniform float uTurn, uCircle, uBehind, uFoot; uniform vec3 uReach; varying vec3 vLocal; varying vec2 vTo; varying float vHigh;
void main() {
    vLocal = position;
    // Turned by hand, so no two look alike, and as far up and as far down as a voice counts as in it: its paint as wide all the way round.
    vec2 way = normalize(mat2(cos(uTurn), sin(uTurn), -sin(uTurn), cos(uTurn)) * position.xy);
    vec2 to = way * vec2(uReach.x, way.y > 0.0 ? uReach.y : uReach.z) + way * (length(position.xy) - uCircle);
    vTo = to;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(to, 0.0, 1.0);
    // How high over the ground it's drawn: behind the plane is further along the same line of sight, and that much lower.
    float deep = max(gl_Position.w, projectionMatrix[3][2] / (uBehind + projectionMatrix[2][2]));
    vHigh = mix(cameraPosition.y, (modelMatrix * vec4(to, 0.0, 1.0)).y, deep / gl_Position.w) - uFoot;
    gl_Position.z = max(gl_Position.z, uBehind * gl_Position.w); // flown past, its paint still goes behind the plane, never over it
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor, uDuskColor, uLightColor, uReach; uniform vec4 uPlaneAt; uniform vec2 uDab; uniform float uLitAmount, uGilt, uRich, uWash, uKept, uDry, uNext, uSeed, uNight, uDusk, uEmph, uFillAmount, uDraw, uInner, uOuter, uRingsIn, uStill, uFork, uPlain;
varying vec3 vLocal; varying vec2 vTo; varying float vHigh;
${NOISE}
${VIOLET}
void main() {
    float a = atan(vLocal.y, vLocal.x);
    float r = length(vLocal.xy);
    float t = (r - uInner) / (uOuter - uInner) * 1.45;
    float u = (a + 3.14159) / 6.28318;
    float wobble = noise(vec2(u * 6.0, uSeed)) - 0.5;
    float spread = uWash * (1.0 - uStill) * (1.0 - 0.75 * uGilt);
    float lo = 0.22 + wobble * 0.16 - spread * 0.12, hi = 0.6 + wobble * 0.2 + uNext * 0.05 + uLitAmount * 0.06 + spread * 0.3;
    float soft = 0.06 + uLitAmount * 0.03 + spread * 0.22;
    float stroke = smoothstep(lo - soft, lo + soft, t) * (1.0 - smoothstep(hi - soft, hi + soft, t));
    float gap = fract(u - uSeed);
    stroke *= smoothstep(0.0, 0.05, gap) * mix(0.82, 1.0, smoothstep(0.45, 1.0, gap));
    stroke *= 0.74 + 0.26 * noise(vec2(u * 70.0, t * 5.0 + uSeed));
    stroke *= step(gap, uDraw);
    float dark = uFork > 0.5 ? clamp(smoothstep(0.12, 0.6, uDusk) + uNight, 0.0, 1.0) : lilac(uNight);
    float mid = (lo + hi) * 0.5;
    float edge = 1.0 - smoothstep(0.0, 0.3, min(t - lo, hi - t) / max(hi - lo, 0.01) + 0.14);
    vec3 c = mix((uFork > 0.5 ? uColor : violet(uColor, uDusk)) * mix(vec3(1.0), uLightColor, 0.25), uDuskColor, dark);
    c = mix(c, c * 1.12 + 0.06, uNext);
    // Its ink line: its own color, darker, so it stands off any sky.
    c = mix(c, uFork > 0.5 ? mix(c * 0.42, vec3(0.26, 0.09, 0.14), dark * 0.8) : mix(c * 0.4, NIGHT_INK, dark * 0.8), edge * (0.55 + 0.3 * uNext) * (1.0 - uNight * 0.55) * (1.0 - uWash));
    // The catch: the paint floods with light.
    c = mix(c, mix(vec3(1.0, 0.96, 0.8), mix(mix(vec3(1.0, 0.74, 0.16), vec3(1.0, 0.84, 0.5), max(dark, uWash)), vec3(1.0, 0.60, 0.03), uRich) * (0.94 + 0.16 * wobble), uGilt), uLitAmount * (0.9 - 0.35 * uWash * (1.0 - uGilt)));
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
        alpha *= 1.0 - uKept * (0.5 + 0.5 * uWash); // its note held, the gold takes its place, and no scraps of it are left round that
    }
    // Gold laid thin over blue water or a clear sky goes lime: by day its light is cream wherever it's thin, and gold where it's paint.
    c = mix(c, vec3(1.0, 0.94, 0.88), (1.0 - smoothstep(0.35, 0.85, alpha)) * uLitAmount * (1.0 - dark));
    // Drying out: a grey, broken pencil line.
    float pencil = smoothstep(0.35, 0.5, fract(u * 16.0 + uSeed)) * exp(-pow((t - mid) * 9.0, 2.0)) * 0.6;
    c = mix(c, mix(vec3(0.42, 0.4, 0.44), vec3(0.62, 0.62, 0.72), dark), min(1.0, uDry * 2.0));
    alpha = mix(alpha, pencil, min(1.0, uDry * 2.5)) * (1.0 - smoothstep(0.35, 1.0, uDry));
    // Its glow, a painter's and never a lamp's halo in air: by day the paper left bare round the stroke and its own color run a little way into the
    // wet; by night warm light round it, and a little of that let down on the water under the one to sing. Outside the ring, so the opening stays
    // clear, and only as strong as the ring's turn: more with the plane level with it, most when it's caught. uPlain: the edge and the light alone.
    if (uFork < 0.5) {
        float across = (uOuter - uInner) / 1.45;
        float o = r - (uInner + hi * across), within = (uInner + lo * across) - r;
        float outside = step(0.0, o), inside = step(0.0, within);
        float answer = 1.0 - uStill;
        float strong = 0.75 * mix(1.0, 1.35, dark) * uEmph * uEmph * (mix(0.3, 1.0, uNext) + (0.2 * uFillAmount + 0.35 * uLitAmount) * answer) * pow(1.0 - uWash, 3.0) * (1.0 - min(1.0, uDry * 3.0)) * step(gap, uDraw);
        float reach = 0.6 * mix(1.0, 1.4, dark) * (1.0 + (0.2 * uFillAmount + 0.3 * uLitAmount) * answer);
        float wet = uPlain > 0.5 ? 0.5 : fbm(vLocal.xy * 1.5 + uSeed * 7.0);
        float bare = (1.0 - smoothstep(0.02, 0.3, uWash)) * max(outside * (1.0 - smoothstep(0.03, 0.1 + 0.18 * wet, o)), (1.0 - outside) * inside * (1.0 - smoothstep(0.0, 0.1, within)) * 0.7);
        float light = outside * exp(-o / (reach * 0.75)) + inside * exp(-within / 0.1) * 0.6;
        float run = 0.0, water = 0.0;
        if (uPlain < 0.5) {
            float front = reach * (0.5 + 1.1 * wet);
            run = outside * ((1.0 - smoothstep(front * 0.3, front, o)) * 0.3 + exp(-pow((o - front * 0.8) / 0.06, 2.0)) * 0.1);
            float under = -(vTo.y + uReach.z) - 0.2;
            if (dark > 0.0 && under > 0.0) water = uNext * smoothstep(0.0, 0.35, under) * exp(-under / (reach * 1.1)) * exp(-pow(vTo.x / (uReach.x * 0.75), 2.0)) * smoothstep(0.3, 0.62, noise(vec2(vTo.x * 0.9 + uSeed * 5.0, vTo.y * 6.5)));
        }
        vec3 body = mix(violet(uColor, uDusk), uDuskColor, dark) * 1.12 + 0.06;
        vec3 glow = mix(mix(body, vec3(1.0, 0.98, 0.92), bare), mix(uDuskColor, vec3(1.0, 0.82, 0.52), 0.65), dark);
        float cover = min(0.92, mix(max(bare * 0.85, run), (light + water) * 0.62, dark) * strong) * (1.0 - smoothstep(1.2, 1.9, o));
        if (uPlaneAt.z > 0.0) cover *= smoothstep(0.05, 0.05 + 0.85 * uPlaneAt.z, vHigh); // caught low, its light thins out down to the water, never cut off by it
        c = mix(c, mix(uDuskColor, vec3(1.0, 0.97, 0.88), 0.75) * 1.05, dark * min(1.0, strong) * stroke * 0.6);
        float whole = alpha + cover * (1.0 - alpha);
        c = (c * alpha + glow * cover * (1.0 - alpha)) / max(whole, 0.001);
        alpha = whole;
    }
    // The first tenth of the stroke that will go round the plane (flight-held.js): wet gold from its nose on, its front in bristles, and no light with it.
    if (uDab.y > 0.0) {
        float at = atan(vTo.x, vTo.y) / 6.28318, hair = noise(vec2(t * 13.0 + uSeed * 5.0, at * 12.0 + uSeed * 3.0));
        float there = smoothstep(0.0, 0.008, 0.02 + 0.09 * uDab.x - at - (hair - 0.5) * 0.035 - 0.012 * (t - mid) * (t - mid) * 9.0) * smoothstep(-0.034, -0.004, at + 0.026 * (hair - 0.5));
        float dab = there * smoothstep(lo - 0.16, lo - 0.04, t) * (1.0 - smoothstep(hi + 0.02, hi + 0.16, t)) * smoothstep(0.06, 0.24, hair) * smoothstep(0.0, 0.7, uDab.y) * (1.0 - smoothstep(0.0, 0.3, uWash)); // caught, it goes into the light
        vec3 wet = mix(mix(vec3(0.98, 0.66, 0.08), vec3(1.0, 0.78, 0.36), dark), vec3(1.0, 0.95, 0.74), 0.55 * hair);
        c = mix(c, wet, dab * (1.0 - uLitAmount * 0.6));
        alpha = max(alpha, dab * 0.96);
    }
    // Its light is round the plane, not on it: out to the wings' tips the paper is as it was.
    alpha *= 1.0 - uPlaneAt.z * (1.0 - smoothstep(uPlaneAt.w * 0.92, uPlaneAt.w * 1.2, length(vTo - uPlaneAt.xy) + 0.12 * wobble));
    if (uPlaneAt.z > 0.0) alpha *= smoothstep(0.0, 0.02 + 0.4 * uPlaneAt.z, vHigh); // and its paint goes soft where it comes down to the ground
    alpha *= uRingsIn;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
    });
}

// How planes stand together on the grass before they fly (standTogether; picked by eye, 2026-12-24): this much of the way apart that they fly, and clear of the painting's end by this
// much of half the picture. `behind`, in world units: how far back each other plane is, a wingspan aside. `over`: how far one that stands alone beside the singer's is brought
// toward the middle with it, out of a computer's flowers.
const TOGETHER = { near: 0.75, edge: 0.17, tall: { behind: 1.2, over: 0 }, wide: { behind: 0.5, over: 0.75 } };
const FORK_X = 2.6; // a harmony fork's rings sit this far to the side, like a river parting round an island
const FLECKS = 18; // paper flecks in a catch's burst
const BURSTS = 16; // bursts kept at once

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

/** The canvas done with for good (the game left): its context is given back at once, as a phone allows a page only a few, and again should the phone hand it one it had taken. */
export function putAway(canvas) {
    const easel = easels.get(canvas);
    if (!easel) return;
    easels.delete(canvas);
    canvas.removeEventListener('webglcontextlost', easel.lost);
    easel.brushes.forEach((material) => material.dispose());
    easel.renderer.dispose();
    easel.renderer.forceContextLoss();
    canvas.addEventListener('webglcontextrestored', () => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(), { once: true });
}

/**
 * The paper flight's scene: `update(state, beat, dt)` through the count-in and the flight, `rest(dt, { progress, voiced })`
 * while the plane waits on the grass for the singer's note, `finish(state)` for the ending, each ring caught a firework (it returns
 * them, `{ x, y, size, paints, met }`, for the chimes and the share card), `project(beat, midi)` for where a pitch is on the screen,
 * `join(state)` when it takes over a flight already under way (then `update` at once, before `finish` too: until then it stands at the start), and `render`, `resize`, `dispose`. `lite` starts without the reflection, the particles and the paper pass. `phone` is a small
 * screen's lighter world, `touch` a phone or tablet's fewer pixels; `tier` how much to draw to begin with and `screen` the
 * screen's own frame in seconds (flight-pace.js). `sunrise` lets the ending's camera sink back to the hills once the fireworks
 * are out and the sun come up. `filmed`, for a flight's saved video: the morning comes sooner (moments.js, FILMED). `afar`, for a film: a bridge or an arch is seen from the first, not painted in as it nears. `world` names a world outright (flight-world/worlds.js), else the course's song has
 * its own. `feel` is how much the camera goes with the plane (flight-camera.js: 1 as it is, 0 not at all). `flight`, an unsigned
 * 32-bit number, new each time, makes this flight's own land; left out, it's the song's (the same one every time, for a film or a
 * test). `friends`, `[{ tint, side }]`: planes beside this one, `side` -1 or 1, whose states are `update`'s last argument (flight-together.js); a
 * course that's `free` has no rings. `room()`, CSS px `{ left, right, top, foot, back, edge, corners }`: what's kept clear at either edge (a notch), at the top (Back) and under the lowest note (a video's own foot); the corner of the button at the top left, `{ right, bottom }`; what's behind the screen's own bar at the top, and the places its buttons stand in, `{ left, right, bottom }` each, for the planes to keep under.
 * `card()`: how much of the picture's width, from the left, the end card will stand on (0 where it's at the foot); left out, it's as on a phone on its side.
 * `written`, for whoever reads the staff: real notes on it (flight-written.js, flightWriting), else its lines alone, for the words (flight-words.js).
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
const PIECES = 40; // how many a scene is made in, about: its `yield`s
const BUILT = 0.4; // of the work is making them; the rest is what `warm` does

/**
 * The same scene for a phone: made a slice at a time, so the start card stays quick under a finger, then warmed: every shader
 * compiled, every texture and shape sent, and each thing drawn once out of sight, since a phone's graphics chip only finishes a
 * brush at the first stroke, and in the middle of a song that stroke is a stumble. What the first view costs sets the tier it starts
 * on. Rejects with an AbortError once `signal` says it's no longer wanted, having let go of what it had made. `told(0 to 1)` hears how much of it is done, by
 * what's really made, compiled and drawn: the game's opening fills in by it (js/fly-paper.js).
 */
export async function watercolorSceneSoon(canvas, course, options, { signal = null, told = null } = {}) {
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
        await drawingsFor(course, options.flight, options.world);
        signal?.throwIfAborted();
        const steps = sceneSteps(canvas, course, options, made);
        let step = steps.next();
        for (let made = 1; !step.done; made += step.value ?? 1) { // a small part of one says how small
            told?.(BUILT * Math.min(1, made / PIECES));
            await breathe();
            step = steps.next();
        }
        told?.(BUILT);
        scene = step.value;
        await scene.warm(breathe, (k) => told?.(BUILT + (1 - BUILT) * k));
        return scene;
    } catch (error) {
        if (scene) scene.dispose();
        else made.forEach((thing) => thing.dispose());
        throw error;
    }
}

function* sceneSteps(canvas, course, { world: worldName = undefined, flight = undefined, phone = false, touch = phone, still = false, lite = false, sunup = null, sunrise = false, afar = false, lights = false, filmed = false, canyon = null, feel: strength = undefined, opening = null, tier: startTier = 0, screen = 1 / 60, room = null, friends = [], grid = {}, written = null, held: holding = 'pick', heldBar: holdingBar = null, card = null, foot = null } = {}, disposables = []) {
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
        uNight: { value: 0 }, uDusk: { value: 0 }, uTime: { value: 0 }, uStill: { value: still ? 1 : 0 }, uGlowNight: { value: 0 }, uHaze: { value: 1 }, uRingsIn: { value: 0 }, uPlain: { value: lite ? 1 : 0 }, uClef: { value: 0 }, uTrue: { value: 0 }, uClear: { value: 0 }, uPlaneDist: { value: 14 }, uUnder: { value: 0 },
    };
    // Heights are relative to the course's lowest note, so moving the song to the singer's key never moves the world.
    const UNIT = unitOf(course); // world units a semitone, up, all round
    const yOf = heightsOf(course);
    const stepHeight = heightOfStep(course);
    const zOf = (beat) => -beat * BEAT;
    const bump = (x, z) => {
        const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
        return (s - Math.floor(s)) * 2 - 1;
    };
    // Everything behind the flight: the sky and its hours, the land and its water, the weather, the sunrise and the paper.
    const world = yield* flightWorldSteps(scene, U, { course, world: worldName, seed: flight, phone, still, afar, lights, filmed, red: canyon !== null, arches: !friends.length, rock: canyon, ledges: canyon === 'ledges', opening, ending: sunup, aspect: (canvas.clientWidth || window.innerWidth) / (canvas.clientHeight || window.innerHeight), turns: touch && !afar, picture: { width: canvas.clientWidth || window.innerWidth, height: canvas.clientHeight || window.innerHeight, ...room?.() }, renderer, BEAT, UNIT, made: disposables });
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
    // The rings: the tune's, and the harmony forks' to the side. Each is a circle, a little bigger the wider it's open (hoop), and all of them larger on a wide picture, as the plane is (`resized`).
    let size = 1;
    const circle = course.tolerance * UNIT;
    const [inner, outer] = [circle - 0.18, circle + 0.62];
    const ringGeometry = keep(new THREE.RingGeometry(inner - 0.12, outer + 1.5, 96, 2)); // room for its glow
    const makeRing = (note, i, fork) => {
        const material = keep(ringMaterial(U, ((i * 0.618) % 1) + 0.1 + (fork ? 0.3 : 0), { inner, outer, circle, fork }));
        const mesh = new THREE.Mesh(ringGeometry, material);
        const beat = ringBeat(note);
        mesh.position.set(pathX(beat) + (fork ? FORK_X : 0), yOf(note.midi), zOf(beat));
        material.uniforms.uTurn.value = i * 1.3;
        mesh.renderOrder = 5;
        mesh.visible = !course.free;
        scene.add(mesh);
        return { mesh, material, home: mesh.position.clone(), turn: i * 1.3, midi: note.midi, beat: note.beat, over: beat, ends: note.beat + note.length, until: driesAt(course, note), fork, reach: null, up: circle, down: circle, radius: circle, gap: 0, wash: 0, grown: 0, litAt: null, washAt: null, dryAt: null, brush: false, dab: noDab() };
    };
    const rings = course.notes.map((note, i) => makeRing(note, i, false));
    const forks = course.forks.map((note, i) => makeRing(note, i, true));

    // The liftoff ring, drawn round the plane as the singer's note steadies.
    const liftRing = new THREE.Mesh(ringGeometry, keep(ringMaterial(U, 0.05, { inner, outer, circle })));
    liftRing.material.uniforms.uRingsIn = { value: 1 };
    liftRing.material.uniforms.uNext.value = 1;
    liftRing.renderOrder = 6;
    scene.add(liftRing);

    // The ring that waits ahead of the plane before anything is sung, to say where it's going (Hillel's own start screen, 2026-12-23): in the first picture, between
    // the plane and the far peak, as big there as a ring to come is; it washes out as the first note is asked for.
    const aheadRing = new THREE.Mesh(ringGeometry, keep(ringMaterial(U, 0.31, { inner, outer, circle })));
    aheadRing.material.uniforms.uRingsIn = { value: 1 };
    aheadRing.material.uniforms.uNext.value = 1;
    aheadRing.renderOrder = 6;
    aheadRing.visible = false;
    scene.add(aheadRing);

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
            flecks.positions.set([at.x + flecks.round[j * 2] * size, at.y + flecks.round[j * 2 + 1] * size, at.z], j * 3);
            flecks.born[j] = time;
        }
        flecks.geometry.attributes.position.needsUpdate = true;
        flecks.geometry.attributes.aBorn.needsUpdate = true;
    };

    // The paper airplane and its streamer (flight-plane.js).
    const planes = flightPlanes(U, { scene, keep, still, BEAT, pace: course.secondsPerBeat, roll: dice((flight ?? seedOf(course.song?.id)) ^ 0xa12e) });
    const own = planes.make();
    const plane = own.mesh;
    const onGrass = { over: 0, behind: 0 }; // how far they've all moved over there, in world units, and how far back each other one is
    const beside = friends.map(({ tint, side }) => ({ side, stands: 0, made: planes.make({ tint, light: true }), rise: { climb: 0, from: null, sung: 0, made: false, wave: null } }));
    const bangles = !course.free ? flightBangles(U, { scene, keep, still, most: course.notes.length + course.forks.length }) : null; // the rings caught, worn on the tail
    const twine = beside.length ? flightTwine({ still }) : null; // in harmony the two streamers wind round each other, under the lower plane

    // The light a held note gathers round it: faint on a steady one, full on the boost.
    const aura = new THREE.Mesh(keep(new THREE.PlaneGeometry(7.5, 7.5)), keep(new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        // Light and nothing else: the picture's alpha tells the paper (paper.js) what lies loosely over the sky, and a disc of 1 there showed as a dark dome.
        blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        uniforms: { uOn: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform float uOn; varying vec2 vUv;
            void main() { float r = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.2) * uOn; if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a, 1.0); }`,
    })));
    aura.renderOrder = 6;
    aura.visible = false;
    scene.add(aura);

    // A quiet song's rings on their way up: each loses its outline as it leaves the tail and goes on as a soft light, to be a star.
    const SOFTENS = 0.4; // seconds
    const softAt = new THREE.Matrix4();
    const RISEN = Math.ceil((1.1 * RISE) / APART); // as many as there can be
    const softly = farewellFor(course.song) === 'stars' && !still ? new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({
        ...OVER, depthTest: false,
        vertexShader: /* glsl */ `attribute float aThere; varying vec2 vAt; varying float vThere; void main() { vAt = position.xy; vThere = aThere; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `varying vec2 vAt; varying float vThere;
            void main() { float r = dot(vAt, vAt); float a = (0.8 * exp(-r * 16.0) + 0.34 * exp(-r * 3.6)) * (1.0 - smoothstep(0.55, 1.0, r)) * vThere; if (a < 0.006) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.80, 0.46), vec3(1.0, 0.96, 0.84), exp(-r * 12.0)), a); }`,
    })), RISEN) : null;
    if (softly) {
        softly.geometry.setAttribute('aThere', new THREE.InstancedBufferAttribute(new Float32Array(RISEN), 1));
        softly.renderOrder = 5;
        softly.frustumCulled = softly.visible = false;
        scene.add(softly);
    }

    // A note held (flight-hold.js), and its light (flight-held.js); `held` says how it moves, and null has none: a caught ring only washes out. Sung freely
    // with a friend, there are no rings to keep.
    const hold = holding && !course.free ? flightHold(course, { written: true }) : null;
    const heldNote = hold ? flightHeld(U, { scene, keep, still, moves: holding, bar: holdingBar, round: true }) : null;

    // The notes to come, at the right edge, at the heights they're sung at.
    const notesAhead = flightNotes(U, course, { keep, still, written, ...grid });
    scene.add(notesAhead.mesh);

    // The night's farewell: the rings' own fireworks and the great ones, or for a quiet song soft lights and falling stars.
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
    const wash = keep(new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
    const wet = keep(new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
    const washMat = world.wash(target);
    const wetMat = world.wet(wash);
    const paperMat = world.paper(target, camera, wash, wet);
    const paperScene = new THREE.Scene();
    const sheetShape = keep(new THREE.PlaneGeometry(2, 2));
    paperScene.add(new THREE.Mesh(sheetShape, paperMat));
    /** What's painted before it, each on its own smaller sheet: [the sheet, what paints it, how many times smaller]. */
    const before = [[wash, washMat, 2], [wet, wetMat, 8]].map(([on, material, by]) => ({ on, by, material, scene: new THREE.Scene().add(new THREE.Mesh(sheetShape, material)) }));
    const paperCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Four tiers (docs/fly-worlds-plan.md): everything; half the grass, no shadows and fewer pixels; no grass or mist, and fewer still; and
    // the fewest that still read as paint. The one a phone starts on comes from what its first view costs (warm), and it steps down
    // from there with nothing said when it can't keep up (flight-pace.js).
    const FINE = ratio;
    let keeping = null;
    function setTier(n, gently = false) {
        tier = n;
        full = tier < 2;
        U.uPlain.value = full && !lite ? 0 : 1; // the rings' glow, simpler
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
    let framing = frameOf(course);
    let view = null; // of it, on this screen
    let spread = null; // how the planes are laid across it (flight-frame.js, abreast)
    const sheet = { x: 0, v: 0 }; // how much of the first picture's paper is flooded
    const feel = flightFeel({ reach: framing.reach, still, strength }); // how the eye and the plane answer the voice (flight-camera.js)
    const cam = { distance: 14, shift: 0, aside: 0, group: null, bank: 0, lane: { x: 0, v: 0 }, wide: { x: 0, v: 0 } };
    const takeoff = { beat: null, from: null, start: null, k: 1, size: 1, hung: null }; // from the grass into the song's own time, with no cut
    let baseFov = 60;
    let lens = 54; // the first picture's own, that it was composed for
    let finished = false;
    let sway = 0;
    const rise = { climb: 0, from: null, sung: 0, made: false, wave: null, brushed: 0 }; // on the last note and after it (risen)
    let flownTo = 0;
    let returning = false; // on its way back to an earlier beat (`back`): what's behind it now is ahead of it again
    const look = new THREE.Vector3();
    const spot = new THREE.Vector3();
    const lensRoll = new THREE.Matrix4();
    // The boost: faked speed, never re-timed rings: strokes of wind, a straighter streamer and, on the full one, a lens a touch wider.
    const boost = { small: { x: 0, v: 0 }, full: { x: 0, v: 0 } };
    const CARRIES = 0.7; // how strong the wind's strokes are as the song comes to the singer's key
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

    const frame = { width: 1, height: 1, left: 0, right: 0, top: 0, edge: 0, corners: [] }; // the picture in CSS px, and what's kept clear at its edges
    let moved = null; // the picture as the song comes to the singer's key (flight-key.js), and from then on: `between`, with how far it is, `u`; null till then
    const staffNow = () => moved?.staff ?? staffIn(course);
    /** A length that goes by a staff's own width, on its way from the one key's to the other's. */
    const byStaff = (long) => (moved ? THREE.MathUtils.lerp(...moved.staffs.map(long), moved.u) : long(staffIn(course)));
    const levelNow = (step) => (moved?.heightOf ?? stepHeight)(step);
    /** Hung again for a key it's on its way to, or, gone back to an earlier line, for the one it had there. */
    function keyed({ moves }, beat) {
        const last = moves.at(-1);
        if (!last && !moved) return;
        const to = moves.reduce((sum, { by }) => sum + by, 0);
        const u = last ? smooth(clamp((beat - last.from) / (last.to - last.from), 0, 1)) : 1;
        if (moved && moved.to === to && moved.u === u) return;
        moved = last ? Object.assign(between(course, inKey(course, to - last.by), inKey(course, to), u), { to, u }) : null;
        hang();
    }
    /** The song hung on its staff on this screen: once it's in the singer's own key, its notes are at other places on the five lines. */
    function hang() {
        // Their places are the same in every key (heights are over the song's own floor), but not what each reaches, so a ring never keeps the old key's note (2026-12-24).
        [[rings, course.notes], [forks, course.forks]].forEach(([line, notes]) => line.forEach((shown, i) => Object.assign(shown, { midi: notes[i].midi, reach: null })));
        const screen = { width: frame.width, height: frame.height, lens: baseFov, top: frame.top, foot: frame.foot };
        framing = moved?.frame ?? frameOf(course);
        view = moved?.view(screen) ?? viewOf(framing, screen);
        cam.distance = view.distance;
        view.holds = 1;
        resized(takeoff.k < 1 && takeoff.start !== null ? size : view.size);
        world.fits(frame);
        view.corners = [{ left: 0, right: frame.width, bottom: frame.edge }, ...frame.corners];
        const [sides, start] = [friends.map(({ side }) => side), startOf(frame)];
        const free = grid.shown === false ? { from: 0, start: frame.width } : { from: byStaff((staff) => clefTo(frame, staff)), start }; // across, what the planes have to themselves
        spread = abreast(view, sides, free);
        cam.aside = grid.shown === false ? 0 : asideFor({ ...frame, ring: circle * view.pixels, start }) * (beside.length ? 0.5 : 1);
        // Words that scroll in come at one speed, so the plane stays at one place across, wherever the way winds; on a phone, for their sake, near the clef (flight-notes.js).
        // With planes beside it, there too, unless those on its left need more.
        const near = Math.max(byStaff((staff) => staysAt(frame, staff, circle * view.pixels)), beside.length ? free.from - spread.left * view.pixels : 0);
        cam.stays = grid.shown === false ? null : (beside.length ? frame.width < frame.height : frame.width < 700 || frame.width < frame.height) ? near : frame.width / 2 - cam.aside;
        cam.group = cam.stays === null && beside.length && frame.width < frame.height ? { ...free, width: frame.width, middle: spread.middle * view.pixels } : null;
    }
    /** The plane, its rings and its tail so much larger than on a phone. With the song hung again for the singer's own key it may be another size, come to on the way up from the grass. */
    function resized(to) {
        if (finished || to === size) return;
        size = to;
        planes.size = U.uWing.value = size;
        if (bangles) bangles.size = size;
        if (twine) twine.size = size;
        aura.scale.setScalar(size);
    }
    function resize() {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        // Only when it's another size: setting a canvas's size clears it, and what's on it may still be looked at.
        if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
            renderer.setPixelRatio(ratio);
            renderer.setSize(w, h, false);
        }
        target.setSize(Math.round(w * ratio), Math.round(h * ratio));
        before.forEach(({ on, by }) => on.setSize(Math.max(1, Math.round((w * ratio) / by)), Math.max(1, Math.round((h * ratio) / by))));
        const brush = Math.max(1, ratio) / ratio; // CSS px of a stroke, in the picture's own
        washMat.uniforms.uStep.value.set((1.15 * brush) / w, (1.15 * brush) / h);
        wetMat.uniforms.uStep.value.set((7 * brush) / w, (7 * brush) / h);
        paperMat.uniforms.uRes.value.set(w * ratio, h * ratio);
        paperMat.uniforms.uScale.value = Math.max(1, ratio);
        paperMat.uniforms.uAspect.value = w / h;
        Object.assign(frame, { width: w, height: h, left: 0, right: 0, foot: 0, back: null, edge: 0, corners: [], ...room?.() });
        camera.aspect = w / h;
        lens = w < h ? 54 : 40;
        baseFov = w < h ? LENS.tall : LENS.wide;
        camera.fov = baseFov;
        hang();
        U.uPlaneDist.value = cam.distance;
        world.pixels.value = (h * ratio) / (2 * Math.tan((baseFov * Math.PI) / 360));
        camera.updateProjectionMatrix();
    }
    setTier(tier);
    world.light(0);

    /** On a phone on its side the end card stands at the left (views/kite.js, LOW_CARD): how far in it comes, a share of the picture's width. A film has no card. */
    const cardEdge = () => (card ? cardShare() / 2 : afar || frame.height >= 500 ? 0 : (Math.max(16, frame.left) + 300) / frame.width);
    /**
     * The game says it itself (`card`, asked as it's needed), on a computer too: the share of the width from the left that the end card takes. The lens moves
     * over by as much, so what was the middle of the picture is the middle of what's free. Along the camera's own middle that leaves half as much under the card.
     */
    const cardShare = () => (afar ? 0 : clamp(card?.() ?? 0, 0, 0.6));

    /**
     * And on a phone held upright, where the card stands at the foot (`foot`, asked as the morning begins: the share of the height it takes, 0 for none): how far
     * the picture goes up for the plane to lie clear over it, in half pictures. No more than it takes, so the sky keeps its place.
     */
    function liftOver(s) {
        const share = camera.aspect < 1 ? clamp(foot?.() ?? 0, 0, 0.7) : 0;
        const at = share ? world.rests(camera, s.size) : null;
        if (!at) return 0; // nobody lands over the sea
        const seen = camera.clone(); // as it will look at the end of the morning, before the picture goes up
        world.frame(seen, 1);
        seen.updateMatrixWorld();
        const [size, all] = s.pair ? [s.pair.at.size * s.pair.shrink, [s.pair.own, s.pair.its]] : [at.size, [at]];
        const lowest = Math.min(...all.map(({ x, y, z }) => spot.set(x, y - 0.3 * size, z + 0.5 * size).project(seen).y));
        return clamp(2 * share - 1 + CLEAR_OF_CARD - lowest, 0, MOST_UP);
    }

    /** Where the plane is: on the way at `beat`, to the side when it follows a harmony fork. */
    const planeAt = (beat, y, lane) => new THREE.Vector3(pathX(beat) + lane * FORK_X, y, zOf(beat));

    /** A singer's own height as it's drawn: the rules', less what a vibrato swings it, which goes down the streamer instead (flight-wave.js). */
    const steadyOf = (state) => state.y - state.wave.bob;
    const leads = { course, lift: 0 }; // the part whose rings are drawn
    /** Its height for a voice at `midi`: in its ring as in tune as it's sung (flight-middle.js), and sung freely as high as it's sung. `line` is that plane's own, and `part` what it sings: null, not known. */
    const heightFor = (state, beat, midi, line, dt, part = leads) => {
        const on = !course.free ? ringAt(state, part, beat) : null;
        if (!on) return yOf(midi);
        const radius = (part === leads ? (on.fork ? forks : rings)[on.index].radius ?? circle : radiusOf(reachOfRing(course, on.midi, on.reach), circle)) * size; // theirs has no ring drawn
        line.middle ??= flightMiddle({ heightOf: yOf, unit: UNIT });
        return line.middle.at({ sung: midi, midi: on.midi, note: on.note, reach: on.reach, radius, dt });
    };
    /** How far the voice is ahead of the plane, up, in semitones. */
    const aheadOf = (state) => (state && state.heard !== null ? clamp(state.heard - state.wave.swing - steadyOf(state), -4, 4) : 0);
    /** The height its nose points to, `y` the height it's drawn at: by its own part (flight-air.js, movesTo), whose rings lead or not. */
    const aimOf = (state, y, beat, part = leads) => (state ? y + clamp(movesTo({ ahead: aheadOf(state), from: steadyOf(state), heard: state.heard, soon: state.soon, part, beat }), -7, 7) * UNIT : y);

    /** The plane sung to `at`: low over water, a lost voice skims it. Its nose goes with the voice's own rise and fall (flight-air.js, TILT). `resting` on the grass, 0 to 1. */
    function placePlane(at, beat, dt, state, resting = 0) {
        const keel = state ? world.keel(beat) - (1 - takeoff.k) * 1.4 : -Infinity;
        own.fly({ x: at.x, y: at.y, beat, dt, state, aim: aimOf(state, at.y, beat), wanted: beat >= 0 && !inBreath(course, beat), near: nearRing(leads, beat), rest: resting, lean: -feel.bank, keel, camera, distance: cam.distance });
    }
    /** What a line's last note, held, has come to (flight-world/line-lights.js), while `note` is that one, or none is held any more; null for any other. */
    const finaleOf = (note) => {
        const finale = world.finale();
        return finale && (!note || lineOf(note.beat) === finale.line) ? finale : null;
    };
    const lineOf = (beat) => Math.max(0, phrases.findLastIndex(({ start }) => beat >= start - 0.01));
    // Held to the end of a line the tail streams out long and wide, and as it lets go it snaps out straight.
    const stream = { x: 0, v: 0 };
    function streaming(dt) {
        const finale = world.finale();
        const snaps = finale?.since != null ? 1 - smooth((finale.since - 0.25) / 0.5) : 0;
        spring(stream, !finale || still ? 0 : finale.since === null ? 0.75 * smooth(finale.gathers * 2.5) * (0.5 + 0.5 * finale.much) : 1.35 * snaps, snaps ? 9 : 3, dt);
    }
    const streamerFrom = (beat, dt, count, glow, weave = null, wave = null) => own.trail({ beat, dt, count, glow, weave, wave, needs: bangles?.long ?? 0, clear: beside[0] ? -beside[0].side : cam.aside > 0 && stream.x < 0.02 ? -1 : 0, within: withinStaff(), pull: Math.max(boost.small.x, boost.full.x), stream: clamp(stream.x, 0, 1.4), full: boost.full.x, camera, view });

    // The ribbons keep to the picture between the clef and the notes, whichever way the way bends: on a phone they go round the wings on the side away from it, and
    // what would still cross is drawn giving way (flight-plane.js, `within`). As the staff comes in and goes, so does that.
    const seenBy = new THREE.Matrix4();
    function withinStaff() {
        const there = smooth(notesAhead.laid);
        if (there < 0.01) return null;
        camera.updateMatrixWorld();
        seenBy.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        const at = (px, off) => THREE.MathUtils.lerp(off, (2 * px) / frame.width - 1, there);
        return { seen: seenBy.elements, from: at(byStaff((staff) => clefTo(frame, staff)), -1.6), x: at(startOf(frame), 1.6) };
    }

    // The planes beside it: each at its own voice's height, a wingspan off. In unison they draw in, in harmony the streamers wind round each other.
    const apart = (sky) => spread.apart * (1 - (camera.aspect < 1 ? 0.08 : 0.28) * smooth(sky?.close ?? 0));
    const ties = [new THREE.Vector3(), new THREE.Vector3()];
    /** Both streamers' winding for this frame, `on` 0 to 1, once both planes are where they're drawn. */
    function wind(on, dt) {
        if (!twine) return;
        own.tied(ties[0]);
        beside[0].made.tied(ties[1]);
        twine.step({ feet: ties, eye: camera.position, on, dt });
    }
    function placeFriends(at, beat, dt, sky, flown) {
        beside.forEach(({ side, made }, i) => {
            const { theirs = null, y } = flown[i];
            made.side = THREE.MathUtils.lerp(onGrass.over + beside[i].stands, side * apart(sky), takeoff.k);
            made.back = Math.abs(side) * onGrass.behind * (1 - takeoff.k);
            const part = theirs?.flies ?? null;
            made.fly({ x: at.x, y, beat, dt, state: theirs, aim: aimOf(theirs, y, beat, part), wanted: beat >= 0 && !inBreath(part?.course ?? course, beat), near: nearRing(part, beat), lean: -feel.bank, keel: world.keel(beat) - (1 - takeoff.k) * 1.4, camera, distance: cam.distance });
        });
        wind(sky?.braid ?? 0, dt);
        beside.forEach(({ side, made, rise: theirs }, i) => {
            theirs.wave = flown[i].theirs?.wave ?? null;
            made.trail({ beat, dt, count: Math.max(3, flown[i].theirs?.streamers ?? 0, sky?.braid > 0.3 ? 8 : 0), weave: i ? null : twine.weave(1), wave: theirs.wave, clear: side, within: withinStaff(), camera, view });
        });
    }

    /**
     * A plane's height on the last note and after it, its voice at `midi`: it climbs gently for as long as the note is held, and once that's been
     * caught (sung freely with a friend, where there's none to catch, really sung by that voice) it climbs on when the voice lets go, never sinking as it does in a silence. Only the picture: the rules' own height is as it was.
     */
    function risen(own, state, beat, midi, dt, part = leads) {
        const last = (part?.course ?? course).notes.at(-1);
        own.made = course.free ? sangLast(own, course, { beat, heard: state.heard, dt }) : state.rings.at(-1).state === 'through';
        const home = beat >= last.beat && own.made && (state.heard === null || beat >= last.beat + last.length);
        own.from = home ? Math.max(own.from ?? midi, midi) : null;
        own.climb = home || (beat >= last.beat && state.glow) ? own.climb + dt * 0.9 : own.climb * (1 - Math.min(1, dt * 2));
        return heightFor(state, beat, own.from ?? midi, own, dt, part) + own.climb;
    }

    /** The height a plane (`made`, flight-plane.js) is drawn at for `y`: all of it, nose and wings, in the picture and under the buttons (flight-frame.js). */
    function inPicture(y, made) {
        const { x, z } = made.mesh.position;
        const across = (spot.set(x, y, z).project(camera).x * 0.5 + 0.5) * frame.width; // where it was a moment ago
        const nose = 0.1 + Math.max(0.5, 1.33 * Math.sin(made.pitch.x));
        return leaning(view, framing, y, ceilingAt(view, across, view.corners, nose), made === own && !course.free);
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
        if (cam.group) {
            shiftLens(baseFov + wider, cam.shift);
            camera.updateMatrixWorld();
            cam.aside = asideOfGroup({ ...cam.group, x: ((spot.copy(plane.position).project(camera).x + 1) / 2) * frame.width });
        }
        if (cam.stays) cam.aside = acrossAt(view, beat) - cam.stays;
        cam.across = ((2 * cam.aside) / frame.width) * gone;
        if (gone < 1) {
            U.uPlaneDist.value = THREE.MathUtils.lerp(away(), back, gone);
            camera.position.lerpVectors(stood, camera.position, gone);
            camera.quaternion.slerp(facing, 1 - gone);
        }
        cam.bank = feel.bank * gone;
        const fov = baseFov + (lens - baseFov) * (1 - gone) + wider;
        const held = words.lens ? smooth(words.k) * (1 - gone) : 0; // the start's own hold on it (flight-world/start-lens.js), let go as the first note is asked for
        if (!held) return shiftLens(fov, cam.shift, cam.bank, cam.across);
        const { zoom, x: aside, y: down } = words.lens;
        shiftLens((Math.atan(Math.tan((fov * Math.PI) / 360) / (1 + (zoom - 1) * held)) * 360) / Math.PI, cam.shift - ((2 * down) / frame.height) * held, cam.bank, cam.across - ((2 * aside) / frame.width) * held);
    }

    /** The camera's lens, in degrees, how far it's shifted up and to the right, in half pictures, and how far the picture is rolled round the plane, in radians. */
    function shiftLens(fov, shift, bank = 0, across = 0) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
        camera.projectionMatrix.elements[9] = -shift;
        camera.projectionMatrix.elements[8] = across;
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

    /** What a rib of the Red Canyon (flight-world/canyon.js, `leftOf`) and the Light Tube's walls (flight-world/wonders/rare-sky-tube.js) may never hide: the plane, and the rings to come, `[x, y, z, r]` each. */
    const inTheWay = () => {
        const of = ({ position: { x, y, z } }, r) => [x, y, z, r];
        const goes = ({ litAt, dryAt }) => { const at = litAt ?? dryAt; return at === null ? 1 : 1 - smooth((sway - at) / 0.45); }; // one that's over lets go of the rock by degrees, never at once
        const now = rings.filter((ring) => ring.mesh.visible && goes(ring) > 0.01).sort((a, b) => a.over - b.over);
        const some = [...now.filter((ring) => goes(ring) === 1).slice(0, 3), ...now.filter((ring) => goes(ring) < 1).slice(-1)];
        const last = some.at(-1);
        const shown = last && goes(last) < 1 ? [...some.slice(0, -1).slice(0, 2), last] : some;
        return [of(plane, 1.35 * size), ...shown.map((ring) => of(ring.mesh, ((ring.radius + BRUSH) * size + 0.35) * smooth(ring.grown) * goes(ring)))];
    };
    /** And beside it: the friends' planes, and a harmony's next ring. */
    const besideIt = () => [
        ...beside.filter(({ made }) => made.mesh.visible).map(({ made: { mesh: { position: { x, y, z } } } }) => [x, y, z, 1.35 * size]),
        ...forks.filter(({ mesh }) => mesh.visible).sort((a, b) => a.over - b.over).slice(0, 1).map(({ mesh: { position: { x, y, z } }, radius }) => [x, y, z, (radius + BRUSH) * size + 0.35]),
    ];
    /** The hour, and the world as it is at `beat`, once the camera is placed. */
    /** The ring round the plane while a note is held, for what goes out from it (flight-world/lets-go.js). */
    const roundNow = () => {
        const at = heldNote?.at();
        return at ? { at, radius: heldNote.radius, others: beside.map(({ made }) => made.mesh.position) } : null;
    };
    const [inWords, begunOn] = [wordsBand(course), course.notes[0]?.midi ?? 0];
    /** Where the words are in the picture at `beat`, `[left, foot, top, how much]`, each -1 to 1: from the plane to the right edge, a word's height over the highest and under the lowest. */
    function bandAt(beat) {
        const { low, high, on } = inWords(beat);
        const moved = (course.notes[0]?.midi ?? 0) - begunOn; // to the singer's own key, as it lifts off
        const at = (midi) => heightIn(view, framing, yOf(midi));
        const word = 1.34 * sizeFor({ width: frame.width, height: frame.height, heightOf: at });
        const up = (px) => 1 - (2 * px) / frame.height;
        return [(2 * wingAt()) / frame.width - 1, up(at(low + moved) + word), up(at(high + moved) - word), on];
    }
    function lighting(p, beat, dt = 0, { morning = 0, state = null, sung = beat } = {}) {
        world.light(p, morning);
        world.update({ beat, sung, time, dt, camera, plane: plane.position, state, seen: state && world.ribbed(beat) ? inTheWay() : [], friends: state && world.ribbed(beat) ? besideIt() : [], hold, brushed: state ? rise.brushed : 0, round: roundNow(), ring: circle * size, band: state ? bandAt(sung) : null, sails: ending && world.waits && !still ? sailing(ending.seconds, ENDING.light) : 0, left: takeoff.beat === null ? 1 : takeoff.start === null ? 0 : takeoff.k });
    }

    /**
     * How the planes stand on the grass before they fly: each beside the singer's a little behind it, and all of them moved over together from where the one would
     * stand (`onGrass.over`) when the painted part of the sheet ends too close by. Whole, and none in front of another. The camera holds still for it.
     */
    function standTogether(beat) {
        if (!beside.length) return;
        cameraFollow(beat, 0, 0, 0); // where the painter stands, before anything is put down
        camera.updateMatrixWorld();
        const y = ground(pathX(beat), beat);
        const at = spot.set(pathX(beat), y, zOf(beat)).project(camera).x;
        const unit = spot.set(pathX(beat) + 1, y, zOf(beat)).project(camera).x - at; // of the picture, half of it 1
        const how = frame.width < frame.height ? TOGETHER.tall : TOGETHER.wide;
        const far = apart(null) * TOGETHER.near;
        const most = (way) => Math.max(0, ...beside.map(({ side }) => side * way)) * far;
        const room = (way) => (1 - TOGETHER.edge - at * way) / unit - WINGS * size; // from there to the painting's end that way
        const short = (way) => Math.max(0, most(way) - room(way));
        const aside = frame.height >= 500 && beside.length === 1 ? -beside[0].side * how.over : 0; // a phone on its side has its words there
        onGrass.behind = how.behind;
        onGrass.over = clamp(short(-1) - short(1) || aside, -Math.max(0, room(-1) - most(-1)), Math.max(0, room(1) - most(1)));
        for (const one of beside) {
            const way = Math.sign(one.side);
            one.stands = one.side * far * clamp((room(way) - onGrass.over * way) / most(way), 0.5, 1);
            one.made.back = Math.abs(one.side) * how.behind;
        }
    }
    // Room on the picture for the start's words, and the ring that goes with them: all there (1) while they are, gone in half a second once the first note is asked for.
    const words = { on: 0, k: 0, ring: false, lens: null };
    function makeRoom(title, foot) {
        world.words(smooth(words.k), title, foot);
        aheadRing.visible = words.ring && words.k > 0;
        aheadRing.material.uniforms.uWash.value = 1 - words.k;
    }
    /** `on`: the start's words are there. `title`, `foot`: where, as CSS px `{ left, top, right, bottom }` on the canvas, or null; `ring`: the one ahead too; `clear`: what the plane is to be clear of, `{ title, button, beside }` as they stand (start-lens.js). False when there's no paper to open. */
    function wordsHere(on, { title = null, foot = null, ring = true, clear = null } = {}) {
        const [w, h] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
        const place = (box) => box && [(box.left + box.right) / 2 / w, 1 - (box.top + box.bottom) / 2 / h, (box.right - box.left) / 2 / w, (box.bottom - box.top) / 2 / h];
        words.on = words.k = on ? 1 : 0;
        words.ring = ring;
        if (on) {
            const { eye, frame: seen, plane: [x, y], hand } = first;
            const at = x + 0.4 * ((seen.tall ? 0.42 : 0.33) - x);
            const way = rayAt(eye, seen, at * hand, Math.min(y - 0.2, seen.tall ? 0.52 : 0.56));
            const far = first.away * 1.25;
            const big = (seen.tall ? 0.27 : 0.12) * seen.wide;
            aheadRing.position.set(stood.x + way[0] * far, stood.y + way[1] * far, stood.z + way[2] * far);
            aheadRing.quaternion.copy(facing);
            aheadRing.scale.setScalar((big * far) / circle);
            words.lens = null;
            rest(0, {}); // on its grass, through the picture's own lens
            if (clear) holdClear(clear, far);
        }
        makeRoom(place(title), place(foot));
        return !!paper;
    }
    /** The plane whole and clear of the start's button, and the ring ahead of it in what's left (flight-world/start-lens.js). */
    function holdClear({ title, button, beside }, far) {
        const { width, height } = frame;
        const at = (point) => {
            const p = point.project(camera);
            return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height];
        };
        const points = [];
        camera.updateMatrixWorld();
        plane.updateMatrixWorld(true);
        plane.traverse(({ isMesh, geometry, matrixWorld }) => {
            const places = isMesh && geometry.attributes.position;
            for (let i = 0; places && i < places.count; i++) points.push(at(spot.fromBufferAttribute(places, i).applyMatrix4(matrixWorld)));
        });
        const horizon = at(spot.set(Math.sin(first.eye.yaw), 0, -Math.cos(first.eye.yaw)).multiplyScalar(1000).add(stood))[1];
        const [x, y] = at(spot.copy(aheadRing.position));
        const across = height / (far * Math.tan((camera.fov * Math.PI) / 360)); // px across it, a unit of radius
        const stroke = 1.3; // its brush and its light round it as they're seen, to its middle circle
        words.lens = startLens({ width, height, plane: points, horizon, title, button, beside, ring: { x, y, size: aheadRing.scale.x * circle * across * stroke } });
        if (!words.lens) return;
        rest(0, {});
        camera.updateMatrixWorld();
        const { ring } = words.lens;
        const ahead = look.set(0, 0, -1).applyQuaternion(facing);
        /** The way to a place on the picture, a unit deep. */
        const toward = (px, py) => {
            const way = spot.set((2 * px) / width - 1, 1 - (2 * py) / height, 0.5).unproject(camera).sub(camera.position);
            return way.divideScalar(way.dot(ahead));
        };
        // As far off as before, or as near as keeps the foot of it out of the ground: low on a small phone's picture it would sink in.
        const down = -toward(ring.x, ring.y + ring.size / 2).y;
        const deep = down > 0 ? Math.min(far, (first.eye.up * 0.85) / down) : far;
        aheadRing.position.copy(toward(ring.x, ring.y)).multiplyScalar(deep).add(camera.position);
        aheadRing.scale.setScalar(((ring.size / stroke / height) * deep * Math.tan((camera.fov * Math.PI) / 360)) / circle);
    }
    /** As `wordsHere(false)`, but going softly while the plane waits for the first note. */
    const wordsGo = () => (words.on = 0);
    function wordsStep(dt) {
        if (words.on === words.k) return;
        words.k = still ? words.on : clamp(words.k + Math.sign(words.on - words.k) * dt * 2.2, 0, 1);
        makeRoom();
    }

    /** The plane on the grass before the song: lifting at once with any voice, a ring drawing itself as the note steadies. */
    function rest(dt, { progress = 0, voiced = false } = {}) {
        time += still ? 0 : dt;
        U.uTime.value = time;
        sway += dt;
        keepPace(dt);
        const beat = -course.countIn - 1;
        standTogether(beat);
        const grass = ground(pathX(beat) + onGrass.over, beat) + 0.4 * size;
        const lift = (rest.lift ?? 0) + ((voiced ? 1 : 0) - (rest.lift ?? 0)) * Math.min(1, dt * 4);
        rest.lift = lift;
        takeoff.beat = beat;
        // At rest it sits three-quarters to us on its own bit of ground, its nose to the far peak; the voice levels it.
        const up = still ? (lift < 0.05 ? 0 : 1) : smooth(clamp(lift * 1.6, 0, 1));
        own.side = onGrass.over;
        placePlane(planeAt(beat, grass + lift * (1.2 + progress * 1.8), 0), beat, dt, null, 1 - up);
        const { hand } = world.opening;
        const stir = own.breeze * (1 - up); // the wind at a wing's edge, as if it can't wait
        plane.rotation.set(...[[0.34, 'x'], [-0.62 * hand, 'y'], [-0.16 * hand, 'z']].map(([at, axis]) => at + (plane.rotation[axis] - at) * up));
        plane.rotation.x += Math.abs(stir) * 0.03;
        plane.rotation.z += stir * 0.05;
        streamerFrom(beat, dt, 0, false);
        cameraFollow(beat, dt, 0, grass);
        for (const { stands, made } of beside) {
            made.side = onGrass.over + stands;
            made.fly({ x: pathX(beat), y: ground(pathX(beat) + made.side, beat + made.back / BEAT) + 0.4 * size, beat, dt, rest: 1, camera, distance: cam.distance });
            made.mesh.rotation.copy(plane.rotation);
            made.trail({ beat, dt, count: 0, camera });
        }
        wordsStep(dt);
        liftRing.visible = progress > 0;
        liftRing.scale.setScalar(size);
        liftRing.position.set(plane.position.x, plane.position.y, plane.position.z - 0.2);
        liftRing.material.uniforms.uDraw.value = progress;
        liftRing.material.uniforms.uLitAmount.value = progress >= 1 ? 1 : 0;
        notesAhead.rest();
        lighting(0, beat, dt);
        U.uRingsIn.value = Math.max(0, U.uRingsIn.value - dt);
        // The held note floods the sheet: the paint runs out past its edges as the singer goes into the picture, and draws back if they stop.
        spring(sheet, voiced || progress >= 1 ? 0.12 + 0.88 * smooth(progress) : 0, voiced ? 7 : 3, dt);
        world.flood(clamp(sheet.x, 0, 1));
    }

    /** How far right on the screen the plane's wing is as it comes over from the grass, px. */
    function wingAt() {
        spot.set(WINGS * size, 0, 0).applyQuaternion(camera.quaternion).add(plane.position).project(camera);
        return ((spot.x + 1) / 2) * frame.width;
    }

    /** Where it hangs before it comes over, on the screen, px: its wing across, `wing`, half of it as wide as it's seen there, `half`, and its middle down, `y`. */
    function hungAt() {
        const wing = wingAt();
        spot.copy(plane.position).project(camera);
        return { wing, half: wing - ((spot.x + 1) / 2) * frame.width, y: ((1 - spot.y) / 2) * frame.height };
    }

    /** The song sung, and a held last note's gold still to be seen by itself (kite-game.js, `lastBeat`): the way is flown on to where it always ends, slower and slower, so nothing stops short. */
    function settled(state, beat) {
        const over = lastBeat(course, state) - course.beats;
        if (course.ends || beat <= course.beats || over <= 1.001) return beat;
        const u = clamp((beat - course.beats) / over, 0, 1);
        return course.beats + Math.min(3, over) * u * (1 - u) ** 2 + u ** 2 * (3 - 2 * u);
    }
    /** Where the plane is along the way: off the grass from standing still, in the song's own time by its first beat. */
    function along(beat) {
        if (takeoff.beat === null || beat >= 0) return beat;
        if (takeoff.start === null) {
            takeoff.start = Math.min(beat, -0.5);
            takeoff.size = size;
            takeoff.hung = hungAt();
            hang(); // the key is found, and the camera is still in the first picture
        }
        const span = -takeoff.start;
        const u = clamp((beat - takeoff.start) / span, 0, 1);
        return (2 * u ** 3 - 3 * u ** 2 + 1) * takeoff.beat + (u ** 3 - u ** 2) * span;
    }

    const DRY = 0.4; // and a missed one to dry up
    const WAIT = 2.1; // how far ahead of the plane a ring waits while its note can still be caught
    const GROW = 0.45; // and a new one to grow in
    const EMPHASIS = [1, 0.68, 0.45]; // the one to sing, the next, the one after
    const HELD_BACK = 0.25; // and the next, while it lies across one that's still waiting for a late voice
    const BRUSH = 0.3; // half a ring's stroke
    const PLANE_ROOM = 1.25; // and half the plane's width, wings level
    const [MEET, SOONER] = [0.16, 0.07]; // seconds a caught ring takes to come to the plane, and in a quick run
    const SMALLER = 0.62; // how much of one goes, in a quick run, as it closes onto the tail
    let leaving = false; // one of a quick run is still on its way there: till then the next isn't at its full strength
    const TIPS = 0.8; // how far out the wings reach, and a little
    [rings, forks].forEach((line) => line.forEach((shown, i) => {
        const until = line[i + 1] ? (line[i + 1].over - shown.over) * course.secondsPerBeat : 1;
        const kept = heldNote !== null && (shown.ends - shown.beat) * course.secondsPerBeat >= QUICK;
        const next = line[i + 1] ? (line[i + 1].beat - shown.beat) * course.secondsPerBeat : 1;
        shown.material.uniforms.uKept.value = kept ? 1 : 0;
        shown.quick = next < CLOSE;
        shown.wash = washOf(until, next, kept);
    }));
    /**
     * One ring's place and look. To come: its place in the queue. While its note can still be caught it never passes the
     * plane: it slows and waits just ahead, so what's behind the plane is always past. Caught: it floods with light and
     * comes to the plane, then washes out round it. Its note over, uncaught: it dries to a broken line, sinks a little and
     * is gone. Never colour alone: one swells and blooms, the other sags and breaks up. With reduced motion both only fade.
     */
    /** A ring as it now reaches (`up`, `down`), drawn as a circle: what it forgives outside that is told by its coming to the plane. */
    function hoop(shown, reach) {
        shown.reach = reach;
        const { up, down } = (Object.assign(shown, reachOfRing(course, shown.midi, reach)));
        shown.material.uniforms.uReach.value.setScalar((shown.radius = radiusOf({ up, down }, circle)));
    }
    /** Whether the plane is as high as this ring reaches, and `more` past it. */
    function within(shown, more = 0) {
        const off = plane.position.y - shown.home.y;
        return off <= shown.up + more && off >= -shown.down - more;
    }
    /** Whether a ring is at the held note's own height, or beside it. */
    const again = (ring) => Math.abs(ring.midi - hold.midi) < 1.5;

    /** A caught ring's paint goes round the plane, wherever that is by now: behind it, and `much`, 0 to 1, clear of it out to its wings' tips. */
    function roundPlane({ mesh, material }, much) {
        const { x, y, z } = camera.position;
        const { uBehind, uPlaneAt, uFoot } = material.uniforms;
        const near = (z - mesh.position.z) / (z - plane.position.z); // seen where the ring is
        uPlaneAt.value.set((x + (plane.position.x - x) * near - mesh.position.x) / mesh.scale.x, (y + (plane.position.y - y) * near - mesh.position.y) / mesh.scale.x, much, (TIPS * size * near) / mesh.scale.x);
        uBehind.value = behindPlane();
        uFoot.value = ground(mesh.position.x, (1.5 - plane.position.z) / BEAT);
    }
    /** How deep in the picture the first thing behind the plane is. */
    const behindPlane = () => spot.copy(plane.position).setZ(plane.position.z - 1.5).project(camera).z;

    /** Whether two rings' lines cross as they're seen from the eye, one further off than the other. */
    function crossing(a, b) {
        const { x, y, z } = camera.position;
        const [near, far] = [a, b].map(({ mesh, radius }) => [mesh.position.x - x, mesh.position.y - y, radius * size].map((at) => at / (z - mesh.position.z)));
        const apart = Math.hypot(near[0] - far[0], near[1] - far[1]);
        return apart < near[2] + far[2] && apart > Math.abs(near[2] - far[2]);
    }
    /** `late`: the ring before this one, when the plane's come to it and its note isn't sung yet. */
    function showRing(shown, ring, beat, dt, rank, first, late) {
        if (course.free) return;
        if (shown.reach !== ring.reach) hoop(shown, ring.reach);
        const { material, mesh } = shown;
        const u = material.uniforms;
        const side = shown.fork ? FORK_X : 0;
        const planeZ = zOf(beat);
        const place = (ahead) => mesh.position.set(pathX(beat + ahead / BEAT) + side, shown.home.y, planeZ - ahead);
        if (isCaught(ring) && shown.litAt === null) {
            shown.litAt = sway;
            shown.gap = planeZ - mesh.position.z;
            if (shown.dryAt !== null) {
                // Caught in the moment's grace after its note: it lights where the plane is.
                shown.dryAt = null;
                shown.gap = 0;
                u.uDry.value = 0;
            }
        }
        // Inside its rim, and not caught yet: the gold begins. What's judged, said and counted is the catch's.
        const { long, much } = shown.litAt === null ? dabbed(shown.dab, ring.near, dt) : shown.dab;
        u.uDab.value.set(still ? 1 : long, much);
        if (shown.litAt !== null) {
            const since = sway - shown.litAt;
            const meet = shown.quick ? SOONER : MEET;
            const k = clamp((since - (still ? 0 : meet)) / (still ? 0.25 : shown.wash), 0, 1);
            mesh.visible = k < 1;
            if (!still && since <= meet + dt) place(shown.gap * (1 - smooth(since / meet)) + 0.05);
            u.uEmph.value = 1;
            u.uFillAmount.value *= 1 - Math.min(1, dt * 14);
            const gilt = (shown.ends - shown.beat) * course.secondsPerBeat < QUICK; // too short to be painted round: gold all at once, the same thing done fast
            u.uGilt.value = gilt ? (still ? 1 : clamp((since - 0.05) / 0.12, 0, 1)) : 0;
            u.uRich.value += ((ring.right ? 1 : 0) - u.uRich.value) * Math.min(1, dt * 20); // sung right on, a deeper gold, as a held one's is (flight-held.js)
            u.uLitAmount.value = still ? (gilt ? 1 : 0) : Math.min(1, since / 0.07);
            const closes = shown.quick && bangles && !still; // in a quick run it closes onto the tail at once, where its hoop comes on, and never opens over the next
            u.uWash.value = closes ? k ** 3 : k;
            if (closes) {
                if (k > 0) {
                    place(0.05);
                    own.along(0.08, spot);
                    mesh.position.lerp(spot, k * k);
                }
                mesh.scale.setScalar(size * (1 + 0.06 * smooth(since / SOONER)) * (1 - SMALLER * smooth(k)));
            } else if (!still) mesh.scale.setScalar(size * (1 + 0.1 * smooth(since / 0.07) + 0.34 * (1 - (1 - k) ** 2)));
            if (mesh.visible) roundPlane(shown, still ? 1 : smooth(since / 0.07));
            return;
        }
        if (shown.dryAt === null && (ring.state !== 'ahead' || (beat >= shown.until && !returning))) {
            shown.dryAt = sway;
            shown.brush = ring.state !== 'other' && within(shown, circle * size);
        }
        if (shown.dryAt !== null) {
            const k = clamp((sway - shown.dryAt) / DRY, 0, 1);
            mesh.visible = k < 1;
            u.uDry.value = k;
            u.uNext.value = 0;
            u.uFillAmount.value = 0;
            if (!still) {
                mesh.position.y = shown.home.y - 0.45 * k * k;
                mesh.scale.setScalar(size * (1 - 0.08 * k));
                if (shown.brush) u.uTurn.value = shown.turn + Math.sin(k * 16) * 0.12 * (1 - k); // brushed by: it shivers as it goes
            }
            return;
        }
        if (beat >= shown.ends) return; // a quick note, over and still being heard out (kite-game.js, driesAt): it stays as it is
        const ahead = (shown.over - beat) * BEAT;
        mesh.scale.setScalar(size);
        mesh.visible = rank !== undefined && ahead < 118; // further off it's lost in the haze
        if (!mesh.visible) {
            shown.grown = 0;
            return;
        }
        // A new one grows out of the paper as a caught one goes back into it, never there all at once.
        if (!shown.grown) u.uEmph.value = byRank(EMPHASIS, rank);
        shown.grown = Math.min(1, shown.grown + dt / GROW);
        u.uWash.value = 1 - smooth(shown.grown);
        if (ahead < WAIT + 3) place(WAIT + 0.3 * Math.log1p(Math.exp((ahead - WAIT) / 0.3))); // eased into the wait, never a stop
        // Sung again at the same height, its ring would lie right over the one being painted round: it comes as that one closes.
        const wait = hold?.note && shown.beat > hold.note.beat && again(shown) && hold.left > 0.1;
        const plain = wait ? Math.min(HELD_BACK * 0.55, byRank(EMPHASIS, rank)) : late && crossing(late, shown) ? HELD_BACK : Math.min(byRank(EMPHASIS, rank), leaving ? EMPHASIS[1] : 1); // which one is theirs is never in doubt
        u.uEmph.value += (plain - u.uEmph.value) * Math.min(1, dt * 6);
        u.uNext.value += ((wait || leaving ? 0 : Math.max(0, 1 - rank)) - u.uNext.value) * Math.min(1, dt * 7);
        const filled = first && within(shown) ? 1 : 0;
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
        words.on = 0; // never over the song, however it was begun
        wordsStep(dt);
        const beat = along(settled(state, songBeat));
        if (returning && beat > flownTo) returning = false;
        keyed(state, beat);
        if (returning) [own, ...beside.map(({ made }) => made)].forEach((made) => made.untow());
        flownTo = beat;
        // The lift-off is one move: the plane's height and the camera's frame leave the grass together, on one curve, and
        // arrive at the first note together, so on the screen the plane only drifts from the one place to the other.
        takeoff.k = takeoff.start === null || songBeat >= 0 ? 1 : smooth((songBeat - takeoff.start) / -takeoff.start);
        view.holds = takeoff.k;
        if (takeoff.start !== null) resized(THREE.MathUtils.lerp(takeoff.size, view.size, takeoff.k));
        if (takeoff.start !== null && !takeoff.from) takeoff.from = { y: own.height.x };
        // The rules' height, leading a little toward what's sung to give back the spring's delay.
        const sung = steadyOf(state) + clamp(aheadOf(state), -3, 3) * 0.35;
        // A plane sunk in silence skims the grass or the water, never into it. Only ever well under
        // the notes near it, so near a ring the plane is always just where it's sung.
        const lows = [[course.notes, state.rings], [course.forks, state.forks]].flatMap(([line, now]) => line.flatMap((ring, i) => everyNote([ring]).map((note) => ({ note, down: now[i]?.reach.down ?? course.tolerance }))));
        const under = Math.min(...lows.filter(({ note }) => note.beat < beat + 3 && note.beat + note.length > beat - 1.5).map(({ note, down }) => yOf(note.midi - down)));
        const skim = Math.min(floor(beat) + 0.9, under - 0.9);
        const height = takeoff.k < 1 ? takeoff.from.y + (heightFor(state, beat, sung, rise, dt) - takeoff.from.y) * takeoff.k : risen(rise, state, beat, sung, dt);
        const at = planeAt(beat, inPicture(takeoff.k < 1 || height > skim + 2 ? height : skim + 0.6 * Math.log1p(Math.exp((height - skim) / 0.6)), own), state.lane); // and always over the picture's foot
        // Over the Red Canyon's low rock the stone's own air carries a voice that's too low: well under its ring, so a plane that's in one is never moved (flight-world/canyon.js, `carriedOver`).
        const stone = world.carried(beat);
        const off = (stone - at.y) / 0.14;
        rise.brushed = clamp((stone - at.y - 0.3) / 1.2, 0, 1);
        if (off > -6) at.y += 0.14 * (off > 30 ? off : Math.log1p(Math.exp(off)));
        feel.step({
            height: (own.height?.x ?? at.y) - framing.middle, speed: own.height?.v ?? 0,
            held: state.glow, turn: (pathX(beat + 0.6) - 2 * pathX(beat) + pathX(beat - 0.6)) * (1 - world.level(beat)), dt,
        });
        own.side = onGrass.over * (1 - takeoff.k);
        placePlane(at, beat, dt, state);
        const { sky } = state;
        placeFriends(planeAt(beat, 0, 0), beat, dt, sky, beside.map((friend, i) => {
            const theirs = others[i];
            return { theirs, y: inPicture(takeoff.k < 1 ? takeoff.from.y + (yOf(theirs ? steadyOf(theirs) : sung) - takeoff.from.y) * takeoff.k : theirs ? risen(friend.rise, theirs, beat, steadyOf(theirs), dt, theirs.flies ?? null) : height, friend.made) };
        }));
        spring(boost.small, state.boost ? 1 : 0, state.boost ? 6 : 3, dt);
        spring(boost.full, state.boost === 'full' ? 1 : 0, state.boost === 'full' ? 3.5 : 2, dt);
        streaming(dt);
        streamerFrom(beat, dt, Math.max(state.streamers, beat >= 0 ? 3 : 0, state.boost || sky?.braid > 0.3 ? 8 : sky ? 3 : 0), !bangles && (state.glow || rise.from !== null), twine?.weave(0), state.wave);
        rise.wave = state.wave;
        const shared = sky && beside[0] ? Math.max(sky.close, sky.braid * 0.7) : 0; // one light round both
        const held = Math.max(own.glow * 0.16, boost.full.x * 0.5, shared * 0.45) * (0.66 - 0.3 * U.uDusk.value + 0.34 * U.uNight.value) * (1 - (heldNote?.shown ?? 0)); // over snow or a bright evening it would hide the plane; and a note held has its own light
        aura.visible = held > 0.01;
        aura.material.uniforms.uOn.value = held;
        aura.position.copy(plane.position);
        if (shared) aura.position.lerp(beside[0].made.mesh.position, smooth(shared) * 0.5);
        aura.quaternion.copy(camera.quaternion);
        if (boost.streakMesh) {
            const carried = moved ? Math.sin(Math.PI * moved.u) * CARRIES : 0; // the wind that takes the plane to where their voice is
            const on = Math.max(boost.small.x * 0.55, boost.full.x, feel.air, carried);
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

        // The rings still to come: the one to sing, the next, and one after for a quick leap. Nothing past them.
        const toSing = nowNext(course).toSing(state, beat);
        const first = toSing[0]?.index;
        const rankOf = new Map(toSing.map(({ index, rank }) => [index, rank]));
        const late = (line, i, rank) => {
            const one = rank === 1 ? line[i - 1] : null;
            return one && one.litAt === null && one.dryAt === null && beat > one.over ? one : null;
        };
        leaving = !still && rings.some((shown) => shown.quick && shown.litAt !== null && sway - shown.litAt < SOONER + shown.wash);
        rings.forEach((shown, i) => showRing(shown, state.rings[i], beat, dt, rankOf.get(i), i === first, late(rings, i, rankOf.get(i))));
        forks.forEach((shown, i) => showRing(shown, state.forks[i], beat, dt, rankOf.get(course.forks[i].pair), course.forks[i].pair === first, late(forks, i, rankOf.get(course.forks[i].pair))));
        for (const event of state.events) {
            if (event.type === 'harmony') {
                burst(beside[0] ? spot.lerpVectors(plane.position, beside[0].made.mesh.position, event.kind === 'light' ? 0 : 0.5) : spot.copy(plane.position));
                own.caught();
            }
            if (!isNews(event)) continue;
            const shown = event.fork ? forks[event.index] : rings[event.index];
            burst(spot.set(plane.position.x, shown.home.y, plane.position.z));
            own.caught();
        }
        cameraFollow(beat, dt, state.lane);
        if (hold) {
            hold.hear(state, beat, dt);
            const caught = rings.find(({ beat: b }) => b === hold.note?.beat);
            const next = hold.note && rings.find((ring) => ring.beat > hold.note.beat && ring.mesh.visible && ring.litAt === null && !again(ring));
            heldNote.update(hold, { at: plane.position, yOf: (midi) => yOf(midi) + rise.climb, radius: (caught?.radius ?? circle) * size, eye: camera.position, facing: camera.quaternion, next, beat, pace: course.secondsPerBeat, finale: finaleOf(hold.note), wave: state.wave, time: caught ? timeOf(course, rings.indexOf(caught), beat) : null, dt });
        }
        wear(state, beat, dt);
        notesAhead.update({ state, beat, ...frame, heightOf: (midi) => heightIn(view, framing, yOf(midi)), levelOf: (step) => heightIn(view, framing, levelNow(step)), staff: staffNow(), hold, on: takeoff.start !== null ? 1 : takeoff.k, dt }); // from the count's first number, which comes along it

        clouds.forEach((cloud) => {
            cloud.mesh.visible = Math.abs(cloud.mesh.position.z - at.z + 100) < 130;
            cloud.mesh.quaternion.copy(camera.quaternion);
            if (!still) cloud.mesh.position.x = cloud.home + Math.sin(time * 0.05 + cloud.drift * 6) * 2;
        });
        if (fireflies) fireflies.visible = full;
        flecks.points.visible = full;

        lighting(Math.max(0, beat) / course.beats, beat, dt, { state, sung: songBeat });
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

    /** For a test: the plane and the rings in sight, `{ plane, rings, ahead }`, each `{ left, top, right, bottom }` from 0 to 1; `ahead` is the ring on the start screen, null without it. After `update`. */
    function inSight() {
        const around = ({ x, y, z }, wide, up, down) => {
            const [a, b] = [[x - wide, y + up], [x + wide, y - down]].map(([left, top]) => {
                spot.set(left, top, z).project(camera);
                return [spot.x * 0.5 + 0.5, 0.5 - spot.y * 0.5];
            });
            return { left: a[0], top: a[1], right: b[0], bottom: b[1] };
        };
        const there = ({ mesh, material }) => mesh.visible && material.uniforms.uWash.value < 0.6;
        const ringed = ({ mesh, material }) => around(mesh.position, ...material.uniforms.uReach.value.toArray().map((reach) => (reach + BRUSH) * mesh.scale.x));
        const waits = { mesh: aheadRing, material: aheadRing.material };
        const round = hold?.note ? heldNote.at() : null;
        return {
            held: round && { beat: hold.note.beat, midi: hold.midi, lit: hold.on, seconds: hold.left, ...around(round, circle * size, circle * size, circle * size) },
            plane: around(plane.position, ...[1, 0.7, 0.7].map((much) => much * PLANE_ROOM * size)),
            rings: [...rings, ...forks].filter(there).map(ringed),
            ahead: there(waits) ? ringed(waits) : null,
        };
    }

    // The ending: night has come. The rings you caught draw themselves again over the valley and go up, in the order you sang them, and each
    // opens as a firework on its own note of the winning sound (flight-victory.js); then the great ones. A missed ring has none.
    let ending = null;
    // Its time, in seconds: the rings go up, the great ones, and as the last of them still falls (with `sunrise`, for a sky that has one: `dawn` goes
    // 0 to 1) the camera sinks back until the hills hold the lower third, the sun comes up and the plane flies home.
    const [CLEAR_OF_CARD, MOST_UP, LIFTS] = [0.17, 0.6, 2.4]; // half pictures of air over a card at the foot, for the plane's last turn, how far the picture goes up for it at the most, and the seconds it takes: it's there as the plane comes home
    const ENDING = { rise: RISE, light: (still ? READ : LIGHT) + world.waits, dawn: DAWN_SECONDS };
    let dawn = 0;
    /** `sung`, when two sang: `{ stars, line }`, the harmonies they held together and the line sung beside the rings (flight-together.js). */
    // How a plane leaves the song: on up from a last note that was sung, never falling behind as the camera looks up, or left by it.
    const RIDES = 2; // of those that go up in another's firework, how many are seen beside it
    const LEAVES = 0.66; // of the rings' own time: the last has left its tail
    const [FLIES_ON, LEFT] = [{ lift: 5.5, surge: 18 }, { lift: 8, surge: 0 }];
    /** The rings caught go onto the tail as their notes are over, and a line's shine as its last one is caught. `all`: the song's over, whatever is still being held. */
    function wear(state, beat, dt, all = false) {
        if (!bangles) return;
        const finale = world.finale();
        [[course.notes, state.rings, rings], [course.forks, state.forks, forks]].forEach(([notes, sung, shown]) => sung.forEach((ring, i) => {
            if (!isCaught(ring) || bangles.has(shown[i])) return;
            const note = notes[i];
            if (!all && hold?.note === note && beat < note.beat + note.length) return;
            const line = lineOf(note.beat);
            const lets = finale?.line === line; // a finale's own has gone out as gold already: it's there as they clap together
            const slips = !lets && beat <= note.beat + note.length + 1;
            // In a quick run it comes onto the tail where that's tied: over the wings there'd always be one.
            bangles.wear(shown[i], line, { at: slips ? spot.copy(plane.position) : null, radius: circle * size, quick: shown[i].quick });
        }));
        const { line, let: goes } = gatheredAt(course, state.rings, beat, world.left());
        if (goes) bangles.shine(line, finale?.line === line, finale?.grand);
        else if (finale) bangles.light(finale.line, finale.gathers, finale.grand);
        for (let i = 0; i < line; i += 1) bangles.shine(i);
        bangles.update({ along: own.along, reaches: own.length, behind: behindPlane(), camera, dt });
    }

    function finish(state, { sung = null } = {}) {
        const phraseAt = (beat) => Math.max(0, phrases.findLastIndex(({ start }) => beat >= start - 0.01));
        const caught = [
            ...state.rings.map((ring, i) => ({ ring, shown: rings[i], harmony: false })),
            ...state.forks.map((ring, i) => ({ ring, shown: forks[i], harmony: true })),
        ].filter((c) => c.ring.state === 'through').sort((a, b) => a.shown.beat - b.shown.beat);
        [...rings, ...forks].forEach((shown) => (shown.mesh.visible = false));
        wear(state, course.beats, 0, true);
        const flownAt = (beat) => clamp(beat / course.beats, 0, 1);
        const goesUp = [
            ...caught.map((c, i) => ({ shown: c.shown, beat: c.shown.beat, harmony: c.harmony, voice: sung ? 'theirs' : null, at: arrives(i, caught.length) })),
            // Sung with a friend's flight: a firework every couple of beats of one's own line too, and a great one wherever the two held a harmony.
            ...(sung?.line ?? []).flatMap((run) => run.filter((point, i) => !i || Math.floor((point.beat - run[0].beat) / 2.25) > Math.floor((run[i - 1].beat - run[0].beat) / 2.25))).map(({ beat }) => ({ beat, voice: 'mine' })),
            ...(sung?.stars ?? []).map(({ beat }) => ({ beat, voice: 'met' })),
        ].map((one) => ({ ...one, u: flownAt(one.beat), phrase: phraseAt(one.beat), at: one.at ?? 0.36 + 0.44 * flownAt(one.beat) ** 0.8 }));
        const portrait = camera.aspect < 1;
        const from = camera.position.clone();
        const fromLook = look.clone();
        // The camera only tilts up from where it is and drifts back a little: the sky fills the frame, and the water under it holds what's in it.
        // It keeps the little house in the corner all the while (home.js stands it far enough off): once it had slid out of the foot of the
        // picture, it looked flown past, and at sunrise like a second one.
        const half = Math.tan((baseFov * Math.PI) / 360);
        const eye = from.clone().add(new THREE.Vector3(0, 2.5, 3));
        const tilt = Math.atan(half * 0.42);
        const toward = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt));
        const FAR = 140;
        const centre = eye.clone().addScaledVector(toward, FAR);
        const right = new THREE.Vector3(1, 0, 0);
        const up = new THREE.Vector3().crossVectors(right, toward).normalize();
        const tall = FAR * half; // half the picture's height out there
        const [wide, low, high, reach] = portrait ? [0.9 * camera.aspect, 0.08, 0.84, 0.2] : [0.92 * camera.aspect * (1 - cardShare()), 0.1, 0.8, 0.27];
        // One clock for them all, and each voice's own turns of high and low.
        const voices = [...new Set(goesUp.map((one) => one.voice))].map((voice) => goesUp.filter((one) => one.voice === voice));
        const quiet = farewellFor(course.song) === 'stars'; // each ring a soft star, scattered by the flight's own dice
        const strewn = quiet && dice((flight ?? seedOf(course.song?.id)) ^ 0x57a2);
        const skyOf = (some) => {
            const sky = quiet ? scattered(some, strewn, [wide, high - low]) : sendOff(some, portrait ? 7 : 10, still);
            const along = alongWith(sky, some.length);
            return sky.map((burst, i) => ({ ...burst, along: along[i].map((ring) => some[ring].shown).filter(Boolean) }));
        };
        const opens = voices.flatMap((some) => skyOf(some).map((burst) => ({ ...some[burst.ring], ...burst, px: burst.x * wide, py: low + (high - low) * burst.y, r: reach * burst.size * (quiet ? 0.62 : 1), at: ENDING.rise * some[burst.ring].at }))).sort((a, b) => a.at - b.at);
        const slots = opens.filter((one) => one.shown).map((one, i) => ({
            along: one.along, shown: one.shown, end: one.at / ENDING.rise, quiet, takes: quiet ? 0.27 + 0.08 * Math.abs(bump(i, 41)) : 0.18, // a share of the rise: a quiet song's take about a second each, no two alike
            to: centre.clone().addScaledVector(right, one.px * tall).addScaledVector(up, one.py * tall),
            // Each comes back over the water, under where it's going.
            from: new THREE.Vector3(eye.x + (one.px * 0.8 + bump(i, 37) * 0.7 * camera.aspect) * half * 34, framing.middle - 5 + bump(i, 31) * 0.8, eye.z - 34 + bump(i, 33) * 5),
        }));
        const whose = new Map(slots.flatMap((slot) => [slot.shown, ...slot.along].map((shown) => [shown, slot])));
        // In a long song some go up with a neighbor, into its firework: two of them seen beside it, and any more in the one hoop with those.
        const seen = quiet ? seenRising(slots.map(({ end, takes }) => (end - takes) * ENDING.rise)) : null;
        slots.forEach((slot, i) => (slot.seen = !seen || seen[i]));
        const many = caught.length > 60; // more hoops than that in the air are a tangle
        for (const slot of [...slots]) {
            const riders = still || quiet ? [] : slot.along.splice(0, many ? 1 : RIDES);
            riders.forEach((shown, k) => {
                const aside = (k ? 1 : -1) * half * 34 * 0.09;
                slots.push({ ...slot, shown, along: [], end: slot.end + 0.012 * (k + 1), from: slot.from.clone().add(spot.set(aside, -0.5 * (k + 1), 0)) });
            });
        }
        for (const { shown } of slots) {
            const uniforms = shown.material.uniforms;
            uniforms.uWash.value = 0;
            uniforms.uDry.value = 0;
            uniforms.uEmph.value = 1;
            uniforms.uNext.value = 0;
            uniforms.uFillAmount.value = 0;
            uniforms.uLitAmount.value = 0.75;
            uniforms.uDraw.value = 0;
            uniforms.uReach.value.set(circle, circle, circle); // in the sky they're all one size
        }
        // The last of the voice's wave runs on down the streamer, and off its end.
        const since = (read) => (ago) => (ago < ending.seconds ? 0 : read(ago - ending.seconds));
        const running = (wave) => wave && { at: since(wave.at), flow: since(wave.flow), full: 0 };
        for (const one of [rise, ...beside.map((friend) => friend.rise)]) one.wave = running(one.wave); // each its own: `state` may be the friend's
        ending = { size: plane.scale.x, fov: camera.fov, slots, opens: caught.map(({ shown }) => whose.get(shown)?.to), beside: beside.map(({ made, rise: theirs }) => ({ off: made.mesh.position.clone().sub(plane.position), up: 0, ...(theirs.made ? { ...FLIES_ON, v: Math.max(0, made.height?.v ?? 0) } : { ...LEFT, v: 0 }) })), at: 0, seconds: 0, from, fromLook, eye, centre, glide: plane.position.clone(), speed: new THREE.Vector3((pathX(course.beats + 1) - pathX(course.beats + 0.8)) * 5, 0, -BEAT).divideScalar(course.secondsPerBeat), ...LEFT, starts: plane.position.y, aura: aura.material.uniforms.uOn.value };
        // A flight opened again at its end (`join`) hasn't flown in this picture: it has no height yet, and leaves from rest.
        if (course.free ? rise.made : state.rings.at(-1).state === 'through') Object.assign(ending, FLIES_ON).speed.y = Math.max(0, own.height?.v ?? 0);
        notesAhead.rest();
        farewell.begin({ rings: opens.map((one) => ({ ...one, at: one.at - FIRST_LIGHT })), share: caught.length / Math.max(1, course.notes.length + course.forks.length), whole: course.free ? 1 : caught.length / Math.max(1, state.rings.length), seconds: RISE + READ - FIRST_LIGHT, center: centre, right, up, tall, aspect: camera.aspect });
        aura.visible &&= !still;
        if (boost.streakMesh) boost.streakMesh.visible = false;
        finished = true;
        lighting(1, course.beats + 1);
        // For the chimes (`x`, -1 to 1 across the sky, first one for each ring caught) and for the share card, which paints those with `paints`.
        const shownAs = ({ u, x = 2 * u - 1, y = 0.5, size = 0, paints = null, voice }) => ({ x, y, size, paints, met: voice === 'met' });
        const pictured = quiet ? opens : voices.flatMap((some) => sendOff(some, portrait ? 7 : 10, true).map((burst) => ({ ...some[burst.ring], ...burst })));
        const opened = new Map(pictured.map((one) => [one.shown, one]));
        return [...goesUp.slice(0, caught.length).map((one) => shownAs({ ...one, ...opened.get(one.shown) })), ...pictured.filter((one) => !one.shown).map(shownAs)];
    }

    /**
     * Where the two planes rest side by side at the sunrise: looked for while the fireworks are up, a little in each frame (flight-pair.js), and again
     * when the picture has another shape. `s.pair` is null over the sea, where nobody lands; till a place is found, and with no room for two, it's
     * wing by wing with where one alone would be.
     */
    function sideBySide(s) {
        const shape = [camera.aspect, camera.fov, cardEdge()].join();
        if (s.shape !== shape) Object.assign(s, { shape, search: null, asks: true });
        if (s.asks) {
            const at = world.rests(camera, s.size); // undefined while it's still looking itself
            if (at === undefined) return;
            s.asks = false;
            if (!at) return void (s.pair = null);
            const x = at.x + beside[0].side * 1.45 * at.size;
            s.pair ??= { at, shrink: 1, side: beside[0].side, own: { ...at, leans: 0 }, its: { x, y: world.height(x, -at.z / BEAT) + 0.5, z: at.z, leans: 0 } };
            const seen = camera.clone();
            world.frame(seen, 1);
            const way = seen.getWorldDirection(new THREE.Vector3());
            const edge = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
            s.search = pairSearch({ at, house: at.house, size: at.size, eye: camera.position.clone(), yaw: way.x / -way.z, left: (2 * cardEdge() - 1) * edge, right: Math.min(edge * (1 - cardShare()), 0.66), hand: beside[0].side, shore: world.shore, clear: world.clear, hidden: world.hidden, height: world.height, BEAT });
            s.search.at = at;
            return; // that was this frame's share
        }
        if (!s.search?.more()) return;
        if (s.search.pair) {
            s.pair = { at: s.search.at, ...s.search.pair };
            world.lie([s.pair.own, s.pair.its].map(({ x, z }) => ({ x, z, size: s.pair.at.size * s.pair.shrink })));
        }
        s.search = null;
    }
    /** What the pair's place comes to for each plane, eased from one to another if it changes while they're seen: at once otherwise. */
    function lying(s, dt) {
        if (!s.pair) return null;
        const { at, own: mine, its, shrink, side } = s.pair;
        const now = [mine.x - at.x, mine.y - at.y, mine.z - at.z, its.x, its.y, its.z, its.leans - mine.leans, shrink, side];
        const k = !s.lies || still || !plane.visible || dawn < 0.3 ? 1 : 1 - Math.exp(-4 * dt);
        s.lies = now.map((to, i) => (k === 1 ? to : s.lies[i] + (to - s.lies[i]) * k));
        return s.lies;
    }

    /** With the northern lights: out of the picture while they have the sky, then small and far off, the last of them on its paper, sailing round to come home by. */
    function soar(s) {
        const at = soaring(s.seconds, ENDING.light);
        if (at) plane.visible = true;
        else if (!dawn && s.seconds > 5) plane.visible = false;
        if (!at) return;
        // By the picture as it stood before the morning brought the camera down.
        if (!dawn || !s.sky) s.sky = { turned: camera.quaternion.clone(), half: Math.tan((baseFov * Math.PI) / 360) };
        const put = ([x, y, off], into) => into.set(x * s.sky.half * camera.aspect * off, y * s.sky.half * off, -off);
        const on = put(soaring(s.seconds + 0.2, ENDING.light) ?? at, new THREE.Vector3()).sub(put(at, plane.position));
        if (on.lengthSq() > 1e-6) s.on = on.setZ(0).normalize().setZ(-0.55).normalize();
        // Banked, so its folded top is turned to us and to the light, whichever way it goes.
        const back = s.on.clone().negate();
        const top = new THREE.Vector3(0, 0.62, 0.78).addScaledVector(back, -(0.62 * back.y + 0.78 * back.z)).normalize();
        plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(top, back), top, back)).premultiply(s.sky.turned);
        plane.position.applyQuaternion(s.sky.turned).add(s.eye);
    }

    function finishing(dt) {
        heldNote?.leave({ at: plane.position, facing: camera.quaternion, dt });
        const s = ending;
        s.seconds += dt;
        s.at = still ? 1 : Math.min(1, s.seconds / ENDING.rise);
        dawn = sunrise ? clamp((s.seconds - ENDING.light) / ENDING.dawn, 0, 1) : 0;
        const e = smooth(s.at / 0.8) * (2 - smooth(s.at / 0.8)); // quick to leave the land, long to settle
        camera.position.lerpVectors(s.from, s.eye, e);
        look.lerpVectors(s.fromLook, s.centre, 1 - (1 - e) ** 0.55); // the aim is far off: this keeps the tilt even
        camera.lookAt(look);
        if (dawn && !still) s.up ??= liftOver(s);
        const up = camera.aspect < 1 ? (s.up ?? 0) * smooth((s.seconds - ENDING.light) / LIFTS) : 0;
        shiftLens(s.fov + (baseFov - s.fov) * e, cam.shift * (1 - e) + up, cam.bank * (1 - e), cam.across * (1 - e) - cardShare() * e);
        world.frame(camera, dawn);
        U.uClear.value = smooth(s.at / 0.6);
        farewell.update(s.seconds - (still ? 0 : FIRST_LIGHT));
        let soft = 0;
        for (const slot of s.slots) {
            const { shown, from, to, end, takes } = slot;
            const { mesh, material } = shown;
            const k = clamp((s.at - (end - takes)) / takes, 0, 1);
            mesh.visible = k > 0 && k < 1 && slot.seen;
            if (k > 0 && !slot.off) {
                slot.off = true;
                const was = bangles?.lift(shown); // it's the very ring that was worn
                slot.along.forEach((one) => bangles?.lift(one));
                if (was) {
                    slot.worn = was.radius / circle / size;
                    from.copy(was.at);
                    material.uniforms.uGilt.value = material.uniforms.uLitAmount.value = 1;
                }
            }
            if (!mesh.visible) continue;
            const way = k * k * (3 - 2 * k);
            mesh.position.lerpVectors(from, to, way ** 2.2); // even on the screen: far off, a unit is small
            mesh.position.y += Math.sin(way * Math.PI) * 1.2;
            // Its size on the screen eases down to the firework's heart.
            const closes = slot.quiet ? 1 - 0.9 * smooth((way - 0.45) / 0.55) : 1; // to a point, where the star is
            mesh.scale.setScalar(closes * size * (slot.worn ? slot.worn + (0.5 - slot.worn) * smooth(way / 0.4) - 0.35 * smooth((way - 0.4) / 0.6) : 0.55 - 0.4 * way) * (mesh.position.distanceTo(camera.position) / cam.distance));
            material.uniforms.uDraw.value = Math.min(1, k * 4);
            mesh.quaternion.copy(camera.quaternion);
            if (!slot.quiet || !softly || soft >= RISEN) continue;
            const loses = smooth((k * takes * ENDING.rise) / SOFTENS);
            const there = loses * (1 - smooth((k - 0.86) / 0.14)); // and the star itself is there by then
            softly.setMatrixAt(soft, softAt.compose(mesh.position, camera.quaternion, spot.setScalar(mesh.scale.x * circle * 1.5)));
            softly.geometry.attributes.aThere.array[soft] = there;
            soft += 1;
            material.uniforms.uWash.value = loses;
            mesh.visible = loses < 1;
        }
        if (softly) {
            softly.count = soft;
            softly.visible = soft > 0;
            softly.instanceMatrix.needsUpdate = softly.geometry.attributes.aThere.needsUpdate = true;
        }
        // The plane keeps the speed it had, noses up and climbs away into the night.
        const lifts = ({ lift, surge }) => dt * (lift + surge * Math.exp(-s.seconds / 0.3));
        if (bangles && s.at < LEAVES && !still) {
            // It waits in the picture while its rings go up, one by one.
            const to = spot.set(0, camera.aspect < 1 ? -0.1 : -0.16, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(cam.distance).add(camera.position);
            const k = 1 - Math.exp(-dt * 3.2);
            s.speed.copy(to).sub(s.glide).multiplyScalar(dt > 0 ? k / dt : 0);
            s.leaves = { lift: 26, surge: 0 };
        } else s.speed.y += lifts(s.leaves ?? s);
        if (!still) s.glide.addScaledVector(s.speed, dt);
        plane.position.copy(s.glide);
        spring(own.pitch, 0.75, 3, dt);
        plane.rotation.x = own.pitch.x;
        own.show(s.at < 0.95);
        // The last note's light goes out slowly round it.
        aura.material.uniforms.uOn.value = s.aura * (1 - smooth(s.seconds / 0.5));
        aura.visible &&= s.seconds < 0.5;
        aura.position.copy(plane.position);
        aura.quaternion.copy(camera.quaternion);
        // The camera stands where it will stay: where they'll lie is looked for now, so the first light costs no more than any other frame.
        if (sunrise && s.at === 1) {
            if (beside.length) sideBySide(s);
            else if (!dawn) world.rests(camera, s.size);
        }
        const settled = dawn ? world.homeward(plane, camera, dawn, cardEdge()) : 0;
        if (world.waits && !still) soar(s);
        const lies = dawn ? lying(s, dt) : null;
        if (lies) {
            const smaller = 1 + (lies[7] - 1) * smooth((dawn - 0.4) / 0.4);
            plane.scale.multiplyScalar(smaller);
            U.uWing.value *= smaller;
            const to = still ? 1 : smooth((dawn - 0.5) / 0.36);
            ['x', 'y', 'z'].forEach((axis, a) => (plane.position[axis] += lies[a] * (axis === 'y' ? settled : to)));
        }
        beside.forEach(({ side, made }, i) => {
            const { off, ...its } = s.beside[i];
            const { position: at, rotation } = made.mesh;
            if (!dawn) {
                // Away from its last note as its own voice left it, whatever the other's did.
                if (!still) {
                    its.v += lifts(its);
                    its.up += its.v * dt;
                    Object.assign(s.beside[i], its);
                }
                at.copy(plane.position).add(off);
                at.y = s.starts + off.y + its.up;
                rotation.copy(plane.rotation);
            } else {
                // They fly home wing to wing, on the sides they'll come down on, and lie down side by side.
                const big = plane.scale.x;
                at.copy(plane.position);
                at.x += (lies?.[8] ?? side) * 1.45 * big * (i + 1);
                at.y += clamp(off.y / s.size, -0.35, 0.35) * big;
                at.z += 0.25 * big;
                // A place was looked for the pair's; any more lie on past it, a wingspan each.
                const on = i * 1.45 * big;
                if (lies) ['x', 'y', 'z'].forEach((axis, a) => (at[axis] += (lies[3 + a] + (a ? 0 : lies[8] * on) - at[axis]) * settled));
                at.y = Math.max(at.y, world.height(at.x, -at.z / BEAT) + 0.34);
                made.mesh.scale.copy(plane.scale);
                rotation.copy(plane.rotation);
                if (lies) rotation.z += lies[6] * settled;
            }
            made.show(plane.visible);
        });
        streaming(dt);
        wind(0, dt); // flown on past the song, they let go of each other
        view.holds = 1 - smooth(s.at / 0.7); // the camera is going, and they are drawn in
        streamerFrom(flownTo, dt, plane.visible ? 8 * (1 - smooth(bangles ? (s.at - LEAVES) / 0.2 : s.at / 0.7)) : 0, !bangles, twine?.weave(0), rise.wave);
        bangles?.update({ along: own.along, reaches: own.length, behind: behindPlane(), camera, dt });
        beside.forEach(({ side, made, rise: theirs }, i) => made.trail({ beat: flownTo, dt, count: 3 * (1 - smooth(s.at / 0.7)), weave: i ? null : twine.weave(1), wave: theirs.wave, clear: side, camera, view }));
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
        for (const { on, scene: small } of before) {
            renderer.setRenderTarget(on);
            renderer.render(small, paperCamera);
        }
        renderer.setRenderTarget(null);
        renderer.render(paperScene, paperCamera);
    }

    /**
     * The first picture on bare paper, washed in from there by `lay(k)`, 0 to 1: only the paper pass is drawn again, so it's light work.
     * `under`: the light painting already on the page ({ image, amount }), painted over. False when there's no paper pass to do it.
     */
    function layFrom(under = null) {
        if (!paper) return false;
        const texture = under && Object.assign(new THREE.Texture(under.image), { generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true });
        world.laid(0, texture && { texture, amount: under.amount });
        lay(0);
        return true;
    }
    function lay(k) {
        world.laid(k);
        renderer.setRenderTarget(null);
        renderer.render(paperScene, paperCamera);
    }

    const page = paperScene.children[0];
    const pages = [...before.map(({ scene: small }) => small.children[0]), page];
    /** The brushes `what` is painted with, compiled for the sheet they paint on: three.js makes another for another sheet's colors. */
    function compile(what) {
        const sheetFor = pages.indexOf(what);
        renderer.setRenderTarget(!paper || what === page ? null : before[sheetFor]?.on ?? target);
        renderer.compile(what, camera, scene);
        renderer.setRenderTarget(null);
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

    /** Everything ready before the song (watercolorSceneSoon), and the opening view drawn; `breathe` gives the page its turns, `told(0 to 1)` hears how much is done. */
    async function warm(breathe, told = () => {}) {
        rest(0, {});
        const things = parts();
        for (const [i, thing] of [...things, ...pages].entries()) {
            compile(thing);
            told((0.35 * (i + 1)) / (things.length + pages.length));
            await breathe();
        }
        const programs = new Set([...things, ...pages].map((thing) => renderer.properties.get(thing.material).currentProgram).filter(Boolean));
        const ready = () => [...programs].filter((program) => program.isReady()).length;
        for (let i = 0, n = ready(); i < 400 && !lost() && n < programs.size; i++, n = ready()) {
            told(0.35 + (0.3 * n) / programs.size);
            await breathe(true);
        }
        easel.brushes.splice(0).forEach((material) => material.dispose()); // the last scene's, now this one has its own hold on them

        // Each shape once with its brush, a few at a time, in one corner pixel of the sheet.
        const seen = new Set();
        const first = things.filter((thing) => {
            const key = `${renderer.properties.get(thing.material).currentProgram?.id}:${thing.geometry.uuid}`;
            return !seen.has(key) && seen.add(key);
        });
        const area = new THREE.Vector4(0, 0, 1, 1);
        const strokes = first.length;
        while (paper && first.length && !lost()) {
            told(0.65 + 0.3 * (1 - first.length / strokes));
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
        told(1);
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
        bangles?.reset();
        beside.forEach(({ made }) => made.reset());
        twine?.reset();
        takeoff.beat = null;
        hang();
        [[rings, state.rings], [forks, state.forks]].forEach(([line, now]) => line.forEach((shown, i) => {
            if (isCaught(now[i])) shown.litAt = -100;
            else if (now[i].state !== 'ahead') shown.dryAt = -100;
        }));
        Object.assign(sheet, { x: 1, v: 0 });
        world.flood(1);
        U.uRingsIn.value = 1;
        liftRing.visible = false;
    }

    /** Gone back to the start of a line (js/flight-pause.js), where the flight stood as `state`: the rings from there on are there to be sung again. */
    function back(state) {
        [[rings, state.rings], [forks, state.forks]].forEach(([line, now]) => line.forEach((shown, i) => {
            if (now[i].state !== 'ahead') {
                if (shown.litAt === null && shown.dryAt === null) shown[now[i].state === 'through' ? 'litAt' : 'dryAt'] = -100;
                return;
            }
            const u = shown.material.uniforms;
            Object.assign(shown, { litAt: null, dryAt: null, brush: false, grown: 0, dab: noDab() });
            shown.mesh.visible = false;
            shown.mesh.scale.setScalar(1);
            u.uLitAmount.value = u.uRich.value = u.uDry.value = u.uFillAmount.value = u.uNext.value = 0;
            u.uDab.value.set(0, 0);
            u.uPlaneAt.value.z = 0;
            u.uBehind.value = -1;
            u.uTurn.value = shown.turn;
        }));
        hold?.back(state);
        returning = true;
        [rise, ...beside.map((friend) => friend.rise)].forEach((one) => Object.assign(one, { from: null, sung: 0, made: false }));
    }

    return {
        update,
        rest,
        back,
        finish,
        /** Seconds of the ending so far, by its own clock: null before it. */
        since: () => ending?.seconds ?? null,
        /** Whether the ending's plane is where it stays: down, or gone into the light. Whoever stops drawing waits for it. */
        rested: () => !sunrise || world.rested(),
        /** Where the `i`th ring to go up opens, on the screen now: `{ x, y }`, 0 to 1 from the top left. Null before the end, or with no such ring. */
        opened: (i) => (ending?.opens[i] ? (spot.copy(ending.opens[i]).project(camera), { x: spot.x * 0.5 + 0.5, y: 0.5 - spot.y * 0.5 }) : null),
        resize,
        render,
        /** The land with no plane on it yet: the light painting of it (tool/fly_paper.py). After `rest`. */
        empty() {
            plane.visible = false;
        },
        layFrom,
        lay,
        wordsHere,
        wordsGo,
        laid: (k) => world.laid(k), // the same with no picture drawn: the flight's own frames draw it
        project,
        inSight,
        /** The note being held (flight-hold.js), for a screen reader's word (flight-sign.js); null when nothing's kept of one. */
        hold,
        /**
         * The frame on this screen: px a semitone, the distance to the plane, and where a pitch is, px from the top. For the words (flight-words.js), px too: where the plane flies at a beat, and
         * half a ring; and with the Staff view (`written`), where its notes are (`heads`). `wing`: how far right the plane is, and `row`, the last of the planes beside it.
         */
        framed: () => ({ written: !!written, wing: wingAt(), hung: takeoff.beat === null ? null : takeoff.start === null ? hungAt() : takeoff.hung, row: beside.length ? (cam.stays ?? 0) + spread.right * view.pixels : 0, heads: notesAhead.heads, xOf: (beat) => cam.stays ?? acrossAt(view, beat, cam), ring: circle * size * view.pixels, step: view.pixels * UNIT, distance: view.distance, heightOf: (midi) => heightIn(view, framing, yOf(midi)), taken: () => takenAtLeft(frame, staffNow(), (step) => heightIn(view, framing, levelNow(step)), (staffNow().homes ?? homesOf(course, staffNow())).map(({ step }) => step)) }),
        /** All of them at once. */
        compile() {
            compile(scene);
            pages.forEach(compile);
        },
        warm,
        join,
        /** Whether the phone has taken it away: known here before the page is told, and nothing that's on the canvas is worth keeping then. */
        lost,
        painted: () => paper,
        /** How much of the flight's hour is night, 0 to 1. */
        night: () => U.uNight.value,
        /** What this flight's land takes you through, and when (flight-world/passes.js). */
        passes: world.passes,
        /** And what happens on it (flight-world/wonders/moments.js). */
        stage: world.stage,
        /** How many seconds later than always its morning comes: whoever stops drawing after the end waits as much longer. */
        waits: world.waits,
        /** For measuring (docs/fly-worlds-plan.md): a tier outright, its pace counted from there. */
        tier(n) {
            keeping = null;
            setTier(n);
        },
        drawn: () => ({ tier, ratio, cost, plane: plane.visible, midi: own.height ? midiAtHeight(course, own.height.x) : null, programs: renderer.info.programs.length, ...renderer.info.memory }), // and this
        dispose() {
            // One material for each program is held back for the next scene on this canvas (easelFor).
            const held = new Set();
            const programs = new Set();
            for (const { material } of [...parts(), ...pages]) {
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
