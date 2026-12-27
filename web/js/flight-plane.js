// Fly the Song's paper airplane and its streamer: one plane, the same for every singer (Hillel, 2026-12-22: "i prefer todays plane"). Up
// to four can be in the air at once, for friends singing the other parts: the shape and the brushes are shared, all the rest is each
// plane's own.
//
//   const planes = flightPlanes(U, { scene, keep, still, BEAT })
//   const plane = planes.make()                                     the singer's own
//   const friend = planes.make({ tint, light: true, side: 1.6 })    a friend's: its paper and streamer in a quiet `tint`, half the
//                                                                   streamer's links and no glow, `side` units beside the way
//   plane.fly({ x, y, beat, dt, state, aim, wanted, near, rest, lean, keel, camera, distance })    where it's sung to; `aim`: where its nose is going, `near`: how close a ring is
//   plane.trail({ beat, dt, count, glow, pull, full, weave, wave, camera, view })      its streamer, after `fly`: a little longer with each catch; all of it in a `view`
//   plane.mesh, .ribbon, .links (each { p }), .length (0 to 1), .glow, .height, .pitch   to read
//   plane.caught(), .tint(color or null), .side, .back, .show(on), .reset(), .dispose()

import * as THREE from 'three';
import { flightAir, give } from './flight-air.js';
import { ceilingAt, heldIn } from './flight-frame.js';
import { flightRibbon } from './flight-ribbon.js';
import { pathX } from './kite-game.js';

const hex = (h) => new THREE.Color(h);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
/** Between `b` and `c` at `t`, 0 to 1, in one easy curve through all four. */
const between = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

const PAPER = 0xf6ead3;
const ACCENT = 0xd9583b;
const PLANE = 1.4; // the plane's size, and what's below is by it: on a wide picture all of it is drawn larger (`size`; flight-frame.js, viewOf)
const LINKS = 28; // of its streamer
const SEGMENT = 0.115;
const FLOW = 5.8; // units a second that what's sung runs down it: a vibrato's waves are about a unit long, three along the tail, and the slow ones under them as long as it is
const AFTER = 30; // how soon its height is where it's sung, a spring's second: a moment after its nose, which takes it there
const WIDE = 0.44; // how far those go to a side, at its end
const [SWAY, FULL] = [0.23, 0.6]; // how far a wave takes it to a side at the very most, and the swing, in semitones, that comes near it: half a semitone is seen on a phone, two are no wilder
/** How much paler than the land's own light the paper is, 0 to 1, and how wide its ink edge, in its own units: the palest of three, so the plane is found at sunset too (Hillel, 2026-12-23). */
const [PALER, INKED] = [0.75, 0.032];
const LEVEL = 0.4; // how far it's turned to the camera flying level, in radians: its planform, the same at any height
const STILL = [0, 0];
const [EDGE, RIBBON] = [10, 0.12]; // px a streamer keeps from the picture's edge, and half its width
const EASY = 0.4; // of the way from the plane to the staff, the ribbon's as it's towed; past it, it gives way
const BANK = 4; // how much it banks into the way's bends: there to be felt, up and down is what's to be read
/**
 * The streamer's own slow wave, there with a voice or none, so it's never a straight stick: how far to a side it is `back` units from the plane at
 * `time`, in units, a tenth of the plane's width at the most, and it runs down to the end in about two waves. `own`: a plane's place in it.
 */
export const IDLE = { most: 0.15, every: 2.1, long: 2.3 };
export const idleAt = (back, time, own = 0) => IDLE.most * Math.min(1, back / 0.6) ** 1.3 * Math.sin(2 * Math.PI * (time / IDLE.every - back / IDLE.long) + own + 0.5 * Math.sin(time * 0.6));
/** How wide it is, `k` 0 where it's tied to 1 at its end: narrow for the first third, or it's the stem of a mushroom. */
export const widthAt = (k) => 0.6 + 0.4 * Math.min(1, k * 3) ** 2 * (3 - 2 * Math.min(1, k * 3));

/** How much the sheet gives, its nose first and its tail after, for how far `nose` is up: more in the biggest falls, so it's still a shape there, never a line. */
const arched = (nose) => clamp(-nose * 0.3 + Math.max(0, -nose - 0.2) * 0.5, -0.05, 0.18);

