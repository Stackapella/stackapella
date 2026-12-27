// The whale of mist (rare-guests.js), once in a hundred flights: the river's own mist draws itself together, and is a whale, and swims up out of the
// valley over you. It's cloud, painted as cloud is: the sky's light along its back, the evening under it, and no edge anywhere that isn't running. The
// whale of stars (rare-sky-deep.js) is its cousin. Its outline is our own, after looking at humpbacks in NOAA's photographs, which are nobody's property.

import * as THREE from 'three';
import { SMOKE } from '../life/spray.js';
import { OVER, PAINT } from '../paint.js';
import { clamp, ease, halfWide, inPicture, mix, put } from './rare-guests-kit.js';
import { curve, plate, sheet, stroke } from './rare-guests-plate.js';

const BOX = [-0.68, -0.31, 0.56, 0.31];
// Nose to tail about 1, facing right, laid straight: it's bent as it's drawn. The long flat head, the low fin far down the back with its knuckles after it, the deep throat.
const BODY = [
    [0.500, -0.018], [0.486, 0.006], [0.455, 0.019], [0.405, 0.032], [0.350, 0.044], [0.322, 0.056], [0.300, 0.056], [0.262, 0.063], [0.190, 0.079], [0.100, 0.091], [0.010, 0.096], [-0.050, 0.094],
    [-0.088, 0.106], [-0.124, 0.121, 1], [-0.124, 0.101], [-0.142, 0.084], [-0.170, 0.078], [-0.196, 0.068], [-0.226, 0.062], [-0.250, 0.052], [-0.290, 0.043], [-0.330, 0.031], [-0.372, 0.023], [-0.412, 0.018],
    [-0.418, -0.013], [-0.372, -0.021], [-0.310, -0.034], [-0.240, -0.052], [-0.160, -0.077], [-0.070, -0.101], [0.020, -0.117], [0.110, -0.124], [0.200, -0.121], [0.290, -0.107], [0.370, -0.086], [0.435, -0.063], [0.480, -0.041],
];
const FLUKES = [
    [[-0.380, -0.018], [-0.420, -0.026], [-0.462, -0.052], [-0.506, -0.090], [-0.552, -0.122], [-0.602, -0.138, 1], [-0.592, -0.104], [-0.578, -0.070], [-0.560, -0.036], [-0.520, -0.004, 1], [-0.470, 0.010], [-0.420, 0.016]],
    [[-0.384, 0.020], [-0.424, 0.026], [-0.466, 0.052], [-0.512, 0.090], [-0.560, 0.118], [-0.616, 0.130, 1], [-0.606, 0.094], [-0.590, 0.060], [-0.564, 0.028], [-0.520, -0.002, 1], [-0.470, -0.010], [-0.420, -0.012]],
];
// Its near arm, from the shoulder out along x: a third of its length, knuckled in front. It hangs from `SHOULDER`.
const ARM = [[-0.02, 0.026], [0.030, 0.036], [0.066, 0.043], [0.092, 0.038], [0.122, 0.043], [0.150, 0.037], [0.180, 0.040], [0.208, 0.032], [0.236, 0.033], [0.264, 0.023], [0.292, 0.018], [0.318, 0.002], [0.314, -0.010], [0.280, -0.017], [0.210, -0.027], [0.130, -0.034], [0.050, -0.034], [-0.02, -0.026]];
export const SHOULDER = [0.215, -0.064];

