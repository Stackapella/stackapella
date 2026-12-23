// The way back to the note, painted into the picture (Hillel, 2026-12-23, of the "Higher" and "Lower" signs: "feels very out of place ... more of an
// indicator to help you learn if you're singing flat versus sharp"):
//
//   air     by the plane, where the eyes are: soft dry strokes past both wings that run to the note's own height and stop there. Up when the voice is
//           under the note, down when it's over; longer and more of them the further off. They come and go by the sign's own rule (flight-sign.js).
//   drop    on the staff at the right, where the learning is: the voice itself, a small wet drop of the plane's red just before the bar to sing. Under the
//           bar is flat, over it is sharp; it's drawn to a point toward the bar, and level with it the bar takes it in. A note caught has no bar any
//           more, so while a held one slips a slim one comes with the drop, in the held ring's gold: never violet, which is a note still to sing.
//
// Never by color alone: the way is told by where a thing is, its shape and how it moves. With reduced motion (`still`) there's the
// drop alone. One mesh, in the screen's own px; `plane`, `note` and `bar` are counted from its right edge, where the staff is.

import * as THREE from 'three';
import { OVER } from './flight-world/paint.js';

const QUADS = 8; // three strokes a side, the drop, and a held note's bar
const AIR = { comes: 0.15, goes: 0.35, cycle: 1.3, behind: 26, least: 64, most: 170, wide: 5, held: 0.4 }; // seconds; px on a phone; and how much of it while the gold already tells of a slip
const DROP = { shows: 0.35, hides: 0.25, waits: 0.18, comes: 0.12, goes: 0.3, radius: 7, past: 11, least: 8, under: -9, clear: 6 }; // semitones off; seconds; px on a phone
const FAR = [0, 1.1, 3]; // semitones off that bring the first, second and third stroke of a side
const PLACES = [[0, 0, 1], [15, 0.42, 0.74], [29, 0.74, 0.55]]; // px further out than the first, its turn, its length

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const toward = (now, want, dt, comes, goes) => now + (want - now) * (1 - Math.exp(-dt / ((want > now ? comes : goes) / 2.5)));

/** When the drop shows, and how far off it says: `{ on, off }`. Pure. */
export function dropRule() {
    let [up, out, off] = [false, 0, 0];
    return (semitones, dt) => {
        if (semitones === null) return { on: up, off };
        const far = Math.abs(semitones);
        out = far > DROP.shows ? out + dt : up && far > DROP.hides ? out : 0;
        up = out >= DROP.waits;
        off = semitones;
        return { on: up, off };
    };
}

