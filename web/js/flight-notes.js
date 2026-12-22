// The notes to come, at the picture's left edge (docs/kite-game-plan.md, "Reading the height"; Hillel, 2026-12-22: "show the
// upcoming notes kind of pending on the side, and then it comes in a little bit, and then it vanishes"). Each is a dab of the
// rings' own paint at the height the plane has to be at to sing it, so there's nothing to translate: level with the plane is right,
// over it is higher. The very next one is the biggest and the furthest in; the two after it are smaller, nearer the edge. A long note
// is a long dab, the same note again another dab behind, a rest a wait at the edge. Always level, a bar at one pitch: a syllable that
// slides on through quick notes (`note.slide`) is a bar at the note it starts on, like its ring (Hillel, 2026-12-22: "i dont think they
// should be angled, just show note bars so people know what pitch to sing next"). Caught, a dab floods with light and washes out; missed,
// it dries to a pencil line, as the rings do. A harmony path's is an open outline, never only another color.
// They sit on a faint grid that never moves: a dry hair for each note the song has, its home note and its two ends marked.
//
//   const notes = flightNotes(U, course, { keep, still });   notes.mesh: into the scene
//   notes.update({ state, beat, width, height, left, heightOf, on, dt })     each frame, once the camera is placed
//
// Drawn on the picture before the paper pass, so it's painted on the same sheet; in one mesh, whatever the song. Where a dab wants to
// be comes from the song's beat; `dt` only eases it there.

import * as THREE from 'three';
import { OVER } from './flight-world/paint.js';
import { chordAt, everyNote, midiAt } from './kite-game.js';

export const MOST = 3; // notes shown: the next, and two to show where the tune goes
const PACE = 2.2; // seconds off, a note has come less than half the way in
const WAITS = 0.52; // the next one waits at least this far in, so it's always whole and plain
const SIZE = [1, 0.62, 0.46]; // by its place in the line
const OTHER = 0.66; // the way not taken, of a harmony fork's two
const STRENGTH = [1, 0.85, 0.6];
const HALF = 12; // half the next one's height, px on a phone
const GAP = 5; // of bare picture between the same note and itself again
const STEP = 20; // and each one's head at least this far behind the one before
const GONE = 0.28; // seconds to wash out, or dry up
const QUADS = 300; // a line or a dab is one

/** How far in a note is, 0 at the edge to 1 where it's sung, `seconds` before its time: slowly at first, then it comes. */
export const comesIn = (seconds) => 1 / (1 + Math.max(0, seconds) / PACE);

/** A dab's length, px on a phone, for a note this many seconds long: a quick one is round, a long one plainly long. */
export const longFor = (seconds) => Math.min(84, 30 + 18 * Math.max(0, seconds - 0.35));

/** How long a note's own pitch is held, in beats: a slide's, till it moves on. */
const ownLength = (note) => (note.slide?.[0] ?? note).length;

/** How long a dab is, px on a phone. */
const levelFor = (note, course) => longFor(ownLength(note) * course.secondsPerBeat);

/** How far in from the edge a sung note's dab reaches, px: clear of the plane and its rings on a phone, near enough to the plane to be seen from it on a wide screen. */
export const reachFor = (width, height, left = 0) => Math.max((width - left) * 0.26, Math.min((width - left) * 0.32, width / 2 - left - height * 0.36));

/** The notes still to sing at `beat`, the next first: `[{ index, wait }]`, `wait` in seconds (0 while it's sounding). A note not caught is the next to its own pitch's end: once a slide has moved on, that isn't what to sing. */
export function toCome(state, course, beat, most = MOST) {
    const list = [];
    for (let i = 0; i < course.notes.length && list.length < most; i++) {
        const note = course.notes[i];
        if (state.rings[i].state === 'ahead' && beat < note.beat + ownLength(note)) list.push({ index: i, wait: Math.max(0, note.beat - beat) * course.secondsPerBeat });
    }
    return list;
}

/**
 * Where their dabs want to be: `[{ index, head, long, size }]`, px from the edge, `unit` px to a phone's. In the order they're sung,
 * each head behind the one before; the same note again (or its neighbor, which would touch it) wholly behind it.
 */
