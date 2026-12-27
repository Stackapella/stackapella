// Bows (rare-sky.js says when and how rare): two at once over the valley after a shower, with a foot that comes down on the land ahead and walks away as you come,
// and by night the moon's own, all but white. They stand in the rain itself, a little way off, so the hills are seen through them.

import * as THREE from 'three';
import { sunBehind } from '../light.js';
import { OVER, PAINT, pigment } from '../paint.js';
import { answer, between, ease, lent, moonless, sheet, wholly } from './rare-sky-paint.js';

const FAR = 118; // units off: nearer land stands in front of it

const BOW = /* glsl */ `
uniform float uGrown, uSide, uPale, uSecond; uniform vec4 uArc; // its middle, its size, how broad
// The colors in their order, each run into the next as wet washes do: 0 within, violet; 1 without, red.
vec3 hues(float k) {
    vec3 c = mix(vec3(0.52, 0.36, 0.80), vec3(0.26, 0.54, 0.90), smoothstep(0.05, 0.28, k));
    c = mix(c, vec3(0.36, 0.78, 0.52), smoothstep(0.26, 0.46, k));
    c = mix(c, vec3(0.99, 0.88, 0.36), smoothstep(0.44, 0.63, k));
    c = mix(c, vec3(0.99, 0.60, 0.26), smoothstep(0.62, 0.77, k));
    return mix(c, vec3(0.92, 0.28, 0.32), smoothstep(0.76, 0.94, k));
}
vec4 bowAt(vec2 at) {
    vec2 p = vec2(at.x * uSide, at.y) - uArc.xy;
    vec4 n = nz(at * 1.4 + 0.2), f = nz(at * 5.2 + 0.45);
    float r = length(p) + (n.r - 0.5) * 0.006;
    float turn = atan(p.y, -p.x); // 0 at the level of its middle on the near side, going up
    float grown = smoothstep(0.0, 0.25, uGrown * 3.7 - turn - 0.3 * (n.g - 0.5) + 0.05);
    float k = (r - uArc.z) / uArc.w + 0.5;
    float band = smoothstep(-0.06, 0.16, k) * (1.0 - smoothstep(0.90, 1.05, k));
    // More water here and less there, and the grain of the paper through it.
    float lay = (0.66 + 0.5 * n.g) * (0.9 + 0.2 * f.b);
    vec3 c = hues(clamp(k, 0.0, 1.0)); float a = band * 0.60 * lay;
    // Within it a fringe or two more, rose and green, and the light it gathers.
    float inner = (uArc.z - 0.5 * uArc.w - r) / uArc.w;
    float fringe = exp(-pow((inner - 0.20) * 7.0, 2.0)) * 0.24 + exp(-pow((inner - 0.50) * 8.0, 2.0)) * 0.13;
    vec3 c2 = mix(vec3(0.90, 0.56, 0.78), vec3(0.50, 0.82, 0.72), smoothstep(0.24, 0.42, inner));
    c = mix(c, c2, fringe / (a + fringe + 0.001)); a = max(a, fringe * lay);
    float inside = smoothstep(0.02, -0.03, r - uArc.z + 0.5 * uArc.w) * exp((r - uArc.z) * 5.5) * 0.17;
    c = mix(c, vec3(1.0, 0.985, 0.94), inside / (a + inside + 0.001)); a = max(a, inside);
    // The second, half as strong, twice as soft, its colors turned about; and between them the sky a tone darker.
    float R2 = uArc.z * 1.27, k2 = (R2 - r) / (uArc.w * 1.5) + 0.5;
    float band2 = smoothstep(-0.05, 0.2, k2) * (1.0 - smoothstep(0.85, 1.05, k2));
    float a2 = band2 * 0.30 * uSecond * lay * smoothstep(0.2, 0.8, uGrown);
    c = mix(c, hues(clamp(k2, 0.0, 1.0)), a2 / (a + a2 + 0.001)); a = max(a, a2);
    float gap = smoothstep(uArc.z + 0.5 * uArc.w, uArc.z + 0.9 * uArc.w, r) * smoothstep(R2 - 0.6 * uArc.w, R2 - 1.1 * uArc.w, r) * 0.17 * uSecond * (1.0 - uPale);
    c = mix(c, uCloudShade * vec3(0.60, 0.64, 0.76), gap / (a + gap + 0.001)); a = max(a, gap);
    // By the moon the eye has hardly any color left: silver, with a breath of rose without and blue within.
    vec3 silver = mix(vec3(0.60, 0.74, 1.0), vec3(0.97, 0.96, 0.92), smoothstep(0.1, 0.5, k)); silver = mix(silver, vec3(1.0, 0.80, 0.70), smoothstep(0.62, 0.98, k));
    c = mix(c, mix(c, silver, 0.80), uPale);
    // Its foot is brightest, where the rain is lit against the land; and there it's lost in spray.
    float low = smoothstep(0.10, -0.04, at.y);
    a *= 1.0 + 0.45 * low;
    float spray = low * exp(-pow((r - uArc.z) / (uArc.w * 1.5), 2.0)) * smoothstep(0.3, 0.7, nz(vec2(at.x * 3.0, at.y * 4.0 - uTime * 0.01)).r) * 0.42 * step(p.x, 0.0);
    c = mix(c, mix(vec3(1.0, 0.98, 0.94), vec3(0.75, 0.83, 1.0), uPale), spray / (a + spray + 0.001) * 0.6); a = max(a, spray);
    a *= grown * (1.0 - smoothstep(0.70, 0.84, abs(at.x)));
    return vec4(c, min(a, 0.86));
}`;

