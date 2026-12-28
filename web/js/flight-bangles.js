// The rings a singer has caught, worn on the tail of Fly the Song's plane (Hillel, 2026-12-24: "maybe instead as you click the rings, the rings themselves attached to the tail these kind of
// beautiful bracelet forms", and at the end "the rings go up and the rings are included in the counter"). A ring's one life: seen, sung, worn, counted. As its note is over it slips off the
// plane, closes round the tail and slides up to the others, small and gold, the newest nearest the plane. A line sung to its end, its rings draw together into one bangle and shine, and
// that's the light it lets go (flight-world/line-lights.js). A ring missed simply isn't there: they close up, so no gap says so.
//
//   const bangles = flightBangles(U, { scene, keep, still, most })
//   bangles.wear(key, line, { at, radius, quick })   one more, off the plane where its ring was; `at` null, it's there already (a flight joined in the middle); `quick`, in a quick run it
//                                               comes on small, where the tail is tied: over the wings there'd always be one
//   bangles.shine(line, clap, all)              that line's draw together and light up; `clap`, at once and all gold: a line whose last note was held; `all`: and every other with it
//   bangles.light(line, k, all)                 while that note is held they light up one by one, `k` 0 to 1; `all`: every ring on the tail, for the song's last
//   bangles.lift(key)                           at the end: it leaves the tail, and answers where it was, `{ at, radius }`
//   bangles.update({ along, reaches, behind, camera, dt })      each frame, after the tail: `along(k, into)` a point of it, `k` 0 at the plane to 1; `reaches`, 0 to 1, how much of it there
//                                               is; `behind`, how deep the picture is behind the plane: one that slips off it goes there
//   bangles.size = 1.25                         how much larger all of it is drawn, as the plane and its tail are
//   bangles.long                                how much of the tail they need, 0 to 1
//
// One small mesh laid twice, its far half under the tail and its near half over it: that's what makes it a ring round a ribbon, and not a dot on it.

import * as THREE from 'three';

const POINTS = 24; // the tail is measured at
const FIRST = 0.3; // seen from the plane, world units: the newest sits here
const [APART, BETWEEN] = [0.17, 0.22]; // between two rings of the line being sung, and between two lines
const [ROUND, VARIES, SEEN] = [0.2, 0.16, 0.42]; // a ring's half width on the tail, how much one differs from another, and how much of it is seen, turned as it is
const [CROSSED, FREE] = [0.2, 0.42]; // the tail seen this near another turn of it has no room for a ring, and from there on it does: where it's folded they'd lie in a knot
const TURN = 0.7; // and so far along it is another turn. Only where all of it is drawn larger: on a phone they lie as they did
const FINE = 0.0145; // half its band
const HOOPS = 7; // so many hoops of lines that are over and no more: the older ones lie in one place at the end, as one cuff
const LOOSE = [3, 8]; // of a long run in the line being sung so many hang loose, by the room there is: the older ones join its hoop already, or they'd all be one yellow tube
const [HEAP, PARTED] = [0.075, 0.12]; // two of those this near one another as they're seen are one gold cone: as the tail swings at the eye every other one is out of sight, then three of four, and at last all but the newest, till there's this much between them again
const FLASH = 0.45; // seconds, and that hoop shines a moment for each
const GROWS = 0.05; // which is broader with every line that joins it, ever more slowly: so much to either side at the most
const FULLER = [1.6, 1.0]; // a band, in FINEs: of paint, so broader than a wire, and a line's own hoop that much more the more it's made of
const REACH = 5.6; // and how far it shines, in bands
const SLIPS = 0.55; // seconds from the plane to its place
const SMALL = 1.5; // how much larger than it's worn a quick one comes on
const SHINES = 1.1;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));

/**
 * Where each ring sits, in world units down the tail as it's seen, for their lines from the oldest to the newest, `shut(line)` once a line is over: `{ at: [], long, tight, joined }`. A
 * line that's over is one hoop, however many rings it had, and so are those of a long run that have joined already (`shutAt(i)`). `hoops`: so many of those, and the older ones join in one (`joined`), which is `cuff` broader to either side for it. To go in `room` the air between them gets less (`tight`, 1 with all of it). Pure.
 */
