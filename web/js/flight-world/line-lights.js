// What a sung line leaves in the sky (docs/fly-worlds-plan.md, "A line's own light"): the rings caught hang on the plane's tail (flight-bangles.js); the line's last
// one, caught, has them draw together and shine; its gold runs out softly round it, and out of that the light opens over the hills as one soft sheet of the northern lights, the voice running through it as it's sung, and melts back
// into the painting. The first line's is a shimmer, the last the widest, the fireworks coming up under it. A ring missed takes nothing away, and a last ring
// missed just leaves the sky as it is. A picture and nothing more: no points hang on it.
//
// Where that last note is a long one, the payoff goes with the hold (`endingOf`). All of it gathers at the plane for as long as it's sung: the gold round it grows (flight-held.js), this line's rings light up one by one
// on the tail. As the note ends, or is let go, the gold goes outward past the picture's edges (lets-go.js), and behind it, in the far sky, the line's light opens, the bigger the longer it was held. It
// stays there, and goes over the next line's first second.
//
// It's painted by the same hand as the northern lights (northern.js), but it isn't them: theirs is the whole sky, over your head and down to the lake, for half a
// minute at the end of the flight; this is one low sheet, a breath long, with the rings' gold at its hem and none of the rose. The last line leaves
// the sky to them, and so does every line under the winter's own.
//
// The song's own last note is the greatest of all of these (`grand`), the more so the longer it's held, and never a small one: the whole tail lights up while it's sung, not its line's rings alone, and as it ends the ring lets go over all of the valley. It takes the place of its line's own light in the sky, and is seen by itself for a breath
// (kite-game.js, RESTS), and out of its warm heart the first ring goes up.
//
//   const lines = lineLights(scene, U, { course, bake, keep, still, phone, aspect, seed, north });
//   lines({ state, beat, dt, camera, plane, night, tier, round })      each frame, after the northern lights' own; `state` null once the song's over; `round`, `{ at, radius }`: the ring round the plane while a note is held; `ring`: any ring's radius
//   lines.finale()                                              a held last note, as far as it has come: `{ line, much, grand, gathers, left, since }`: how much of a finale it is and how far it has gathered, 0 to 1, and the seconds till it lets go, or since (null before it); null with none
//   lines.left()                                                when a held note was let go early, in seconds of the song, or null
//   gatheredAt(course, rings, beat, left)                       pure: `{ line, let }`: the line being sung, and whether its light has been let go

import * as THREE from 'three';
import { HOLD } from '../kite-game.js';
import { CURTAINS, HANGS, inksOf, MELTS, NORTHERN, PACE, SHEETS } from './northern.js';
import { ringLetsGo } from './lets-go.js';
import { OVER } from './paint.js';
import { dice } from './worlds.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const lerp = (a, b, k) => a + (b - a) * k;

const OPENS = 1.05; // seconds it takes to open
const GOES = 0.9; // and to melt
const INTO = 0.3; // it's gone so long after the next line begins, high over its ring: some songs leave no breath between two lines
const LINGERS = [0.9, 1.9]; // the song's last one waits so long for the fireworks to come up under it, and takes so long to go
const RISES = 0.27; // seconds before it's seen in the sky: its last ring's gold is opening
const WASH = { opens: 0.35, stands: 0.1, goes: 0.4 }; // that gold, in seconds
const OPENS_TO = 1.6; // rings wide
const ROOMY = 2.4; // and what it's painted on, for its loose edge
const AHEAD = 1.6; // seconds before a line's last ring that its sheet is begun

// A last note that's held: seconds, from a short one's light to all of it; how soon after it lets go its light is all there in the sky, how long it stands if nothing follows, and how long it takes to go.
const FINALE = { opens: 0.35, stands: 1.6, goes: 1 };
const FLOOR = 0.55; // and of the song's own last note, however short: every song has an ending
const LEAST = 0.4; // of it all, where a held note was let go at once: smaller, and always outward
const COOLS = 1; // seconds before it lets go that the land goes a touch cooler, and how much
const COOL = 0.11;
const DIMS = 0.3; // seconds from its catch in which it does, at the least: a short one's never blinks
const COOLER = 0.17; // and before the song's last one
const EBBS = [0.35, 1.15]; // seconds after the flight is over that the last one's light goes in: the first ring leaves the tail in the middle of it
const BACK = 0.35; // seconds it takes to go when the flight goes back to the start of its line
const LETS = 0.22; // seconds without a voice before a note counts as let go, as the gold round the plane has it (flight-hold.js)

