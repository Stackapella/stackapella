// The animators' table (docs/fly-worlds-plan.md): an animal is a few lofted tubes over a skeleton, posed by hand at every moment of its
// gait and baked once, at the start, into a texture of positions and one of normals. A herd is then one draw: each animal
// reads its own moment (`clip`, `phase`) and can ease from one clip to another. Feet are planted by reaching for the ground
// (two bones, as a leg is), so a foot that is down stays down and the weight goes over it.

import * as THREE from 'three';
import { BENT, HAND, PAINT, WASHED } from '../paint.js';
import { LISTEN } from './listen.js';

export const TAU = Math.PI * 2;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const FRAMES = 24;

/** One frame's shape. Points are `[forward, up]` in the plane the animal walks in, and `side` to its right. */
export class Shape {
    constructor() {
        this.position = [];
        this.index = [];
        this.paint = []; // what each point is: 0 the coat, 1 its dark points, 2 its pale ones, and between
    }

    point(f, y, s, paint) {
        this.position.push(s, y, -f);
        this.paint.push(paint);
        return this.paint.length - 1;
    }

    /** A tube through `stations` `[f, y, up, across, side, paint, belly]`, closed at both ends; `belly` the paint of its underside. */
    tube(stations, sides = 8) {
        const base = this.paint.length;
        stations.forEach(([f, y, up, across, side = 0, paint = 0, belly = paint], i) => {
            const a = stations[Math.max(0, i - 1)];
            const b = stations[Math.min(stations.length - 1, i + 1)];
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const [tf, ty] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
            for (let k = 0; k < sides; k++) {
                const t = (k / sides) * TAU;
                this.point(f - ty * Math.sin(t) * up, y + tf * Math.sin(t) * up, side + Math.cos(t) * across, Math.sin(t) < -0.3 ? belly : paint);
            }
            if (i) for (let k = 0; k < sides; k++) {
                const n = (k + 1) % sides;
                const p = base + (i - 1) * sides;
                const q = base + i * sides;
                this.index.push(p + k, p + n, q + k, p + n, q + n, q + k);
            }
        });
        for (const [row, flip] of [[0, true], [stations.length - 1, false]]) {
            const at = base + row * sides;
            for (let k = 1; k < sides - 1; k++) this.index.push(...(flip ? [at, at + k + 1, at + k] : [at, at + k, at + k + 1]));
        }
        return this;
    }

    /** A sheet, `rows` of points `[f, y, side, paint]`: a wing, a mane, a tail, a fin. */
    sheet(rows) {
        const base = this.paint.length;
        const n = rows[0].length;
        rows.forEach((row, r) => {
            for (const [f, y, s, paint = 0] of row) this.point(f, y, s, paint);
            if (r) for (let k = 0; k < n - 1; k++) {
                const p = base + (r - 1) * n + k;
                const q = base + r * n + k;
                this.index.push(p, p + 1, q, p + 1, q + 1, q);
            }
        });
        return this;
    }
}

/** Two bones from `root` to `foot`: where the joint between them is, bent forward (`way` 1) or back (-1). */
export function joint([af, ay], [bf, by], upper, lower, way) {
    let d = Math.hypot(bf - af, by - ay);
    const reach = (upper + lower) * 0.998;
    const near = Math.abs(upper - lower) * 1.02 + 1e-4;
    const e = [(bf - af) / (d || 1), (by - ay) / (d || 1)];
    const long = clamp(d, near, reach);
    const end = [af + e[0] * long, ay + e[1] * long];
    d = long;
    const a = (upper * upper - lower * lower + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, upper * upper - a * a));
    return { knee: [af + e[0] * a - e[1] * h * -way, ay + e[1] * a + e[0] * h * -way], end };
}

/** The points turned by `angle` about `centre`, nose up. */
export const turned = ([f, y], angle, [cf, cy]) => [cf + (f - cf) * Math.cos(angle) - (y - cy) * Math.sin(angle), cy + (f - cf) * Math.sin(angle) + (y - cy) * Math.cos(angle)];

