// The rings a singer has caught, worn on the tail of Fly the Song's plane (Hillel, 2026-12-24: "maybe instead as you click the rings, the rings themselves attached to the tail these kind of
// beautiful bracelet forms", and at the end "the rings go up and the rings are included in the counter"). A ring's one life: seen, sung, worn, counted. As its note is over it slips off the
// plane, closes round the tail and slides up to the others, small and gold, the newest nearest the plane. A line sung to its end, its rings draw together into one bangle and shine, and
// that's the light it lets go (flight-world/line-lights.js). A ring missed simply isn't there: they close up, so no gap says so.
//
//   const bangles = flightBangles(U, { scene, keep, still, most })
//   bangles.wear(key, line, { at, radius })     one more, off the plane where its ring was; `at` null, it's there already (a flight joined in the middle)
//   bangles.shine(line)                         that line's draw together and light up
//   bangles.lift(key)                           at the end: it leaves the tail, and answers where it was, `{ at, radius }`
//   bangles.update({ along, reaches, camera, height, dt })      each frame, after the tail: `along(k, into)` a point of it, `k` 0 at the plane to 1; `reaches`, 0 to 1, how much of it there
//                                               is; `height`, of the picture in pixels
//   bangles.size = 1.25                         how much larger all of it is drawn, as the plane and its tail are
//   bangles.long                                how much of the tail they need, 0 to 1
//
// One small mesh laid twice, its far half under the tail and its near half over it: that's what makes it a ring round a ribbon, and not a dot on it.

import * as THREE from 'three';

const POINTS = 24; // the tail is measured at
const FIRST = 0.3; // seen from the plane, world units: the newest sits here
const [APART, STRAND, BANGLE, BETWEEN] = [0.17, 0.066, 0.2, 0.22]; // between two rings of the line being sung, two strands of a line that's over, the widest that makes a bangle, and between two lines
const [ROUND, VARIES, SEEN] = [0.2, 0.16, 0.42]; // a ring's half width on the tail, how much one differs from another, and how much of it is seen, turned as it is
const [CROSSED, FREE] = [0.2, 0.42]; // the tail seen this near another turn of it has no room for a ring, and from there on it does: where it's folded they'd lie in a knot
const TURN = 0.7; // and so far along it is another turn. Only where all of it is drawn larger: on a phone they lie as they did
const FINE = 0.0145; // half its band
const ONE = 0.012; // two strands this close are one hoop to the eye: what a line's come to where there's no room for them, or too few pixels to tell them apart
const HOOP = 0.04; // and however many a line has, that one is no wider
const TOLD = [4, 8]; // pixels between two strands: under the first they're one, from the second on each is seen
const SLIPS = 0.55; // seconds from the plane to its place
const SHINES = 1.1;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));

/**
 * Where each ring sits, in world units down the tail as it's seen, for their lines from the oldest to the newest, `shut(line)` once a line is over: `{ at: [], long, one, tight }`. To go in
 * `room`, each line that's over closes up into one hoop first (`one`, 0 to 1, how far), and only then does the air between them go (`tight`, 1 with all of it). `strand`: between two of a line's. Pure.
 */
export function placesOf(lines, shut, room, strand = STRAND) {
    const many = new Map();
    lines.forEach((line) => many.set(line, (many.get(line) ?? 0) + 1));
    const laid = (most, widest) => {
        const at = [];
        let far = 0;
        for (let i = lines.length - 1; i >= 0; i -= 1) {
            at[i] = far;
            if (i) far += lines[i] !== lines[i - 1] ? BETWEEN : shut(lines[i]) ? Math.min(most, widest / (many.get(lines[i]) - 1)) : APART;
        }
        return { at, far };
    };
    const [loose, closed] = [laid(strand, strand > ONE ? BANGLE : HOOP), laid(ONE, HOOP)];
    const shutting = clamp((loose.far - room) / Math.max(loose.far - closed.far, 1e-6));
    const far = loose.far + (closed.far - loose.far) * shutting;
    const k = Math.min(1, room / Math.max(far, 1e-6));
    return { at: loose.at.map((x, i) => FIRST + (x + (closed.at[i] - x) * shutting) * k), long: FIRST + far * k, one: Math.max(shutting, clamp((STRAND - strand) / (STRAND - ONE))), tight: k };
}

