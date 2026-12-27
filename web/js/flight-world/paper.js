// The paper the whole flight is painted on (docs/fly-worlds-plan.md): one pass over the finished picture, in place of the scene's
// first one, so everything's painted by the same hand: sky, land, water, bridge, train, plane and fireworks (Hillel, 2026-12-22: "improve the
// water color effect throughout"). What real paint does, it does here: pigment gathers dark at the edge of a wash, thins in its middle and
// settles in the paper's hollows; water runs back into it in blooms; far edges are lost, wet in wet, and near ones found; the brightest
// light is bare paper, dry-brushed at its rim. How much paint lies anywhere is noise that stays on the thing itself (`onIt`), so nothing swims
// or crawls as you fly; only the paper's own grain is the sheet's. The sun throws rays past the hills. Before the song it's a sheet you can see the edges of
// (`uSheet`): bare at its margins, the drawing under the paint showing there in pencil, till the singer's note floods it.

import * as THREE from 'three';
import { FLOWN, gildUniforms } from './lets-go.js';
import { LEAVES, PAINT, ROOM } from './paint.js';

/** The bare page: js/fly-boot.js's PAPER, the sheet the game opens with (tests/fly-paper.test.js keeps them one). */
export const PAGE = [252, 248, 238];

const SHEET = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * Two smaller sheets, made from the picture before the paper pass. `wash` (half its size each way): every small thing gathered into the wash it
 * belongs to, as a loaded brush would lay it: of the four sides of a place, the evenest wins, so what's inside a shape runs flat and its edge
 * stays. `wet` (an eighth): that again, soft, for what the paint round an edge is.
 */
