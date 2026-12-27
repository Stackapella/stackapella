// Two things people made, and never the people (docs/fly-worlds-plan.md): balloons that go up together from a field, and a tall ship whose sails
// fall open from their yards. Simple shapes in the land's own light, one draw each.

import * as THREE from 'three';
import { heightsOf } from '../../flight-frame.js';
import { Shapes } from '../build.js';
import { HAND, OUT_OF_WORDS, OVER, PAINT, pigment, WASHED } from '../paint.js';

const SILKS = [[0xe4604e, 0xf9ebcf], [0xf1b63f, 0xe4604e], [0x3f8fae, 0xf6efdc], [0xe884a0, 0xfbe6d8], [0x5aa77f, 0xf7e08a], [0x7f74c2, 0xf6c9a2], [0xf0803c, 0xfbe9b8], [0xf6efdf, 0xd8566a]];

/** `launch`: a field of balloons that swell on the grass, let go and rise together, and burn to the beat at night. */
export function balloons(scene, U, { phone, roll, keep, lay, course, beat, BEAT, UNIT, taken, whole = false }) {
    const n = phone ? 26 : 40;
    const turned = new Shapes();
    turned.at(0, 0, 0).turned([[0.42, 1.2], [1.05, 1.95], [1.85, 3.05], [2.3, 4.2], [2.25, 5.2], [1.7, 6.2], [0.8, 6.8], [0, 6.95]], phone ? 10 : 14);
    turned.box(0.62, 0.5, 0.62);
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(turned.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(turned.normal, 3));
    const spot = [];
    const own = [];
    const a = [];
    const b = [];
    const top = heightsOf(course)(course.high);
    for (let i = 0; i < n; i++) {
        let at = beat + 7 + 33 * ((i + roll() * 0.8) / n);
        const side = i % 2 ? 1 : -1;
        const x = lay.path(at) + side * (9 + roll() ** 1.3 * (phone ? 13 : 34));
        while (lay.stone(x, at, 6)) at += 1; // out past whatever stands there
        taken(x, at, 2.4);
        const ground = Math.max(lay.height(x, at), lay.water(at) + 0.4);
        const size = 0.72 + roll() * 0.55;
        const rise = Math.max(5, top * (0.25 + roll() * 0.9) + 3 - ground);
        spot.push(x, ground, -at * BEAT, size);
        own.push(((at - beat - 7) / 33) * 3.4 + roll() * 1.6, rise, roll(), Math.floor(roll() * 3));
        const silk = SILKS[(i * 5 + Math.floor(roll() * 3)) % SILKS.length].map(pigment);
        a.push(silk[0].r, silk[0].g, silk[0].b);
        b.push(silk[1].r, silk[1].g, silk[1].b);
    }
    for (const [name, data, size] of [['aSpot', spot, 4], ['aOwn', own, 4], ['aSilk', a, 3], ['aTrim', b, 3]]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), size));
    geometry.instanceCount = n;
    const material = keep(new THREE.ShaderMaterial({
        ...(whole ? { ...OVER, depthWrite: true, blendSrcAlpha: THREE.OneFactor } : {}), // there on the sheet as far as it's there, so its line of ink comes and goes with it
        side: THREE.DoubleSide,
        uniforms: { ...U, uT: { value: -1 }, uBeat: { value: 0 }, uAside: { value: 0 } },
        vertexShader: /* glsl */ `
${PAINT}${OUT_OF_WORDS}
attribute vec4 aSpot, aOwn; attribute vec3 aSilk, aTrim; uniform float uT, uAside; varying float vThere; varying vec3 vWorld, vNormal, vSilk, vTrim, vAt; varying vec4 vOwn; varying float vDist, vFull;
void main() {
    float t = uT - aOwn.x;
    // It lies along the grass, fills, stands up, and goes.
    float full = smoothstep(-2.6, 0.2, t); vFull = full;
    float up = max(t - 0.2, 0.0); up = aOwn.y * (1.0 - exp(-up * up * 0.05 - up * 0.12));
    vec3 p = position * aSpot.w; vec3 n = normal;
    p.xz *= mix(0.25, 1.0, full); p.y *= mix(0.35, 1.0, full);
    float lay2 = (1.0 - smoothstep(-1.4, 0.0, t)) * 1.35 * (aOwn.z > 0.5 ? 1.0 : -1.0);
    float c = cos(lay2), s = sin(lay2); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
    float turn = aOwn.z * 6.3 + (uStill > 0.5 ? 0.0 : uTime * 0.04); c = cos(turn); s = sin(turn);
    p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
    vec3 w = aSpot.xyz + p + vec3(modelMatrix[3].x, 0.0, modelMatrix[3].z); w.y += up;
    float air = smoothstep(0.0, 6.0, up) * (uStill > 0.5 ? 0.0 : 1.0);
    w.y += sin(uTime * 0.31 + aOwn.z * 20.0) * 0.9 * air; w.x += sin(uTime * 0.17 + aOwn.z * 30.0) * 1.4 * air;
    if (uAside > 0.001) {
        // While the singer's own stars are read, none hangs in front of them: those in the middle sink until they're under the tune.
        vec4 crown = projectionMatrix * viewMatrix * vec4(aSpot.xyz + vec3(modelMatrix[3].x, up + 8.0 * aSpot.w, modelMatrix[3].z), 1.0);
        float most = mix(-0.08, 1.6, smoothstep(0.74, 0.96, abs(crown.x / max(crown.w, 0.1))));
        w.y -= uAside * max(crown.y / max(crown.w, 0.1) - most, 0.0) * crown.w / projectionMatrix[1][1];
    }
    vec4 middle = projectionMatrix * viewMatrix * vec4(aSpot.xyz + vec3(modelMatrix[3].x, up + 3.6 * aSpot.w, modelMatrix[3].z), 1.0);
    w.y += pastWords(middle, 3.4 * aSpot.w) * smoothstep(0.5, 4.0, up) * middle.w / projectionMatrix[1][1]; // in the air, never behind the words
    vThere = 1.0;
    ${whole ? `// One that rises from under the words to over them goes out like a wash on the one side and comes again on the other: it's never behind them, not even on its way past.
    middle = projectionMatrix * viewMatrix * vec4(w + vec3(0.0, 3.6 * aSpot.w - p.y, 0.0) - vec3(p.x, 0.0, p.z), 1.0);
    if (uBand.w > 0.002 && middle.w > 0.1) {
        vec2 at = middle.xy / middle.w, big = 3.4 * aSpot.w / middle.w * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        float gap = abs(at.y - (uBand.y + uBand.z) * 0.5) / ((uBand.z - uBand.y) * 0.5 + big.y);
        vThere = 1.0 - uBand.w * smoothstep(uBand.x - 0.05, uBand.x + 0.05, at.x + big.x) * (1.0 - smoothstep(0.7, 0.96, gap));
    }` : ''}
    vWorld = w; vNormal = n; vSilk = aSilk; vTrim = aTrim; vAt = position; vOwn = aOwn;
    vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z;
    gl_Position = full > 0.01 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform float uBeat; uniform vec3 uRim; varying float vThere; varying vec3 vWorld, vNormal, vSilk, vTrim, vAt; varying vec4 vOwn; varying float vDist, vFull;
${PAINT}
${HAND}
void main() {
    vec3 n = normalize(vNormal); vec3 v = normalize(cameraPosition - vWorld); if (dot(n, v) < 0.0) n = -n;
    float a = atan(vAt.x, vAt.z) / 6.28318 + 0.5; float h = (vAt.y - 1.2) / 5.75;
    // Gores, bands or a zigzag, by its own number.
    float mark = vOwn.w < 0.5 ? step(0.5, fract(a * 6.0)) : vOwn.w < 1.5 ? step(0.5, fract(h * 2.6 + 0.1)) : step(0.5, fract(h * 2.2 + abs(fract(a * 8.0) - 0.5) * 0.7));
    vec3 silk = mix(vSilk, vTrim, mark); bool basket = vAt.y < 1.1;
    if (basket) silk = vec3(0.62, 0.43, 0.3);
    vec4 m = nz(vAt.xy * 0.13 + vAt.z * 0.07 + vOwn.z), f = nz(vAt.xy * 0.4 + vOwn.z);
    ${whole ? 'if (vThere < 0.02) discard;' : ''}
    float seam = basket ? 0.0 : smoothstep(0.44, 0.5, abs(fract(a * 12.0) - 0.5)) * 0.14;
    float tone = smoothstep(-0.1, 0.65, dot(n, uLight) + (m.r - 0.5) * 0.3);
    vec3 c = laidOn(silk, silk * vec3(0.76, 0.71, 0.9), tone, m.g * 0.6 + f.r * 0.4, smoothstep(0.55, 0.75, m.b)) * (1.0 - seam);
    c = pooled(touched(c, tone, vec4(m.g, f.g, f.b, m.a)), 0.55 * smoothstep(0.45, 0.15, abs(dot(n, v))) * (1.0 - uNight));
    float back = pow(max(dot(-v, uLight), 0.0), 2.0);
    c += silk * uLightColor * back * 0.35 * (basket ? 0.0 : 1.0); // the light comes through
    c += uRim * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.4;
    // By night each burns in turn, on the beat.
    float dark = clamp(uNight * 1.1 + uDusk * 0.35, 0.0, 1.0);
    float burn = 0.24 + 0.76 * (uStill > 0.5 ? 0.6 : pow(0.5 + 0.5 * cos(6.28318 * (uBeat * 0.25 - floor(vOwn.z * 4.0) * 0.25)), 3.0));
    vec3 glow = (silk * vec3(1.5, 1.08, 0.66) + vec3(0.22, 0.1, 0.02)) * (1.12 - 0.72 * smoothstep(0.0, 0.95, h));
    if (!basket) c = mix(mix(c, c * 0.62, dark), glow, dark * burn);
    gl_FragColor = vec4(inAir(c, vWorld, vDist * (1.0 - 0.45 * dark)), ${whole ? 'vThere' : '1.0'});
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -3.5;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, u: material.uniforms };
}

/** A square-rigged ship, her sails furled till the note comes, then falling open one after another from the top down and filling. */
export function tallShip(scene, U, { keep }) {
    const s = new Shapes().at(0, 0, 0);
    const own = []; // for each point: which sail it is (0 none), across it, down it, when it opens
    const plain = () => { while (own.length / 5 < s.position.length / 3) own.push(0, 0, 0, 0, 0); };
    // The hull, in stations from stern to bow.
    const HULL = [[-9.2, 1.5, 3.6, 1.0], [-8.4, 1.9, 3.3, 0.4], [-6, 2.25, 2.7, 0], [-2, 2.4, 2.2, -0.1], [3, 2.3, 2.2, 0], [6.5, 1.7, 2.7, 0.2], [8.8, 0.7, 3.2, 0.9], [10, 0.08, 3.6, 1.6]];
    const RIBS = [[0, 0], [0.62, 0.12], [0.94, 0.5], [1, 0.78], [0.96, 1]];
    const at = (k, r, side) => { const [z, wide, deck, keel] = HULL[k]; const [o, u] = RIBS[r]; return [side * wide * o, keel + (deck - keel) * u, z]; };
    for (let k = 0; k < HULL.length - 1; k++) for (const side of [-1, 1]) for (let r = 0; r < RIBS.length - 1; r++) {
        s.dress(r === 3 ? 0xe9d7ae : r === 0 ? 0x7d3f33 : 0x4a3a38);
        const q = [at(k, r, side), at(k + 1, r, side), at(k + 1, r + 1, side), at(k, r + 1, side)];
        s.face(side > 0 ? q.reverse() : q);
    }
    for (let k = 0; k < HULL.length - 1; k++) s.dress(0xc39a6b).face([at(k, 4, -1), at(k + 1, 4, -1), at(k + 1, 4, 1), at(k, 4, 1)]);
    s.dress(0x5d4238).face([at(0, 0, -1), at(0, 4, -1), at(0, 4, 1), at(0, 0, 1)]);
    s.dress(0xb98657).box(2.4, 0.9, 2.6, { y: 3.1, z: -7.4 });
    // Her masts, and the long spar at her bow.
    const spar = (a, b, w) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d); const u = Math.abs(d[1]) > 0.8 * l ? [w, 0, 0] : [0, w, 0]; const v = Math.abs(d[2]) > 0.8 * l ? [w, 0, 0] : [0, 0, w]; for (const o of [u, v]) s.face([[a[0] - o[0], a[1] - o[1], a[2] - o[2]], [a[0] + o[0], a[1] + o[1], a[2] + o[2]], [b[0] + o[0] * 0.5, b[1] + o[1] * 0.5, b[2] + o[2] * 0.5], [b[0] - o[0] * 0.5, b[1] - o[1] * 0.5, b[2] - o[2] * 0.5]]); };
    s.dress(0x6d4f3e);
    const MASTS = [[-5.4, 17, 0.8], [0, 21.5, 1], [5.4, 18.5, 0.92]];
    for (const [z, top] of MASTS) spar([0, 2, z], [0, top, z], 0.17);
    spar([0, 3.4, 8.6], [0, 6.2, 15.2], 0.15);
    // Stays: a few lines, hardly there.
    s.dress(0x8a6f5e);
    for (const [a, b] of [[[0, 18.4, 5.4], [0, 6.1, 15]], [[0, 21.2, 0], [0, 12, 5.4]], [[0, 13, 5.4], [0, 5, 12.6]], [[0, 16.6, -5.4], [0, 11, 0]]]) spar(a, b, 0.028);
    plain();
    let order = 0;
    for (const [z, top, k] of MASTS) {
        const feet = [4.0, 8.9, 13.2, 16.6].map((y) => 2 + (y - 2) * (top / 21.5));
        const wides = [5.2, 4.6, 3.6, 2.5].map((w) => w * k);
        for (let i = 3; i >= 0; i--) {
            const yard = (feet[i + 1] ?? top - 0.7) - 0.25;
            const foot = feet[i] + 0.2;
            const wide = wides[i];
            s.dress(0x6d4f3e);
            spar([-wide * 1.06, yard, z + 0.24], [wide * 1.06, yard, z + 0.24], 0.1);
            plain();
            // Its canvas, a net the wind fills.
            s.dress(i === 1 && k === 1 ? 0xf7efdc : 0xfaf3e2);
            const N = 5;
            const M = 3;
            const low = wide * 1.12;
            const when = (3 - i) * 0.34 + order * 0.16;
            for (let r = 0; r < M; r++) for (let c = 0; c < N; c++) {
                const p = (cc, rr) => { const v = rr / M; const u = (cc / N) * 2 - 1; return [u * (wide + (low - wide) * v), yard - 0.08 - (yard - foot) * v, z + 0.3]; };
                const quad = [p(c, r + 1), p(c + 1, r + 1), p(c + 1, r), p(c, r)];
                s.face(quad);
                for (const j of [0, 1, 2, 0, 2, 3]) { const cc = c + (j === 1 || j === 2 ? 1 : 0); const rr = r + (j < 2 ? 1 : 0); own.push(1, (cc / N) * 2 - 1, rr / M, when, yard); }
            }
        }
        order += 1;
    }
    const geometry = keep(s.geometry());
    const pick = (from, size) => new THREE.Float32BufferAttribute(own.flatMap((v, i) => (i % 5 >= from && i % 5 < from + size ? [v] : [])), size);
    geometry.setAttribute('aSail', pick(0, 4));
    geometry.setAttribute('aYard', pick(4, 1));
    const shared = { ...U, uT: { value: -1 }, uLevel: { value: 0 }, uIn: { value: 1 } };
    const make = (mirrored) => {
        const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
            side: THREE.DoubleSide, uniforms: { ...shared, uMirror: { value: mirrored ? 1 : 0 } },
            ...(mirrored ? { ...OVER, depthTest: false } : {}),
            vertexShader: /* glsl */ `
${PAINT}
attribute vec3 aColor; attribute vec4 aSail; attribute float aYard; uniform float uT, uMirror, uLevel; varying vec3 vWorld, vNormal, vColor; varying float vDist, vSail, vDown;
void main() {
    vec3 p = position, n = normal; vSail = aSail.x; vDown = aSail.z;
    if (aSail.x > 0.5) {
        float k = clamp((uT - aSail.w) / 1.25, 0.0, 1.0); float f = 1.0 - pow(1.0 - k, 3.0) * cos(k * 5.0); // it drops, checks, and fills
        float t = uStill > 0.5 ? 0.0 : uTime;
        p.y = aYard - (aYard - p.y) * mix(0.07, 1.0, f);
        float belly = cos(aSail.y * 1.45) * sin(3.14159 * (0.1 + 0.78 * aSail.z));
        p.z += belly * (0.95 + 0.18 * sin(t * 1.1 + aYard)) * f * 1.35;
        p.x *= 1.0 - 0.07 * belly * f;
        n = normalize(vec3(aSail.y * 0.75 * f, 0.45 * (aSail.z - 0.35) * f, 1.0));
    }
    vec4 w = modelMatrix * vec4(p, 1.0); if (uMirror > 0.5) { w.y = 2.0 * uLevel - w.y; w.x += sin(w.y * 1.9 + uTime * 1.2) * 0.2; }
    vWorld = w.xyz; vNormal = normalize(mat3(modelMatrix) * n); vColor = aColor; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv;
}`,
            fragmentShader: /* glsl */ `
uniform float uMirror, uLevel, uIn; uniform vec3 uRim; varying vec3 vWorld, vNormal, vColor; varying float vDist, vSail, vDown;
${PAINT}
${HAND}
void main() {
    ${WASHED.replaceAll('uIn', 'min(1.0, uIn * 1.8)')}
    vec3 n = normalize(vNormal), v = normalize(cameraPosition - vWorld); if (dot(n, v) < 0.0) n = -n;
    vec4 m = nz(vWorld.xy * 0.12 + vWorld.z * 0.05);
    float d = dot(n, uLight) + (m.r - 0.5) * 0.3; float tone = smoothstep(0.0, 0.55, d);
    vec3 c = touched(laidOn(vColor, vColor * vec3(0.67, 0.64, 0.83), tone, m.g, smoothstep(0.55, 0.75, m.b)), tone, m.grba);
    if (vSail > 0.5) {
        // Evening light standing in her canvas.
        float back = pow(max(dot(-v, uLight), 0.0), 1.5);
        c += vColor * uGlow * (0.16 + 0.42 * back) * (1.0 - uNight) * (0.4 + 0.6 * uDusk) * (1.0 - 0.45 * vDown);
        c *= 1.0 - 0.1 * smoothstep(0.42, 0.5, abs(fract(vWorld.x * 0.55) - 0.5));
    }
    c += uRim * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.4;
    // By night her lanterns light the canvas from the deck up.
    float up = vWorld.y - uLevel;
    c += vColor * vec3(0.1, 0.12, 0.17) * uNight;
    c += vColor * vec3(1.0, 0.6, 0.26) * uNight * (vSail > 0.5 ? 0.62 : 0.3) * exp(-max(up - 3.0, 0.0) * 0.13) * (0.8 + 0.4 * m.r);
    float a = 1.0;
    if (uMirror > 0.5) { a = 0.5 * smoothstep(0.34, 0.6, nz(vec2(vWorld.x * 0.05, vWorld.y * 0.34 + uTime * 0.05)).g + 0.12) * exp(-abs(vWorld.y - cameraPosition.y) * 0.004); c *= 0.8; }
    // Going, she's the haze's own color before there's less of her; coming, the same the other way.
    gl_FragColor = vec4(mix(airAt(vWorld.xz - cameraPosition.xz), inAir(c, vWorld, vDist), smoothstep(0.0, 1.0, uIn)), a);
}`,
        })));
        mesh.frustumCulled = false;
        mesh.renderOrder = mirrored ? -4.9 : -3.5;
        mesh.visible = false;
        scene.add(mesh);
        return mesh;
    };
    return { mesh: make(false), image: make(true), u: shared };
}