export function flightBangles(U, { scene, keep, still = false, most }) {
    const geometry = keep(new THREE.BufferGeometry());
    const [places, spots, looks] = [3, 4, 4].map((n) => new Float32Array(most * 4 * n));
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    geometry.setAttribute('aSpot', new THREE.BufferAttribute(spots, 4)); // from its middle, across the tail and along it, and its two halves
    geometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 4)); // how thick its band is, how it shines, its own seed, and its line's gold
    geometry.setIndex(Array.from({ length: most }, (_, i) => [0, 1, 2, 2, 1, 3].map((j) => i * 4 + j)).flat());
    const half = (front) => {
        const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
            side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false,
            uniforms: { ...U, uFront: { value: front } },
            vertexShader: /* glsl */ `attribute vec4 aSpot; attribute vec4 aLook; varying vec4 vSpot, vLook; void main() { vSpot = aSpot; vLook = aLook; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
            fragmentShader: /* glsl */ `
uniform sampler2D uNoise; uniform float uFront, uNight, uTime, uStill; varying vec4 vSpot, vLook;
void main() {
    vec2 q = vSpot.xy / vSpot.zw;
    float r = length(q);
    if (q.y * uFront < 0.0) discard;
    float away = (r - 1.0) / max(length(q / (vSpot.zw * max(r, 0.001))), 0.001); // from the band's middle, world units
    float turn = atan(q.y, q.x);
    float band = vLook.x * (0.62 + 0.38 * abs(q.y)) * (0.9 + 0.2 * texture2D(uNoise, vec2(turn * 0.12 + vLook.z, vLook.z)).r); // fullest where it turns to us
    float d = abs(away) - band, px = fwidth(vSpot.x) + 0.0001;
    float body = 1.0 - smoothstep(-px, px, d);
    vec3 gold = mix(vec3(0.93, 0.60, 0.13), vec3(0.98, 0.72, 0.28), uNight);
    gold = mix(gold, vLook.w < 0.5 ? vec3(0.96, 0.62, 0.42) : vec3(1.0, 0.84, 0.50), abs(vLook.w - 0.5) * 1.3);
    vec3 light = vec3(1.0, 0.93, 0.66);
    vec3 c = mix(gold, light, smoothstep(0.35, -0.55, away / band) * (0.35 + 0.65 * smoothstep(-0.5, 0.9, cos(turn - 2.1))));
    c = mix(c, vec3(0.42, 0.20, 0.10), smoothstep(-1.6 * px, 0.0, d) * (0.9 - 0.55 * uNight));
    float at = vLook.z * 6.28 + 1.1 * sin(uTime * 1.7 + vLook.z * 21.0) * (1.0 - uStill); // a glint on each, that runs along it as it sways
    c = mix(c, vec3(1.0, 0.99, 0.92), exp(-pow(length(q / max(r, 0.001) - vec2(cos(at), sin(at))) * 3.0, 2.0)));
    c = mix(c, vec3(1.0, 0.97, 0.80), vLook.y * 0.75);
    float glow = exp(-max(d, 0.0) / (band * 1.6)) * (0.05 * uNight + 0.7 * vLook.y);
    c = mix(mix(vec3(1.0, 0.80, 0.35), vec3(0.62, 0.98, 0.84), vLook.y * 0.6), c, body); // shining, what's round it has the lights' own green in it
    float a = max(body, glow) * (uFront > 0.0 ? 1.0 : 0.92);
    if (a < 0.01) discard;
    gl_FragColor = vec4(c, a);
}`,
        })));
        mesh.frustumCulled = false;
        mesh.renderOrder = front > 0 ? 7.1 : 6.9; // the tail is 7
        mesh.visible = false;
        scene.add(mesh);
        return mesh;
    };
    const halves = [half(-1), half(1)];
    const worn = []; // from the oldest: `{ key, line, at, radius, since, s, here, r }`
    const over = new Map(); // the lines that are, and for how long they have been
    let long = 0;
    let [shut, seenOf] = [0, 1]; // how far a line that's over has closed up into one hoop, and how much of the air between them is left
    let seen = null; // how long the tail is seen to be, eased: it swings, and they don't jump about on it
    const run = new Float32Array(POINTS + 1); // and how far down it each point of it is, what's folded over left out
    const lies = Array.from({ length: POINTS + 1 }, () => [0, 0, 0]); // where each is seen, from where it's tied, and how far down
    let clock = 0;
    let made = 0;
    let size = 1; // the tail is measured in units of this
    const [right, up, here, on, off] = Array.from({ length: 5 }, () => new THREE.Vector3());

    /** The way from `a` to `b` as it's seen: what comes toward the eye also goes out from the middle. */
    let eye = null;
    const across = (a, b) => {
        const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
        const deep = Math.max(1, eye.z - b.z);
        const [px, py] = [dx + ((b.x - eye.x) * dz) / deep, dy + ((b.y - eye.y) * dz) / deep];
        return [px * right.x + py * right.y, px * up.x + py * up.y];
    };

    return {
        get long() {
            return long;
        },
        get count() {
            return worn.length;
        },
        has: (key) => worn.some((one) => one.key === key),
        wear(key, line, { at = null, radius = 1 } = {}) {
            worn.push({ key, line, at: at && !still ? at.clone() : null, radius, since: at && !still ? 0 : 9, s: null, here: new THREE.Vector3(), r: ROUND * size, seed: (made++ * 0.618) % 1 });
        },
        shine(line) {
            if (!over.has(line)) over.set(line, 0);
        },
        lift(key) {
            const i = worn.findIndex((one) => one.key === key);
            if (i < 0) return null;
            const [one] = worn.splice(i, 1);
            return { at: one.here, radius: one.r };
        },
        update({ along, reaches = 1, camera, height = 1600, dt }) {
            for (const [line, since] of over) over.set(line, since + dt);
            clock += still ? 0 : dt;
            right.setFromMatrixColumn(camera.matrixWorld, 0);
            up.setFromMatrixColumn(camera.matrixWorld, 1);
            eye = camera.position;
            // The tail as it's seen: what comes toward the eye is short, and rings set by its own length would lie in one heap there.
            along(0, off);
            for (let i = 1; i <= POINTS; i += 1) {
                along(i / POINTS, on);
                const [x, y] = across(off, on);
                const [step, [px, py, far], here] = [Math.hypot(x, y) / size, lies[i - 1], lies[i]];
                [here[0], here[1], here[2]] = [px + x / size, py + y / size, far + step];
                let near = FREE;
                for (let j = 0; size > 1 && lies[j][2] < here[2] - TURN; j += 1) near = Math.min(near, Math.hypot(here[0] - lies[j][0], here[1] - lies[j][1]));
                run[i] = run[i - 1] + step * ease((near - CROSSED) / (FREE - CROSSED));
                off.copy(on);
            }
            seen = seen === null || still ? run[POINTS] : seen + (run[POINTS] - seen) * Math.min(1, dt * 2.5);
            const pixels = (size * height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, eye.z - off.z)); // to a world unit, there
            const told = ease((STRAND * pixels - TOLD[0]) / (TOLD[1] - TOLD[0]));
            const { at: spot, long: all, one: closed, tight } = placesOf(worn.map(({ line }) => line), (line) => over.has(line), Math.max(0.2, seen * 0.86 - FIRST), ONE + (STRAND - ONE) * told);
            shut = still ? closed : shut + (closed - shut) * Math.min(1, dt * 5);
            seenOf = still ? tight : seenOf + (tight - seenOf) * Math.min(1, dt * 5);
            const needs = worn.length ? clamp((all + 0.25) / Math.max(seen, 0.5), 0.3, 1) : 0;
            long = still ? needs : long + (needs - long) * Math.min(1, dt * 5);
            const upTo = (far) => {
                let i = 1;
                while (i < POINTS && run[i] < far) i += 1;
                return (i - 1 + clamp((far - run[i - 1]) / Math.max(run[i] - run[i - 1], 1e-5))) / POINTS;
            };
            // They ease to their places, and the tail folds or swings at the eye quicker than that: until they're there they share what's left of it, or they'd lie in a heap at its end.
            const furthest = Math.max(FIRST, ...worn.map((one) => one.s ?? 0));
            const fits = clamp((run[POINTS] * 0.97 - FIRST) / Math.max(furthest - FIRST, 1e-5));
            const shared = (far) => (far > FIRST ? FIRST + (far - FIRST) * fits : far);
            worn.forEach((one, i) => {
                one.since += dt;
                const k = clamp(one.since / SLIPS);
                one.s = one.s === null || still ? (one.at ? FIRST * 0.4 : spot[i]) : one.s + (spot[i] - one.s) * Math.min(1, dt * 7);
                const s = Math.min(upTo(shared(one.s)), reaches);
                along(s, here);
                along(Math.min(1, s + 0.03), on);
                along(Math.max(0, s - 0.03), off);
                const [x, y] = across(off, on);
                const l = Math.hypot(x, y);
                const e = ease(k);
                // Loose on it, each at its own slant, and they sway a little; those that have closed up are one hoop, and lie as one.
                const seed = one.seed + (((one.line * 0.618 + 0.31) % 1) - one.seed) * (over.has(one.line) ? shut : 0);
                const slant = (Math.atan2(y, x) || -1.57) + e * ((seed - 0.5) * (over.has(one.line) ? 0.3 : 0.55) + 0.07 * Math.sin(clock * 5 + seed * 20));
                const [tx, ty] = l > 1e-4 ? [Math.cos(slant), Math.sin(slant)] : [0, -1];
                if (one.at && k < 1) here.lerpVectors(one.at, on.copy(here), ease(clamp(k * 1.25 - 0.25)));
                const own = size * ROUND * (1 + VARIES * (((seed * 7.3) % 1) - 0.5) * 2);
                const r = one.at ? one.radius + (own - one.radius) * (1 - (1 - e) ** 2.2) : own;
                // Turned to us where the tail comes at the eye, as a ring on it would be: they open, and are seen through.
                const open = clamp(1 - l / size / 0.12);
                one.open = one.open === undefined || still ? open : one.open + (open - one.open) * Math.min(1, dt * 5);
                const flat = 1 + (SEEN * (0.55 + 0.45 * seenOf) + 0.34 * one.open * seenOf - 1) * e; // closer together, they're seen more from the side
                one.here.copy(here);
                one.r = r;
                const lit = over.has(one.line) ? Math.max(0, 1 - over.get(one.line) / SHINES) : 0;
                const thick = size * (FINE + 0.046 * (1 - e));
                const [a, b] = [r + thick * 7, r * flat + thick * 7];
                [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([p, q], j) => {
                    const [m, n] = [p * a, q * b];
                    places.set([here.x + right.x * (m * ty + n * tx) + up.x * (n * ty - m * tx), here.y + right.y * (m * ty + n * tx) + up.y * (n * ty - m * tx), here.z + right.z * (m * ty + n * tx) + up.z * (n * ty - m * tx)], (i * 4 + j) * 3);
                    spots.set([m, n, r, r * flat], (i * 4 + j) * 4);
                    looks.set([thick, lit * lit * (3 - 2 * lit), one.seed, [0.5, 0.95, 0.12][one.line % 3]], (i * 4 + j) * 4);
                });
            });
            geometry.setDrawRange(0, worn.length * 6);
            halves.forEach((mesh) => (mesh.visible = worn.length > 0));
            for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
        },
        set size(to) {
            size = to;
        },
        reset() {
            worn.length = 0;
            over.clear();
            long = made = shut = 0;
            seenOf = 1;
            seen = null;
            halves.forEach((mesh) => (mesh.visible = false));
        },
    };
}