export function washPass(target) {
    return new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false,
        uniforms: { tColor: { value: target.texture }, uStep: { value: new THREE.Vector2(1, 1) } },
        vertexShader: SHEET,
        fragmentShader: /* glsl */ `precision highp float; uniform sampler2D tColor; uniform vec2 uStep; varying vec2 vUv;
void main() {
    vec3 sum = vec3(0.0); float all = 0.0;
    for (int i = 0; i < 4; i++) {
        // Four corners of the brush, held at a slant: square to the page, its dabs were little squares.
        vec2 s = i == 0 ? vec2(0.91, 0.41) : i == 1 ? vec2(-0.41, 0.91) : i == 2 ? vec2(-0.91, -0.41) : vec2(0.41, -0.91), q = vec2(-s.y, s.x);
        vec3 a = texture2D(tColor, vUv + (s * 0.5 + q * 0.5) * uStep).rgb, b = texture2D(tColor, vUv + (s * 2.3 + q * 0.6) * uStep).rgb, c = texture2D(tColor, vUv + (s * 0.6 + q * 2.3) * uStep).rgb, d = texture2D(tColor, vUv + (s * 1.75 + q * 1.75) * uStep).rgb;
        vec3 m = (a + b + c + d) * 0.25;
        vec3 v = (a * a + b * b + c * c + d * d) * 0.25 - m * m;
        float w = 1.0 / (0.00002 + pow(max(v.r + v.g + v.b, 0.0), 1.6));
        sum += m * w; all += w;
    }
    gl_FragColor = vec4(sum / all, 1.0);
}`,
    });
}
export function wetPass(wash) {
    return new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false,
        uniforms: { tColor: { value: wash.texture }, uStep: { value: new THREE.Vector2(1, 1) } },
        vertexShader: SHEET,
        fragmentShader: /* glsl */ `precision highp float; uniform sampler2D tColor; uniform vec2 uStep; varying vec2 vUv;
void main() {
    vec3 c = texture2D(tColor, vUv).rgb * 0.16;
    for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996; c += texture2D(tColor, vUv + vec2(cos(a), sin(a)) * uStep * sqrt((float(i) + 0.7) / 12.0)).rgb * 0.07; }
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/** How much of what's at a place is the plane's own paint, which goes with it and which the paper leaves alone (0 to 1): what's by the plane, however high it climbs, and once it lies, never the water's under it. */
export const HELD = /* glsl */ `
float heldAt(vec3 at) {
    float large = mix(1.0, max(1.0, uWing / 1.25), uLain[0].w); // grown for its landing, it's no larger than that in the air: an oval of it lay on the paper
    float by = 1.0 - smoothstep(1.5, 2.1, length((at - uPlane) * vec3(1.0, 1.4, 1.0)) / large);
    return by * mix(1.0, step(-0.24 * uWing, at.y - uPlane.y), uLain[0].w);
}`;

export function paperPass(U, target, camera, wash, wet) {
    gildUniforms(U);
    return new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
            ...U,
            tColor: { value: target.texture }, tWash: { value: wash.texture }, tWet: { value: wet.texture }, uOut: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, tDepth: { value: target.depthTexture }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: camera.near }, uFar: { value: camera.far }, uScale: { value: 1 }, uAspect: { value: 1 },
            uSunScreen: { value: new THREE.Vector2(0.5, 0.5) }, uSunFacing: { value: 0 }, uSheet: { value: new THREE.Vector4(1, 0, 0, 0) },
            uLaid: { value: new THREE.Vector2(1, 0) }, tUnder: { value: null }, uTitle: { value: new THREE.Vector4() }, uFoot: { value: new THREE.Vector4() }, uWords: { value: 0 },
        },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D tColor, tDepth, tWash, tWet, tUnder; uniform vec4 uGild; uniform vec3 uGildTo; uniform vec4 uGildFrom; uniform vec2 uLaid; uniform vec4 uTitle, uFoot; uniform float uWords; uniform mat4 uOut; uniform vec3 uEye, uPlane; uniform vec4 uLain[2]; uniform float uWing; uniform vec2 uRes, uSunScreen; uniform vec3 uThinAt; uniform float uThin, uTrue, uClef, uNear, uFar, uScale, uAspect, uSunFacing, uRays, uBloom, uGrade; uniform vec4 uSheet; // how far the paint has flooded it (1, all of it), its seed, how it's painted, 1 where nothing may move
varying vec2 vUv;
${PAINT}
const vec3 PAGE = vec3(${PAGE.map((n) => (n / 255).toFixed(5)).join(', ')});
float raw(vec2 at) { return texture2D(tDepth, at).x; }
// While a rib of the Red Canyon is thin the sheet's alpha is a little lower, and only the rib raises it (build.js, ROOM): how much of what's here isn't painted over, and how much of a thin rib there is.
float bareAt(float a) { return uThin > 0.5 ? min(1.0, a / ${(1 - ROOM).toFixed(3)}) : a; }
${HELD}
float leavesAt(vec2 at) { return max(0.0, 1.0 - abs(bareAt(texture2D(tColor, at).a) - ${LEAVES}) / 0.02); }
float ribAt(vec2 at) { return clamp((texture2D(tColor, at).a - ${(1 - ROOM + 0.005).toFixed(3)}) / ${(ROOM - 0.01).toFixed(3)}, 0.0, 1.0); }
float deep(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
// How far inside the painted part a place is, in heights of the sheet's shorter side (under 0 is bare paper), and how far from the sheet's own edge.
vec2 sheetAt(vec2 uv) {
    vec2 size = vec2(uAspect, 1.0) / min(uAspect, 1.0);
    vec2 p = uv * size;
    vec2 e = min(p, size - p);
    vec4 a = nz(p * 0.31 + uSheet.y * 7.0), b = nz(p * 1.7 + uSheet.y * 3.0), f = nz(p * vec2(4.1, 3.3) + uSheet.y);
    float deckle = min(e.x, e.y) - 0.009 - (b.r - 0.4) * 0.012 - (f.g - 0.5) * 0.006;
    // Broad strokes laid side by side, each begun and let go where the hand happened to: level ones (0), upright ones (1), or one loose wash (2).
    float side = e.x, end = e.y;
    float row = uSheet.z < 0.5 ? p.y : p.x;
    float across = (row + (a.g - 0.5) * 0.09 + (b.g - 0.5) * 0.02) * 8.5;
    float one = floor(across), in1 = fract(across);
    float half_ = step(0.5, uSheet.z < 0.5 ? uv.x : uv.y); // each end of a stroke its own
    float reach = mix(hash1(vec2(one, uSheet.y * 40.0 + half_)), hash1(vec2(one + 1.0, uSheet.y * 40.0 + half_)), smoothstep(uSheet.z < 0.5 ? 0.82 : 0.3, 1.0, in1));
    reach *= reach;
    float sides = uAspect < 1.0 ? 0.62 : 1.0; // a narrow sheet hasn't much to spare
    float dry = (nz(uSheet.z < 0.5 ? vec2(p.x * 0.35, p.y * 5.5) : vec2(p.x * 5.5, p.y * 0.35)).g - 0.5);
    float d;
    if (uSheet.z < 0.5) d = min(side - (0.052 + 0.085 * reach + 0.05 * dry * smoothstep(0.1, 0.5, reach)) * sides, end - 0.062 - 0.03 * a.r - 0.01 * b.r);
    else if (uSheet.z < 1.5) d = min(end - 0.056 - 0.045 * reach - 0.03 * dry * smoothstep(0.1, 0.5, reach), side - (0.056 + 0.03 * a.r + 0.01 * b.r) * sides);
    else {
        vec2 q = max(vec2(0.24) - e, 0.0);
        d = 0.24 - length(q) - (0.07 + 0.1 * (a.r - 0.3) + 0.03 * (b.g - 0.5)) * mix(sides, 1.0, smoothstep(-0.12, 0.12, e.x - e.y));
    }
    return vec2(d - (f.r - 0.5) * 0.012, deckle);
}
// Noise that lies on whatever is at a place, about as big on the sheet however far off that is: the world's own place, in steps of twice the size,
// each fading into the next as you come nearer. Up the sheet it's how high a thing is and how far away, so ground, wall and tree all hold it square.
vec2 onIt(vec3 p, float size) { return vec2(p.x + p.z * 0.03, p.y - p.z * min(1.0, 6.5 / size)) / (0.62 * size); }
// The brush on a rock whose face stands at z, seen this way: as main works it out from the depth of anything solid. Added in by as much as it counts.
void laidAt(vec3 way, float z, float much, inout vec4 m, inout vec4 n, inout float ran) {
    float far = max(uEye.z - z, 0.5), two = log2(clamp(far, 2.0, 700.0)), whole = floor(two), turn = smoothstep(0.0, 1.0, two - whole), full = 1.0 / sqrt(turn * turn + (1.0 - turn) * (1.0 - turn));
    vec3 on = uEye + way * far / max(-way.z, 0.05);
    vec2 a = onIt(on, exp2(whole)) + 0.37 * whole, b = onIt(on, exp2(whole + 1.0)) + 0.37 * (whole + 1.0);
    m += much * clamp((mix(textureLod(uNoise, a, 0.0), textureLod(uNoise, b, 0.0), turn) - 0.5) * full + 0.5, 0.0, 1.0);
    n += much * clamp((mix(textureLod(uNoise, a * 0.31 + 0.2, 0.0), textureLod(uNoise, b * 0.31 + 0.2, 0.0), turn) - 0.5) * full + 0.5, 0.0, 1.0);
    ran += much * mix(textureLod(uNoise, a * 0.42 + 0.63, 2.6).g, textureLod(uNoise, b * 0.42 + 0.63, 2.6).g, turn);
}
// Where words stand on the picture (at: their middle and half their size on the sheet): 1 under them, 0 well outside, its edge as loose as a wash's.
float wordsAt(vec4 at, vec2 uv, float loose) {
    if (at.z <= 0.0) return 0.0;
    vec2 q = abs(uv - at.xy) / at.zw;
    q *= q;
    return 1.45 - pow(dot(q * q, vec2(1.0)), 0.25) * 0.98 + (loose - 0.5) * 0.7;
}
${FLOWN}
float inkOf(vec3 c) { return dot(c, vec3(0.3, 0.52, 0.18)); }
// More paint or less (1 as it was mixed): paper stays paper, and black black, and every color between goes deeper in its own hue.
vec3 laidBy(vec3 c, float much) { return c - (c - c * c) * (much - 1.0); }
void main() {
    vec2 px = uScale / uRes;
    vec2 fc = vUv * uRes / uScale;
    float here = raw(vUv);
    float d = deep(here);
    vec2 o = px * 1.7;
    float l = deep(raw(vUv - vec2(o.x, 0.0))), r = deep(raw(vUv + vec2(o.x, 0.0))), b = deep(raw(vUv - vec2(0.0, o.y))), t = deep(raw(vUv + vec2(0.0, o.y)));
    float edge = smoothstep(0.06, 0.5, (abs(l + r - 2.0 * d) + abs(t + b - 2.0 * d)) / max(d, 1.0)) * (1.0 - smoothstep(20.0, 95.0, d));

    vec4 at4 = uOut * vec4(vUv * 2.0 - 1.0, here * 2.0 - 1.0, 1.0);
    vec3 at3 = at4.xyz / at4.w;
    float skyward = step(0.99999, here);
    float held = heldAt(at3);
    at3 -= uPlane * step(0.01, held);
    float two = log2(clamp(d, 2.0, 700.0)), whole2 = floor(two), part = two - whole2;
    vec2 u1, u2;
    if (skyward > 0.5) { vec3 way = normalize(at3 - uEye); u1 = u2 = vec2(atan(way.x, -way.z), way.y) * 1.25; }
    else { u1 = onIt(at3, exp2(whole2)) + 0.37 * whole2; u2 = onIt(at3, exp2(whole2 + 1.0)) + 0.37 * (whole2 + 1.0); }
    float turn = smoothstep(0.0, 1.0, part), full = 1.0 / sqrt(turn * turn + (1.0 - turn) * (1.0 - turn));
    vec4 m = clamp((mix(textureLod(uNoise, u1, 0.0), textureLod(uNoise, u2, 0.0), turn) - 0.5) * full + 0.5, 0.0, 1.0);
    vec4 n = clamp((mix(textureLod(uNoise, u1 * 0.31 + 0.2, 0.0), textureLod(uNoise, u2 * 0.31 + 0.2, 0.0), turn) - 0.5) * full + 0.5, 0.0, 1.0);

    // A thin rib has no depth of its own (build.js): where its rock lies it's painted as rock near by, and by as much as there is of it, whatever is behind.
    float rib = uThin > 0.5 ? ribAt(vUv) : 0.0, ribRan = 0.0;
    if (rib > 0.0) {
        // Just as on the solid rock it was a moment ago, by where its face stands: any other brush, and the whole of it changed tone as it began to go.
        vec3 way = normalize(at4.xyz / at4.w - uEye);
        vec4 m2 = vec4(0.0), n2 = vec4(0.0);
        // The one that goes hands over to the one that comes by degrees; there's hardly ever more than one.
        if (uThinAt.z > 0.002) laidAt(way, uThinAt.x, uThinAt.z, m2, n2, ribRan);
        if (uThinAt.z < 0.998) laidAt(way, uThinAt.y, 1.0 - uThinAt.z, m2, n2, ribRan);
        m = mix(m, m2, rib);
        n = mix(n, n2, rib);
        d = mix(d, uEye.z - mix(uThinAt.y, uThinAt.x, uThinAt.z), rib);
        skyward *= 1.0 - rib;
    }

    // The brush's edge wanders, more where one thing meets another: no straight line is ever quite straight.
    vec2 wander = (m.rg - 0.5) * px * (2.2 + 4.2 * edge) * (1.0 - 0.6 * held);
    // Over the staff at the right (uTrue, how far in it comes) and the clef's piece at the left (uClef), what's painted over the land keeps its line whatever lies behind it.
    if (vUv.x > 1.0 - uTrue || vUv.x < uClef) {
        vec2 by = vec2(0.0, px.y * 1.6);
        wander *= smoothstep(0.35, 0.95, bareAt(min(texture2D(tColor, vUv).a, min(texture2D(tColor, vUv + by).a, texture2D(tColor, vUv - by).a))));
    }
    // But never so far that a near thing's edge takes its color from behind it: a thread of bright sky stood there, inside its own ink line.
    vec2 past = vUv + wander + sign(wander) * px;
    if (rib > 0.01 ? ribAt(past) < rib - 0.25 : edge > 0.01 && deep(raw(past)) > d * 1.12) wander = vec2(0.0);
    vec4 under = texture2D(tColor, vUv + wander);
    under.a = bareAt(under.a);
    vec3 c = under.rgb;
    edge *= under.a; // what's painted over an edge (a cloud, a ring) covers it
    // Leaves have a wet edge, not a drawn one.
    if (edge > 0.01) edge *= 1.0 - 0.85 * max(leavesAt(vUv), max(max(leavesAt(vUv - vec2(o.x, 0.0)), leavesAt(vUv + vec2(o.x, 0.0))), max(leavesAt(vUv - vec2(0.0, o.y)), leavesAt(vUv + vec2(0.0, o.y)))));
    // And round a rib of the Red Canyon going thin, its own line goes first.
    if (uThin > 0.5 && edge > 0.01) edge *= 1.0 - max(rib, max(max(ribAt(vUv - vec2(o.x, 0.0)), ribAt(vUv + vec2(o.x, 0.0))), max(ribAt(vUv - vec2(0.0, o.y)), ribAt(vUv + vec2(0.0, o.y)))));
    float own = smoothstep(0.35, 0.95, under.a) * (1.0 - held); // a ring, a note or the plane is always found, and as bright as it was
    vec3 wet = texture2D(tWet, vUv + wander).rgb;

    // Small things gathered into their washes, a little less close to, where the brush was finer.
    float away2 = smoothstep(26.0, 150.0, d);
    vec3 wash = texture2D(tWash, vUv + wander).rgb;
    // (A star, a lamp, a glint on the water is a speck of bare paper: it stays.)
    c = mix(c, wash + max(c - wash - 0.02, 0.0) * mix(0.15, 1.0, max(uNight, 0.6 * uDusk)), own * mix(0.86, 0.95, away2));
    // Wet in wet: far things run into each other in places, where the next wash went on before this one was dry; near ones are found.
    float day = (1.0 - uNight) * (1.0 - 0.6 * uDusk);
    float lost = smoothstep(0.42 - 0.08 * day, 0.7, n.g * 0.7 + m.r * 0.3) * mix(0.22 + 0.2 * day, 0.7 + 0.22 * day, away2) * (1.0 - skyward) * own;
    float before = inkOf(c), round = inkOf(wet);
    float rim = (round - before) / (round + 0.1);
    c = mix(c, wet, lost);
    // Light bleeds into wet paint beside it.
    c += max(wet - c, 0.0) * (0.06 + 0.1 * n.r) * own;

    // How much paint lies here. At the edge of every wash, against whatever is lighter, it gathered as it dried; just outside, a hair of dry paper was left.
    float quiet = mix(0.25, 1.0, own);
    float found = (1.0 - lost) * (0.3 + 1.0 * smoothstep(0.25, 0.7, m.g));
    float much = 1.0 + smoothstep(0.02, 0.26, rim) * 0.95 * found * quiet * (1.0 - 0.9 * uNight * max(skyward, 0.5)) + edge * 0.55 * (0.3 + 0.9 * m.r);
    // A broad wash is never even: more water here, more pigment there.
    much += ((n.r - 0.5) * mix(0.8, 1.15, skyward) + (m.r - 0.5) * 0.34) * quiet;
    // And a bloom, where water ran back into it: crisp where it stopped, its pigment pushed out before it, pale and soft behind.
    float ran = mix(skyward > 0.5 ? textureLod(uNoise, u1 * 0.8 + 0.13, 2.4).g : textureLod(uNoise, u1 * 0.42 + 0.63, 2.6).g * (1.0 - turn) + textureLod(uNoise, u2 * 0.42 + 0.63, 2.6).g * turn, ribRan, rib) - 0.6 + (m.r - 0.5) * 0.035;
    much += (exp(-max(-ran, 0.0) * 34.0) * smoothstep(0.02, -0.012, ran) * mix(0.34, 0.16, uNight) - smoothstep(-0.012, 0.02, ran) * exp(-max(ran, 0.0) * 9.0) * mix(0.3, 0.2, uNight)) * quiet * mix(0.4, 0.85, max(skyward, away2)) * smoothstep(0.3, 0.62, n.r * 0.5 + m.g * 0.5) * (1.0 - smoothstep(0.6, 0.88, before));
    // The paper's tooth: pigment settles in its hollows, most of all in the deep washes; by night there's so much of it that they fill.
    float grain = nz(fc / 251.0).b * 0.55 + nz(fc / vec2(700.0, 233.0) + 0.5).b * 0.45;
    float deepness = 1.0 - inkOf(c);
    much += (grain - 0.5) * (0.16 + 0.62 * deepness * (1.0 - max(0.62 * uNight, 0.45 * uDusk))) * mix(0.5, 1.0, own);
    // By day even the deepest wash is a thin one: what's dark already takes no more.
    much = 1.0 + (much - 1.0) * (1.0 - step(1.0, much) * day * own * 0.75 * smoothstep(0.45, 0.8, deepness));
    // Two pigments in every shadow, that part as they dry: a warm one and a cool.
    float parts = smoothstep(0.32, 0.8, m.g * 0.4 + n.r * 0.6);
    c *= mix(vec3(1.0), mix(mix(vec3(1.1, 1.0, 0.9), vec3(1.2, 0.93, 1.06), uNight), mix(vec3(0.94, 0.99, 1.09), vec3(0.86, 1.03, 1.06), uNight), parts), (0.3 + 0.7 * deepness) * quiet * (1.0 - smoothstep(0.55, 0.85, before)));
    c = clamp(laidBy(c, clamp(much, 0.3, 2.2)), 0.0, 1.0);
    // The brightest light is the paper itself, the brush skipping over its tooth.
    float dry = smoothstep(0.5, 0.86, grain * 0.62 + m.r * 0.38 + smoothstep(0.03, 0.22, -rim) * 0.22);
    c = mix(c, vec3(0.995, 0.982, 0.945) * mix(vec3(1.0), uLightColor, 0.35 + 0.4 * uDusk), dry * smoothstep(0.46, 0.8, before) * (1.0 - max(skyward * 0.6, away2 * 0.8)) * (1.0 - uNight) * own * mix(0.42, 0.68, day));

    // What a held note's ring crosses as it lets go catches its gold, and dries: the lit side of stone in soft patches, the tips of the grass, the ripples (lets-go.js). The water keeps it longest.
    if (uGild.w >= 0.0) {
        vec2 q = (vUv - uGild.xy) * vec2(uAspect, 1.0);
        float k = clamp((length(q) + (n.r - 0.5) * 0.1 - uGildFrom.x) / max(uGildTo.x - uGildFrom.x, 0.01), 0.0, 1.0);
        float ago = uGild.w - uGildFrom.z * flownBy(k);
        float wetland = 1.0 - smoothstep(0.12, 0.5, abs(at3.y - uMistY));
        float lit = smoothstep(0.0, 0.05, ago) * (1.0 - smoothstep(0.06, mix(0.34, 1.05, wetland) + 0.3 * (1.0 - uNight), ago)); // by day, where it's less seen, a little longer
        float tips = smoothstep(0.05, 0.17, inkOf(under.rgb) - inkOf(wet)); // what's drawn light on it, never the paper's own grain
        float sunny = smoothstep(0.10, 0.34, under.r - under.b) * smoothstep(0.50, 0.74, n.r * 0.6 + m.g * 0.4); // soft patches on the side the light is on, never a line round a thing
        float takes = clamp(sunny * 0.62 + tips * (0.7 + 0.3 * wetland), 0.0, 1.0) * own * (1.0 - skyward) * uGildFrom.y;
        c += vec3(0.115, 0.075, 0.0) * lit * own * (1.0 - skyward) * uGildFrom.y; // and a warmth over all of it, going by
        c = mix(c, c * vec3(1.05, 0.93, 0.58), lit * own * (1.0 - skyward) * uGildFrom.y * 0.6 * (1.0 - uNight)); // on a bright land it's color, not light
        c = mix(c, mix(vec3(0.98, 0.72, 0.16), vec3(1.0, 0.93, 0.62), smoothstep(0.35, 0.9, inkOf(c))), lit * takes * 0.86);
        // The song's last one lights the valley as it goes over, as a lantern would: brightest as it passes, then low and gold for as long as it stays. By how light a thing is, not by its own blue, which would go pink.
        if (uGildFrom.w > 0.0) {
            float falls = smoothstep(0.0, 0.16, ago) * (0.42 + 0.58 * exp(-max(ago - 0.12, 0.0) * 1.9)) * exp(-max(ago - 1.5, 0.0) * 0.4) * mix(1.0, 0.5, k) * uGildFrom.w * (0.7 + 0.6 * n.r);
            falls = min(falls, 1.0) * mix(own, 0.12, skyward);
            float light = inkOf(c);
            c = mix(c, mix(c, vec3(1.0, 0.76, 0.33) * (light * 2.15 + 0.12), 0.68), falls * (1.0 - 0.7 * smoothstep(0.45, 0.85, light)));
            c = mix(c, vec3(1.0, 0.86, 0.50), falls * wetland * (1.0 - skyward) * tips * 0.6);
        }
    }

    // The sun: its warmth bled across the sheet, and rays where the hills and trees let them through.
    vec2 to = (uSunScreen - vUv) * vec2(uAspect, 1.0);
    float away = length(to);
    if (uSunFacing > 0.01) {
        float bloom = exp(-away * away * 9.0) * 0.6 + exp(-away * 2.6) * 0.4;
        c = mix(c, uGlow, clamp(bloom * uBloom * uSunFacing * (0.2 + 0.14 * n.r), 0.0, 1.0));
        if (uRays > 0.02) {
            float open = 0.0;
            float start = hash1(fc) * 0.12;
            for (int i = 0; i < 7; i++) open += step(0.99999, raw(mix(vUv, uSunScreen, start + float(i) * 0.135)));
            float a = atan(to.y, to.x);
            float ray = textureLod(uNoise, vec2(a * 0.477465 + uTime * 0.0012, 0.23), 1.0).r * 0.6 + textureLod(uNoise, vec2(a * 1.273240 - uTime * 0.0016, 0.61), 1.0).g * 0.4;
            ray = smoothstep(0.36, 0.74, ray) * (open / 7.0) * exp(-away * 1.9) * smoothstep(0.02, 0.2, away);
            c += uGlow * ray * uRays * uSunFacing * 0.42 * (1.0 - c * 0.55);
        }
    }
    // A last glaze: deeper darks, cleaner lights, a little more pigment.
    if (uGrade > 0.0) {
        float lum = dot(c, vec3(0.3, 0.55, 0.15));
        vec3 g = mix(vec3(lum), c, 1.0 + 0.16 * uGrade);
        g = clamp(g * (1.0 + 0.05 * uGrade), 0.0, 1.0);
        c = mix(g, g * g * (3.0 - 2.0 * g), (0.34 - 0.2 * day * own) * uGrade);
    }
    // And light through every shadow: a dark of the day is a color, never black.
    float ink = inkOf(c), least = 0.36 * day * own * (1.0 - skyward);
    if (ink < least) { float k = 1.0 - ink / least; c = c * (1.0 + 0.7 * k) + (vec3(0.03, 0.075, 0.085) + wet * 0.13) * k; }
    float v = length((vUv - 0.5) * vec2(1.0, 0.94)) * 1.4;
    c *= 1.0 - 0.13 * smoothstep(0.55, 1.05, v);
    vec3 whole = c;
    if (uSheet.x < 1.0) {
        vec2 at = sheetAt(vUv);
        // The flood: water runs out from the paint in blooms, and carries the color with it, past the edges of the sheet.
        float go = uSheet.w > 0.5 ? 0.0 : uSheet.x;
        float wet = nz(vUv * vec2(uAspect, 1.0) * 0.55 + uSheet.y * 5.0).r * 0.7 + nz(vUv * vec2(uAspect, 1.0) * 1.9 + uSheet.y).a * 0.3;
        float d2 = at.x + go * go * 0.3 + go * 0.16 * wet;
        float covered = smoothstep(-0.0035, 0.0035 + 0.012 * go, d2);
        // Where the wash stopped its pigment pooled; just inside that it's thin, and the paper comes through.
        float line = exp(-pow((d2 - 0.0055) / 0.0055, 2.0)) * (1.0 - 0.5 * go);
        c = mix(c, mix(c, vec3(0.99, 0.975, 0.94), 0.5), (1.0 - smoothstep(0.008, 0.075 - 0.03 * go, d2)) * (0.35 + 0.5 * smoothstep(0.4, 0.7, grain)));
        c = mix(c, c * (c * 0.62 + 0.3), line * 0.75);
        // The bare sheet, and what was drawn on it before the paint.
        vec3 bare = vec3(0.988, 0.972, 0.935) * (1.0 + (grain - 0.52) * 0.075) * (0.985 + 0.02 * n.r);
        float lum2 = dot(under.rgb, vec3(0.3, 0.55, 0.15));
        float drawn = edge * smoothstep(0.35, 0.6, grain + 0.25 * m.g) * 0.62;
        bare = mix(bare, vec3(0.4, 0.38, 0.42), drawn * (1.0 - smoothstep(0.0, 0.085, -at.x)));
        // A little color that got away: the edge of a wash that ran, and a drop or two.
        float drop = nz(vUv * vec2(uAspect, 1.0) * 2.3 + uSheet.y * 11.0).a;
        bare = mix(bare, bare * mix(vec3(1.0), under.rgb * 0.5 + 0.52, 0.7), smoothstep(-0.022, -0.004, d2) * smoothstep(0.45, 0.7, m.r) * 0.6);
        c = mix(bare, c, covered);
        // The sheet's torn edge, and the board it lies on.
        float torn = at.y + go * 0.2;
        c *= 1.0 - 0.1 * exp(-pow((torn - 0.0015) / 0.003, 2.0));
        vec3 board = vec3(0.83, 0.795, 0.735) * (0.97 + 0.06 * n.g) * (1.0 - 0.28 * exp(min(torn, 0.0) / 0.007));
        c = mix(board, c, smoothstep(-0.0012, 0.0012, torn));
        if (uSheet.w > 0.5) c = mix(c, whole, uSheet.x);
    }
    // The very first picture washes in on the paper the page opened with (js/fly-boot.js, uLaid), over its light underpainting: the brush comes
    // down the sheet, sky first, pigment gathered at its wet front; behind it the paint is thin, then takes its depth.
    if (uLaid.x < 1.0) {
        vec2 q = vUv * vec2(uAspect, 1.0);
        float run = nz(q * 0.33 + uSheet.y * 9.0).r * 0.62 + nz(q * 1.3 + uSheet.y * 4.0).r * 0.28 + nz(q * vec2(5.2, 3.4) + uSheet.y).g * 0.1;
        float since = uLaid.x * 1.72 - (1.0 - vUv.y) * 0.72 - (run - 0.5) * 0.62 - 0.22; // how long it has been wet here
        float damp = smoothstep(0.0, 0.05, since), deepening = smoothstep(0.02, 0.62, since);
        vec3 page = mix(PAGE, texture2D(tUnder, vUv).rgb, uLaid.y);
        page *= 1.0 + (grain - 0.52) * 0.075 * smoothstep(0.0, 0.12, uLaid.x);
        vec3 washed = mix(page, c, damp * (0.3 + 0.7 * deepening));
        washed = mix(washed, washed * (washed * 0.5 + 0.44), exp(-pow((since - 0.055) / 0.034, 2.0)) * 0.3 * (1.0 - smoothstep(0.8, 1.0, uLaid.x)));
        c = mix(washed, c, smoothstep(0.93, 1.0, uLaid.x));
    }
    // The words on the start stand where the painter left the paper nearly bare (views/kite.js): as thin a wash as it takes to read dark ink on it, so a pale
    // morning hardly changes and a night opens to the paper, with its pigment gathered round the place.
    if (uWords > 0.0) {
        vec2 q = vUv * vec2(uAspect, 1.0);
        float loose = nz(q * 0.8 + uSheet.y * 3.0).r * 0.6 + nz(q * vec2(2.6, 4.4) + uSheet.y).g * 0.4;
        float in_ = max(wordsAt(uTitle, vUv, loose), wordsAt(uFoot, vUv, loose));
        float open = smoothstep(0.02, 0.4, in_) * uWords;
        vec3 sheet = vec3(0.988, 0.972, 0.935) * (1.0 + (grain - 0.52) * 0.05);
        float need = clamp((0.83 - min(inkOf(c), inkOf(wet) + 0.06)) / 0.14, 0.0, 1.0); // to where ink and red both read on it (AA)
        float thick = max(clamp((0.83 - inkOf(c)) / (0.965 - min(inkOf(c), 0.82)), 0.0, 0.97), 0.3 * need);
        c = mix(c, c * (c * 0.5 + 0.46), exp(-pow((in_ - 0.03) / 0.045, 2.0)) * 0.4 * need * uWords);
        c = mix(c, sheet, open * thick);
    }
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}
