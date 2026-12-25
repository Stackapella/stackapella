// What a sung line leaves in the sky (docs/fly-worlds-plan.md, "A line's own light"): the rings caught hang on the plane's tail (flight-bangles.js); the line's last
// one, caught, has them draw together and shine, and that light goes up and opens over the hills as one soft sheet of the northern lights, the voice running through it as it's sung, and melts back
// into the painting. The first line's is a shimmer, the last the widest, the fireworks coming up under it. A ring missed takes nothing away, and a last ring
// missed just leaves the sky as it is. A picture and nothing more: no points hang on it.
//
// It's painted by the same hand as the northern lights (northern.js), but it isn't them: theirs is the whole sky, over your head and down to the lake, for half a
// minute at the end of the flight; this is one low sheet, a breath long, with the rings' gold at its hem and none of the rose. The last line leaves
// the sky to them, and so does every line under the winter's own.
//
//   const lines = lineLights(scene, U, { course, bake, keep, still, phone, aspect, seed, north });
//   lines({ state, beat, dt, camera, plane, night, tier })      each frame, after the northern lights' own; `state` null once the song's over
//   gatheredAt(course, rings, beat)                             pure: `{ line, let }`: the line being sung, and whether its light has been let go

import * as THREE from 'three';
import { CURTAINS, HANGS, inksOf, MELTS, PACE, SHEETS } from './northern.js';
import { OVER } from './paint.js';
import { dice } from './worlds.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));

const OPENS = 1.05; // seconds it takes to open
const GOES = 0.9; // and to melt
const INTO = 0.3; // it's gone so long after the next line begins, high over its ring: some songs leave no breath between two lines
const LINGERS = [0.9, 1.9]; // the song's last one waits so long for the fireworks to come up under it, and takes so long to go
const RISES = 0.34; // seconds a thread of it takes from the plane to the sky
const AHEAD = 1.6; // seconds before a line's last ring that its sheet is begun

/** The lines of a song: `{ from, to, rings: [index], last }`, by the beat. */
const linesOf = (course) =>
    course.phrases
        .map(([from, to]) => ({ from, to, rings: course.notes.map((note, i) => [note, i]).filter(([note]) => note.beat >= from - 0.01 && note.beat < to - 0.01).map(([, i]) => i) }))
        .filter(({ rings }) => rings.length)
        .map((line) => ({ ...line, last: line.rings.at(-1) }));

const lined = new WeakMap();
const lines = (course) => lined.get(course) ?? lined.set(course, linesOf(course)).get(course);

/** The line at `beat`, and whether its last ring has been caught, which lets its light go, whatever was missed before it. */
export function gatheredAt(course, rings, beat) {
    const all = lines(course);
    const line = Math.max(0, all.findLastIndex(({ from }) => beat >= from - 0.5));
    return { line, let: rings[all[line].last].state === 'through' };
}

