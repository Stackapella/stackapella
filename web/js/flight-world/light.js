// The day a song crosses (docs/fly-worlds-plan.md): every color of the hour, from the afternoon through sunset to the stars,
// then the dawn after the last note. Mixed by hand as a painter's keys and eased between; each world lays its own palette
// over them. Warm against cool at every hour: the sky's gold over blue-violet land, warm windows in a blue night.

import * as THREE from 'three';
import { pigment } from './paint.js';

// Sky from overhead to the horizon (top, high, mid, low, edge), the wash round the sun (glow), the sun, the clouds' lit and shaded
// sides, the light and the shade's fill (they multiply the land's pigments), the air far off (away from the sun and toward it).
// Numbers: the sun's height, how far you see (air), mist, clouds, night, dusk, stars, rays, the sun's own glow (bloom).
const DAY = [
    { at: 0, top: 0x2f78c4, high: 0x5ba0de, mid: 0x93c6ee, low: 0xcbe5f3, edge: 0xf3f3e8, glow: 0xfffbea, sun: 0xfff6d6, cloudLit: 0xffffff, cloudShade: 0xa4c0e2, light: 0xfffaec, fill: 0xa9c2e2, airCool: 0x93bfe9, airWarm: 0xd8e8ee,
        height: 0.62, air: 390, mist: 0, clouds: 0.20, night: 0, dusk: 0, stars: 0, rays: 0.05, bloom: 0.12 },
    { at: 0.3, top: 0x3d7ec6, high: 0x6aa8e0, mid: 0xa4cdea, low: 0xdfe8e2, edge: 0xfdf0cc, glow: 0xfff4d2, sun: 0xfff0bd, cloudLit: 0xfffdf2, cloudShade: 0xa4b9de, light: 0xfff4d6, fill: 0xa2b8de, airCool: 0x97bbe6, airWarm: 0xeee8d0,
        height: 0.42, air: 390, mist: 0, clouds: 0.22, night: 0, dusk: 0.08, stars: 0, rays: 0.12, bloom: 0.2 },
    { at: 0.49, top: 0x3f6cbc, high: 0x7d9edb, mid: 0xccc3d8, low: 0xffd8a2, edge: 0xffe59f, glow: 0xffeeb0, sun: 0xffe39a, cloudLit: 0xffe8ba, cloudShade: 0x9c95c6, light: 0xffe3a4, fill: 0x8c93cc, airCool: 0xa9addb, airWarm: 0xfbd8a0,
        height: 0.2, air: 370, mist: 0.1, clouds: 0.30, night: 0, dusk: 0.5, stars: 0, rays: 0.45, bloom: 0.5 },
    { at: 0.615, top: 0x33489a, high: 0x7069b4, mid: 0xdb849a, low: 0xff9f6c, edge: 0xffcb6a, glow: 0xffe08c, sun: 0xffd277, cloudLit: 0xffa06e, cloudShade: 0x6d5a9f, light: 0xffb870, fill: 0x6a6cb4, airCool: 0x8a7cc0, airWarm: 0xffac6c,
        height: 0.062, air: 400, mist: 0.25, clouds: 0.37, night: 0, dusk: 1, stars: 0, rays: 0.9, bloom: 0.9 },
    { at: 0.69, top: 0x25357f, high: 0x5d4f9e, mid: 0xc9628e, low: 0xfb7a5c, edge: 0xffaa50, glow: 0xffc864, sun: 0xffb65c, cloudLit: 0xff7a64, cloudShade: 0x51448a, light: 0xff9468, fill: 0x54569e, airCool: 0x6a5faa, airWarm: 0xf98a62,
        height: 0.01, air: 390, mist: 0.3, clouds: 0.37, night: 0.08, dusk: 1, stars: 0.05, rays: 0.7, bloom: 1 },
    { at: 0.76, top: 0x131f5a, high: 0x2d387e, mid: 0x655398, low: 0xb77094, edge: 0xf3a286, glow: 0xf6b48c, sun: 0xe58a78, cloudLit: 0xc67c9a, cloudShade: 0x37397a, light: 0xa892c0, fill: 0x434b8c, airCool: 0x484f94, airWarm: 0xb0789c,
        height: -0.07, air: 400, mist: 0.3, clouds: 0.30, night: 0.55, dusk: 0.6, stars: 0.55, rays: 0, bloom: 0.25 },
    { at: 0.85, top: 0x0a1442, high: 0x142463, mid: 0x234184, low: 0x3f66a6, edge: 0x7490c0, glow: 0x8d95bb, sun: 0xa8b8e8, cloudLit: 0x7088c0, cloudShade: 0x22356e, light: 0x88a2dc, fill: 0x31488a, airCool: 0x34559a, airWarm: 0x4d68a6,
        height: -0.2, air: 440, mist: 0.24, clouds: 0.14, night: 1, dusk: 0, stars: 1, rays: 0, bloom: 0 },
    { at: 1, top: 0x060e34, high: 0x0d1c54, mid: 0x193474, low: 0x2e5596, edge: 0x5276b0, glow: 0x5d78aa, sun: 0xa8b8e8, cloudLit: 0x627cb8, cloudShade: 0x1a2a60, light: 0x7f99d8, fill: 0x2b4082, airCool: 0x2a4a8c, airWarm: 0x3b5a9a,
        height: -0.26, air: 440, mist: 0.24, clouds: 0.10, night: 1, dusk: 0, stars: 1, rays: 0, bloom: 0 },
];

