// What people built along the way, and never the people (docs/fly-worlds-plan.md): a farm and its windmill, a village whose
// windows light one by one, a stone viaduct, boats, balloons, islands and a lighthouse; and the falls in a gorge. All of it
// simple shapes in one sheet of triangles for each stretch, painted in the land's own light, so a place costs one draw.

import * as THREE from 'three';
import { LISTEN } from './life/listen.js';
import { OVER, PAINT, pigment, SURFACE } from './paint.js';

const WALLS = [0xf6ecd9, 0xf0dcbc, 0xe9cba8, 0xf4f1e8, 0xe3bfa2, 0xdfe0dc];
const ROOFS = [0xc4705a, 0xb0604f, 0x86849a, 0x9a7565, 0xc38458];
const SILKS = [[0xe98a78, 0xf7e6c8], [0xf0c063, 0xf8f0dc], [0x86b6a4, 0xf4ecd6], [0x8fa6d4, 0xf3e4dc], [0xd98aa6, 0xf8ead8]];
const PLAIN = 0;
const WINDOWS = 1; // a wall with windows, lit at night
const AFLOAT = 2; // it bobs on the water
const ALOFT = 3; // a balloon, drifting, aglow in the dark
const LAMP = 4; // a light

/** Triangles gathered: `at(x, y, z, turn)` sets where the next shapes stand. */
export class Shapes {
    constructor() {
        Object.assign(this, { position: [], normal: [], color: [], extra: [], x: 0, y: 0, z: 0, c: 1, s: 0, seed: 0, kind: PLAIN, paint: pigment(0xffffff) });
    }

    at(x, y, z, turn = 0) {
        return Object.assign(this, { x, y, z, c: Math.cos(turn), s: Math.sin(turn) });
    }

    dress(hex, kind = PLAIN, seed = 0) {
        return Object.assign(this, { paint: pigment(hex), kind, seed });
    }

    point([x, y, z], n, u, v) {
        this.position.push(this.x + x * this.c + z * this.s, this.y + y, this.z - x * this.s + z * this.c);
        this.normal.push(n[0] * this.c + n[2] * this.s, n[1], -n[0] * this.s + n[2] * this.c);
        this.color.push(this.paint.r, this.paint.g, this.paint.b);
        this.extra.push(u, v, this.kind, this.seed);
    }

    /** A flat piece with its corners in turn (three or four), anticlockwise from outside; `w` and `h` its size for windows. */
    face(corners, w = 0, h = 0) {
        const [a, b, c] = corners;
        const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const l = Math.hypot(...n) || 1;
        const m = n.map((v) => v / l);
        const uv = [[0, 0], [w, 0], [w, h], [0, h]];
        for (const i of corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) this.point(corners[i], m, uv[i][0], uv[i][1]);
        return this;
    }

    box(w, h, d, { y = 0, x = 0, z = 0, top = true } = {}) {
        const [l, r, b, t, k, f] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
        this.face([[l, b, f], [r, b, f], [r, t, f], [l, t, f]], w, h);
        this.face([[r, b, k], [l, b, k], [l, t, k], [r, t, k]], w, h);
        this.face([[r, b, f], [r, b, k], [r, t, k], [r, t, f]], d, h);
        this.face([[l, b, k], [l, b, f], [l, t, f], [l, t, k]], d, h);
        if (top) this.face([[l, t, f], [r, t, f], [r, t, k], [l, t, k]]);
        return this;
    }

    /** A pitched roof over a box, its gables in the wall's color. */
    roof(w, h, d, y, wall, tile, eaves = 0.25) {
        const { kind, seed } = this;
        this.dress(wall, PLAIN, seed);
        this.face([[-w / 2, y, d / 2], [w / 2, y, d / 2], [0, y + h, d / 2]]);
        this.face([[w / 2, y, -d / 2], [-w / 2, y, -d / 2], [0, y + h, -d / 2]]);
        this.dress(tile, PLAIN, seed);
        const e = d / 2 + eaves;
        const o = eaves * (h / (w / 2));
        this.face([[w / 2 + eaves, y - o, e], [w / 2 + eaves, y - o, -e], [0, y + h, -e], [0, y + h, e]]);
        this.face([[-w / 2 - eaves, y - o, -e], [-w / 2 - eaves, y - o, e], [0, y + h, e], [0, y + h, -e]]);
        return Object.assign(this, { kind });
    }

    /** A turned shape: `profile` its radius and height, point by point; `tint(i)` a color for each of its `n` sides. */
    turned(profile, n, tint = null) {
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const b = ((i + 1) / n) * Math.PI * 2;
            if (tint) this.paint = pigment(tint(i));
            for (let k = 1; k < profile.length; k++) {
                const [r0, y0] = profile[k - 1];
                const [r1, y1] = profile[k];
                const slope = Math.hypot(r1 - r0, y1 - y0) || 1;
                const ny = -(r1 - r0) / slope;
                const nr = (y1 - y0) / slope;
                const corner = (r, y, t) => this.point([Math.sin(t) * r, y, Math.cos(t) * r], [Math.sin(t) * nr, ny, Math.cos(t) * nr], t, y);
                corner(r0, y0, a); corner(r0, y0, b); corner(r1, y1, b);
                corner(r0, y0, a); corner(r1, y1, b); corner(r1, y1, a);
            }
        }
        return this;
    }

    geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
        g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.color, 3));
        g.setAttribute('aExtra', new THREE.Float32BufferAttribute(this.extra, 4));
        return g;
    }
}

