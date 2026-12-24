// The notes to come, at the picture's right edge (docs/kite-game-plan.md, "Reading the height"; Hillel, 2026-12-22: "show the
// upcoming notes kind of pending on the side, and then it comes in a little bit, and then it vanishes"; and 2026-12-23, "move the staff lines to
// the right side", shown both). Each is a dab of the rings' own paint at the height the plane has to be at to sing it, so there's nothing to
// translate: level with the plane is right, over it is higher. They come in from the right, as music is read: the one to sing is the biggest and
// the nearest the plane, the next and the one after smaller, nearer the edge. The same notes as the rings, never more than three (flight-next.js).
// A long note is a long dab, the same note again another dab behind, a rest a wait at the edge. Always level, a bar at one pitch: a syllable that
// slides on through quick notes (`note.slide`) is a bar at the note it starts on, like its ring (Hillel, 2026-12-22: "i dont think they
// should be angled, just show note bars so people know what pitch to sing next"). Caught, a dab floods with light and washes out; missed,
// it dries to a pencil line, as the rings do. A harmony path's is an open outline, never only another color.
// They sit on a music staff that never moves (flight-staff.js; Hillel: "more like music staff ... either on the line or between line"): five dry
// hairs, all alike, a bar on one or between two. For who reads music there's a small clef and the key's signature on a short piece of
// the same staff at the left edge (Hillel, 2026-12-23: "shorter lines on the left side where we put the clef and sharps/flats"), plain while the count goes and half
// as strong for the rest of the song: clef, plane, notes, as one staff that runs behind the picture. A note outside the key has its sign before it. Nobody has to
// read them. A note past the five has its own short line.
// `written` (flight-written.js), for whoever has the Staff view in Sing: real notes in the bars' paint.
//
// `hang` (flight-hang.js, Hillel, 2026-12-23): the one to sing stays at the staff's tip for as long as it's sung, filling with gold, and goes when it's over.
// Without it, a note leaves as it's caught.
//
// Home is shown on it by a line of gold (Hillel, 2026-12-23: "showing the 1/5/8 but with visual, not numbers", then of a gold thread, "for the whole
// line"): at the key's own note, on a line of the staff, in a space or past the five, and a thinner, paler one at its fifth (flight-staff.js, homesOf).
//
//   const notes = flightNotes(U, course, { keep, still, written });   notes.mesh: into the scene
//   notes.update({ state, beat, width, height, left, right, back, heightOf, levelOf, staff, on, dt })     each frame, once the camera is placed
//
// Drawn on the picture before the paper pass, so it's painted on the same sheet; in one mesh, whatever the song. Where a dab wants to
// be comes from the song's beat; `dt` only eases it there.

import * as THREE from 'three';
import { GLYPHS } from './engrave-glyphs.js';
import { OVER } from './flight-world/paint.js';
import { byRank, nowNext } from './flight-next.js';
import { hangsAt, WAITS as WAITS_AT } from './flight-hang.js';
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
const EDGE = 3; // and at least this between the first two and the picture's edge, px on a phone
const STEP = 20; // and each one's head at least this far behind the one before
const POPS = 0.2; // seconds a note that hung there takes to go
const GONE = 0.28; // seconds to wash out, or dry up
const [AT_LEFT, CLEF, SIGNED, FADES] = [6, 33, 41, 1.6]; // px on a phone: the clef from the left edge, its own room, and with a signature beside it; and how much longer its lines are, to run dry past them
const LONG = 38; // a hanging note, px long on a phone
const [SPACE, APART, SPARE] = [17.5, 7, 4]; // written notes: a space of the biggest, what's between two and kept at the edge, px on a phone
const CLOSE = 4; // px on a phone: how near its first line anything of the plane's may come
const QUADS = 300; // a line or a dab is one

/** How far in a note is, 0 at the edge to 1 where it's sung, `seconds` before its time: slowly at first, then it comes. */
export const comesIn = (seconds) => 1 / (1 + Math.max(0, seconds) / PACE);

/** A dab's length, px on a phone, for a note this many seconds long: a quick one is round, a long one plainly long. */
export const longFor = (seconds) => Math.min(84, 30 + 18 * Math.max(0, seconds - 0.35));

/** The room a sign takes before a bar of this size, px on a phone. */
const signRoom = (size) => 13 * Math.max(0.8, size);

/** How long a note's own pitch is held, in beats: a slide's, till it moves on. */
const ownLength = (note) => (note.slide?.[0] ?? note).length;

/** How long a dab is, px on a phone. */
const levelFor = (note, course) => longFor(ownLength(note) * course.secondsPerBeat);