const DAWN = [
    { ...DAY.at(-1), at: 0 },
    { at: 0.18, top: 0x0c1a50, high: 0x1e3474, mid: 0x465a98, low: 0x9482a8, edge: 0xf0a888, glow: 0xf8bd90, sun: 0xffc890, cloudLit: 0xa088b0, cloudShade: 0x2c3a70, light: 0x98a4d8, fill: 0x3b4d8c, airCool: 0x465ca0, airWarm: 0xc890a6,
        height: -0.1, air: 420, mist: 0.4, clouds: 0.24, night: 0.72, dusk: 0.3, stars: 0.85, rays: 0, bloom: 0.1 },
    { at: 0.38, top: 0x24459a, high: 0x6276c4, mid: 0xd58cb4, low: 0xff9c86, edge: 0xffd27c, glow: 0xffdd90, sun: 0xffdf9c, cloudLit: 0xff9a8e, cloudShade: 0x6a64a6, light: 0xf0b0a8, fill: 0x5c6cb4, airCool: 0x7f7fc6, airWarm: 0xffa898,
        height: -0.035, air: 420, mist: 0.5, clouds: 0.34, night: 0.2, dusk: 0.8, stars: 0.35, rays: 0, bloom: 0.45 },
    { at: 0.55, top: 0x3b6cc0, high: 0x7f9adc, mid: 0xf09cb0, low: 0xffaa78, edge: 0xffe088, glow: 0xffeaa0, sun: 0xffeca8, cloudLit: 0xffae86, cloudShade: 0x8c74b8, light: 0xffc884, fill: 0x7080c8, airCool: 0x9c92d2, airWarm: 0xffb684,
        height: 0.028, air: 420, mist: 0.5, clouds: 0.34, night: 0, dusk: 0.9, stars: 0, rays: 1, bloom: 0.8 },
    { at: 0.76, top: 0x3a76c8, high: 0x80aee4, mid: 0xe8b8c4, low: 0xffc286, edge: 0xffe892, glow: 0xffefa8, sun: 0xfff3bc, cloudLit: 0xffcc9c, cloudShade: 0x8674be, light: 0xffdc94, fill: 0x8094d2, airCool: 0xa3aadc, airWarm: 0xffd094,
        height: 0.06, air: 440, mist: 0.4, clouds: 0.32, night: 0, dusk: 0.7, stars: 0, rays: 1, bloom: 0.7 },
    { at: 1, top: 0x2a78d0, high: 0x5fa4ea, mid: 0xb9c4ea, low: 0xffcfa0, edge: 0xffe698, glow: 0xffedb0, sun: 0xfff8d6, cloudLit: 0xffcf9e, cloudShade: 0x8474c4, light: 0xffeec2, fill: 0x8fb0e2, airCool: 0x9cb8ea, airWarm: 0xf8d8ac,
        height: 0.082, air: 560, mist: 0.1, clouds: 0.3, night: 0, dusk: 0.3, stars: 0, rays: 0.42, bloom: 0.24 },
];

