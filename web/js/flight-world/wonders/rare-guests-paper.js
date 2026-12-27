// Other paper planes (rare-guests.js). `companion`: one folded from another paper comes up beside you, flies a phrase with you at your own height, turns
// right over once for the joy of it, and peels away into the light. `skyful`: once in a hundred flights there's a whole sky of them.

import * as THREE from 'three';
import { flightPlanes } from '../../flight-plane.js';
import { BENT, PAINT } from '../paint.js';
import { clamp, ease, keeper, mix, pigment } from './rare-guests-kit.js';

/** What they're folded from: a map with no words on it, a printed wave, a squared page, a spotted wrapper, a leaf print, gold. Two colors each. */
const PAPERS = [[0xf3e9cf, 0x6fa8b8], [0x2f5f9e, 0xf4ecd9], [0xf8f5ec, 0x6f9bd0], [0xf6b43c, 0xfff6e2], [0x5f9f86, 0xf4efd8], [0xe88aa0, 0xfff0ea]];
const RIBBONS = [0x3f8f9e, 0x2f5f9e, 0xd9583b, 0xe08a1e, 0x3f8a6c, 0xc85f80];

/** The paper's print at `q` (its own units, a wing's width about 1): `kind` which; `a` its ground, `b` its ink. */
const PRINT = /* glsl */ `
vec3 printOf(float kind, vec2 q, vec3 a, vec3 b) {
    if (kind < 0.5) {
        // Land and sea, a hill's rings, and a dashed way across them.
        float h = nz(q * 0.23 + 0.13).r;
        vec3 c = mix(b, a, smoothstep(0.42, 0.45, h));
        c = mix(c, vec3(0.75, 0.83, 0.6), smoothstep(0.6, 0.66, h) * 0.8);
        float ring = abs(fract(h * 11.0) - 0.5);
        c = mix(c, vec3(0.62, 0.5, 0.36), (1.0 - smoothstep(0.03, 0.12, ring)) * 0.4 * step(0.45, h));
        float way = abs(q.x - 0.16 * sin(q.y * 4.2 + 0.8));
        return mix(c, vec3(0.85, 0.3, 0.2), (1.0 - smoothstep(0.018, 0.03, way)) * step(0.4, fract(q.y * 7.0)));
    }
    if (kind < 1.5) {
        // Waves in rows, each over the one behind.
        vec2 g = q * 5.2; float row = floor(g.y * 2.0); float d = 9.0;
        for (int i = 0; i < 2; i++) { float r = row + float(i); vec2 o = vec2(g.x + 0.5 * mod(r, 2.0), g.y - r * 0.5); d = min(d, length(vec2(fract(o.x) - 0.5, o.y)) < 0.52 ? length(vec2(fract(o.x) - 0.5, o.y)) : 9.0); }
        return mix(a, b, smoothstep(0.32, 0.6, abs(fract(d * 5.2) - 0.5) * 2.0) * 0.72);
    }
    if (kind < 2.5) {
        vec2 g = abs(fract(q * 8.0) - 0.5);
        vec3 c = mix(a, b, smoothstep(0.42, 0.49, max(g.x, g.y)) * 0.62);
        return mix(c, vec3(0.88, 0.34, 0.3), 1.0 - smoothstep(0.012, 0.026, abs(q.x + 0.3)));
    }
    if (kind < 3.5) { vec2 g = q * 5.0; g.x += 0.5 * mod(floor(g.y), 2.0); return mix(b, a, smoothstep(0.24, 0.3, length(fract(g) - 0.5))); }
    if (kind < 4.5) {
        // Leaves, each on its own stalk.
        vec2 g = q * 4.2; vec2 id = floor(g); vec2 f = fract(g) - 0.5; float t = hash1(id + 0.7) * 6.28; f = mat2(cos(t), -sin(t), sin(t), cos(t)) * f;
        float leaf = length(vec2(f.x, max(abs(f.y) - 0.0, 0.0) * (2.2 + 2.0 * abs(f.x))));
        return mix(a, b, (1.0 - smoothstep(0.3, 0.36, leaf)) * smoothstep(0.012, 0.035, abs(f.y)) * 0.85);
    }
    float s = abs(fract((q.x + q.y) * 3.2) - 0.5); return mix(a, b, smoothstep(0.2, 0.25, s));
}
`;

