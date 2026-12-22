// Fly the Song's paper airplane and its streamer: one plane, the same for every singer (Hillel, 2026-12-22: "i prefer todays plane"). Up
// to four can be in the air at once, for friends singing the other parts: the shape and the brushes are shared, all the rest is each
// plane's own.
//
//   const planes = flightPlanes(U, { scene, keep, still, BEAT })
//   const plane = planes.make()                                     the singer's own
//   const friend = planes.make({ tint, light: true, side: 1.6 })    a friend's: its paper and streamer in a quiet `tint`, half the
//                                                                   streamer's links and no glow, `side` units beside the way
//   plane.fly({ x, y, beat, dt, state, nose, lean, swing, keel, camera, distance })    where it's sung to
//   plane.trail({ beat, dt, count, glow, pull, full, weave, camera })      its streamer, after `fly`: a little longer with each catch
//   plane.mesh, .ribbon, .links (each { p }), .length (0 to 1), .glow, .height, .pitch   to read
//   plane.caught(), .tint(color or null), .side, .show(on), .reset(), .dispose()

import * as THREE from 'three';
import { flightAir, give } from './flight-air.js';
import { flightRibbon } from './flight-ribbon.js';
import { pathX } from './kite-game.js';

const hex = (h) => new THREE.Color(h);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

const PAPER = 0xf6ead3;
const ACCENT = 0xd9583b;
const PLANE = 1.4; // the plane's size
const LINKS = 28; // of its streamer
const SEGMENT = 0.115;
const SHOWN = 0.27; // the least it's ever turned to the camera, in radians: seen level, a folded dart is only a line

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
uniform vec2 uFlex; // how far its left and its right wing's tip is bent up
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
    vec4 w = m * vec4(position + vec3(0.0, (position.x < 0.0 ? uFlex.x : uFlex.y) * smoothstep(0.12, 0.55, abs(position.x)), 0.0), 1.0);
    vWorld = w.xyz; vNormal = normalize(mat3(m) * normal);
    vec4 mv = viewMatrix * w; vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
}`;

/** The paper airplane: watercolor paper, each folded facet its own wash in the hour's light, the creases darker. */
function planeMaterial(U, own) {
    return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, ...own },
        vertexShader: WORLD_VERTEX_INSTANCED,
        fragmentShader: /* glsl */ `
uniform vec3 uPaper, uAccent; uniform float uNight, uDusk, uUnder;
varying vec3 vLocal; varying vec3 vNormal; varying vec3 vWorld;
${NOISE}
${LIGHT}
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
    c *= 0.9 + 0.18 * fbm(p.xz * 12.0);
    // Folded paper: each of its planes one flat wash, the side away from the light a cooler one, laid on by hand.
    float fold = abs(p.x) - 0.12 - (p.z + 0.9) * 0.08;
    float away = smoothstep(-0.008, 0.008, p.x * (uLight.x > 0.0 ? -1.0 : 1.0)) * 0.6 + 0.4 * smoothstep(0.004, -0.004, fold + bleed * 0.012);
    c = mix(c, c * vec3(0.86, 0.86, 0.94), away * (0.75 + 0.25 * bleed) * (1.0 - 0.5 * uNight));
    // The creases: the keel down the middle and the wing folds.
    float crease = min(abs(p.x), abs(abs(p.x) - 0.12 - (p.z + 0.9) * 0.08));
    c = mix(c, c * 0.62, (1.0 - smoothstep(0.0, 0.012, crease)) * 0.7);
    c *= mix(1.0, 0.92, uNight);
    c *= mix(vec3(1.0), vec3(0.66, 0.68, 0.82), uUnder); // the shadow of a bridge or an arch, as it goes through
    // Against a low sun its paper is in its own shade, the light coming through at the wings' edges, so it stands off bright water.
    float low = uDusk * (1.0 - uNight);
    c = mix(c, c * vec3(0.8, 0.66, 0.66), low * 0.75 * (1.0 - band));
    // Its outline, in ink.
    float wing = 0.55 - abs(p.x) - max(0.0, (0.42 - p.z)) * 0.4015;
    c = mix(c, vec3(0.3, 0.17, 0.16), (1.0 - smoothstep(0.012, 0.03, min(wing, 0.42 - p.z))) * 0.75 * (1.0 - uNight * 0.6));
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
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor, uLightColor; uniform float uGlow, uLightStroke, uNight, uTime, uStill, uReveal, uPale, uLength;
varying vec2 vUv;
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
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
    });
}

