// What people built along the way, and never the people (docs/fly-worlds-plan.md): a farm and its windmill, a village whose
// windows light one by one, a stone viaduct, boats, balloons, islands and a lighthouse; and the falls in a gorge. All of it
// simple shapes in one sheet of triangles for each stretch, painted in the land's own light, so a place costs one draw.

import * as THREE from 'three';
import { LAND } from './life/landmap.js';
import { LISTEN } from './life/listen.js';
import { alongside } from './close.js';
import { HAND, LIGHT, OUT_OF_WORDS, OVER, PAINT, pigment, ROOM, SURFACE } from './paint.js';
import { AFLOAT, PASSAGES, RIB, ROCK, STONE, STRIPED } from './passages.js';
import { homeOf } from './home.js';
import { beside, washedIn } from './passes.js';
import { railway } from './rails.js';
import { layRailway } from './railway.js';
import { SAME } from './wander.js';
import { heightsOf } from '../flight-frame.js';
import { everyNote } from '../kite-game.js';
import { FAR_SIDE, FLAT, GOING, goesAt, thinOf, wholeFrom } from './canyon.js';
import { dice } from './worlds.js';

const WALLS = [0xf6ecd9, 0xf0dcbc, 0xe9cba8, 0xf4f1e8, 0xe3bfa2, 0xdfe0dc];
const ROOFS = [0xc4705a, 0xb0604f, 0x86849a, 0x9a7565, 0xc38458];
const SILKS = [[0xe98a78, 0xf7e6c8], [0xf0c063, 0xf8f0dc], [0x86b6a4, 0xf4ecd6], [0x8fa6d4, 0xf3e4dc], [0xd98aa6, 0xf8ead8]];
const PLAIN = 0;
const WINDOWS = 1; // a wall with windows, lit at night
export const ALOFT = 3; // a balloon, drifting, aglow in the dark
const LAMP = 4; // a light
const SWAYS = 'vec2 swaysAt(float t, float s) { return vec2(sin(t * 0.13 + s) * 1.6, sin(t * 0.28 + s) * 1.1); }'; // a balloon in the air: across, and up and down
const [HANGS, FILLS] = [3.6, 3.3]; // a balloon's middle over its basket's foot, and half its height, for one of size 1

/** Triangles gathered: `at(x, y, z, turn)` sets where the next shapes stand. */
export class Shapes {
    constructor() {
        Object.assign(this, { position: [], normal: [], color: [], extra: [], x: 0, y: 0, z: 0, c: 1, s: 0, seed: 0, size: 1, kind: PLAIN, paint: pigment(0xffffff) });
    }

    at(x, y, z, turn = 0) {
        return Object.assign(this, { x, y, z, c: Math.cos(turn), s: Math.sin(turn) });
    }

    dress(hex, kind = PLAIN, seed = 0) {
        return Object.assign(this, { paint: pigment(hex), kind, seed });
    }

    point([x, y, z], n, u, v) {
        const k = this.size;
        this.position.push(this.x + (x * this.c + z * this.s) * k, this.y + y * k, this.z + (z * this.c - x * this.s) * k);
        this.normal.push(n[0] * this.c + n[2] * this.s, n[1], -n[0] * this.s + n[2] * this.c);
        this.color.push(this.paint.r, this.paint.g, this.paint.b);
        this.extra.push(u, v, this.kind, this.seed);
    }

    /** What was put down since `from` (`extra.length` then) hangs in the air, `size` big, and moves whole (the shader's `aExtra`): each point's own place in it, across and along in one number, and up. `side`: over the words, 1, or under them, -1. */
    aloft(from, size, side) {
        for (let i = from; i < this.extra.length; i += 4) {
            const [x, y, z] = this.position.slice((i / 4) * 3, (i / 4) * 3 + 3);
            this.extra[i] = side * (Math.round((x - this.x + 4) * 100) + Math.min(0.999, Math.max(0, (z - this.z + 4) / 8)) + 1000 * Math.round(size * 100));
            this.extra[i + 1] = y - this.y;
        }
        return this;
    }

    /** A flat piece with its corners in turn (three or four), anticlockwise from outside; `w` and `h` its size for windows. */
    face(corners, w = 0, h = 0) {
        const [a, b, c] = corners;
        const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const l = Math.hypot(...n) || 1;
        const m = n.map((v) => v / l);
        const uv = [[0, 0], [w, 0], [w, h], [0, h]];
        for (const i of corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) this.point(corners[i], m, uv[i][0], uv[i][1]);
        return this;
    }

    box(w, h, d, { y = 0, x = 0, z = 0, top = true } = {}) {
        const [l, r, b, t, k, f] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
        this.face([[l, b, f], [r, b, f], [r, t, f], [l, t, f]], w, h);
        this.face([[r, b, k], [l, b, k], [l, t, k], [r, t, k]], w, h);
        this.face([[r, b, f], [r, b, k], [r, t, k], [r, t, f]], d, h);
        this.face([[l, b, k], [l, b, f], [l, t, f], [l, t, k]], d, h);
        if (top) this.face([[l, t, f], [r, t, f], [r, t, k], [l, t, k]]);
        return this;
    }

    /** A pitched roof over a box, its gables in the wall's color. */
    roof(w, h, d, y, wall, tile, eaves = 0.25) {
        const { kind, seed } = this;
        this.dress(wall, PLAIN, seed);
        this.face([[-w / 2, y, d / 2], [w / 2, y, d / 2], [0, y + h, d / 2]]);
        this.face([[w / 2, y, -d / 2], [-w / 2, y, -d / 2], [0, y + h, -d / 2]]);
        this.dress(tile, PLAIN, seed);
        const e = d / 2 + eaves;
        const o = eaves * (h / (w / 2));
        this.face([[w / 2 + eaves, y - o, e], [w / 2 + eaves, y - o, -e], [0, y + h, -e], [0, y + h, e]]);
        this.face([[-w / 2 - eaves, y - o, -e], [-w / 2 - eaves, y - o, e], [0, y + h, e], [0, y + h, -e]]);
        return Object.assign(this, { kind });
    }

    /** A turned shape: `profile` its radius and height, point by point; `tint(i)` a color for each of its `n` sides; `rough` how far from round it is. */
    turned(profile, n, tint = null, rough = 0) {
        const out = (t) => 1 + rough * (0.6 * Math.sin(2 * t + this.seed * 9) + 0.4 * Math.sin(3 * t + this.seed * 23));
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const b = ((i + 1) / n) * Math.PI * 2;
            if (tint) this.paint = pigment(tint(i));
            for (let k = 1; k < profile.length; k++) {
                const [r0, y0] = profile[k - 1];
                const [r1, y1] = profile[k];
                const slope = Math.hypot(r1 - r0, y1 - y0) || 1;
                const ny = -(r1 - r0) / slope;
                const nr = (y1 - y0) / slope;
                const corner = (r, y, t) => this.point([Math.sin(t) * r * out(t), y, Math.cos(t) * r * out(t)], [Math.sin(t) * nr, ny, Math.cos(t) * nr], t, y);
                corner(r0, y0, a); corner(r0, y0, b); corner(r1, y1, b);
                corner(r0, y0, a); corner(r1, y1, b); corner(r1, y1, a);
            }
        }
        return this;
    }

    /** A lily leaf floating at `r` across: round, notched, its rim turned up a little, its veins two greens; `bloom` a flower on it, in that color. */
    pad(r, tilt, bloom = null) {
        const [own, n, y] = [this.paint.clone(), 14, 0.03];
        const at = (i) => { const a = 0.22 + (i / n) * (Math.PI * 2 - 0.44); const k = r * (0.96 + 0.06 * Math.sin(i * 2.1 + tilt * 9)); return [Math.sin(a) * k, y + 0.025 * r * Math.sin(a + tilt * 6) + 0.03 * r, Math.cos(a) * k]; };
        for (let i = 0; i < n; i++) {
            this.paint = own.clone().multiplyScalar(i % 2 ? 1 : 0.93);
            this.face([[0, y, 0], at(i), at(i + 1)]);
        }
        if (bloom === null) return this;
        for (const [many, long, up, k] of [[8, 0.42, 0.16, 0.94], [6, 0.28, 0.3, 1]]) for (let i = 0; i < many; i++) {
            const a = ((i + k) / many) * Math.PI * 2;
            const [s, c] = [Math.sin(a) * r, Math.cos(a) * r];
            this.paint = pigment(bloom).multiplyScalar(k);
            this.face([[0, y + 0.03, 0], [s * long * 0.6 + c * 0.1, y + r * up * 0.6, c * long * 0.6 - s * 0.1], [s * long, y + r * up, c * long], [s * long * 0.6 - c * 0.1, y + r * up * 0.6, c * long * 0.6 + s * 0.1]]);
        }
        this.paint = pigment(0xf2bf4a);
        this.face([[-0.07 * r, y + 0.2 * r, 0.05 * r], [0.07 * r, y + 0.2 * r, 0.05 * r], [0, y + 0.24 * r, -0.08 * r]]);
        return this;
    }

    /** All of it, or only the corners between two. */
    geometry(from = 0, to = undefined) {
        const g = new THREE.BufferGeometry();
        const cut = (list, many) => new THREE.Float32BufferAttribute(from || to ? list.slice(from * many, to && to * many) : list, many);
        g.setAttribute('position', cut(this.position, 3));
        g.setAttribute('normal', cut(this.normal, 3));
        g.setAttribute('aColor', cut(this.color, 3));
        g.setAttribute('aExtra', cut(this.extra, 4));
        return g;
    }
}

const past = (one) => `vExtra.w > ${(one - 0.015).toFixed(3)}`;
/** The Red Canyon's rock: beds of cream, apricot, coral, brick and rose laid down one on another, no two as thick, each a wash with its pigment pooled along its foot (GLSL, after HAND). */
const STRATA = /* glsl */ `
uniform float uPlaneDist;
#ifdef LEDGES
uniform vec3 uLedges[3];
#endif
vec3 bedOf(float i) {
    float r = hash1(vec2(i * 0.37 + 1.7, 3.7));
    vec3 c = mix(vec3(0.985, 0.90, 0.75), vec3(0.965, 0.76, 0.54), smoothstep(0.1, 0.32, r));
    c = mix(c, vec3(0.93, 0.59, 0.42), smoothstep(0.38, 0.5, r));
    c = mix(c, vec3(0.84, 0.44, 0.33), smoothstep(0.66, 0.72, r));
    return mix(c, vec3(0.93, 0.71, 0.64), smoothstep(0.82, 0.9, r));
}
vec3 strata(vec3 w) {
    float along = w.z + w.x * 0.45;
    float h = w.y + (nz(vec2(along * 0.009, w.y * 0.012 + 0.3)).r - 0.5) * 3.4 + (nz(vec2(along * 0.043, w.y * 0.05)).g - 0.5) * 0.8 + along * 0.035;
    h += 0.42 * sin(h * 1.7) + 0.25 * sin(h * 3.9 + 1.0); // thick beds and thin
    float t = h * 0.95, i = floor(t), f = fract(t), wide = max(0.05, fwidth(t));
    vec3 c = mix(bedOf(i), bedOf(i + 1.0), smoothstep(1.0 - wide, 1.0, f));
    float near = 1.0 - smoothstep(0.12, 0.4, fwidth(t));
    float n = nz(vec2(along * 0.09, h * 0.21)).b;
    c = pooled(c, exp(-pow((f - 0.05) / 0.07, 2.0)) * (0.35 + 0.65 * n) * near);
    float line = abs(fract(t * 3.0 + 0.2 * n) - 0.5); // and the fine lines inside a bed
    c *= 1.0 - 0.13 * (1.0 - smoothstep(0.04, 0.16, line)) * near * step(0.42, hash1(vec2(i, 9.1)));
    return mix(vec3(0.88, 0.60, 0.44), c, 0.35 + 0.65 * near);
}
#ifdef RIBS
uniform vec4 uSeen[4]; uniform vec2 uComes, uGoes;
// How much of a rib's paint is left: thinned away where it comes between the eye and the plane or a ring to come, and all of it gone together once you've come through (canyon.js, leftOf): uGoes, where its far side is, and how far past that it begins.
float leftOf(vec3 w, float rag) {
    float eye = cameraPosition.z, left = 1.0;
    if (uSeen[0].w > 0.0) left = 1.0 - smoothstep(uGoes.y, uGoes.y + ${GOING}, 1.0 - (eye - uGoes.x) / max(0.01, eye - uSeen[0].z) + 0.03 * rag);
    for (int i = 0; i < 4; i++) {
        if (uSeen[i].w <= 0.0) continue;
        float k = (eye - w.z) / max(0.01, eye - uSeen[i].z);
        vec2 aside = w.xy - cameraPosition.xy - (uSeen[i].xy - cameraPosition.xy) * k;
        #ifdef LOW
        if (i == 0) aside.y *= ${FLAT};
        #endif
        float off = length(aside) / max(0.04, k);
        left *= 1.0 - (1.0 - smoothstep(uSeen[i].w, uSeen[i].w + min(1.4, uSeen[i].w), off)) * smoothstep(0.0, 0.07, 1.0 - k);
    }
    return left;
}
#endif
`;

