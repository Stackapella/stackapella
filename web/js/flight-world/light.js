// The day a song crosses (docs/fly-worlds-plan.md): every color of the hour, from the afternoon through sunset to the stars,
// then the dawn after the last note. Mixed by hand as a painter's keys and eased between; each world lays its own palette
// over them. Warm against cool at every hour: the sky's gold over blue-violet land, warm windows in a blue night.

import * as THREE from 'three';
import { AZIMUTH } from './mornings.js';
import { pigment } from './paint.js';
import { hourAt } from './worlds.js';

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
    // The night is the wonder here, so it's the clearest there is: ink overhead, and a light along the hills that never quite goes.
    starlit: { day: { top: 0x2f7fcb, high: 0x63a9e2, mid: 0xa2d0ec, low: 0xd8ebee, edge: 0xfdf2d8, airCool: 0x9ec8ea, airWarm: 0xeeeadb }, pull: 0.6, clouds: -0.05,
        night: { top: 0x081242, high: 0x102868, mid: 0x1f4c92, low: 0x4285b4, edge: 0x9accd2, glow: 0x9fc4d2, cloudLit: 0x6f94c8, cloudShade: 0x1d3a74, light: 0x7c97d6, fill: 0x3f5fa2, airCool: 0x35669f, airWarm: 0x5c93b8 },
        gloam: { top: 0x15307c, high: 0x3561ac, mid: 0x8b98d2, low: 0xf2b09c, edge: 0xffd9a0, glow: 0xffd9a8, cloudLit: 0xf5a49c, cloudShade: 0x5a62a6, light: 0xc3bbe0, fill: 0x5670b4, airCool: 0x6a86c8, airWarm: 0xe6b6ac } },
    // Snow is only as white as what's round it is dark: a deep clear sky, and blue in every shadow.
    winter: { day: { top: 0x2f6cb8, high: 0x5d9ad8, mid: 0x9cc6ea, low: 0xd0e4f2, edge: 0xffeed6, light: 0xfff2dc, cloudLit: 0xffffff, cloudShade: 0x98b0dc, fill: 0x86a6e0, airCool: 0xa6c4ea, airWarm: 0xf0e2dc }, pull: 0.9, air: 0.95, mist: 0.02, clouds: 0.02 },
    // Gold in the air by day; and a hunter's moon, amber, over plum-colored hills.
    harvest: { day: { top: 0x5383b6, high: 0x8fb2ca, mid: 0xcbd6cb, low: 0xf3e0b6, edge: 0xffe3a8, airCool: 0xc3ccd2, airWarm: 0xf8e4bc }, pull: 0.6,
        night: { top: 0x15123a, high: 0x2b2156, mid: 0x50396c, low: 0x8c5f72, edge: 0xcf9670, glow: 0xd9a67c, cloudLit: 0x967a9e, cloudShade: 0x2f2752, light: 0xbfa6c4, fill: 0x504c84, airCool: 0x4a4174, airWarm: 0x92697a } },
    // Soft, wet air; and a night as green as the river is deep.
    river: { day: { top: 0x4a86b0, high: 0x86b4c8, mid: 0xbcd8d4, low: 0xe2ecd8, edge: 0xf6f2d8, airCool: 0xa8ccd2, airWarm: 0xe6ecd8 }, pull: 0.6,
        night: { top: 0x041424, high: 0x0a2c42, mid: 0x154c60, low: 0x317884, edge: 0x84bca8, glow: 0x90c2ae, cloudLit: 0x5e96a2, cloudShade: 0x143a4a, light: 0x8abac2, fill: 0x32627a, airCool: 0x28606f, airWarm: 0x4e8c8e } },
    hills: { day: { top: 0x4f93c8, high: 0x8cc0de, mid: 0xcfe0dc, low: 0xf6ead0, edge: 0xffefc4, airCool: 0xd9dcd2, airWarm: 0xfbe9c4 }, pull: 0.6, clouds: -0.08,
        night: { top: 0x11113e, high: 0x272462, mid: 0x4b3d80, low: 0x875e8a, edge: 0xc08a8c, glow: 0xc9988f, cloudLit: 0x8e78a8, cloudShade: 0x2c2a5c, light: 0xab9ed2, fill: 0x4f4e90, airCool: 0x474484, airWarm: 0x85658e } },
    sea: { day: { top: 0x3f8ccc, high: 0x74b8e0, mid: 0xa9d8e6, low: 0xd8eeea, edge: 0xf4f6e6, airCool: 0xb9dbe4, airWarm: 0xe6f0e4 }, pull: 0.7, air: 1.25, clouds: 0.02,
        night: { top: 0x03173c, high: 0x073262, mid: 0x0e5886, low: 0x2c8ca4, edge: 0x84ccc4, glow: 0x92d0c6, cloudLit: 0x5fa0ba, cloudShade: 0x123e66, light: 0x86bede, fill: 0x2c6a94, airCool: 0x1f668c, airWarm: 0x4696a6 } },
    // Lilac all day, and a night that never gets further than violet, with mist in it.
    evening: { day: { top: 0x5f78be, high: 0x929fd8, mid: 0xc3c0e4, low: 0xe8d8e6, edge: 0xfbe8dc, airCool: 0xb6b6de, airWarm: 0xecd9de }, pull: 0.7, mist: 0.05,
        night: { top: 0x25265f, high: 0x3f4080, mid: 0x6763a2, low: 0x9788b8, edge: 0xc8b0c8, glow: 0xceb8cc, cloudLit: 0xa497c8, cloudShade: 0x44437c, light: 0xb2aade, fill: 0x5e5fa2, airCool: 0x5c5c9c, airWarm: 0x9184b4 } },
    // Silver light under a big sky; and a far northern summer's night, when it never quite gets dark.
    highlands: { day: { top: 0x55799e, high: 0x87a5bf, mid: 0xb4c8d3, low: 0xd8dfdc, edge: 0xf0ead8, airCool: 0xa9bccf, airWarm: 0xdfe2dc }, pull: 0.65, clouds: 0.05, starry: 0.3,
        night: { top: 0x2a4276, high: 0x4a6b9e, mid: 0x7f9fba, low: 0xb2c6be, edge: 0xe6d6ae, glow: 0xe6d8b8, cloudLit: 0xa4b4c8, cloudShade: 0x55709a, light: 0xa8bad6, fill: 0x5a78a8, airCool: 0x6786ac, airWarm: 0xa0b4bc } },
    // The clear, dark blue of thin air; and at night the snow lit like day.
    mountains: { day: { top: 0x1c5cb4, high: 0x4288d8, mid: 0x86bcec, low: 0xc4e2f4, edge: 0xf6f4ea, airCool: 0x86b4e6, airWarm: 0xd4e4f0 }, pull: 0.7, air: 1.15, clouds: -0.03,
        night: { top: 0x050c2e, high: 0x0c265c, mid: 0x1e569a, low: 0x529aca, edge: 0xaed6e4, glow: 0xb4d6e2, cloudLit: 0x88b0dc, cloudShade: 0x1f427e, light: 0xa6c2ee, fill: 0x3f66ac, airCool: 0x2f6aac, airWarm: 0x6aa2ca } },
    prairie: { day: { top: 0x2f8abc, high: 0x6cb8d6, mid: 0xb4dede, low: 0xf0ecc8, edge: 0xffe8b0, airCool: 0xc4dcd4, airWarm: 0xfae8bc }, pull: 0.65, clouds: -0.05,
        night: { top: 0x0e0f32, high: 0x1f1d50, mid: 0x40316c, low: 0x824a70, edge: 0xe0865e, glow: 0xe49a6c, cloudLit: 0x846090, cloudShade: 0x292450, light: 0xa898c4, fill: 0x45427e, airCool: 0x403a72, airWarm: 0x885874 } },
    // New light, rinsed; and a night like the inside of a shell.
    spring: { day: { top: 0x4a9cd8, high: 0x84c4ea, mid: 0xbce4ee, low: 0xe2f4e6, edge: 0xfcf8dc, airCool: 0xb2dcea, airWarm: 0xeaf4e2 }, pull: 0.7,
        night: { top: 0x112a5e, high: 0x24508c, mid: 0x4884b0, low: 0x84b8bc, edge: 0xd4dcba, glow: 0xd8dcbe, cloudLit: 0x8cb6cc, cloudShade: 0x2c5688, light: 0xa2c2e0, fill: 0x4c78b0, airCool: 0x447cb0, airWarm: 0x80b0bc } },
    // Everything a little pink, the night too.
    blossom: { day: { top: 0x6a98d4, high: 0x9fbfe8, mid: 0xd0d8f0, low: 0xf4dfe8, edge: 0xfff0e4, airCool: 0xc4cdea, airWarm: 0xf4e0e4 }, pull: 0.75,
        night: { top: 0x1c1746, high: 0x392b6c, mid: 0x684a90, low: 0xa874a6, edge: 0xe4acb8, glow: 0xe8b8bc, cloudLit: 0xb28cb8, cloudShade: 0x42346e, light: 0xc2a8de, fill: 0x5c5098, airCool: 0x5a4a90, airWarm: 0xa07aa8 } },
    // The bluest of days, and a violet night with the day's warmth still along the hills.
    fair: { day: { top: 0x2a86d8, high: 0x5cb0ee, mid: 0x9cd6f6, low: 0xd6f0f4, edge: 0xfffae0, airCool: 0x98d0f2, airWarm: 0xe6f2e6 }, pull: 0.7,
        night: { top: 0x120f4a, high: 0x292682, mid: 0x5046a4, low: 0x906cb2, edge: 0xe4a2a4, glow: 0xe6b0a8, cloudLit: 0x9a84c4, cloudShade: 0x322f78, light: 0xb0a4e4, fill: 0x504ea4, airCool: 0x4c48a0, airWarm: 0x8e70ae } },
    // Hazy and warm, as a photograph gone gold; and lamplight in the air at night.
    town: { day: { top: 0x5088b8, high: 0x8cb4cc, mid: 0xc4d8d4, low: 0xeee8cc, edge: 0xfdeec4, airCool: 0xbcd0d0, airWarm: 0xf2e8c8 }, pull: 0.6,
        night: { top: 0x0e1d38, high: 0x1f3c56, mid: 0x436470, low: 0x8a8c70, edge: 0xdab67a, glow: 0xdeba86, cloudLit: 0x7e9498, cloudShade: 0x263f54, light: 0xa4b4c0, fill: 0x41607e, airCool: 0x3b5c70, airWarm: 0x7e8674 } },
};