// Value noise and fbm, shared by every shader.
export const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
`;

/** One step of a critically damped spring (`s` is { x, v }): the same path at any frame rate, no overshoot, no pops. */
export function spring(s, target, omega, dt) {
    const x = s.x - target;
    const e = Math.exp(-omega * dt);
    const c = s.v + omega * x;
    s.x = target + (x + c * dt) * e;
    s.v = (s.v - omega * c * dt) * e;
    return s.x;
}

/** The light on anything painted: three flat washes in the hour's light, its fill in the shade, a warm rim at sunset. */
const LIGHT = /* glsl */ `
uniform vec3 uLight, uLightColor, uFill, uRim; uniform float uGlowNight;
vec3 paint(vec3 lit, vec3 shade, vec3 n, vec3 world, out float tone) {
    float l = max(dot(n, uLight), 0.0);
    tone = l > 0.62 ? 1.0 : (l > 0.3 ? 0.62 : 0.25);
    vec3 c = mix(shade, lit, tone);
    vec3 light = mix(uFill * 1.05, uLightColor * 1.2, tone * 0.85 + 0.15);
    c *= light;
    vec3 v = normalize(cameraPosition - world);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    c += uRim * rim * 0.55;
    return c;
}`;

const WORLD_VERTEX_INSTANCED = /* glsl */ `
uniform vec3 uFlex; // how far its left and its right wing's tip is bent up, and how far its middle over its two ends
varying vec3 vWorld; varying vec3 vNormal; varying float vDist; varying vec2 vUv; varying vec3 vLocal; varying vec3 vTint;
void main() {
    vUv = uv; vLocal = position; vTint = vec3(1.0);
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
    #endif
    #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor;
    #endif
    vec4 w = m * vec4(position + vec3(0.0, (position.x < 0.0 ? uFlex.x : uFlex.y) * smoothstep(0.12, 0.55, abs(position.x)) + uFlex.z * 2.13 * (position.z + 0.95) * (0.42 - position.z), 0.0), 1.0);
    vWorld = w.xyz; vNormal = normalize(mat3(m) * normal);
    vec4 mv = viewMatrix * w; vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
}`;

/** The paper airplane: watercolor paper, each folded facet its own wash in the hour's light, the creases darker. */
function planeMaterial(U, own) {
    return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true, blending: THREE.NoBlending, // not that it's seen through: what is, is drawn after all that isn't, and an image in the water, which has no depth, lay on its wings
        uniforms: { ...U, ...own },
        vertexShader: WORLD_VERTEX_INSTANCED,
        fragmentShader: /* glsl */ `