/** `mirror`, the level of the water it's upside down in; `broken`, an image that stands behind its own feet: soon lost in the ripples, and never over what it's the image of; `ribs`, the Red Canyon's, which come and go as a wash (`ledges`, with its notes' ledges among them). */
function builtMaterial(U, snow, arrive, mirror = null, broken = false, ribs = false, ledges = false, comes = 60, rib = null) {
    return new THREE.ShaderMaterial({
        side: ribs ? THREE.FrontSide : THREE.DoubleSide, // a rib's far sides would show through it as it goes
        // A rib's own alpha is only for its paint. The sheet's is raised a little where a thin one lies, out of what `ROOM` leaves it: so the paper knows how much rock is there, though it has no depth (paper.js, uThin).
        ...(ribs ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneFactor, blendAlpha: 0 } : mirror === null ? {} : { ...OVER, depthTest: broken }),
        defines: ribs ? { RIBS: 1, ...(rib && rib.over !== null ? { LOW: 1 } : {}), ...(ledges ? { LEDGES: 1 } : {}) } : mirror === null ? {} : { MIRROR: mirror.toFixed(3), ...(broken ? { BROKEN: 1 } : {}) },
        uniforms: { ...U, uSnow: { value: snow }, uArrive: { value: arrive }, ...(ribs ? { uComes: { value: new THREE.Vector2(wholeFrom(comes), comes) }, uGoes: { value: new THREE.Vector2(rib ? rib.z - FAR_SIDE : 0, rib ? goesAt(rib) : 0) } } : {}) },
        vertexShader: /* glsl */ `
${PAINT}
${LISTEN}
${OUT_OF_WORDS}${SWAYS}
#define HANGS ${HANGS.toFixed(2)}
#define FILLS ${FILLS.toFixed(2)}
uniform float uHearth; attribute vec3 aColor; attribute vec4 aExtra; varying vec3 vColor; varying vec4 vExtra; varying float vWoke;
${SURFACE}
void main() {
    vColor = aColor; vExtra = aExtra;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWoke = max(uHearth, wokeAt(w.xyz + vec3(0.0, 0.0, 62.0))); // windows light further ahead than flowers open
    float t = uStill > 0.5 ? 0.0 : uTime; float s = aExtra.w * 6.283;
    if (aExtra.z > ${(AFLOAT - 0.5).toFixed(1)} && aExtra.z < ${(AFLOAT + 0.5).toFixed(1)}) { w.y += sin(t * 0.9 + s) * 0.09; w.x += sin(t * 0.7 + s) * 0.06 * aExtra.y; }
    if (aExtra.z > ${(ALOFT - 0.5).toFixed(1)} && aExtra.z < ${(ALOFT + 0.5).toFixed(1)}) {
        // In the air, and never behind the words: it goes round them whole.
        w.xy += swaysAt(t, s);
        float side = sign(aExtra.x), size = floor(abs(aExtra.x) / 1000.0), at = abs(aExtra.x) - size * 1000.0; size *= 0.01;
        vec4 middle = projectionMatrix * viewMatrix * vec4(w.xyz - vec3(floor(at) * 0.01 - 4.0, aExtra.y - HANGS * size, fract(at) * 8.0 - 4.0), 1.0);
        w.y += besideWords(middle, FILLS * size, side) * middle.w / projectionMatrix[1][1];
    }
    #ifdef MIRROR
    w.y = 2.0 * MIRROR - w.y; w.x += sin(w.y * 2.1 + t) * 0.16;
    #endif
    surface(w, normalize(mat3(modelMatrix) * normal));
    #ifdef BROKEN
    // As deep in the picture as the water it's seen in, so the piers stand before it.
    vec4 on = projectionMatrix * bent(viewMatrix * vec4(mix(cameraPosition, w.xyz, (cameraPosition.y - MIRROR - 0.1) / max(cameraPosition.y - w.y, 0.01)), 1.0));
    gl_Position.z = on.z / on.w * gl_Position.w;
    #endif
}`,
        fragmentShader: /* glsl */ `
uniform float uSnow; uniform vec2 uArrive, uBend; uniform vec3 uRim; varying float vWoke; varying vec3 vColor; varying vec4 vExtra; varying vec3 vWorld; varying vec3 vNormal; varying float vDist;
${PAINT}
${HAND}
${STRATA}
#ifdef MIRROR
${LAND}
#endif
void main() {
    vec3 n = normalize(vNormal);
    #ifdef MIRROR
    // Only where the eye meets water: never on the bank before it.
    float down = (cameraPosition.y - MIRROR) / max(cameraPosition.y - vWorld.y, 0.01);
    float wetHere = smoothstep(0.25, -0.6, landAt(mix(cameraPosition.xz, vWorld.xz, clamp(down, 0.0, 1.0))).g);
    if (wetHere < 0.02) discard;
    if (gl_FrontFacing) n = -n;
    #else
    if (!gl_FrontFacing) n = -n;
    #endif
    #ifdef RIBS
    // It comes out of the haze as a wash and goes as one, soft all over: never a torn edge near the plane or a word. Where there's nothing left of it, nothing's worked out.
    float rag = nz(vWorld.xy * 0.04 + vWorld.zz * 0.02).r - 0.5, left = 0.0;
    if (vExtra.x > -15.0) {
        left = (1.0 - smoothstep(uComes.x, uComes.y, vDist + notYet() + rag * 8.0)) * leftOf(vWorld, rag) * (vExtra.x < -1.0 ? smoothstep(0.1, 0.5, abs(n.z) + 1.3 * (nz(vWorld.xy * 0.9).g - 0.5)) : 1.0 - smoothstep(0.35, 1.0, vColor.x + 0.4 * rag)); // and where it's part of the wall, it is the wall
        if (vExtra.x > -1.0) left *= smoothstep(0.0, 1.0, min(vExtra.x, vExtra.y) / (1.1 * (1.0 - left) + 0.001)); // it goes from its edges inward, so no outline of it is ever left
        else left *= smoothstep(0.88, 1.0, left); // a shrub comes after the rock it stands on, which comes from its middle out, and goes before it
        if (left < 0.01) discard;
    }
    #endif
    vec4 m = nz(vWorld.xy * 0.11 + vWorld.zz * vec2(0.09, 0.05));
    float kind = vExtra.z;
    vec3 lit = vColor, shade = vColor * vec3(0.76, 0.76, 0.84);
    if (uSnow > 0.5 && (kind < 1.5 || kind > 4.5)) {
        float lies = smoothstep(0.35, 0.55, n.y + (m.b - 0.5) * 0.2);
        lit = mix(lit, vec3(0.99, 0.98, 0.965), lies);
        shade = mix(shade, vec3(0.74, 0.8, 0.92), lies);
    }
    float wet = 0.0, slab = 0.0;
    if (kind > ${(ROCK - 0.5).toFixed(1)}) {
        // What you fly through isn't in the first picture. It's painted in as you come to it, from its feet up, so no piece of it ever hangs in the sky:
        // thin as the air to begin with, the wash filling out. And a bridge past a canyon's bend comes only as that straightens, so you're never seen flying at its pier.
        float laidIn = (1.0 - smoothstep(uArrive.x, uArrive.y, cameraPosition.z - (vWorld.z - (kind > 5.5 ? vExtra.x : 0.0)) + notYet() + (vExtra.w > 0.85 ? 0.0 : abs(uBend.x) * 11.0))) * 3.3 - 0.1 - clamp(vExtra.y * 0.075, 0.0, 2.1) - (vExtra.w > 0.85 ? nz(vWorld.zy * vec2(0.02, 0.03)).g * 0.5 : (nz(vWorld.xy * 0.03 + vWorld.zz * 0.01).g * 0.36 + nz(vWorld.xy * 0.11).r * 0.18) * (kind > 5.5 ? 0.05 : 1.0)); // (a bridge's edge is a full brush's, never torn)
        #ifndef RIBS
        if (laidIn < 0.0) discard;
        // Its front is thin: the paper's grain takes the paint a speck at a time, and what's behind shows between. (In the sky's own color alone, it was a pale block before a hill or the sea.)
        float thin = smoothstep(0.0, kind > 5.5 ? 0.42 : 0.5, laidIn);
        if (thin < 0.99 && 0.02 + 0.65 * hash1(floor(gl_FragCoord.xy) * 0.137 + 3.1) + 0.33 * nz(gl_FragCoord.xy * 0.011).b > thin) discard;
        wet = 1.0 - smoothstep(0.0, 0.5, laidIn);
        if (kind > 5.5) wet = max(wet, 1.25 * (1.0 - smoothstep(0.0, 0.22, laidIn))); // its front is so thin the sky's all there is to it
        #endif
    }
    if (kind > ${(STONE - 0.5).toFixed(1)}) {
        // Courses of stone, each block its own wash, the joints only here and there.
        float row = vWorld.y / 0.82;
        vec2 block = vec2((vWorld.x + vWorld.z) / 1.7 + 0.5 * mod(floor(row), 2.0), row);
        float near = 1.0 - smoothstep(26.0, 80.0, vDist);
        lit *= 1.0 + (hash1(floor(block)) - 0.5) * 0.22 * near + (m.b - 0.5) * 0.2;
        vec2 joint = abs(fract(block) - 0.5);
        float cut = max(smoothstep(0.4, 0.49, joint.x), smoothstep(0.36, 0.48, joint.y)) * near * smoothstep(0.35, 0.65, m.g);
        lit *= 1.0 - 0.2 * cut;
        shade = lit * vec3(0.84, 0.84, 0.92); // pale stone, gray-blue in its shade
        // By night a pier near by was one dark slab: the moon's side of it is a paler wash, let run, and its courses are still found.
        float broad = nz(vec2((vWorld.x + vWorld.z) * 0.055, vWorld.y * 0.019)).r + 0.22 * dot(n, vec3(uLight.x < 0.0 ? -0.8 : 0.8, 0.5, 0.0));
        slab = uNight * near * ((smoothstep(0.45, 0.53, broad) - 0.42) * 0.62 + (hash1(floor(block) + 7.0) - 0.5) * 0.2 - 0.26 * cut);
    } else if (kind > ${(ROCK - 0.5).toFixed(1)}) {
        // Rock in its beds, cracked down, as the land's own cliffs are.
        float side = vWorld.x * 0.8 + vWorld.z;
        float face = nz(vec2(side * 0.05, vWorld.y * 0.03)).r, crack = nz(vec2(side * 0.12, vWorld.y * 0.035 + 0.4)).g, bed = nz(vec2(side * 0.012, vWorld.y * 0.05)).r;
        lit *= (0.72 + 0.44 * smoothstep(0.25, 0.75, face)) * (0.86 + 0.28 * bed) * mix(0.72, 1.0, smoothstep(0.2, 0.36, crack));
        shade = lit * (vExtra.w > 0.85 ? vec3(0.86, 0.93, 1.16) : vec3(0.7, 0.71, 0.84));
        if (${past(STRIPED)}) {
            #ifdef RIBS
            vec3 lies = vExtra.y > 14.0 ? vec3(vWorld.x * 0.8 - vWorld.y * 0.6, vWorld.x * 0.6 + vWorld.y * 0.8 + 2.6, vWorld.z) : vWorld; // a boulder that fell has its beds on a slant
            #else
            vec3 lies = vWorld;
            #endif
            vec3 rock = strata(lies) * (0.93 + 0.14 * face) * mix(0.86, 1.0, smoothstep(0.2, 0.36, crack));
#ifdef RIBS
            float off = vColor.y + (nz(vec2(vColor.z * 0.07, 0.37)).r - 0.5) * 0.5 + (nz(vec2(vColor.z * 0.5, 0.71)).g - 0.5) * 0.16; // the crack, never straight
            float wide = 0.045 * (1.0 - smoothstep(0.3, 2.6, vColor.z)) * smoothstep(-0.6, 0.1, vColor.z) * (0.35 + 1.1 * nz(vec2(vColor.z * 0.23, 0.13)).b);
            rock *= 1.0 - 0.42 * (1.0 - smoothstep(wide * 0.5, wide + 0.05, abs(off))) * smoothstep(0.004, 0.02, wide);
            #else
            rock = mix(rock, vColor, clamp(vExtra.x, 0.0, 1.0));
            #endif
            rock = mix(rock, vec3(1.0, 0.90, 0.79), 0.66 * smoothstep(3.0, 30.0, vDist - uPlaneDist)); // the further the paler: the notes to come stand off it
            lit = rock; shade = rock * vec3(1.06, 0.82, 0.70); // warm in the shade too, light thrown from wall to wall: mauve is the notes' color
            #ifdef RIBS
            if (vExtra.x < -15.0) { lit = mix(lit, vec3(0.99, 0.90, 0.79), vColor.z > 0.75 ? 0.0 : 0.3); if (vColor.z > 0.75) lit = shade; // plain stone, its under side in its own shade
            }
            else if (vExtra.x < -1.0) { lit = vColor * (0.8 + 0.5 * m.g); shade = vColor * vec3(0.5, 0.62, 0.62); }
            #endif
        }
    }
    // The little house by the water has a warmth of its own, whichever way the light falls.
    float hearth = step(abs(vExtra.w - 0.77), 0.01) * step(kind, 1.5);
    float tone = toneOf(n, kind > 5.5 ? 0.5 + (m.r - 0.5) * 0.3 : m.r); // a wall's face takes the light whole
    // You come at it with the sun beyond, so its near face would never be lit: by day the sky and the ground's own light are on it.
    tone = mix(tone, 1.0, hearth * 0.66 * (1.0 - 0.7 * uNight));
    if (kind > 4.5) tone = mix(tone, 1.0, (kind > 5.5 ? 0.62 : vExtra.w > 0.85 ? 0.34 : 0.4) * (1.0 - uDusk * 0.75) * (1.0 - uNight));
    // Each face a wash of its own, let run a little: more water at its top, its pigment settled toward its foot.
    vec4 f = nz(vWorld.xy * 0.41 + vWorld.zz * vec2(0.37, 0.21));
    float big = kind > 4.5 ? 0.35 : mix(1.0, 0.3, hearth); // on something this size the washes are broad: no speckle
    float lost = kind > 4.5 || hearth > 0.5 ? 1.0 : smoothstep(0.56, 0.8, nz(vWorld.xz * 0.013 + vWorld.y * 0.021).g); // and as the light goes round, the shade comes over it whole
    vec3 c = laidOn(lit, shade, clamp(tone + (m.b - 0.5) * 0.34 * big, 0.0, 1.0), mix(0.5, m.g * 0.55 + f.r * 0.45, big), lost);
    c = touched(c, tone, mix(vec4(0.5), vec4(m.g, f.g, f.b, m.a), big));
    c *= 0.94 + 0.12 * smoothstep(0.3, 0.7, nz(vec2(vWorld.x + vWorld.z, vWorld.y * 2.2) * 0.07).r);
    c += uRim * pow(1.0 - abs(dot(n, normalize(cameraPosition - vWorld))), 3.0) * (kind > 4.5 ? 0.12 : 0.4);
    c += (kind > 4.5 && vExtra.w > 0.98 ? vec3(0.7, 0.45, 0.35) : vColor) * vec3(0.1, 0.12, 0.2) * uNight; // the sky's own light: no wall is ever black
    c = c * (1.0 + slab) + max(slab, 0.0) * vec3(0.05, 0.08, 0.10);
    float dark = clamp(uNight * 1.15 + uDusk * 0.3, 0.0, 1.0);
    vec3 warmth = vec3(1.0, 0.8, 0.46);
    vec3 glow = vec3(0.0);
    if (kind > 0.5 && kind < 1.5) {
        // Windows: little panes, dark by day, coming on one by one as it grows dark.
        vec2 size = vec2(1.25, 1.45);
        vec2 pane = vec2(vExtra.x - 0.2, vExtra.y - 0.95) / size;
        vec2 id = floor(pane);
        vec2 f = abs(fract(pane) - 0.5);
        float r = hash1(id + vExtra.w * 97.0);
        float in2 = (1.0 - smoothstep(0.15, 0.2, f.x)) * (1.0 - smoothstep(0.17, 0.22, f.y)) * step(0.0, pane.y) * step(0.3, fract(r * 7.3));
        float on = smoothstep(r * 0.75, r * 0.75 + 0.14, dark) * step(r, 0.86);
        // A few are lit already; the rest come on, one after another, as the song reaches them.
        on *= max(step(r, 0.16), smoothstep(r * 0.72, r * 0.72 + 0.12, vWoke));
        c = mix(c, vColor * uFill * 0.42, in2 * 0.75);
        c = mix(c, warmth * (0.95 + 0.1 * r), in2 * on);
        // The warmth spills on the wall round it.
        c += warmth * on * 0.16 * (1.0 - smoothstep(0.1, 0.75, length(f)));
    } else if (kind > 2.5 && kind < 3.5) {
        // Silk, light coming through it; a burner's glow from below at night.
        c = mix(c, vColor * uLightColor, 0.4);
        glow = vColor * vec3(1.0, 0.72, 0.42) * (0.75 - 0.5 * smoothstep(1.0, 5.4, vExtra.y)) * dark * (0.8 + 0.2 * sin(uTime * 0.6 + vExtra.w * 20.0));
        c += glow;
    } else if (kind > 3.5 && kind < 4.5) c = mix(c, warmth * 1.15, dark);
    float a = 1.0;
    #ifdef MIRROR
    a = 0.62 * smoothstep(0.3, 0.56, nz(vec2(vWorld.x * 0.05, vWorld.y * 0.3 + uTime * 0.03)).g + 0.14) * step(vWorld.y, MIRROR) * wetHere * (abs(vExtra.w - 0.77) < 0.01 ? 1.0 - smoothstep(48.0, 78.0, vDist) : 1.0); // far off, the little house's roof alone was a box afloat
    c *= 0.86;
    #ifdef BROKEN
    // The ripples take it, bar by bar, more the deeper it hangs.
    vec2 on = mix(cameraPosition.xz, vWorld.xz, clamp(down, 0.0, 1.0));
    float bar = nz(vec2(on.x * 0.045 + on.y * 0.012, on.y * 0.34 + uTime * 0.03)).g * 0.65 + nz(vec2(on.x * 0.11, on.y * 0.8 - uTime * 0.02)).r * 0.35;
    float deep = clamp((MIRROR - vWorld.y) / 2.7, 0.0, 1.0);
    a = 0.66 * smoothstep(-0.12, 0.14, bar - 0.14 - 0.62 * deep) * (1.0 - smoothstep(0.45, 1.0, deep)) * wetHere;
    // A pier's sides and the edge of the shade it all lies in are the ripples' own, never ruled (railway.js: 0.5 a pier, 0.9 the shade; x is how far across).
    if (vExtra.w > 0.7) a = 0.7 * smoothstep(-0.16, 0.16, 0.68 - vExtra.x + (bar - 0.5) * 1.15) * (1.0 - smoothstep(0.74, 1.0, vExtra.x)) * wetHere;
    else if (vExtra.w > 0.4) a *= smoothstep(0.0, 0.3, min(vExtra.x, 1.0 - vExtra.x) + (bar - 0.5) * 1.1);
    #endif
    #endif
    c += hearth * vColor * vec3(0.09, 0.09, 0.1) * (1.0 - uNight);
    c = inAir(c, vWorld, vDist * (1.0 - 0.35 * dark) * (1.0 - 0.6 * hearth));
    // Far off it's no more than a pale shape in the haze.
    if (kind > 4.5 && vExtra.w < 0.85) wet = max(wet, 0.8 * smoothstep(36.0, 112.0, vDist));
    c = mix(c, airAt(vWorld.xz - cameraPosition.xz), wet * 0.8);
    #ifdef RIBS
    a = left;
    #ifdef LEDGES
    if (vExtra.x < -15.0) {
        // A note's ledge (ledges.js): plain pale stone, and gold on it as far as it's sung, a wash with its front still wet.
        a = 0.0;
        for (int i = 0; i < 3; i++) if (abs(uLedges[i].x + vExtra.x + 20.0) < 0.5) {
            float loose = nz(vec2(vWorld.z * 0.09, vWorld.y * 0.3)).g - 0.5, along = vWorld.z - uLedges[i].y + loose * 1.4;
            a = uLedges[i].z * smoothstep(0.02, 0.3, vColor.y + 0.25 * loose);
            float gilt = smoothstep(-0.2, 0.5, along) * smoothstep(0.1, 0.55, vColor.y + 0.5 * loose) * (vColor.z > 0.75 ? 0.45 : 1.0);
            c = mix(c, mix(vec3(0.97, 0.63, 0.10), vec3(1.0, 0.90, 0.58), clamp(0.75 * exp(-max(along, 0.0) * 0.8) + 0.45 * (m.g - 0.35), 0.0, 1.0)), gilt * (0.72 + 0.28 * m.r));
        }
        a *= 1.0 - smoothstep(30.0, 44.0, vDist);
        if (a < 0.01) discard;
    }
    #endif
    #endif
    gl_FragColor = vec4(c, a);
}`,
    });
}

