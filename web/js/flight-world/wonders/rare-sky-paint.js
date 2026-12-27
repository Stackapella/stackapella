// What the sky's rare moments are painted with (docs/fly-worlds-plan.md, "Moments"): a small sheet of its own, washed when it's needed and laid in
// the sky by sky.js's `painted`, so the river mirrors it as it does the sky; and the light it throws on the water.
//
//   const page = sheet(kit, { wide, high, half: [round, up], glsl, uniforms });
//   page.soon(3);                                paints it again, every third frame
//   page.wash();                                  paints it: `glsl` has a `vec4 paint(vec2 p)`, `p` in radians from its middle
//   page.lay(az, up, how, { turn, flip, size });  hangs it there this frame
//   page.away();                                  and takes it down

import * as THREE from 'three';
import { PAINT } from '../paint.js';

const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** What every painting has to hand: `rot`, `grain` (pigment settled in the paper), `bleed` (an edge that ran while it was wet), `gauss`. */
const TOOLS = /* glsl */ `
mat2 rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
float grain(vec2 p) { return 0.86 + 0.28 * nz(p * 2.3).b; }
vec2 bleed(vec2 p, float much) { return p + (nz(p * 1.1 + 0.13).rg - 0.5) * much + (nz(p * 5.3 + 0.41).gr - 0.5) * much * 0.28; }
float gauss(float x) { return exp(-x * x); }
`;

export function sheet({ U, keep, bake }, { wide = 512, high = 512, half, glsl, uniforms = {} }) {
    U.uPainting ??= { value: null };
    U.uPaintAt ??= { value: new THREE.Vector4(0, 0, 1, 1) };
    U.uPaintHow ??= { value: new THREE.Vector2(0, 0) };
    U.uPart ??= { value: 0 };
    const target = bake.sheet(wide, high);
    const u = { ...U, uHalf: { value: new THREE.Vector2(...half) }, uT: { value: 0 }, ...uniforms };
    delete u.uPainting; // a sheet never reads itself
    const material = keep(new THREE.ShaderMaterial({
        uniforms: u, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: /* glsl */ `varying vec2 vUv; uniform vec2 uHalf; uniform float uT;
${PAINT}
${TOOLS}
${glsl}
void main() {
    vec2 at = vUv * 2.0 - 1.0;
    vec4 c = paint(at * uHalf);
    // Gone before the sheet's own edge, and a breath of grain in it so a faint wash never shows its steps.
    c.rgb += (hash1(gl_FragCoord.xy * 0.37) - 0.5) / 255.0 * step(0.004, max(c.r, c.b));
    gl_FragColor = clamp(c, 0.0, 1.0) * smoothstep(0.0, 0.08, 1.0 - max(abs(at.x), abs(at.y)));
}`,
    }));
    const page = new THREE.Scene();
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), material);
    mesh.frustumCulled = false;
    page.add(mesh);
    const wash = () => bake.draw(target, page, flat);
    wash(); // its brush is made now, never in the middle of a song
    let frame = 0;
    return {
        u, wash,
        /** Painted again only every so many frames: what moves slowly needn't be painted sixty times a second. */
        soon(every) { if (frame++ % every === 0) wash(); },
        lay(az, up, how, { turn = 0, flip = 1, size = 1, parts = 0 } = {}) { // `parts`: how far round it the clouds draw back
            U.uPainting.value = target.texture;
            U.uPaintAt.value.set(az, up, half[0] * size * flip, half[1] * size);
            U.uPaintHow.value.set(how, turn);
            U.uPart.value = parts;
        },
        away() {
            U.uPaintHow.value.x = 0;
        },
    };
}

export const ease = (t) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
};
export const between = (a, b, x) => ease((x - a) / (b - a));

/** A lane of light on the water under something that burns at `az` of the way: `much` 0 to 1, `ink` its color. */
export function lane(U, camera, az, much, ink = null) {
    U.uBurst.value[0].set(camera.position.x + Math.sin(az) * 300, camera.position.z - Math.cos(az) * 300, much * 0.55, 0); // a light on the water, never the brightest thing in the picture
    if (ink) U.uBurstInk.value[0].copy(ink);
}
/** A night with no moon in it, disc or path on the water, nor the clear place the northern lights leave round her: from the eighth book on, whatever hides her does it by this. */
export function moonless(U) {
    U.uMoonDisc.value = 0.02;
    if (U.uMoonlit) U.uMoonlit.value = 0;
}
/** How high a direction is (its `y`), from its tangent over the horizon. */
export const upOf = (tan) => tan / Math.hypot(1, tan);