/** Its plate: where its body is (r), where its arm is, at rest in the middle of the plate (g), how thick it is (b), and the small washes over it (a, a half where there's none). */
export const mistPlate = (wide, high) => { const on = plate(wide, high, BOX); return { on, draw: () => washes(on) }; };
function* washes(on) {
    const body = yield* on.inside(curve(BODY), ...FLUKES.map((one) => curve(one)));
    const arm = yield* on.run(yield* on.inside(curve(ARM)), 0.006);
    const thick = yield* on.run(body, 0.07);
    // The mouth runs back from the nose and turns down before the eye; the lid over it is a breath of light, and the eye only a soft dark.
    const mouth = yield* on.run(yield* on.inside(stroke([[0.494, -0.022, 0.004], [0.44, -0.028, 0.006], [0.385, -0.027, 0.007], [0.335, -0.036, 0.008], [0.306, -0.058, 0.004]])), 0.007);
    const eye = yield* on.run(yield* on.inside(stroke([[0.302, -0.034, 0.006], [0.290, -0.032, 0.014], [0.277, -0.037, 0.006]])), 0.006);
    const lid = yield* on.run(yield* on.inside(stroke([[0.312, -0.026, 0.003], [0.290, -0.018, 0.008], [0.266, -0.027, 0.003]])), 0.007);
    // The long pleats of its throat, chin to belly, closing as they go.
    const pleats = yield* on.run(yield* on.inside(...Array.from({ length: 9 }, (_, i) => { const k = i / 8; return stroke([[0.45 - 0.03 * k, -0.048 - 0.014 * k, 0.001], [0.34, -0.060 - 0.030 * k, 0.0042], [0.20, -0.066 - 0.047 * k, 0.0050], [0.06, -0.066 - 0.046 * k, 0.0040], [-0.08 + 0.05 * k, -0.058 - 0.038 * k, 0.001]]); })), 0.004);
    const marks = yield* on.each((i) => 0.5 - 0.42 * Math.max(0.75 * mouth[i], eye[i]) + 0.30 * lid[i] + 0.34 * pleats[i]);
    return [yield* on.run(body, 0.010), arm, thick, marks];
}

