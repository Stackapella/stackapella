// How a guest is drawn with a brush and not built of parts (rare-guests*.js): its outline is a few curves, each wash a shape of its own, laid on a small
// plate and left to run. What paints it reads the plate: where it is, how thick, and where the next wash went. Made once, before the song, and pure, so
// it's the same on every device and can be tested without a picture. Every outline is our own, drawn after looking at photographs nobody owns.
//
// A plate's a good deal of work for a phone, so it's done a few rows at a time: all that washes one is a generator that stops between them, and the page has a turn there
// (index.js, `flightWorldSteps`). `atOnce` does the whole of one.

import * as THREE from 'three';
import { LAND } from '../life/landmap.js';
import { BENT, OVER, PAINT } from '../paint.js';
import { IMAGE, readsLand, RIPPLED } from './rare-guests-kit.js';

const PART = 30000; // looks at a dot or a line between two stops: well under a millisecond

/** All of a generator's work in one go, and what it made. */
export function atOnce(steps) {
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
}

/** A curve through `points`, `[x, y]` each, or `[x, y, 1]` where it turns a corner; round to its start again, or `open`. */
export function curve(points, { open = false, steps = 7 } = {}) {
    const n = points.length;
    const at = (i) => (open ? points[Math.max(0, Math.min(n - 1, i))] : points[(i + n) % n]);
    const line = [];
    for (let i = 0; i < (open ? n - 1 : n); i++) {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        const long = Math.hypot(c[0] - b[0], c[1] - b[1]);
        // Its way through a point is the way between that point's neighbors, never longer than the stretch it's on.
        const way = (from, to, sharp) => {
            if (sharp) return [c[0] - b[0], c[1] - b[1]];
            const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
            return [((to[0] - from[0]) / l) * long, ((to[1] - from[1]) / l) * long];
        };
        const [p, q] = [way(a, c, b[2]), way(b, d, c[2])];
        for (let k = 0; k < steps; k++) {
            const t = k / steps;
            const [t2, t3] = [t * t, t * t * t];
            const [h1, h2, h3, h4] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
            line.push([h1 * b[0] + h2 * p[0] + h3 * c[0] + h4 * q[0], h1 * b[1] + h2 * p[1] + h3 * c[1] + h4 * q[1]]);
        }
    }
    if (open) line.push([points[n - 1][0], points[n - 1][1]]);
    return line;
}

/** A stroke of a loaded brush along `points`, `[x, y, how wide]` each: the outline round it. */
export function stroke(points, steps = 6) {
    const line = curve(points.map(([x, y]) => [x, y]), { open: true, steps });
    const wide = (i) => { const f = i / steps; const k = Math.min(points.length - 2, Math.floor(f)); return points[k][2] + (points[k + 1][2] - points[k][2]) * (f - k); };
    const sides = [1, -1].map((s) => line.map(([x, y], i) => {
        const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [x - (s * wide(i) * (b[1] - a[1])) / l / 2, y + (s * wide(i) * (b[0] - a[0])) / l / 2];
    }));
    return [...sides[0], ...sides[1].reverse()];
}