/** The planes of one scene: `keep` has what they're made of let go with it. */
export function flightPlanes(U, { scene, keep, still = false, BEAT, roll = Math.random }) {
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
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([
            ...nose, ...leftFold, ...left, ...nose, ...tailMid, ...leftFold, ...nose, ...right, ...rightFold, ...nose, ...rightFold, ...tailMid, ...nose, ...keel, ...tailMid, ...nose, ...tailMid, ...keel,
        ], 3));
        geometry.computeVertexNormals();
    }

    function make({ tint = null, light = false, side = 0 } = {}) {
        const colors = { uPaper: { value: hex(PAPER) }, uAccent: { value: hex(ACCENT) }, uFlex: { value: new THREE.Vector2() } };
        const mesh = new THREE.Mesh(geometry, keep(planeMaterial(U, colors)));
        mesh.scale.setScalar(PLANE);
        mesh.renderOrder = 7;

        // Its streamer: a strip of painted paper flecks from the tail, a little longer with each catch, shorter with a miss.
        const count = light ? LINKS / 2 : LINKS;
        const every = (LINKS - 1) / (count - 1); // a friend's links are further apart, so theirs hangs as long
        const links = Array.from({ length: count }, () => ({ p: new THREE.Vector3(), out: 0 }));
        const woven = links.map(() => new THREE.Vector3()); // where a braid draws them
        const before = new THREE.Vector3();
        const ribbonGeometry = keep(new THREE.BufferGeometry());
        const positions = new Float32Array(count * 2 * 3);
        ribbonGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const uv = [];
        const index = [];
        for (let i = 0; i < count; i++) {
            uv.push(i / (count - 1), 0, i / (count - 1), 1);
            if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
        }
        ribbonGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        ribbonGeometry.setIndex(index);
        const ribbonMat = keep(strokeMaterial(U, ACCENT));
        ribbonMat.uniforms.uLength.value = 0;
        const ribbon = new THREE.Mesh(ribbonGeometry, ribbonMat);
        ribbon.frustumCulled = false;
        ribbon.renderOrder = 7;
        scene.add(mesh, ribbon);

        // As it's drawn: springs over the rules' own height, so it accelerates and settles like something with weight.
        const drawn = { y: null, pitch: { x: 0.4, v: 0 }, roll: { x: 0, v: 0 }, yaw: { x: 0, v: 0 } };
        let air = flightAir({ still, roll });
        let sway = 0;
        const towed = flightRibbon(links, { every });
        const foot = new THREE.Vector3(); // where the streamer is tied
        const nose = new THREE.Vector3();

        const plane = {
            mesh,
            ribbon,
            links,
            side,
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
             * To `x`, `y`, its height eased by a spring (about 0.06 s behind the rules, closing on what's sung). It banks into
             * the way's turns and noses up as it really climbs. It shows the camera the same planform at any height: seen level, a
             * folded dart is only a line. `lead` is how far the voice is ahead of it and `next` how far the note about to come is, up; `wanted`
             * whether there should be a voice, `rest` how much it's still on the grass, `lean` the picture's own roll, taken back. The rest of
             * how it moves is flight-air.js's: in its attitude and its wings, never in its place, which is the pitch.
             */
            fly({ x, y, beat, dt, state = null, lead = 0, next = 0, wanted = false, rest = 0, lean = 0, keel = -Infinity, camera, distance }) {
                sway += dt;
                const shake = state?.shake ?? 0;
                if (drawn.y === null) drawn.y = { x: y, v: 0 };
                spring(drawn.y, Math.max(y, keel), state ? 34 : 5, dt);
                mesh.position.set(x + plane.side, drawn.y.x, -beat * BEAT);
                const seen = Math.atan2(mesh.position.y - camera.position.y, distance);
                const turn = pathX(beat + 0.6) - 2 * pathX(beat) + pathX(beat - 0.6);
                const bend = (pathX(beat + 0.5) - pathX(beat - 0.5)) * -0.4;
                if (still) {
                    spring(drawn.pitch, 0.4 + seen + clamp(drawn.y.v * 0.035, -0.5, 0.5), 13, dt);
                    spring(drawn.roll, -turn * 9, 6, dt);
                    spring(drawn.yaw, bend, 6, dt);
                    mesh.rotation.set(drawn.pitch.x, drawn.yaw.x, drawn.roll.x);
                    return;
                }
                air.step({ speed: state ? drawn.y.v : 0, lead, next, voice: (state?.heard ?? null) !== null, wanted, held: state?.glow ?? false, shake, turn, rest, dt });
                give(drawn.pitch, 0.4 + seen + air.nose, 14, 0.58, dt);
                give(drawn.roll, -turn * 9 + lean + air.lean, 9, 0.52, dt);
                give(drawn.yaw, bend + air.swing, 7, 0.7, dt);
                colors.uFlex.value.set(air.left, air.right);
                const flutter = Math.sin(sway * 21) * 0.035 * shake;
                const turned = (drawn.pitch.x - seen - SHOWN) / 0.07;
                const pitch = seen + SHOWN + 0.07 * (turned > 20 ? turned : Math.log1p(Math.exp(turned)));
                mesh.rotation.set(pitch + flutter, drawn.yaw.x, drawn.roll.x + flutter * 0.6);
            },

            /**
             * Its streamer, towed (flight-ribbon.js): never over its wings, as `camera` sees them. `pull` and `full` are how much the boost draws it
             * out; `weave(k, p)` answers where a link is drawn instead of where it's towed, `k` 0 at the tail to 1 (two streamers that braid).
             */
            trail({ beat, dt, count: caught, glow = false, pull = 0, full = 0, weave = null, camera }) {
                foot.set(0, -0.02, 0.42).multiplyScalar(PLANE).applyEuler(mesh.rotation).add(mesh.position);
                nose.set(0, 0, -0.95).multiplyScalar(PLANE).applyEuler(mesh.rotation).add(mesh.position);
                const eye = camera.position;
                const shown = (eye.z - foot.z) / Math.max(1, eye.z - nose.z); // the nose, drawn at the tail's own distance
                const wings = { turn: mesh.rotation.z, high: (nose.y - eye.y) * shown - (foot.y - eye.y) };
                const side = pathX(beat + 1.5) > pathX(beat) ? -1 : 1; // the outside of the way's next turn
                if (still) towed.rest({ foot, wings, eye, side, bend: (back) => pathX(beat - back / BEAT) - pathX(beat) });
                else towed.step({ foot, wings, eye, side, pull, whip: drawn.roll.v, time: U.uTime.value, dt });
                // Its width lies across its way as it's seen, or on a curve it would be seen edge on; carried from link to link, so it never twists.
                let [ax, ay] = [1, 0];
                if (weave) {
                    links.forEach((link, i) => woven[i].copy(weave(i / (count - 1), link.p)));
                    // Round each other in curves: a turn between two links would be a corner in a stroke this slim.
                    for (let pass = 0; pass < count / 3; pass++) {
                        before.copy(woven[0]);
                        for (let i = 1; i < count - 1; i++) {
                            const [x, y] = [woven[i].x, woven[i].y];
                            woven[i].x = x * 0.5 + (before.x + woven[i + 1].x) * 0.25;
                            woven[i].y = y * 0.5 + (before.y + woven[i + 1].y) * 0.25;
                            before.set(x, y, 0);
                        }
                    }
                }
                const at = (i) => (weave ? woven[i] : links[i].p);
                links.forEach((_, i) => {
                    const [a, b] = [at(Math.max(0, i - 1)), at(Math.min(count - 1, i + 1))];
                    const [x, y] = [(b.x - a.x) / (SEGMENT * every * 2), (b.y - a.y) / (SEGMENT * every * 2)];
                    const long = Math.hypot(x, y);
                    const way = y * ax - x * ay < 0 ? -1 : 1;
                    const turned = long > 0.01 ? Math.min(1, long * 1.6) / long : 0;
                    [ax, ay] = [ax + (y * way * turned - ax * Math.min(1, long * 1.6)) * 0.7, ay + (-x * way * turned - ay * Math.min(1, long * 1.6)) * 0.7];
                    const one = Math.hypot(ax, ay) || 1;
                    [ax, ay] = [ax / one, ay / one];
                    const width = (0.085 + 0.02 * full) * (1 - ((i * every) / LINKS) * 0.55);
                    const p = at(i);
                    positions.set([p.x - ax * width, p.y - ay * width, p.z, p.x + ax * width, p.y + ay * width, p.z], i * 6);
                });
                ribbonGeometry.attributes.position.needsUpdate = true;
                const { uLength, uGlow } = ribbonMat.uniforms;
                uLength.value += (caught / 8 - uLength.value) * Math.min(1, dt * 4);
                uGlow.value += ((glow && !light ? 1 : 0) - uGlow.value) * Math.min(1, dt * 5);
            },

            /** Through a ring: its air lifts the nose and the wings a little. */
            caught() {
                if (still) return;
                air.caught();
                drawn.pitch.v += 2;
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

            /** As if it had only now come into the air (a flight joined halfway). */
            reset() {
                drawn.y = null;
                for (const s of [drawn.pitch, drawn.roll, drawn.yaw]) Object.assign(s, { x: s === drawn.pitch ? 0.4 : 0, v: 0 });
                air = flightAir({ still, roll });
                towed.reset();
            },

            dispose() {
                scene.remove(mesh, ribbon);
                [mesh.material, ribbonMat, ribbonGeometry].forEach((thing) => thing.dispose());
            },
        };
        if (tint !== null) plane.tint(tint);
        return plane;
    }

    return { make };
}