/** It gathers beyond the land on the side away from the sun, draws slowly into the picture as it rises, breathes once, and thins away to air as it goes on with you. */
export function mistwhale({ scene, U, keep, later, phone, still, roll, lay, beat, BEAT, high, sunSide, air, lead, lasts, whole }) {
    const side = -sunSide || 1;
    const u = { ...U, uPlate: { value: sheet({ keep, later }, mistPlate(...(phone ? [640, 320] : [896, 448]))) }, uIn: { value: 0 }, uSwim: { value: 0 }, uArm: { value: new THREE.Vector2(-2.3, 0) }, uFace: { value: side }, uFrom: { value: new THREE.Vector2(0.4, 0.9) }, uOwnBend: { value: 0 } };
    const material = keep(new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide, uniforms: u,
        vertexShader: 'varying vec2 vQ; varying vec3 vWorld; varying float vDist; void main() { vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv; }',
        fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vWorld; varying float vDist; uniform sampler2D uPlate; uniform float uIn, uOwnBend, uSwim; uniform vec2 uArm, uFrom;
${PAINT}
const vec4 BOX = vec4(${BOX.map((x) => x.toFixed(3)).join(', ')});
vec4 on(vec2 q) { vec2 p = (q - BOX.xy) / (BOX.zw - BOX.xy); return texture2D(uPlate, p) * step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0) + vec4(0.0, 0.0, 0.0, 0.0); }
// Back from where it's seen to where it is on the plate, laid straight: round the arc it swims on, and off the beat that runs down to its tail.
vec2 straight(vec2 q) {
    float k = uOwnBend, r = 1.0 / k; vec2 d = q - vec2(0.12, -r); float a = atan(d.x, d.y);
    vec2 p = vec2(0.12 + a * r, length(d) - r);
    float back = clamp((0.16 - p.x) / 0.76, 0.0, 1.0);
    p.y -= 0.085 * back * back * sin(uSwim + p.x * 2.6);
    return p;
}
void main() {
    vec2 q = straight(vQ);
    float t = uStill > 0.5 ? 0.0 : uTime;
    // It's cloud: heaps that roll slowly back along it, loose under the belly and looser toward the tail.
    vec4 slow = nz(q * vec2(0.9, 1.3) + vec2(t * 0.010, 0.0)), heap = nz(q * vec2(2.3, 3.1) + vec2(t * 0.017, 0.3)), fine = nz(q * vec2(5.5, 8.0) + vec2(t * 0.022, 0.6));
    float tail = smoothstep(0.10, -0.55, q.x), under = smoothstep(0.03, -0.14, q.y);
    float loose = 0.35 + 0.65 * max(tail, under * 0.9);
    vec2 w = q + ((slow.rg - 0.5) * 0.030 + (heap.gr - 0.5) * 0.022 + (fine.rg - 0.5) * 0.008) * loose;
    vec4 p = on(w), soft = on(w + vec2(0.0, 0.004));
    float edge = p.r + (heap.b - 0.5) * 0.34 * loose + (fine.g - 0.5) * 0.30 * loose;
    float body = smoothstep(0.30 - 0.12 * loose, 0.70 + 0.22 * loose, edge);
    // What comes off it, and hangs in the air it has gone through.
    float shed = 0.0;
    for (int i = 1; i < 4; i++) { float k = float(i); vec2 at = q + vec2(0.060 * k, 0.030 * k * (0.4 + under)) + (nz(q * vec2(1.6, 4.5) + vec2(t * 0.02 + k * 0.31, k * 0.17)).rg - 0.5) * 0.075 * k; shed = max(shed, on(at).b * (1.0 - 0.27 * k) * smoothstep(0.36, 0.72, nz(q * vec2(1.3, 6.0) + vec2(t * 0.013, k * 0.4)).g)); }
    shed *= 0.5 * max(tail, under);
    // Its near arm, slowly down and slowly up, over its side.
    vec2 e = w - vec2(${SHOULDER.map((x) => x.toFixed(3)).join(', ')}); float ca = cos(uArm.x), sa = sin(uArm.x); vec2 f = vec2(ca * e.x + sa * e.y, -sa * e.x + ca * e.y); f.y += uArm.y * f.x * f.x;
    f.y = -f.y; float limb = smoothstep(0.25, 0.80, on(f).g + (fine.r - 0.5) * 0.35 * smoothstep(0.0, 0.3, f.x)) * smoothstep(-0.02, 0.05, f.x);
    vec2 g = f + vec2(0.0, 0.028); float beneath = smoothstep(0.1, 0.9, on(g + vec2(0.0, 0.012)).g) * smoothstep(0.0, 0.08, f.x) * (1.0 - limb); // and the shade it throws there
    // Which way it faces the light: up is the sky's side, and round it goes to the belly's shade.
    float h = 0.016; vec2 lean = vec2(on(w + vec2(h, 0.0)).b - on(w - vec2(h, 0.0)).b, on(w + vec2(0.0, h)).b - on(w - vec2(0.0, h)).b);
    float light = dot(-lean, uFrom) * 3.4 + (heap.r - 0.5) * 0.55 + (slow.g - 0.5) * 0.42 + 0.55 * smoothstep(-0.36, -0.52, q.x);
    vec3 day = mix(uCloudLit, vec3(1.0, 0.985, 0.95), 0.45 * (1.0 - uNight)) + uGlow * 0.10 * uDusk * (1.0 - uNight), mid = mix(uCloudShade, uCloudLit, 0.52), deep = uCloudShade * vec3(0.80, 0.82, 0.95);
    vec3 moon = vec3(0.80, 0.88, 1.0); day = mix(day, moon, 0.80 * uNight); mid = mix(mid, vec3(0.44, 0.54, 0.86), 0.62 * uNight); deep = mix(deep, vec3(0.20, 0.27, 0.60), 0.60 * uNight);
    // Three washes, each running into the last.
    vec3 c = mix(deep, mid, smoothstep(-0.42, 0.10, light)); c = mix(c, day, smoothstep(0.02, 0.62, light));
    c = mix(c, mix(mid, day, 0.45), (1.0 - body) * 0.85);
    float mark = (p.a - 0.5) * 2.0 * body; c = mix(c, deep * 0.72, clamp(-mark, 0.0, 1.0)); c = mix(c, day, clamp(mark, 0.0, 1.0) * 0.62);
    c = mix(c, deep, beneath * 0.55 * body);
    vec3 pale = mix(mid, day, smoothstep(-0.02, 0.03, f.y + (heap.g - 0.5) * 0.02) * 0.75 + 0.2 * smoothstep(0.05, 0.3, f.x)); c = mix(c, pale, limb);
    // The sky's light lies along its back, and comes a little way through where it's thin.
    float rim = smoothstep(0.10, 0.55, p.r) * (1.0 - smoothstep(0.10, 0.34, p.b)) * smoothstep(0.0, 0.10, dot(-lean, uFrom)); c = mix(c, mix(vec3(1.0, 0.97, 0.88), vec3(0.93, 0.97, 1.0), uNight), rim * 0.8);
    float a = max(max(body * mix(0.93, 0.60, tail * 0.8 + 0.35 * under * (1.0 - tail)), limb * 0.93), shed * (1.0 - body));
    // It draws together out of the mist, its middle first.
    float come = smoothstep(0.0, 0.42, uIn * 1.42 - 0.42 * (1.0 - p.b) - 0.45 * heap.r * (1.0 - uIn) - 0.25 * tail * (1.0 - uIn));
    a *= come; if (a < 0.006) discard;
    gl_FragColor = vec4(inAir(c, vWorld, vDist * 0.30), a);
}`,
    }));
    const mesh = put(scene, keep(new THREE.PlaneGeometry(1.5, 0.9, 1, 1)), material, -3.6); // over its song's own far place, as it's nearer
    const long = phone ? 27 : 38;
    const water = lay.water(beat + 6);
    const [at, to_] = [new THREE.Vector3(), new THREE.Vector3()];
    let puffs = 0;
    return {
        things: [mesh],
        rest() { puffs = 0; mesh.visible = false; },
        run(t, now, camera) {
            mesh.visible = true;
            const time = still ? 0 : U.uTime.value;
            const k = clamp((t + lead) / (lead + lasts));
            u.uIn.value = still ? 1 : ease((t + lead) / 3.4) * (1 - ease((t - lasts + 2.6) / 2.6));
            const far = phone ? mix(80, 68, k) : 72;
            const b = now + (far - 12) / BEAT;
            const wide = halfWide(phone, far);
            const slow = ease(k * 1.15) * 0.6 + 0.4 * k;
            const x = lay.path(now + 12 / BEAT) + side * mix(wide * 1.2, wide * (phone ? 0.42 : 0.4), slow);
            const y = Math.max(water, 0) + mix(-1, high * 0.4 + 16, ease(k * 1.8)) + 0.5 * Math.sin(time * 0.6);
            let size = long;
            const pitch = mix(0.55, whole ? 0.13 : 0.20, ease(k * 1.1)) + 0.03 * Math.sin(time * 0.5);
            mesh.position.set(x, y, -b * BEAT);
            if (whole && camera) {
                // All of it in the picture, over the rings, and to the right of where they come from.
                const tall = camera.aspect < 1;
                mesh.position.lerpVectors(inPicture(camera, tall ? 0.36 : side * 0.62, tall ? 0.62 : 0.12, far, at), inPicture(camera, tall ? 0.10 : side < 0 ? -0.46 : 0.34, tall ? 0.755 : 0.70, far, to_), slow);
                size = tall ? (halfWide(true, far) * 2 * 0.70) / 1.02 : 33;
            }
            if (camera) mesh.rotation.y = Math.atan2(camera.position.x - x, camera.position.z + b * BEAT) * 0.8;
            mesh.rotation.z = -side * pitch;
            mesh.scale.set(-side * size, size, 1); // it goes in from the side it came by
            u.uFrom.value.set(-0.30 * side * -sunSide, 0.95);
            u.uOwnBend.value = 0.62 + 0.22 * Math.sin(time * 0.55);
            u.uSwim.value = still ? 0.6 : time * 1.15;
            u.uArm.value.set(-2.42 + 0.20 * Math.sin(time * 0.62), 0.9 + 0.5 * Math.sin(time * 0.62 + 0.9));
            // It breathes once, on your note: up, and over, and gone.
            while (!still && puffs < 24 && t > puffs * 0.035 && t < 2) {
                puffs += 1;
                const [ex, ey] = [0.31 * size, 0.045 * size];
                const from = [mesh.position.x - side * (ex * Math.cos(pitch) - ey * Math.sin(pitch)), mesh.position.y + ex * Math.sin(pitch) + ey * Math.cos(pitch), mesh.position.z];
                air.throw(SMOKE, from, [(roll() - 0.5) * 2.4 + side * 1.2, 6 + 5 * roll(), (roll() - 0.5) * 2], 2.2 + 1.2 * roll(), 1.0, 3 + 2 * roll(), -0.3, 0.95);
            }
        },
    };
}
