// The paper the whole flight is painted on (docs/fly-worlds-plan.md): one pass over the finished picture, in place of the scene's
// first one. Edges take pigment in their own color, never a black line; light bleeds into the wet paper beside it; the sun
// throws rays past the hills; and the paper's grain shows wherever there's paint.

import * as THREE from 'three';
import { PAINT } from './paint.js';

export function paperPass(U, target, camera) {
    return new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
            ...U,
            tColor: { value: target.texture }, tDepth: { value: target.depthTexture }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: camera.near }, uFar: { value: camera.far }, uScale: { value: 1 }, uAspect: { value: 1 },
            uSunScreen: { value: new THREE.Vector2(0.5, 0.5) }, uSunFacing: { value: 0 },
        },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D tColor, tDepth; uniform vec2 uRes, uSunScreen; uniform float uNear, uFar, uScale, uAspect, uSunFacing, uRays, uBloom, uGrade;
varying vec2 vUv;
${PAINT}
float raw(vec2 at) { return texture2D(tDepth, at).x; }
float deep(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
void main() {
    vec2 px = uScale / uRes;
    vec2 fc = vUv * uRes / uScale;
    float here = raw(vUv);
    float d = deep(here);
    vec2 o = px * 1.7;
    float l = deep(raw(vUv - vec2(o.x, 0.0))), r = deep(raw(vUv + vec2(o.x, 0.0))), b = deep(raw(vUv - vec2(0.0, o.y))), t = deep(raw(vUv + vec2(0.0, o.y)));
    float edge = smoothstep(0.06, 0.5, (abs(l + r - 2.0 * d) + abs(t + b - 2.0 * d)) / max(d, 1.0)) * (1.0 - smoothstep(20.0, 95.0, d));
    vec4 n = nz(fc / 420.0);
    vec4 m = nz(fc / 150.0 + 0.37);
    // The brush's edge wanders, more where one thing meets another.
    vec2 wander = (vec2(m.r, m.g) - 0.5) * 2.6 * px * (0.5 + 1.5 * edge);
    vec4 under = texture2D(tColor, vUv + wander);
    vec3 c = under.rgb;
    edge *= under.a; // what's painted over an edge (a cloud, a ring) covers it
    // Light bleeds into wet paint beside it.
    vec2 w = px * (3.0 + 4.0 * n.g);
    vec3 beside = max(texture2D(tColor, vUv + w * vec2(0.8, 0.6)).rgb, texture2D(tColor, vUv + w * vec2(-0.7, 0.7)).rgb);
    c += max(beside - c, 0.0) * (0.12 + 0.16 * n.r);
    // Pigment pooled along an edge, in its own color.
    c = mix(c, c * (c * 0.55 + 0.32), edge * 0.5 * (0.35 + 0.8 * m.r) * (1.0 - uNight * 0.35));

    // The sun: its warmth bled across the sheet, and rays where the hills and trees let them through.
    vec2 to = (uSunScreen - vUv) * vec2(uAspect, 1.0);
    float away = length(to);
    if (uSunFacing > 0.01) {
        float bloom = exp(-away * away * 9.0) * 0.6 + exp(-away * 2.6) * 0.4;
        c = mix(c, uGlow, clamp(bloom * uBloom * uSunFacing * (0.2 + 0.14 * n.r), 0.0, 1.0));
        if (uRays > 0.02) {
            float open = 0.0;
            float start = hash1(fc) * 0.12;
            for (int i = 0; i < 7; i++) open += step(0.99999, raw(mix(vUv, uSunScreen, start + float(i) * 0.135)));
            float a = atan(to.y, to.x);
            float ray = textureLod(uNoise, vec2(a * 0.477465 + uTime * 0.0012, 0.23), 1.0).r * 0.6 + textureLod(uNoise, vec2(a * 1.273240 - uTime * 0.0016, 0.61), 1.0).g * 0.4;
            ray = smoothstep(0.36, 0.74, ray) * (open / 7.0) * exp(-away * 1.9) * smoothstep(0.02, 0.2, away);
            c += uGlow * ray * uRays * uSunFacing * 0.42 * (1.0 - c * 0.55);
        }
    }
    // A last glaze: deeper darks, cleaner lights, a little more pigment.
    if (uGrade > 0.0) {
        float lum = dot(c, vec3(0.3, 0.55, 0.15));
        vec3 g = mix(vec3(lum), c, 1.0 + 0.16 * uGrade);
        g = clamp(g * (1.0 + 0.05 * uGrade), 0.0, 1.0);
        c = mix(g, g * g * (3.0 - 2.0 * g), 0.34 * uGrade);
    }
    // Grain: pigment settles in the paper's valleys, so it shows in the paint and hardly on bare paper.
    float grain = nz(fc / 251.0).b * 0.55 + nz(fc / vec2(700.0, 233.0) + 0.5).b * 0.45;
    float paint = 1.0 - dot(c, vec3(0.3, 0.5, 0.2));
    c *= 1.0 + (grain - 0.52) * (0.045 + 0.17 * paint);
    // A wash dries paler in its middle and pools at its rim.
    c *= 0.985 + 0.03 * nz(fc / 900.0 + 0.2).a;
    float v = length((vUv - 0.5) * vec2(1.0, 0.94)) * 1.4;
    c *= 1.0 - 0.13 * smoothstep(0.55, 1.05, v);
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}
