// Two painters' lessons, in our own watercolor (docs/fly-worlds-plan.md): how a night can move (after van Gogh: strokes that follow a flow, stars as
// rings of short warm touches) and how water is made of light (after Monet: small separate touches of color side by side). No painting is copied here.
// The strokes are laid once, before the flight, into a texture; a frame only looks them up.

import * as THREE from 'three';
import { pigment } from './paint.js';

const TAU = Math.PI * 2;

/** The uniforms, still at first: `uGogh` and `uMonet` how much of each there is. */
export function brushUniforms(U) {
    U.uGogh ??= { value: 0 };
    U.uMonet ??= { value: 0 };
    U.uSwell ??= { value: 0 }; // a held note, as listen.js has it
    U.uStrokes ??= { value: null };
    U.uStrokesAt ??= { value: new THREE.Vector2(1, 1) };
    U.uTouches ??= { value: null };
    U.uFlow ??= { value: [0x0c1a56, 0x1c3f9c, 0x3f7ecb, 0x8cc9d4, 0xf3efd2, 0xffd05e].map(pigment) };
}

export const BRUSH = /* glsl */ `
uniform float uGogh, uMonet, uSwell; uniform sampler2D uStrokes, uTouches; uniform vec2 uStrokesAt; uniform vec3 uFlow[6];
// The night's strokes, each its own tone (r), how warm it is (g) and where along the current it lies (b): a light goes slowly from stroke to stroke. At a hint
// they're the sky's own light laid on with a brush, a little more here and a little less there, so the Milky Way is painted in them and never fights them.
vec3 stroked(vec3 c, vec3 d, float much, float stars) {
    vec2 at = vec2(atan(d.x, -d.z) * uStrokesAt.x + 0.5, asin(clamp(d.y, 0.0, 1.0)) * uStrokesAt.y);
    vec3 s = textureLod(uStrokes, at, 0.0).rgb;
    // Quieter low down, where the rings are read against it, and nothing at all along the hills, which keep their own light.
    much *= uGogh * smoothstep(0.03, 0.24, d.y);
    float moving = uStill > 0.5 ? 0.0 : sin(6.28318 * (s.b * 3.0 - uTime * 0.06)) * (0.12 + 0.08 * uSwell);
    float l = (s.r + moving - 0.42) * (1.0 - s.g);
    c *= 1.0 + 1.7 * much * l;
    c += (l > 0.0 ? uFlow[3] * vec3(0.55, 0.8, 0.85) : uFlow[2] * vec3(0.5, 0.35, 0.2)) * l * 0.34 * much;
    vec3 warm = mix(uFlow[5], uFlow[4], clamp(s.r * 2.4 - 1.5, 0.0, 1.0));
    c = 1.0 - (1.0 - c) * (1.0 - warm * s.g * stars * min(1.0, much * 1.7) * clamp(0.3 + s.r * 0.7 + moving, 0.0, 1.0)); // lit, never muddied by the blue under it
    return c + vec3(1.0, 0.86, 0.56) * smoothstep(0.55, 1.0, s.g) * stars * min(1.0, much * 1.3) * 0.36;
}
// Small separate touches, laid level: each its tone (r), its hue (g) and its own number (b). On water they keep their size on the sheet however far off
// they lie, in steps, and stay where they are on the water as you go over.
vec3 touchLevel(vec2 p, float n) { float d0 = exp2(n) * 1.4; return texture2D(uTouches, vec2(p.x / (0.27 * d0), p.y / (0.021 * d0 * d0)) + n * 0.37).rgb; }
vec3 touchOn(vec2 p, float dist) {
    float two = log2(clamp(dist, 4.0, 420.0)), n = floor(two);
    return mix(touchLevel(p, n), touchLevel(p, n + 1.0), smoothstep(0.3, 0.7, two - n));
}
float valueOf(vec3 c) { return dot(c, vec3(0.3, 0.54, 0.16)); }
// A color set beside another at the same strength of light: the eye mixes them, the brush never did.
vec3 beside(vec3 c, vec3 ink, float tone) { return ink * valueOf(c) / max(valueOf(ink), 0.05) * (0.86 + 0.3 * tone); }
vec3 broken(vec3 c, vec3 q, float much) {
    vec3 ink = q.g < 0.34 ? vec3(0.52, 0.50, 0.80) : q.g < 0.56 ? vec3(0.42, 0.68, 0.62) : q.g < 0.8 ? uLow : mix(uHigh, vec3(0.62, 0.78, 0.94), 0.5);
    return mix(c, beside(c, ink, q.r), much * uMonet * (1.0 - 0.7 * uNight) * smoothstep(0.12, 0.5, q.b));
}
`;