const HERD = /* glsl */ `
uniform sampler2D uPose, uFace; uniform vec4 uBake; // points, rows, frames
vec4 at_(sampler2D t, float id, float row) { return texelFetch(t, ivec2(int(id), int(row)), 0); }
vec3 posed(sampler2D t, float id, float clip, float phase) {
    float f = fract(phase) * uBake.z; float a = floor(f);
    float row = clip * uBake.z;
    return mix(at_(t, id, row + a).xyz, at_(t, id, row + mod(a + 1.0, uBake.z)).xyz, f - a);
}
`;

const seen = new THREE.Vector3();
const over = (a, b) => (a + b + Math.hypot(a - b, 0.08)) / 2; // the higher of the two, softly
/**
 * The height for something `r` big round `x`, `y`, `z` that's out of the words' way (`U.uBand`, ../paint.js, `outOfWords`): over them, `way` 1, or under them, -1, or between the two as it
 * goes from one to the other. It's `y` where there are no words, and left of the plane.
 */
export function outOfWords(U, camera, x, y, z, r, way = 1) {
    const { x: left, y: low, z: high, w: on } = U.uBand?.value ?? {};
    if (!on || !camera?.projectionMatrix) return y;
    seen.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    if (seen.z > -1) return y;
    const { elements } = camera.projectionMatrix;
    const [wide, tall] = [elements[0] / -seen.z, elements[5] / -seen.z];
    seen.applyMatrix4(camera.projectionMatrix);
    const there = on * ease((seen.x + r * wide - left) / 0.2);
    if (!there) return y;
    const [middle, room] = [(low + high) / 2, (high - low) / 2 + r * tall];
    const off = seen.y - middle;
    return y + ((mix(-over(-off, room), over(off, room), (way + 1) / 2) - off) * there) / tall;
}
/** The same for one that comes and goes as it likes: it keeps to the side of them it's on, goes over to the other only when it's well past them, in a moment, and never out of the picture for them. `beside`, one that flies with the plane, whose own way is always near the words: it never goes over for its own sake. */
export function keeper(U, beside = false) {
    let [way, at] = [0, 0];
    return (camera, x, y, z, r, dt = 0) => {
        const band = U.uBand?.value;
        if (!band?.w || !camera?.projectionMatrix) {
            way = 0; // between two lines any side is as good
            return y;
        }
        seen.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        const tall = seen.z < -1 ? (2 * r * camera.projectionMatrix.elements[5]) / -seen.z : 0;
        const off = seen.applyMatrix4(camera.projectionMatrix).y - (band.y + band.z) / 2;
        const first = !way;
        if (first || (!beside && off * way < -(band.z - band.y + tall) / 2)) way = off < 0 ? -1 : 1;
        if (way > 0 && band.z + tall > 1 && band.y - tall > -1) way = -1;
        else if (way < 0 && band.y - tall < -1 && band.z + tall < 1) way = 1;
        at = first || !dt ? way : at + clamp(way - at, -2.6 * dt, 2.6 * dt);
        return outOfWords(U, camera, x, y, z, r, Math.sin((at * Math.PI) / 2));
    };
}

/**
 * Bakes an animal: `clips` is a list of `(phase) => Shape`, every one with the same points in the same order. Returns
 * `herd(count)`: a mesh of that many, each set by `put(i, { x, y, z, heading, size, pitch, roll, clip, phase, other, over, coat, points })`
 * (`other` a second clip and `over` how far eased into it), then `commit(n)`. With a `way`, `free` for what nothing holds back, `dodges` for what keeps out of the words by itself
 * and is held back only where it can't. One that `comes` and goes is washed in by its material's `uIn`.
 */