/** One bow, painted twice: in the air a little way off, over the land behind it, and on a sheet of its own for the river to mirror. */
function bowOf(kit, own) {
    const { scene, U, keep } = kit;
    const shared = { uGrown: { value: 1 }, uArc: { value: new THREE.Vector4(0.44, -0.1, 0.38, 0.052) }, uSide: { value: 1 }, uPale: { value: 0 }, uSecond: { value: 1 }, ...own };
    const geometry = keep(new THREE.PlaneGeometry(1.7, 0.86, 24, 10).translate(0, 0.27, 0));
    const material = keep(new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide, uniforms: { ...U, uOn: { value: 0 }, ...shared },
        vertexShader: /* glsl */ `varying vec2 vAt; void main() { vAt = position.xy; vec3 way = normalize(vec3(sin(position.x), position.y, -cos(position.x))); gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + way * ${FAR.toFixed(1)}, 1.0); }`,
        fragmentShader: /* glsl */ `
varying vec2 vAt; uniform float uOn;
${PAINT}
${BOW}
void main() {
    vec4 c = bowAt(vAt);
    // It has no end: where it meets the ground it's only light in the grass.
    float ground = (uMistY - cameraPosition.y) / ${FAR.toFixed(1)};
    c.a *= uOn * smoothstep(ground - 0.004, ground + 0.05, vAt.y);
    if (c.a < 0.004) discard;
    gl_FragColor = c;
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 0.2; // over the land and its mist, under the clouds you pass, the rings and the plane
    scene.add(mesh);
    const half = kit.phone ? [0.36, 0.3] : [0.84, 0.36];
    const page = sheet(kit, { wide: kit.phone ? 384 : 896, high: kit.phone ? 320 : 384, half, uniforms: shared, glsl: `${BOW}\nvec4 paint(vec2 p) { vec4 c = bowAt(p + vec2(0.0, uHalf.y - 0.03)); return vec4(c.rgb * c.a, c.a); }` });
    let n = 0;
    return {
        mesh, u: shared,
        show(much) {
            material.uniforms.uOn.value = 1.05 * much;
            if (n++ % 3 === 0) page.wash();
            page.lay(0, half[1] - 0.03, 0.5 * much); // the sky has a little of it from the sheet as well
        },
    };
}

/** The shower has gone over and the sun is out under it: a bow and its echo, foot first, then all the way over. */
export function rainbows(kit) {
    const { U, sunSide } = kit;
    const { mesh, u, show } = bowOf(kit);
    u.uSide.value = -sunSide; // away from the sun
    const lit = { light: pigment(0xfff0c0), fill: pigment(0xb0a8f0) };
    let own = null;
    return lent(U, {
        things: [mesh],
        run(t, now, camera, plane, dt, on) {
            u.uGrown.value = ease((t + 3) / 3.6);
            // One great arch over the way ahead, higher and wider as you come, till you're under it.
            const near = 0.05 * between(-3, 4, t) + 0.16 * between(3.5, 8, t) ** 2;
            own ??= wholly(kit, camera, now, t, { from: -2, to: 6, half: 0.25, share: 0.56 }) ?? {};
            if (own.size) u.uArc.value.set(own.x * u.uSide.value, -0.02, 0.196 * own.size + 0.35 * near, 0.040); // both its feet in an upright picture
            else if (camera.aspect < 1) u.uArc.value.set(0.15, -0.075, 0.315 + near, 0.056);
            else u.uArc.value.set(0.03, -0.12, 0.40 + 0.8 * near, 0.056);
            answer(U, 0.6 * on * between(-2.6, 0.4, t) * (1 - between(4.6, 8, t)), lit);
            U.uRain.value = Math.max(U.uRain.value, on * between(-4, -1.6, t) * (1 - between(3.6, 7.6, t)) * 0.72);
            U.uRainAt.value = -sunSide * (0.2 + 0.006 * t);
            sunBehind(U, on * between(-4, -1.8, t) * (1 - between(5.5, 8, t)));
            show(on * between(-3.4, -0.6, t) * (1 - between(4.6, 8, t)));
        },
    });
}

/** The moon is high behind us, and where the spray stands over the water there's a bow made of nothing but her light. */
export function moonbow(kit) {
    const { U, sunSide, whole } = kit;
    const { mesh, u, show } = bowOf(kit, { uPale: { value: 1 }, uSecond: { value: 0.55 } });
    u.uSide.value = -sunSide;
    u.uArc.value.set(0.30, -0.13, 0.345, 0.045);
    U.uMoonDisc.value = 0.02; // never in the same picture as her own bow
    if (whole) moonless(U);
    U.uMoon.value.set(0.4 * sunSide, 0.62, 0.68).normalize();
    let own = null;
    return lent(U, {
        things: [mesh],
        run(t, now, camera, plane, dt, on) {
            const much = on * between(-2, 0.3, t) * (1 - between(3.6, 6, t)) * U.uNight.value;
            own ??= wholly(kit, camera, now, t, { from: -2, to: 6, half: 0.25, share: 0.56 }) ?? {};
            if (own.size) u.uArc.value.set(own.x * u.uSide.value, -0.02, 0.196 * own.size, 0.036);
            u.uGrown.value = ease((t + 2) / 3.2);
            show(1.2 * much);
            U.uMist.value = Math.min(1, U.uMist.value + 0.34 * much); // the hour sets it again every frame
        },
    });
}