/** How far from the middle of the Milky Way a place is (sky.js's own line for it). */
const offWay = (side, x, y) => side * Math.sin(x) * Math.cos(y) * 0.894 + Math.sin(y) * 0.439 - Math.cos(x) * Math.cos(y) * 0.094;
const NEAR = 0.36; // how far round, each way, the stars are the same on every upright screen
/** How far round the sky the strokes are laid, each way, for a picture of this shape: past what it ever sees, and past the last ring of a star at NEAR. */
export const nightWide = (aspect) => (aspect < 1 ? Math.max(NEAR + 0.05, 0.92 * aspect) : 1);

/** Where the current turns and where the great stars stand, `{ curls, stars }`, all of them whole inside the sheet: `near` first, so a wider picture has the same ones and more beside them. */
export function nightSky({ side, star, wide, dice }) {
    const near = wide < 1 ? NEAR : wide;
    // One great curl off the Milky Way's outer side, across from the first star, one high up on the other going back, and others out to the sides of a wide picture.
    const curls = [{ x: -side * 0.185, y: 0.3, r: 0.075, way: side }, { x: side * 0.17, y: 0.52, r: 0.075, way: -side }];
    const curl = (x, s) => ({ x: s * (x + 0.08 * dice()), y: 0.2 + 0.22 * dice(), r: 0.05 + 0.05 * dice(), way: dice() < 0.5 ? -1 : 1 });
    for (let x = 0.42; x < near; x += 0.3) for (const s of [-1, 1]) curls.push(curl(x, s));
    // The stars that have rings of their own: far enough apart that each has its own dark.
    const stars = [{ x: star[0], y: star[1], r: 0.036, first: true }];
    const put = (across) => {
        const one = { x: across(), y: 0.24 + dice() ** 0.8 * 0.42, r: 0.015 + 0.014 * dice() };
        if (Math.abs(one.x) < 0.16 && one.y < 0.36) return; // where the rings come
        if (Math.abs(offWay(side, one.x, one.y)) < 0.13) return; // nor in the Milky Way
        if (stars.every((s) => Math.hypot(s.x - one.x, s.y - one.y) > 0.095 + s.r) && curls.every((v) => Math.hypot(v.x - one.x, v.y - one.y) > v.r * 2)) stars.push(one);
    };
    for (let tries = 0; stars.length < 7 + near * 8 && tries < 900; tries++) put(() => (dice() * 2 - 1) * Math.min(near, 0.95));
    const more = wide - near - 0.09; // three of the largest one's own size inside the edge
    if (more > 0) {
        for (let x = near + 0.14; x < wide; x += 0.3) for (const s of [-1, 1]) { const one = curl(x, s); if (stars.every((a) => Math.hypot(a.x - one.x, a.y - one.y) > one.r * 2)) curls.push(one); }
        for (let tries = 0; stars.length < 7 + wide * 8 && tries < 900; tries++) put(() => (dice() < 0.5 ? -1 : 1) * (near + dice() * more));
    }
    return { curls, stars };
}

/**
 * The night's strokes. `side`: which side the first star is on (1 or -1); `star`: where it is, `[az, up]`; `wide`: how far round the sky they're
 * laid, each way (`nightWide`); `dice`: this flight's own.
 */
