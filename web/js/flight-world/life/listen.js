// The land that listens (docs/fly-worlds-plan.md): each ring flown through wakes the stretch of land a little way ahead. Its color
// deepens, its flowers open, its windows light, its birds rise. A ring missed leaves its stretch as it was, only quieter.
// One strip of texture along the song says how awake each beat of land is, so every material in the world can read it, and the
// wind that crosses it all is here too: one wind, so the grass, the trees, the water and the smoke all lean together.

import * as THREE from 'three';
import { isCaught } from '../../kite-game.js';

const CELLS = 512;
const AHEAD = 9; // beats from the plane to the land its note wakes: low in the picture, beside the way, never under the next ring
const SECONDS = 2.8; // for a stretch to wake right out to the hills

/** Put after PAINT in any shader of the world. `wokeAt` 0 to 1; `frontAt` the bright edge of the waking as it passes. */
export const LISTEN = /* glsl */ `
uniform sampler2D uSung; uniform vec4 uSungAt; uniform vec3 uWind; uniform float uHeld; uniform vec4 uPuff;
vec2 sung_(vec3 w) { return textureLod(uSung, vec2((-w.z / uSungAt.z - uSungAt.x) * uSungAt.y, 0.5), 0.0).rg; }
float wokeAt(vec3 w) { float r = sung_(w).r; float late = min(abs(w.x) * 0.011, 0.66); return smoothstep(late, late + 0.3, r); }
float frontAt(vec3 w) { vec2 r = sung_(w); float late = min(abs(w.x) * 0.011, 0.66); float k = (r.x - late - 0.16) * 6.0; return exp(-k * k) * smoothstep(0.3, 0.9, r.y); }
// The air the plane pushes off from as it leaves: one ring of it, running out over the grass and the water.
float puffAt(vec2 p) { if (uPuff.w < 0.01) return 0.0; float d = (distance(p, uPuff.xy) - uPuff.z) * 0.42; return uPuff.w * exp(-d * d); }
// The wind over the land: long gusts that travel, small ones riding on them. 0 still air, 1 the crest of a gust.
float gustAt(vec2 p) {
    vec2 q = p - uWind.xy * uWind.z;
    float big = textureLod(uNoise, q * 0.0105, 0.0).r;
    float small = textureLod(uNoise, q * vec2(0.037, 0.031) + 0.37, 0.0).g;
    return clamp(smoothstep(0.28, 0.8, big * 0.68 + small * 0.32) * (0.85 + 0.35 * uHeld) + puffAt(p), 0.0, 1.0);
}
`;

/**
 * `update(state, dt, time)` each frame with the flight's state (or null); it reads which rings are caught and whether a note is held.
 * `woke(beat)` how awake a stretch is, for things moved by hand; `caught()` how many so far; `held` the held note, eased.
 */
export function listening(U, { course, BEAT, before, after, still, keep }) {
    const from = -before - 4;
    const long = course.beats + after + before + 8;
    const data = new Uint8Array(CELLS * 4);
    const ramp = new Float32Array(CELLS);
    const born = new Float32Array(CELLS).fill(Infinity);
    const texture = keep(new THREE.DataTexture(data, CELLS, 1, THREE.RGBAFormat));
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    U.uSung = { value: texture };
    U.uSungAt = { value: new THREE.Vector4(from, 1 / long, BEAT, 0) };
    U.uWind = { value: new THREE.Vector3(0.82, 0.57, 0) };
    U.uHeld = { value: 0 };
    U.uPuff = { value: new THREE.Vector4() }; // where it left from (x, z), how far out the ring is, how strong
    const cell = (beat) => Math.max(0, Math.min(CELLS, Math.round(((beat - from) / long) * CELLS)));
    const notes = course.notes;
    const wake = (a, b, at, pace = 0.05) => {
        for (let i = cell(a), n = cell(b); i < n; i++) if (born[i] === Infinity) born[i] = at + (i - cell(a)) * (long / CELLS) * pace;
    };
    // What's in view as the song opens is already awake; with reduced motion, all of it.
    wake(from, still ? from + long : (notes[0]?.beat ?? 0) + AHEAD, -100, 0);
    const done = new Uint8Array(notes.length);
    let count = 0;
    let clock = 0;
    let wind = 0;
    const listen = {
        held: 0,
        caught: () => count,
        woke: (beat) => ramp[Math.min(CELLS - 1, cell(beat))],
        update(state, dt) {
            clock += dt;
            if (state?.rings) {
                notes.forEach((note, i) => {
                    if (done[i]) return;
                    if (!isCaught(state.rings[i]) && !state.forks?.some((fork, k) => fork.state === 'through' && course.forks[k].pair === i)) return;
                    done[i] = 1;
                    count += 1;
                    const next = notes[i + 1];
                    wake(note.beat + AHEAD, next ? next.beat + AHEAD : from + long, clock, next ? 0.05 : 0.012);
                });
            }
            const goal = state && (state.boost === 'full' ? 1 : state.boost ? 0.7 : state.glow ? 0.4 : 0);
            listen.held += ((goal || 0) - listen.held) * (1 - Math.exp(-dt * (goal > listen.held ? 2.2 : 0.8)));
            U.uHeld.value = listen.held;
            if (!still) wind += dt * (7.5 + 5 * listen.held);
            U.uWind.value.z = wind;
            for (let i = 0; i < CELLS; i++) {
                ramp[i] = Math.max(0, Math.min(1, (clock - born[i]) / SECONDS));
            }
            // Its edges are soft along the way too, and only a stretch waking just now has a bright front.
            for (let i = 0; i < CELLS; i++) {
                const [a, b, c, d] = [Math.max(0, i - 2), Math.max(0, i - 1), Math.min(CELLS - 1, i + 1), Math.min(CELLS - 1, i + 2)];
                data[i * 4] = (ramp[a] * 0.12 + ramp[b] * 0.23 + ramp[i] * 0.3 + ramp[c] * 0.23 + ramp[d] * 0.12) * 255;
                data[i * 4 + 1] = ramp[i] > 0 && ramp[i] < 1 ? 255 : 0;
            }
            texture.needsUpdate = true;
        },
    };
    listen.update(null, 0);
    return listen;
}