/** A house's own colors, `{ wall, tile }`: never the roof of either of the two nearest it in `stood`, nor the walls of the nearest, or two would look like one copied. */
export function washOf(x, z, stood, roll) {
    const near = stood.map((one) => ({ ...one, far: Math.hypot(one.x - x, one.z - z) })).filter(({ far }) => far < 30).sort((a, b) => a.far - b.far).slice(0, 2);
    const pick = (from, not) => {
        const first = Math.floor(roll() * from.length);
        return from.map((_, i) => from[(first + i) % from.length]).find((hex) => !not.includes(hex));
    };
    return { wall: pick(WALLS, near.slice(0, 1).map(({ wall }) => wall)), tile: pick(ROOFS, near.map(({ tile }) => tile)) };
}

/** What makes a box a barn: pale boards at its corners, a wide door with its cross at each end, a hatch for the hay over it and small windows down its sides, lit in the evening. */
function barn(s, wide, h, d, pitch, wall, seed) {
    const [BOARDS, DARK] = [0xefe0c8, 0x5b4640];
    const board = (w, tall, deep, at) => s.dress(BOARDS, PLAIN, seed).box(w, tall, deep, at);
    for (const x of [-wide / 2, wide / 2]) for (const z of [-d / 2, d / 2]) board(0.2, h, 0.2, { x, z, y: 1 });
    for (const end of [-1, 1]) {
        const [z, w, tall] = [(end * d) / 2, wide * 0.44, h * 0.7];
        s.dress(DARK, PLAIN, seed).box(w, tall, 0.1, { z, y: 1 });
        for (const x of [-w / 2, 0, w / 2]) board(0.16, tall, 0.18, { x, z, y: 1 });
        for (const y of [1 + tall * 0.46, 1 + tall]) board(w + 0.16, 0.16, 0.18, { z, y });
        const [hatch, up] = [Math.min(0.9, wide * 0.19), h + 1 + pitch * 0.16];
        board(hatch + 0.26, hatch + 0.26, 0.12, { z, y: up - 0.13 });
        s.dress(DARK, LAMP, seed).box(hatch, hatch, 0.18, { z, y: up });
    }
    for (const side of [-1, 1]) for (const z of [-0.27, 0.05, 0.33]) {
        board(0.12, 0.86, 0.86, { x: (side * wide) / 2, z: z * d, y: 1 + h * 0.5 });
        s.dress(DARK, LAMP, seed).box(0.18, 0.6, 0.6, { x: (side * wide) / 2, z: z * d, y: 1.13 + h * 0.5 });
    }
}
/** Hay, stood up to dry here and there in the fields. */
function haystacks(w, many) {
    const { leg, lay, roll } = w;
    for (let i = 0; i < many; i++) {
        const beat = leg.start + 2 + roll() * (leg.stop - leg.start);
        const bx = lay.path(beat) + (roll() < 0.5 ? -1 : 1) * (12 + roll() * 26);
        if (lay.shore(bx, beat) < 3 || w.clear(bx, beat, 2)) continue;
        const seed = roll();
        w.taken(bx, beat, 1.4);
        w.later(() => w.stand(bx, beat, 0, 1.4).dress(0xe9cf86, PLAIN, seed).turned([[0.95, 0], [1.05, 0.75], [0.62, 1.45], [0, 1.85]], 8)); // a haystack
    }
}