// A world's own palette: what each hour's colors lean toward, and how far (`pull`), with any number it changes.
const SKIES = {
    winter: { day: { top: 0x7fa6cf, high: 0xa8c3de, mid: 0xcddbe8, low: 0xe9eef2, edge: 0xfdf1dc, cloudLit: 0xffffff, cloudShade: 0xb8c4d8, fill: 0xb4c8e4, airCool: 0xd5e1ec, airWarm: 0xf6efe4 }, pull: 0.7, air: 0.8, mist: 0.15, clouds: 0.06 },
    gold: { day: { top: 0x4f93c8, high: 0x8cc0de, mid: 0xcfe0dc, low: 0xf6ead0, edge: 0xffefc4, fill: 0xbccbd8, airCool: 0xd9dcd2, airWarm: 0xfbe9c4 }, pull: 0.6, clouds: -0.08 },
    sea: { day: { top: 0x3f8ccc, high: 0x74b8e0, mid: 0xa9d8e6, low: 0xd8eeea, edge: 0xf4f6e6, airCool: 0xb9dbe4, airWarm: 0xe6f0e4 }, pull: 0.7, air: 1.25, clouds: 0.02 },
};

// Evenings and mornings differ too: what a song's sunset and sunrise lean toward, chosen by its seed (or named by its world).
const MOODS = {
    gold: {},
    rose: { top: 0x4a5aa6, high: 0x9a86c6, mid: 0xf0a3ba, low: 0xffb7a2, edge: 0xffdcb2, glow: 0xffe9c4, cloudLit: 0xffa4b0, cloudShade: 0x8674b4, airCool: 0xb59cc8, airWarm: 0xffc3ae },
    clear: { top: 0x2f649f, high: 0x5fa0b8, mid: 0xc3cdb0, low: 0xffc98a, edge: 0xffe29a, glow: 0xffeeb0, cloudLit: 0xffb083, cloudShade: 0x6b7aa6, airCool: 0x86a2ba, airWarm: 0xffcf98 },
    ember: { top: 0x2b3370, high: 0x64528f, mid: 0xc4607a, low: 0xf6784e, edge: 0xffb04e, glow: 0xffd070, cloudLit: 0xff8258, cloudShade: 0x5c4676, airCool: 0x81648f, airWarm: 0xff9a66 },
};

const COLORS = ['top', 'high', 'mid', 'low', 'edge', 'glow', 'sun', 'cloudLit', 'cloudShade', 'light', 'fill', 'airCool', 'airWarm'];
const NUMBERS = ['height', 'air', 'mist', 'clouds', 'night', 'dusk', 'stars', 'rays', 'bloom'];
export const AZIMUTH = -0.15; // the sun stands a little left of the way, clear of the rings

const ease = (t) => t * t * (3 - 2 * t);

/**
 * The hour's light, written into the scene's uniforms: `hour(p, dawn, brink)` with the song's progress `p` (0 to 1), the dawn after
 * it (0 to 1) and the height of the hills where the sun meets them. Returns the day it made (`{ night, dusk, height, sun, ... }`, the same object each time).
 */