/**
 * How far in from the right edge the notes come, px: clear of the plane and its rings on a phone, near enough to the plane to be seen from it on a wide
 * screen. `right`, px kept clear for a notch or an app's own buttons: the staff gives way to them a little itself, before the plane does.
 */
export const reachFor = (width, height, right = 0) => Math.max(width * 0.26 - right * 0.45, Math.min((width - right) * 0.32, width / 2 - right - height * 0.36));

/** Px to a phone's, on the staff. */
export const unitFor = (width, height, right) => Math.max(0.8, Math.min(1.45, height / 640, reachFor(width, height, right) / 96));

/** Where the clef's own piece of the staff ends, px from the left: the clef and the signature, `left` px clear of a notch. The ribbon keeps to the right of it. */
export const clefTo = ({ width, height, left = 0, right = 0 }, staff) => left + (AT_LEFT + (staff.signature.length ? SIGNED : CLEF)) * unitFor(width, height, right);

/** The clef's own line, a step of the staff. */
const clefOn = (staff) => (staff.clef === 'bass' ? 6 : 2);

/** The height a sign of the key stands at: off the picture's top, the same letter an octave lower. */
const signAt = (step, levelOf, space) => levelOf(levelOf(step) < 1.5 * space ? step - 7 : step);

/** What stands at the left, px down the picture, `[{ from, to, line }, ...]`: the lines and home's (`line`), the clef and the key's signs. For what else must go there (a saved video's name). */
export function takenAtLeft({ width, height, right = 0 }, staff, levelOf, homes = []) {
    const space = 9.5 * unitFor(width, height, right);
    const around = (y, up, down = up, line = false) => ({ from: y - up * space, to: y + down * space, line });
    return [
        ...[...new Set([...LINES, ...homes])].map((step) => around(levelOf(step), 0.6, 0.6, true)),
        around(levelOf(clefOn(staff)), 4.6, 2.6),
        ...staff.signature.map(({ step }) => around(signAt(step, levelOf, space), 1.6)),
    ];
}

/** Where the staff begins, px from the left: its gold line and the notes are all to the right of it. What the ribbon keeps to (flight-plane.js). */
export const startOf = ({ width, height, right = 0 }) => width - right - reachFor(width, height, right) - (GOLD.past + CLOSE) * unitFor(width, height, right);

/** Home's lines, one to each place (`homesOf`), all from the picture's right edge to one length whether the staff has a line there or not: `[{ step, long, half, strength }]`. */
export const goldFor = (homes, { reach, unit = 1 }) => homes.map(({ step, degree }) => {
    const { half, strength } = degree === 5 ? FIFTH : GOLD;
    return { step, long: reach + GOLD.past * unit, half: half * unit, strength };
});

/** The notes shown at `beat`, the first to sing first: the rings' own (flight-next.js). A slide not caught goes with its first pitch: once it has moved on, that isn't what to sing. */
export const toCome = (state, course, beat) => nowNext(course).toSing(state, beat).filter(({ index }) => beat < course.notes[index].beat + ownLength(course.notes[index]));

/**
 * Where their dabs want to be: `[{ index, head, long, size }]`, px from the right edge, `unit` px to a phone's. In the order they're sung,
 * each head behind the one before; the same note again (or its neighbor, which would touch it) wholly behind it.
 */
export function inLine(coming, course, { reach, unit = 1, still = false, signOf = () => null }) {
    let before = null;
    return coming.map(({ index, wait, rank }) => {
        const note = course.notes[index];
        const size = byRank(SIZE, rank);
        const long = levelFor(note, course) * size * unit;
        let head = reach * (still ? byRank([0.9, 0.6, 0.35], rank) : Math.max(byRank(WAITS, rank), comesIn(wait)));
        if (rank < 2) head = Math.max(head, Math.min(reach, long + EDGE * unit)); // whole, as near as the one before leaves room
        const signed = signOf(note) ? signRoom(size) * unit : 0; // its sign is before it: clear of the bar before
        head = Math.min(head, reach - signed);
        if (before) {
            const touches = Math.abs(before.midi - note.midi) < 1.5;
            head = Math.min(head, before.head - STEP * unit, touches ? before.head - before.long - GAP * unit - signed : Infinity);
        }
        before = { head, long, midi: note.midi };
        return { index, head, long, size, rank };
    });
}