/** `mirror`, the level of the water it's upside down in. */
function builtMaterial(U, snow, mirror = null) {
    return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        ...(mirror === null ? {} : { ...OVER, depthTest: false }),
        defines: mirror === null ? {} : { MIRROR: mirror.toFixed(3) },
        uniforms: { ...U, uSnow: { value: snow } },
        vertexShader: /* glsl */ `
${PAINT}
${LISTEN}
uniform float uHearth; attribute vec3 aColor; attribute vec4 aExtra; varying vec3 vColor; varying vec4 vExtra; varying float vWoke;
${SURFACE}
void main() {
    vColor = aColor; vExtra = aExtra;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWoke = max(uHearth, wokeAt(w.xyz + vec3(0.0, 0.0, 62.0))); // windows light further ahead than flowers open
    float t = uStill > 0.5 ? 0.0 : uTime; float s = aExtra.w * 6.283;
    if (aExtra.z > ${(AFLOAT - 0.5).toFixed(1)} && aExtra.z < ${(AFLOAT + 0.5).toFixed(1)}) { w.y += sin(t * 0.9 + s) * 0.09; w.x += sin(t * 0.7 + s) * 0.06 * aExtra.y; }
    if (aExtra.z > ${(ALOFT - 0.5).toFixed(1)} && aExtra.z < ${(ALOFT + 0.5).toFixed(1)}) { w.y += sin(t * 0.28 + s) * 1.1; w.x += sin(t * 0.13 + s) * 1.6; }
    #ifdef MIRROR
    w.y = 2.0 * MIRROR - w.y; w.x += sin(w.y * 2.1 + t) * 0.16;
    #endif
    surface(w, normalize(mat3(modelMatrix) * normal));
}`,
        fragmentShader: /* glsl */ `
uniform float uSnow; uniform vec3 uRim; varying float vWoke; varying vec3 vColor; varying vec4 vExtra; varying vec3 vWorld; varying vec3 vNormal; varying float vDist;
${PAINT}
void main() {
    vec3 n = normalize(vNormal);
    #ifdef MIRROR
    if (gl_FrontFacing) n = -n;
    #else
    if (!gl_FrontFacing) n = -n;
    #endif
    vec4 m = nz(vWorld.xy * 0.11 + vWorld.zz * vec2(0.09, 0.05));
    float kind = vExtra.z;
    vec3 lit = vColor, shade = vColor * vec3(0.76, 0.76, 0.84);
    if (uSnow > 0.5 && kind < 1.5) {
        float lies = smoothstep(0.35, 0.55, n.y + (m.b - 0.5) * 0.2);
        lit = mix(lit, vec3(0.99, 0.98, 0.965), lies);
        shade = mix(shade, vec3(0.74, 0.8, 0.92), lies);
    }
    float tone = toneOf(n, m.r);
    vec3 c = washOf(lit, shade, tone) * (0.9 + 0.2 * m.g);
    c += uRim * pow(1.0 - abs(dot(n, normalize(cameraPosition - vWorld))), 3.0) * 0.4;
    c += vColor * vec3(0.1, 0.12, 0.2) * uNight; // the sky's own light: no wall is ever black
    float dark = clamp(uNight * 1.15 + uDusk * 0.3, 0.0, 1.0);
    vec3 warmth = vec3(1.0, 0.8, 0.46);
    vec3 glow = vec3(0.0);
    if (kind > 0.5 && kind < 1.5) {
        // Windows: little panes, dark by day, coming on one by one as it grows dark.
        vec2 size = vec2(1.25, 1.45);
        vec2 pane = vec2(vExtra.x - 0.2, vExtra.y - 0.95) / size;
        vec2 id = floor(pane);
        vec2 f = abs(fract(pane) - 0.5);
        float r = hash1(id + vExtra.w * 97.0);
        float in2 = (1.0 - smoothstep(0.15, 0.2, f.x)) * (1.0 - smoothstep(0.17, 0.22, f.y)) * step(0.0, pane.y) * step(0.3, fract(r * 7.3));
        float on = smoothstep(r * 0.75, r * 0.75 + 0.14, dark) * step(r, 0.86);
        // A few are lit already; the rest come on, one after another, as the song reaches them.
        on *= max(step(r, 0.16), smoothstep(r * 0.72, r * 0.72 + 0.12, vWoke));
        c = mix(c, vColor * uFill * 0.42, in2 * 0.75);
        c = mix(c, warmth * (0.95 + 0.1 * r), in2 * on);
        // The warmth spills on the wall round it.
        c += warmth * on * 0.16 * (1.0 - smoothstep(0.1, 0.75, length(f)));
    } else if (kind > 2.5 && kind < 3.5) {
        // Silk, light coming through it; a burner's glow from below at night.
        c = mix(c, vColor * uLightColor, 0.4);
        glow = vColor * vec3(1.0, 0.72, 0.42) * (0.75 - 0.5 * smoothstep(1.0, 5.4, vExtra.y)) * dark * (0.8 + 0.2 * sin(uTime * 0.6 + vExtra.w * 20.0));
        c += glow;
    } else if (kind > 3.5) c = mix(c, warmth * 1.15, dark);
    float a = 1.0;
    #ifdef MIRROR
    a = 0.62 * smoothstep(0.3, 0.56, nz(vec2(vWorld.x * 0.05, vWorld.y * 0.3 + uTime * 0.03)).g + 0.14) * step(vWorld.y, MIRROR);
    c *= 0.86;
    #endif
    gl_FragColor = vec4(inAir(c, vWorld, vDist * (1.0 - 0.35 * dark)), a);
}`,
    });
}