export function inLine(coming, course, { reach, unit = 1, still = false }) {
    let before = null;
    return coming.map(({ index, wait }, place) => {
        const note = course.notes[index];
        const long = levelFor(note, course) * SIZE[place] * unit;
        let head = reach * (still ? [0.9, 0.6, 0.35][place] : Math.max(place ? 0 : WAITS, comesIn(wait)));
        if (before) {
            const touches = Math.abs(before.midi - note.midi) < 1.5;
            head = Math.min(head, before.head - STEP * unit, touches ? before.head - before.long - GAP * unit : Infinity);
        }
        before = { head, long, midi: note.midi };
        return { index, head, long, size: SIZE[place] };
    });
}

/**
 * The faint lines the dabs sit on: `[{ midi, home, end }]`, one for each note this song has, lowest first. `home`: its key's own note (the
 * root of the chord it ends on), in every octave. `end`: its lowest and its highest.
 */
export function linesOf(course) {
    const pitches = [...new Set(everyNote([...course.notes, ...course.forks]).map((note) => note.midi))].sort((a, b) => a - b);
    const home = chordAt(course, course.beats)?.[0];
    return pitches.map((midi, i) => ({ midi, home: ((midi % 12) + 12) % 12 === home, end: i === 0 || i === pitches.length - 1 }));
}