// Evenings and mornings differ too: what a song's sunset and sunrise lean toward, chosen by its seed (or named by its world).
const MOODS = {
    gold: {},
    rose: { top: 0x4a5aa6, high: 0x9a86c6, mid: 0xf0a3ba, low: 0xffb7a2, edge: 0xffdcb2, glow: 0xffe9c4, cloudLit: 0xffa4b0, cloudShade: 0x8674b4, airCool: 0xb59cc8, airWarm: 0xffc3ae },
    clear: { top: 0x2f649f, high: 0x5fa0b8, mid: 0xc3cdb0, low: 0xffc98a, edge: 0xffe29a, glow: 0xffeeb0, cloudLit: 0xffb083, cloudShade: 0x6b7aa6, airCool: 0x86a2ba, airWarm: 0xffcf98 },
    // Evenings of their own: a prairie's after rain, a loch's, the snow's.
    storm: { top: 0x2c3f74, high: 0x5d6f9c, mid: 0xb08aa0, low: 0xf58f56, edge: 0xffbe5a, glow: 0xffd884, cloudLit: 0xff9a62, cloudShade: 0x47507c, airCool: 0x7a7ea6, airWarm: 0xffae70, light: 0xffba78 },
    // A clear evening after a warm day: blue still overhead, and all the gold along the hills.
    lantern: { top: 0x2a5cac, high: 0x6a9ad6, mid: 0xe4c4c4, low: 0xffb888, edge: 0xffdc94, glow: 0xffe9b0, cloudLit: 0xffb494, cloudShade: 0x7a7ab8, airCool: 0x93a4d4, airWarm: 0xffc898 },
    violet: { top: 0x3b4796, high: 0x7f74bc, mid: 0xc792c0, low: 0xf2a3a0, edge: 0xffcf9a, glow: 0xffdfae, cloudLit: 0xf79cae, cloudShade: 0x665aa4, airCool: 0x9a88c6, airWarm: 0xf6b3a8 },
    ice: { top: 0x3a62b4, high: 0x7f9ada, mid: 0xc9a8d4, low: 0xffb3b0, edge: 0xffd7b4, glow: 0xffe6c8, cloudLit: 0xffb2bc, cloudShade: 0x7480c0, light: 0xffc6a4, fill: 0x7f92da, airCool: 0xa3a8de, airWarm: 0xffc4bc },
    // And mornings.
    // A harbor's kind of dawn: everything blue and violet mist, and one small orange sun.
    impression: { top: 0x5a7cc0, high: 0x7893ce, mid: 0x93a1d8, low: 0x9fa8dc, edge: 0xb2b0dc, glow: 0xccb2d0, sun: 0xff6a2b, cloudLit: 0xcab6d8, cloudShade: 0x7a86c2, light: 0xdfc6cc, fill: 0x8496d8, airCool: 0x8ea3da, airWarm: 0xa2a8da },
    cradle: { top: 0x4a86d2, high: 0x92b6ea, mid: 0xf0c6d4, low: 0xffc6ae, edge: 0xffe6b0, glow: 0xfff2cc, sun: 0xfffae0, cloudLit: 0xffd2cc, cloudShade: 0x9a98d2, light: 0xffe8c4, fill: 0x90acdf, airCool: 0xc0c6ea, airWarm: 0xffdcc2 },
    pearl: { top: 0x3570c6, high: 0x6fa2e4, mid: 0xaec2ee, low: 0xeec4da, edge: 0xffdcba, glow: 0xfff4dc, sun: 0xfffaf0, cloudLit: 0xffe6e2, cloudShade: 0x8c9cd8, light: 0xffe9d2, fill: 0x86a6ea, airCool: 0xb6c8f2, airWarm: 0xffdcd2 },
    honey: { top: 0x5a86b8, high: 0xa9bcc8, mid: 0xecd3a8, low: 0xffc774, edge: 0xffdc84, glow: 0xffe89c, sun: 0xfff0bc, cloudLit: 0xffd8a0, cloudShade: 0xa58fae, light: 0xffd890, fill: 0x94a0c6, airCool: 0xd6bfa8, airWarm: 0xffcf80 },
    aqua: { top: 0x1c74be, high: 0x4fa9d6, mid: 0x9fdad6, low: 0xffdba8, edge: 0xffc684, glow: 0xffdf9c, sun: 0xfff2c4, cloudLit: 0xffa98c, cloudShade: 0x5f7fbc, light: 0xffe2ae, fill: 0x74b0d8, airCool: 0x86c6d8, airWarm: 0xffcf9a },
    lilac: { top: 0x6272c0, high: 0x9c98da, mid: 0xd4b6e0, low: 0xf6c9d2, edge: 0xffe2cc, glow: 0xffecd8, sun: 0xfff6ea, cloudLit: 0xfad0da, cloudShade: 0x8f8ac8, light: 0xffe0cc, fill: 0x9a9ada, airCool: 0xc0b2e0, airWarm: 0xfad4d2 },
    heather: { top: 0x3f63b4, high: 0x7d8cd0, mid: 0xd09cc6, low: 0xffb295, edge: 0xffdca2, glow: 0xffe8b4, cloudLit: 0xffa4a4, cloudShade: 0x6f68ae, light: 0xffd2a0, fill: 0x8490d4, airCool: 0xa496d2, airWarm: 0xffc0a4 },
    alpine: { top: 0x2f69c0, high: 0x6f9fe0, mid: 0xc7b2dc, low: 0xffab96, edge: 0xffd294, glow: 0xffe4a4, cloudLit: 0xff9e92, cloudShade: 0x7674be, light: 0xffd29a, fill: 0x7b90da, airCool: 0x9faae2, airWarm: 0xffc09c },
    crimson: { top: 0x2f5a9e, high: 0x7d86ba, mid: 0xe09a88, low: 0xff9450, edge: 0xffb84e, glow: 0xffcf6a, sun: 0xffd87c, cloudLit: 0xff8a5c, cloudShade: 0x6f5a94, light: 0xffc276, fill: 0x8482b8, airCool: 0xb494a4, airWarm: 0xffaa60 },
    petal: { top: 0x5a8cd6, high: 0xa5b8ec, mid: 0xf2c0d8, low: 0xffc8c0, edge: 0xffe4b8, glow: 0xfff0c8, sun: 0xfffbe6, cloudLit: 0xffc6d0, cloudShade: 0x9a90d0, light: 0xffe2c4, fill: 0x9caae6, airCool: 0xccb8e6, airWarm: 0xffd2c8 },
    mint: { top: 0x3c96d6, high: 0x84c8e6, mid: 0xcdeedd, low: 0xfdf2c0, edge: 0xffe89c, glow: 0xfff0b0, sun: 0xfffbdc, cloudLit: 0xfff2d2, cloudShade: 0x9cb2d8, light: 0xfff2be, fill: 0x8cc0dc, airCool: 0xb4dce2, airWarm: 0xf6efbe },
    apricot: { top: 0x4a7fbe, high: 0x94b6cc, mid: 0xeecfae, low: 0xffb87e, edge: 0xffd68e, glow: 0xffe4a2, sun: 0xfff0c4, cloudLit: 0xffbc8e, cloudShade: 0x94849e, light: 0xffd798, fill: 0x92a0c2, airCool: 0xccb8b0, airWarm: 0xffc88e },
    candy: { top: 0x4a74d0, high: 0x92a2ea, mid: 0xf5aed0, low: 0xffb8a0, edge: 0xffe2a4, glow: 0xffecb4, cloudLit: 0xffa8b8, cloudShade: 0x8c80cc, light: 0xffdcac, fill: 0x90a0e2, airCool: 0xbeaae0, airWarm: 0xffc6b0 },
    ember: { top: 0x2b3370, high: 0x64528f, mid: 0xc4607a, low: 0xf6784e, edge: 0xffb04e, glow: 0xffd070, cloudLit: 0xff8258, cloudShade: 0x5c4676, airCool: 0x81648f, airWarm: 0xff9a66 },
};