/** The places' landmarks. Each builds into `shapes`, plants through `grow`, and keeps its ground clear of trees. */
const LANDMARKS = {
    farm(w) {
        const { leg, lay, roll } = w;
        const at = w.stage(leg, 11);
        const side = leg.side;
        // The farmyard: a barn, its long shed, a house; the mill on a rise across the way.
        // On a rise beside the way, so it stands up against the lake and the mountain, and goes by at your shoulder, never under your feet.
        const x = lay.path(at) + side * 9;
        lay.knoll({ x: x + side * 4, beat: at + 0.8, r: 17, h: 6.2 });
        const turn = side * -0.5;
        w.house(x, at, { w: 5.4, d: 8.4, h: 3.6, pitch: 3, wall: 0xb8614c, tile: 0x8d6f68, turn, windows: false });
        w.house(x + side * 8.5, at + 2.2, { w: 4.4, d: 6.2, h: 3.2, pitch: 2.5, wall: 0xf4ead6, tile: 0xc4705a, turn: turn + 1.2, chimney: true });
        w.house(x + side * 4.5, at - 3.4, { w: 3.6, d: 8, h: 2.3, pitch: 1.7, wall: 0xd9b48c, tile: 0x9a7565, turn: turn + 1.6, windows: false });
        w.footbridge(at - 4);
        lay.knoll({ x: lay.path(at + 6.5) - side * 12, beat: at + 6.5, r: 11, h: 3.4 });
        w.windmill(lay.path(at + 6.5) - side * 12, at + 6.5);
        for (let i = 0; i < 16; i++) {
            const beat = leg.start + 2 + roll() * (leg.stop - leg.start);
            const bx = lay.path(beat) + (roll() < 0.5 ? -1 : 1) * (12 + roll() * 26);
            if (lay.shore(bx, beat) < 3 || w.clear(bx, beat, 2)) continue;
            w.stand(bx, beat, 0, 1.4).dress(0xe9cf86, PLAIN, roll()).turned([[0.95, 0], [1.05, 0.75], [0.62, 1.45], [0, 1.85]], 8); // a haystack
        }
    },
    cottage(w) {
        const at = w.stage(w.leg, 10);
        const x = w.lay.path(at) + w.leg.side * 17;
        w.house(x, at, { w: 3.6, d: 5.6, h: 2.6, pitch: 2, wall: 0xf4ead6, tile: 0xc4705a, turn: w.leg.side * -0.5, chimney: true });
        w.house(x + w.leg.side * 5, at + 1.6, { w: 2.6, d: 3.6, h: 1.9, pitch: 1.4, wall: 0xe9cba8, tile: 0x9a7565, turn: 1, windows: false });
    },
    mill(w) {
        const at = w.stage(w.leg, 11);
        w.windmill(w.lay.path(at) + w.leg.side * 20, at);
        if (w.leg.stop - w.leg.start > 14) w.windmill(w.lay.path(at + 8) - w.leg.side * 28, at + 8);
    },
    village(w) {
        const { leg, lay, roll, course } = w;
        w.arches(Math.min(leg.start + 8.5, course.beats - 3.5)); // crossed before the last note's done, or its deck would cut across the sunrise
        const count = Math.min(50, Math.round((leg.stop - leg.start) * 1.9) + 18);
        for (let i = 0, tries = 0; i < count && tries < count * 9; tries++) {
            const side = roll() < 0.5 ? -1 : 1;
            const beat = leg.start + 11 + roll() * (leg.stop - leg.start + 5);
            const x = lay.path(beat) + side * (14 + roll() ** 1.7 * 30); // never so close that one fills a corner of the picture
            if (lay.shore(x, beat) < 3 || w.clear(x, beat, 4.4)) continue;
            if (beat > w.course.beats - 3 && beat < w.course.beats + 7 && Math.abs(x - lay.path(beat)) < 10.5) continue; // the sunrise's own view stays open
            const wide = 3.4 + roll() * 1.5;
            w.house(x, beat, { w: wide, d: 4 + roll() * 2.2, h: 1.9 + roll() * 1.4 + (roll() < 0.2 ? 1.2 : 0), pitch: wide * (0.52 + roll() * 0.16), wall: WALLS[Math.floor(roll() * WALLS.length)], tile: ROOFS[Math.floor(roll() * ROOFS.length)], turn: side * -0.35 + (roll() - 0.5) * 0.9 + (roll() < 0.35 ? Math.PI / 2 : 0), chimney: roll() < 0.6 });
            i += 1;
        }
    },
    viaduct: (w) => w.arches(w.stage(w.leg, 12)),
    /** A plank jetty and its rowboat, where the flight begins; nothing in a world kept to land and light alone. */
    mooring(w) {
        const { leg, lay } = w;
        if (w.wild) return;
        const at = leg.start + 5;
        const n = lay.now(at);
        const x = lay.riverAt(at) + leg.side * (n.river + 1.6);
        const s = w.shapes.at(x, lay.water(at), -at * w.BEAT, leg.side > 0 ? 0 : Math.PI);
        s.dress(0xd9b48c, PLAIN, 0.3).box(6.6, 0.16, 1.5, { x: -1.6, y: 0.62 });
        s.dress(0x9a7565, PLAIN, 0.3);
        for (const px of [-4.6, -2.4, 0.2]) for (const pz of [-0.68, 0.68]) s.box(0.17, 1.5, 0.17, { x: px, y: -0.4, z: pz });
        w.taken(x, at, 4.5);
        w.boat(at - 0.75, { sail: false, near: 0, far: 0, big: 0.95, x: x - leg.side * 4.2, turn: 1.45 });
    },
    /** An old castle on its rock in the loch, seen from the first and reached at the last; its windows light one by one, and the sun comes up beside it. */
    castle(w) {
        const { course, lay, roll, morning } = w;
        const at = course.beats + 23;
        const far = 24 * w.BEAT + 14;
        const x = lay.path(course.beats + 1) + (morning.az + (morning.az < 0 ? 0.105 : -0.105)) * far;
        lay.knoll({ x, beat: at, r: 15, h: 3.6, cliff: true });
        const level = lay.water(at);
        w.lot.mirror = level;
        w.later(() => {
            const y = level + 2.4;
            const z = -at * w.BEAT;
            const stone = 0xcdbfa8;
            const dark = 0xa99c92;
            const slate = 0x6f7690;
            const s = w.shapes;
            const block = (bx, bz, wide, h, d, turn, windows, up = 0) => {
                s.at(x + bx, y + up, z + bz, turn).dress(stone, windows ? WINDOWS : PLAIN, roll()).box(wide, h, d);
                s.dress(dark, PLAIN, 0.4);
                const n = Math.max(3, Math.round(wide / 0.95));
                for (let i = 0; i < n; i += 1) for (const e of [-1, 1]) if (i % 2 === 0) s.box(wide / n, 0.55, 0.3, { x: ((i + 0.5) / n - 0.5) * wide, y: h, z: e * (d / 2 - 0.12) });
            };
            const tower = (bx, bz, r, h, cone) => {
                s.at(x + bx, y - 1.5, z + bz).dress(stone, WINDOWS, roll()).turned([[r * 1.12, 0], [r, 1.5], [r * 0.96, h]], 10);
                s.dress(dark, PLAIN, 0.4).turned([[r * 0.96, h], [r * 1.22, h + 0.35], [r * 1.22, h + 1.1], [r * 0.9, h + 1.1]], 10);
                if (cone) s.dress(slate, PLAIN, 0.4).turned([[r * 1.3, h + 1.0], [r * 0.5, h + 1 + cone * 0.62], [0, h + 1 + cone]], 10);
            };
            // The keep, high at the back; a hall before it; walls and round towers down to the rock's edge.
            block(1.2, -2.2, 5.2, 10.6, 4.6, 0.12, true);
            tower(4.1, -4.0, 1.25, 14.2, 3.6);
            block(-3.4, -0.4, 5.6, 5.6, 3.8, -0.16, true);
            s.at(x - 3.4, y, z - 0.4, -0.16).roof(5.6, 2.4, 3.8, 5.6, stone, slate, 0.2);
            block(0.4, 3.6, 12.4, 3.1, 0.9, 0.03, false, -0.6);
            block(6.6, 0.6, 0.9, 3.1, 6.6, 0, false, -0.6);
            tower(-6.6, 3.0, 1.5, 6.6, 3.2);
            tower(6.7, 3.7, 1.3, 5.4, 0);
            tower(-7.2, -2.2, 1.15, 8.2, 2.9);
            // The causeway to the shore, on its low arches.
            const side = morning.az < 0 ? 1 : -1;
            s.at(x, level, z).dress(stone, PLAIN, 0.3).box(26, 0.7, 2, { x: side * 21, y: 1.9, z: 1 });
            for (let i = 0; i < 6; i++) s.box(1.3, 2.4, 2.2, { x: side * (10 + i * 4.6), y: -0.4, z: 1 });
            for (const [lx, ly, when] of [[1.2, 7, 0.25], [-3.4, 3, 0.35], [4.1, 11, 0.5], [-6.6, 4, 0.6]]) w.lamp(x + lx, y + ly, z + 2.6, 5, when);
        });
    },
    /** The sunrise's own: a sail or two going out with the light. */
    dawn(w) {
        if (w.castle) return LANDMARKS.castle(w);
        const { course, roll, lay } = w;
        if (w.wild || w.winter || lay.dawn.numbers.river < 8) return; // open country, ice, or no water to sail on
        w.boat(course.beats + 13 + roll() * 3, { sail: true, near: 4.5, far: 7, side: 1 });
        w.boat(course.beats + 24 + roll() * 6, { sail: true, near: 6, far: 10, side: -1, big: 1.2 });
    },
    boats(w) {
        const { leg, roll } = w;
        if (w.wild) return;
        if (w.winter) {
            // Nothing sails on ice: two small islands stand in it with their firs.
            w.island(leg.start + 9, -leg.side, 15, 8, 3.4, false);
            w.island(leg.start + 17, leg.side, 21, 10, 4.2, false);
            return;
        }
        for (let i = 0; i < 6; i++) w.boat(leg.start + 5 + ((i + roll() * 0.7) / 6) * (leg.stop - leg.start + 14), { sail: i % 3 !== 2, near: 9, far: 28 });
    },
    sails(w) {
        const { leg, roll } = w;
        const n = Math.min(16, 7 + Math.round((leg.stop - leg.start) / 4));
        for (let i = 0; i < n; i++) w.boat(leg.start + 5 + ((i + roll() * 0.7) / n) * (leg.stop - leg.start + 22), { sail: true, near: 9, far: 46, big: 1.35 });
        w.island(leg.stop + 9, -leg.side, 30, 9, 6);
    },
    islands(w) {
        const { leg, roll } = w;
        const n = Math.max(3, Math.round((leg.stop - leg.start) / 5));
        for (let i = 0; i < n; i++) w.island(leg.start + 7 + (i / n) * (leg.stop - leg.start + 8), i % 2 ? -leg.side : leg.side, 20 + roll() * 22, 8 + roll() * 8, 5 + roll() * 7);
        w.boat(leg.start + 10, { sail: true, near: 9, far: 14, big: 1.3 });
        w.boat(leg.start + 19, { sail: true, near: 12, far: 20, big: 1.3 });
    },
    cliffs(w) {
        const { leg, roll } = w;
        for (let i = 0; i < 4; i++) w.island(leg.start - 2 + i * ((leg.stop - leg.start) / 3.2), leg.side, 40 + roll() * 6, 24, 15 + roll() * 5, true);
        w.island(leg.start + (leg.stop - leg.start) * 0.8 + 6, -leg.side, 28, 7, 9, true);
        w.boat(leg.start + 12, { sail: true, near: 8, far: 12, big: 1.3 });
    },
    lighthouse(w) {
        const { leg, lay } = w;
        // Ahead all through the night, and still there as the sun comes up beside it.
        const at = w.course.beats + 15;
        const x = lay.path(at) + 10.5 * (w.morning.az < 0 ? 1 : -1); // on the side the sun doesn't come up
        w.rock(x, at, 9, 5.5);
        w.later(() => {
            const y = lay.height(x, at) - 0.4;
            const s = w.shapes.at(x, y, -at * w.BEAT);
            s.dress(0xf8f3e8, PLAIN, 0.5).turned([[1.7, 0], [1.45, 2.6]], 12);
            s.dress(0xcf6a57, PLAIN, 0.5).turned([[1.45, 2.6], [1.28, 4.4]], 12);
            s.dress(0xf8f3e8, PLAIN, 0.5).turned([[1.28, 4.4], [1.1, 6.4]], 12);
            s.dress(0xcf6a57, PLAIN, 0.5).turned([[1.1, 6.4], [1, 7.6], [1.5, 7.6], [1.5, 7.9], [0, 7.9]], 12);
            s.dress(0xffe2a0, LAMP, 0.5).turned([[0.8, 7.9], [0.8, 9.1]], 10);
            s.dress(0xcf6a57, PLAIN, 0.5).turned([[1.05, 9.1], [0, 10.2]], 12);
            w.lamp(x, y + 8.5, -at * w.BEAT, 9, 0.02);
            w.beam(x, y + 8.5, -at * w.BEAT);
            w.house(x + 3.6, at + 0.6, { w: 2.6, d: 3.6, h: 1.9, pitch: 1.4, wall: 0xf8f3e8, tile: 0x9a7565, turn: 0.4, chimney: true });
        });
        for (let beat = leg.start + 9; beat < at - 6; beat += 9) w.boat(beat, { sail: true, near: 9, far: 20, big: 1.3 });
        if (leg.stop - leg.start > 16) w.island(leg.start + (leg.stop - leg.start) * 0.5, -1, 26, 9, 6);
        w.island(at + 16, -1, 34, 10, 6);
    },
    balloons(w) {
        const { leg, lay, roll, course } = w;
        const n = Math.min(11, 6 + Math.round((leg.stop - leg.start) / 7));
        const top = (course.high - course.low) * w.UNIT;
        for (let i = 0; i < n; i++) {
            const beat = leg.start + 7 + ((i + roll() * 0.6) / n) * (leg.stop - leg.start + 14);
            const x = lay.path(beat) + (i % 2 ? -1 : 1) * leg.side * (10 + roll() * 17);
            const y = Math.max(lay.now(beat).floor + 7, (0.15 + roll() * 0.95) * top) + (i % 3 === 0 ? 5 : 0);
            const size = 0.72 + roll() * 0.35;
            const silk = SILKS[Math.floor(roll() * SILKS.length)];
            const seed = roll();
            const s = w.shapes.at(x, y, -beat * w.BEAT, roll() * 3).dress(silk[0], ALOFT, seed);
            s.turned([[0.5, 1.2], [1.25, 2.1], [2.05, 3.3], [2.35, 4.5], [2.05, 5.7], [1.2, 6.6], [0, 6.95]].map(([r, h]) => [r * size, h * size]), 12, (k) => silk[k % 2]);
            s.dress(0xa8764f, ALOFT, seed).box(0.62 * size, 0.5 * size, 0.62 * size);
            w.lamp(x, y + 2 * size, -beat * w.BEAT, 5 * size, 0.35 + seed * 0.3);
        }
    },
};