export function bake(U, clips, { keep, glow = 0, pale = 0, comes = false, stands = false, way = null }) {
    // `stands`: on an upright picture what has legs is gone before the picture's foot would cut them off: how much of it is there, by how high its feet are.
    // `way`: it's there only while no word is about to go by over it (../words-way.js): how much of each isn't, in `aTurn.w`.
    const part = stands || !!way;
    const STANDS = !part ? '' : `${stands ? 'vec4 feet = projectionMatrix * bent(viewMatrix * vec4(aSpot.xyz, 1.0)); vFeet = feet.w < 1.0 ? 0.0 : smoothstep(-0.56, -0.36, feet.y / feet.w);' : 'vFeet = 1.0;'}${way ? ' vFeet *= 1.0 - aTurn.w;' : ''}`;
    const first = clips[0](0);
    const points = first.paint.length;
    const rows = clips.length * FRAMES;
    const at = new Float32Array(points * rows * 4);
    const face = new Float32Array(points * rows * 4);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    clips.forEach((clip, k) => {
        for (let f = 0; f < FRAMES; f++) {
            const shape = clip(f / FRAMES);
            const p = shape.position;
            const n = new Float32Array(points * 3);
            for (let i = 0; i < first.index.length; i += 3) {
                const [i0, i1, i2] = [first.index[i] * 3, first.index[i + 1] * 3, first.index[i + 2] * 3];
                a.set(p[i0], p[i0 + 1], p[i0 + 2]);
                b.set(p[i1], p[i1 + 1], p[i1 + 2]).sub(a);
                c.set(p[i2], p[i2 + 1], p[i2 + 2]).sub(a);
                b.cross(c);
                for (const j of [i0, i1, i2]) {
                    n[j] += b.x;
                    n[j + 1] += b.y;
                    n[j + 2] += b.z;
                }
            }
            const row = (k * FRAMES + f) * points;
            for (let i = 0; i < points; i++) {
                const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
                at.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 1], (row + i) * 4);
                face.set([n[i * 3] / l, n[i * 3 + 1] / l, n[i * 3 + 2] / l, 0], (row + i) * 4);
            }
        }
    });
    const table = (data) => {
        const texture = keep(new THREE.DataTexture(data, points, rows, THREE.RGBAFormat, THREE.FloatType));
        texture.minFilter = texture.magFilter = THREE.NearestFilter;
        texture.needsUpdate = true;
        return { value: texture };
    };
    const baked = { uPose: table(at), uFace: table(face), uBake: { value: new THREE.Vector4(points, rows, FRAMES, 0) } };
    const material = keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, ...baked, uOwn: { value: glow }, uPale: { value: pale }, ...(comes ? { uIn: { value: 1 } } : {}) },
        vertexShader: /* glsl */ `
${PAINT}
${HERD}
${BENT}
${part ? 'varying float vFeet;' : ''} attribute float aId, aPaint; attribute vec4 aSpot, aClip; attribute vec4 aTurn; attribute vec3 aCoat, aPoints;
varying vec3 vWorld, vNormal, vCoat; varying float vDist, vPaint, vLow; varying vec3 vOwn;
void main() {
    vec3 p = posed(uPose, aId, aClip.x, aClip.y);
    vec3 n = posed(uFace, aId, aClip.x, aClip.y);
    if (aClip.w > 0.002) { p = mix(p, posed(uPose, aId, aClip.z, aClip.y), aClip.w); n = mix(n, posed(uFace, aId, aClip.z, aClip.y), aClip.w); }
    vLow = p.y; vPaint = aPaint; vOwn = position + aCoat * 3.0; // its own place on the animal, standing: the paint goes with it
    float cr = cos(aTurn.y), sr = sin(aTurn.y), cp = cos(aTurn.x), sp = sin(aTurn.x), ch = cos(aSpot.w), sh = sin(aSpot.w);
    mat3 roll = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
    mat3 pitch = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
    mat3 head = mat3(ch, 0.0, -sh, 0.0, 1.0, 0.0, sh, 0.0, ch);
    mat3 all = head * pitch * roll;
    vec3 w = aSpot.xyz + all * (p * aTurn.z);
    vNormal = all * n; vWorld = w;
    vCoat = aPaint < 1.0 ? mix(aCoat, aPoints, aPaint) : mix(aPoints, vec3(0.97, 0.94, 0.88), aPaint - 1.0);
    vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * bent(mv); ${STANDS}
}`,
        fragmentShader: /* glsl */ `
varying vec3 vWorld, vNormal, vCoat; varying float vDist, vPaint, vLow; varying vec3 vOwn; uniform vec3 uRim; uniform float uOwn, uPale;
${PAINT}
${HAND}
${comes ? 'uniform float uIn;' : ''} ${part ? 'varying float vFeet;' : ''}
void main() {
    ${comes ? WASHED : ''} ${part ? WASHED.replaceAll('uIn', 'vFeet') : ''}
    vec3 n = normalize(vNormal);
    vec3 v = normalize(cameraPosition - vWorld);
    if (dot(n, v) < 0.0) n = -n;
    vec4 m = nz(vOwn.zy * 0.22 + vOwn.x * 0.13), f = nz(vOwn.zy * 0.9 + vOwn.x * 0.4);
    float l = dot(n, uLight) + (m.r - 0.5) * 0.62; // a coat's light is broken and soft, never a polish
    // Pale wool or feathers hold what light there is: in the evening's shade they stay pale, never a dark lump.
    float pale = smoothstep(0.55, 0.8, dot(vCoat, vec3(0.3, 0.5, 0.2))) * (1.0 - 0.55 * uNight);
    float tone = max(smoothstep(-0.3, 0.8, l), pale * uPale * (0.34 + 0.2 * smoothstep(-0.5, 0.5, n.y)));
    vec3 lit = vCoat * vec3(1.1, 1.07, 1.0) + 0.03;
    vec3 shade = vCoat * vec3(0.66, 0.58, 0.64) + vec3(0.0, 0.0, 0.01);
    vec3 c = laidOn(lit, shade, tone * (1.0 - 0.45 * smoothstep(0.1, -0.7, n.y)), m.g * 0.6 + f.r * 0.4, smoothstep(0.55, 0.75, m.b));
    c = touched(c, tone * smoothstep(0.1, 0.75, n.y), vec4(m.r, f.g, f.b, m.a));
    c = pooled(c, 0.6 * smoothstep(0.42, 0.16, abs(dot(n, v))) * (1.0 - uNight)); // it dried darkest along its outline
    // Sky on its back, and the low sun round its edges.
    c += uHigh * 0.035 * smoothstep(0.3, 1.0, n.y) * (1.0 - uNight);
    float edge = pow(1.0 - max(dot(n, v), 0.0), 2.5) * (1.0 + 0.9 * pale * uPale);
    c += (uGlow * uDusk * (1.0 - uNight) * 0.55 + vec3(0.4, 0.5, 0.75) * uNight * 0.22) * edge * (0.4 + 0.6 * smoothstep(-0.2, 0.6, n.y));
    c = mix(c, vCoat * mix(uFill, uLightColor, 0.35) * 1.15, 0.5 * pale * uPale * clamp(uNight + 0.6 * uDusk, 0.0, 1.0)); // and by the moon
    c = mix(c, vCoat * mix(vec3(1.0), uLightColor, 0.5), uOwn);
    gl_FragColor = vec4(inAir(c, vWorld, vDist), 1.0);
}`,
    }));
    const position = new THREE.BufferAttribute(new Float32Array(first.position), 3); // as it stands: where its paint is fixed to it
    const ids = new THREE.BufferAttribute(Float32Array.from({ length: points }, (_, i) => i), 1);
    const paint = new THREE.BufferAttribute(new Float32Array(first.paint), 1);

    // Its middle and its size as it stands, for where it is in the picture.
    const [low, top, long] = [1, 1, 2].map((axis, k) => first.position.reduce((most, x, i) => (i % 3 === axis ? (k === 0 ? Math.min(most, x) : Math.max(most, k === 2 ? 2 * Math.abs(x) : x)) : most), k === 0 ? Infinity : -Infinity));

    // A herd's soft shadow, one blot under each, longer toward the evening.
    const blot = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const shade = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: U,
        vertexShader: /* glsl */ `${BENT} attribute vec4 aSpot, aClip, aTurn; attribute vec2 aFoot; uniform vec3 uLight; varying vec2 vUv; varying float vDist, vOn; varying vec3 vWorld;
void main() { vUv = uv * 2.0 - 1.0; float fallen = min(2.4, length(uLight.xz) / max(uLight.y, 0.08)) * 0.5; vec2 away = -normalize(uLight.xz);
    float ch = cos(aSpot.w), sh = sin(aSpot.w); vec2 q = position.xz * vec2(0.62, 1.35) * aTurn.z; q = vec2(q.x * ch + q.y * sh, -q.x * sh + q.y * ch);
    q += away * (dot(normalize(q + 0.0001), away) * 0.5 + 0.5) * fallen * aTurn.z * 0.8;
    float up = aSpot.y - aFoot.x; vOn = aFoot.y * (1.0 - smoothstep(0.3, 5.0, up));
    vec3 w = vec3(aSpot.x + q.x, aFoot.x + 0.12, aSpot.z + q.y); vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * bent(mv); ${part ? `float vFeet; ${STANDS} vOn *= vFeet;` : ''} }`,
        fragmentShader: /* glsl */ `varying vec2 vUv; varying float vDist, vOn; varying vec3 vWorld;
${PAINT}
void main() { float a = (1.0 - smoothstep(0.35, 1.0, length(vUv))) * 0.44 * vOn * (1.0 - 0.5 * uNight); if (a < 0.01) discard; gl_FragColor = vec4(inAir(uFill * vec3(0.36, 0.4, 0.58), vWorld, vDist), a); }`,
    }));

    return {
        points,
        herd(scene, count, { order = -3, shadow = true } = {}) {
            const geometry = keep(new THREE.InstancedBufferGeometry());
            geometry.setAttribute('position', position);
            geometry.setAttribute('aId', ids);
            geometry.setAttribute('aPaint', paint);
            geometry.setIndex(first.index);
            const own = (name, size) => {
                const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
                attribute.setUsage(THREE.DynamicDrawUsage);
                geometry.setAttribute(name, attribute);
                return attribute;
            };
            const spot = own('aSpot', 4);
            const clip = own('aClip', 4);
            const turn = own('aTurn', 4);
            const coat = own('aCoat', 3);
            const dark = own('aPoints', 3);
            const foot = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
            geometry.instanceCount = 0;
            const mesh = new THREE.Mesh(geometry, material);
            mesh.frustumCulled = false;
            mesh.renderOrder = order;
            scene.add(mesh);
            let under = null;
            if (shadow) {
                const g = keep(new THREE.InstancedBufferGeometry());
                g.setAttribute('position', blot.attributes.position);
                g.setAttribute('uv', blot.attributes.uv);
                g.setIndex(blot.index);
                for (const [name, attribute] of [['aSpot', spot], ['aClip', clip], ['aTurn', turn], ['aFoot', foot]]) g.setAttribute(name, attribute);
                g.instanceCount = 0;
                under = new THREE.Mesh(g, shade);
                under.frustumCulled = false;
                under.renderOrder = -2;
                scene.add(under);
            }
            let dressed = false;
            const held = way ? Array.from({ length: count }, () => ({})) : null;
            return {
                mesh,
                put(i, { x, y, z, heading = 0, size = 1, pitch = 0, roll = 0, clip: k = 0, phase = 0, other = 0, over = 0, ground = y, shade: on = 1, free = false, dodges = false }) {
                    spot.setXYZW(i, x, y, z, heading);
                    clip.setXYZW(i, k, phase, other, over);
                    turn.setXYZW(i, pitch, roll, size, !way ? 0 : 1 - way.holds(held[i], { x, y: y + ((low + top) / 2) * size, z, tall: (top - low) * size, wide: long * size * 0.8 }, { free, dodges }));
                    foot.setXY(i, ground, on);
                },
                /** Whether one is there, or held back while words go by over it. */
                shown: (i) => !held || held[i].there > 0.5,
                dress(i, body, points2) {
                    coat.setXYZ(i, body.r, body.g, body.b);
                    dark.setXYZ(i, points2.r, points2.g, points2.b);
                    dressed = true;
                },
                commit(n) {
                    geometry.instanceCount = n;
                    mesh.visible = n > 0;
                    if (under) {
                        under.geometry.instanceCount = n;
                        under.visible = n > 0;
                    }
                    if (!n) return;
                    for (const attribute of [spot, clip, turn, foot]) attribute.needsUpdate = true;
                    if (dressed) coat.needsUpdate = dark.needsUpdate = true;
                    dressed = false;
                },
            };
        },
    };
}

export { LISTEN };