export function lineLights(scene, U, { course, bake, keep, still = false, phone = false, aspect = 1, seed = 0, north = false }) {
    const all = lines(course);
    const [across, up, turns] = SHEETS[phone ? 'phone' : 'wide'];
    const sheets = [0, 1, 2].map(() => bake.sheet(across, up, { fine: true }));
    if (sheets.some((sheet) => !sheet)) return null;
    const as = { value: new THREE.Vector4() };
    const own = { value: new THREE.Vector2(1, 0) };
    const paint = keep(bake.brush(CURTAINS, { uNoise: U.uNoise, uAs: as, uOwn: own, uInks: inksOf() }));
    // A touch of it on each sheet before the song: nothing is made ready in the middle of it.
    as.value.set(HANGS.game[aspect > 1 ? 1 : 0][0], 0.6, 0.6, 0);
    sheets.forEach((sheet) => paint(sheet, 0, 0.02));
    const roll = dice(seed ^ 0x6c696e);
    const hangs = HANGS.game[aspect > 1 ? 1 : 0];
    const turned = Math.floor(roll() * hangs.length);

    // The thread of light that goes up from the plane as it's let go: one strip, bowed on its way.
    const strip = keep(new THREE.PlaneGeometry(1, 1, 1, 24));
    const thread = new THREE.Mesh(strip, keep(new THREE.ShaderMaterial({
        ...OVER, depthTest: false, side: THREE.DoubleSide,
        uniforms: { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uBow: { value: new THREE.Vector3() }, uK: { value: 0 }, uNight: U.uNight },
        vertexShader: /* glsl */ `uniform vec3 uFrom, uTo, uBow; uniform float uK; varying vec2 vAt;
vec3 way(float t) { return normalize(mix(mix(uFrom, uBow, t), mix(uBow, uTo, t), t)); }
void main() {
    float head = min(1.0, uK * 1.7), tail = clamp(uK * 1.7 - 0.7, 0.0, 1.0), k = position.y + 0.5, t = mix(tail, head, k);
    vec3 d = way(t), on = way(t + 0.01) - way(t - 0.01), side = normalize(cross(on, d));
    vAt = vec2(position.x * 2.0, k);
    gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + (d + side * position.x * (0.012 + 0.05 * t) * smoothstep(0.0, 0.3, k)) * 40.0, 1.0);
}`,
        fragmentShader: /* glsl */ `uniform float uK, uNight; varying vec2 vAt; void main() {
    float a = pow(1.0 - min(1.0, abs(vAt.x)), 1.6) * smoothstep(0.0, 0.7, vAt.y) * (1.0 - smoothstep(0.8, 1.0, vAt.y + 0.1 * vAt.x * vAt.x)) * (1.0 - smoothstep(0.55, 1.0, uK));
    vec3 c = mix(mix(vec3(0.16, 0.74, 0.66), vec3(0.42, 0.90, 0.84), uNight), mix(vec3(1.0, 0.86, 0.36), vec3(1.0, 0.94, 0.7), uNight), smoothstep(0.45, 1.0, vAt.y));
    if (a < 0.01) discard; gl_FragColor = vec4(c, a); }`,
    })));
    thread.frustumCulled = false;
    thread.renderOrder = 5; // behind the ring and the plane
    thread.visible = false;
    scene.add(thread);

    let open = null; // the one that's open: `{ line, since, over, much, tall }`
    let seen = all.map(() => false); // which have been let go, or were gone past before we came
    let was = null; // the beat before this one
    let turn = 0;
    let melting = 0;
    let ready = { line: -1, part: 0 }; // the sheet a line opens on, painted a part at a time while it's still being sung
    const eye = new THREE.Vector3();
    const kept = { how: null, sheets: null };

    const shut = () => {
        open = null;
        thread.visible = false;
        U.uVeil.value.x = 0;
        U.uNorth.value.x = 0;
        if (kept.how) U.uNorthHow.value.copy(kept.how);
        if (kept.sheets) [U.uNorthSheet.value, U.uNorthWas.value, U.uNorthMelt.value] = kept.sheets;
    };
    /** How grand a line's is, 0 to 1: more for each line sung, and for each ring of it caught (`more`, the last one too, before it is). */
    const grandOf = (line, state, more = 0) => {
        const { rings } = all[line];
        const share = Math.min(1, (rings.filter((i) => state.rings[i].state === 'through').length + more) / rings.length);
        return (0.4 + 0.6 * (all.length > 1 ? line / (all.length - 1) : 1)) * (0.45 + 0.55 * share);
    };
    const shapeOf = (grand) => ({ tall: 0.45 + 1.15 * grand, near: 0.55 + 0.35 * grand });
    const hung = (line) => hangs[(turned + line) % hangs.length];
    const setAs = ({ line, tall, near }, since) => as.value.set(hung(line) + (still ? 0 : PACE * 1.6 * since), near, tall, 0);

    /** What the singer has done since: a line's last ring caught lets its light go; before that its sheet is made ready. */
    function sung({ state, beat, dt, camera, plane, night }) {
        if (was === null || beat < was - 0.01 || beat > was + 2) { // come to in the middle, or gone back
            seen = all.map(({ last }) => state.rings[last].state === 'through' && course.notes[last].beat < beat - 1);
            if (open) shut();
        }
        was = beat;
        const spb = course.secondsPerBeat;
        all.forEach(({ last, rings, to }, line) => {
            if (seen[line] || state.rings[last].state !== 'through') return;
            seen[line] = true;
            if ((north && to > course.beats - 8) || U.uAurora?.value > 0.05) return; // the sky's already theirs, or the winter's own
            const end = line === all.length - 1;
            const grand = grandOf(line, state);
            own.value.y = 1 - clamp(night * 1.4);
            if (!open) Object.assign(kept, { how: U.uNorthHow.value.clone(), sheets: [U.uNorthSheet.value, U.uNorthWas.value, U.uNorthMelt.value] });
            eye.copy(plane).sub(camera.position);
            const at = [eye.x / -eye.z, Math.max(0.02, eye.y / -eye.z)];
            const lasts = end ? (course.beats - beat) * spb + LINGERS[0] : Math.min(4, Math.max(0.55, (all[line + 1].from - beat) * spb + INTO - GOES));
            open = { line, since: 0, lasts, goes: end ? LINGERS[1] : GOES, much: 0.6 + 0.45 * grand + 0.3 * own.value.y, wide: 0.9 + 0.35 * grand, ...shapeOf(grand) };
            if (ready.line !== line || ready.part < turns) {
                setAs(open, 0);
                paint(sheets[0]);
            }
            ready = { line: -1, part: 0 };
            turn = 0;
            melting = 0;
            const { uFrom, uTo, uBow } = thread.material.uniforms;
            uFrom.value.copy(eye).normalize();
            const [x, y] = [at[0] - 0.05, at[1] + 0.3]; // up and to the left, always: the word being sung is at the ring's right
            uTo.value.set(x, y, -1).normalize();
            U.uVeilAt.value.set(x, y, 0); // it opens from where the thread comes to it
            uBow.value.set((at[0] + x) / 2 - 0.09, (at[1] + y) / 2 + 0.02, -1).normalize();
        });
        if (open) return;
        const line = all.findIndex(({ last }, i) => !seen[i] && state.rings[last].state === 'ahead');
        if (line < 0 || (course.notes[all[line].last].beat - beat) * spb > AHEAD || (ready.line === line && ready.part >= turns)) return;
        if (ready.line !== line) ready = { line, part: 0, wait: 0, shape: { line, ...shapeOf(grandOf(line, state, 1)) } };
        ready.wait -= dt;
        if (ready.wait > 0) return;
        own.value.y = 1 - clamp(night * 1.4);
        setAs(ready.shape, 0);
        paint(sheets[0], ready.part / turns, (ready.part + 1) / turns);
        Object.assign(ready, { part: ready.part + 1, wait: 0.15 });
    }

    /** The light as it is now. */
    function shown(state, dt, tier, voice, camera, plane) {
        open.since += dt;
        const { since, lasts, goes, much, wide } = open;
        const gone = (since - lasts) / goes;
        if (gone >= 1) return shut();
        const held = 0.72 + 0.28 * voice;
        const opens = still ? 9 : 0.06 + (wide + 0.34) * (1 - (1 - clamp((since - RISES * 0.8) / OPENS)) ** 1.5);
        U.uVeil.value.set(1, opens, own.value.y);
        U.uVeilAt.value.z = still ? 0 : since;
        for (let i = 0; i < 12; i++) U.uVeilVoice.value[i] = still || !state?.wave ? 0 : Math.tanh(state.wave.at(i / 12) / 0.3) + 0.35 * state.wave.flow(i / 12);
        U.uNorth.value.set(much * held * (still ? ease(since / 0.4) : ease(since / 0.3)) * (1 - ease(gone)), open.near, open.tall, 0);
        U.uNorthHow.value.set((aspect > 1 ? 1.6 : 1) * (open.line % 2 ? -1 : 1), aspect > 1 ? 1.3 : 1, hung(open.line));
        eye.copy(plane).sub(camera.position).normalize();
        U.uNorthBy.value.set(eye.x, eye.y, eye.z, 0.8);
        melting += dt;
        if (turn === turns && melting >= MELTS) {
            sheets.unshift(sheets.pop());
            turn = 0;
            melting -= MELTS;
        }
        U.uNorthSheet.value = sheets[0].texture;
        U.uNorthWas.value = (melting === since ? sheets[0] : sheets[1]).texture;
        U.uNorthMelt.value = Math.min(1, melting / MELTS);
        if (!still && tier < 2 && turn < turns && melting >= (MELTS * turn) / turns) {
            if (!turn) setAs(open, since + 1.5 * MELTS);
            paint(sheets[2], turn / turns, (turn + 1) / turns);
            turn += 1;
        }
        const k = since / (RISES * 2);
        thread.visible = !still && k < 1;
        thread.material.uniforms.uK.value = k;
    }

    return ({ state, beat, dt, camera, plane, night, tier = 0 }) => {
        if (!plane) return;
        if (state) sung({ state, beat, dt, camera, plane, night });
        else if (still && open) return shut(); // the song's over, and with reduced motion its end is one still picture
        if (open) shown(state, dt, tier, U.uHeld.value, camera, plane);
    };
}