/**
 * Everything built: `raise(leg)` puts up a place's landmark (before the land is cut, so islands rise with it), `finish()` makes the
 * meshes. Returned pieces: `{ mesh, from, to }`; `move(time)` turns the sails and the lighthouse's beam.
 */
export function building(scene, U, { wild = false, castle = false, morning, lay, course, BEAT, UNIT, pigments, keep, taken, clear, grow }) {
    const lots = []; // each leg's shapes
    const lamps = [];
    const spills = []; // each lit house's light, on the ground before it and in the water
    const sails = [];
    const beams = [];
    const waiting = [];
    const spans = []; // the viaducts, for the water to mirror and the train to cross
    const chimneys = []; // where smoke may rise: x, y, z, beat, and a number of its own
    let shapes = null;

    const w = {
        lay, course, BEAT, UNIT, taken, clear, wild, castle, morning, winter: pigments.snow > 0.5,
        /** Where a landmark stands: so many beats ahead of the plane as the place's phrase begins, in full view. */
        stage: (leg, ahead) => leg.start + Math.min(ahead, (leg.stop - leg.start) * 0.75 + 3),
        later: (work) => waiting.push([shapes, work]),
        stand(x, beat, turn, room) {
            taken(x, beat, room);
            return shapes.at(x, lay.height(x, beat) - 0.15, -beat * BEAT, turn);
        },
        span: (s) => spans.push(s),
        lamp: (x, y, z, size, when) => lamps.push(x, y, z, size, when),
        beam: (x, y, z) => beams.push([x, y, z]),
        house(x, beat, { w: wide, d, h, pitch, wall, tile, turn, chimney = false, windows = true }) {
            const seed = w.roll();
            const y = lay.height(x, beat);
            taken(x, beat, Math.max(wide, d) * 0.75);
            const s = shapes.at(x, y - 1, -beat * BEAT, turn);
            s.dress(wall, windows ? WINDOWS : PLAIN, seed).box(wide, h + 1, d, { top: false });
            s.roof(wide, pitch, d, h + 1, wall, tile);
            if (chimney) {
                s.dress(0xb98e78, PLAIN, seed).box(0.5, 1.3, 0.5, { x: wide * 0.22, y: h + 1 + pitch * 0.55, z: d * 0.24 });
                chimneys.push([x + wide * 0.22 * s.c + d * 0.24 * s.s, y + h + pitch * 0.55 + 1.35, -beat * BEAT - wide * 0.22 * s.s + d * 0.24 * s.c, beat, seed]);
            }
            if (windows) {
                lamps.push(x, y + h * 0.55, -beat * BEAT + d * 0.5 + 0.3, 4.2, 0.2 + seed * 0.6);
                spills.push(x, y, -beat * BEAT + d * 0.5, lay.water(beat), 0.2 + seed * 0.6);
            }
        },
        windmill(x, beat) {
            const y = lay.height(x, beat) - 0.4;
            const z = -beat * BEAT;
            taken(x, beat, 4);
            const s = shapes.at(x, y, z);
            s.dress(0xf6ecd9, PLAIN, 0.2).turned([[2, 0], [1.75, 2.4], [1.35, 6.2]], 10);
            s.dress(0x9a6a5a, PLAIN, 0.2).turned([[1.6, 6.2], [1.35, 7.1], [0, 8]], 10);
            s.dress(0x7f6a62, PLAIN, 0.2).box(0.9, 1.6, 0.2, { y: 0.2, z: 1.98 });
            sails.push([x, y + 6.7, z + 1.75, w.roll() * 3]);
        },
        boat(beat, { sail, near, far, big = 1, side = w.roll() < 0.5 ? -1 : 1, x = lay.path(beat) + side * (near + w.roll() * (far - near)), turn = w.roll() * 6.3 }) {
            const spot = [x, beat, turn, w.roll()];
            taken(x, beat, 2.5 * big);
            w.later(() => {
                if (lay.shore(spot[0], spot[1]) > (sail ? -2 : -0.8)) return;
                const s = shapes.at(spot[0], lay.water(spot[1]) - 0.05, -spot[1] * BEAT, spot[2]);
                const seed = spot[3];
                const k = big;
                s.dress(seed < 0.5 ? 0x8a5f4c : 0x4f7184, AFLOAT, seed);
                for (const e of [-1, 1]) {
                    s.face([[0, 0, 1.7 * k], [e * 0.6 * k, 0, 0.3 * k], [e * 0.72 * k, 0.5 * k, 0.2 * k], [0, 0.62 * k, 1.95 * k]]);
                    s.face([[e * 0.6 * k, 0, 0.3 * k], [e * 0.45 * k, 0, -1.5 * k], [e * 0.55 * k, 0.48 * k, -1.6 * k], [e * 0.72 * k, 0.5 * k, 0.2 * k]]);
                }
                s.face([[-0.55 * k, 0, -1.55 * k], [0.55 * k, 0, -1.55 * k], [0.55 * k, 0.48 * k, -1.6 * k], [-0.55 * k, 0.48 * k, -1.6 * k]]);
                if (!sail) return;
                s.dress(0x7f6a62, AFLOAT, seed).box(0.09 * k, 4.2 * k, 0.09 * k, { y: 0.3 * k, z: 0.35 * k });
                s.dress(seed < 0.3 ? 0xd98e6e : 0xfaf4e6, AFLOAT, seed).face([[0, 0.8 * k, 0.25 * k], [0.35 * k, 0.8 * k, -1.7 * k], [0, 4.3 * k, 0.3 * k]]);
                s.dress(0xf6ecd9, AFLOAT, seed).face([[0, 0.8 * k, 0.5 * k], [0, 3.6 * k, 0.42 * k], [0.2 * k, 0.75 * k, 1.8 * k]]);
            });
        },
        rock: (x, beat, r, h) => lay.knoll({ x, beat, r, h, cliff: true }),
        island(beat, side, away, r, h, cliff = w.roll() < 0.5) {
            const x = lay.path(beat) + side * (away + r * 0.4);
            lay.knoll({ x, beat, r, h, cliff });
            const n = Math.round(r * 0.9);
            const { roll } = w;
            w.later(() => {
                for (let i = 0; i < n; i++) {
                    const a = roll() * Math.PI * 2;
                    const d = Math.sqrt(roll()) * r * 0.62;
                    const tx = x + Math.cos(a) * d;
                    const tb = beat + (Math.sin(a) * d) / BEAT;
                    if (Math.abs(tx - lay.path(tb)) > 10 && lay.shore(tx, tb) > 1.6) grow.add(roll() < 0.7 ? 'pine' : 'bush', tx, tb, roll() < 0.7 ? 4.2 : 1.7, roll);
                }
            });
        },
        /** A stone viaduct from one side of the valley to the other, well under the lowest ring near it. */
        arches(at) {
            const n = { ...lay.now(at) };
            const lowest = Math.min(course.high, ...course.notes.filter((note) => note.beat + note.length > at - 5 && note.beat < at + 5).map((note) => note.midi));
            const deck = n.floor + Math.min(6, ((lowest - course.low) * UNIT - n.floor) * 0.42);
            const z = -at * BEAT;
            const span = 9;
            const pier = 1.7;
            const middle = lay.path(at);
            const s = shapes.at(0, 0, 0);
            const stone = 0xe0d0b2;
            const steps = 8;
            for (let i = -9; i < 9; i++) {
                const x0 = middle + i * span;
                const foot = Math.min(lay.height(x0, at), n.floor - 0.6) - 1;
                if (lay.height(x0 + span / 2, at) > deck + 1) continue;
                s.dress(stone, PLAIN, 0.3);
                s.box(pier, deck - foot, 3, { x: x0, y: foot, z, top: false });
                const r = (span - pier) / 2;
                const cx = x0 + span / 2;
                const spring = deck - r - 0.8;
                for (let k = 0; k < steps; k++) {
                    const a0 = Math.PI - (k / steps) * Math.PI;
                    const a1 = Math.PI - ((k + 1) / steps) * Math.PI;
                    const p0 = [cx + Math.cos(a0) * r, spring + Math.sin(a0) * r];
                    const p1 = [cx + Math.cos(a1) * r, spring + Math.sin(a1) * r];
                    s.face([[p0[0], p0[1], z + 1.5], [p1[0], p1[1], z + 1.5], [p1[0], deck, z + 1.5], [p0[0], deck, z + 1.5]]);
                    s.dress(0xb9a48c, PLAIN, 0.3).face([[p0[0], p0[1], z - 1.5], [p1[0], p1[1], z - 1.5], [p1[0], p1[1], z + 1.5], [p0[0], p0[1], z + 1.5]]);
                    s.dress(stone, PLAIN, 0.3);
                }
            }
            s.dress(0xead9ba, PLAIN, 0.4);
            s.box(18 * span, 0.7, 3.5, { x: middle, y: deck, z });
            s.dress(0xd6c4a4, PLAIN, 0.4);
            s.box(18 * span, 0.55, 0.3, { x: middle, y: deck + 0.7, z: z + 1.6 }).box(18 * span, 0.55, 0.3, { x: middle, y: deck + 0.7, z: z - 1.6 });
            w.span([middle, z + 1.5, deck + 1.2 - lay.water(at), deck - (span - pier) / 2 - 0.8 - lay.water(at), at]);
            w.taken(middle, at, 6);
            for (let i = -9; i <= 9; i++) w.taken(middle + i * span, at, 5);
        },
        /** A little humped bridge over the river. */
        footbridge(beat) {
            const n = lay.now(beat);
            if (n.river < 1 || n.river > 9) return;
            const x = lay.riverAt(beat);
            const half = n.river + 3;
            const s = shapes.at(x, lay.water(beat), -beat * BEAT);
            taken(x, beat, half + 1);
            const up = (u) => 0.9 + 1.7 * (1 - u * u);
            const steps = 10;
            for (let i = 0; i < steps; i++) {
                const a = (i / steps) * 2 - 1;
                const b = ((i + 1) / steps) * 2 - 1;
                const arch = (u) => (Math.abs(u) < 0.72 ? Math.sqrt(1 - (u / 0.72) ** 2) * 1.75 : -1.5);
                s.dress(0xddcaa8, PLAIN, 0.6);
                for (const f of [1, -1]) s.face([[a * half, arch(a), f], [b * half, arch(b), f], [b * half, up(b) + 0.45, f], [a * half, up(a) + 0.45, f]]);
                s.dress(0xcbb899, PLAIN, 0.6).face([[a * half, up(a), 1], [b * half, up(b), 1], [b * half, up(b), -1], [a * half, up(a), -1]]);
            }
        },
    };

    function raise(leg, roll, build) {
        shapes = new Shapes();
        const lot = { shapes, leg };
        lots.push(lot);
        Object.assign(w, { leg, roll, shapes, lot });
        LANDMARKS[build]?.(w);
    }

    function finish({ pixels }) {
        for (const [set, work] of waiting) {
            shapes = set;
            w.shapes = set;
            work();
        }
        const pieces = [];
        const material = keep(builtMaterial(U, pigments.snow));
        for (const lot of lots) {
            if (!lot.shapes.position.length) continue;
            const mesh = new THREE.Mesh(keep(lot.shapes.geometry()), material);
            mesh.renderOrder = -4;
            mesh.frustumCulled = false;
            scene.add(mesh);
            pieces.push({ mesh, from: lot.leg.start - 4, to: lot.leg.stop + 40 });
            if (lot.mirror === undefined) continue;
            const image = new THREE.Mesh(mesh.geometry, keep(builtMaterial(U, pigments.snow, lot.mirror)));
            image.renderOrder = -4.9; // on the water, before anything that stands in front of it
            image.frustumCulled = false;
            scene.add(image);
            pieces.push({ mesh: image, from: lot.leg.start - 4, to: lot.leg.stop + 40, seen: 26 });
        }
        // The mills' sails: one shape, turning.
        const turning = [];
        if (sails.length) {
            const s = new Shapes();
            for (let i = 0; i < 4; i++) {
                const a = (i * Math.PI) / 2;
                const spin = ([x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
                s.dress(0x7f6a62, PLAIN, 0.2).face([[-0.07, 0, 0.02], [0.07, 0, 0.02], [0.07, 5, 0.02], [-0.07, 5, 0.02]].map(spin));
                s.dress(0xfaf0dc, PLAIN, 0.2).face([[0.07, 1, 0], [0.95, 1, 0.12], [0.95, 4.9, 0.12], [0.07, 4.9, 0]].map(spin));
            }
            const geometry = keep(s.geometry());
            for (const [x, y, z, turn] of sails) {
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.set(x, y, z);
                mesh.rotation.z = turn;
                mesh.renderOrder = -4;
                scene.add(mesh);
                turning.push({ mesh, turn });
                pieces.push({ mesh, from: -z / BEAT - 2, to: -z / BEAT + 1 });
            }
        }
        const lights = lamps.length ? glows(pixels) : null;
        const spilt = spills.length ? spill() : null;
        const sweeping = beams.map(sweep);
        return {
            pieces,
            lights: [lights, spilt].filter(Boolean),
            spans,
            chimneys,
            move(time) {
                for (const { mesh, turn } of turning) mesh.rotation.z = turn - time * 0.55;
                for (const mesh of sweeping) {
                    mesh.rotation.y = time * 0.35;
                    mesh.visible = U.uNight.value > 0.02;
                }
            },
        };
    }

    /** Warm light bled into the wet paper round each window and lamp. */
    function glows(pixels) {
        const geometry = keep(new THREE.BufferGeometry());
        const n = lamps.length / 5;
        const position = new Float32Array(n * 3);
        const glow = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
            position.set(lamps.slice(i * 5, i * 5 + 3), i * 3);
            glow.set(lamps.slice(i * 5 + 3, i * 5 + 5), i * 2);
        }
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        geometry.setAttribute('aGlow', new THREE.BufferAttribute(glow, 2));
        const mesh = new THREE.Points(geometry, keep(new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            uniforms: { ...U, uPixels: pixels },
            vertexShader: /* glsl */ `${PAINT}
${LISTEN}
attribute vec2 aGlow; uniform float uPixels; varying float vOn;
void main() { vec4 mv = viewMatrix * vec4(position, 1.0); float dark = clamp(uNight * 1.15 + uDusk * 0.3, 0.0, 1.0);
vOn = smoothstep(aGlow.y * 0.75, aGlow.y * 0.75 + 0.2, dark) * smoothstep(3.0, 14.0, -mv.z) * (1.0 - smoothstep(120.0, 240.0, -mv.z)) * (0.16 + 0.84 * smoothstep(aGlow.y * 0.5, aGlow.y * 0.5 + 0.4, wokeAt(position + vec3(0.0, 0.0, 62.0))));
gl_Position = projectionMatrix * mv; gl_PointSize = vOn > 0.0 ? min(aGlow.x * uPixels / max(-mv.z, 1.0), 260.0) : 0.0; }`,
            fragmentShader: /* glsl */ `varying float vOn; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.2) * vOn * 0.5; if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * a, 1.0); }`,
        })));
        mesh.frustumCulled = false;
        mesh.renderOrder = 1;
        scene.add(mesh);
        return mesh;
    }

    /** Window light on the grass in front of a house, and drawn out in the river below it, broken by the ripples. */
    function spill() {
        const n = spills.length / 5;
        const at = new Float32Array(n * 8);
        const kind = new Float32Array(n * 6);
        for (let i = 0; i < n; i++) {
            const [x, y, z, level, when] = spills.slice(i * 5, i * 5 + 5);
            at.set([x, y, z, level, x, y, z, level], i * 8);
            kind.set([0, when, (i * 0.37) % 1, 1, when, (i * 0.61) % 1], i * 6);
        }
        const card = keep(new THREE.PlaneGeometry(1, 1));
        const geometry = keep(new THREE.InstancedBufferGeometry());
        geometry.setAttribute('position', card.attributes.position);
        geometry.setIndex(card.index);
        geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
        geometry.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 3));
        geometry.instanceCount = n * 2;
        const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: U,
            vertexShader: /* glsl */ `
attribute vec4 aAt; attribute vec3 aKind; uniform float uNight, uDusk; varying vec2 vAt; varying float vOn, vWater, vSeed; varying vec3 vWorld;
void main() {
    float dark = clamp(uNight * 1.15 + uDusk * 0.3, 0.0, 1.0);
    vOn = smoothstep(aKind.y * 0.75, aKind.y * 0.75 + 0.2, dark); vWater = aKind.x; vSeed = aKind.z; vAt = position.xy * 2.0;
    vec2 to = cameraPosition.xz - aAt.xz; float far = length(to); to /= max(far, 0.01);
    vec3 w;
    if (aKind.x < 0.5) w = vec3(aAt.x, aAt.y + 0.3, aAt.z + 1.8) + vec3(position.x * 8.0, 0.0, position.y * 6.0);
    else {
        // Where the water mirrors the window to the eye: part of the way from the house to us, stretched toward us.
        float high = aAt.y + 1.4 - aAt.w; float mine = max(cameraPosition.y - aAt.w, 1.0);
        float t = high / (high + mine);
        vec2 at = aAt.xz + to * (far * t);
        w = vec3(at.x, aAt.w + 0.05, at.y) + vec3(-to.y, 0.0, to.x) * position.x * 2.0 + vec3(to.x, 0.0, to.y) * position.y * (3.0 + far * 0.1);
    }
    vOn *= smoothstep(4.0, 12.0, far) * (1.0 - smoothstep(110.0, 200.0, far));
    vWorld = w; gl_Position = vOn > 0.0 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
            fragmentShader: /* glsl */ `varying vec2 vAt; varying float vOn, vWater, vSeed; varying vec3 vWorld;