export function placesOf(lines, shut, room, hoops = Infinity, shutAt = (i) => shut(lines[i])) {
    const ended = [...new Set(lines)].filter(shut);
    const joined = new Set(ended.slice(0, Math.max(0, ended.length - hoops))); // all of them in one place
    const cuff = GROWS * (1 - Math.exp(-Math.max(0, joined.size - 1) / 7));
    const at = [];
    let far = 0;
    for (let i = lines.length - 1; i >= 0; i -= 1) {
        at[i] = far;
        if (i) far += lines[i] !== lines[i - 1] ? (joined.has(lines[i]) ? 0 : BETWEEN + (joined.has(lines[i - 1]) ? cuff : 0)) : shutAt(i) ? 0 : APART;
    }
    const tight = Math.min(1, room / Math.max(far, 1e-6));
    return { joined, cuff, at: at.map((x) => FIRST + x * tight), long: FIRST + far * tight, tight };
}

/** How many of the line being sung hang loose, in `room` with `hoops` of the lines before it. Pure. */
export const looseIn = (room, hoops) => clamp((room - hoops * BETWEEN) / (APART * 0.8), ...LOOSE);

export function flightBangles(U, { scene, keep, still = false, most }) {
    const geometry = keep(new THREE.BufferGeometry());
    const [places, spots, looks] = [3, 4, 4].map((n) => new Float32Array(most * 4 * n));
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    geometry.setAttribute('aSpot', new THREE.BufferAttribute(spots, 4)); // from its middle, across the tail and along it, and its two halves
    geometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 4)); // how thick its band is, how it shines, its own seed, and its line's gold
    const backs = new Float32Array(most * 12);
    geometry.setAttribute('aBack', new THREE.BufferAttribute(backs, 3)); // 1, it's on its way, and behind the plane; how much of its own is drawn, once its line is one hoop; and how much paper is left bare round it
    const uBehind = { value: 0 };
    const uGreen = { value: 0 }; // how much of the northern lights there is in the sky: what shines has their green in it then, and never else
    geometry.setIndex(Array.from({ length: most }, (_, i) => [0, 1, 2, 2, 1, 3].map((j) => i * 4 + j)).flat());
    const half = (front) => {
        const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
            side: THREE.DoubleSide, transparent: true, depthWrite: false, // the plane is there already, and one that's worn is nearer than anything
            uniforms: { ...U, uFront: { value: front }, uBehind, uGreen },
            vertexShader: /* glsl */ `attribute vec4 aSpot; attribute vec4 aLook; attribute vec3 aBack; uniform float uBehind; varying vec2 vOwn; varying vec4 vSpot, vLook; void main() { vOwn = aBack.yz; vSpot = aSpot; vLook = aLook; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_Position.z = mix(-0.999, uBehind, aBack.x) * gl_Position.w; }`,
            fragmentShader: /* glsl */ `
#define SHINES_TO ${REACH.toFixed(1)}
uniform sampler2D uNoise; uniform float uFront, uNight, uTime, uStill, uGreen; varying vec2 vOwn; varying vec4 vSpot, vLook;
void main() {
    vec2 q = vSpot.xy / vSpot.zw;
    float r = length(q);
    if (q.y * uFront < 0.0) discard;
    float away = (r - 1.0) / max(length(q / (vSpot.zw * max(r, 0.001))), 0.001); // from the band's middle, world units
    float turn = atan(q.y, q.x);
    float band = vLook.x * (0.62 + 0.38 * abs(q.y) / max(r, 0.001)) * (0.9 + 0.2 * texture2D(uNoise, vec2(turn * 0.12 + vLook.z, vLook.z)).r); // fullest where it turns to us
    float d = abs(away) - band, px = fwidth(vSpot.x) + 0.0001;
    float body = 1.0 - smoothstep(-px, px, d);
    float day = 1.0 - uNight;
    vec3 gold = mix(vec3(0.98, 0.64, 0.05), vec3(0.98, 0.72, 0.28), uNight); // by day the held ring's own
    gold = mix(gold, vLook.w < 0.5 ? vec3(0.96, 0.62, 0.42) : vec3(1.0, 0.84, 0.50), abs(vLook.w - 0.5) * (1.3 - 0.85 * day));
    vec3 light = vec3(1.0, 0.93, 0.66);
    float lit = abs(vLook.y), own = step(vLook.y, -0.001); // under 0: lit in its own gold
    vec3 c = mix(gold, light, smoothstep(0.35, -0.55, away / band) * (0.35 + 0.65 * smoothstep(-0.5, 0.9, cos(turn - 2.1))) * (1.0 - 0.45 * day));
    c = mix(c, vec3(0.42, 0.20, 0.10), smoothstep(-1.6 * px, 0.0, d) * 0.35 * uNight);
    c = mix(c, vec3(0.77, 0.38, 0.03), day * (0.9 * smoothstep(0.1, 1.0, away / band) + 0.3 * smoothstep(-0.6, -1.0, away / band))); // by day its shaded side is deeper gold, never brown
    float at = vLook.z * 6.28 + 1.1 * sin(uTime * 1.7 + vLook.z * 21.0) * (1.0 - uStill); // a glint on each, that runs along it as it sways
    c = mix(c, vec3(1.0, 0.99, 0.92), exp(-pow(length(q / max(r, 0.001) - vec2(cos(at), sin(at))) * (3.0 + day), 2.0)) * (1.0 - 0.45 * day));
    c = mix(c, vec3(1.0, 0.97, 0.80), lit * 0.75);
    float glow = exp(-max(d, 0.0) / (band * 1.6)) * (0.05 * uNight + 0.7 * lit) * (1.0 - smoothstep(1.5, 4.0, d / band)) * (1.0 - smoothstep(0.75, 1.0, length(vSpot.xy / (vSpot.zw + SHINES_TO * vLook.x)))); // gone inside its square, however flat it hangs
    c = mix(mix(vec3(1.0, 0.80, 0.35), mix(vec3(1.0, 0.88, 0.48), vec3(0.62, 0.98, 0.84), uGreen * (1.0 - own)), lit * 0.6), c, body); // shining, what's round it has the northern lights' green in it, while they're there
    // By day the paper is left bare round it, as round a painted thing, so it's gold on any land.
    float bare = day * (1.0 - body) * (1.0 - smoothstep(px, 0.004 + 2.0 * px, d)) * (1.0 - lit);
    c = mix(c, vec3(1.0, 0.97, 0.90), bare);
    float a = max(max(body, glow), bare * vOwn.y) * (uFront > 0.0 ? 1.0 : 0.92) * vOwn.x;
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
    let seenOf = 1; // how much of the air between them is left
    let seen = null; // how long the tail is seen to be, eased: it swings, and they don't jump about on it
    const run = new Float32Array(POINTS + 1); // and how far down it each point of it is, what's folded over left out
    const lies = Array.from({ length: POINTS + 1 }, () => [0, 0, 0]); // where each is seen, from where it's tied, and how far down
    let clock = 0;
    let hoops = HOOPS;
    let loose = LOOSE[1];
    const flashes = new Map(); // the line whose hoop one has just joined, and how long ago
    let lights = null; // the line whose rings are lighting up, and how far that has come
    let claps = null; // the line that has just clapped together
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
        wear(key, line, { at = null, radius = 1, quick = false } = {}) {
            worn.push({ key, line, at: at && !still ? at.clone() : null, quick, radius: quick ? ROUND * SMALL * size : radius, since: at && !still ? 0 : 9, s: null, here: new THREE.Vector3(), r: ROUND * size, n: made, seed: (made++ * 0.618) % 1 });
        },
        shine(line, clap = false, all = false) {
            if (over.has(line)) return;
            over.set(line, 0);
            if (clap) claps = { line, all, since: 0 };
        },
        light(line, k, all = false) {
            lights = { line, k, all };
        },
        lift(key) {
            const i = worn.findIndex((one) => one.key === key);
            if (i < 0) return null;
            const [one] = worn.splice(i, 1);
            return { at: one.here, radius: one.r };
        },
        update({ along, reaches = 1, behind = 0.9, camera, dt }) {
            uBehind.value = behind;
            uGreen.value = clamp((U.uVeil?.value.x ? 0 : (U.uNorth?.value.x ?? 0) * 1.6) + (U.uAurora?.value ?? 0) * U.uNight.value); // a line's own light isn't them
            for (const [line, since] of flashes) if (since > FLASH) flashes.delete(line); else flashes.set(line, since + dt);
            for (const [line, since] of over) over.set(line, since + dt);
            clock += still ? 0 : dt;
            if (claps && (claps.since += dt) > SHINES) claps = null;
            const lighting = lights && worn.filter(({ line }) => lights.all || line === lights.line);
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
            const lines = worn.map(({ line }) => line);
            // As many as there's room for with air between them, and it takes a real change of the tail to join or part any.
            const room = Math.max(0.2, seen * 0.86 - FIRST);
            const holds = clamp((room - 2 * APART) / (BETWEEN * 0.9), 2, HOOPS);
            if (Math.abs(holds - hoops) > 0.8) hoops = Math.round(holds);
            // A line that's over is one hoop, by day and by night: so many thin bands were brown wool by day and a corn cob by night.
            const fit = looseIn(room, Math.min(hoops, over.size));
            if (Math.abs(fit - loose) > 0.8) loose = Math.round(fit);
            for (let i = worn.length - 1 - loose; i >= 0 && lines[i] === lines.at(-1) && !over.has(lines[i]); i -= 1) {
                if (worn[i].shut) break;
                worn[i].shut = true;
                if (!still) flashes.set(lines[i], -0.25); // as it gets there
            }
            const shutAt = (i) => over.has(lines[i]) || !!worn[i]?.shut;
            const { at: spot, long: all, tight, joined, cuff } = placesOf(lines, (line) => over.has(line), room, hoops, shutAt);
            const many = new Map();
            lines.forEach((line, i) => many.set(line, (many.get(line) ?? 0) + (shutAt(i) ? 1 : 0)));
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
            // How clear of one another they are with every nth of them seen: the loose ones, and the hoops of whole lines, which are broader.
            const parted = (n) => ease((n * APART * tight * fits - HEAP) / (PARTED - HEAP));
            const clear = (n) => ease((n * BETWEEN * tight * fits - HEAP * 1.4) / (PARTED - HEAP));
            const [odd, second, fourth, oddLine, evenLine] = [parted(1), parted(2), parted(4), clear(1), clear(2)];
            worn.forEach((one, i) => {
                one.since += dt;
                const k = clamp(one.since / SLIPS);
                one.s = one.s === null || still ? (one.at ? FIRST * 0.4 : spot[i]) : one.s + (spot[i] - one.s) * Math.min(1, dt * (claps?.line === one.line ? 20 : 7));
                const s = Math.min(upTo(shared(one.s)), reaches);
                along(s, here);
                along(Math.min(1, s + 0.03), on);
                along(Math.max(0, s - 0.03), off);
                const [x, y] = across(off, on);
                const l = Math.hypot(x, y);
                const e = ease(k);
                // Loose on it, each at its own slant, and they sway a little; those that have closed up are one hoop, and lie as one.
                const joins = shutAt(i) ? 1 : 0;
                one.joined = one.joined === undefined || still ? joins : one.joined + (joins - one.joined) * Math.min(1, dt * 6);
                const seed = one.seed + (((one.line * 0.618 + 0.31) % 1) - one.seed) * one.joined;
                const slant = (Math.atan2(y, x) || -1.57) + e * ((seed - 0.5) * (0.55 - 0.25 * one.joined) + 0.07 * Math.sin(clock * 5 + seed * 20));
                const [tx, ty] = l > 1e-4 ? [Math.cos(slant), Math.sin(slant)] : [0, -1];
                if (one.at && one.quick) along(0, one.at);
                if (one.at && k < 1) here.lerpVectors(one.at, on.copy(here), ease(clamp(k * 1.25 - 0.25)));
                const own = size * ROUND * (1 + VARIES * (((seed * 7.3) % 1) - 0.5) * 2);
                const r = one.at ? one.radius + (own - one.radius) * (1 - (1 - e) ** 2.2) : own;
                // Turned to us where the tail comes at the eye, as a ring on it would be: they open, and are seen through.
                const open = clamp(1 - l / size / 0.12);
                one.open = one.open === undefined || still ? open : one.open + (open - one.open) * Math.min(1, dt * 5);
                const flat = 1 + (SEEN * (0.55 + 0.45 * seenOf) + 0.34 * one.open * seenOf - 1) * e; // closer together, they're seen more from the side
                one.here.copy(here);
                one.r = r;
                const [clapped, lighted] = [claps, lights].map((now) => !!now && (now.all || now.line === one.line));
                const gold = clapped || lighted || !over.has(one.line);
                const lit = Math.max(over.has(one.line) ? 1 - over.get(one.line) / SHINES : 0, clapped ? 1 - claps.since / SHINES : 0, lighted && (lights.all || !over.has(one.line)) ? 0.72 * ease(lights.k * (lighting.length + 0.5) - lighting.indexOf(one)) : 0, one.shut && flashes.get(one.line) > 0 ? 0.6 * (1 - flashes.get(one.line) / FLASH) : 0);
                const full = Math.min(1, Math.max(0, many.get(one.line) - 1) / 7);
                one.full = one.full === undefined || still ? full : one.full + (full - one.full) * Math.min(1, dt * 6);
                const broad = FULLER[0] + FULLER[1] * one.joined * one.full;
                const ours = lines[i + 1] === one.line && shutAt(i + 1);
                const under = ours || (joined.has(one.line) && joined.has(lines[i + 1])); // they lie on each other: the newest is the hoop, and the rest would only thicken its edges
                one.under = one.under === undefined || still ? Number(under) : one.under + (under - one.under) * Math.min(1, dt * 6);
                const loosely = one.n % 2 ? odd : one.n % 4 ? second : fourth;
                const asHoop = joined.has(one.line) || one.line === lines[0] ? 1 : one.line % 2 ? oddLine : evenLine;
                const heaped = i === worn.length - 1 ? 1 : loosely + (asHoop - loosely) * one.joined;
                const drawn = heaped * (ours ? 1 - ease(Math.min(one.joined, worn[i + 1].joined ?? 0) * 4 - 3) : 1 - ease(one.under * 4 - 3));
                const wide = joined.has(one.line) ? cuff : 0;
                one.cuff = one.cuff === undefined || still ? wide : one.cuff + (wide - one.cuff) * Math.min(1, dt * 4);
                const bare = 0.2 + 0.25 * one.joined;
                const thick = size * (FINE * broad + one.cuff + 0.046 * (1 - e)) * (gold ? 1 + 0.5 * lit : 1);
                const [a, b] = [r + thick * REACH, r * flat + thick * REACH]; // as far as it shines
                [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([p, q], j) => {
                    const [m, n] = [p * a, q * b];
                    backs.set([one.at && k < 1 ? 1 : 0, drawn, bare], (i * 4 + j) * 3);
                    places.set([here.x + right.x * (m * ty + n * tx) + up.x * (n * ty - m * tx), here.y + right.y * (m * ty + n * tx) + up.y * (n * ty - m * tx), here.z + right.z * (m * ty + n * tx) + up.z * (n * ty - m * tx)], (i * 4 + j) * 3);
                    spots.set([m, n, r, r * flat], (i * 4 + j) * 4);
                    looks.set([thick, lit * lit * (3 - 2 * lit) * (gold ? -1 : 1), seed, [0.5, 0.95, 0.12][one.line % 3]], (i * 4 + j) * 4);
                });
            });
            lights = null;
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
            flashes.clear();
            loose = LOOSE[1];
            lights = claps = null;
            long = made = 0;
            seenOf = 1;
            seen = null;
            halves.forEach((mesh) => (mesh.visible = false));
        },
    };
}