/**
 * The clearest of a few places in the sky, `places` as [round, up], the best liked first: where neither the plane nor a ring to come is near it from second
 * `from` to second `to` of a moment, with the camera going on as it goes now. `own` is how far from its middle it mustn't be covered, and `long` how far that middle runs to either side.
 */
export function clearest({ U, lay, course, BEAT, UNIT, spb }, camera, now, t, { from, to, own = 0.08, long = 0 }, places) {
    const near = U.uPlaneDist?.value || 12;
    const room = places.map(() => own);
    for (let s = from; s <= to; s += 0.4) {
        const b = now + (s - t) / spb;
        const eye = lay.path(b) * 0.85 + lay.path(b + 3) * 0.15;
        for (const note of course.notes) {
            const ahead = Math.max(0, note.beat - b);
            if (note.beat + (note.length ?? 1) < b || ahead > 7) continue;
            const far = near + ahead * BEAT;
            const az = Math.atan((lay.path(Math.max(b, note.beat)) - eye) / far);
            const up = upOf(((note.midi - course.low) * UNIT - camera.position.y) / far);
            places.forEach((at, i) => { room[i] = Math.min(room[i], Math.hypot(Math.max(0, Math.abs(at[0] - az) - long), at[1] - up) - 1.5 / far); });
        }
    }
    let best = 0;
    room.forEach((much, i) => { if (much > room[best] + 0.012) best = i; });
    return places[best];
}

const EDGE = 0.03; // of the picture's width, kept clear at either side
/**
 * Where something great stands wholly in an upright picture from second `from` to second `to` of a moment: right of the way, where neither the rings nor the plane come. The picture is moved
 * left for the staff (flight-frame.js), so the way ahead is no longer its middle. `half`: how far the painting reaches to either side of its own; `share`: how far across it stands, from the left.
 * `{ x, size, middle, left, right }`: round the sky, how much smaller it has to be (1 or less), the picture's own middle and what's kept to at its sides; or null, on a wide screen or in a flight numbered before the eighth book (books/8.js).
 */
export function wholly({ lay, spb, whole }, camera, now, t, { from, to, half = 0.1, share = 0.62 }) {
    if (!whole || camera.aspect >= 1) return null;
    const turned = (b) => { const eye = lay.path(b) * 0.85 + lay.path(b + 3) * 0.15; return Math.atan((lay.path(b + 4) - eye) / 54); }; // as the camera's turned (kite-watercolor.js, cameraFollow)
    const { elements } = camera.projectionMatrix;
    const at = (x) => Math.atan((x + elements[8]) / elements[0]);
    let [left, right] = [-9, 9];
    for (let s = from; s <= to; s += 0.4) {
        const turn = turned(now + (s - t) / spb);
        left = Math.max(left, turn + at(-1));
        right = Math.min(right, turn + at(1));
    }
    // Where the way turns so much that no one place is in every picture, it's best in the middle of them.
    const [room, middle] = [Math.max((right - left) / 2, 0.38 * (at(1) - at(-1))), (left + right) / 2];
    [left, right] = [middle - room, middle + room];
    const wide = right - left;
    [left, right] = [left + EDGE * wide, right - EDGE * wide];
    const size = Math.min(1, (MOST * wide) / (2 * half));
    return { x: Math.max(left + half * size, Math.min(right - half * size, left + share * wide)), size, middle, left, right };
}
const SHARES = [0.66, 0.63, 0.69, 0.6, 0.72]; // how far across it may stand, the best first
const LEAST = 0.66; // how small it may get, for want of room
const RING = 1.4; // units: over a note to the top of its ring
/**
 * Where something great has nothing at all before it in an upright picture, from second `from` to second `to` of a moment: right of the plane and its tail, over the highest note sung in that time
 * (and so over the words), and over the mountains. `wide` and `tall`: how far what's seen of it reaches from its middle, to either side and up and down. It's asked every frame, for the eye goes up and
 * down with the tune and the picture with it: `(camera, now, t)` gives `{ x, up, size }`, `up` as `lay` has it; a little smaller where there's less room, and where there's none, as high as it goes.
 * Null where `wholly` is.
 */