${PAINT}
void main() {
    float a = pow(max(1.0 - length(vAt), 0.0), 1.3) * 0.8;
    if (vWater > 0.5) {
        float t = uStill > 0.5 ? 0.0 : uTime;
        float dab = nz(vec2(vWorld.x * 0.16 + vSeed, vWorld.z * 0.5 + t * 0.05)).g;
        a = (1.0 - smoothstep(0.2, 1.0, abs(vAt.x) + (dab - 0.5) * 0.7)) * (1.0 - smoothstep(0.35, 1.0, abs(vAt.y))) * smoothstep(0.32, 0.56, dab);
    }
    gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * a * vOn, 1.0);
}`,
        })));
        mesh.frustumCulled = false;
        mesh.renderOrder = -1;
        scene.add(mesh);
        return mesh;
    }

    /** The lighthouse's beam, two soft fans of light going round. */
    function sweep([x, y, z]) {
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 60, 5, 0, 60, -5, 0, 0, 0, 0, -60, 5, 0, -60, -5, 0], 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.5, 1, 1, 1, 0, 0, 0.5, 1, 1, 1, 0], 2));
        const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U,
            vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: /* glsl */ `uniform float uNight; varying vec2 vUv; void main() { float across = abs(vUv.y - 0.5) * 2.0 / max(vUv.x, 0.01); gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * (1.0 - smoothstep(0.0, 1.0, across)) * pow(1.0 - vUv.x, 1.6) * 0.42 * uNight, 1.0); }`,
        })));
        mesh.position.set(x, y, z);
        mesh.renderOrder = 1;
        mesh.frustumCulled = false;
        scene.add(mesh);
        return mesh;
    }

    return { raise, finish };
}
