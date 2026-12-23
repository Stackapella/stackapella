// The notes to come, at the picture's left edge (docs/kite-game-plan.md, "Reading the height"; Hillel, 2026-12-22: "show the
// upcoming notes kind of pending on the side, and then it comes in a little bit, and then it vanishes"). Each is a dab of the
// rings' own paint at the height the plane has to be at to sing it, so there's nothing to translate: level with the plane is right,
// over it is higher. The same notes as the rings, never more than three (flight-next.js): the one to sing is the biggest and the furthest
// in, the next and the one after smaller, nearer the edge. A long note
// is a long dab, the same note again another dab behind, a rest a wait at the edge. Always level, a bar at one pitch: a syllable that
// slides on through quick notes (`note.slide`) is a bar at the note it starts on, like its ring (Hillel, 2026-12-22: "i dont think they
// should be angled, just show note bars so people know what pitch to sing next"). Caught, a dab floods with light and washes out; missed,
// it dries to a pencil line, as the rings do. A harmony path's is an open outline, never only another color.
// They sit on a music staff that never moves (flight-staff.js; Hillel: "more like music staff ... either on the line or between line"): five dry
// hairs, all alike, a bar on one or between two. For who reads music there's a small clef and the key's signature, plain while the count goes
// and then resting at the very edge, and a sign before a note outside the key; nobody has to read them. A note past the five has its own short line.
//
// Home is shown on it by a line of gold (Hillel, 2026-12-23: "showing the 1/5/8 but with visual, not numbers", then of a gold thread, "for the whole
// line"): at the key's own note, on a line of the staff, in a space or past the five, and a thinner, paler one at its fifth (flight-staff.js, homesOf).
//
//   const notes = flightNotes(U, course, { keep, still });   notes.mesh: into the scene
//   notes.update({ state, beat, width, height, left, heightOf, levelOf, staff, on, dt })     each frame, once the camera is placed
//
// Drawn on the picture before the paper pass, so it's painted on the same sheet; in one mesh, whatever the song. Where a dab wants to
// be comes from the song's beat; `dt` only eases it there.

import * as THREE from 'three';
import { GLYPHS } from './engrave-glyphs.js';
import { OVER } from './flight-world/paint.js';
import { byRank, nowNext } from './flight-next.js';
import { homesOf, LINES } from './flight-staff.js';
import { level, midiAt } from './kite-game.js';

/**
 * A note's paint, the same for its ring and its bar (Hillel, 2026-12-22: "go with violet, soft glow"): the color furthest from
 * a sunset, from grass and stone, and from the plane's own red. By day a violet, deeper as the sky reddens, and lilac once it's dark: `lilac` says when, for both at the same moment.
 */
export const VIOLET = /* glsl */ `
const vec3 LILAC = vec3(0.886, 0.824, 1.0), NIGHT_INK = vec3(0.165, 0.078, 0.314);
float lilac(float night) { return smoothstep(0.22, 0.5, night); }
vec3 violet(vec3 day, float dusk) { return mix(day, vec3(0.239, 0.102, 0.525), smoothstep(0.35, 0.85, dusk)); }`;

const GOLD = { past: 10, half: 1.4, strength: 0.95 }; // home's line: how far past the bars it runs, and half its height, px on a phone
const FIFTH = { half: 0.6, strength: 0.75 }; // a fifth's, quieter

const PACE = 2.2; // seconds off, a note has come less than half the way in
const WAITS = [0.52, 0.52, 0]; // the one to sing and the next wait at least this far in, so they're always whole and plain
const SIZE = [1, 0.62, 0.46]; // the one to sing, the next, the one after
const OTHER = 0.66; // the way not taken, of a harmony fork's two
const STRENGTH = [1, 0.85, 0.6];
const HALF = 12; // half the next one's height, px on a phone
const GAP = 5; // of bare picture between the same note and itself again
const STEP = 20; // and each one's head at least this far behind the one before
const GONE = 0.28; // seconds to wash out, or dry up
const CLEAR = 40; // px on a phone, kept at the edge for the clef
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

/** Home's lines, one to each place (`homesOf`), all from the picture's edge to one length whether the staff has a line there or not: `[{ step, long, half, strength }]`. */
export const goldFor = (homes, { reach, unit = 1 }) => homes.map(({ step, degree }) => {
    const { half, strength } = degree === 5 ? FIFTH : GOLD;
    return { step, long: reach + GOLD.past * unit, half: half * unit, strength };
});