/** The places' landmarks. Each builds into `shapes`, plants through `grow`, and keeps its ground clear of trees. */
const LANDMARKS = {
    farm(w) {
        const { leg, lay, roll } = w;
        const at = w.stage(leg, 11);
        const side = leg.side;
        // The farmyard: a barn, its long shed, a house; the mill on a rise across the way.
        // On a rise beside the way, so it stands up against the lake and the mountain, and goes by at your shoulder, never under your feet.
        const x = lay.path(at) + side * 9;
        lay.knoll({ x: x + side * 4, beat: at + 0.8, r: 17, h: 6.2 });
        const turn = side * -0.5;
        w.house(x, at, { w: 5.4, d: 8.4, h: 3.6, pitch: 3, wall: 0xb8614c, tile: 0x8d6f68, turn, windows: false });
        w.house(x + side * 8.5, at + 2.2, { w: 4.4, d: 6.2, h: 3.2, pitch: 2.5, wall: 0xe9cba8, tile: 0x86849a, turn: turn + 1.2, chimney: true });
        w.house(x + side * 4.5, at - 3.4, { w: 3.6, d: 8, h: 2.3, pitch: 1.7, wall: 0xd9b48c, tile: 0x9a7565, turn: turn + 1.6, windows: false });
        w.footbridge(at - 4);
        lay.knoll({ x: lay.path(at + 6.5) - side * 12, beat: at + 6.5, r: 11, h: 3.4 });
        w.windmill(lay.path(at + 6.5) - side * 12, at + 6.5);
        haystacks(w, 16);
    },
    /** Fields with nothing built in them: the only house on its own is the one the plane comes home to (home.js). */
    hay: (w) => haystacks(w, 12),
    mill(w) {
        const at = w.stage(w.leg, 11);
        w.windmill(w.lay.path(at) + w.leg.side * 20, at);
        if (w.leg.stop - w.leg.start > 14) w.windmill(w.lay.path(at + 8) - w.leg.side * 28, at + 8);
    },
    village(w) {
        const { leg, lay, roll, course } = w;
        const on = w.today.own ? roll() : 0; // a flight of its own finds the viaduct here only half the time, and nearer or further on
        if (on < 0.5) w.arches(Math.min(leg.start + 8.5 - 9 * on, course.beats - 3.5)); // crossed before the last note's done, or its deck would cut across the sunrise
        const count = Math.min(50, Math.round((leg.stop - leg.start) * 1.9) + 18);
        for (let i = 0, tries = 0; i < count && tries < count * 9; tries++) {
            const side = roll() < 0.5 ? -1 : 1;
            const beat = leg.start + 11 + roll() * (leg.stop - leg.start + 5);
            const x = lay.path(beat) + side * (14 + roll() ** 1.7 * 30); // never so close that one fills a corner of the picture
            if (lay.shore(x, beat) < 3 || w.clear(x, beat, 4.4)) continue;
            if (beat > w.course.beats - 3 && beat < w.course.beats + 7 && Math.abs(x - lay.path(beat)) < 10.5) continue; // the sunrise's own view stays open
            if (beat > w.course.beats + 1 && side > 0 && x - lay.path(beat) < 34) continue; // nor before the little house, where the plane comes home (home.js)
            const wide = 3.4 + roll() * 1.5;
            w.house(x, beat, { w: wide, d: 4 + roll() * 2.2, h: 1.9 + roll() * 1.4 + (roll() < 0.2 ? 1.2 : 0), pitch: wide * (0.52 + roll() * 0.16), ...w.wash(x, beat), turn: side * -0.35 + (roll() - 0.5) * 0.9 + (roll() < 0.35 ? Math.PI / 2 : 0), chimney: roll() < 0.6 });
            i += 1;
        }
    },
    viaduct: (w) => w.arches(w.stage(w.leg, 12)),
    /** An old mill at the river's edge, its wheel going round in the stream, and a cottage or two up the bank behind it. */
    watermill(w) {
        const { leg, roll } = w;
        const at = w.watermill(w.stage(leg, 9), leg.side);
        if (at === null) return;
        for (const [away, on] of [[15, 3.4], [22, -1.5]]) w.cottage(at + on, leg.side, away, roll);
        haystacks(w, 5);
    },
    /** Where the lane crosses: three low arches of field stone, a hump in the middle, and a cottage at its end. */
    oldbridge(w) {
        const { leg, roll } = w;
        const at = w.oldbridge(w.stage(leg, 9));
        if (at === null) return;
        w.cottage(at + 0.5, leg.side, 15, roll);
        w.cottage(at + 3, leg.side, 23, roll);
    },
    /** Lit windows all round still water: houses down by the shore on both sides, jetties, and a few boats lying asleep. */
    lanterns(w) {
        const { leg, lay, roll, course } = w;
        const [from, to] = [leg.start + 6, course.beats + 22];
        for (let i = 0, tries = 0; i < 30 && tries < 400; tries++) {
            const beat = from + roll() * (to - from);
            const side = roll() < 0.5 ? -1 : 1;
            // Down by the water: the first dry ground off the way.
            let x = null;
            for (let out = 9; out < 58 && x === null; out += 1.5) if (lay.shore(lay.path(beat) + side * out, beat) > 2.6) x = lay.path(beat) + side * (out + roll() ** 1.6 * 13);
            if (x === null || lay.shore(x, beat) < 2.4 || Math.abs(x - lay.path(beat)) < 13 || w.clear(x, beat, 4.2)) continue;
            if (beat > course.beats + 1 && side > 0 && x - lay.path(beat) < 34) continue; // the little house's own bank (home.js)
            if (Math.abs(lay.height(x + 2, beat) - lay.height(x - 2, beat)) > 2.6) continue;
            const wide = 3.2 + roll() * 1.3;
            w.house(x, beat, { w: wide, d: 4 + roll() * 1.8, h: 1.9 + roll() * 1.1, pitch: wide * (0.56 + roll() * 0.16), ...w.wash(x, beat), turn: side * -0.4 + (roll() - 0.5) * 0.7 + (roll() < 0.3 ? Math.PI / 2 : 0), chimney: roll() < 0.7 });
            i += 1;
        }
        for (let i = 0; i < 4; i++) w.boat(leg.start + 5 + ((i + roll() * 0.7) / 4) * (leg.stop - leg.start + 10), { sail: i % 2 === 0, near: 9, far: 17 });
    },
    /** A plank jetty and its rowboat, where the flight begins; nothing in a world kept to land and light alone. */
    mooring(w) {
        const { leg, lay } = w;
        if (w.wild) return;
        const at = leg.start + 5;
        const n = lay.now(at);
        const x = lay.riverAt(at) + leg.side * (n.river + 1.6);
        if (lay.shore(x, at) > 4) return; // the river goes under a hill of its own bank there, and a jetty would be in it
        const s = w.shapes.at(x, lay.water(at), -at * w.BEAT, leg.side > 0 ? 0 : Math.PI);
        s.dress(0xd9b48c, PLAIN, 0.3).box(6.6, 0.16, 1.5, { x: -1.6, y: 0.62 });
        s.dress(0x9a7565, PLAIN, 0.3);
        for (const px of [-4.6, -2.4, 0.2]) for (const pz of [-0.68, 0.68]) s.box(0.17, 1.5, 0.17, { x: px, y: -0.4, z: pz });
        w.taken(x, at, 4.5);
        w.boat(at - 0.75, { sail: false, near: 0, far: 0, big: 0.95, x: x - leg.side * 4.2, turn: 1.45 });
    },
    /** An old castle on its rock in the loch, seen from the first and reached at the last; its windows light one by one, and the sun comes up beside it. */
    castle(w) {
        const { course, lay, roll, morning } = w;
        const at = course.beats + 23;
        const far = 24 * w.BEAT + 14;
        // From the eighth book always on the left of the light, for the little house is on the right; and never past an upright picture's side.
        const left = Math.max(morning.az - 0.14, -0.165);
        const x = lay.path(course.beats + 1) + (w.whole ? left : morning.az + (morning.az < 0 ? 0.105 : -0.105)) * far;
        lay.knoll({ x, beat: at, r: 15, h: 3.6, cliff: true });
        const level = lay.water(at);
        w.lot.mirror = level;
        w.stands = { x, beat: at, z: -at * w.BEAT, half: 8.5, low: level + 1.5, high: level + 13 };
        w.later(() => {
            const y = level + 2.4;
            const z = -at * w.BEAT;
            const stone = 0xcdbfa8;
            const dark = 0xa99c92;
            const slate = 0x6f7690;
            const s = w.shapes;
            const block = (bx, bz, wide, h, d, turn, windows, up = 0) => {
                s.at(x + bx, y + up, z + bz, turn).dress(stone, windows ? WINDOWS : PLAIN, roll()).box(wide, h, d);
                s.dress(dark, PLAIN, 0.4);
                const n = Math.max(3, Math.round(wide / 0.95));
                for (let i = 0; i < n; i += 1) for (const e of [-1, 1]) if (i % 2 === 0) s.box(wide / n, 0.55, 0.3, { x: ((i + 0.5) / n - 0.5) * wide, y: h, z: e * (d / 2 - 0.12) });
            };
            const tower = (bx, bz, r, h, cone) => {
                s.at(x + bx, y - 1.5, z + bz).dress(stone, WINDOWS, roll()).turned([[r * 1.12, 0], [r, 1.5], [r * 0.96, h]], 10);
                s.dress(dark, PLAIN, 0.4).turned([[r * 0.96, h], [r * 1.22, h + 0.35], [r * 1.22, h + 1.1], [r * 0.9, h + 1.1]], 10);
                if (cone) s.dress(slate, PLAIN, 0.4).turned([[r * 1.3, h + 1.0], [r * 0.5, h + 1 + cone * 0.62], [0, h + 1 + cone]], 10);
            };
            // The keep, high at the back; a hall before it; walls and round towers down to the rock's edge.
            block(1.2, -2.2, 5.2, 10.6, 4.6, 0.12, true);
            tower(4.1, -4.0, 1.25, 14.2, 3.6);
            block(-3.4, -0.4, 5.6, 5.6, 3.8, -0.16, true);
            s.at(x - 3.4, y, z - 0.4, -0.16).roof(5.6, 2.4, 3.8, 5.6, stone, slate, 0.2);
            block(0.4, 3.6, 12.4, 3.1, 0.9, 0.03, false, -0.6);
            block(6.6, 0.6, 0.9, 3.1, 6.6, 0, false, -0.6);
            tower(-6.6, 3.0, 1.5, 6.6, 3.2);
            tower(6.7, 3.7, 1.3, 5.4, 0);
            tower(-7.2, -2.2, 1.15, 8.2, 2.9);
            // The causeway to the shore, on its low arches.
            const side = morning.az < 0 && !w.whole ? 1 : -1;
            s.at(x, level, z).dress(stone, PLAIN, 0.3).box(26, 0.7, 2, { x: side * 21, y: 1.9, z: 1 });
            for (let i = 0; i < 6; i++) s.box(1.3, 2.4, 2.2, { x: side * (10 + i * 4.6), y: -0.4, z: 1 });
            for (const [lx, ly, when] of [[1.2, 7, 0.25], [-3.4, 3, 0.35], [4.1, 11, 0.5], [-6.6, 4, 0.6]]) w.lamp(x + lx, y + ly, z + 2.6, 5, when);
        });
    },
    /** The sunrise's own: a sail or two going out with the light. */
    dawn(w) {
        if (w.castle) return LANDMARKS.castle(w);
        const { course, roll, lay } = w;
        if (w.pond) return LANDMARKS.lilies(w);
        if (w.wild || w.winter || lay.dawn.numbers.river < 8) return; // open country, ice, or no water to sail on
        w.boat(course.beats + 13 + roll() * 3, { sail: true, near: 4.5, far: 7, side: 1 });
        w.boat(course.beats + 24 + roll() * 6, { sail: true, near: 6, far: 10, side: -1, big: 1.2 });
    },
    /** A water garden at sunrise: lilies in drifts on both sides with the open water left down the middle for the light, and a green bridge over it all. */
    lilies(w) {
        const { course, roll, lay, BEAT } = w;
        const at = course.beats + 23;
        const x = lay.riverAt(at);
        const half = lay.now(at).river + 2.5;
        const s = w.stand(x, at, 0, half);
        const y = lay.water(at) - (lay.height(x, at) - 0.15);
        const up = (u) => y + 1 + half * 0.2 * (1 - u * u);
        const [green, light] = [0x2f7f5c, 0x62b383];
        const steps = w.wild ? 0 : 16; // and in open country only the lilies
        for (let i = 0; i < steps; i++) {
            const [a, b] = [(i / steps) * 2 - 1, ((i + 1) / steps) * 2 - 1];
            for (const z of [1.1, -1.1]) {
                s.dress(green, PLAIN, 0.4).face([[a * half, up(a) - 0.42, z], [b * half, up(b) - 0.42, z], [b * half, up(b), z], [a * half, up(a), z]]);
                s.dress(light, PLAIN, 0.6).face([[a * half, up(a) + 1.25, z], [b * half, up(b) + 1.25, z], [b * half, up(b) + 1.62, z], [a * half, up(a) + 1.62, z]]);
                s.dress(green, PLAIN, 0.5).box(0.26, 1.4, 0.2, { x: a * half, y: up(a), z });
            }
            s.dress(light, PLAIN, 0.5).face([[a * half, up(a), 1.1], [b * half, up(b), 1.1], [b * half, up(b), -1.1], [a * half, up(a), -1.1]]);
        }
        for (let i = 0; i < 24; i++) {
            const beat = course.beats + 4 + i * 0.75 + roll();
            const side = i % 2 ? 1 : -1;
            const wide = lay.now(beat).river;
            const middle = side * wide * (0.34 + 0.4 * roll());
            for (let k = 0; k < 13; k++) {
                const b = beat + ((roll() + roll() - 1) * 4) / BEAT;
                const px = lay.riverAt(b) + middle + (roll() + roll() - 1) * 3.4;
                if (lay.shore(px, b) > -0.6) continue;
                const r = 0.7 + 0.75 * roll();
                s.at(px, lay.water(b) + 0.09, -b * BEAT, roll() * 6).dress([0x86bf5e, 0x6fae72, 0xa9cc74, 0x5f9f7c][Math.floor(roll() * 4)], AFLOAT, roll()).pad(r, r, roll() < 0.42 ? [0xffffff, 0xffd2dc, 0xffa9bf][Math.floor(roll() * 3)] : null);
            }
        }
    },
    boats(w) {
        const { leg, roll } = w;
        if (w.wild) return;
        if (w.winter) {
            // Nothing sails on ice: two small islands stand in it with their firs.
            w.island(leg.start + 9, -leg.side, 15, 8, 3.4, false);
            w.island(leg.start + 17, leg.side, 21, 10, 4.2, false);
            return;
        }
        for (let i = 0; i < 6; i++) w.boat(leg.start + 5 + ((i + roll() * 0.7) / 6) * (leg.stop - leg.start + 14), { sail: i % 3 !== 2, near: 9, far: 28 });
    },
    sails(w) {
        const { leg, roll } = w;
        const n = Math.min(16, 7 + Math.round((leg.stop - leg.start) / 4));
        for (let i = 0; i < n; i++) w.boat(leg.start + 5 + ((i + roll() * 0.7) / n) * (leg.stop - leg.start + 22), { sail: true, near: 9, far: 46, big: 1.35 });
        w.island(leg.stop + 9, -leg.side, 30, 9, 6);
    },
    islands(w) {
        const { leg, roll } = w;
        const n = Math.max(3, Math.round((leg.stop - leg.start) / 5));
        for (let i = 0; i < n; i++) w.island(leg.start + 7 + (i / n) * (leg.stop - leg.start + 8), i % 2 ? -leg.side : leg.side, 20 + roll() * 22, 8 + roll() * 8, 5 + roll() * 7);
        w.boat(leg.start + 10, { sail: true, near: 9, far: 14, big: 1.3 });
        w.boat(leg.start + 19, { sail: true, near: 12, far: 20, big: 1.3 });
    },
    cliffs(w) {
        const { leg, roll } = w;
        for (let i = 0; i < 4; i++) w.island(leg.start - 2 + i * ((leg.stop - leg.start) / 3.2), leg.side, 40 + roll() * 6, 24, 15 + roll() * 5, true);
        w.island(leg.start + (leg.stop - leg.start) * 0.8 + 6, -leg.side, 28, 7, 9, true);
        w.boat(leg.start + 12, { sail: true, near: 8, far: 12, big: 1.3 });
    },
    lighthouse(w) {
        const { leg, lay } = w;
        // Ahead all through the night, and still there as the sun comes up beside it.
        const at = w.course.beats + 15;
        const x = lay.path(at) + 10.5 * (w.morning.az < 0 ? 1 : -1); // on the side the sun doesn't come up
        w.rock(x, at, 9, 5.5);
        w.later(() => {
            const y = lay.height(x, at) - 0.4;
            const s = w.shapes.at(x, y, -at * w.BEAT);
            s.dress(0xf8f3e8, PLAIN, 0.5).turned([[1.7, 0], [1.45, 2.6]], 12);
            s.dress(0xcf6a57, PLAIN, 0.5).turned([[1.45, 2.6], [1.28, 4.4]], 12);
            s.dress(0xf8f3e8, PLAIN, 0.5).turned([[1.28, 4.4], [1.1, 6.4]], 12);
            s.dress(0xcf6a57, PLAIN, 0.5).turned([[1.1, 6.4], [1, 7.6], [1.5, 7.6], [1.5, 7.9], [0, 7.9]], 12);
            s.dress(0xffe2a0, LAMP, 0.5).turned([[0.8, 7.9], [0.8, 9.1]], 10);
            s.dress(0xcf6a57, PLAIN, 0.5).turned([[1.05, 9.1], [0, 10.2]], 12);
            w.lamp(x, y + 8.5, -at * w.BEAT, 9, 0.02);
            w.beam(x, y + 8.5, -at * w.BEAT);
            w.house(x + 3.6, at + 0.6, { w: 2.6, d: 3.6, h: 1.9, pitch: 1.4, wall: 0xf8f3e8, tile: 0x9a7565, turn: 0.4, chimney: true });
        });
        for (let beat = leg.start + 9; beat < at - 6; beat += 9) w.boat(beat, { sail: true, near: 9, far: 20, big: 1.3 });
        if (leg.stop - leg.start > 16) w.island(leg.start + (leg.stop - leg.start) * 0.5, -1, 26, 9, 6);
        w.island(at + 16, -1, 34, 10, 6);
    },
    balloons(w) {
        const { leg, lay, roll, course } = w;
        const n = Math.min(11, 6 + Math.round((leg.stop - leg.start) / 7));
        const top = heightsOf(course)(course.high);
        for (let i = 0; i < n; i++) {
            const beat = leg.start + 7 + ((i + roll() * 0.6) / n) * (leg.stop - leg.start + 14);
            const x = lay.path(beat) + (i % 2 ? -1 : 1) * leg.side * (10 + roll() * 17);
            const y = Math.max(lay.now(beat).floor + 7, (0.15 + roll() * 0.95) * top) + (i % 3 === 0 ? 5 : 0);
            const size = 0.72 + roll() * 0.35;
            const adrift = lay.stone(x, beat, 6); // it would hang in the rock: this one isn't up today
            const silk = SILKS[Math.floor(roll() * SILKS.length)];
            const seed = roll();
            const turn = roll() * 3;
            if (adrift) continue;
            const from = w.shapes.extra.length;
            const side = y > 0.4 * top ? 1 : -1;
            const s = w.shapes.at(x, y, -beat * w.BEAT, turn).dress(silk[0], ALOFT, seed);
            s.turned([[0.5, 1.2], [1.25, 2.1], [2.05, 3.3], [2.35, 4.5], [2.05, 5.7], [1.2, 6.6], [0, 6.95]].map(([r, h]) => [r * size, h * size]), 12, (k) => silk[k % 2]);
            s.dress(0xa8764f, ALOFT, seed).box(0.62 * size, 0.5 * size, 0.62 * size).aloft(from, size, side);
            w.lamp(x, y + 2 * size, -beat * w.BEAT, -5 * size - (side < 0 ? 100 : 0), 0.35 + seed * 0.3); // under 0: it hangs in one, and goes where that goes
        }
    },
};