/** The lines of a song: `{ from, to, rings: [index], last }`, by the beat. */
const linesOf = (course) =>
    course.phrases
        .map(([from, to]) => ({ from, to, rings: course.notes.map((note, i) => [note, i]).filter(([note]) => note.beat >= from - 0.01 && note.beat < to - 0.01).map(([, i]) => i) }))
        .filter(({ rings }) => rings.length)
        .map((line) => ({ ...line, last: line.rings.at(-1) }));

/** How much of a held note's own finale a last note this long has, in seconds: 0 for a short one, 1 from three seconds on. */
export const heldFor = (seconds) => ease((seconds - HOLD[0]) / (HOLD[1] - HOLD[0]));

/**
 * When a line's light opens and goes, in seconds of the song. `caught`: when its last ring was; `left`: when the voice let the note go before its end, or null. `{ long, opens, melts, gone }`: `long`, 0 to 1, how much
 * of a held note's finale it is. A short last note's (0) opens as it's caught. A long one's opens as the note ends, never before, or where it was let go, by as much of it as was sung; it goes over the next
 * line's first second, and is gone by the time that line's own is due. The song's last has no light in the sky of its own, and never less than FLOOR. Pure.
 */
export function endingOf(course, line, { caught, left = null }) {
    const all = lines(course);
    const spb = course.secondsPerBeat;
    const note = course.notes[all[line].last];
    const sung = note.sung?.at(-1) ?? note; // the last syllable, where more than one share the ring
    const [from, end] = [sung.beat * spb, (note.beat + note.length) * spb];
    const next = all[line + 1];
    const until = left === null ? end : Math.min(end, Math.max(from, left));
    const long = Math.max(heldFor(end - from), next || course.only || course.free ? 0 : FLOOR) * (LEAST + (1 - LEAST) * clamp((until - from) / (end - from)));
    if (!long) return { long, opens: caught, melts: null, gone: null };
    const opens = Math.max(caught, until);
    if (!next) return { long, opens, melts: null, gone: null };
    const due = course.notes[next.last].beat * spb;
    const melts = Math.max(opens + FINALE.opens, Math.min(startOf(course, line + 1), opens + FINALE.stands));
    const gone = Math.max(opens + 0.5, Math.min(melts + FINALE.goes, due));
    return { long, opens, melts: Math.min(melts, gone - 0.3), gone };
}

const lined = new WeakMap();
const lines = (course) => lined.get(course) ?? lined.set(course, linesOf(course)).get(course);

/** The second of the song a line's first note is on. */
const startOf = (course, line) => (lines(course)[line] ? course.notes[lines(course)[line].rings[0]].beat * course.secondsPerBeat : Infinity);

/** The line at `beat`, and whether its light has been let go: with its last ring caught, whatever was missed before it, and where that note is held, only as it ends or was `left`, in seconds of the song. */
export function gatheredAt(course, rings, beat, left = null) {
    const all = lines(course);
    const line = Math.max(0, all.findLastIndex(({ from }) => beat >= from - 0.5));
    const caught = rings[all[line].last].state === 'through';
    if (!caught) return { line, let: false };
    const { long, opens } = endingOf(course, line, { caught: 0 });
    return { line, let: !long || beat * course.secondsPerBeat >= Math.min(opens, left ?? Infinity) };
}