/** The notes shown at `beat`, the first to sing first: the rings' own (flight-next.js). A slide not caught goes with its first pitch: once it has moved on, that isn't what to sing. */
export const toCome = (state, course, beat) => nowNext(course).toSing(state, beat).filter(({ index }) => beat < course.notes[index].beat + ownLength(course.notes[index]));

/**
 * Where their dabs want to be: `[{ index, head, long, size }]`, px from the edge, `unit` px to a phone's. In the order they're sung,
 * each head behind the one before; the same note again (or its neighbor, which would touch it) wholly behind it.
 */
export function inLine(coming, course, { reach, unit = 1, still = false }) {
    let before = null;
    return coming.map(({ index, wait, rank }) => {
        const note = course.notes[index];
        const size = byRank(SIZE, rank);
        const long = levelFor(note, course) * size * unit;
        let head = reach * (still ? byRank([0.9, 0.6, 0.35], rank) : Math.max(byRank(WAITS, rank), comesIn(wait)));
        if (before) {
            const touches = Math.abs(before.midi - note.midi) < 1.5;
            head = Math.min(head, before.head - STEP * unit, touches ? before.head - before.long - GAP * unit : Infinity);
        }
        before = { head, long, midi: note.midi };
        return { index, head, long, size, rank };
    });
}

// The signs of the staff, each in its own cell: its shape in the red, and a soft edge round it in the green, to be left bare.
const SIGNS = { treble: 'gClef', treble8: 'gClef8vb', bass: 'fClef', sharp: 'accidentalSharp', flat: 'accidentalFlat', natural: 'accidentalNatural', doubleSharp: 'accidentalDoubleSharp', doubleFlat: 'accidentalDoubleFlat' };
const CELL = { width: 96, height: 216, x: 14, y: 122, space: 24 }; // where its own line or space is in the cell, and px to a staff's space
const names = Object.keys(SIGNS);
function signSheet() {
    const canvas = Object.assign(document.createElement('canvas'), { width: CELL.width * names.length, height: CELL.height });
    const g = canvas.getContext('2d');
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'lighter';
    names.forEach((name, i) => {
        const shape = new Path2D(GLYPHS[SIGNS[name]].d);
        g.setTransform(CELL.space / 10, 0, 0, CELL.space / 10, i * CELL.width + CELL.x, CELL.y);
        g.lineJoin = 'round';
        for (const [wide, green] of [[5, 90], [2.6, 165]]) {
            g.lineWidth = wide;
            g.strokeStyle = `rgb(0 ${green} 0)`;
            g.stroke(shape);
        }
        g.fillStyle = '#f00';
        g.fill(shape);
    });
    const sheet = new THREE.CanvasTexture(canvas);
    sheet.generateMipmaps = true;
    return sheet;
}