/**
 * Everything built: `raise(leg)` puts up a place's landmark (before the land is cut, so islands rise with it), `finish()` makes the
 * meshes. Returned pieces: `{ mesh, from, to }`; `move(time)` turns the sails and the lighthouse's beam.
 */
export function building(scene, U, { pond = false, wild = false, castle = false, prosper = true, whole = false, aspect = 0.56, morning, today = SAME, lay, course, BEAT, UNIT, pigments, phone = false, afar = false, keep, taken: marked, clear: open, grow }) {
    const clear = (x, beat, r) => open(x, beat, r) || lay.rises(x, beat, r); // `true` where there's no room for it
    const lots = []; // each leg's shapes
    const lamps = [];
    const spills = []; // each lit house's light, on the ground before it and in the water
    const sails = [];
    const mills = []; // where each stands, `[x, z, 0]`
    const wheels = []; // a watermill's: x, y, z, the way it faces, the way it goes round
    const beams = [];
    const waiting = [];
    const tracks = []; // and the railways that run beside the way
    const spans = []; // the viaducts, for the water to mirror and the train to cross
    const arrive = new THREE.Vector2(...washedIn({ passes: lay.passes, secondsPerBeat: course.secondsPerBeat, BEAT, afar }));
    const stood = []; // every house, `{ x, z, wall, tile }`
    const firm = []; // everything that keeps its place, `[x, z, r]`: a railway goes round it, where a boat only makes way
    const taken = (x, beat, r) => { firm.push([x, -beat * BEAT, r]); marked(x, beat, r); };
    let farmed = false; // the farm's been passed
    const chimneys = []; // where smoke may rise: x, y, z, beat, and a number of its own
    let shapes = null;
    // Nothing else stands where the land comes round the way; nor, from the eighth book, before the last picture: a roof's edge or a mill's arms came up out of its foot.
    const [first, last, slope, side] = aspect < 1 ? [-3, 16, 0.62, 0.55] : [-3, 15, 0.5, 0.44];
    const before = (x, beat, r) => {
        if (!whole || beat < course.beats + first || beat > course.beats + 32) return false;
        const [far, across] = [(beat - course.beats - 1) * BEAT + 14, Math.abs(x - lay.path(course.beats + 1))];
        if (beat < course.beats + last) return across - r < slope * aspect * far + 2;
        return Math.abs(across - side * aspect * far) < r + (aspect < 1 ? 0.09 : 0.03) * aspect * far; // further off the picture's edge would cut it in two
    };
    const within = (x, beat, r) => before(x, beat, r) || beside(lay.passes, x, beat, lay.path(beat), r);

    const w = {
        tree: (x, beat, tall, roll) => grow.add(pigments.snow > 0.5 ? 'pine' : 'poplar', x, beat, tall, () => 0.5, null, false, roll, pigments.snow <= 0.5),
        spread: pigments.snow > 0.5 ? 0.3 : 0.2, // how far such a tree's crown reaches, of its height
        rockColor: pigment(pigments.rock).toArray(), grassColor: pigment(pigments.lit).toArray(),
        lay, course, BEAT, UNIT, taken, clear, grow, pond, wild, castle, whole, morning, today, winter: pigments.snow > 0.5, sea: lay.sea,
        /** Where a landmark stands: so many beats ahead of the plane as the place's phrase begins, in full view. */
        stage: (leg, ahead) => leg.start + Math.min(ahead, (leg.stop - leg.start) * 0.75 + 3),
        later: (work) => waiting.push([shapes, work]), // once every place has its hills and the railway its cutting: whatever stands on the ground is put down then
        stand(x, beat, turn, room) {
            taken(x, beat, room);
            return shapes.at(x, lay.height(x, beat) - 0.15, -beat * BEAT, turn);
        },
        span: (s) => spans.push(s),
        lamp: (x, y, z, size, when) => lamps.push(x, y, z, size, when),
        spill: (...light) => spills.push(...light), // x, y, z, the water's level, when
        chimney: (c) => chimneys.push(c),
        tracks,
        /** Shapes of its own for what stands at a beat, seen in the water below it. */
        lotFor(beat) {
            shapes = new Shapes();
            w.lot = { shapes, leg: { start: beat - 3, stop: beat - 36 }, mirror: lay.water(beat) };
            lots.push(w.lot);
            return Object.assign(w, { shapes });
        },
        /** Shapes that are seen only upside down in the water at that level: a thing's image, without all of it. */
        imageOf(level, from, to) {
            const lot = { shapes: new Shapes(), leg: { start: from, stop: to - 36 }, mirror: level, only: true };
            lots.push(lot);
            return lot.shapes;
        },
        beam: (x, y, z) => beams.push([x, y, z]),
        wash: (x, beat) => washOf(x, -beat * BEAT, stood, w.roll),
        house(x, beat, { w: wide, d, h, pitch, wall, tile, turn, chimney = false, windows = true }) {
            const seed = w.roll();
            if (within(x, beat, wide) || lay.rises(x, beat, wide)) return;
            stood.push({ x, z: -beat * BEAT, wall, tile });
            taken(x, beat, Math.max(wide, d) * 0.75);
            w.later(() => {
                const y = lay.height(x, beat);
                const s = shapes.at(x, y - 1, -beat * BEAT, turn);
                s.dress(wall, windows ? WINDOWS : PLAIN, seed).box(wide, h + 1, d, { top: false });
                s.roof(wide, pitch, d, h + 1, wall, tile);
                if (chimney) {
                    s.dress(0xb98e78, PLAIN, seed).box(0.5, 1.3, 0.5, { x: wide * 0.22, y: h + 1 + pitch * 0.55, z: d * 0.24 });
                    chimneys.push([x + wide * 0.22 * s.c + d * 0.24 * s.s, y + h + pitch * 0.55 + 1.35, -beat * BEAT - wide * 0.22 * s.s + d * 0.24 * s.c, beat, seed]);
                }
                if (!windows) barn(s, wide, h, d, pitch, wall, seed);
                if (windows) {
                    lamps.push(x, y + h * 0.55, -beat * BEAT + d * 0.5 + 0.3, 4.2, 0.2 + seed * 0.6);
                    spills.push(x, y, -beat * BEAT + d * 0.5, lay.water(beat), 0.2 + seed * 0.6);
                }
            });
        },
        windmill(x, beat) {
            if (within(x, beat, 4) || lay.rises(x, beat, 4)) return;
            const [z, turn] = [-beat * BEAT, w.roll() * 3];
            mills.push([x, z, 0]);
            taken(x, beat, 4);
            w.later(() => {
                const y = lay.height(x, beat) - 0.4;
                const s = shapes.at(x, y, z);
                s.dress(0xf6ecd9, PLAIN, 0.2).turned([[2, 0], [1.75, 2.4], [1.35, 6.2]], 10);
                s.dress(0x9a6a5a, PLAIN, 0.2).turned([[1.6, 6.2], [1.35, 7.1], [0, 8]], 10);
                s.dress(0x7f6a62, PLAIN, 0.2).box(0.9, 1.6, 0.2, { y: 0.2, z: 1.98 });
                sails.push([x, y + 6.7, z + 1.75, turn]);
            });
        },
        /** A small house of its own color on dry level ground, or none. */
        cottage(beat, side, away, roll) {
            const x = lay.path(beat) + side * away;
            if (lay.shore(x, beat) < 2.6 || clear(x, beat, 4)) return;
            const wide = 3.4 + roll() * 0.9;
            w.house(x, beat, { w: wide, d: 4.6 + roll(), h: 2 + roll() * 0.6, pitch: wide * 0.62, ...w.wash(x, beat), turn: side * -0.5 + (roll() - 0.5) * 0.5, chimney: true });
        },
        /** A watermill, near the beat it's wanted at: gives the beat it's put at, or null where the way leaves no room for it. */
        watermill(wanted, first) {
            let found = null;
            for (let d = 0; d <= 10 && !found; d += 0.5) for (const beat of [wanted + d, wanted - d]) for (const side of [first, -first]) {
                if (found || beat < 11 || beat > course.beats - 4 || within(lay.riverAt(beat), beat, 9)) continue;
                const n = lay.now(beat);
                const x = lay.riverAt(beat) + side * (n.river + 3.4);
                const { left, right } = lay.needed.sides(beat);
                if ((side > 0 ? x - right : left - x) > 4.6 && Math.abs(x - lay.path(beat)) < 17 && !clear(x, beat, 5)) found = { beat, side, x };
            }
            if (!found) return null;
            const { beat, side, x } = found;
            const level = lay.water(beat);
            lay.knoll({ x: x + side * 2.2, beat: beat + 0.6, r: 7.5, h: 1.7, level: true });
            taken(x, beat, 6.5);
            const [z, seed] = [-beat * BEAT, 0.77]; // the little house's warmth: you come at it with the sun beyond
            const turn = side * -0.32;
            const s = shapes.at(x, level, z, turn);
            // Field stone to the first floor, limewash over it, and a steep old roof; a lean-to on the side away from the water.
            s.dress(0xcfc0a6, PLAIN, seed).box(5.6, 2.9, 5.4, { y: -0.4, top: false });
            s.dress(0xf8efdc, WINDOWS, seed).box(5.7, 2.7, 5.5, { y: 2.5, top: false });
            s.roof(5.7, 3.5, 5.5, 5.2, 0xf8efdc, 0xb8664c, 0.45);
            s.dress(0x8a6a57, PLAIN, seed).box(5.9, 0.22, 5.7, { y: 2.42 });
            s.dress(0xe9d3b0, WINDOWS, seed).box(3.2, 3, 4, { x: side * 4.2, y: 0.4, z: -0.4, top: false });
            s.dress(0x9a7565, PLAIN, seed).face([[side * 2.7, 5, -2.7], [side * 6.1, 3.2, -2.7], [side * 6.1, 3.2, 1.9], [side * 2.7, 5, 1.9]]);
            s.dress(0xb98e78, PLAIN, seed).box(0.7, 2, 0.7, { x: side * 1.5, y: 7, z: -1.2 });
            s.dress(0x6d5348, PLAIN, seed).box(1, 1.9, 0.14, { x: side * 1.5, y: 0.5, z: 2.76 });
            // The wheel stands on the front of it, at the river's own corner, on an axle through the wall.
            const [wx, wz] = [-side * 2.5, 3.35];
            s.dress(0x6d5348, PLAIN, seed).box(0.3, 0.3, 1.5, { x: wx, y: 1.75, z: 3.1 });
            wheels.push([x + wx * s.c + wz * s.s, level + 1.9, z - wx * s.s + wz * s.c, turn, side]);
            chimneys.push([x + side * 1.5 * s.c - 1.2 * s.s, level + 9.1, z - side * 1.5 * s.s - 1.2 * s.c, beat, seed]);
            lamps.push(x + 0.6 * side, level + 3.8, z + 3.2, 5.5, 0.15);
            spills.push(x - side * 1.2, level + 1.6, z + 3.2, level, 0.15);
            stood.push({ x, z, wall: 0xf8efdc, tile: 0xb8664c });
            return beat;
        },
        /** A low bridge of three arches, near the beat it's wanted at, where the tune's well up over it: gives its beat, or null. */
        oldbridge(wanted) {
            let at = null;
            for (let d = 0; d <= 10 && at === null; d += 0.5) for (const beat of [wanted + d, wanted - d]) {
                if (at !== null || beat < 12 || beat > course.beats - 5 || within(lay.riverAt(beat), beat, 9)) continue;
                const room = Math.min(...[-0.8, 0, 0.8].map((e) => lay.needed.low(beat + e))) - lay.water(beat);
                const { left, right } = lay.needed.sides(beat);
                const off = Math.max(lay.riverAt(beat) - right, left - lay.riverAt(beat)) > lay.now(beat).river + 6;
                if (room > 5.4 || off) at = beat;
            }
            if (at === null) return null;
            const n = lay.now(at);
            const [x, level, z] = [lay.riverAt(at), lay.water(at), -at * BEAT];
            const half = Math.min(11, n.river + 4.6);
            taken(x, at, half + 1);
            const up = (u) => 1.5 + 2 * (1 - u * u) ** 1.3;
            const spans = [[-0.62, 0.2, 1.55], [0, 0.27, 2.35], [0.62, 0.2, 1.55]];
            const under = (u) => { for (const [mid, wide, tall] of spans) { const t = (u - mid) / wide; if (Math.abs(t) < 1) return Math.sqrt(1 - t * t) * tall; } return -1.6; };
            const s = shapes.at(x, level, z, 0);
            const pieces = 46;
            for (let i = 0; i < pieces; i++) {
                const [a, b] = [(i / pieces) * 2 - 1, ((i + 1) / pieces) * 2 - 1];
                for (const f of [1.5, -1.5]) s.dress([0xdccbae, 0xd3c0a0, 0xe2d3b6][(i * 7) % 3], PLAIN, 0.77).face([[a * half, under(a), f], [b * half, under(b), f], [b * half, up(b) + 0.62, f], [a * half, up(a) + 0.62, f]]);
                s.dress(0xb7a48c, PLAIN, 0.77).face([[a * half, under(a), 1.5], [b * half, under(b), 1.5], [b * half, under(b), -1.5], [a * half, under(a), -1.5]]);
                s.dress(0xcbb899, PLAIN, 0.77).face([[a * half, up(a), 1.4], [b * half, up(b), 1.4], [b * half, up(b), -1.4], [a * half, up(a), -1.4]]);
                for (const f of [1.5, -1.5]) s.dress(0xeadcc0, PLAIN, 0.77).face([[a * half, up(a) + 0.62, f + 0.14], [b * half, up(b) + 0.62, f + 0.14], [b * half, up(b) + 0.62, f - 0.14], [a * half, up(a) + 0.62, f - 0.14]]);
            }
            for (const u of [-0.31, 0.31]) s.dress(0xcdbb9c, PLAIN, 0.77).box(0.8, 1.7, 4, { x: u * half, y: -0.6 }); // the piers' cutwaters
            for (const e of [-1, 1]) lay.knoll({ x: x + e * (half + 3), beat: at, r: 6.5, h: 1.9, level: true });
            return at;
        },
        boat(beat, { sail, near, far, big = 1, side = w.roll() < 0.5 ? -1 : 1, x = lay.path(beat) + side * (near + w.roll() * (far - near)), turn = w.roll() * 6.3 }) {
            const spot = [x, beat, turn, w.roll()];
            if (within(x, beat, 3)) return;
            marked(x, beat, 2.5 * big);
            w.later(() => {
                if (lay.shore(spot[0], spot[1]) > (sail ? -2 : -0.8) || tracks.some(({ spots }) => spots.some(([a, c]) => Math.hypot(a - spot[0], c + spot[1] * BEAT) < 6.5))) return;
                const s = shapes.at(spot[0], lay.waterAt(spot[0], spot[1]) - 0.05, -spot[1] * BEAT, spot[2]);
                const seed = spot[3];
                const k = big;
                s.dress(seed < 0.5 ? 0x8a5f4c : 0x4f7184, AFLOAT, seed);
                for (const e of [-1, 1]) {
                    s.face([[0, 0, 1.7 * k], [e * 0.6 * k, 0, 0.3 * k], [e * 0.72 * k, 0.5 * k, 0.2 * k], [0, 0.62 * k, 1.95 * k]]);
                    s.face([[e * 0.6 * k, 0, 0.3 * k], [e * 0.45 * k, 0, -1.5 * k], [e * 0.55 * k, 0.48 * k, -1.6 * k], [e * 0.72 * k, 0.5 * k, 0.2 * k]]);
                }
                s.face([[-0.55 * k, 0, -1.55 * k], [0.55 * k, 0, -1.55 * k], [0.55 * k, 0.48 * k, -1.6 * k], [-0.55 * k, 0.48 * k, -1.6 * k]]);
                if (!sail) return;
                s.dress(0x7f6a62, AFLOAT, seed).box(0.09 * k, 4.2 * k, 0.09 * k, { y: 0.3 * k, z: 0.35 * k });
                s.dress(seed < 0.3 ? 0xd98e6e : 0xfaf4e6, AFLOAT, seed).face([[0, 0.8 * k, 0.25 * k], [0.35 * k, 0.8 * k, -1.7 * k], [0, 4.3 * k, 0.3 * k]]);
                s.dress(0xf6ecd9, AFLOAT, seed).face([[0, 0.8 * k, 0.5 * k], [0, 3.6 * k, 0.42 * k], [0.2 * k, 0.75 * k, 1.8 * k]]);
            });
        },
        rock: (x, beat, r, h) => lay.knoll({ x, beat, r, h, cliff: true }),
        island(beat, side, away, r, h, cliff = w.roll() < 0.5) {
            r *= today.isles;
            if (lay.passes.some((pass) => beat > pass.from - 2 - r / BEAT && beat < pass.to + 2 + r / BEAT)) return;
            h *= 0.5 + 0.5 * today.isles;
            const x = lay.path(beat) + side * Math.max(away + r * 0.4, today.own ? 12 + r * 1.35 : 0); // never reaching the way
            lay.knoll({ x, beat, r, h, cliff });
            const n = Math.round(r * 0.9);
            const { roll } = w;
            w.later(() => {
                for (let i = 0; i < n; i++) {
                    const a = roll() * Math.PI * 2;
                    const d = Math.sqrt(roll()) * r * 0.62;
                    const tx = x + Math.cos(a) * d;
                    const tb = beat + (Math.sin(a) * d) / BEAT;
                    if (Math.abs(tx - lay.path(tb)) > 10 && lay.shore(tx, tb) > 1.6) grow.add(roll() < 0.7 ? 'pine' : 'bush', tx, tb, roll() < 0.7 ? 4.2 : 1.7, roll);
                }
            });
        },
        /** A stone viaduct from one side of the valley to the other, well under the lowest ring near it. */
        arches(wanted) {
            // Where the tune is well up, near where it's wanted: the deck and the train on it pass far under you. Never so near the end that it cuts across the sunrise.
            const gap = (beat) => Math.min(...[-1, -0.5, 0, 0.5, 1].map((d) => lay.needed.low(beat + d) - lay.now(beat).floor));
            let at = wanted;
            for (let d = 0; d <= 9; d += 0.5) for (const beat of [wanted - d, wanted + d]) if (beat > 14 && beat < course.beats - 6.5 && gap(beat) > (gap(at) + (at === wanted ? 0 : 0.6))) at = beat;
            const room = gap(at);
            if (room < 5.4 || at > course.beats - 6) return w.beside(wanted);
            if (lay.passes.some((pass) => at > pass.from - 9 && at < pass.to + 9)) return; // one bridge at a time
            const n = { ...lay.now(at) };
            const deck = n.floor + Math.min(6, room - 3.8); // a train stands 2.6 over it
            const z = -at * BEAT;
            const span = 9;
            const pier = 1.7;
            const middle = lay.path(at);
            const s = shapes.at(0, 0, 0);
            const stone = 0xe0d0b2;
            const steps = 8;
            for (let i = -9; i < 9; i++) {
                const x0 = middle + i * span;
                const foot = Math.min(lay.height(x0, at), n.floor - 0.6) - 1;
                if (lay.height(x0 + span / 2, at) > deck + 1) continue;
                s.dress(stone, PLAIN, 0.3);
                s.box(pier, deck - foot, 3, { x: x0, y: foot, z, top: false });
                const r = (span - pier) / 2;
                const cx = x0 + span / 2;
                const spring = deck - r - 0.8;
                for (let k = 0; k < steps; k++) {
                    const a0 = Math.PI - (k / steps) * Math.PI;
                    const a1 = Math.PI - ((k + 1) / steps) * Math.PI;
                    const p0 = [cx + Math.cos(a0) * r, spring + Math.sin(a0) * r];
                    const p1 = [cx + Math.cos(a1) * r, spring + Math.sin(a1) * r];
                    s.face([[p0[0], p0[1], z + 1.5], [p1[0], p1[1], z + 1.5], [p1[0], deck, z + 1.5], [p0[0], deck, z + 1.5]]);
                    s.dress(0xb9a48c, PLAIN, 0.3).face([[p0[0], p0[1], z - 1.5], [p1[0], p1[1], z - 1.5], [p1[0], p1[1], z + 1.5], [p0[0], p0[1], z + 1.5]]);
                    s.dress(stone, PLAIN, 0.3);
                }
            }
            s.dress(0xead9ba, PLAIN, 0.4);
            s.box(18 * span, 0.7, 3.5, { x: middle, y: deck, z });
            s.dress(0xd6c4a4, PLAIN, 0.4);
            s.box(18 * span, 0.55, 0.3, { x: middle, y: deck + 0.7, z: z + 1.6 }).box(18 * span, 0.55, 0.3, { x: middle, y: deck + 0.7, z: z - 1.6 });
            w.span([middle, z + 1.5, deck + 1.2 - lay.water(at), deck - (span - pier) / 2 - 0.8 - lay.water(at), at]);
            w.taken(middle, at, 6);
            for (let i = -9; i <= 9; i++) w.taken(middle + i * span, at, 5);
        },
        /** Where no note is high enough to cross under: a railway on low arches along the bank beside you, its train at your own height, that bends away into a hill (rails.js). */
        beside(wanted) {
            if (tracks.length) return;
            const near = (list) => (x, beat, r) => list.some(([a, c, room]) => Math.hypot(a - x, c + beat * BEAT) < r + room);
            const line = railway({ lay, course, BEAT, wanted, clear: near(firm), housed: near([...stood.map((one) => [one.x, one.z, 0]), ...mills]) });
            if (!line) return;
            for (const hill of line.hills) lay.knoll(hill);
            lay.cut(line.cap);
            const keepClear = (u, v, r) => { const [x, z] = line.at(u, v); taken(x, -z / BEAT, r); };
            for (let u = -9; u <= line.long + 12; u += 3) keepClear(u, 0, 3.4);
            // And nothing tall between you and its bend.
            const [mx, mz] = line.at(line.long);
            for (let k = 0.08; k < 0.62; k += 0.07) { const beat = -mz / BEAT - 15 * k; taken(mx + (lay.path(beat - 15) - mx) * k, beat, 3.4); }
            w.later(() => layRailway(w, line, { pigments }));
            tracks.push({ ...line, deck: line.deck + 0.1 }); // its wheels on the rails
        },
        /** A little humped bridge over the river. */
        footbridge(beat) {
            if (within(lay.riverAt(beat), beat, 4)) return;
            const n = lay.now(beat);
            if (n.river < 1 || n.river > 9) return;
            const x = lay.riverAt(beat);
            // Never right behind a ring you're about to fly through at a bridge or in a gorge, and never where there's no room for it under the plane.
            if (Math.abs(x - lay.path(beat)) < n.river + 5 && (lay.passes.some((pass) => beat > pass.from - 13 && beat < pass.to + 13) || lay.needed.low(beat) - lay.water(beat) < 4.2)) return;
            const half = n.river + 3;
            const s = shapes.at(x, lay.water(beat), -beat * BEAT);
            taken(x, beat, half + 1);
            const up = (u) => 0.9 + 1.7 * (1 - u * u);
            const steps = 10;
            for (let i = 0; i < steps; i++) {
                const a = (i / steps) * 2 - 1;
                const b = ((i + 1) / steps) * 2 - 1;
                const arch = (u) => (Math.abs(u) < 0.72 ? Math.sqrt(1 - (u / 0.72) ** 2) * 1.75 : -1.5);
                s.dress(0xddcaa8, PLAIN, 0.6);
                for (const f of [1, -1]) s.face([[a * half, arch(a), f], [b * half, arch(b), f], [b * half, up(b) + 0.45, f], [a * half, up(a) + 0.45, f]]);
                s.dress(0xcbb899, PLAIN, 0.6).face([[a * half, up(a), 1], [b * half, up(b), 1], [b * half, up(b), -1], [a * half, up(a), -1]]);
            }
            // Its walls run on down into the bank, and its road into the grass: where the bank's low, they ended over it in a straight upright cut.
            for (const e of [-1, 1]) {
                const ground = (d) => Math.min(...[-1, 1].map((f) => lay.height(x + e * d, beat - f / BEAT))) - lay.water(beat);
                let [d, top] = [half, up(1) + 0.45];
                while (top > ground(d) - 0.35 && d < half + 6) [d, top] = [d + 0.5, top - 0.32];
                if (d === half) continue;
                const road = Math.max(ground(d) - 0.04, top - 0.45);
                const ends = [[half, up(1) + 0.45, up(1)], [d, top, road]];
                if (e < 0) ends.reverse();
                const [[a, wallA, roadA], [b, wallB, roadB]] = ends;
                s.dress(0xddcaa8, PLAIN, 0.6);
                for (const f of [1, -1]) s.face([[e * a, -1.5, f], [e * b, -1.5, f], [e * b, wallB, f], [e * a, wallA, f]]);
                const first = s.color.length;
                s.dress(0xcbb899, PLAIN, 0.6).face([[e * a, roadA, 1], [e * b, roadB, 1], [e * b, roadB, -1], [e * a, roadA, -1]]);
                for (let i = first; i < s.color.length; i += 3) if (Math.abs(s.position[i] - x) > half + 0.01) w.grassColor.forEach((v, k) => { s.color[i + k] = v; });
            }
        },
    };

    /** What stands off to the side of a place on this flight (wander.js): little groups of houses under the hills, and humped bridges. */
    function outlying(leg) {
        for (const { at, side, away, many, seed } of today.hamlets) {
            const middle = 14 + at * (course.beats - 20);
            if (middle < leg.start || middle >= leg.stop) continue;
            const roll = dice(seed);
            w.roll = roll;
            for (let i = 0, tries = 0; i < many && tries < 40; tries++) {
                const beat = middle + (roll() - 0.5) * 6;
                const x = lay.path(beat) + side * (away + (roll() - 0.5) * 24);
                const steep = Math.abs(lay.height(x + 3, beat) - lay.height(x - 3, beat)) + Math.abs(lay.height(x, beat + 0.9) - lay.height(x, beat - 0.9));
                if (steep > 3.4 || lay.shore(x, beat) < 4 || clear(x, beat, 4.6)) continue;
                const wide = 3.8 + roll() * 1.6;
                w.house(x, beat, { w: wide, d: 4.6 + roll() * 2.4, h: 2.1 + roll() * 1.2, pitch: wide * (0.52 + roll() * 0.16), ...w.wash(x, beat), turn: side * -0.35 + (roll() - 0.5) * 1.1 + (roll() < 0.35 ? Math.PI / 2 : 0), chimney: roll() < 0.6 });
                i += 1;
            }
        }
        for (let i = 0; i < today.bridges; i++) {
            const beat = 17 + ((i + 0.5) / today.bridges) * (course.beats - 26);
            const n = lay.now(beat);
            if (beat >= leg.start && beat < leg.stop && n.sea < 0.5 && Math.abs(lay.riverAt(beat) - lay.path(beat)) < n.wide && !clear(lay.riverAt(beat), beat, 6)) w.footbridge(beat);
        }
    }

    function raise(leg, roll, build) {
        shapes = new Shapes();
        const lot = { shapes, leg };
        lots.push(lot);
        Object.assign(w, { leg, roll, shapes, lot });
        // A farmyard is one place: come to farmland again, and it's fields and hay.
        LANDMARKS[build === 'farm' && farmed ? 'hay' : build]?.(w);
        farmed ||= build === 'farm';
        if (leg.phrase && leg.place !== 'dawn' && !wild) outlying(leg);
        if (leg.phrase) w.later(() => alongside(Object.assign(w, { leg }), { sparse: phone, whole, pigments }));
        for (const pass of lay.passes) {
            if (pass.beat < leg.start || pass.beat >= leg.stop) continue;
            if (pass.kind === 'gorge') for (let b = pass.from - 1; b < pass.to + 2; b += 1.5) for (const dx of [-17, -10, 10, 17]) taken(lay.path(b) + dx, b, 4); // no one grazes on its walls
            if (!PASSAGES[pass.kind]) continue;
            if (pass.half) for (let dx = -44; dx <= 44; dx += 4) taken(pass.x + dx, pass.beat, 3.4);
            if (pass.ribs?.length || pass.ledges?.length) lot.ribs = new Shapes();
            w.later(() => PASSAGES[pass.kind](Object.assign(w, { ribs: lot.ribs }), pass));
        }
    }

    function finish({ pixels }) {
        for (const [set, work] of waiting) {
            shapes = set;
            w.shapes = set;
            work();
        }
        const pieces = [];
        const arches = [];
        let room = null;
        const mirrors = [];
        const material = keep(builtMaterial(U, pigments.snow, arrive));
        for (const lot of lots) {
            if (lot.ribs) {
                const { ledges } = lay.passes.find(({ red }) => red);
                const each = lot.ribs.each ?? [];
                const lay1 = (from, to, own, comes, rib) => {
                    const mesh = new THREE.Mesh(keep(lot.ribs.geometry(from, to)), keep(builtMaterial(U, pigments.snow, arrive, null, false, true, own, comes, rib)));
                    mesh.renderOrder = 2; // over the land, before the clouds and the rings
                    mesh.frustumCulled = false;
                    scene.add(mesh);
                    return mesh;
                };
                for (const rib of each) arches.push({ rib, mesh: lay1(rib.from, rib.to, false, rib.comes, rib) }); // the farthest first: a nearer one, thin as it goes, is laid over it
                if (each.length) {
                    // Laid over the land just before them, its alpha alone: all that's painted later can only lower it further, so only a rib is ever above it.
                    room = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({
                        transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: 1 - ROOM,
                        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
                        fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
                    })));
                    room.renderOrder = 1.9;
                    room.frustumCulled = false;
                    room.visible = false;
                    scene.add(room);
                }
                const from = each.at(-1)?.to ?? 0;
                if (ledges.length) pieces.push({ mesh: lay1(from, undefined, true), from: ledges[0].from, to: ledges.at(-1).to + 2, seen: 18 });
            }
            if (!lot.shapes.position.length) continue;
            const mesh = new THREE.Mesh(keep(lot.shapes.geometry()), material);
            if (!lot.only) {
                mesh.renderOrder = -4;
                mesh.frustumCulled = false;
                scene.add(mesh);
                pieces.push({ mesh, from: lot.leg.start - 4, to: lot.leg.stop + 40 });
            }
            if (lot.mirror === undefined) continue;
            const image = new THREE.Mesh(mesh.geometry, keep(builtMaterial(U, pigments.snow, arrive, lot.mirror, lot.only)));
            mirrors.push(image.material);
            image.renderOrder = -4.9; // on the water, before anything that stands in front of it
            image.frustumCulled = false;
            scene.add(image);
            pieces.push({ mesh: image, from: lot.leg.start - 4, to: lot.leg.stop + 40, seen: lot.only ? 84 : 26 });
        }
        // The mills' sails: one shape, turning.
        const turning = [];
        if (sails.length) {
            const s = new Shapes();
            for (let i = 0; i < 4; i++) {
                const a = (i * Math.PI) / 2;
                const spin = ([x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
                s.dress(0x7f6a62, PLAIN, 0.2).face([[-0.07, 0, 0.02], [0.07, 0, 0.02], [0.07, 5, 0.02], [-0.07, 5, 0.02]].map(spin));
                s.dress(0xfaf0dc, PLAIN, 0.2).face([[0.07, 1, 0], [0.95, 1, 0.12], [0.95, 4.9, 0.12], [0.07, 4.9, 0]].map(spin));
            }
            const geometry = keep(s.geometry());
            for (const [x, y, z, turn] of sails) {
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.set(x, y, z);
                mesh.rotation.z = turn;
                mesh.renderOrder = -4;
                scene.add(mesh);
                turning.push({ mesh, turn });
                pieces.push({ mesh, from: -z / BEAT - 2, to: -z / BEAT + 1 });
            }
        }
        // The mill's wheel: two rims, their spokes, and the paddles between.
        const rolling = [];
        if (wheels.length) {
            const s = new Shapes();
            const [R, N] = [2.35, 14];
            const on = (i, r) => { const a = (i / N) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
            for (let i = 0; i < N; i++) {
                for (const z of [0.42, -0.42]) {
                    const [a, b, c, d] = [on(i, R), on(i + 1, R), on(i + 1, R - 0.34), on(i, R - 0.34)];
                    s.dress(0x9c7357, PLAIN, 0.77).face([[...a, z], [...b, z], [...c, z], [...d, z]]);
                    if (i % 2) continue;
                    const t = (i / N) * Math.PI * 2;
                    const [ox, oy] = [-Math.sin(t) * 0.1, Math.cos(t) * 0.1];
                    const e = on(i, R - 0.2);
                    s.dress(0x86604c, PLAIN, 0.77).face([[ox, oy, z], [-ox, -oy, z], [e[0] - ox, e[1] - oy, z], [e[0] + ox, e[1] + oy, z]]);
                }
                const [p, q] = [on(i, R + 0.12), on(i, R - 0.62)];
                s.dress(0xb88a66, PLAIN, 0.77).face([[...p, 0.42], [...q, 0.42], [...q, -0.42], [...p, -0.42]]);
            }
            const geometry = keep(s.geometry());
            for (const [x, y, z, turn, way] of wheels) {
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.set(x, y, z);
                mesh.rotation.set(0, turn, 0, 'YXZ');
                mesh.renderOrder = -4;
                scene.add(mesh);
                rolling.push({ mesh, way });
                pieces.push({ mesh, from: -z / BEAT - 2, to: -z / BEAT + 1 });
            }
        }
        const lights = lamps.length ? glows(pixels) : null;
        const spilt = spills.length ? spill() : null;
        const sweeping = beams.map(sweep);
        return {
            pieces,
            lights: [lights, spilt].filter(Boolean),
            spans,
            tracks,
            chimneys,
            mirrors, // what's upside down in the water: it wants the land's own map, to lie on the water alone
            /**
             * The ribs there's anything to see of, and where the two nearest that are thin stand along the way (null, none is), and how much the nearer counts, for the paper to lay its paint as on solid rock. A whole one is rock like any other. Before any of it goes (canyon.js, `thinOf`) its ink line has gone, and then it's only a
             * wash over the picture, with no depth of its own: so nothing of its outline is ever left in what shows through it.
             */
            arch(eye, plane, seen) {
                let some = null;
                const before = Math.max(0.01, eye[2] - plane);
                for (const { rib, mesh } of arches) { // the nearest last
                    const thin = thinOf(rib, eye, plane, seen);
                    mesh.visible = thin !== null;
                    if (thin === null) continue;
                    mesh.material.depthWrite = thin < 1;
                    mesh.material.blendAlpha = ROOM * thin;
                    if (thin > 0) some = { near: rib.z, far: some?.near ?? rib.z, k: some ? thin * Math.min(1, Math.max(0, 1 - (1 - (eye[2] - rib.z + FAR_SIDE) / before - goesAt(rib)) / GOING)) : 1 };
                }
                if (room) room.visible = some !== null;
                return some;
            },
            move(time) {
                for (const { mesh, turn } of turning) mesh.rotation.z = turn - time * 0.55;
                for (const { mesh, way } of rolling) mesh.rotation.z = -way * time * 0.7;
                for (const mesh of sweeping) {
                    mesh.rotation.y = time * 0.35;
                    mesh.visible = U.uNight.value > 0.02;
                }
            },
        };
    }

    /** Warm light bled into the wet paper round each window and lamp. */
    function glows(pixels) {
        const geometry = keep(new THREE.BufferGeometry());
        const n = lamps.length / 5;
        const position = new Float32Array(n * 3);
        const glow = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
            position.set(lamps.slice(i * 5, i * 5 + 3), i * 3);
            glow.set(lamps.slice(i * 5 + 3, i * 5 + 5), i * 2);
        }
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        geometry.setAttribute('aGlow', new THREE.BufferAttribute(glow, 2));
        const mesh = new THREE.Points(geometry, keep(new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, ...LIGHT,
            uniforms: { ...U, uPixels: pixels },
            vertexShader: /* glsl */ `${PAINT}
${LISTEN}
${OUT_OF_WORDS}${SWAYS}
attribute vec2 aGlow; uniform float uPixels; varying float vOn;
void main() { vec4 mv = viewMatrix * vec4(position, 1.0); float big = abs(aGlow.x), side = big > 100.0 ? -1.0 : 1.0; if (big > 100.0) big -= 100.0;
if (aGlow.x < 0.0) { // a balloon's, which hangs over its foot by 2 of its 5
    vec2 sways = swaysAt(uStill > 0.5 ? 0.0 : uTime, (aGlow.y - 0.35) / 0.3 * 6.283); mv.xyz += mat3(viewMatrix) * vec3(sways, 0.0);
    vec4 middle = projectionMatrix * viewMatrix * vec4(position + vec3(sways, 0.0) + vec3(0.0, (${HANGS.toFixed(2)} - 2.0) * big / 5.0, 0.0), 1.0);
    mv.xyz += mat3(viewMatrix) * vec3(0.0, besideWords(middle, ${FILLS.toFixed(2)} * big / 5.0, side) * middle.w / projectionMatrix[1][1], 0.0);
} float dark = clamp(uNight * 1.15 + uDusk * 0.3, 0.0, 1.0);
vOn = smoothstep(aGlow.y * 0.75, aGlow.y * 0.75 + 0.2, dark) * smoothstep(3.0, 14.0, -mv.z) * (1.0 - smoothstep(120.0, 240.0, -mv.z)) * (0.16 + 0.84 * smoothstep(aGlow.y * 0.5, aGlow.y * 0.5 + 0.4, wokeAt(position + vec3(0.0, 0.0, 62.0))));
gl_Position = projectionMatrix * mv; gl_PointSize = vOn > 0.0 ? min(big * uPixels / max(-mv.z, 1.0), 260.0) : 0.0; }`,
            fragmentShader: /* glsl */ `varying float vOn; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.2) * vOn * 0.5; if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * a, 1.0); }`,
        })));
        mesh.frustumCulled = false;
        mesh.renderOrder = 1;
        scene.add(mesh);
        return mesh;
    }

    /** Window light on the grass in front of a house, and drawn out in the river below it, broken by the ripples. */
    function spill() {
        const n = spills.length / 5;
        const at = new Float32Array(n * 8);
        const kind = new Float32Array(n * 6);
        for (let i = 0; i < n; i++) {
            const [x, y, z, level, when] = spills.slice(i * 5, i * 5 + 5);
            at.set([x, y, z, level, x, y, z, level], i * 8);
            kind.set([0, when, (i * 0.37) % 1, 1, when, (i * 0.61) % 1], i * 6);
        }
        const card = keep(new THREE.PlaneGeometry(1, 1));
        const geometry = keep(new THREE.InstancedBufferGeometry());
        geometry.setAttribute('position', card.attributes.position);
        geometry.setIndex(card.index);
        geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
        geometry.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 3));
        geometry.instanceCount = n * 2;
        const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, side: THREE.DoubleSide, ...LIGHT, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: U,
            vertexShader: /* glsl */ `
attribute vec4 aAt; attribute vec3 aKind; uniform float uNight, uDusk; varying vec2 vAt; varying float vOn, vWater, vSeed; varying vec3 vWorld;
void main() {
    float dark = clamp(uNight * 1.15 + uDusk * 0.3, 0.0, 1.0);
    vOn = smoothstep(aKind.y * 0.75, aKind.y * 0.75 + 0.2, dark); vWater = aKind.x; vSeed = aKind.z; vAt = position.xy * 2.0;
    vec2 to = cameraPosition.xz - aAt.xz; float far = length(to); to /= max(far, 0.01);
    vec3 w;
    if (aKind.x < 0.5) w = vec3(aAt.x, aAt.y + 0.3, aAt.z + 1.8) + vec3(position.x * 8.0, 0.0, position.y * 6.0);
    else {
        // Where the water mirrors the window to the eye: part of the way from the house to us, stretched toward us.
        float high = aAt.y + 1.4 - aAt.w; float mine = max(cameraPosition.y - aAt.w, 1.0);
        float t = high / (high + mine);
        vec2 at = aAt.xz + to * (far * t);
        w = vec3(at.x, aAt.w + 0.05, at.y) + vec3(-to.y, 0.0, to.x) * position.x * 2.0 + vec3(to.x, 0.0, to.y) * position.y * (3.0 + far * 0.1);
    }
    vOn *= smoothstep(4.0, 12.0, far) * (1.0 - smoothstep(110.0, 200.0, far)) * mix(0.1, 1.0, smoothstep(0.32, 0.85, dark)); // before dark only a warm tint, or on snow it would be a white patch
    vWorld = w; gl_Position = vOn > 0.0 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
            fragmentShader: /* glsl */ `varying vec2 vAt; varying float vOn, vWater, vSeed; varying vec3 vWorld;