export function lineLights(scene, U, { course, bake, keep, still = false, phone = false, aspect = 1, seed = 0, north = false, quiet = false, snow = false }) {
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

    // What a line's last ring opens as: its own gold, run out a little way round it while it's wet, and the light in the sky comes up out of that.
    const wash = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({
        ...OVER, depthTest: false,
        uniforms: { uNoise: U.uNoise, uNight: U.uNight, uK: { value: 0 }, uGone: { value: 0 }, uSeed: { value: 0 } },
        vertexShader: `varying vec2 vAt; void main() { vAt = position.xy * ${ROOMY.toFixed(1)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uK, uGone, uNight, uSeed; varying vec2 vAt; void main() {
    float r = length(vAt);
    vec2 way = vAt / max(r, 0.001);
    vec4 slow = texture2D(uNoise, way * 0.13 + uSeed), wet = texture2D(uNoise, vAt * 0.11 + uSeed * 3.0);
    float far = mix(0.95, ${OPENS_TO.toFixed(2)}, uK) + (0.55 * (slow.r - 0.5) + 0.25 * (wet.g - 0.5)) * uK; // further one way than another: a wash, never a hoop
    float body = 1.0 - smoothstep(far - 0.55, far + 0.12, r);
    float a = body * smoothstep(0.35, 0.95, r) * (0.42 + 0.5 * wet.r) * mix(0.95, 0.75, uNight) * (1.0 - uGone);
    if (a < 0.01) discard;
    vec3 gold = mix(vec3(0.98, 0.68, 0.10), vec3(1.0, 0.80, 0.38), uNight), cream = vec3(1.0, 0.95, 0.74);
    vec3 c = mix(cream, gold, smoothstep(0.75, 1.25, r + 0.3 * (wet.b - 0.5)));
    gl_FragColor = vec4(c, a); }`,
    })));
    wash.frustumCulled = false;
    wash.renderOrder = 4.6; // behind the rings and the plane
    wash.visible = false;
    scene.add(wash);

    const ring = ringLetsGo(scene, U, { keep, snow });

    let open = null; // the one that's open: `{ line, since, caught, much, tall ... }`, and for a held note's `plan`, how much of a finale it's to have
    let seen = all.map(() => false); // which have been let go, or were gone past before we came
    let was = null; // the beat before this one
    let turn = 0;
    let melting = 0;
    let held = null; // the ring round the plane, `{ at, radius }`, as it was last
    let silent = null; // since when there's no voice, in the song's own seconds
    let ready = { line: -1, part: 0 }; // the sheet a line opens on, painted a part at a time while it's still being sung
    const eye = new THREE.Vector3();
    const kept = { how: null, sheets: null };
    let veiled = false; // whether the sky's paint is this line's now, and not the northern lights'

    const shut = () => {
        open = null;
        wash.visible = false;
        ring.hide();
        if (!veiled) return; // the sky was never its own
        veiled = false;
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
    // With reduced motion no gold flies out at the song's end, so its last line has its light like any other, from its catch till the one still picture.
    const planned = all.map((_, line) => (still && !course.only && line === all.length - 1 ? 0 : endingOf(course, line, { caught: 0 }).long));
    const shapeOf = (grand, plan) => ({ tall: (0.45 + 1.15 * grand) * (1 + 0.35 * plan), near: 0.55 + 0.35 * grand + 0.06 * plan }); // a held one's is all of it
    const hung = (line) => hangs[(turned + line) % hangs.length];
    const setAs = ({ line, tall, near }, since) => as.value.set(hung(line) + (still ? 0 : PACE * 1.6 * since), near, tall, 0);

    /** What the singer has done since: a line's last ring caught lets its light go; before that its sheet is made ready. */
    function sung({ state, beat, dt, camera, plane, night }) {
        if (was === null || beat < was - 0.01 || beat > was + 2) { // come to in the middle, or gone back
            seen = all.map(({ last }) => state.rings[last].state === 'through' && (beat < was || course.notes[last].beat < beat - 1)); // gone back, none of them is sung again but those whose rings are there again
            if (open && beat < was) open.back ??= 0; // it melts on the way back
            else if (open) shut();
        }
        const spb = course.secondsPerBeat;
        silent = state.heard === null ? silent ?? beat * spb : null;
        if (open?.plan && open.left === null && silent !== null && beat * spb - silent >= LETS && beat * spb < open.ending.opens) letGo(beat * spb);
        was = beat;
        all.forEach(({ last, rings, to }, line) => {
            if (state.rings[last].state === 'ahead') seen[line] = false;
            if (seen[line] || state.rings[last].state !== 'through') return;
            seen[line] = true;
            const end = line === all.length - 1;
            const plan = planned[line];
            const theirs = north && to > course.beats - 8; // the sky's the northern lights' already
            if ((theirs && !(end && plan)) || (U.uAurora?.value > 0.05 && !plan)) return; // or the winter's own, that only a held note's comes before
            const grand = grandOf(line, state);
            own.value.y = 1 - clamp(night * 1.4);
            if (theirs && open) shut();
            if (!veiled) Object.assign(kept, { how: U.uNorthHow.value.clone(), sheets: [U.uNorthSheet.value, U.uNorthWas.value, U.uNorthMelt.value] });
            eye.copy(plane).sub(camera.position);
            const at = [eye.x / -eye.z, Math.max(0.02, eye.y / -eye.z)];
            held = null;
            ring.hide();
            const lasts = end ? (course.beats - beat) * spb + LINGERS[0] : Math.min(4, Math.max(0.55, (all[line + 1].from - beat) * spb + INTO - GOES));
            open = { line, since: 0, lasts, goes: end ? LINGERS[1] : GOES, much: 0.6 + 0.45 * grand + 0.3 * own.value.y, wide: 0.9 + 0.35 * grand, ...shapeOf(grand, plan), plan, caught: beat * spb, left: null };
            if (plan) Object.assign(open, { ending: endingOf(course, line, { caught: open.caught }), grand, last: end && !course.only });
            open.veil = !theirs && !open.last; // the song's last is its line's whole ending, never one more on top of it
            veiled = open.veil;
            if (!veiled) return;
            if (ready.line !== line || ready.part < turns) {
                setAs(open, 0);
                paint(sheets[0]);
            }
            ready = { line: -1, part: 0 };
            turn = 0;
            melting = 0;
            U.uVeilAt.value.set(at[0], at[1] + (plan ? 0 : 0.1), 0); // it opens from the plane
            wash.material.uniforms.uSeed.value = (line * 0.377 + 0.29) % 1;
        });
        if (open) return;
        const line = all.findIndex(({ last }, i) => !seen[i] && state.rings[last].state === 'ahead');
        if (line < 0 || (course.notes[all[line].last].beat - beat) * spb > AHEAD || (ready.line === line && ready.part >= turns)) return;
        if (ready.line !== line) ready = { line, part: 0, wait: 0, shape: { line, ...shapeOf(grandOf(line, state, 1), planned[line]) } };
        ready.wait -= dt;
        if (ready.wait > 0) return;
        own.value.y = 1 - clamp(night * 1.4);
        setAs(ready.shape, 0);
        paint(sheets[0], ready.part / turns, (ready.part + 1) / turns);
        Object.assign(ready, { part: ready.part + 1, wait: 0.15 });
    }

    /** The voice has let a held note go before its end: it opens now, by as much of it as was sung. */
    function letGo(now) {
        open.left = now;
        open.ending = { ...endingOf(course, open.line, { caught: open.caught, left: silent }), opens: now };
        open.ending.melts = Math.max(open.ending.melts, now + FINALE.opens);
        open.ending.gone = Math.max(open.ending.gone, open.ending.melts + 0.3);
    }

    /** A held note, as far as it has come: `{ line, much, gathers, left, since }`, or null. */
    function finaleNow() {
        if (!open?.plan || open.back !== undefined) return null;
        const { caught, since, line, last, ending: { opens, long } } = open;
        const now = caught + since;
        return { line, much: long, grand: last, gathers: clamp(since / Math.max(0.3, opens - caught)), left: Math.max(0, opens - now), since: now >= opens ? now - opens : null };
    }

    /** The light as it is now. */
    function shown(state, dt, tier, voice, camera, plane, by, round, size) {
        open.since += dt;
        if (open.back !== undefined) open.back += by / BACK;
        if (open.back >= 1) return shut();
        const left = 1 - ease(open.back ?? 0);
        const { lasts, goes, much, wide, plan, ending } = open;
        const its = plan ? finaleNow() : null;
        if (its) held = round ?? held;
        const since = its ? its.since ?? -1 : plan ? Math.max(0, open.caught + open.since - ending.opens) : open.since;
        if (!state) open.over = (open.over ?? 0) + dt;
        const stays = 1 - ease(((open.over ?? 0) - EBBS[0]) / (EBBS[1] - EBBS[0]));
        const cools = its?.grand ? COOLER : COOL;
        const dims = its && cools * its.much * ease((open.since - (its.since ?? 0)) / DIMS); // as far as it had come when the note ended
        if (its && !still) ring.show({ cool: dims * (its.since === null ? ease(1 - its.left / COOLS) : 1 - ease(its.since / 0.2)), since: its.since, much: its.much, grand: its.grand, quiet, stays, heart: plane, at: held?.at ?? plane, radius: held?.radius ?? size, others: held?.others, camera, seed: (open.line * 0.377 + 0.13) % 1 });
        else if (plan) ring.hide();
        if (!open.veil) return void (stays <= 0 && shut());
        if (since < 0) return void (U.uVeil.value.x = U.uNorth.value.x = 0); // nothing of it in the sky before the note ends
        const gone = plan ? (since + ending.opens - ending.melts) / (ending.gone - ending.melts) : (since - lasts) / goes;
        if (gone >= 1 && !(plan && since < 1.95)) return shut();
        const sings = 0.72 + 0.28 * voice;
        const far = wide + 0.34;
        const opens = still ? 9 : plan ? 0.2 + (far + 0.35 * ending.long) * (1 - (1 - clamp(since / FINALE.opens)) ** 2) : 0.06 + far * (1 - (1 - clamp((since - RISES) / OPENS)) ** 1.5);
        U.uVeil.value.set(1, opens, own.value.y * (1 + 0.8 * (plan ? ending.long : 0))); // a held one's laid on deeper by day
        U.uVeilRise.value = plan && aspect < 1 ? own.value.y * Math.sqrt(ending.long) : 0;
        U.uVeilAt.value.z = still ? 0 : since;
        for (let i = 0; i < 12; i++) U.uVeilVoice.value[i] = still || !state?.wave ? 0 : Math.tanh(state.wave.at(i / 12) / 0.3) + 0.35 * state.wave.flow(i / 12);
        U.uNorth.value.set(much * sings * (plan ? 1 + 0.25 * ending.long : 1) * ease(since / (still ? 0.4 : plan ? 0.12 : 0.3)) * (1 - ease(gone)) * left, open.near, open.tall, 0);
        U.uNorthHow.value.set((aspect > 1 ? 1.6 : 1) * (open.line % 2 ? -1 : 1), aspect > 1 ? 1.3 : 1, hung(open.line)); // a held one's stands taller, its gold and its green up behind whatever is there
        eye.copy(plane).sub(camera.position).normalize();
        U.uNorthBy.value.set(eye.x, eye.y, eye.z, 0.8);
        melting += dt;
        if (turn === turns && melting >= MELTS) {
            sheets.unshift(sheets.pop());
            open.turned = true;
            turn = 0;
            melting -= MELTS;
        }
        U.uNorthSheet.value = sheets[0].texture;
        U.uNorthWas.value = sheets[open.turned ? 1 : 0].texture;
        U.uNorthMelt.value = Math.min(1, melting / MELTS);
        if (!still && tier < 2 && turn < turns && melting >= (MELTS * turn) / turns) {
            if (!turn) setAs(open, since + 1.5 * MELTS);
            paint(sheets[2], turn / turns, (turn + 1) / turns);
            turn += 1;
        }
        const dries = (since - WASH.opens - WASH.stands) / WASH.goes;
        wash.visible = !still && !plan && dries < 1;
        if (!wash.visible) return;
        wash.position.copy(plane);
        wash.quaternion.copy(camera.quaternion);
        wash.scale.setScalar(size * ROOMY);
        wash.material.uniforms.uK.value = 1 - (1 - clamp(since / WASH.opens)) ** 2;
        wash.material.uniforms.uGone.value = ease(dries);
    }

    const show = ({ state, beat, dt, camera, plane, night, tier = 0, round = null, ring: size = 1 }) => {
        if (!plane) return;
        const on = state && was !== null ? Math.max(0, beat - was) * course.secondsPerBeat : dt; // a flight that's stopped has its light stopped too; the song over, it goes on by the clock
        if (state) sung({ state, beat, dt, camera, plane, night });
        else if (still && open) return shut(); // the song's over, and with reduced motion its end is one still picture
        if (open) shown(state, on, tier, U.uHeld.value, camera, plane, dt, round, size);
    };
    show.left = () => open?.left ?? null;
    show.finale = () => (still ? null : finaleNow());
    return show;
}