export function flightNotes(U, course, { keep, still = false, lines = true, ink = 0.5 }) {
    const geometry = keep(new THREE.BufferGeometry());
    const places = new Float32Array(QUADS * 12);
    const spots = new Float32Array(QUADS * 16); // px from the dab's middle, and half its length and height
    const looks = new Float32Array(QUADS * 16); // 0 a dab, 1 a harmony's, 2 a pencil line, 3 a line they sit on; its strength, its light, its seed
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    geometry.setAttribute('aSpot', new THREE.BufferAttribute(spots, 4));
    geometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 4));
    geometry.setIndex(Array.from({ length: QUADS }, (_, i) => [0, 1, 2, 2, 1, 3].map((j) => i * 4 + j)).flat());
    const material = keep(new THREE.ShaderMaterial({
        ...OVER,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { ...U },
        vertexShader: /* glsl */ `attribute vec4 aSpot, aLook; varying vec4 vSpot, vLook; void main() { vSpot = aSpot; vLook = aLook; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D uNoise; uniform float uNight; uniform vec3 uLightColor; varying vec4 vSpot, vLook;
void main() {
    vec2 p = vSpot.xy, h = vSpot.zw;
    float fork = vLook.x > 0.5 && vLook.x < 1.5 ? 1.0 : 0.0, seed = vLook.w;
    float night = smoothstep(0.35, 0.85, uNight); // coral till the light has gone: gold is lost on a gold evening
    vec4 n = texture2D(uNoise, p * 0.011 + seed);
    vec4 w = textureLod(uNoise, vec2(p.x * 0.0016 + seed * 1.7, seed), 2.0); // how the hand went
    vec3 bare = mix(vec3(1.0, 0.98, 0.92), vec3(0.93, 0.89, 0.84), night); // left round it, so it stands off grass, stone, snow and lit windows alike
    vec3 c; float a;
    if (vLook.x > 2.5) {
        // A line the dabs sit on: a hair of dry brush from the edge, run out before the plane. Pale and dark together, so it's there over anything.
        float along = (p.x + h.x) / (2.0 * h.x);
        float y = p.y + (w.r - 0.5) * 1.6;
        float hair = 1.0 - smoothstep(h.y, h.y + 0.9, abs(y));
        float beside = 1.0 - smoothstep(0.5, 1.5, abs(y - h.y - 1.2));
        float worn = smoothstep(0.0, 0.35, n.b + 0.3 * (1.0 - along)) * (1.0 - smoothstep(0.5, 1.0, along));
        c = mix(vec3(1.0, 0.98, 0.92), vec3(0.17, 0.12, 0.22), hair);
        a = max(hair, beside) * worn;
    } else if (vLook.x > 1.5) {
        float d = max(abs(p.x) - h.x, abs(p.y) - h.y);
        float line = (1.0 - smoothstep(-0.6, 0.6, d)) * smoothstep(0.3, 0.55, n.b);
        c = mix(bare, mix(vec3(0.3, 0.25, 0.28), vec3(0.8, 0.8, 0.88), night), line);
        a = max(line, (1.0 - smoothstep(0.0, 2.2, d)) * 0.3);
    } else {
        // One level stroke of a flat brush: a bar, wet to its end, and run dry in broken bristles where it began.
        float along = (p.x + h.x) / (2.0 * h.x);
        float tall = h.y;
        vec2 q = abs(vec2(p.x + p.y * 0.1, p.y + (w.r - 0.5) * 1.6)) - vec2(h.x, tall) + tall * 0.55;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - tall * 0.55 + (n.r - 0.45) * 1.4;
        float bristle = texture2D(uNoise, vec2(p.x * 0.0018 + seed, p.y * 0.06)).b;
        float dry = smoothstep(0.0, 0.42, along + (bristle - 0.5) * 0.9);
        float body = (1.0 - smoothstep(-0.7, 0.7, d)) * dry;
        float rim = smoothstep(mix(-3.0, -5.0, fork), mix(-0.5, -2.5, fork), d);
        c = mix(mix(vec3(0.92, 0.36, 0.13), vec3(0.06, 0.52, 0.53), fork) * mix(vec3(1.0), uLightColor, 0.15), mix(vec3(1.0, 0.85, 0.51), vec3(0.56, 0.94, 0.86), fork), night);
        c *= 0.88 + 0.26 * texture2D(uNoise, p * vec2(0.004, 0.05) + seed * 3.0).g;
        vec3 ink = mix(c * 0.5, vec3(0.3, 0.1, 0.14), night * 0.8);
        c = mix(c, vec3(1.0, 0.96, 0.8), vLook.z);
        c = mix(c, ink, rim * mix(0.6, 0.85, night) * (1.0 - fork));
        a = body * mix(1.0, max(rim, 0.3), fork);
        float around = (1.0 - smoothstep(0.4, 1.6 + 3.6 * n.g, d)) * (1.0 - body) * 0.9 * smoothstep(-0.05, 0.4, along) * (1.0 - smoothstep(0.5, 0.85, vLook.z)); // none left round a caught one: it's all light
        c = mix(c, bare, step(a, around));
        a = max(a, around);
        // Washing out: it lifts off in blooms, as a caught ring does.
        a *= smoothstep(-0.15, 0.1, vLook.y - n.a * 0.6 * (1.0 - vLook.y));
    }
    a *= vLook.y;
    if (a < 0.01) discard;
    gl_FragColor = vec4(c, a);
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6.5; // over the rings, under the plane
    mesh.visible = false;
    const rungs = lines ? linesOf(course) : [];
    const forks = new Map(course.forks.map((fork) => [fork.pair, fork]));
    const dabs = new Map(); // by note: where its dab is, as drawn
    let shown = 0;
    let laid = 0; // how much of the grid is in: all of it while there are notes to come
    let count = 0;
    let size = { width: 1, height: 1 };

    /** One dab or line, `x` its head and `y` its middle in px, `long` and `half` its own. */
    function put(kind, x, y, long, half, strength, light, seed) {
        if (count >= QUADS || strength < 0.01) return;
        const [far, tall] = [long / 2 + 6, half + 6];
        [[-far, -tall], [far, -tall], [-far, tall], [far, tall]].forEach(([along, across], j) => {
            const [px, py] = [x - long / 2 + along, y + across];
            places.set([(px / size.width) * 2 - 1, 1 - (py / size.height) * 2, 0], (count * 4 + j) * 3);
            spots.set([along, across, long / 2, half], (count * 4 + j) * 4);
            looks.set([kind, strength * shown, light, seed], (count * 4 + j) * 4);
        });
        count += 1;
    }

    return {
        mesh,
        /**
         * `heightOf(midi)`: where the plane is on the screen singing it, px from the top, the same all through the song. `left`: px kept clear
         * for a notch.
         */
        update({ state, beat, width, height, left, heightOf, on = 1, dt = 0 }) {
            size = { width, height };
            shown = still ? on : shown + (on - shown) * Math.min(1, dt * 6);
            count = 0;
            const reach = reachFor(width, height, left);
            const unit = Math.max(0.8, Math.min(1.45, height / 640, reach / 96));
            const onFork = state.lane > 0.5;
            const line = inLine(toCome(state, course, beat), course, { reach, unit, still });
            const mark = (kind, note, x, dab, scale, ...how) => {
                const px = unit * dab.size * scale;
                put(kind, x, heightOf(note.midi), levelFor(note, course) * px, HALF * px, ...how);
            };
            const level = (note) => Math.abs(state.y - midiAt(note, beat)) <= course.tolerance;
            line.forEach((want, place) => {
                let dab = dabs.get(want.index);
                if (!dab) dabs.set(want.index, (dab = { head: want.head - (still ? 0 : 16 * unit), size: want.size, strength: 0, light: 0 }));
                const ease = Math.min(1, dt * 9);
                dab.head += (want.head - dab.head) * (still ? 1 : ease);
                dab.size += (want.size - dab.size) * (still ? 1 : ease);
                dab.strength += (STRENGTH[place] - dab.strength) * ease;
                const near = place === 0 && level((onFork && forks.get(want.index)) || course.notes[want.index]);
                dab.light += ((near ? 0.35 : 0) - dab.light) * Math.min(1, dt * 10); // level with it: it warms, as the ring fills
            });
            for (const [i, dab] of dabs) {
                if (line.some((want) => want.index === i)) continue;
                dab.gone = (dab.gone ?? 0) + dt / GONE;
                if (dab.gone >= 1) dabs.delete(i);
            }
            // The lines first, under them all. They hold still, and go with the last note.
            laid += (Number(dabs.size > 0 || (!!course.free && beat < course.beats)) - laid) * (still ? 1 : Math.min(1, dt * 5));
            if (laid > 0.01) for (const { midi, home, end } of rungs) put(3, left + reach * 1.25, heightOf(midi), reach * 1.25, home ? 1.4 : 0.7, laid * ink * (home ? 1.5 : end ? 1.2 : 0.6), 0, (midi * 0.29) % 1);
            // The next one last, over the others.
            for (const [i, dab] of [...dabs].sort((a, b) => b[0] - a[0])) {
                const fork = forks.get(i);
                const x = left + dab.head;
                const seed = (i * 0.37) % 1;
                if (dab.gone === undefined) {
                    // Two ways to fly: the one the plane is on is the big one.
                    const other = (lane) => 1 - (1 - OTHER) * lane;
                    const [tune, harmony] = fork ? [other(state.lane), other(1 - state.lane)] : [1, 0];
                    if (fork) mark(1, fork, x, dab, harmony, dab.strength, onFork ? dab.light : 0, seed);
                    mark(0, course.notes[i], x, dab, tune, dab.strength, fork && onFork ? 0 : dab.light, seed);
                    continue;
                }
                const harmony = fork && state.rings[i].state === 'other';
                const note = harmony ? fork : course.notes[i];
                const caught = harmony || state.rings[i].state === 'through';
                if (caught || state.rings[i].state === 'ahead') mark(harmony ? 1 : 0, note, x + (still ? 0 : 8 * dab.gone * unit), dab, still ? 1 : 1 + 0.2 * dab.gone, dab.strength * (1 - dab.gone), caught ? 0.85 : dab.light, seed); // or its slide has moved on, its ring still to catch
                else put(2, x, heightOf(note.midi), levelFor(note, course) * unit * dab.size, 1.3, 1 - dab.gone, 0, seed);
            }
            mesh.visible = count > 0 && shown > 0.01;
            geometry.setDrawRange(0, count * 6);
            for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
        },
        rest() {
            shown = laid = 0;
            dabs.clear();
            mesh.visible = false;
        },
    };
}