export function flightWay(U, { keep, still = false, air = !still, drop = true }) {
    const geometry = keep(new THREE.BufferGeometry());
    const [places, spots, looks] = [3, 4, 4].map((n) => new Float32Array(QUADS * 4 * n));
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    geometry.setAttribute('aSpot', new THREE.BufferAttribute(spots, 4)); // px from the middle, and half its length and width
    geometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 4)); // a stroke: 0, strength, its turn, its bend; the drop: 1, strength, the way to the bar, how far it's drawn out
    geometry.setIndex(Array.from({ length: QUADS }, (_, i) => [0, 1, 2, 2, 1, 3].map((j) => i * 4 + j)).flat());
    const material = keep(new THREE.ShaderMaterial({
        ...OVER,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { ...U },
        vertexShader: /* glsl */ `attribute vec4 aSpot, aLook; varying vec4 vSpot, vLook; void main() { vSpot = aSpot; vLook = aLook; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D uNoise; uniform float uNight; varying vec4 vSpot, vLook;
void main() {
    vec3 c; float a; vec2 p = vSpot.xy;
    if (vLook.x > 1.5) {
        // A held note's own bar: slim, in the gold of the ring round it.
        float round = vSpot.z * 0.7;
        vec2 q = abs(p) - vSpot.wz + round;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round + (texture2D(uNoise, p * 0.02).r - 0.5) * 1.6;
        float body = 1.0 - smoothstep(-0.6, 0.6, d);
        c = mix(vec3(0.95, 0.66, 0.16), vec3(1.0, 0.80, 0.36), uNight) * (0.9 + 0.2 * texture2D(uNoise, p * 0.03).g);
        c = mix(c, vec3(0.55, 0.30, 0.10), smoothstep(-1.8, -0.2, d) * 0.6);
        c = mix(vec3(1.0, 0.98, 0.92), c, body);
        a = max(body, (1.0 - smoothstep(0.4, 2.0, d)) * 0.7);
    } else if (vLook.x > 0.5) {
        // Wet paint, fat at the voice's own height and drawn to a point toward the bar.
        float r = vSpot.w, y = p.y * vLook.z, k = clamp(y / vLook.w, 0.0, 1.0);
        float d = length(vec2(p.x, y - k * vLook.w)) - r * (1.0 - 0.86 * k) + (texture2D(uNoise, p * 0.025).r - 0.5) * 2.2;
        float body = 1.0 - smoothstep(-0.6, 0.6, d);
        c = mix(vec3(0.70, 0.13, 0.11), vec3(0.86, 0.22, 0.17), uNight);
        c = mix(c, c * 0.45, smoothstep(-2.6, -0.2, d) * 0.55);
        c *= 0.86 + 0.3 * texture2D(uNoise, p * 0.03 + 0.4).g;
        c = mix(c, vec3(1.0, 0.9, 0.82), (1.0 - smoothstep(0.4, 2.6, length((p - vec2(-0.32, 0.2) * r) * vec2(1.3, 0.8)))) * 0.55);
        c = mix(mix(vec3(1.0, 0.98, 0.92), vec3(0.93, 0.89, 0.84), uNight), c, body);
        a = max(body, (1.0 - smoothstep(0.4, 2.4, d)) * 0.8);
    } else {
        // A breath of a dry brush, thin by the wing and full where it nears the note: laid in faintly all the way, so how far is seen at a glance, and
        // a fuller one runs along it, quick off the wing and slower as it gets there.
        float t = (p.y + vSpot.z) / (2.0 * vSpot.z);
        if (t < 0.0 || t > 1.0) discard;
        float turn = 1.0 - pow(1.0 - vLook.z, 1.6);
        float k = 1.0 - (turn * 1.7 - t) / 0.7; // 0 the running one's tail, 1 its front
        float run = step(0.0, k) * step(k, 1.0);
        float tip = sqrt(max(0.0, 1.0 - pow(max(0.0, t - 0.86) / 0.14, 2.0)));
        float laid = (0.2 + 0.7 * pow(t, 0.8)) * tip, ran = (0.25 + 0.75 * pow(clamp(k, 0.0, 1.0), 0.8)) * sqrt(max(0.0, 1.0 - pow(max(0.0, k - 0.82) / 0.18, 2.0))) * run;
        float x = p.x - vLook.w * (sin(t * 3.1416) - 0.5); // round the ring, as water goes round a stone
        vec4 n = texture2D(uNoise, vec2(p.x * 0.05 + vLook.w, p.y * 0.006));
        float d = abs(x) - vSpot.w * max(laid, ran) + (n.r - 0.5) * 2.4;
        float body = 1.0 - smoothstep(-0.7, 0.7, d);
        float dry = smoothstep(0.02, 0.6, 0.35 + 0.6 * t + (texture2D(uNoise, vec2(p.x * 0.09 + vLook.w, p.y * 0.0025)).b - 0.5) * 0.9);
        float ends = smoothstep(0.0, 0.15, t) * mix(0.42, 1.0, smoothstep(0.0, 0.5, k) * (1.0 - smoothstep(0.8, 1.0, k)) * run); // no hard edge at its front
        c = mix(mix(vec3(0.27, 0.30, 0.45), vec3(0.10, 0.11, 0.24), uNight), mix(vec3(1.0, 0.98, 0.93), vec3(0.90, 0.92, 0.98), uNight), body);
        a = max(body * 0.88, (1.0 - smoothstep(0.0, 2.6, d)) * 0.5) * dry * ends;
    }
    a *= vLook.y;
    if (a < 0.01) discard;
    gl_FragColor = vec4(c, a);
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6.6; // over the rings and the notes, under the plane
    mesh.visible = false;
    const rule = dropRule();
    const airs = { on: 0, side: 0, far: 0, long: 0, time: 0 };
    const wet = { on: 0, y: null, side: 1, at: 0, past: 0, stem: false };
    let count = 0;
    let size = null;

    /** A quad with its middle at `x`, `y` px; `up` 1 when what's in it runs up the picture; `lean` px further along by its far end. */
    function put(x, y, halfLong, halfWide, more, up, look, lean = 0) {
        const [tall, wide] = [halfLong + 3, halfWide + more];
        [[-wide, -tall], [wide, -tall], [-wide, tall], [wide, tall]].forEach(([across, along], j) => {
            places.set([1 - ((x + across + lean * (0.5 + along / (2 * halfLong))) / size.width) * 2, 1 - ((y - along * up) / size.height) * 2, 0], (count * 4 + j) * 3);
            spots.set([across, along, halfLong, halfWide], (count * 4 + j) * 4);
            looks.set(look, (count * 4 + j) * 4);
        });
        count += 1;
    }

    return {
        mesh,
        /**
         * `up`: the sign's word for it (flight-sign.js), or null; `off`: the voice's center less the note, in semitones, or null with no voice or no note due;
         * `holding`: a caught note's own; `plane`: `{ x, y, clear }` px, how far to each side its ring is; `note`: `{ x, y }`, its ring's; `bar`: `{ x, y, past, stem }`, the end of the bar the
         * voice is for, `past` it a sign's own room, `stem` a written note's; or null; `voiceY`: the voice's own height; `unit`: px to a phone's.
         */
        update({ up, off, voiced, holding, plane, note, bar, voiceY, unit, width, height, dt }) {
            size = { width, height };
            count = 0;
            if (drop) {
                const said = rule(voiced ? off : null, dt);
                const want = said.on && voiced && bar && off !== null;
                wet.on = toward(wet.on, want ? 1 : 0, dt, DROP.comes, DROP.goes);
                if (want) {
                    wet.side = said.off < 0 ? 1 : -1; // the way to the bar: up when it's flat
                    const y = bar.y + wet.side * Math.max(DROP.least * unit, Math.abs(voiceY - bar.y));
                    wet.y = wet.y === null || wet.on < 0.1 ? y : wet.y + (y - wet.y) * Math.min(1, dt * 14);
                    wet.x = bar.x;
                    wet.bar = bar.y;
                    wet.past = bar.past ?? 0;
                    wet.stem = !!bar.stem;
                    wet.gold = !!bar.gold;
                } else if (wet.y !== null && voiced) wet.y += (wet.bar - wet.y) * Math.min(1, dt * 12); // found: into the bar it goes
                if (wet.on > 0.02) {
                    const r = DROP.radius * unit * (0.6 + 0.4 * wet.on);
                    // As near the bar as it goes without touching: under or over its end when far off, round the corner of it as it comes level. Never on the plane.
                    const beside = 1 - clamp((Math.abs(wet.y - wet.bar) / unit - 20) / 16);
                    const near = beside * beside * (3 - 2 * beside);
                    const out = wet.stem ? DROP.past * unit : DROP.under * unit + ((DROP.past - DROP.under) * unit + wet.past) * near; // never on a stem, nor on the sign before a bar
                    wet.at = Math.min(wet.x + out, plane.x - plane.clear - (DROP.radius + DROP.clear) * unit);
                    const draw = r * (1.5 + 0.5 * clamp(1 - Math.abs(wet.y - wet.bar) / (30 * unit)));
                    if (wet.gold) put(wet.x - 13 * unit, wet.bar, 4.5 * unit, 13 * unit, 5, 1, [2, wet.on, 0, 0]);
                    put(wet.at - (want ? 0 : 12 * (1 - wet.on) * unit), wet.y, r + draw, r, 5, 1, [1, wet.on, wet.side, draw]);
                } else wet.y = null;
            }
            if (air) {
                airs.on = toward(airs.on, up ? (holding ? AIR.held : 1) : 0, dt, AIR.comes, AIR.goes);
                if (up) {
                    const side = up.way === 'higher' ? 1 : -1;
                    const far = Math.abs(off ?? airs.far);
                    if (side !== airs.side) Object.assign(airs, { side, far, long: 0, time: 0 }); // the other way: it starts again, never turns in mid-stroke
                    airs.far += (far - airs.far) * Math.min(1, dt * 6);
                    airs.long += (clamp(Math.abs(note.y - plane.y) + AIR.behind * unit, AIR.least * unit, AIR.most * unit) - airs.long) * (airs.long ? Math.min(1, dt * 8) : 1);
                }
                airs.time += dt;
                if (airs.on > 0.02) {
                    const ends = Math.max(bar ? bar.x : 0, wet.y !== null ? wet.at + DROP.radius * unit : 0);
                    // At the staff's side there's only what has room beside the bars and the drop.
                    const staff = (i) => clamp((plane.x - (plane.clear + (12 + PLACES[i][0] + 10) * unit) - ends) / (6 * unit));
                    for (const hand of [-1, 1]) {
                        PLACES.forEach(([out, turn, share], i) => {
                            const strength = airs.on * (i ? clamp((airs.far - FAR[i] + 0.5) / 1) : 1) * (1 - 0.14 * i) * (hand < 0 ? staff(i) : 1);
                            const half = (airs.long * share) / 2;
                            const x = plane.x + (note.x - plane.x) * (1 - share) + hand * (plane.clear + (12 + out) * unit);
                            const from = plane.y + airs.side * (AIR.behind * unit - airs.long * (1 - share)); // they all end at the note: the shorter ones start on their way
                            put(x, from - airs.side * half, half, AIR.wide * unit * (1 - 0.2 * i), 14 * unit, airs.side, [0, strength, (airs.time / AIR.cycle + turn + (hand > 0 ? 0.17 : 0)) % 1, hand * 9 * unit], (note.x - plane.x) * share);
                        });
                    }
                }
            }
            mesh.visible = count > 0;
            geometry.setDrawRange(0, count * 6);
            for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
        },
        rest() {
            Object.assign(airs, { on: 0, side: 0 });
            Object.assign(wet, { on: 0, y: null });
            mesh.visible = false;
        },
    };
}