uniform vec3 uPaper, uAccent; uniform float uNight, uDusk, uUnder;
varying vec3 vLocal; varying vec3 vNormal; varying vec3 vWorld;
${NOISE}
${LIGHT}
const float PALER = ${PALER.toFixed(2)}, INKED = ${INKED.toFixed(3)};
void main() {
    vec3 p = vLocal;
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    // A painted band along each wing's edge, the paper's own colour elsewhere.
    // Its color let run a little into the paper while it was wet, and pooled where it stopped.
    float bleed = fbm(p.xz * vec2(9.0, 5.0) + 3.0) - 0.5, out_ = abs(p.x) + (p.z + 0.9) * 0.05 + bleed * 0.05;
    float band = smoothstep(0.35, 0.385, out_);
    vec3 base = mix(uPaper, uAccent * (0.92 + 0.22 * fbm(p.xz * 5.0)), band * (0.78 + 0.16 * exp(-pow((out_ - 0.39) / 0.016, 2.0))));
    float tone;
    vec3 c = paint(base, base * 0.82, n, vWorld, tone);
    // Paper lets light through, and the plane is who we follow: never as dark as the land, least of all at night.
    c = mix(c, base * mix(vec3(1.06), uLightColor, 0.22), 0.5 + 0.25 * uNight + 0.15 * uDusk);
    // Paler, a warm white, so it stands off whatever is round it; under the folds' own shade, which stays.
    c = mix(c, max(c, vec3(1.0, 0.95, 0.84)), PALER * (1.0 - band));
    c *= 0.9 + 0.18 * fbm(p.xz * 12.0);
    // Folded paper: each of its planes one flat wash, the side away from the light a cooler one, laid on by hand.
    float fold = abs(p.x) - 0.12 - (p.z + 0.9) * 0.08;
    float away = smoothstep(-0.008, 0.008, p.x * (uLight.x > 0.0 ? -1.0 : 1.0)) * 0.6 + 0.4 * smoothstep(0.004, -0.004, fold + bleed * 0.012);
    c = mix(c, c * vec3(0.86, 0.86, 0.94), away * (0.75 + 0.25 * bleed) * (1.0 - 0.5 * uNight) * (1.0 + 0.6 * PALER)); // the paler, the more its folds have to say
    // The creases: the keel down the middle and the wing folds.
    float crease = min(abs(p.x), abs(abs(p.x) - 0.12 - (p.z + 0.9) * 0.08));
    c = mix(c, c * 0.62, (1.0 - smoothstep(0.0, 0.012, crease)) * 0.7);
    c *= mix(1.0, 0.92, uNight);
    c *= mix(vec3(1.0), vec3(0.66, 0.68, 0.82), uUnder); // the shadow of a bridge or an arch, as it goes through
    // Against a low sun its paper is in its own shade, the light coming through at the wings' edges, so it stands off bright water.
    float low = uDusk * (1.0 - uNight);
    c = mix(c, c * vec3(0.8, 0.66, 0.66), low * 0.75 * (1.0 - PALER) * (1.0 - band));
    // Its outline, in ink.
    float wing = 0.55 - abs(p.x) - max(0.0, (0.42 - p.z)) * 0.4015;
    float edge = min(wing, 0.42 - p.z);
    // As wide along every side as it's seen, however far off or tipped, by a share of its span.
    float wide = max(1.2, INKED / max(fwidth(p.x), 1e-5));
    float line = 1.0 - smoothstep(wide * 0.6, wide * 1.15, edge / max(fwidth(edge), 1e-5));
    c = mix(c, vec3(0.33, 0.13, 0.09), line * 0.9 * (1.0 - uNight * 0.6));
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/**
 * A stroke: the plane's paper streamer (it can glow, a glint of sun running down it), or the constellation's lines,
 * painted as light across the night (additive, drawn in to `uReveal`).
 */
export function strokeMaterial(U, colour, { light = false } = {}) {
    return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: light ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { ...U, uColor: { value: hex(colour) }, uGlow: { value: 0 }, uLightStroke: { value: light ? 1 : 0 }, uReveal: { value: 1 }, uPale: { value: 0 }, uLength: { value: 1 } },
        vertexShader: /* glsl */ `attribute float aUnder; varying float vUnder; varying vec2 vUv; void main() { vUv = uv; vUnder = aUnder; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor, uLightColor; uniform float uGlow, uLightStroke, uNight, uTime, uStill, uReveal, uPale, uLength;
varying vec2 vUv; varying float vUnder;
${NOISE}
void main() {
    vec3 c = uColor * mix(vec3(1.0), uLightColor, 0.4);
    float alpha = 1.0;
    float side = abs(vUv.y - 0.5) * 2.0;
    if (uLightStroke > 0.5) {
        // Light, brushed on: bright at its core, dry in places, its glow spreading.
        float dry = noise(vec2(vUv.x * 900.0, side * 3.0));
        float core = 1.0 - smoothstep(0.15, 0.6, side);
        alpha = (core * (0.55 + 0.45 * dry) + (1.0 - smoothstep(0.3, 1.0, side)) * 0.35) * (1.0 - smoothstep(uReveal - 0.02, uReveal, vUv.x)) * (1.0 - 0.85 * uPale);
        c = mix(vec3(1.0, 0.72, 0.35), vec3(1.0, 0.97, 0.86), core);
        c = mix(c, uColor, uGlow); // two voices' lines, each in its own color
    } else {
        // One long stroke of the brush: its sides as true as paint on paper gets, drier in streaks that run along it, and cut to a swallowtail
        // at its end. vUv.x runs the whole of it, uLength is how much of it has been won.
        float flecks = noise(vec2(vUv.x * 60.0, vUv.y * 3.0));
        float dry = noise(vec2(vUv.x * 9.0, vUv.y * 11.0));
        float wander = (noise(vec2(vUv.x * 16.0, vUv.y < 0.5 ? 2.0 : 7.0)) - 0.5) * 0.12;
        float soft = max(fwidth(side), 0.05);
        float over = min(uLength, 1.0) - 0.055 * (1.0 - side) - vUv.x;
        alpha = (1.0 - smoothstep(0.84 + wander - soft, 0.84 + wander + soft, side)) * smoothstep(0.0, max(fwidth(over), 0.004), over) * (0.9 + 0.1 * dry);
        c *= 0.92 + 0.16 * dry;
        c = mix(c, c * 0.78, smoothstep(0.5, 0.8, side) * 0.5); // its pigment pooled at the sides
        // Held, the light goes through it: gold, by night most of all, never a brown.
        c = mix(c, vec3(1.0, 0.8, 0.4) * (0.94 + 0.1 * flecks), uGlow * (0.55 + 0.27 * uNight));
        float glint = uStill > 0.5 ? 0.0 : exp(-pow((vUv.x - fract(uTime * 0.7)) * 12.0, 2.0));
        c += vec3(1.0, 0.92, 0.7) * glint * uGlow * 0.6;
        c *= mix(1.0, 0.72, uNight * (1.0 - uGlow));
    }
    alpha *= 1.0 - vUnder;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
    });
}

/** The planes of one scene: `keep` has what they're made of let go with it. */
export function flightPlanes(U, { scene, keep, still = false, BEAT, pace = 1, roll = Math.random }) {
    // A dart folded from one sheet, wings a little raised, the keel under it. Each facet is its own
    // triangle, so each takes its own wash of light.
    const geometry = keep(new THREE.BufferGeometry());
    {
        const nose = [0, 0, -0.95];
        const tailMid = [0, 0, 0.4];
        const keel = [0, -0.2, 0.32];
        const left = [-0.55, 0.07, 0.42];
        const right = [0.55, 0.07, 0.42];
        const leftFold = [-0.12, 0.02, 0.4];
        const rightFold = [0.12, 0.02, 0.4];
        // Each facet in rows from the nose, so the sheet can bend along its length.
        const rows = 6;
        const facets = [[leftFold, left], [tailMid, leftFold], [right, rightFold], [rightFold, tailMid], [keel, tailMid], [tailMid, keel]];
        const down = (to, k) => nose.map((n, i) => n + ((to[i] - n) * k) / rows);
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(facets.flatMap(([a, b]) => Array.from({ length: rows }, (_, k) => {
            const [a0, b0, a1, b1] = [down(a, k), down(b, k), down(a, k + 1), down(b, k + 1)];
            return k ? [a0, a1, b1, a0, b1, b0] : [a0, a1, b1];
        }).flat(2)), 3));
        geometry.computeVertexNormals();
    }

    let size = 1;
    const all = new Set(); // what's to be done in each for another
    function make({ tint = null, light = false, side = 0 } = {}) {
        const colors = { uPaper: { value: hex(PAPER) }, uAccent: { value: hex(ACCENT) }, uFlex: { value: new THREE.Vector3() } };
        const mesh = new THREE.Mesh(geometry, keep(planeMaterial(U, colors)));
        mesh.scale.setScalar(PLANE * size);
        mesh.renderOrder = 6.95; // over the land, its water, the sky and the rings, and under its own streamer

        // Its streamer: a strip of painted paper flecks from the tail, a little longer with each catch, shorter with a miss.
        const count = light ? LINKS / 2 : LINKS;
        const every = (LINKS - 1) / (count - 1); // a friend's links are further apart, so theirs hangs as long
        const links = Array.from({ length: count }, () => ({ p: new THREE.Vector3(), out: 0 }));
        // Drawn finer than it's towed, so a voice's wave along it is a curve: `[x, y, z]` each.
        const finer = light ? 4 : 3;
        const dots = (count - 1) * finer + 1;
        const drawnAt = Array.from({ length: dots }, () => [0, 0, 0]);
        const moved = Array(dots).fill(STILL); // how far the voice's wave takes each to its side
        const across = links.map(() => [1, 0, 0]); // the way to its side at each link, as it's seen, and how much of its length is seen there
        const ribbonGeometry = keep(new THREE.BufferGeometry());
        const positions = new Float32Array(dots * 2 * 3);
        ribbonGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const uv = [];
        const index = [];
        for (let i = 0; i < dots; i++) {
            uv.push(i / (dots - 1), 0, i / (dots - 1), 1);
            if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
        }
        const hidden = new Float32Array(dots * 2); // how far each point is under another streamer it's wound with
        ribbonGeometry.setAttribute('aUnder', new THREE.BufferAttribute(hidden, 1));
        ribbonGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        ribbonGeometry.setIndex(index);
        const ribbonMat = keep(strokeMaterial(U, ACCENT));
        ribbonMat.uniforms.uLength.value = 0;
        const ribbon = new THREE.Mesh(ribbonGeometry, ribbonMat);
        ribbon.frustumCulled = false;
        ribbon.renderOrder = 7;
        scene.add(mesh, ribbon);

        // As it's drawn: springs over the rules' own height, so it accelerates and settles like something with weight.
        const drawn = { y: null, pitch: { x: LEVEL, v: 0 }, roll: { x: 0, v: 0 }, yaw: { x: 0, v: 0 } };
        let air = flightAir({ still, roll });
        let sway = 0;
        const towed = flightRibbon(links, { every });
        towed.size = size;
        const resized = () => {
            mesh.scale.setScalar(PLANE * size);
            towed.size = size;
        };
        const foot = new THREE.Vector3(); // where the streamer is tied
        const nose = new THREE.Vector3();
        const seen = new THREE.Vector3();

        /** World units from where the streamer is tied to the picture's edge on that `side`, as it's seen. */
        function roomTo(side, { width, pixels }, camera) {
            const x = (seen.copy(foot).project(camera).x * 0.5 + 0.5) * width;
            return ((side > 0 ? width - x : x) - EDGE) / pixels;
        }

        /** What's drawn of its streamer brought inside the picture and out from under its buttons, each point along the way it's seen. */
        function keptIn(view, camera) {
            const { width, height, pixels, corners, holds = 1 } = view;
            const toPx = (v) => (v.project(camera), [(v.x * 0.5 + 0.5) * width, (0.5 - v.y * 0.5) * height]);
            const [fx, fy] = toPx(seen.copy(foot));
            const [left, right, under] = [(fx - EDGE) / pixels, (width - EDGE - fx) / pixels, (height - EDGE - fy) / pixels];
            for (let i = 1; i < dots; i++) {
                const point = drawnAt[i];
                const [px, py] = toPx(seen.set(...point));
                const [x, y] = [(px - fx) / pixels, (fy - py) / pixels];
                const inX = heldIn(x, x > 0 ? right : left);
                const over = (fy - ceilingAt(view, fx + inX * pixels, corners, RIBBON)) / pixels; // less than nothing where it has gone aside under a button
                const inY = Math.min(heldIn(y, y > 0 ? over : under), Math.max(over, -under));
                if (inX === x && inY === y) continue;
                const { z } = seen;
                seen.set(((fx + inX * pixels) / width) * 2 - 1, 1 - ((fy - inY * pixels) / height) * 2, z).unproject(camera);
                ['x', 'y', 'z'].forEach((axis, a) => (point[a] += (seen[axis] - point[a]) * holds));
            }
        }

        /** The side of `at` with more of the picture between the clef and the staff, -1 or 1. */
        const roomier = ({ seen: m, from = -1, x: to }, { x, y, z }) => {
            const here = (m[0] * x + m[4] * y + m[8] * z + m[12]) / (m[3] * x + m[7] * y + m[11] * z + m[15]);
            return to - here > here - from ? 1 : -1;
        };

        const plane = {
            mesh,
            ribbon,
            links,
            side,
            back: 0,
            get length() {
                return ribbonMat.uniforms.uLength.value;
            },
            get glow() {
                return ribbonMat.uniforms.uGlow.value;
            },
            /** Its height and its nose, each { x, v } on a spring; the height is null till it has flown. */
            get height() {
                return drawn.y;
            },
            pitch: drawn.pitch,

            /**
             * To `x`, `y`, its height eased by a spring (under 0.05 s behind the rules, closing on what's sung). It banks into
             * the way's turns and noses up as it really climbs. It shows the camera the same planform at any height: seen level, a
             * folded dart is only a line. `aim` is the height that's sung as soon as it's heard, ahead of `y`, and the nose goes by that; `wanted`
             * whether there should be a voice, `rest` how much it's still on the grass, `lean` the picture's own roll, taken back. The rest of
             * how it moves is flight-air.js's: in its attitude and its wings, never in its place, which is the pitch.
             */
            fly({ x, y, beat, dt, state = null, aim = y, wanted = false, near = 0, rest = 0, lean = 0, keel = -Infinity, camera, distance }) {
                sway += dt;
                const shake = (state?.shake ?? 0) * (1 - (state?.wave?.on ?? 0)); // a vibrato isn't a wobble: the plane holds still, and the streamer waves
                if (drawn.y === null) drawn.y = { x: y, v: 0 };
                spring(drawn.y, Math.max(y, keel), state ? AFTER : 5, dt);
                mesh.position.set(x + plane.side, drawn.y.x, -beat * BEAT - plane.back);
                const seen = Math.atan2(mesh.position.y - camera.position.y, distance);
                const turn = pathX(beat + 0.6) - 2 * pathX(beat) + pathX(beat - 0.6);
                const bend = (pathX(beat + 0.5) - pathX(beat - 0.5)) * -0.2;
                if (still) {
                    spring(drawn.pitch, LEVEL + seen + clamp(drawn.y.v * 0.035, -0.5, 0.5), 13, dt);
                    spring(drawn.roll, -turn * BANK, 6, dt);
                    spring(drawn.yaw, bend, 6, dt);
                    mesh.rotation.set(drawn.pitch.x, drawn.yaw.x, drawn.roll.x);
                    return;
                }
                air.step({ aim: Math.max(aim, keel), from: drawn.y.x, speed: state ? drawn.y.v : 0, voice: (state?.heard ?? null) !== null, wanted, held: state?.glow ?? false, shake, song: beat * pace, near, rest, dt });
                const nose = LEVEL + seen + air.nose; // already eased, and in time: another spring would leave it behind the voice
                if (dt) drawn.pitch.v = (nose - drawn.pitch.x) / dt;
                drawn.pitch.x = nose;
                give(drawn.roll, -turn * BANK + lean + air.lean, 9, 0.52, dt);
                give(drawn.yaw, bend + air.swing, 7, 0.7, dt);
                colors.uFlex.value.set(air.left, air.right, arched(air.nose));
                const flutter = Math.sin(sway * 21) * 0.035 * air.shaken;
                mesh.position.x += air.drift;
                mesh.rotation.set(nose + flutter, drawn.yaw.x, drawn.roll.x + flutter * 0.6);
            },

            /**
             * Its streamer, towed (flight-ribbon.js): never over its wings, as `camera` sees them. `pull` and `full` are how much the boost draws it
             * out; `weave(k, p, moved)` moves a point of it to where it's wound with a friend's, `k` 0 at the tail to 1, and gives how far it's under theirs there (flight-twine.js).
             * `clear`, -1 or 1, is the side away from a friend's wing, the way it goes round its own; left out, the way's bends say.
             * `wave` is what the voice writes on it (flight-wave.js): it leaves the plane as it's sung, and runs down to the end.
             * `view`: the screen's (flight-frame.js, viewOf) with the `corners` its buttons stand in, to be kept inside of; `holds`, 0 to 1, how much of that there is yet.
             * `within`, `{ seen, from, x }`: it stays between `from` and `x` on the screen (-1 to 1; `seen` the camera's own matrix), the clef's end and where the notes' staff begins. It's towed as ever and only
             * drawn so: what would go past is laid closer and closer to there, as cloth against a pane, never a cut or a stop.
             */
            trail({ beat, dt, count: caught, glow = false, pull = 0, stream = 0, full = 0, weave = null, wave = null, needs = 0, clear: away = 0, within = null, camera, view = null }) {
                const clear = Math.sign(away);
                plane.tied(foot);
                nose.set(0, 0, -0.95).multiplyScalar(PLANE * size).applyEuler(mesh.rotation).add(mesh.position);
                const eye = camera.position;
                const shown = (eye.z - foot.z) / Math.max(1, eye.z - nose.z); // the nose, drawn at the tail's own distance
                const wings = { turn: mesh.rotation.z, high: (nose.y - eye.y) * shown - (foot.y - eye.y) };
                const side = clear || (stream > 0.01 && within ? roomier(within, foot) : pathX(beat + 1.5) > pathX(beat) ? -1 : 1); // the outside of the way's next turn; streaming out, where there's most room
                if (still) towed.rest({ foot, wings, eye, side, weight: needs * 1.4, bend: (back) => pathX(beat - back / BEAT) - pathX(beat) });
                else towed.step({ foot, wings, eye, side, firm: clear !== 0, room: view ? roomTo(side, view, camera) : Infinity, pull, stream, life: wave?.full ?? 1, whip: drawn.roll.v, weight: needs * 1.4, time: U.uTime.value, dt });
                const at = (i) => links[i].p;
                // The way from `a` to `b` as it's seen, near `a`'s distance: what comes toward the eye also goes out from the middle of the picture.
                const seenWay = (ax, ay, az, bx, by, bz) => {
                    const nearer = (bz - az) / Math.max(1, eye.z - bz);
                    return [bx - ax + (bx - eye.x) * nearer, by - ay + (by - eye.y) * nearer];
                };
                for (let i = 0; i < dots; i++) {
                    const [one, t] = [Math.min(count - 2, Math.floor(i / finer)), i / finer - Math.min(count - 2, Math.floor(i / finer))];
                    const [a, b, c, d] = [at(Math.max(0, one - 1)), at(one), at(one + 1), at(Math.min(count - 1, one + 2))];
                    drawnAt[i][0] = between(a.x, b.x, c.x, d.x, t);
                    drawnAt[i][1] = between(a.y, b.y, c.y, d.y, t);
                    drawnAt[i][2] = b.z + (c.z - b.z) * t;
                }
                moved.fill(STILL);
                let waves = 0; // 0 to 1: how much of a wave there is anywhere along it
                if (!still) {
                    // To its side as it's seen, the same side from one moment to the next, or the wave would jump over.
                    const step = SEGMENT * every * (1 + 0.35 * pull); // at a size of 1, as all that's worked out along it
                    let [ax, ay] = across[0];
                    links.forEach((_, i) => {
                        const [a, b] = [at(Math.max(0, i - 1)), at(Math.min(count - 1, i + 1))];
                        const [x, y] = seenWay(a.x, a.y, a.z, b.x, b.y, b.z);
                        const long = Math.hypot(x, y) || 1;
                        const way = y * ax - x * ay < 0 ? -1 : 1;
                        [ax, ay] = [ax + ((y * way) / long - ax) * 0.5, ay + ((-x * way) / long - ay) * 0.5];
                        const one = Math.hypot(ax, ay) || 1;
                        [ax, ay] = [ax / one, ay / one];
                        across[i][0] = ax;
                        across[i][1] = ay;
                        across[i][2] = Math.min(1, 0.12 + (long / size / (step * (i && i < count - 1 ? 2 : 1))) * 1.1); // seen short, a full swing would be a scribble
                    });
                    for (let i = 1; i < dots; i++) {
                        const back = (i / finer) * step;
                        const swing = wave ? wave.at(back / FLOW) : 0;
                        const flow = wave ? wave.flow(back / FLOW) : 0;
                        waves = Math.max(waves, 0.35, Math.min(1, Math.abs(swing) / 0.15));
                        const one = Math.min(count - 2, Math.floor(i / finer));
                        const t = i / finer - one;
                        const [here, there] = [across[one], across[one + 1]];
                        const tied = Math.min(1, back / 0.45);
                        const loose = Math.min(1, back / 2.2);
                        let far = (SWAY * Math.tanh(swing / FULL) * tied * tied * (3 - 2 * tied) + WIDE * flow * loose * (2 - loose) + idleAt(back, U.uTime.value, plane.side * 1.3) * (1 - 0.5 * (wave?.full ?? 0))) * size * (here[2] * (1 - t) + there[2] * t);
                        far *= 1 - 0.75 * clamp((stream - 0.75) / 0.4, 0, 1); // snapped out straight, it hardly waves
                        moved[i] = [(here[0] * (1 - t) + there[0] * t) * far, (here[1] * (1 - t) + there[1] * t) * far];
                        drawnAt[i][0] += moved[i][0];
                        drawnAt[i][1] += moved[i][1];
                    }
                }
                // Wound with a friend's: laid along the line they share, the voice's own wave still in it, less where the turns are close.
                for (let i = 1; weave && i < dots; i++) {
                    const [x, y] = drawnAt[i];
                    const under = weave(i / (dots - 1), drawnAt[i], moved[i]);
                    hidden[2 * i] = hidden[2 * i + 1] = under;
                    if (x !== drawnAt[i][0] || y !== drawnAt[i][1]) waves = Math.max(waves, 0.6); // it turns as quickly as a wave does
                }
                if (weave) ribbonGeometry.attributes.aUnder.needsUpdate = true;
                if (within) {
                    const m = within.seen;
                    const off = ([x, y, z]) => m[3] * x + m[7] * y + m[11] * z + m[15];
                    const seenAt = (p) => (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / off(p);
                    const tied = seenAt(drawnAt[0]);
                    for (let i = 1; i < dots; i++) {
                        const p = drawnAt[i];
                        const w = off(p);
                        const now = seenAt(p);
                        const half = (0.11 * size * m[0]) / w; // its own half width
                        const way = now < tied ? -1 : 1;
                        const most = way < 0 ? Math.max(0, tied - (within.from ?? -9) - half) : Math.max(0, within.x - half - tied); // how far it may go, that way
                        const far = Math.abs(now - tied);
                        const free = most * EASY;
                        if (far <= free) continue;
                        const room = Math.max(1e-4, most - free);
                        const to = tied + way * (free + room * Math.tanh((far - free) / room));
                        p[0] += ((to - now) * w) / (m[0] - now * m[3]);
                    }
                }
                if (view) keptIn(view, camera);
                // Its width lies across its way as it's seen, or on a curve it would be seen edge on; carried from point to point, so it never twists.
                let [ax, ay] = [1, 0];
                const apart = ((SEGMENT * every) / finer) * 2 * size;
                const soon = 1 - (0.3 - 0.29 * waves) ** (1 / finer); // at once on a voice's wave: slow to turn, it would be a thread on every other slope
                for (let i = 0; i < dots; i++) {
                    const [a, b, p] = [drawnAt[Math.max(0, i - 1)], drawnAt[Math.min(dots - 1, i + 1)], drawnAt[i]];
                    const [x, y] = seenWay(...a, ...b).map((v) => v / apart);
                    const long = Math.hypot(x, y);
                    const way = y * ax - x * ay < 0 ? -1 : 1;
                    const much = long > 0.01 ? Math.min(1, long * (1.6 + 8 * waves)) : 0;
                    [ax, ay] = [ax + ((y * way) / (long || 1) - ax) * much * soon, ay + ((-x * way) / (long || 1) - ay) * much * soon];
                    const one = Math.hypot(ax, ay) || 1;
                    [ax, ay] = [ax / one, ay / one];
                    const width = size * (0.085 + 0.02 * full) * widthAt(i / (dots - 1)) * (1 - ((i / finer) * every * 0.55) / LINKS);
                    positions.set([p[0] - ax * width, p[1] - ay * width, p[2], p[0] + ax * width, p[1] + ay * width, p[2]], i * 6);
                }
                ribbonGeometry.attributes.position.needsUpdate = true;
                const { uLength, uGlow } = ribbonMat.uniforms;
                uLength.value += (Math.max(caught / 8, needs) - uLength.value) * Math.min(1, dt * 4);
                uGlow.value += ((glow && !light ? 1 : 0) - uGlow.value) * Math.min(1, dt * 5);
            },

            /** A point of its streamer as it was last drawn, `k` 0 at the plane to 1 at its end, into `at`. */
            along(k, at) {
                const x = Math.min(1, Math.max(0, k)) * (dots - 1);
                const i = Math.min(dots - 2, Math.floor(x));
                const [a, b] = [drawnAt[i], drawnAt[i + 1]];
                return at.set(a[0] + (b[0] - a[0]) * (x - i), a[1] + (b[1] - a[1]) * (x - i), a[2] + (b[2] - a[2]) * (x - i));
            },
            /** Where its streamer is tied, into `at`. */
            tied: (at) => at.set(0, -0.02, 0.42).multiplyScalar(PLANE * size).applyEuler(mesh.rotation).add(mesh.position),

            /** Through a ring: its air lifts the nose and the wings a little. */
            caught() {
                if (still) return;
                air.caught();
            },
            /** The wind at its edge while it waits on the grass: -1 to 1, by the side it's on. */
            get breeze() {
                return air.breeze;
            },

            /** A friend's color: on the wings' edges and the streamer, and a breath of it in the paper. Null, the singer's own. */
            tint(color) {
                colors.uPaper.value.set(PAPER);
                colors.uAccent.value.set(color ?? ACCENT);
                ribbonMat.uniforms.uColor.value.set(color ?? ACCENT);
                if (color !== null) colors.uPaper.value.lerp(hex(color), 0.2);
            },

            show(on) {
                mesh.visible = ribbon.visible = on;
            },

            /** Its streamer as if it had only now come out: it can't be towed backwards. */
            untow() {
                towed.reset();
            },

            /** As if it had only now come into the air (a flight joined halfway). */
            reset() {
                drawn.y = null;
                for (const s of [drawn.pitch, drawn.roll, drawn.yaw]) Object.assign(s, { x: s === drawn.pitch ? 0.4 : 0, v: 0 });
                air = flightAir({ still, roll });
                towed.reset();
            },

            dispose() {
                all.delete(resized);
                scene.remove(mesh, ribbon);
                [mesh.material, ribbonMat, ribbonGeometry].forEach((thing) => thing.dispose());
            },
        };
        all.add(resized);
        if (tint !== null) plane.tint(tint);
        return plane;
    }

    return {
        make,
        /** How much larger they're drawn, streamers and all, till they fly home (flight-frame.js, viewOf). */
        set size(to) {
            if (to === size) return;
            size = to;
            all.forEach((resized) => resized());
        },
    };
}