/** A plate `wide` by `high` dots over `box`, `[left, foot, right, top]` in the drawing's own measure. All that paints on it is a generator (`yield*`). */
export function plate(wide, high, [left, foot, right, top]) {
    const [kx, ky] = [wide / (right - left), high / (top - foot)];
    const LINES = 4; // looks at each row of dots, for a smooth edge
    const blank = () => new Float32Array(wide * high);
    let done = 0;
    /** Whether it's time to stop, after so much more work. */
    const enough = (work) => { done += work; if (done < PART) return false; done = 0; return true; };

    /** One row of an outline laid on `out`: `p` its points in dots, `own` a row to work on. */
    function lay(out, p, row, own) {
        let [least, most] = [wide, -1];
        for (let k = 0; k < LINES; k++) {
            const y = row + (k + 0.5) / LINES;
            const cuts = [];
            for (let i = 0; i < p.length; i++) {
                const [a, b] = [p[i], p[i + 1 === p.length ? 0 : i + 1]];
                if (a[1] <= y !== b[1] <= y) cuts.push([a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), b[1] > a[1] ? 1 : -1]);
            }
            cuts.sort((a, b) => a[0] - b[0]);
            for (let i = 0, round = 0; i < cuts.length - 1; i++) {
                round += cuts[i][1];
                if (!round) continue;
                const [from, to] = [Math.max(0, cuts[i][0]), Math.min(wide, cuts[i + 1][0])];
                if (from >= to) continue;
                least = Math.min(least, Math.floor(from));
                most = Math.max(most, Math.ceil(to) - 1);
                for (let x = Math.floor(from); x < to; x++) own[x] += Math.max(0, Math.min(x + 1, to) - Math.max(x, from)) / LINES;
            }
        }
        for (let x = least; x <= most; x++) {
            out[row * wide + x] = Math.max(out[row * wide + x], own[x]);
            own[x] = 0;
        }
    }
    /** How much of each dot is inside the outlines, `[x, y]` all along: wherever one of them goes round it. */
    function* inside(...outlines) {
        const out = blank();
        const own = new Float32Array(wide);
        for (const outline of outlines) {
            const p = outline.map(([x, y]) => [(x - left) * kx, (y - foot) * ky]);
            const [low, tall] = [Math.max(0, Math.floor(Math.min(...p.map(([, y]) => y)))), Math.min(high - 1, Math.ceil(Math.max(...p.map(([, y]) => y))))];
            for (let row = low; row <= tall; row++) {
                lay(out, p, row, own);
                if (enough(LINES * p.length + wide / 2)) yield;
            }
        }
        return out;
    }
    /** `field` left to run, `far` in the drawing's own measure: three soft passes each way, only where there's paint. */
    function* run(field, far) {
        const reach = [(far * kx) / 2, (far * ky) / 2];
        let [x0, x1, y0, y1] = [wide, -1, high, -1];
        for (let row = 0; row < high; row++) {
            const at = row * wide;
            let [a, b] = [0, wide - 1];
            while (a < wide && !field[at + a]) a++;
            if (a < wide) {
                while (!field[at + b]) b--;
                [x0, x1, y0, y1] = [Math.min(x0, a), Math.max(x1, b), Math.min(y0, row), row];
            }
            if (enough(wide / 2)) yield;
        }
        const out = field.slice();
        if (x1 < 0) return out;
        const [rx, ry] = reach.map((r) => Math.ceil(r + 1) * 3);
        [x0, x1, y0, y1] = [Math.max(0, x0 - rx), Math.min(wide - 1, x1 + rx), Math.max(0, y0 - ry), Math.min(high - 1, y1 + ry)];
        const [step, count, across, lines] = [[1, wide], [x1 - x0 + 1, y1 - y0 + 1], [wide, 1], [y1 - y0 + 1, x1 - x0 + 1]];
        for (const way of [0, 1]) {
            const r = reach[way];
            if (r < 0.05) continue;
            const pad = Math.floor(r) + 1;
            const n = count[way];
            const [from, to] = [new Float32Array(n + 2 * pad), new Float32Array(n + 2 * pad)]; // one line of it, with nothing round it
            for (let line = 0; line < lines[way]; line++) {
                soften(out, y0 * wide + x0 + line * across[way], step[way], n, r, from, to);
                if (enough(n * 4)) yield;
            }
        }
        return out;
    }
    /** A field dot by dot, from others: `(at, x, y)`, `at` its number and where that is in the drawing. */
    function* each(make) {
        const out = blank();
        for (let row = 0; row < high; row++) {
            const y = foot + (row + 0.5) / ky;
            for (let x = 0, i = row * wide; x < wide; x++, i++) out[i] = make(i, left + (x + 0.5) / kx, y);
            if (enough(wide * 2)) yield;
        }
        return out;
    }
    return { wide, high, inside, run, blank, each, /** What's inside the outlines, left to run. */ * soft(far, ...outlines) { return yield* run(yield* inside(...outlines), far); } };
}