export function inTheOpen(kit, { from, to, wide, tall }) {
    let own = null;
    let share = null; // chosen once: it never goes from one side to another
    let notes = null;
    let last = null;
    return (camera, now, t) => {
        if (last && t > to) return last; // it's had its time; the eye may go where it likes after that
        own ??= wholly(kit, camera, now, t, { from, to, half: wide }) ?? 'anywhere';
        if (own === 'anywhere') return null;
        const { U, course, spb, UNIT, range } = kit;
        const { elements } = camera.projectionMatrix;
        const roof = upOf((1 + elements[9]) / elements[5]) - 0.03;
        notes ??= course.notes.filter((note) => note.beat < now + (to - t) / spb && note.beat + (note.length ?? 1) > now + (from - t) / spb);
        const near = U.uPlaneDist?.value || 12;
        const sung = Math.max(...notes.map((note) => upOf(((note.midi - course.low) * UNIT + RING - camera.position.y) / near)));
        const reach = wide * own.size;
        const looks = (share === null ? SHARES : [share]).map((one) => {
            const x = Math.max(own.left + reach, Math.min(own.right - reach, own.left + one * (own.right - own.left)));
            const peak = Math.max(...[-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => range.brink(Math.tan(x + k * reach))));
            const foot = Math.max(sung, upOf(peak * 1.05) + 0.012);
            return { one, x, foot, room: roof - foot };
        });
        const enough = 2 * tall * own.size;
        const best = looks.find(({ room }) => room >= enough) ?? looks.reduce((a, b) => (b.room > a.room + 0.004 ? b : a));
        share = best.one;
        const size = Math.max(LEAST * own.size, Math.min(own.size, best.room / (2 * tall)));
        const over = best.room - 2 * tall * size;
        last = { x: best.x, size, up: over < 0 ? roof - tall * size : best.foot + tall * size + Math.min(0.1, over / 2) };
        return last;
    };
}
const MOST = 0.7; // of the picture's width

/** The land's answer: its light and its shade both lean toward a moment's own color, and with them the hills, the water, the trees and the paper of the plane. */
export function answer(U, much, { light = null, fill = null }) {
    if (light) U.uLightColor.value.lerp(light, much);
    if (fill) U.uFill.value.lerp(fill, much);
}

const LENT = ['uGogh', 'uPainting', 'uPaintAt', 'uPaintHow', 'uPart', 'uBurst', 'uBurstInk', 'uSun', 'uMoon', 'uMoonDisc', 'uMoonlit', 'uSunUp', 'uRays', 'uBloom', 'uHalo', 'uDusk', 'uStars', 'uStarry', 'uClouds', 'uCloudShadow', 'uFlash', 'uMist', 'uRain', 'uRainAt',
    'uTop', 'uHigh', 'uMid', 'uLow', 'uEdge', 'uGlow', 'uSunColor', 'uCloudLit', 'uCloudShade', 'uLightColor', 'uFill', 'uAirCool', 'uAirWarm'];
const alone = (value) => value === null || typeof value !== 'object' || value.isTexture;
const copied = (value) => (alone(value) ? value : Array.isArray(value) ? value.map(copied) : value.clone());
const same = (a, b) => (alone(a) || alone(b) ? a === b : Array.isArray(a) ? a.every((one, i) => same(one, b[i])) : a.equals(b));
function put(at, value) {
    if (alone(value)) at.value = value;
    else if (Array.isArray(value)) value.forEach((one, i) => at.value[i].copy(one));
    else at.value.copy(value);
}
/**
 * A drawing that may change the sky and the light all it likes: what it borrows is handed back each frame before it borrows again, and for good at its
 * rest(). What the hour has set anew in the meantime is left as the hour has it, so nothing old ever shows for a frame.
 */
export function lent(U, made) {
    let was = null;
    let left = null;
    const back = () => was?.forEach(([name, value], i) => { if (same(U[name].value, left[i])) put(U[name], value); });
    return {
        ...made,
        run(...at) {
            back();
            was = LENT.filter((name) => U[name]).map((name) => [name, copied(U[name].value)]);
            made.run(...at);
            left = was.map(([name]) => copied(U[name].value));
        },
        rest() {
            back();
            was = null;
        },
    };
}