export function nightStrokes(U, { side, star, wide, dice, phone, keep }) {
    const TALL = 0.74;
    const height = phone ? 1280 : 1024;
    const scale = height / TALL;
    const width = Math.round(Math.min(phone ? 1280 : 2048, wide * 2 * scale));
    const across = width / (wide * 2);
    const sheet = Object.assign(document.createElement('canvas'), { width, height });
    const g = sheet.getContext('2d', { alpha: false });
    g.fillStyle = 'rgb(100,0,0)'; // the sky's own tone, so what shows between two strokes is only sky
    g.fillRect(0, 0, width, height);

    const off = (x, y) => offWay(side, x, y);
    const { curls, stars } = nightSky({ side, star, wide, dice });
    // The way the brush goes at a place: a long current that rises and falls, bent round every curl and every star.
    const flow = (x, y) => {
        const a = side * (0.32 * Math.sin(x * 7 + y * 5) + 0.42 * Math.sin(y * 9 - x * 3 + 1.1)) * Math.min(1, y / 0.14) + side * 0.1;
        // In the Milky Way it runs up along it, swaying a little.
        const within = Math.exp(-((off(x, y) / 0.15) ** 2));
        const up = 1.115 + 0.3 * Math.sin(y * 13 + 0.7);
        let vx = Math.cos(a) * (1 - within) - side * Math.cos(up) * within * 1.4;
        let vy = Math.sin(a) * (1 - within) + Math.sin(up) * within * 1.4;
        for (const { x: cx, y: cy, r, way } of curls) {
            const [dx, dy] = [(x - cx) / r, (y - cy) / r];
            const d = Math.max(Math.hypot(dx, dy), 0.25);
            const k = (5 * Math.exp(-d * d * 0.55)) / d;
            vx += k * (-dy * way - dx * 0.22); // a curl, not a target: it winds in
            vy += k * (dx * way - dy * 0.22);
        }
        for (const { x: cx, y: cy, r } of stars) {
            const [dx, dy] = [(x - cx) / r, (y - cy) / r];
            const d = Math.max(Math.hypot(dx, dy), 0.3);
            const k = (7 * Math.exp(-d * d * 0.7)) / d;
            vx -= k * dy;
            vy += k * dx;
        }
        const size = Math.hypot(vx, vy) || 1;
        return [vx / size, vy / size];
    };
    // How light it is at a place, and how warm: brightest along the Milky Way, in a few long swells beside it, down the curls' arms, and round each star.
    const lightAt = (x, y) => {
        const s = off(x, y);
        let l = 0.36 + 0.2 * Math.exp(-((s / 0.1) ** 2)) + 0.07 * Math.sin(s * 34 + y * 6) - 0.05 * Math.min(1, Math.max(0, (y - 0.4) / 0.3));
        for (const { x: cx, y: cy, r, way } of curls) {
            const [dx, dy] = [x - cx, y - cy];
            const d = Math.hypot(dx, dy) / r;
            l += Math.exp(-d * d * 0.7) * (0.36 * (0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * way - d * 5.2)) - 0.02);
        }
        let warm = 0;
        for (const { x: cx, y: cy, r } of stars) {
            const d = Math.hypot(x - cx, y - cy) / r;
            if (d > 3) continue;
            const ring = 0.5 + 0.5 * Math.cos(d * 9);
            l += Math.exp(-d * d * 0.9) * (0.45 + 0.2 * ring);
            warm = Math.max(warm, Math.exp(-((d / 0.9) ** 2)) * (0.72 + 0.28 * ring));
        }
        return [l, warm];
    };
    const phase = (x, y) => {
        let p = x * 1.1 * side + y * 0.5;
        for (const { x: cx, y: cy, r, way } of curls) {
            const d = Math.hypot(x - cx, y - cy) / r;
            if (d < 1.4) p = (Math.atan2(y - cy, x - cx) * way) / TAU + d * 0.3;
        }
        return p - Math.floor(p);
    };
    const put = (x, y, long, thick, l, warm, p, round = null) => {
        // Along the current; or, for a star's ring, round its own star.
        const way = round ? (px, py) => { const [dx, dy] = [px - round.x, py - round.y]; const d = Math.hypot(dx, dy) || 1; return [-dy / d, dx / d]; } : flow;
        const points = [[x, y]];
        for (let i = 0; i < 9; i++) {
            const [px, py] = points.at(-1);
            const [vx, vy] = way(px, py);
            points.push([px + (vx * long) / 9, py + (vy * long) / 9]);
        }
        const [fx, fy] = way(x, y);
        // One loaded brush: a few bristles side by side, no two quite as light.
        for (let b = -1; b <= 1; b++) {
            const tone = Math.min(1, Math.max(0, l + b * 0.035 + (dice() - 0.5) * 0.06));
            g.strokeStyle = `rgb(${Math.round(tone * 255)},${Math.round(warm * 255)},${Math.round(p * 255)})`;
            g.lineWidth = thick * scale * 0.46;
            g.beginPath();
            points.slice(b ? 1 : 0, b ? -1 : undefined).forEach(([px, py], i) => {
                const [sx, sy] = [(px - fy * b * thick * 0.36 + wide) * across, height - (py + fx * b * thick * 0.36) * scale];
                if (i) g.lineTo(sx, sy);
                else g.moveTo(sx, sy);
            });
            g.stroke();
        }
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const step = 0.0115;
    const places = [];
    for (let y = -0.02; y < TALL + 0.02; y += step) for (let x = -wide - 0.02; x < wide + 0.02; x += step * 1.5) places.push([x + (dice() - 0.5) * step * 1.6, y + (dice() - 0.5) * step * 1.1]);
    for (let i = places.length - 1; i > 0; i--) {
        const j = Math.floor(dice() * (i + 1));
        [places[i], places[j]] = [places[j], places[i]];
    }
    for (const [x, y] of places) {
        const [l, warm] = lightAt(x, y);
        put(x, y, 0.03 + 0.026 * dice(), 0.0062 + 0.0034 * dice(), l + (dice() - 0.5) * 0.24, warm > 0.3 ? warm : 0, phase(x, y));
    }
    // Then each star's own rings, short and round it, and its heart last of all.
    for (const { x, y, r, first } of stars) {
        const rings = first ? 5 : 3;
        for (let ring = rings; ring >= 1; ring--) {
            // Gold at the heart, then straw, then a pale green that belongs to the current already; each stroke's a little out of its ring.
            const near = 1 - (ring - 1) / rings;
            const many = Math.round(3 + ring * 1.7);
            const turn = dice() * TAU;
            for (let i = 0; i < many; i++) {
                const far = r * (0.2 + (1.25 * ring) / rings) * (0.95 + 0.12 * dice());
                const a = turn + ((i + dice() * 0.8) / many) * TAU;
                if (dice() < 0.16 * (1 - near)) continue; // and the dark comes through between
                put(x + Math.cos(a) * far, y + Math.sin(a) * far, (TAU * far * (0.5 + 0.6 * dice())) / many, r * (0.13 + 0.05 * near), 0.5 + 0.28 * near + 0.14 * (dice() - 0.5), Math.max(0, near * (first ? 1.45 : 0.95) - 0.4 + 0.12 * dice()), phase(x, y), { x, y });
            }
        }
    }
    // Their hearts last of all: light with no edge to it, over the inner strokes and out into the blue.
    for (const { x, y, r, first } of stars) {
        const [cx, cy, far] = [(x + wide) * across, height - y * scale, r * (first ? 0.7 : 0.95) * scale];
        const glow = g.createRadialGradient(cx, cy, 0, cx, cy, far);
        for (const [at, much] of [[0, 1], [0.2, 0.96], [0.42, 0.6], [0.7, 0.2], [1, 0]]) glow.addColorStop(at, `rgba(240,255,0,${much})`);
        g.fillStyle = glow;
        g.fillRect(cx - far, cy - far, far * 2, far * 2);
    }
    const texture = keep(new THREE.CanvasTexture(sheet));
    texture.colorSpace = THREE.NoColorSpace;
    texture.wrapS = THREE.MirroredRepeatWrapping; // a phone turned on its side sees past the sheet: the night goes on there, where its last stroke was drawn out in a bar
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    U.uStrokes.value = texture;
    U.uStrokesAt.value.set(1 / (wide * 2), 1 / TALL);
}