/** Folded paper in the hour's light, as the singer's own is painted: each fold one flat wash, its creases and its edge in ink. `q` its own place, `n` its face. */
const FOLDED = /* glsl */ `
vec3 foldedOf(vec3 paper, vec3 q, vec3 n, vec3 v, float dist) {
    float l = max(dot(n, uLight), 0.0), tone = l > 0.62 ? 1.0 : l > 0.3 ? 0.66 : 0.32;
    vec3 c = paper * mix(uFill * 1.05, uLightColor * 1.15, tone * 0.85 + 0.15) * mix(0.84, 1.0, tone);
    c = mix(c, paper * mix(vec3(1.06), uLightColor, 0.3), 0.5 + 0.22 * uNight + 0.12 * uDusk); // it's paper: never as dark as the land
    float near = 1.0 - smoothstep(24.0, 60.0, dist);
    c *= 0.9 + 0.18 * nz(q.xz * 0.7).g;
    float fold = abs(q.x) - 0.12 - (q.z + 0.9) * 0.08;
    c = mix(c, c * vec3(0.8, 0.81, 0.92), (smoothstep(-0.01, 0.01, q.x * (uLight.x > 0.0 ? -1.0 : 1.0)) * 0.6 + 0.4 * smoothstep(0.006, -0.006, fold)) * 0.8 * (1.0 - 0.5 * uNight));
    c = mix(c, c * 0.6, (1.0 - smoothstep(0.0, 0.014, min(abs(q.x), abs(fold)))) * 0.7 * near);
    float wing = 0.55 - abs(q.x) - max(0.0, 0.42 - q.z) * 0.4015;
    c = mix(c, vec3(0.3, 0.2, 0.2), (1.0 - smoothstep(0.012, 0.032, min(wing, 0.42 - q.z))) * 0.68 * near * (1.0 - uNight * 0.6));
    return c + paper * uGlow * pow(max(dot(-v, uLight), 0.0), 2.0) * 0.28 * (1.0 - uNight); // and the low sun comes through it
}
`;

/** `y`, or as high over the words and the hills as leaves `r` to each side of it whole in the picture. */
const looked = new THREE.Vector3();
function inTheSky(U, camera, x, y, z, r) {
    if (!camera.projectionMatrix) return y;
    const tall = camera.projectionMatrix.elements[5] / Math.max(1, camera.position.z - z);
    const at = looked.set(x, y, z).project(camera).y;
    const { z: top, w: on } = U.uBand?.value ?? {};
    return y + (Math.min(1 - r * tall, Math.max(at, 0.42, on ? top + r * tall : -1)) - at) / tall;
}

