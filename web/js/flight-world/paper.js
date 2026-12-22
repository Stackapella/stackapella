// The paper the whole flight is painted on (docs/fly-worlds-plan.md): one pass over the finished picture, in place of the scene's
// first one. Edges take pigment in their own color, never a black line; light bleeds into the wet paper beside it; the sun
// throws rays past the hills; and the paper's grain shows wherever there's paint. Before the song it's a sheet you can see the edges of
// (`uSheet`): bare at its margins, the drawing under the paint showing there in pencil, till the singer's note floods it.

import * as THREE from 'three';
import { PAINT } from './paint.js';

export function paperPass(U, target, camera) {
    return new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
            ...U,
            tColor: { value: target.texture }, tDepth: { value: target.depthTexture }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: camera.near }, uFar: { value: camera.far }, uScale: { value: 1 }, uAspect: { value: 1 },
            uSunScreen: { value: new THREE.Vector2(0.5, 0.5) }, uSunFacing: { value: 0 }, uSheet: { value: new THREE.Vector4(1, 0, 0, 0) },
        },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D tColor, tDepth; uniform vec2 uRes, uSunScreen; uniform float uNear, uFar, uScale, uAspect, uSunFacing, uRays, uBloom, uGrade; uniform vec4 uSheet; // how far the paint has flooded it (1, all of it), its seed, how it's painted, 1 where nothing may move
varying vec2 vUv;
${PAINT}
float raw(vec2 at) { return texture2D(tDepth, at).x; }
float deep(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
// How far inside the painted part a place is, in heights of the sheet's shorter side (under 0 is bare paper), and how far from the sheet's own edge.
vec2 sheetAt(vec2 uv) {
    vec2 size = vec2(uAspect, 1.0) / min(uAspect, 1.0);
    vec2 p = uv * size;
    vec2 e = min(p, size - p);
    vec4 a = nz(p * 0.31 + uSheet.y * 7.0), b = nz(p * 1.7 + uSheet.y * 3.0), f = nz(p * vec2(4.1, 3.3) + uSheet.y);
    float deckle = min(e.x, e.y) - 0.009 - (b.r - 0.4) * 0.012 - (f.g - 0.5) * 0.006;
    // Broad strokes laid side by side, each begun and let go where the hand happened to: level ones (0), upright ones (1), or one loose wash (2).
    float side = e.x, end = e.y;
    float row = uSheet.z < 0.5 ? p.y : p.x;
    float across = (row + (a.g - 0.5) * 0.09 + (b.g - 0.5) * 0.02) * 8.5;
    float one = floor(across), in1 = fract(across);
    float half_ = step(0.5, uSheet.z < 0.5 ? uv.x : uv.y); // each end of a stroke its own
    float reach = mix(hash1(vec2(one, uSheet.y * 40.0 + half_)), hash1(vec2(one + 1.0, uSheet.y * 40.0 + half_)), smoothstep(uSheet.z < 0.5 ? 0.82 : 0.3, 1.0, in1));
    reach *= reach;
    float sides = uAspect < 1.0 ? 0.62 : 1.0; // a narrow sheet hasn't much to spare
    float dry = (nz(uSheet.z < 0.5 ? vec2(p.x * 0.35, p.y * 5.5) : vec2(p.x * 5.5, p.y * 0.35)).g - 0.5);
    float d;
    if (uSheet.z < 0.5) d = min(side - (0.052 + 0.085 * reach + 0.05 * dry * smoothstep(0.1, 0.5, reach)) * sides, end - 0.062 - 0.03 * a.r - 0.01 * b.r);
    else if (uSheet.z < 1.5) d = min(end - 0.056 - 0.045 * reach - 0.03 * dry * smoothstep(0.1, 0.5, reach), side - (0.056 + 0.03 * a.r + 0.01 * b.r) * sides);
    else {
        vec2 q = max(vec2(0.24) - e, 0.0);
        d = 0.24 - length(q) - (0.07 + 0.1 * (a.r - 0.3) + 0.03 * (b.g - 0.5)) * mix(sides, 1.0, smoothstep(-0.12, 0.12, e.x - e.y));
    }
    return vec2(d - (f.r - 0.5) * 0.012, deckle);
}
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
    vec3 whole = c;
    if (uSheet.x < 1.0) {
        vec2 at = sheetAt(vUv);
        // The flood: water runs out from the paint in blooms, and carries the color with it, past the edges of the sheet.
        float go = uSheet.w > 0.5 ? 0.0 : uSheet.x;
        float wet = nz(vUv * vec2(uAspect, 1.0) * 0.55 + uSheet.y * 5.0).r * 0.7 + nz(vUv * vec2(uAspect, 1.0) * 1.9 + uSheet.y).a * 0.3;
        float d2 = at.x + go * go * 0.3 + go * 0.16 * wet;
        float covered = smoothstep(-0.0035, 0.0035 + 0.012 * go, d2);
        // Where the wash stopped its pigment pooled; just inside that it's thin, and the paper comes through.
        float line = exp(-pow((d2 - 0.0055) / 0.0055, 2.0)) * (1.0 - 0.5 * go);
        c = mix(c, mix(c, vec3(0.99, 0.975, 0.94), 0.5), (1.0 - smoothstep(0.008, 0.075 - 0.03 * go, d2)) * (0.35 + 0.5 * smoothstep(0.4, 0.7, grain)));
        c = mix(c, c * (c * 0.62 + 0.3), line * 0.75);
        // The bare sheet, and what was drawn on it before the paint.
        vec3 bare = vec3(0.988, 0.972, 0.935) * (1.0 + (grain - 0.52) * 0.075) * (0.985 + 0.02 * n.r);
        float lum2 = dot(under.rgb, vec3(0.3, 0.55, 0.15));
        float drawn = edge * smoothstep(0.35, 0.6, grain + 0.25 * m.g) * 0.62;
        bare = mix(bare, vec3(0.4, 0.38, 0.42), drawn * (1.0 - smoothstep(0.0, 0.085, -at.x)));
        // A little color that got away: the edge of a wash that ran, and a drop or two.
        float drop = nz(vUv * vec2(uAspect, 1.0) * 2.3 + uSheet.y * 11.0).a;
        bare = mix(bare, bare * mix(vec3(1.0), under.rgb * 0.5 + 0.52, 0.7), smoothstep(-0.022, -0.004, d2) * smoothstep(0.45, 0.7, m.r) * 0.6);
        c = mix(bare, c, covered);
        // The sheet's torn edge, and the board it lies on.
        float torn = at.y + go * 0.2;
        c *= 1.0 - 0.1 * exp(-pow((torn - 0.0015) / 0.003, 2.0));
        vec3 board = vec3(0.83, 0.795, 0.735) * (0.97 + 0.06 * n.g) * (1.0 - 0.28 * exp(min(torn, 0.0) / 0.007));
        c = mix(board, c, smoothstep(-0.0012, 0.0012, torn));
        if (uSheet.w > 0.5) c = mix(c, whole, uSheet.x);
    }
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}