/** One line of a field, `n` dots from `start`, softened three times over by `r` dots to either side; `from` and `to` are to work on. */
function soften(out, start, step, n, r, from, to) {
    const whole = Math.floor(r);
    const part = r - whole;
    const pad = whole + 1;
    for (let i = 0; i < n; i++) from[pad + i] = out[start + i * step];
    let [a, b] = [from, to];
    for (let pass = 0; pass < 3; pass++) {
        let sum = 0;
        for (let i = pad - whole; i <= pad + whole; i++) sum += a[i];
        for (let i = pad; i < pad + n; i++) {
            b[i] = (sum + part * (a[i - pad] + a[i + pad])) / (2 * r + 1);
            sum += a[i + pad] - a[i - whole];
        }
        [a, b] = [b, a];
    }
    for (let i = 0; i < n; i++) out[start + i * step] = a[pad + i];
}

/**
 * Drawings on plates of one size as one picture for the graphics chip, `cols` side by side, the first at the foot: `on` the plate, `many` how many (1), and `draw(k)` a generator that gives up to
 * four fields. It's empty till it's painted: `later(steps)` is given that work, to do a part at a time before it's seen; without it, it's done here.
 */
export function sheet({ keep, later = atOnce }, { on: { wide, high }, many = 1, draw }, cols = 1) {
    const across = wide * cols;
    const data = new Uint8Array(across * high * Math.ceil(many / cols) * 4);
    const texture = keep(new THREE.DataTexture(data, across, data.length / 4 / across, THREE.RGBAFormat));
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    later((function* paint() {
        for (let k = 0; k < many; k++) {
            const fields = yield* draw(k);
            const start = Math.floor(k / cols) * high * across + (k % cols) * wide;
            for (let row = 0; row < high; row++) {
                fields.forEach((field, c) => { for (let x = 0; x < wide; x++) data[(start + row * across + x) * 4 + c] = Math.round(255 * Math.max(0, Math.min(1, field[row * wide + x]))); });
                if (row % 24 === 23) yield;
            }
            yield;
        }
        texture.needsUpdate = true;
    })());
    return texture;
}

/**
 * Painted animals standing in the land, each a card that keeps its side to you (`put(i, …)`, then `commit(n)`, the furthest first). `picture`: a plate's, `cols` by `rows` of
 * them, each over `box`: where it is (r), its shade (g), how thick it is (b), and its marks (a: under a half its darks, over it what `mark` colors: a crown, a bill). `straight`:
 * GLSL that may move `q`, the place in the drawing, for a slow movement of its own (`uPose`). `coat`, `dusky` and `dark`: its light wash, the one over it, and its darkest.
 */