export function companion({ scene, U, keep, phone, still, roll, lay, beat, BEAT, sunSide, lead, lasts, whole = false }) {
    const kind = Math.floor(roll() * PAPERS.length);
    const either = roll() < 0.5 ? -1 : 1;
    const side = whole ? 1 : either; // the picture's room is on the right, and the sky over the words has nothing in it
    const turns = roll() < 0.5 ? -1 : 1;
    const made = flightPlanes(U, { scene, keep, still, BEAT, roll }).make({ tint: RIBBONS[kind], light: true });
    const { mesh, ribbon } = made;
    const { uFlex } = mesh.material.uniforms;
    mesh.material = keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, uFlex, uA: { value: pigment(PAPERS[kind][0]) }, uB: { value: pigment(PAPERS[kind][1]) }, uKind: { value: kind } },
        vertexShader: mesh.material.vertexShader,
        fragmentShader: /* glsl */ `
varying vec3 vWorld, vNormal, vLocal; varying float vDist; uniform vec3 uA, uB; uniform float uKind;
${PAINT}
${PRINT}
${FOLDED}
void main() {
    vec3 n = normalize(vNormal); if (!gl_FrontFacing) n = -n;
    gl_FragColor = vec4(foldedOf(printOf(uKind, vLocal.xz, uA, uB), vLocal, n, normalize(cameraPosition - vWorld), vDist), 1.0);
}`,
    }));
    const size = mesh.scale.x * (phone ? 1.5 : 1.4) * (whole ? 4 / 3 : 1);
    mesh.scale.setScalar(size);
    mesh.renderOrder = 6.5; // under the singer's own, and its rings
    ribbon.renderOrder = 6.4;
    const [out, ahead] = phone ? [whole ? 4 : 3, 6.4] : [whole ? 7.2 : 3.9, 4.8]; // clear of the next ring, and in a phone's picture
    const clearOf = keeper(U, true);
    const at = { y: null, v: 0, x: 0, vx: 0 };
    const was = { x: 0, y: 0 };
    return {
        things: [mesh, ribbon],
        run(t, now, camera, plane, dt) {
            if (!plane) return;
            // In from the edge of the picture, low, up to your side; and at the last over on a wing and away toward the light.
            const come = ease((t + lead) / 3.3);
            const go = Math.max(0, t - lasts + 3.4);
            const away = go * go;
            const lift = go > 0 ? -0.35 * Math.sin(Math.min(1, go / 0.7) * Math.PI) + 0.62 * Math.max(0, go - 0.45) ** 2 : 0; // it sinks a little before it goes
            const sway = still ? 0 : Math.sin(t * 0.9 + 1) * 0.22 + Math.sin(t * 1.7) * 0.08;
            const x = lay.path(now + ahead / BEAT) + side * (out + (1 - come) * 4.2 + away * 0.42) + sway;
            const z = plane.z - ahead + (1 - come) * 8 - 1.15 * away - 0.16 * go ** 3;
            // Never behind the words; and from the eighth book on over them, against the sky: over the land it's lost among the trees.
            const want = (whole ? inTheSky(U, camera, x, plane.y + 0.55, z, size * 0.6) + 1.2 * (1 - come) : plane.y + 0.55 - 3.4 * (1 - come)) + (still ? 0 : Math.sin(t * 1.25) * 0.2);
            // Half a breath behind whatever you sing, as a friend is.
            if (at.y === null || still) at.y = want;
            const e = Math.exp(-3.6 * dt);
            const c = at.v + 3.6 * (at.y - want);
            const y0 = at.y - want;
            at.y = want + (y0 + c * dt) * e;
            at.v = (at.v - 3.6 * c * dt) * e;
            const y = whole ? at.y + lift : clearOf(camera, x, at.y + lift, z, size * 0.8, still ? 0 : dt);
            const vx = dt > 0 ? (x - was.x) / dt : 0;
            const vy = dt > 0 ? (y - was.y) / dt : 0;
            const first = was.x === 0;
            [was.x, was.y] = [x, y];
            at.vx = first ? 0 : mix(at.vx, clamp(vx, -4, 4), 1 - Math.exp(-dt * 6));
            // Right over once, slowly: it dips the other wing first, and settles after.
            const over = still ? 0 : clamp((t - 2.6) / 1.35);
            const round = over <= 0 || over >= 1 ? 0 : over;
            const spin = turns * (Math.PI * 2 * ease(ease(round)) - 0.5 * Math.sin(clamp((t - 2.05) / 0.75) * Math.PI) + 0.32 * Math.sin(clamp((t - 3.9) / 0.9) * Math.PI));
            const seen = Math.atan2(y - camera.position.y, camera.position.z - z);
            const banked = -side * (0.95 * ease(go / 0.8) * (1 - 0.4 * ease((go - 1.6) / 1.5)) + 0.5 * (1 - come) * -1);
            mesh.position.set(x, y, z);
            mesh.rotation.set(0.42 + seen + clamp(vy * 0.09, -0.4, 0.6) + 0.2 * ease(go), -at.vx * 0.1 - side * 0.35 * ease(go / 1.4), still ? -side * 0.12 : banked - at.vx * 0.12 + spin + 0.05 * Math.sin(t * 2.3));
            mesh.scale.setScalar(size * (1 - 0.35 * ease((go - 2.4) / 1)));
            uFlex.value.set(0.05 + 0.03 * Math.sin(t * 7), 0.05 - 0.03 * Math.sin(t * 7));
            made.trail({ beat: now, dt, count: 7, camera });
        },
        rest: () => made.reset(),
    };
}