/** The touches: a tile of short level strokes, each over the last, that meets itself at its edges. */
export function touches(U, { dice, keep }) {
    const SIZE = 512;
    const sheet = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
    const g = sheet.getContext('2d', { alpha: false });
    g.fillStyle = 'rgb(120,120,20)';
    g.fillRect(0, 0, SIZE, SIZE);
    g.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
        const [x, y] = [dice() * SIZE, dice() * SIZE];
        const long = 14 + 34 * dice() ** 1.6;
        const [lean, bow] = [(dice() - 0.5) * 5, (dice() - 0.5) * 6];
        g.lineWidth = 6 + 6 * dice();
        g.strokeStyle = `rgb(${Math.floor(dice() * 256)},${Math.floor(dice() * 256)},${Math.floor(dice() * 256)})`;
        for (const dx of [-SIZE, 0, SIZE]) for (const dy of [-SIZE, 0, SIZE]) {
            if (x + dx < -60 || x + dx > SIZE + 60 || y + dy < -20 || y + dy > SIZE + 20) continue;
            g.beginPath();
            g.moveTo(x + dx - long / 2, y + dy - lean);
            g.quadraticCurveTo(x + dx, y + dy + bow, x + dx + long / 2, y + dy + lean);
            g.stroke();
        }
    }
    const texture = keep(new THREE.CanvasTexture(sheet));
    texture.colorSpace = THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    U.uTouches.value = texture;
}