export function lightRig(U, { sky = null, from = 0, mood = 'gold' } = {}) {
    const lean = SKIES[sky];
    const keysOf = (list, dawn) => list.map((key) => {
        const made = { ...key };
        for (const name of COLORS) {
            made[name] = pigment(key[name]);
            // A world's palette is strongest in full day and gives way to the sunset's and the night's own colors.
            if (lean?.day[name] !== undefined) made[name].lerp(pigment(lean.day[name]), lean.pull * Math.max(0, 1 - key.night - key.dusk * (dawn ? 0.9 : 0.8)));
        }
        for (const [name, hex] of Object.entries(MOODS[mood])) made[name].lerp(pigment(hex), 0.8 * key.dusk ** 0.6 * (1 - key.night) ** 0.5);
        made.air *= lean?.air ?? 1;
        made.mist = Math.min(1, key.mist + (lean?.mist ?? 0));
        made.clouds += lean?.clouds ?? 0;
        return made;
    });
    const days = keysOf(DAY, false);
    const dawns = keysOf(DAWN, true);
    const day = Object.fromEntries([...COLORS.map((name) => [name, new THREE.Color()]), ...NUMBERS.map((name) => [name, 0])]);
    const into = { top: U.uTop, high: U.uHigh, mid: U.uMid, low: U.uLow, edge: U.uEdge, glow: U.uGlow, sun: U.uSunColor, cloudLit: U.uCloudLit, cloudShade: U.uCloudShade, light: U.uLightColor, fill: U.uFill, airCool: U.uAirCool, airWarm: U.uAirWarm };
    const sun = new THREE.Vector3();
    const warm = pigment(0xff9a6a);
    const cold = pigment(0x7f97d6);

    return function hour(p, dawn = 0, brink = 0) {
        const keys = dawn > 0 ? dawns : days;
        const x = dawn > 0 ? Math.min(1, dawn) : Math.min(1, Math.max(0, from + (1 - from) * p));
        let i = 0;
        while (i < keys.length - 2 && x > keys[i + 1].at) i++;
        const a = keys[i];
        const b = keys[i + 1];
        const t = ease(Math.min(1, Math.max(0, (x - a.at) / (b.at - a.at))));
        for (const name of COLORS) into[name].value.copy(day[name].copy(a[name]).lerp(b[name], t));
        for (const name of NUMBERS) day[name] = a[name] + (b[name] - a[name]) * t;
        // Low down, the sun is measured from the hills' own edge (`brink`), so it always sets behind them and rises over them.
        const above = day.height;
        day.height += brink * (1 - ease(Math.min(1, Math.max(0, (above - 0.2) / 0.25))));
        sun.set(AZIMUTH, day.height, -1).normalize();
        U.uSun.value.copy(sun);
        // The light falls from the sun by day and the moon by night; near the horizon it rakes in from the side.
        // By day it comes from the side, as a painter stands to it, so what faces us is lit.
        const side = ease(Math.min(1, Math.max(0, (above - 0.12) / 0.3)));
        U.uLight.value.set(-0.48 - 0.5 * side, Math.max(day.height, 0.16) + 0.12 * side, -1 + 1.35 * side).normalize().lerp(U.uMoon.value, dawn > 0 ? day.night * 0.6 : day.night).normalize();
        U.uRim.value.copy(warm).multiplyScalar(day.dusk * (1 - day.night) * 0.7);
        U.uRim.value.r += cold.r * day.night * 0.2;
        U.uRim.value.g += cold.g * day.night * 0.2;
        U.uRim.value.b += cold.b * day.night * 0.2;
        U.uNight.value = day.night;
        U.uDusk.value = day.dusk;
        U.uDawn.value = dawn;
        U.uStars.value = day.stars;
        U.uClouds.value = day.clouds;
        U.uAirFar.value = day.air;
        U.uMist.value = day.mist;
        U.uSunUp.value = Math.max(0, Math.min(1, (above + 0.06) / 0.06)) * (1 - day.night);
        U.uRays.value = day.rays;
        U.uBloom.value = day.bloom;
        return day;
    };
}

/** The uniforms the light writes, added to the scene's own (which every material shares, so setting one relights everything). */
export function lightUniforms(U) {
    for (const name of ['uTop', 'uHigh', 'uMid', 'uLow', 'uEdge', 'uGlow', 'uSunColor', 'uCloudLit', 'uCloudShade', 'uLightColor', 'uFill', 'uAirCool', 'uAirWarm', 'uRim']) U[name] ??= { value: new THREE.Color() };
    for (const name of ['uSun', 'uMoon', 'uLight']) U[name] ??= { value: new THREE.Vector3() };
    for (const name of ['uNight', 'uDusk', 'uDawn', 'uStars', 'uClouds', 'uMist', 'uMistY', 'uSunUp', 'uRays', 'uBloom', 'uTime', 'uStill', 'uAurora', 'uClear', 'uCloudShadow', 'uGrade']) U[name] ??= { value: 0 };
    for (const name of ['uAirFar', 'uHaze']) U[name] ??= { value: 1 };
    U.uSea ??= { value: new THREE.Vector4(-100, 0, 1, 0) };
    return U;
}
