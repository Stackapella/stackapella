// What a held note looks like in Fly the Song (flight-hold.js says how it's going; Hillel, 2026-12-23, of the ring that comes with you: "i like A but would
// like some sort of pulsing while you hold it", "or just movement"). Violet is the note and red is the singer; a note being sung well is the two together,
// and that's gold. So what stays with the plane is never taken for a ring to come: it's another color, it's round the plane, and it moves.
//
// The ring caught stays, turned to gold, at the note's own height: a voice that drifts leaves its middle, and the way back is seen without a word. Its paint
// runs further out into the wet the longer it's held, never all the way round alike, and never quite done. And it's alive for as long as it's sung:
//
//   flow      the gold parts at the plane's nose, runs down both sides and leaves behind it with the ribbon, as water round a stone
//   tongues   some of it curls off below as it goes
//   breath    it swells on the song's beat, the bar's first most, and a soft ring of paint leaves it there once it's been held a while
//   voice     a fuller voice carries it further; `edge`, and a vibrato runs down it
//
//   rich      sung right on the note for long enough (kite-game.js, rightOn), the same ring in a deeper gold with a brighter light on its stroke, from then on. No more of it,
//             and nothing beside it: the gold of every other ring is whole as it is
//
// The last note of a line, held, is a line's finale (flight-world/line-lights.js, `finale`): its gold grows to half as much again, all the way to the end, and in the last moment draws in tight and turns its brightest, a breath in. As
// it lets go it's gone from here in that very frame: it's what flies out (flight-world/lets-go.js).
//
// `moves` names how much of each (MOVES). Off the note it's forgiven a slip, then it slows, draws in and dries; back on it, the color comes first. With reduced
// motion (`still`) it only grows.

import * as THREE from 'three';
import { NOISE } from './flight-plane.js';
import { paintedAt } from './flight-hang.js';
import { VIOLET } from './flight-notes.js';

const NONE = { flow: 0, tongues: 0, breath: 0, voice: 0, edge: 0 };
export const MOVES = {
    none: NONE,
    pulse: { ...NONE, breath: 1, flow: 0.12 },
    flow: { ...NONE, flow: 1, tongues: 1 },
    voice: { ...NONE, voice: 1, edge: 1, flow: 0.25 },
    pick: { ...NONE, flow: 1, tongues: 1, voice: 1 },
};
const RICH = { deep: 1, shine: 0.6, leaf: 0.38 }; // sung right on: how far its wash goes to the deeper gold, how much more light is on its stroke, and how much gold leaf lies in the wet
const BEYOND = 1.1; // world units from the plane to its ring
export const APART = 0.5; // seconds: the least between two pulses, however quick the song
const ROOM = 3; // how far out it may go, in rings
const [GRANDEST, BREATH, TIGHT, DENSE] = [1.9, 0.3, 0.88, 0.5]; // a finale's: how far its paint has run as it ends, before the breath; seconds that one takes; how small the ring draws in, of itself; and how far its paint still runs then, thick and at its brightest
const GREATEST = 1.35; // and the song's last, against a line's
const [WAKES, FLOODS] = [0.12, 0.33]; // seconds the caught ring is itself, and the gold takes to run round it
const MOVED = [0.2, 0.5]; // seconds from the catch: when it begins to move, and moves fully
const LONG = 1; // seconds: a note shorter than this lights and goes, and nothing else
const SLIP = 0.15; // seconds off the note before anything shows
const EASE = { color: [0.5, 0.1], move: [0.25, 0.25], reach: [0.6, 0.4], rich: [0.3, 0.12] }; // seconds: to go, and to come back
const ENDS = [0.45, 0.45]; // seconds its last paint takes to leave: a short one, and how much more the best of them
const CLOSED = 0.3; // seconds a ring painted round takes to go: closed is over, so nothing of it stays to be held on to
const CLOSES = 0.28; // and one let go a moment early is closed first, softly, in this many
const DRIES = 0.35; // and where it ended off the note
const PEAK = 0.05; // seconds after the beat a breath is full: before it, it would hurry the singer
const HELD = 1; // seconds held before a ring of paint leaves it
const HEARS = 40; // a vibrato on its way down the edge, in this many places
const RUNS = 1.15; // seconds it takes to the foot
const TONGUES = 3;

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = (x) => {
    const k = clamp(x);
    return k * k * (3 - 2 * k);
};
const toward = (now, to, [goes, comes], dt) => now + (to - now) * (1 - Math.exp(-dt / (to > now ? comes : goes)));