${PAINT}
void main() {
    float a = pow(max(1.0 - length(vAt), 0.0), 1.3) * 0.8;
    if (vWater > 0.5) {
        float t = uStill > 0.5 ? 0.0 : uTime;
        float dab = nz(vec2(vWorld.x * 0.16 + vSeed, vWorld.z * 0.5 + t * 0.05)).g;
        a = (1.0 - smoothstep(0.2, 1.0, abs(vAt.x) + (dab - 0.5) * 0.7)) * (1.0 - smoothstep(0.35, 1.0, abs(vAt.y))) * smoothstep(0.32, 0.56, dab);
    }
    gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * a * vOn, 1.0);
}`,
        })));
        mesh.frustumCulled = false;
        mesh.renderOrder = -1;
        scene.add(mesh);
        return mesh;
    }

    /** The lighthouse's beam, two soft fans of light going round. */
    function sweep([x, y, z]) {
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 60, 5, 0, 60, -5, 0, 0, 0, 0, -60, 5, 0, -60, -5, 0], 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.5, 1, 1, 1, 0, 0, 0.5, 1, 1, 1, 0], 2));
        const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, side: THREE.DoubleSide, ...LIGHT, uniforms: U,
            vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: /* glsl */ `uniform float uNight; varying vec2 vUv; void main() { float across = abs(vUv.y - 0.5) * 2.0 / max(vUv.x, 0.01); gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * (1.0 - smoothstep(0.0, 1.0, across)) * pow(1.0 - vUv.x, 1.6) * 0.42 * uNight, 1.0); }`,
        })));
        mesh.position.set(x, y, z);
        mesh.renderOrder = 1;
        mesh.frustumCulled = false;
        scene.add(mesh);
        return mesh;
    }

    /** The one little house by the water (home.js), once every place has its landmark; gives where the plane comes home to, or null. */
    const settle = () => (wild || lay.sea || !prosper ? null : homeOf(Object.assign(w, { aspect, whole, roll: dice(course.beats * 7 + 3) })));

    return { raise, settle, finish };
}