// The signs of the staff, each in its own cell: its shape in the red, and a soft edge round it in the green, to be left bare.
const SIGNS = { treble: 'gClef', treble8: 'gClef8vb', bass: 'fClef', sharp: 'accidentalSharp', flat: 'accidentalFlat', natural: 'accidentalNatural', doubleSharp: 'accidentalDoubleSharp', doubleFlat: 'accidentalDoubleFlat' };
const CELL = { width: 96, height: 216, x: 14, y: 122, space: 24 }; // where its own line or space is in the cell, and px to a staff's space
function signSheet(signs) {
    const names = Object.keys(signs);
    const canvas = Object.assign(document.createElement('canvas'), { width: CELL.width * names.length, height: CELL.height });
    const g = canvas.getContext('2d');
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'lighter';
    names.forEach((name, i) => {
        const shape = new Path2D(GLYPHS[signs[name]].d);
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

export function flightNotes(U, course, { keep, still = false, ink = 0.5, shown: drawn = true, written = null, hang = false }) { // `shown: false`, none of it: a picture nobody sings along to
    const signs = { ...SIGNS, ...written?.signs };
    const names = Object.keys(signs);
    const geometry = keep(new THREE.BufferGeometry());
    const places = new Float32Array(QUADS * 12);
    const spots = new Float32Array(QUADS * 16); // px from the dab's middle, and half its length and height
    const looks = new Float32Array(QUADS * 16); // 0 a dab, 1 a harmony's, 2 a pencil line, 3 a line of the staff, 4 a note's own short one, 5 a clef or a sign, 6 home's own line; of a written note, 7 a sign, 8 a straight line, 9 an arc; its strength, its light, its seed (a written note's: 0 the bare paper round it, 1 its paint, 2 a line in ink, 3 the harmony's paint)
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    geometry.setAttribute('aSpot', new THREE.BufferAttribute(spots, 4));
    geometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 4));
    const holds = new Float32Array(QUADS * 8); // a note's that hangs: how gold it is, and how much of it is filled; a written one's: px from here to where the filling ends
    geometry.setAttribute('aHold', new THREE.BufferAttribute(holds, 2));
    geometry.setIndex(Array.from({ length: QUADS }, (_, i) => [0, 1, 2, 2, 1, 3].map((j) => i * 4 + j)).flat());
    const material = keep(new THREE.ShaderMaterial({
        ...OVER,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { ...U, uSigns: { value: keep(signSheet(signs)) } },
        vertexShader: /* glsl */ `attribute vec4 aSpot, aLook; attribute vec2 aHold; varying vec4 vSpot, vLook; varying vec2 vHold; void main() { vSpot = aSpot; vLook = aLook; vHold = aHold; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D uNoise, uSigns; uniform float uNight, uDusk; uniform vec3 uLightColor; varying vec4 vSpot, vLook; varying vec2 vHold;
${VIOLET}
void main() {
    vec2 p = vSpot.xy, h = vSpot.zw;
    float fork = vLook.x > 0.5 && vLook.x < 1.5 ? 1.0 : 0.0, seed = vLook.w;
    float night = mix(lilac(uNight), smoothstep(0.35, 0.85, uNight), fork);
    vec4 n = texture2D(uNoise, p * 0.011 + seed);
    vec4 w = textureLod(uNoise, vec2(p.x * 0.0016 + seed * 1.7, seed), 2.0); // how the hand went
    vec3 bare = mix(vec3(1.0, 0.98, 0.92), vec3(0.93, 0.89, 0.84), night); // left round it, so it stands off grass, stone, snow and lit windows alike
    vec3 gilt = mix(vec3(0.98, 0.68, 0.12), vec3(1.0, 0.79, 0.38), night) * (0.9 + 0.2 * n.g); // the held ring's own gold
    vec3 c; float a;
    if (vLook.x > 6.5) {
        // A written note, in the bars' own violet: its bare paper (or by night its ink) first, the paint over it.
        float shape, halo;
        if (vLook.x < 7.5) {
            vec2 sign = texture2D(uSigns, p).rg;
            shape = smoothstep(0.35, 0.65, sign.r);
            halo = smoothstep(0.1, 0.6, sign.g);
        } else {
            float d;
            if (vLook.x < 8.5) d = max(abs(p.x) - h.x, abs(p.y) - h.y);
            else {
                float t = p.x / h.x;
                d = abs(t) > 1.0 ? 9.0 : abs(p.y - (1.0 - t * t) * h.y * 1.6 + h.y * 0.6) - 0.35 - 0.95 * (1.0 - t * t);
            }
            shape = 1.0 - smoothstep(-0.45, 0.45, d);
            halo = 1.0 - smoothstep(1.0, 2.6, d);
        }
        vec4 g = texture2D(uNoise, gl_FragCoord.xy * 0.006 + 0.3);
        vec3 paint = mix(violet(vec3(0.337, 0.212, 0.635), uDusk) * mix(vec3(1.0), uLightColor, 0.15), LILAC, night) * (0.86 + 0.28 * g.g);
        if (vLook.w > 2.5) paint = mix(vec3(0.05, 0.46, 0.47), vec3(0.56, 0.94, 0.86), night) * (0.86 + 0.28 * g.g); // the harmony's own
        float full = smoothstep(-1.0, 1.0, vHold.y);
        paint = mix(paint, mix(mix(paint, bare, 0.4), gilt * mix(0.86, 1.0, night), vHold.x), full);
        paint = mix(paint, vec3(1.0, 0.95, 0.80), 1.2 * vHold.x * (1.0 - vHold.x) * full);
        paint = mix(paint, vec3(1.0, 0.96, 0.8), vLook.z);
        if (vLook.w > 1.5 && vLook.w < 2.5) { c = mix(vec3(1.0, 0.98, 0.92), vec3(0.17, 0.12, 0.22), shape); a = max(shape, halo * 0.6); }
        else if (vLook.w > 0.5) { c = paint; a = shape; }
        else { c = mix(bare, NIGHT_INK, max(night * 0.85, smoothstep(0.5, 0.85, vLook.z) * 0.5)); a = halo * 0.92; }
        a *= smoothstep(-0.15, 0.1, vLook.y - g.a * 0.6 * (1.0 - vLook.y));
    } else if (vLook.x > 5.5) {
        // Home's line: a thread of gold with a fine ink edge and bare paper round it, crisp all the way, run out to a point where the others run dry.
        float left = h.x - p.x;
        float gold = left < 0.0 ? length(vec2(left, p.y)) : abs(p.y) - h.y * sqrt(min(1.0, left / (h.x * 0.5)));
        float ink = gold - 0.8;
        c = mix(vec3(0.17, 0.12, 0.22), mix(vec3(0.88, 0.62, 0.17), vec3(1.0, 0.87, 0.50), smoothstep(0.4, -0.6, p.y / h.y)), 1.0 - smoothstep(-0.35, 0.35, gold)); // lit from above
        float body = 1.0 - smoothstep(-0.35, 0.35, ink);
        c = mix(vec3(1.0, 0.98, 0.92), c, body);
        a = max(body, (1.0 - smoothstep(0.5, 1.6, ink)) * 0.9);
    } else if (vLook.x > 4.5) {
        // A clef or a sign, in the lines' own ink with bare paper left round it; at night the other way about, pale with ink round it, as the bars turn.
        vec2 sign = texture2D(uSigns, p).rg;
        float body = smoothstep(0.35, 0.65, sign.r);
        c = mix(mix(vec3(1.0, 0.98, 0.92), vec3(0.17, 0.12, 0.22), body), mix(NIGHT_INK, LILAC, body), night);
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
        // Filled from the tip back, as it's held: gold for a voice in tune, else the same paint thinned.
        float full = vHold.y < 0.001 ? 1.0 : 1.0 - smoothstep(-0.03, 0.03, (1.0 - along) - vHold.y * 0.86 + (bristle - 0.5) * 0.08); // full only as it goes: the brush runs dry over its last part
        c = mix(c, mix(mix(c, bare, vHold.y < 0.001 ? 0.0 : 0.45), gilt, vHold.x), full);
        c = mix(c, vec3(1.0, 0.95, 0.80), 1.8 * vHold.x * (1.0 - vHold.x) * full); // through light, never through the brown between violet and gold
        ink = mix(ink, vec3(0.42, 0.20, 0.08), vHold.x * (1.0 - night * 0.6));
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
    const ends = course.free ? course.beats : Math.max(0, ...course.notes.map(({ beat, length }) => beat + length)); // the last note's end
    let laid = 0; // how much of the staff is in: all of it till then
    let count = 0;
    const tone = [0, 0]; // of what's being put: how gold, and how much of it is filled (a written one: to where, px from the left)
    let squeeze = 1; // how much smaller written notes are, to fit
    let homes = { staff: null, at: [] }; // where home is, in the key it's sung in
    let size = { width: 1, height: 1 };

    /** Where a note that hangs is, how big and how full (flight-hang.js). */
    function hung(one, place, { reach, unit, still: quiet, signOf }) {
        const { index, note, brief, held } = one;
        const at = quiet ? (held >= 0 ? 1 : place ? [1, 0.5, 0.12][Math.min(2, place)] : 0.5) : one.in;
        const near = Math.max(0, (at - 0.12) / 0.88);
        const lands = Math.max(0, (near - 0.43) / 0.57); // from where it waits its turn to the tip
        const mine = SIZE[2] + (SIZE[1] - SIZE[2]) * Math.min(1, near / 0.43) + (SIZE[0] - SIZE[1]) * lands;
        const full = (LONG - 14 * brief) * unit; // every note's at the tip, whatever its length
        const long = (longFor(note.length * course.secondsPerBeat) * unit * (1 - lands) + full * lands) * mine; // waiting, a long one is seen to be long; it gathers as it lands
        const head = Math.min(reach * at, reach - (signOf(note) ? signRoom(mine) * unit : 0));
        return { index, head, long, size: mine, rank: Math.max(0, 1 - lands) + (place > 1 ? 1 : 0), wait: Math.max(0, -held), at: one, spent: held > 0 ? one.spent * (1 - brief) : 0 };
    }

    /** One dab or line, `x` its head, px from the right edge, and `y` its middle, `long` and `half` its own. */
    function put(kind, x, y, long, half, strength, light, seed) {
        const [far, tall] = [long / 2 + 6, half + 6];
        const middle = size.width - (x - long / 2);
        quad(middle + far, middle - far, y - tall, y + tall, -far, far, -tall, tall, long / 2, half, kind, strength, light, seed);
    }

    /** A line of the clef's piece, from the picture's left edge to `to`, run dry the way the others are, at its other end. */
    function short(kind, to, y, half, strength, seed) {
        const [far, tall] = [to / 2 + 6, half + 6];
        quad(-6, to + 6, y - tall, y + tall, -far, far, -tall, tall, to / 2, half, kind, strength, 0, seed);
    }

    /**
     * An upright box, from `x` to `toX` and `y` to `toY` px from the top left; what the shader is told runs from `u` to `toU` and `v` to `toV`
     * across it, with `a` and `b` the same all over. Straight into the buffers: it's every shape, every frame.
     */
    function quad(x, toX, y, toY, u, toU, v, toV, a, b, kind, strength, light, how) {
        if (count >= QUADS || strength < 0.01) return;
        for (let j = 0; j < 4; j += 1) {
            const at = count * 4 + j;
            const far = j % 2;
            const low = j > 1;
            places[at * 3] = ((far ? toX : x) / size.width) * 2 - 1;
            places[at * 3 + 1] = 1 - ((low ? toY : y) / size.height) * 2;
            places[at * 3 + 2] = 0;
            spots[at * 4] = far ? toU : u;
            spots[at * 4 + 1] = low ? toV : v;
            spots[at * 4 + 2] = a;
            spots[at * 4 + 3] = b;
            looks[at * 4] = kind;
            looks[at * 4 + 1] = strength * shown;
            looks[at * 4 + 2] = light;
            looks[at * 4 + 3] = how;
            holds[at * 2] = tone[0];
            holds[at * 2 + 1] = kind > 6.5 ? tone[1] - (far ? toX : x) : tone[1];
        }
        count += 1;
    }

    /** A clef or a sign, its own line or space at `y` and its left edge at `x`, `space` px to a staff's space. `paint`, `[light, how]`: a written note's, in the bars' paint (flight-written.js). */
    function sign(name, x, y, space, strength, paint = null) {
        const cell = names.indexOf(name);
        if (cell < 0) return;
        const k = space / CELL.space;
        const wide = CELL.width * names.length;
        const left = x - CELL.x * k;
        const top = y - CELL.y * k;
        quad(left, left + CELL.width * k, top + CELL.height * k, top, (cell * CELL.width) / wide, ((cell + 1) * CELL.width) / wide, 0, 1, 0, 0, paint ? 7 : 5, strength, paint ? paint[0] : 0, paint ? paint[1] : 0);
    }

    /** What a written note is drawn with: the signs, a straight line by its middle and half its size, and an arc from `x` to `to`, `tall` past its ends. */
    const pen = {
        sign,
        line(x, y, wide, tall, strength, light, how) {
            const [far, high] = [wide + 4, tall + 5];
            quad(x - far, x + far, y - high, y + high, -far, far, -high, high, wide, tall, 8, strength, light, how);
        },
        arc(x, to, y, tall, strength, light, how) {
            const [half, high] = [(to - x) / 2, Math.abs(tall) * 1.4 + 5];
            const far = half + 4;
            quad(x + half - far, x + half + far, y - high, y + high, -far, far, -high, high, half, tall, 9, strength, light, how);
        },
    };

    /**
     * Written notes, from where the clef ends on: the one to sing nearest the plane, those after it to its right. The first two are always whole
     * (flight-written.js, `fitted`), the third only where there's room for all of it.
     */
    function write(line, { state, beat, staff, heightOf, levelOf, from, to, unit, still: held, dt }) {
        const space = SPACE * unit;
        const sizeOf = (dab) => 0.34 + 0.66 * dab.size;
        const waysOf = (i) => {
            const fork = forks.get(i);
            if (!fork) return [{ note: course.notes[i], turned: null, share: 1 }];
            const up = course.notes[i].midi > fork.midi;
            return [{ note: course.notes[i], turned: up, share: 1 - (1 - OTHER) * state.lane }, { note: fork, turned: !up, share: 1 - (1 - OTHER) * (1 - state.lane), harmony: true }];
        };
        const about = (i) => {
            const [tune, harmony] = waysOf(i).map((way) => ({ ...way, heads: written.headsOf(way.note) }));
            const longest = harmony && harmony.heads.length > tune.heads.length ? harmony : tune;
            const wide = (one, range) => written.widthOf(one.heads, written.partOf(one.heads, range, longest.heads), staff, one.turned) * one.share;
            return { heads: longest.heads, size: sizeOf(dabs.get(i)), wide: (range) => Math.max(wide(tune, range), harmony ? wide(harmony, range) : 0) };
        };
        const [first, next] = line;
        const fit = first && written.fitted(about(first.index), next ? about(next.index) : null, { room: to - from, gap: APART * unit, space, beat });
        if (first) squeeze = held || fit.scale < squeeze ? fit.scale : squeeze + (fit.scale - squeeze) * Math.min(1, dt * 6);
        let at = from;
        line.forEach((want, place) => {
            const dab = dabs.get(want.index);
            const one = about(want.index);
            const range = [fit.first, fit.next][place] ?? { from: 0, to: one.heads.length };
            const wide = one.wide(range) * one.size * space * squeeze;
            if (!place) {
                // It waits a little way in and comes to the staff's start on its beat, where there's room to.
                const both = wide + (next ? APART * unit + about(next.index).wide(fit.next) * about(next.index).size * space * squeeze : 0);
                at += Math.max(0, Math.min(to - from - both, (to - from) * 0.2 * (1 - (held ? byRank([1, 0.6, 0.35], want.rank) : comesIn(want.wait)))));
            }
            const fresh = dab.x === undefined;
            if (fresh) Object.assign(dab, { x: at + (held ? 0 : 14 * unit), from: range.from, to: range.to });
            if (range.from !== dab.from) {
                dab.x += (one.wide({ from: dab.from, to: one.heads.length }) - one.wide({ from: range.from, to: one.heads.length })) * one.size * space * squeeze; // what's been sung goes, and the rest slides up
                dab.from = range.from;
            }
            const ease = held ? 1 : Math.min(1, dt * 9);
            // One that hangs is at the staff's start on its beat, from its place in the row, while the one before is still going.
            const lands = hang ? Math.max(0, (want.at.in - WAITS_AT) / (1 - WAITS_AT)) : 0;
            const row = hang && !place ? from + (to - from) * 0.24 : at;
            if (hang && !held) dab.x = row + (from - row) * lands;
            else dab.x += (at - dab.x) * ease;
            dab.to = dab.to > range.to ? range.to : dab.to + (range.to - dab.to) * ease;
            dab.whole = place < 2 ? 1 : Math.max(0, Math.min(1, (to - at - wide) / 6));
            dab.span = wide;
            at += wide + APART * unit;
        });
        for (const [i, dab] of dabs) {
            if (dab.x === undefined) continue;
            const gone = dab.gone ?? 0;
            const caught = { true: state.rings[i].state === 'other', false: state.rings[i].state === 'through' };
            const { heads } = about(i);
            // Of one shortened to fit, only the heads that are there fill (`fitted`).
            const [one, last] = [heads[dab.from], heads[Math.max(dab.from, Math.min(heads.length, Math.ceil(dab.to)) - 1)]];
            const filled = one === heads[0] && last === heads.at(-1) ? dab.spent : Math.min(1, Math.max(0, (beat - one.beat) / (last.until - one.beat)));
            for (const { note, turned, share, harmony = false } of waysOf(i)) {
                const lit = forks.has(i) && state.lane > 0.5 === harmony ? dab.light : forks.has(i) ? 0 : dab.light;
                const part = written.partOf(written.headsOf(note), { from: dab.from, to: dab.to > heads.length - 0.02 ? heads.length : dab.to }, heads);
                const mine = !forks.has(i) || state.lane > 0.5 === harmony; // of two ways, the one being sung
                tone[0] = mine ? (dab.gold ?? 0) : 0;
                tone[1] = mine && dab.spent ? dab.x + dab.span * share * filled : -1e3;
                written.draw(pen, note, dab.x - (held ? 0 : gone * 8 * unit), {
                    space: space * sizeOf(dab) * share * squeeze * (dab.swell ?? 1), staff, heightOf, levelOf, turned, harmony, ...part,
                    strength: dab.strength * (1 - gone) * dab.whole, light: gone && caught[harmony] ? 0.8 : lit,
                });
                tone[0] = tone[1] = 0;
            }
        }
    }

    return {
        mesh,
        /** How much of the staff is in, 0 to 1. */
        get laid() {
            return laid * shown;
        },
        /**
         * `heightOf(midi)`: where the plane is on the screen singing it, px from the top, the same all through the song. `left`, `right`: px kept clear for a
         * notch. `back`: the corner of the button at the top left, `{ right, bottom }`, for the signature to stand beside. `staff`: the course's,
         * and `levelOf(step)` where a place on it is.
         */
        update({ state, beat, width, height, left = 0, right = 0, back = null, heightOf, levelOf, staff, hold = null, on = 1, dt = 0 }) {
            size = { width, height };
            shown = still ? on : shown + (on - shown) * Math.min(1, dt * 6);
            count = 0;
            const reach = reachFor(width, height, right);
            const unit = unitFor(width, height, right);
            const onFork = state.lane > 0.5;
            const early = beat < 0 ? 1 : still ? 0 : Math.max(0, 1 - (beat * course.secondsPerBeat) / 2);
            const coming = hang ? hangsAt(course, beat) : written ? nowNext(course).toSing(state, beat) : toCome(state, course, beat);
            const line = hang ? coming.map((one, place) => hung(one, place, { reach, unit, still, signOf: staff.signOf })) : inLine(coming, course, { reach, unit, still, signOf: staff.signOf }).map((want, i) => ({ ...want, wait: coming[i].wait }));
            if (homes.staff !== staff) homes = { staff, at: homesOf(course, staff) };
            const isHome = (step) => homes.at.some((one) => one.step === step); // its line is gold, so no other is drawn there
            const signed = (dab) => signRoom(dab.size) * unit;
            const mark = (kind, index, note, x, dab, scale, ...how) => {
                const px = unit * dab.size * scale;
                const long = hang ? dab.long * scale : levelFor(note, course) * px;
                for (const step of staff.ledgers(note.midi)) if (!isHome(step)) put(4, x + 9 * unit, levelOf(step), long + 18 * unit, 0.8, how[0] * 0.75, 0, 0.3);
                sign(staff.signOf(note), width - x - signed(dab), heightOf(note.midi), 11 * unit * Math.max(0.75, dab.size), how[0]);
                const at = hang && note.slide && beat > note.beat ? midiAt(note, Math.min(beat, note.beat + note.length)) : note.midi;
                const mine = !forks.has(index) || onFork === (kind === 1); // of two ways, the one being sung
                [tone[0], tone[1]] = mine ? [dab.gold ?? 0, dab.spent ?? 0] : [0, 0];
                put(kind, x, heightOf(at), long, HALF * px * (dab.swell ?? 1), ...how);
                tone[0] = tone[1] = 0;
            };
            line.forEach((want, place) => {
                let dab = dabs.get(want.index);
                if (!dab) dabs.set(want.index, (dab = { head: want.head - (still ? 0 : 16 * unit), size: want.size, strength: 0, light: 0 }));
                const ease = Math.min(1, dt * 9);
                dab.head += (want.head - dab.head) * (still || hang ? 1 : ease);
                dab.size += (want.size - dab.size) * (still || hang ? 1 : ease);
                if (hang) {
                    const mine = hold?.note && (hold.note === course.notes[want.index] || hold.note === forks.get(want.index));
                    const gold = mine ? hold.on * (1 - want.at.brief) : 0;
                    dab.gold = (dab.gold ?? 0) + (gold - (dab.gold ?? 0)) * Math.min(1, dt * (gold > (dab.gold ?? 0) ? 10 : 2.5)); // slow to leave: a voice that wavers isn't told so twice
                    Object.assign(dab, { long: want.long * (1 - 0.14 * want.at.press), spent: want.spent, swell: 1 + (written ? 0.1 : 0.2) * want.at.press, quick: want.at.again });
                }
                dab.strength += (byRank(STRENGTH, want.rank) - dab.strength) * ease;
                const near = place === 0 && (onFork && forks.has(want.index) ? Math.abs(state.y - midiAt(forks.get(want.index), beat)) <= course.tolerance : level(state, course, want.index, beat));
                dab.light += ((near ? 0.35 : 0) - dab.light) * Math.min(1, dt * 10); // level with it: it warms, as the ring fills
            });
            for (const [i, dab] of dabs) {
                if (line.some((want) => want.index === i)) continue;
                dab.gone = (dab.gone ?? 0) + dt / (hang ? POPS * (dab.quick ? 0.6 : 1) : GONE);
                if (dab.gone >= 1) dabs.delete(i);
            }
            // The lines first, under them all. They hold still, and go once the last note is over, caught or not.
            laid += (Number(dabs.size > 0 || beat < ends) - laid) * (still ? 1 : Math.min(1, dt * 5));
            U.uTrue.value = U.uClef.value = 0;
            if (laid > 0.01) {
                // The five lines, all alike, in one place for the whole song.
                for (const step of LINES) if (!isHome(step)) put(3, right + reach * 1.25, levelOf(step), right + reach * 1.25, 0.8, laid * ink * 0.95, 0, (step * 0.29) % 1);
                for (const { step, long, half, strength } of goldFor(homes.at, { reach, unit })) put(6, right + long, levelOf(step), right + long, half, laid * strength, 0, 0);
                U.uTrue.value = (right + reach + 24 * unit) / width;
                // The clef's own piece of the staff, at the left: the same lines at the same heights, only as long as it needs, so it's one staff that runs behind the picture.
                const space = 9.5 * unit;
                const most = clefTo({ width, height, left, right }, staff);
                const beside = (y) => !!back && y < back.bottom + 1.6 * space; // up there the button is over it
                const past = back && staff.signature.length ? Math.max(most, back.right + 1.9 * space) : most;
                const longAt = (y) => (beside(y) ? past : most) * FADES;
                for (const step of LINES) if (!isHome(step)) short(3, longAt(levelOf(step)), levelOf(step), 0.8, laid * ink * 0.95, (step * 0.29) % 1);
                for (const { step, half, strength } of goldFor(homes.at, { reach, unit })) short(6, longAt(levelOf(step)) * 0.85, levelOf(step), half, laid * strength, 0);
                U.uClef.value = (past * FADES) / width;
                const plain = laid * (0.5 + 0.45 * early);
                const home = clefOn(staff);
                const edge = left + AT_LEFT * unit;
                sign(staff.clef, edge, levelOf(home), space, plain);
                staff.signature.forEach((it) => {
                    const y = signAt(it.step, levelOf, space);
                    const x = edge + (Math.abs(it.step - home) < 3 ? 37 : 31) * unit;
                    sign(it.sign, beside(y) ? Math.max(x, back.right + 0.8 * space) : x, y, space, plain); // beside the button, never under it
                });
            }
            const [first] = line;
            if (written) {
                write(line, { state, beat, staff, heightOf, levelOf, from: width - right - reach, to: width - right - SPARE * unit, unit, still, dt });
                this.end = { index: first?.index ?? null, x: first ? width - dabs.get(first.index).x : 0, past: 0, full: right + reach, stem: true };
            } else {
                // The next one last, over the others.
                for (const [i, dab] of [...dabs].sort((a, b) => b[0] - a[0])) {
                    const fork = forks.get(i);
                    const x = right + dab.head;
                    const seed = (i * 0.37) % 1;
                    if (dab.gone === undefined) {
                        // Two ways to fly: the one the plane is on is the big one.
                        const other = (lane) => 1 - (1 - OTHER) * lane;
                        const [tune, harmony] = fork ? [other(state.lane), other(1 - state.lane)] : [1, 0];
                        if (fork) mark(1, i, fork, x, dab, harmony, dab.strength, onFork ? dab.light : 0, seed);
                        mark(0, i, course.notes[i], x, dab, tune, dab.strength, fork && onFork ? 0 : dab.light, seed);
                        continue;
                    }
                    const harmony = fork && state.rings[i].state === 'other';
                    const note = harmony ? fork : course.notes[i];
                    const caught = harmony || state.rings[i].state === 'through';
                    if (caught || state.rings[i].state === 'ahead') mark(harmony ? 1 : 0, i, note, x + (still ? 0 : 8 * dab.gone * unit), dab, still ? 1 : 1 + 0.2 * dab.gone, dab.strength * (1 - dab.gone), caught ? 0.85 : dab.light, seed); // or its slide has moved on, its ring still to catch
                    else put(2, x, heightOf(note.midi), hang ? dab.long : levelFor(note, course) * unit * dab.size, 1.3, 1 - dab.gone, 0, seed);
                }
                // Where the bar to sing ends, px from the right edge, for the voice's own mark beside it (flight-way.js); `past`, what a sign before it takes; `full`, where one ends when it's sung.
                const sung = first && (onFork ? forks.get(first.index) ?? course.notes[first.index] : course.notes[first.index]);
                this.end = { index: first?.index ?? null, x: first ? right + dabs.get(first.index).head : 0, past: first && staff.signOf(sung) ? signed(dabs.get(first.index)) : 0, full: right + reach, stem: false };
            }
            mesh.visible = drawn && count > 0 && shown > 0.01;
            geometry.setDrawRange(0, count * 6);
            for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
        },
        rest() {
            shown = laid = U.uTrue.value = 0;
            squeeze = 1;
            dabs.clear();
            mesh.visible = false;
        },
    };
}