/** Beats from one pulse to the next: every beat, or as many as APART asks. */
export const beatsApart = (pace) => Math.max(1, Math.ceil(APART / pace - 0.001));
/** How strong the pulse on `beat` is in `bar` ({ beats, from }): the bar's first most, its middle next. Not known, every other one is. */
export function strengthOf(beat, bar) {
    const beats = bar?.beats ?? 2;
    const at = (((beat - (bar?.from ?? 0)) % beats) + beats) % beats;
    return at === 0 ? 1 : beats === 4 && at === 2 ? 0.7 : beats % 2 ? 0.45 : 0.4;
}

/**
 * `round`: how much of it is still to sing, too. The gold is laid round the ring as the note goes by (flight-hang.js, `timeOf`), from the top, and closes as it ends; what's still to
 * sing is the violet still bare, and it's gone as soon as it's over.
 */
export function flightHeld(U, { scene, keep, still = false, moves = 'pick', bar = null, round = false }) {
    const much = still ? NONE : MOVES[moves] ?? MOVES.pick;
    const shape = keep(new THREE.PlaneGeometry(2, 2));
    const make = (i) => {
        const material = keep(new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, // behind the plane, whose own paint is never washed over
            blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
            uniforms: {
                ...U, uColor: { value: 1 }, uRich: { value: 0 }, uReach: { value: 0 }, uGone: { value: 0 }, uWake: { value: 0 }, uFrom: { value: -1 }, uSeed: { value: i * 0.37 + 0.2 }, uLine: { value: 1 }, uRound: { value: round ? 1 : 0 }, uSpent: { value: 0 }, uBegin: { value: 0 }, uOver: { value: 0 }, uRoom: { value: ROOM }, uHot: { value: 0 }, uFinale: { value: 0 }, // of its time, how much is over; where the stroke starts; and how far it's gone, over
                uRun: { value: 0 }, uFlow: { value: much.flow }, uEdge: { value: 0 }, uHear: { value: new Float32Array(HEARS) },
                uBeat: { value: new THREE.Vector4(0, 0, 0, 1) }, // how far through a pulse, how strong it is, how strong the one before, and its seconds
                uRipple: { value: new THREE.Vector2(1, 0) }, // how far it has gone, and how much of it there is
                uNext: { value: new THREE.Vector4(0, 9, 1, 0) }, // the next ring in this one's own measure: where, how large, and how much way it's given
                uTongue: { value: Array.from({ length: TONGUES }, () => new THREE.Vector4(0, 1, 0, 1)) }, // where it's born, down from the top; its life; its length; its side
            },
            vertexShader: /* glsl */ `uniform float uRoom; varying vec2 vAt; void main() { vAt = position.xy * uRoom; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: /* glsl */ `
uniform float uRoom, uHot, uFinale, uRound, uSpent, uBegin, uOver, uColor, uRich, uReach, uGone, uWake, uFrom, uSeed, uLine, uRun, uFlow, uEdge, uNight, uDusk, uHear[${HEARS}]; uniform vec4 uBeat, uNext, uTongue[${TONGUES}]; uniform vec2 uRipple; varying vec2 vAt;
${NOISE}
${VIOLET}
float breath(float f) { return f < 0.4 ? 0.5 - 0.5 * cos(3.14159 * f / 0.4) : pow(0.5 + 0.5 * cos(3.14159 * (f - 0.4) / 0.6), 1.4); }
void main() {
    vec2 p = vAt + vec2(0.0, 0.9 * uGone * uGone + 0.25 * uGone) * step(0.001, uGone); // its last paint is left behind and below
    float r = length(p);
    if (length(vAt) > uRoom) discard;
    vec2 way = p / max(r, 0.001);
    float down = acos(clamp(way.y, -1.0, 1.0)); // from the nose, either side, to the foot
    float side = smoothstep(-0.3, 0.3, way.x);
    float dark = clamp(uNight + 0.35 * uDusk, 0.0, 1.0), gilt = uDusk * (1.0 - uNight); // over a gold sky its edge is what's seen
    vec3 gold = mix(vec3(0.98, 0.66, 0.08), vec3(1.0, 0.78, 0.36), dark), cream = vec3(1.0, 0.95, 0.74), amber = mix(mix(vec3(0.94, 0.42, 0.1), vec3(0.88, 0.36, 0.2), gilt), vec3(1.0, 0.6, 0.34), uNight), deep = mix(vec3(0.66, 0.28, 0.12), vec3(0.8, 0.44, 0.2), uNight);
    // Sung right on the note: the same gold with more of itself in it. Its wash is deeper, its pale heart too, and its stroke is brighter against that. Never browner: its red stays.
    float rich = uRich * ${RICH.deep.toFixed(2)};
    vec3 outer = mix(gold, mix(vec3(0.99, 0.54, 0.01), vec3(1.0, 0.66, 0.13), dark), rich);
    amber = mix(amber, mix(vec3(0.97, 0.40, 0.0), vec3(1.0, 0.50, 0.10), dark), rich);
    vec3 heart = mix(cream, mix(vec3(1.0, 0.78, 0.20), vec3(1.0, 0.82, 0.40), dark), rich);
    gold = mix(gold, mix(vec3(1.0, 0.70, 0.04), vec3(1.0, 0.72, 0.20), dark), rich);
    cream = mix(cream, vec3(1.0, 0.98, 0.84), uRich);
    amber = mix(amber, mix(vec3(0.96, 0.62, 0.10), vec3(1.0, 0.72, 0.30), dark), uFinale); // a finale's is gold to its edge
    deep = mix(deep, mix(vec3(0.74, 0.46, 0.10), vec3(0.86, 0.56, 0.22), uNight), uFinale);
    // The gold floods in from where the plane came, round both ways.
    float met = uFrom > 0.0 ? down : 3.14159 - down;
    float woken = mix(smoothstep(met - 0.35, met + 0.1, uWake * 3.6), smoothstep(0.0, 1.0, uWake), uRound);

    // Running: from the nose down either side, never quite alike, quicker further out.
    float along = down * (0.75 + 0.25 * r) * 1.35, over = r * 2.6;
    float bend = noise(p * 0.9 + uSeed * 3.0) * 0.9;
    float quick = uRun * (0.75 + 0.35 * clamp(r - 1.0, 0.0, 1.5)) * 1.35;
    float left = fbm(vec2(along - quick + bend, over + uSeed * 7.0)), right = fbm(vec2(along - quick * 1.15 + bend + 5.3, over + uSeed * 11.0 + 3.1));
    float full = 1.0 / sqrt(side * side + (1.0 - side) * (1.0 - side));
    float grain = clamp(0.5 + (mix(left, right, side) - 0.47) * full * 2.3, 0.0, 1.0);
    float still = clamp(0.5 + (fbm(p * 1.5 + uSeed * 7.0) - 0.47) * 2.0, 0.0, 1.0);
    float wet = mix(still, grain, clamp(uFlow * 1.2, 0.0, 0.85));

    // The song's beat, a little later in some places than in others, so the swell travels.
    float f = uBeat.x - 0.12 * noise(way * 1.3 + uSeed * 4.0) / uBeat.w;
    float swell = f < 0.0 ? breath(f + 1.0) * uBeat.z : breath(f) * uBeat.y;

    // The ring itself: a wet stroke in tune, the brush dry for a third of the way round, and dry all over as the voice leaves it.
    float hand = noise(way * 1.9 + uSeed * 9.0) - 0.5;
    float wide = 0.085 + 0.03 * uReach + 0.025 * swell;
    float thin = smoothstep(0.24, 0.58, mix(noise(way * 1.25 + uSeed * 13.0), grain, 0.65 * uFlow));
    float across = (r - 1.0 - hand * 0.06) / (wide * (0.55 + 0.55 * thin));
    float body = 1.0 - smoothstep(0.6, 1.15, abs(across));
    float tooth = noise(way * 6.0 + r * 5.0 + uSeed * 5.0) * 0.55 + noise(way * 2.2 + uSeed * 3.0) * 0.45;
    float paint = mix(smoothstep(0.42, 0.62, tooth) * 0.4, 0.5 + 0.5 * thin, smoothstep(0.1, 0.75, uColor + (tooth - 0.5) * 0.5));
    vec3 c = mix(gold, cream, (1.0 - smoothstep(0.0, 0.7, abs(across + 0.15))) * (0.25 + 0.5 * thin + 0.25 * swell));
    c = mix(c, deep, smoothstep(0.45, 0.95, abs(across)) * 0.85);
    float line = body * paint * (0.45 + 0.53 * uColor) * uLine * (1.0 - smoothstep(0.0, 0.5, uGone));
    float o = r - 1.0;
    // Painted round, as a brush does it: from near the top, one stroke a little wider than its start by its end, so it laps itself as it closes. It's loaded where it
    // is now, broken into bristles at its front, and drier the further back; the wash runs out of it behind. No knob, no even edge: how far it has come is read by its paint.
    float on = 1.0;
    if (uRound > 0.0) {
        float turn = fract(atan(way.x, way.y) / 6.28318 - uBegin + 1.0), sweep = uSpent * 1.07;
        float laid_ = 0.0, wetness = 0.0, front = 0.0, lit = 0.0;
        for (int i = 0; i < 2; i++) {
            float t = turn + float(i), lead = sweep - t;
            float fat = (0.10 + 0.035 * uReach) * (0.72 + 0.56 * noise(vec2(t * 6.0, uSeed * 7.0))) * mix(0.45, 1.0, smoothstep(0.0, 0.07, t)) * (1.0 + 0.45 * exp(-max(lead, 0.0) * 16.0));
            float x = (r - 0.955 - 0.085 * t - hand * 0.05) / fat;
            float hair = noise(vec2(x * 4.5 + uSeed * 5.0, t * 2.2 + uSeed * 3.0));
            lead -= (hair - 0.35) * 0.07 + 0.035 * x * x; // its front: bristles, the middle ones ahead
            float there = smoothstep(0.0, 0.012, lead) * step(t, 1.07) * smoothstep(0.0, 0.012, t - 0.03 * hair + 0.012 * x);
            float load = 0.42 + 0.5 * exp(-max(lead, 0.0) * 5.0) + 0.16 * uColor;
            float ink = (1.0 - smoothstep(0.72, 1.08, abs(x) + (hair - 0.5) * 0.35)) * smoothstep(0.30, 0.52, hair * 0.55 + load * 0.62) * there;
            if (ink >= laid_) { laid_ = ink; wetness = exp(-max(lead, 0.0) * 11.0); front = exp(-max(lead, 0.0) * 55.0); lit = (1.0 - smoothstep(0.0, 0.55, abs(x + 0.25))) * hair; }
        }
        // Off the note the stroke is still there, as plain, only not gold.
        vec3 dry = mix(vec3(0.93, 0.86, 0.76), vec3(0.80, 0.76, 0.80), uNight);
        vec3 fresh = mix(gold, cream, clamp(lit * (1.1 + ${RICH.shine.toFixed(2)} * uRich) + wetness * 0.55, 0.0, 0.95));
        fresh = mix(fresh, deep, max(front * 0.75, smoothstep(0.35, 0.05, laid_) * 0.6));
        vec3 old = mix(dry, deep, max(front * 0.6, smoothstep(0.75, 0.25, laid_) * 0.55));
        c = mix(c, mix(old, fresh, smoothstep(0.1, 0.7, uColor)), uRound);
        line = mix(line, laid_ * 0.96 * uLine * (1.0 - smoothstep(0.0, 0.5, uGone)), uRound);
        // The wash comes out behind the brush, not with it. Where it began it's soft, till what has come all the way round runs into it there: the two sides of the top are always one paint.
        float comes = uSpent * 1.05 + 0.16 * smoothstep(0.8, 1.0, uSpent) + 0.03 * (tooth - 0.5);
        float ran = smoothstep(0.02, 0.17, comes - turn) * mix(smoothstep(0.0, 0.1, turn + 0.05 * (tooth - 0.5) * smoothstep(0.0, 0.03, turn)), 1.0, smoothstep(0.02, 0.17, comes - 1.0));
        on = mix(1.0, max(ran, smoothstep(0.97, 1.0, uSpent)), uRound);
    }

    // And its paint in the wet outside it.
    float reach = uReach * (0.35 + 1.15 * wet) * (1.0 + 0.25 * smoothstep(1.6, 3.0, down) * uFlow) + swell * (0.08 + 0.07 * uReach) * (0.6 + 0.8 * wet);
    if (uEdge > 0.0) {
        float ago = min(down * r / 3.4, 1.0) * ${(HEARS - 1).toFixed(1)};
        int k = int(ago);
        reach += clamp(mix(uHear[k], uHear[min(k + 1, ${HEARS - 1})], fract(ago)) / 0.4, -1.0, 1.0) * 0.07 * uEdge * smoothstep(0.1, 0.5, uReach);
    }
    float front = max(0.05, reach) * (1.0 + 0.5 * uGone);
    float inside = o < 0.0 ? max(1.0 - uLine, uGone) * (0.35 + 0.65 * smoothstep(-1.0, 0.0, o)) : 1.0; // its line gone, no hole is left where the plane is
    float run = inside * (1.0 - smoothstep(front * 0.5, front, o));
    float rim = smoothstep(0.0, 0.05, o) * exp(-pow((o - front * 0.86) / (0.035 + 0.05 * front), 2.0));
    float streak = (grain - 0.5) * uFlow;
    float laid = clamp(run * (0.74 - 0.25 * smoothstep(0.0, front, o) + 0.12 * swell + 0.5 * streak) + rim * (0.3 + 0.3 * gilt), 0.0, 0.92);
    vec3 wash = mix(heart, outer, smoothstep(0.0, 0.32 * front, o - 0.06 * swell));
    wash = mix(wash, amber, clamp(smoothstep(0.3 * front, 0.95 * front, o) * 0.85 - 0.45 * streak, 0.0, 1.0));
    wash = mix(wash, deep, rim * (0.25 + 0.35 * gilt));
    // And gold leaf in it: flakes that lie where they fell, and take the light.
    float leaf = smoothstep(0.60, 0.70, noise(p * 7.0 + uSeed * 19.0) * 0.55 + noise(p * 17.0 + uSeed * 23.0) * 0.45) * run;
    wash = mix(wash, mix(vec3(1.0, 0.95, 0.66), vec3(1.0, 0.90, 0.46), dark), leaf * uRich * ${RICH.leaf.toFixed(2)});

    // Tongues of it, curling off below: broad where they leave it, and gone to nothing.
    for (int i = 0; i < ${TONGUES}; i++) {
        vec4 t = uTongue[i];
        if (t.y >= 1.0 || t.z <= 0.0) continue;
        vec2 root = vec2(sin(t.x) * t.w, cos(t.x)) * (1.0 + 0.1 * t.y);
        vec2 q = p - root; q.y += 0.55 * t.y * t.y * t.z;
        float len = t.z * smoothstep(0.0, 0.55, t.y), s = clamp(-q.y / max(len, 0.01), 0.0, 1.0);
        float middle = t.w * len * (0.34 * sin(s * 2.1) - 0.12 * s * s) + 0.05 * sin(s * 6.0 - uRun * 3.0 + t.x * 5.0) * s;
        float fat = 0.1 * pow(1.0 - s, 0.7) * (0.75 + 0.5 * noise(vec2(s * 4.0 - uRun, t.x * 9.0))) + 0.012;
        float lick = (1.0 - smoothstep(0.5, 1.0, abs(q.x - middle) / fat)) * step(q.y, 0.06) * (1.0 - smoothstep(0.85, 1.0, s)) * smoothstep(0.0, 0.18, t.y) * pow(1.0 - t.y, 0.8);
        wash = mix(wash, mix(gold, amber, 0.25 + 0.75 * s), lick * (1.0 - 0.6 * laid));
        laid = laid + lick * 0.85 * (1.0 - laid);
    }
    // What leaves it on the bar's first beat: a soft ring of paint, as much paper as paint, slowing as it goes.
    if (uRipple.x < 1.0 && uRipple.y > 0.0) {
        float gone = 1.0 - pow(1.0 - uRipple.x, 2.2);
        float lie = r - 1.15 - 0.95 * gone - (noise(way * 1.6 + uSeed * 5.0) - 0.5) * (0.08 + 0.22 * gone);
        float fat = 0.09 + 0.08 * gone;
        float soft = exp(-lie * lie / (fat * fat)) * smoothstep(0.42, 0.6, noise(way * 2.4 + uSeed * 17.0 + gone * 0.5) * 0.6 + tooth * 0.4) * (1.0 - uRipple.x) * uRipple.y * smoothstep(0.0, 0.1, uRipple.x);
        wash = mix(wash, mix(cream, amber, smoothstep(0.0, 0.4, o - front * 0.7)), soft);
        laid = laid + soft * 0.6 * (1.0 - laid);
    }
    laid *= on * (0.15 + 0.85 * uColor) * (0.75 + 0.25 * uLine);

    float alpha = line + laid * (1.0 - line);
    c = (c * line + wash * laid * (1.0 - line)) / max(alpha, 0.001);
    c = mix(mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * vec3(1.03, 0.98, 0.98), 0.6), c, 0.3 + 0.7 * uColor);
    if (uRound > 0.0) {
        // Still to sing: the ring's own violet, a thin worn line under the paint.
        float bare = (1.0 - smoothstep(0.030, 0.062, abs(o - hand * 0.06))) * mix(0.45, 0.9, smoothstep(0.3, 0.6, tooth)) * step(uGone, 0.001) * uRound * (1.0 - on * step(0.97, uSpent));
        c = (c * alpha + mix(violet(vec3(0.337, 0.212, 0.635), uDusk), LILAC, lilac(uNight)) * bare * (1.0 - alpha)) / max(alpha + bare * (1.0 - alpha), 0.001);
        alpha += bare * (1.0 - alpha);
        c = mix(c, cream, step(0.001, uGone) * 0.6 * (1.0 - uGone) * uRound);
    }
    // The breath in: all of its gold in a small place, so it's thick there and at its brightest: full gold on a pale sky, where a paler one would only go out; a core of light in it, and its edge wet.
    float dense = uHot * smoothstep(0.05, 0.5, alpha);
    c = mix(c, mix(vec3(1.0, 0.74, 0.05), vec3(1.0, 0.84, 0.36), dark), dense * 0.9);
    c = mix(c, vec3(1.0, 0.97, 0.76), dense * 0.95 * exp(-pow((o - 0.07) / 0.075, 2.0)));
    c = mix(c, mix(vec3(0.90, 0.56, 0.06), vec3(1.0, 0.72, 0.26), dark), dense * 0.7 * smoothstep(0.55, 0.9, o / front));
    alpha = mix(alpha, min(0.97, alpha * 2.4), uHot);
    // The next ring is the one to look at as its time comes: the paint gives way all along it.
    float by = abs(length(vAt - uNext.xy) - uNext.z) / uNext.z;
    alpha *= 1.0 - uNext.w * 0.8 * (1.0 - smoothstep(0.16, 0.42, by));
    alpha *= (1.0 - uOver) * woken * pow(1.0 - uGone, 1.5) * (1.0 - smoothstep(uRoom - 0.5, uRoom, length(vAt)));
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
        }));
        const mesh = new THREE.Mesh(shape, material);
        mesh.renderOrder = 6; // before the rings to come
        mesh.visible = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        return { mesh, u: material.uniforms, note: null };
    };
    const pair = [make(0), make(1)]; // one going as the next one comes
    let one = 0;
    let turn = 0; // a number from another each time, the same in every showing of a flight
    const dice = () => (turn = (turn * 0.754877666 + 0.569840291) % 1);

    function begin(held, hold, yOf, at, pace) {
        const y = yOf(hold.midi);
        Object.assign(held, { long: hold.note.length * pace, note: hold.note, y, age: 0, gone: null, dries: false, slip: 0, color: 1, rich: 0, move: 1, reach: 1, speed: 0, best: 0, beat: null, last: 0, born: 9, side: 1, fuller: 0.5, to: null, closes: null });
        const { u } = held;
        u.uRoom.value = ROOM;
        u.uHot.value = u.uFinale.value = 0;
        held.drawn = 1;
        u.uFrom.value = at.y >= y ? 1 : -1;
        u.uSpent.value = u.uOver.value = u.uRich.value = 0;
        u.uBegin.value = 0.09 * (dice() - 0.5); // never from quite the same place
        [u.uGone.value, u.uWake.value, u.uLine.value, u.uRun.value, u.uEdge.value] = [0, 0, 1, 0, 0];
        u.uNext.value.w = 0;
        u.uRipple.value.set(1, 0);
        u.uBeat.value.set(0, 0, 0, 1);
        for (const tongue of u.uTongue.value) tongue.set(0, 1, 0, 1);
    }

    function sung(held, hold, { yOf, beat, pace, wave, time, finale, dt }) {
        const { u } = held;
        const left = time ? time.left : hold.left;
        const long = hold.note.length * pace >= LONG ? ease((held.age - MOVED[0]) / (MOVED[1] - MOVED[0])) : 0;
        held.y += (yOf(hold.midi) - held.y) * (1 - Math.exp(-dt / 0.09));
        // A slip is forgiven; then it slows first, draws in, and dries last.
        held.slip = hold.good < 0.4 ? held.slip + dt : 0;
        const good = held.slip > 0 && held.slip < SLIP ? null : hold.good;
        if (good !== null) {
            held.color = toward(held.color, good, EASE.color, dt);
            held.move = toward(held.move, 0.25 + 0.75 * good, EASE.move, dt);
            held.reach = toward(held.reach, 0.4 + 0.6 * good, EASE.reach, dt);
        }
        const louder = wave.full < 0.3 ? held.fuller : clamp((wave.full - 0.62) / 0.38);
        held.fuller = toward(held.fuller, louder, [0.35, 0.12], dt);
        const voice = much.voice * (held.fuller - 0.5);
        held.speed = (0.8 + 0.3 * voice) * held.move * long;
        held.rich = toward(held.rich, hold.right ? 1 : 0, EASE.rich, dt);
        u.uColor.value = held.color;
        u.uRich.value = held.rich;
        u.uReach.value = (0.2 + 0.85 * hold.grown) * held.reach * (1 + 0.4 * voice);
        u.uWake.value = still ? 1 : 1 - (1 - clamp((held.age - WAKES) / FLOODS)) ** 3;
        // The next note due, its ring is the one to look at: this one's line goes, and only its light stays with a voice still on it.
        u.uLine.value = clamp(1 + left / 0.3);
        if (finale) {
            const breath = ease(1 - finale.left / BREATH);
            const grand = 0.45 + (GRANDEST * (finale.grand ? GREATEST : 1) - 0.45) * finale.gathers ** 0.85;
            const reach = (grand * finale.much + (0.2 + 0.85 * hold.grown) * (1 - finale.much)) * held.reach * (1 + 0.15 * voice);
            u.uReach.value = reach + (DENSE - reach) * breath;
            u.uRoom.value = ROOM + (finale.grand ? 2.6 : 1.4) * finale.much;
            u.uFinale.value = ease(finale.gathers * 4);
            u.uHot.value = breath;
            u.uLine.value = 1;
            held.drawn = 1 - (1 - TIGHT) * breath;
            u.uSpent.value = paintedAt(time ?? { held: held.long - left, left });
        } else if (round) { // the end is seen coming at the plane too, and a voice that sings on past it isn't lit
            u.uReach.value *= 0.35 + 0.65 * ease(left / 0.5);
            u.uOver.value = 1 - ease(1 + left / 0.2);
            // Where the song is, at once, however late it was caught: the brush never runs to catch up.
            const spent = paintedAt(time ?? { held: held.long - left, left });
            u.uSpent.value = still ? Math.ceil(spent * 8 - 0.02) / 8 : spent;
        }

        if (much.breath) {
            const every = beatsApart(pace);
            const at = (beat - PEAK / pace) / every + 0.4;
            const now = Math.floor(at);
            const strength = (n) => (every > 1 ? strengthOf(n, bar && bar.beats > every ? { beats: Math.round(bar.beats / every), from: (bar.from ?? 0) / every } : null) : strengthOf(n, bar)) * much.breath * long * held.move;
            u.uBeat.value.set(at - now, strength(now), strength(now - 1), pace * every);
            if (held.beat !== null && now === held.beat && at - now >= 0.4 && held.last !== now) {
                held.last = now;
                if (hold.held > HELD && hold.good > 0.5 && u.uBeat.value.y > 0.8) u.uRipple.value.set(0, 1);
            }
            held.beat = now;
            u.uRipple.value.x = Math.min(1, u.uRipple.value.x + dt / Math.max(0.9, 1.4 * pace * every));
        }
        if (much.tongues) {
            held.born += dt * (0.3 + 0.7 * held.move) * long;
            const free = u.uTongue.value.find((tongue) => tongue.y >= 1);
            if (free && hold.good > 0.5 && long > 0.5 && held.born > held.wait) {
                held.side = dice() < 0.75 ? -held.side : held.side;
                free.set(1.75 + 0.95 * dice(), 0, 0.45 + 0.85 * hold.grown * (0.75 + 0.5 * dice()), held.side);
                held.born = 0;
                held.wait = 0.3 + 0.55 * dice();
            }
        }
        if (much.edge) {
            u.uEdge.value = much.edge * wave.on * held.move;
            for (let k = 0; k < HEARS; k++) u.uHear.value[k] = wave.at((k / (HEARS - 1)) * RUNS);
        }
    }

    /** One on its way out, a moment further: false once it's gone. */
    function going(held, dt) {
        const { u } = held;
        held.gone += dt / (held.dries ? DRIES : round ? CLOSED : ENDS[0] + ENDS[1] * clamp(u.uReach.value));
        if (held.gone >= 1) {
            held.note = null;
            held.mesh.visible = false;
            return false;
        }
        if (held.dries) {
            u.uColor.value *= Math.exp(-dt / 0.12);
            u.uLine.value = 1 - held.gone;
        } else u.uGone.value = held.gone;
        return true;
    }
    function run(held, dt) {
        held.u.uRun.value += dt * held.speed;
        for (const tongue of held.u.uTongue.value) tongue.y = Math.min(1, tongue.y + (dt * (0.35 + 0.65 * held.move)) / 1.5);
    }
    let over = null; // a finale's note that has let go already, though it may still be sounding
    let from = null; // the camera's place
    /** A little beyond the plane, and just behind it as it's seen: a voice in tune is in the middle of its ring at every height, not only at the camera's own. */
    function place({ mesh, y }, at, facing) {
        mesh.position.set(at.x, y, at.z);
        if (from) mesh.position.sub(from).multiplyScalar(1 + BEYOND / Math.max(1, from.z - at.z)).add(from);
        mesh.quaternion.copy(facing);
    }

    const out = {
        /** The song over, whatever is left of the last one goes as it would have: nothing is ever left standing in the sky. */
        leave({ at, facing, dt }) {
            out.shown = Math.max(0, out.shown - dt / 0.5);
            for (const held of pair) {
                if (!held.note) continue;
                held.gone ??= 0;
                if (!going(held, dt)) continue;
                run(held, dt);
                place(held, at, facing);
            }
        },
        at: () => (pair[one].note && pair[one].gone === null ? pair[one].mesh.position : null), // where it's drawn round the plane, while a note is held
        radius: 1, // a ring's, where it is
        shown: 0, // 0 to 1: how much of its light there is, for the plane's own to give way to
        /** `at` the plane's place, `yOf` heights, `radius` a ring's, `eye` and `facing` the camera's, `next` the ring to come, `pace` seconds a beat, `wave` the ribbon's. */
        update(hold, { at, yOf, radius, eye, facing, next, beat, pace, wave, time = null, finale = null, dt }) {
            from = eye;
            if (finale && finale.since !== null) {
                // It has let go: from this frame on it's what flies out.
                if (pair[one].note) Object.assign(pair[one], { note: null, closes: null, gone: null }).mesh.visible = false;
                over = hold.note;
            }
            if (pair[one].note && !finale && (hold.ended || (!hold.note && pair[one].gone === null && !pair[one].closes))) {
                if (round && hold.ended && hold.through === hold.ended.note) pair[one].closes = { from: pair[one].u.uSpent.value, since: 0 };
                else Object.assign(pair[one], { gone: 0, dries: hold.good < 0.4 });
            }
            if (hold.note && pair[one].note !== hold.note && over !== hold.note) {
                if (pair[one].note && pair[one].gone === null) pair[one].gone = 0;
                one = 1 - one;
                begin(pair[one], hold, yOf, at, pace);
                pair[one].wait = 0;
            }
            out.shown = Math.max(0, out.shown - dt / 0.5);
            pair.forEach((held, i) => {
                const { mesh, u } = held;
                mesh.visible = held.note !== null;
                if (!mesh.visible) return;
                held.age += dt;
                if (held.closes && held.gone === null) {
                    const { closes } = held;
                    closes.since += dt / CLOSES;
                    u.uSpent.value = still ? 1 : closes.from + (1 - closes.from) * ease(closes.since);
                    if (closes.since >= 1) held.gone = 0;
                } else if (held.gone !== null) {
                    if (!going(held, dt)) return;
                } else if (i === one) {
                    if (hold.note) sung(held, hold, { yOf, beat, pace, wave, time, finale, dt });
                    out.shown = 1; // the voice is just gone from a finale's: it stands as it is, for the moment till that lets go
                }
                run(held, dt);
                place(held, at, facing);
                mesh.scale.setScalar(radius * u.uRoom.value * held.drawn);
                out.radius = radius;
                // Where the next ring is seen through this one's sheet. It keeps to that ring till it's gone itself: caught, that ring is still there, and an
                // opening that shut or moved on in one frame would be seen to.
                const due = i === one && held.gone === null ? next : null;
                if (due && u.uNext.value.w < 0.01) held.to = due;
                const give = !due ? u.uNext.value.w : held.to === due ? ease((0.75 - hold.left) / 0.45) : Math.max(0, u.uNext.value.w - dt / 0.25);
                if (held.to && give > 0) {
                    const to = held.to.mesh.position;
                    const near = (mesh.position.z - eye.z) / (to.z - eye.z);
                    u.uNext.value.set((eye.x + (to.x - eye.x) * near - mesh.position.x) / radius, (eye.y + (to.y - eye.y) * near - mesh.position.y) / radius, (held.to.radius * held.to.mesh.scale.x * near) / radius, give);
                } else u.uNext.value.w = 0;
            });
        },
    };
    return out;
}