export function flightNotes(U, course, { keep, still = false, ink = 0.5, shown: drawn = true }) { // `shown: false`, none of it: a picture nobody sings along to
    const geometry = keep(new THREE.BufferGeometry());
    const places = new Float32Array(QUADS * 12);
    const spots = new Float32Array(QUADS * 16); // px from the dab's middle, and half its length and height
    const looks = new Float32Array(QUADS * 16); // 0 a dab, 1 a harmony's, 2 a pencil line, 3 a line of the staff, 4 a note's own short one, 5 a clef or a sign, 6 home's own line; its strength, its light, its seed
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    geometry.setAttribute('aSpot', new THREE.BufferAttribute(spots, 4));
    geometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 4));
    geometry.setIndex(Array.from({ length: QUADS }, (_, i) => [0, 1, 2, 2, 1, 3].map((j) => i * 4 + j)).flat());
    const material = keep(new THREE.ShaderMaterial({
        ...OVER,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { ...U, uSigns: { value: keep(signSheet()) } },
        vertexShader: /* glsl */ `attribute vec4 aSpot, aLook; varying vec4 vSpot, vLook; void main() { vSpot = aSpot; vLook = aLook; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D uNoise, uSigns; uniform float uNight, uDusk; uniform vec3 uLightColor; varying vec4 vSpot, vLook;
${VIOLET}
void main() {
    vec2 p = vSpot.xy, h = vSpot.zw;
    float fork = vLook.x > 0.5 && vLook.x < 1.5 ? 1.0 : 0.0, seed = vLook.w;
    float night = mix(lilac(uNight), smoothstep(0.35, 0.85, uNight), fork);
    vec4 n = texture2D(uNoise, p * 0.011 + seed);
    vec4 w = textureLod(uNoise, vec2(p.x * 0.0016 + seed * 1.7, seed), 2.0); // how the hand went
    vec3 bare = mix(vec3(1.0, 0.98, 0.92), vec3(0.93, 0.89, 0.84), night); // left round it, so it stands off grass, stone, snow and lit windows alike
    vec3 c; float a;
    if (vLook.x > 5.5) {
        // Home's line: a thread of gold with a fine ink edge and bare paper round it, crisp all the way, run out to a point where the others run dry.
        float left = h.x - p.x;
        float gold = left < 0.0 ? length(vec2(left, p.y)) : abs(p.y) - h.y * sqrt(min(1.0, left / (h.x * 0.5)));
        float ink = gold - 0.8;
        c = mix(vec3(0.17, 0.12, 0.22), mix(vec3(0.88, 0.62, 0.17), vec3(1.0, 0.87, 0.50), smoothstep(0.4, -0.6, p.y / h.y)), 1.0 - smoothstep(-0.35, 0.35, gold)); // lit from above
        float body = 1.0 - smoothstep(-0.35, 0.35, ink);
        c = mix(vec3(1.0, 0.98, 0.92), c, body);
        a = max(body, (1.0 - smoothstep(0.5, 1.6, ink)) * 0.9);
    } else if (vLook.x > 4.5) {
        // A clef or a sign, in the lines' own ink with bare paper left round it.
        vec2 sign = texture2D(uSigns, p).rg;
        c = mix(vec3(1.0, 0.98, 0.92), vec3(0.17, 0.12, 0.22), smoothstep(0.35, 0.65, sign.r));
        a = max(smoothstep(0.35, 0.65, sign.r) * (0.8 + 0.2 * n.b), smoothstep(0.1, 0.7, sign.g) * 0.75);
    } else if (vLook.x > 3.5) {
        // A note's own short line, over or under the five.
        float y = p.y + (w.r - 0.5) * 1.2;
        float hair = 1.0 - smoothstep(h.y, h.y + 0.9, abs(y));
        float ends = 1.0 - smoothstep(h.x - 3.0, h.x, abs(p.x));
        c = mix(vec3(1.0, 0.98, 0.92), vec3(0.17, 0.12, 0.22), hair);
        a = max(hair, 1.0 - smoothstep(0.5, 1.5, abs(y - h.y - 1.2))) * ends;
    } else if (vLook.x > 2.5) {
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
        c = mix(mix(violet(vec3(0.337, 0.212, 0.635), uDusk), vec3(0.06, 0.52, 0.53), fork) * mix(vec3(1.0), uLightColor, 0.15), mix(LILAC, vec3(0.56, 0.94, 0.86), fork), night);
        c *= 0.88 + 0.26 * texture2D(uNoise, p * vec2(0.004, 0.05) + seed * 3.0).g;
        vec3 ink = mix(c * 0.4, NIGHT_INK, night * 0.8);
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
    const forks = new Map(course.forks.map((fork) => [fork.pair, fork]));
    const dabs = new Map(); // by note: where its dab is, as drawn
    let shown = 0;
    let laid = 0; // how much of the grid is in: all of it while there are notes to come
    let count = 0;
    let homes = { staff: null, at: [] }; // where home is, in the key it's sung in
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

    /** A clef or a sign, its own line or space at `y` and its left edge at `x`, `space` px to a staff's space. */
    function sign(name, x, y, space, strength) {
        const cell = names.indexOf(name);
        if (count >= QUADS || strength < 0.01 || cell < 0) return;
        const k = space / CELL.space;
        [[0, CELL.height], [CELL.width, CELL.height], [0, 0], [CELL.width, 0]].forEach(([u, v], j) => {
            const [px, py] = [x + (u - CELL.x) * k, y + (v - CELL.y) * k];
            places.set([(px / size.width) * 2 - 1, 1 - (py / size.height) * 2, 0], (count * 4 + j) * 3);
            spots.set([(cell * CELL.width + u) / (CELL.width * names.length), 1 - v / CELL.height, 0, 0], (count * 4 + j) * 4);
            looks.set([5, strength * shown, 0, 0], (count * 4 + j) * 4);
        });
        count += 1;
    }

    return {
        mesh,
        /**
         * `heightOf(midi)`: where the plane is on the screen singing it, px from the top, the same all through the song. `left`: px kept clear
         * for a notch. `back`: the Back button's corner, `{ right, bottom }`, for the signature to stand beside. `staff`: the course's, and `levelOf(step)` where a place on it is.
         */
        update({ state, beat, width, height, left, back = null, heightOf, levelOf, staff, on = 1, dt = 0 }) {
            size = { width, height };
            shown = still ? on : shown + (on - shown) * Math.min(1, dt * 6);
            count = 0;
            const reach = reachFor(width, height, left);
            const unit = Math.max(0.8, Math.min(1.45, height / 640, reach / 96));
            const onFork = state.lane > 0.5;
            const inset = CLEAR * unit; // the bars wait beside the clef, never on it
            const line = inLine(toCome(state, course, beat), course, { reach: reach - inset, unit, still });
            if (homes.staff !== staff) homes = { staff, at: homesOf(course, staff) };
            const isHome = (step) => homes.at.some((one) => one.step === step); // its line is gold, so no other is drawn there
            const mark = (kind, note, x, dab, scale, ...how) => {
                const px = unit * dab.size * scale;
                const long = levelFor(note, course) * px;
                for (const step of staff.ledgers(note.midi)) if (!isHome(step)) put(4, x + 9 * unit, levelOf(step), long + 18 * unit, 0.8, how[0] * 0.75, 0, 0.3);
                sign(staff.signOf(note), x - long - 13 * unit * Math.max(0.8, dab.size), heightOf(note.midi), 11 * unit * Math.max(0.75, dab.size), how[0]);
                put(kind, x, heightOf(note.midi), levelFor(note, course) * px, HALF * px, ...how);
            };
            line.forEach((want, place) => {
                let dab = dabs.get(want.index);
                if (!dab) dabs.set(want.index, (dab = { head: want.head - (still ? 0 : 16 * unit), size: want.size, strength: 0, light: 0 }));
                const ease = Math.min(1, dt * 9);
                dab.head += (want.head - dab.head) * (still ? 1 : ease);
                dab.size += (want.size - dab.size) * (still ? 1 : ease);
                dab.strength += (byRank(STRENGTH, want.rank) - dab.strength) * ease;
                const near = place === 0 && (onFork && forks.has(want.index) ? Math.abs(state.y - midiAt(forks.get(want.index), beat)) <= course.tolerance : level(state, course, want.index, beat));
                dab.light += ((near ? 0.35 : 0) - dab.light) * Math.min(1, dt * 10); // level with it: it warms, as the ring fills
            });
            for (const [i, dab] of dabs) {
                if (line.some((want) => want.index === i)) continue;
                dab.gone = (dab.gone ?? 0) + dt / GONE;
                if (dab.gone >= 1) dabs.delete(i);
            }
            // The lines first, under them all. They hold still, and go with the last note.
            laid += (Number(dabs.size > 0 || (!!course.free && beat < course.beats)) - laid) * (still ? 1 : Math.min(1, dt * 5));
            U.uTrue.value = 0;
            if (laid > 0.01) {
                // The five lines, all alike, in one place for the whole song. The clef and the signature are plain while the count goes, then rest at the very edge.
                for (const step of LINES) if (!isHome(step)) put(3, left + reach * 1.25, levelOf(step), reach * 1.25, 0.8, laid * ink * 0.95, 0, (step * 0.29) % 1);
                for (const { step, long, half, strength } of goldFor(homes.at, { reach, unit })) put(6, left + long, levelOf(step), long, half, laid * strength, 0, 0);
                U.uTrue.value = (left + reach + 24 * unit) / width;
                const early = beat < 0 ? 1 : still ? 0 : Math.max(0, 1 - (beat * course.secondsPerBeat) / 2);
                const plain = laid * (0.5 + 0.45 * early);
                const space = 9.5 * unit;
                const home = staff.clef === 'bass' ? 6 : 2; // the clef's own line
                sign(staff.clef, left + 6 * unit, levelOf(home), space, plain);
                staff.signature.forEach((it) => {
                    const y = levelOf(levelOf(it.step) < 1.5 * space ? it.step - 7 : it.step); // off the picture's top: the same letter lower down
                    const x = left + (Math.abs(it.step - home) < 3 ? 43 : 37) * unit;
                    sign(it.sign, back && y < back.bottom + 1.6 * space ? Math.max(x, back.right + 0.8 * space) : x, y, space, plain); // beside Back, never under it
                });
            }
            // The next one last, over the others.
            for (const [i, dab] of [...dabs].sort((a, b) => b[0] - a[0])) {
                const fork = forks.get(i);
                const x = left + inset + dab.head;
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
            mesh.visible = drawn && count > 0 && shown > 0.01;
            geometry.setDrawRange(0, count * 6);
            for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
        },
        rest() {
            shown = laid = U.uTrue.value = 0;
            dabs.clear();
            mesh.visible = false;
        },
    };
}