const COLORS = ['top', 'high', 'mid', 'low', 'edge', 'glow', 'sun', 'cloudLit', 'cloudShade', 'light', 'fill', 'airCool', 'airWarm'];
const NUMBERS = ['height', 'air', 'mist', 'clouds', 'night', 'dusk', 'stars', 'rays', 'bloom'];
const ease = (t) => t * t * (3 - 2 * t);

/**
 * The hour's light, written into the scene's uniforms: `hour(p, dawn, brink)` with the song's progress `p` (0 to 1), the dawn after
 * it (0 to 1) and the height of the hills where the sun meets them; `morning` (mornings.js) says where it goes down and comes up, and in what colors. Returns the day it made (`{ night, dusk, height, sun, ... }`, the same object each time).
 */
export function lightRig(U, { sky = null, from = 0, hours = null, mood = 'gold', morning = {}, air = null, deep = false } = {}) {
    const lean = SKIES[sky];
    /** `deep`: where the night never gets dark, its end does, for the northern lights to be seen by. */
    const dark = ({ at, night }) => deep && lean?.starry && night === 1 && (at === 1 || at === 0);
    const keysOf = (list, dawn) => list.map((key) => {
        const made = { ...key };
        for (const name of COLORS) {
            made[name] = pigment(key[name]);
            // A world's palette is strongest in full day and gives way to the sunset's and the night's own colors.
            if (lean?.day[name] !== undefined) made[name].lerp(pigment(lean.day[name]), lean.pull * Math.max(0, 1 - key.night - key.dusk * (dawn ? 0.9 : 0.8)));
        }
        // And its dusk's and its night's own, as the dark comes on.
        const gloaming = !dawn && key.at === 0.76;
        if (gloaming) for (const [name, hex] of Object.entries(lean?.gloam ?? {})) made[name].copy(pigment(hex));
        for (const [name, hex] of Object.entries((!gloaming && lean?.night) || {})) made[name].lerp(pigment(hex), (dark(key) ? 0.25 : 0.9) * key.night);
        // An evening gives way to the night; a morning's own colors stay once they've come.
        const own = dawn ? (morning.sky && MOODS[morning.sky]) || MOODS.gold : MOODS[mood];
        const much = dawn && morning.sky ? 0.86 * (1 - key.night) ** 0.5 : (mood === 'gold' || (gloaming && lean?.gloam) ? 0 : 0.92) * key.dusk ** 0.42 * (1 - key.night) ** 0.5;
        for (const [name, hex] of Object.entries(own)) made[name].lerp(pigment(hex), much);
        made.air *= lean?.air ?? 1;
        made.stars *= dark(key) ? 1 : lean?.starry ?? 1;
        made.mist = Math.min(1, key.mist + (lean?.mist ?? 0));
        made.clouds += lean?.clouds ?? 0;
        if (air && !dawn) {
            // This flight's own weather (wander.js), the day's: it gives way to the sunset. A morning's mist has lifted by noon.
            const much = (1 - key.night) * (1 - 0.75 * key.dusk);
            const early = air.mist ? Math.max(0, 1 - key.at / 0.52) : 1;
            made.clouds += air.clouds * much;
            made.mist = Math.min(1, made.mist + air.mist * early * much);
            made.air *= 1 + (air.far - 1) * early * much;
        }
        if (dawn) {
            made.mist = Math.min(1, made.mist + (morning.mist ?? 0) * (1 - key.night));
            made.clouds += (morning.clouds ?? 0) * (1 - key.night);
            made.rays *= morning.rays ?? 1;
            made.bloom *= morning.bloom ?? 1;
        }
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
        const x = dawn > 0 ? Math.min(1, dawn) : hourAt({ from, hours }, p);
        let i = 0;
        while (i < keys.length - 2 && x > keys[i + 1].at) i++;
        const a = keys[i];
        const b = keys[i + 1];
        const t = ease(Math.min(1, Math.max(0, (x - a.at) / (b.at - a.at))));
        for (const name of COLORS) into[name].value.copy(day[name].copy(a[name]).lerp(b[name], t));
        for (const name of NUMBERS) day[name] = a[name] + (b[name] - a[name]) * t;
        // Low down, the sun is measured from the hills' own edge (`brink`), so it always sets behind them and rises over them.
        if (dawn > 0 && morning.late && day.height > 0) day.height *= 1 - 0.72 * morning.late;
        const above = day.height;
        day.height += brink * (1 - ease(Math.min(1, Math.max(0, (above - 0.2) / 0.25))));
        const dusk = morning.dusk ?? AZIMUTH;
        const az = dawn > 0 ? dusk + ((morning.az ?? dusk) - dusk) * ease(Math.min(1, dawn / 0.12)) : dusk; // it goes round while it's under the hills
        sun.set(az, day.height, -1).normalize();
        U.uSun.value.copy(sun);
        // The light falls from the sun by day and the moon by night; near the horizon it rakes in from the side.
        // By day it comes from the side, as a painter stands to it, so what faces us is lit.
        const side = ease(Math.min(1, Math.max(0, (above - 0.12) / 0.3)));
        U.uLight.value.set(-0.48 - 0.5 * side, Math.max(day.height, 0.16) + 0.12 * side, -1 + 1.35 * side).normalize().lerp(U.uMoon.value, day.night * (1 - 0.4 * ease(Math.min(1, dawn / 0.12)))).normalize(); // it leaves the moon with the first light, not in one frame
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
    for (const name of ['uNight', 'uDusk', 'uDawn', 'uStars', 'uClouds', 'uMist', 'uMistY', 'uSunUp', 'uRays', 'uBloom', 'uTime', 'uStill', 'uAurora', 'uClear', 'uHalo', 'uCloudShadow', 'uGrade']) U[name] ??= { value: 0 };
    for (const name of ['uAirFar', 'uHaze', 'uDisc', 'uStreaks', 'uMoonlit']) U[name] ??= { value: 1 };
    U.uShade ??= { value: new THREE.Vector4() };
    U.uBend ??= { value: new THREE.Vector2(0, 1000) }; // a canyon's bend (canyon.js)
    U.uGalaxy ??= { value: new THREE.Vector2(0, 1) }; // the great sky, and the first star out in it (sky.js)
    U.uFirst ??= { value: new THREE.Vector4(0, 1, 0, 0) };
    U.uGorge ??= { value: new THREE.Vector3(0, 0, 0) };
    U.uSea ??= { value: new THREE.Vector4(-100, 0, 1, 0) };
    return U;
}

/** The sun is never in the same picture as a bow: it's high over us, and the shower's own cloud has it. `much` 0 to 1; the hour sets it again every frame. */
export function sunBehind(U, much) {
    U.uSun.value.y += 0.3 * much;
    U.uSun.value.normalize();
    U.uSunUp.value *= 1 - much;
}
