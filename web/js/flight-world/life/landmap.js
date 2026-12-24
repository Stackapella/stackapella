// What the land tells whatever lives on it (docs/fly-worlds-plan.md): its height, how far the water is and what grows there, in one small
// texture made from the same lay of the land the ground is cut from; and the wind and the song's waking as they cross the
// ground's own paint. `LAND` goes after PAINT and LISTEN.

import * as THREE from 'three';

const STEPS = 96;
const WIDE = 104; // units across it knows, 52 either side

/** Bakes the map: R height without a gorge's walls, G the shore (over 0 is land), B flowers, A 1 a patchwork of fields, 2 rows, by how much. */
export function landMap(U, { lay, course, BEAT, before, after, phone, keep, opening = null }) {
    const across = phone ? 64 : 104;
    const ROW = phone ? 3 : 2.2; // units between its rows
    const start = -before * BEAT;
    const rows = Math.ceil(((course.beats + after) * BEAT - start) / ROW);
    const half = THREE.DataUtils.toHalfFloat;
    const data = new Uint16Array(across * rows * 4);
    for (let r = 0; r < rows; r++) {
        const beat = (start + (r + 0.5) * ROW) / BEAT;
        const { sea, flowers, rows: planted, fields } = lay.now(beat);
        for (let i = 0; i < across; i++) {
            const x = ((i + 0.5) / across - 0.5) * WIDE;
            const k = (r * across + i) * 4;
            data[k + 2] = half(sea > 0.5 ? 0 : flowers);
            data[k + 3] = half(planted > 0.5 ? 1 + planted : fields);
            // No grass on a gorge's walls, and none half way up them where the map runs from one step to the next: from far off they aren't there yet, and it would hang in the sky.
            const walls = lay.walls(x, beat);
            data[k] = half(lay.height(x, beat) - walls);
            data[k + 1] = half(walls > 0.8 ? 0.4 : Math.max(-30, Math.min(30, lay.shore(x, beat))));
        }
    }
    // The first picture's stream is narrower than the map can hold: its middle and half its width at each step along it.
    const from = opening && !opening.sea ? Math.ceil(opening.eye.z / BEAT + 1) : 0; // beats before the first note
    const till = opening && !opening.sea ? opening.until - 1.5 : 0;
    const line = new Uint16Array(STEPS * 4);
    for (let i = 0; i < STEPS; i++) {
        const beat = -from + ((i + 0.5) / STEPS) * (from + till);
        const [mid, wide] = from ? lay.stream(beat) : [0, 0];
        line.set([half(mid), half(wide), 0, half(1)], i * 4);
    }
    const brook = keep(new THREE.DataTexture(line, STEPS, 1, THREE.RGBAFormat, THREE.HalfFloatType));
    brook.magFilter = brook.minFilter = THREE.LinearFilter;
    brook.needsUpdate = true;
    U.uBrook.value = brook;
    U.uBrookAt.value.set(from * BEAT, till * BEAT, from ? 1 / ((from + till) * BEAT) : 0, from ? 1 : 0);
    const texture = keep(new THREE.DataTexture(data, across, rows, THREE.RGBAFormat, THREE.HalfFloatType));
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    U.uLand.value = texture;
    U.uLandAt.value.set(1 / WIDE, 1 / (rows * ROW), start, 0);
}

/** The first picture's own stream, truer than any map: how far a place is from its water (`shore` elsewhere, and on a brink's `face`). */
export const BROOK = /* glsl */ `
uniform sampler2D uBrook; uniform vec4 uBrookAt; // from (z), to (-z), one over its length, whether there is one
float brookAt(vec2 p, float shore, float face) {
    if (uBrookAt.w < 0.5 || p.y > uBrookAt.x || p.y < -uBrookAt.y) return shore;
    vec4 b = textureLod(uBrook, vec2((uBrookAt.x - p.y) * uBrookAt.z, 0.5), 0.0);
    return mix(abs(p.x - b.r) - b.g, shore, smoothstep(0.02, 0.2, face));
}
`;

export const LAND = /* glsl */ `
${BROOK}
uniform sampler2D uLand; uniform vec4 uLandAt;
vec4 landAt(vec2 p) { vec4 l = textureLod(uLand, vec2(p.x * uLandAt.x + 0.5, (-p.y - uLandAt.z) * uLandAt.y), 0.0); l.g = brookAt(p, l.g, 0.0); return l; }
// The patchwork the ground paints (land.js): which field this is, and how far its hedge.
vec3 fieldAt(vec2 p) {
    vec2 f = mat2(0.94, 0.34, -0.34, 0.94) * p + 3.0 * sin(p.yx * vec2(0.05, 0.06));
    f = f / vec2(17.0, 22.0);
    f.x += floor(f.y) * 0.43;
    vec2 id = floor(f), in2 = fract(f);
    vec2 edge = min(in2, 1.0 - in2) * vec2(17.0, 22.0);
    return vec3(hash1(id + 2.7), min(edge.x, edge.y), hash1(id + 9.1));
}
`;

/** For the ground's own paint: the wind seen in the grass and on the water, and the song waking both. After PAINT and LISTEN. */
export const LIVING = /* glsl */ `
vec3 livingGround(vec3 c, vec3 w, float dist, float tone, float snow) {
    vec3 ragged = w + vec3(0.0, 0.0, (nz(w.xz * 0.021).g - 0.5) * 20.0); // its edge wanders, as a wash does
    float woke = wokeAt(ragged), front = frontAt(ragged);
    float grey = dot(c, vec3(0.33, 0.45, 0.22));
    c = mix(mix(c, vec3(grey) * vec3(1.02, 1.0, 0.97), 0.2 * (1.0 - snow)), c * vec3(1.02, 1.015, 0.97), woke);
    if (uStill < 0.5) {
        // A gust lays the grass over and its pale side shows: a band of light runs across the land.
        float g = gustAt(w.xz);
        float g2 = gustAt(w.xz - uWind.xy * 2.6);
        float crest = smoothstep(0.45, 0.95, g) - 0.55 * smoothstep(0.5, 1.0, g2);
        c *= 1.0 + crest * (0.13 + 0.07 * uHeld) * (1.0 - 0.75 * snow) * (1.0 - smoothstep(70.0, 190.0, dist)) * (0.45 + 0.55 * tone);
    }
    c += mix(uGlow, vec3(1.0, 0.93, 0.7), 0.4) * front * (0.13 + 0.06 * uNight) * (1.0 - 0.6 * snow) * (0.45 + 0.55 * tone);
    return c;
}
vec3 livingWater(vec3 c, vec3 w, float dist, float dab) {
    float front = frontAt(w + vec3(0.0, 0.0, (nz(w.xz * 0.021).g - 0.5) * 34.0));
    if (uStill < 0.5) {
        // Cat's paws: where a gust touches the water it goes dark and rough.
        float g = smoothstep(0.55, 0.95, gustAt(w.xz * 1.6));
        c *= 1.0 - 0.1 * g * (1.0 - smoothstep(60.0, 150.0, dist));
    }
    // The waking crosses the water as a scatter of light.
    c = mix(c, mix(uGlow, vec3(1.0, 0.98, 0.9), 0.5), smoothstep(0.55, 0.75, dab) * front * 0.5);
    return c + uGlow * front * 0.03;
}
`;