export function cards({ scene, U, keep }, { picture, box, cols = 1, rows = 1, count, straight = '', coat, dusky, dark, mark, own = 0.1, grass = 0.07, order = -3.5, solid = false, uniforms = {} }) {
    const [left, foot, right, top] = box;
    const u = { ...U, uPlate: { value: picture }, uIn: { value: 1 }, uOwn: { value: own }, uPose: { value: new THREE.Vector4() }, uMark: { value: mark ?? dark }, uDark: { value: dark }, uDusky: { value: dusky }, uGrass: { value: grass }, ...uniforms };
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([left, foot, 0, right, foot, 0, right, top, 0, left, top, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const attribute = (name) => { const one = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); one.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, one); return one; };
    const [spot, how, coats] = ['aSpot', 'aHow', 'aCoat'].map(attribute);
    for (let i = 0; i < count; i++) coats.setXYZW(i, coat.r, coat.g, coat.b, i * 0.37);
    geometry.instanceCount = 0;
    const vertexShader = /* glsl */ `
${BENT}
attribute vec4 aSpot, aHow, aCoat; varying vec2 vQ; varying vec3 vWorld, vCoat; varying float vDist, vOwn, vFrame, vSide, vThere;
void main() {
    vQ = position.xy; vCoat = aCoat.rgb; vOwn = aCoat.a; vFrame = aHow.y; vSide = aHow.x; vThere = aHow.w;
    vec2 to = normalize(cameraPosition.xz - aSpot.xz); vec3 across = vec3(to.y, 0.0, -to.x);
    float s = sin(aHow.z), c = cos(aHow.z); vec2 p = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * aSpot.w; // leaning, nose up
    vec3 w = aSpot.xyz + across * p.x * aHow.x + vec3(0.0, p.y, 0.0);
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * bent(mv);
}`;
    const reading = /* glsl */ `
varying vec2 vQ; varying vec3 vWorld, vCoat; varying float vDist, vOwn, vFrame, vSide, vThere;
uniform sampler2D uPlate; uniform float uIn, uOwn, uGrass; uniform vec4 uPose; uniform vec3 uMark, uDark, uDusky, uRim;
${PAINT}
const vec4 BOX = vec4(${box.map((x) => x.toFixed(4)).join(', ')}); const vec2 SHEETS = vec2(${cols.toFixed(1)}, ${rows.toFixed(1)});
vec4 onSheet(vec2 p, float k) { return texture2D(uPlate, (p + vec2(mod(k, SHEETS.x), floor(k / SHEETS.x))) / SHEETS); }
vec4 on(vec2 q) {
    vec2 p = (q - BOX.xy) / (BOX.zw - BOX.xy); p = clamp(p, 0.004, 0.996);
    ${cols * rows > 1 ? 'float k = floor(vFrame); return mix(onSheet(p, k), onSheet(p, mod(k + 1.0, SHEETS.x * SHEETS.y)), vFrame - k);' : 'return onSheet(p, 0.0);'}
}
void main() {
    vec2 q = vQ;
    ${straight}
`;
    const material = keep(new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide, uniforms: u, vertexShader,
        fragmentShader: /* glsl */ `${reading}    vec4 slow = nz(vQ * 0.23 + vOwn), fine = nz(vQ * 0.93 + vOwn * 1.7);
    vec2 w = q + ((slow.rg - 0.5) * 0.012 + (fine.gr - 0.5) * 0.010); // a wet edge, never a cut one
    vec4 p = on(w);
    float a = smoothstep(0.26, 0.74, p.r + (fine.b - 0.5) * 0.22);
    ${grass ? 'a *= smoothstep(0.0, uGrass, vQ.y + (fine.r - 0.5) * uGrass * 1.3 + (slow.g - 0.5) * uGrass);' : ''} // its feet are in the grass
    float h = 0.022; vec2 lean = vec2(on(w + vec2(h, 0.0)).b - on(w - vec2(h, 0.0)).b, on(w + vec2(0.0, h)).b - on(w - vec2(0.0, h)).b);
    vec2 from = normalize(vec2(clamp(dot(uLight.xz, normalize(vec2(-(vWorld.z - cameraPosition.z), vWorld.x - cameraPosition.x))) * vSide, -0.35, 0.35), 0.9)); // the sky's side, and a little the sun's
    float light = 0.34 + dot(-lean, from) * 2.6 - p.g * 0.95 + (slow.r - 0.5) * 0.34 + (fine.g - 0.5) * 0.16;
    float one = smoothstep(-0.16, 0.12, light), two = smoothstep(0.22, 0.56, light);
    vec3 shade = uDusky * mix(uFill, vec3(1.0), 0.20 + 0.15 * uOwn), lit = vCoat * mix(uLightColor, vec3(1.0), 0.45 * uOwn), mid = mix(shade * 1.12, lit, 0.52);
    vec3 c = mix(shade * vec3(0.80, 0.80, 0.90), mid, one); c = mix(c, lit, two);
    c *= 0.94 + 0.12 * fine.b;
    float marks = (p.a - 0.5) * 2.0; vec3 ink = mix(uFill, uLightColor, 0.35 + 0.5 * two) ;
    c = mix(c, uDark * mix(ink, vec3(1.0), 0.4 * uOwn), clamp(-marks * 1.15, 0.0, 1.0)); c = mix(c, uMark * mix(ink, vec3(1.0), 0.7 * uOwn) * (0.82 + 0.3 * two), clamp(marks * 1.3, 0.0, 1.0));
    // The sky lies along its back.
    float rim = (1.0 - smoothstep(0.62, 0.98, p.r)) * smoothstep(0.0, 0.10, dot(-lean, from)); c = mix(c, mix(vec3(1.0, 0.97, 0.90), vec3(0.86, 0.93, 1.0), uNight) * mix(uLightColor, vec3(1.0), 0.5), rim * (0.30 + 0.5 * uOwn));
    // Under it, its own soft shade on the grass; round one that has a light of its own, a breath of it.
    float under = ${grass ? 'exp(-pow(vQ.x / 0.52, 2.0) - pow((vQ.y - 0.015) / 0.05, 2.0)) * 0.42 * (1.0 - a)' : '0.0'}, air = p.b * 0.42 * uOwn * uOwn * (1.0 - a);
    c = mix(c, mix(uFill * vec3(0.34, 0.40, 0.56), vCoat * mix(uLightColor, vec3(0.82, 0.90, 1.0), uNight), air / max(air + under, 0.001)), 1.0 - a);
    a = max(a, max(under, air)) * vThere * smoothstep(0.0, 0.5, uIn * 1.5 - 0.5 * slow.g - 0.25 * (1.0 - p.b));
    if (a < 0.006) discard;
    gl_FragColor = vec4(inAir(c, vWorld, vDist * (1.0 - 0.5 * uOwn)), a);
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.visible = false;
    scene.add(mesh);
    if (solid) {
        // Once it's painted, its body hides what's lit behind it later on: a window's light on the water, a lamp.
        const body = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, colorWrite: false, uniforms: u, vertexShader, fragmentShader: `${reading}    if (on(q).r < 0.7 || uIn * vThere < 0.9) discard;\n    gl_FragColor = vec4(1.0);\n}` })));
        body.frustumCulled = false;
        body.renderOrder = order + 0.01;
        mesh.add(body);
    }
    let mirrored = null;
    return {
        mesh, u,
        /** The same in the water at `level` under it, `strong` at most; made once, if at all. */
        image({ level, strong = 0.6 }) {
            const paint = readsLand(keep(new THREE.ShaderMaterial({
                ...OVER, depthTest: false, side: THREE.DoubleSide, uniforms: { ...u, uLevel: { value: level } },
                vertexShader: `uniform float uLevel, uTime;\n${vertexShader.replace('vWorld = w;', `${RIPPLED} vWorld = w;`)}`,
                fragmentShader: material.fragmentShader.replace('void main() {', `${LAND}\n${IMAGE}\nvoid main() {\n    float seen = imageAt(vWorld); if (seen < 0.02) discard;`).replace('vDist * (1.0 - 0.5 * uOwn)), a);', `vDist * (1.0 - 0.5 * uOwn)) * 0.9, a * seen * ${strong.toFixed(2)});`),
            })), U);
            mirrored = new THREE.Mesh(geometry, paint);
            mirrored.frustumCulled = mirrored.visible = false;
            mirrored.renderOrder = -4.9; // on the water, before anything that stands in front of it
            scene.add(mirrored);
            return mirrored;
        },
        dress(i, color) { coats.setXYZW(i, color.r, color.g, color.b, i * 0.37); coats.needsUpdate = true; },
        /** `side` 1 as it's drawn or -1 the other way round; `frame` which picture, and how far to the next; `lean` nose up; `there` how much of it. */
        put(i, { x, y, z, size, side = 1, frame = 0, lean = 0, there = 1 }) { spot.setXYZW(i, x, y, z, size); how.setXYZW(i, side, frame, lean, there); },
        commit(n) { geometry.instanceCount = n; mesh.visible = n > 0; if (mirrored) mirrored.visible = n > 0; if (n) spot.needsUpdate = how.needsUpdate = true; },
    };
}