/** Hundreds: the whole sky of them, over your head and on either hand, going your way. */
export function skyful({ scene, U, keep, phone, roll, high, sunSide, lay }) {
    const n = 260;
    const own = [];
    const inks = [];
    const grounds = [];
    const more = [...PAPERS, [0xfbf6ea, 0xd9583b], [0xfbf6ea, 0xe8b23c], [0x8f7fc6, 0xf6efe2], [0xd9583b, 0xf9ebcf]];
    for (let i = 0; i < n; i++) {
        const [late, across, up, seed, which] = [roll(), roll(), roll(), roll(), roll()];
        if (phone && i % 4 > 2) continue; // thinner there, and the same ones
        const k = Math.floor(which * more.length);
        own.push(late ** 0.8, across * 2 - 1, up * 2 - 1, seed);
        grounds.push(...pigment(more[k][0]).toArray(), k > 5 ? 5 : k);
        inks.push(...pigment(more[k][1]).toArray());
    }
    const many = own.length / 4;
    const geometry = keep(new THREE.InstancedBufferGeometry());
    const [nose, mid, keel, left, right, lf, rf] = [[0, 0, -0.95], [0, 0, 0.4], [0, -0.2, 0.32], [-0.55, 0.07, 0.42], [0.55, 0.07, 0.42], [-0.12, 0.02, 0.4], [0.12, 0.02, 0.4]];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([nose, lf, left, nose, mid, lf, nose, right, rf, nose, rf, mid, nose, keel, mid].flat(), 3));
    geometry.computeVertexNormals();
    geometry.setAttribute('aOwn', new THREE.InstancedBufferAttribute(new Float32Array(own), 4));
    geometry.setAttribute('aGround', new THREE.InstancedBufferAttribute(new Float32Array(grounds), 4));
    geometry.setAttribute('aInk', new THREE.InstancedBufferAttribute(new Float32Array(inks), 3));
    geometry.instanceCount = many;
    const material = keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, uT: { value: 0 }, uFrom: { value: new THREE.Vector4() }, uSide: { value: sunSide }, uWide: { value: phone ? 1 : 1.75 } },
        vertexShader: /* glsl */ `
${PAINT}
${BENT}
attribute vec4 aOwn, aGround; attribute vec3 aInk; uniform float uT, uSide, uWide; uniform vec4 uFrom;
varying vec3 vWorld, vNormal, vLocal, vA, vB; varying float vDist, vKind;
// Where one is, \`s\` seconds into its own flight. They fly in a great open ring round the way you go: in from behind over your shoulders and your
// head, on with you, smaller and smaller, turning slowly as one, and up into the light. The middle of it's left clear, for you and your rings.
vec3 along(float s) {
    float seed = aOwn.w, off = fract(seed * 13.7);
    float d = -10.0 + 13.0 * s + 0.75 * s * s;                      // how far ahead of you
    float a = 1.5708 + aOwn.y * 1.75 + uSide * 0.0085 * max(d, 0.0); // round the ring: overhead, and down to either side
    float r = 4.6 + (9.0 + 0.16 * max(d, 0.0)) * off * off + 0.035 * max(d, 0.0) + aOwn.z * 0.8;
    float stir = uStill > 0.5 ? 0.0 : 1.0, far = smoothstep(26.0, 150.0, d);
    vec2 p = vec2(cos(a) * r * uWide, sin(a) * r * 0.92 + 0.9);
    p.y += far * far * 17.0 + 0.05 * max(d, 0.0); p.x += uSide * far * 9.0;
    p += stir * vec2(sin(s * 1.3 + seed * 40.0), cos(s * 1.7 + seed * 23.0)) * 0.4;
    return vec3(uFrom.x + p.x, uFrom.y + p.y, uFrom.z - d);
}
void main() {
    float s = uT + 3.0 - aOwn.x * 6.0;
    vec3 at = along(s), ahead = along(s + 0.12), after = along(s + 0.45);
    vec3 f = normalize(ahead - at - vec3(0.0, 0.0, 0.9)); // and all of them go on with you
    vec3 turn = (after - ahead) / 0.33 - (ahead - at) / 0.12;
    float bank = clamp(-turn.x * 0.13, -1.1, 1.1) + 0.22 * sin(s * 2.1 + aOwn.w * 30.0) * (1.0 - uStill);
    vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f);
    u = normalize(u + vec3(0.0, 0.0, 0.42 + 1.5 * clamp((at.y - cameraPosition.y) / max(cameraPosition.z - at.z, 4.0), 0.0, 0.5))); // climbing, so their backs are turned to us: a folded dart edge on is only a line
    r = normalize(cross(f, u)); u = cross(r, f);
    float c = cos(bank), k = sin(bank); vec3 r2 = r * c - u * k, u2 = u * c + r * k;
    float size = (1.75 + 0.8 * fract(aOwn.w * 7.0)) * smoothstep(0.0, 0.5, s) * (1.0 + 0.012 * max(uFrom.z - at.z, 0.0));
    vec3 p = position; p.y += abs(p.x) * 0.12 * sin(uTime * 6.0 + aOwn.w * 50.0) * (1.0 - uStill);
    vec3 w = at + (r2 * p.x + u2 * p.y - f * p.z) * size;
    vNormal = r2 * normal.x + u2 * normal.y - f * normal.z; vWorld = w; vLocal = position; vA = aGround.rgb; vB = aInk; vKind = aGround.a;
    vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = s > 0.0 ? projectionMatrix * bent(mv) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying vec3 vWorld, vNormal, vLocal, vA, vB; varying float vDist, vKind;
${PAINT}
${PRINT}
${FOLDED}
void main() {
    vec3 v = normalize(cameraPosition - vWorld), n = normalize(vNormal); if (dot(n, v) < 0.0) n = -n;
    vec3 paper = mix(printOf(vKind, vLocal.xz, vA, vB), vA, smoothstep(20.0, 46.0, vDist));
    gl_FragColor = vec4(inAir(foldedOf(paper, vLocal, n, v, vDist), vWorld, vDist * 0.45), 1.0);
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -3.4;
    scene.add(mesh);
    let level = null;
    return {
        things: [mesh],
        rest() { level = null; },
        run(t, now, camera, plane, dt = 0) {
            material.uniforms.uT.value = t;
            if (!plane) return;
            // The ring's own middle goes with you, a good while behind: it's as big as the valley.
            const want = mix(plane.y, high * 0.5, 0.35);
            level = level === null || dt === 0 ? want : mix(level, want, 1 - Math.exp(-0.9 * dt));
            material.uniforms.uFrom.value.set(lay.path(now + 4), level, plane.z, high);
        },
    };
}

