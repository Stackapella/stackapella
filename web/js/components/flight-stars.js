// The one to three stars at the top of Fly the Song's end card (docs/kite-game-plan.md, "The stars"; Hillel, 2026-12-23: "a 1, 2, 3 kind of top level
// score"): three stars cut from the game's paper, and as many as were won painted gold, one by one, each with a bell of the win's own (flight-victory.js, `stars`). One not painted is
// still paper: never gray, never crossed out. Painted here on a canvas, once.

import { formatList, formatNumber, t } from '../i18n.js';
import { PAPER } from '../flight-paper.js';

const [FIRST, APART] = [0.5, 0.4]; // seconds from the card's coming until the first is painted, and between two, where there's no bell to go by
const LEAST = 0.15; // the card is seen first, however late it comes
const POUR = 0.5; // how long the paint takes to run to a star's points
const TURNS = [-10, 0, 9]; // degrees: laid down by hand
const [GOLD, LIGHT, DEEP, EDGE] = ['#f2ae2b', '#ffd873', '#d9771f', '#a8511b'];

/** When each of `won` stars is painted, in seconds from now: with its bell (`bells`, the same), never two at once. */
export function paintedAt(won, bells = []) {
    const from = bells.length === won ? bells : Array.from({ length: won }, (_, i) => FIRST + i * APART);
    return from.reduce((all, at, i) => [...all, Math.max(at, i ? all[i - 1] + 0.2 : LEAST)], []);
}

/** A small generator, so a star is the same every time. */
function dice(seed) {
    let at = seed * 7919 + 13;
    return () => ((at = (Math.imul(at, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

/** A star's outline round the middle, `r` px to its points: corners rounded, edges a little uneven, as cut with scissors. `rough` more, for a wet edge. */
function outline(r, random, rough = 0) {
    const corner = Array.from({ length: 10 }, (_, i) => {
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        const far = r * (i % 2 ? 0.53 : 1) * (1 + (random() - 0.5) * (0.03 + rough));
        return [far * Math.cos(angle), far * Math.sin(angle)];
    });
    const path = new Path2D();
    const along = ([ax, ay], [bx, by], k) => [ax + (bx - ax) * k, ay + (by - ay) * k];
    corner.forEach((point, i) => {
        const before = corner[(i + 9) % 10];
        const after = corner[(i + 1) % 10];
        const round = i % 2 ? 0.12 : 0.2;
        const from = along(point, before, round);
        path[i ? 'lineTo' : 'moveTo'](...from);
        path.quadraticCurveTo(...point, ...along(point, after, round));
    });
    path.closePath();
    return path;
}

const sheet = (size) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const g = canvas.getContext('2d');
    g.translate(size / 2, size / 2);
    return [canvas, g];
};

/** The paper star, `size` px across with its shadow. */
export function paperStar(size, seed = 1) {
    const [canvas, g] = sheet(size);
    const path = outline(size * 0.41, dice(seed));
    g.fillStyle = PAPER;
    for (const [drop, blur] of [[0.03, 0.07], [0.01, 0.015]]) {
        Object.assign(g, { shadowColor: 'rgba(50, 30, 40, 0.3)', shadowOffsetY: size * drop, shadowBlur: size * blur });
        g.fill(path);
    }
    g.shadowColor = 'transparent';
    Object.assign(g, { strokeStyle: 'rgba(150, 110, 70, 0.4)', lineWidth: size * 0.01 });
    g.stroke(path);
    return canvas;
}

/** Its paint: gold laid wet in many thin washes, pooled dark at its edge, a bloom of light where the brush was fullest, and grain in the paper. */
export function starPaint(size, seed = 1) {
    const [canvas, g] = sheet(size);
    const random = dice(seed + 40);
    const r = size * 0.33; // the paper left round it is the star's rim
    const inside = outline(r, dice(seed), 0.02);
    g.save();
    g.clip(inside);
    const base = g.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.05, 0, 0, r * 1.05);
    base.addColorStop(0, LIGHT);
    base.addColorStop(0.55, GOLD);
    base.addColorStop(1, DEEP);
    g.fillStyle = base;
    g.fillRect(-r, -r, 2 * r, 2 * r);
    for (let i = 0; i < 26; i++) {
        const [x, y] = [(random() - 0.5) * r * 1.7, (random() - 0.5) * r * 1.7];
        const wide = r * (0.18 + 0.5 * random());
        const wash = g.createRadialGradient(x, y, wide * 0.55, x, y, wide);
        const color = [LIGHT, DEEP, GOLD, LIGHT][i % 4];
        wash.addColorStop(0, `${color}26`);
        wash.addColorStop(0.86, `${color}40`); // a wash dries darker at its rim
        wash.addColorStop(1, `${color}00`);
        g.fillStyle = wash;
        g.fillRect(-r, -r, 2 * r, 2 * r);
    }
    for (const [width, alpha] of [[0.3, '1c'], [0.17, '30'], [0.07, '66']]) {
        Object.assign(g, { strokeStyle: `${EDGE}${alpha}`, lineWidth: r * width });
        g.stroke(outline(r, dice(seed), 0.02));
    }
    for (let i = 0; i < 260; i++) {
        g.fillStyle = random() > 0.5 ? 'rgba(255, 246, 214, 0.2)' : 'rgba(150, 74, 20, 0.13)';
        g.beginPath();
        g.arc((random() - 0.5) * 2 * r, (random() - 0.5) * 2 * r, size * (0.003 + 0.007 * random()), 0, 7);
        g.fill();
    }
    g.restore();
    return canvas;
}

/** The drops that leave the brush as it comes down. */
export function starDrops(size, seed = 1) {
    const [canvas, g] = sheet(size);
    const random = dice(seed + 90);
    for (let i = 0; i < 13; i++) {
        const angle = (Math.PI * 2 * (i + 0.6 * random())) / 13;
        const far = size * (0.33 + 0.14 * random());
        g.fillStyle = [GOLD, LIGHT, DEEP][i % 3];
        g.globalAlpha = 0.9;
        g.beginPath();
        g.ellipse(far * Math.cos(angle), far * Math.sin(angle), size * (0.012 + 0.016 * random()), size * 0.011, angle, 0, 7);
        g.fill();
    }
    return canvas;
}

/** Paint as it spreads: a wet blot, its edge uneven and soft. What the star's paint is seen through while it runs to the points. */
function blot(size, seed) {
    const [canvas, g] = sheet(size);
    const random = dice(seed + 7);
    const waves = [3, 5, 8].map((n) => [n, random() * 7, 0.09 / Math.sqrt(n)]);
    g.filter = `blur(${size * 0.02}px)`; // where it isn't known the edge is only sharper
    g.beginPath();
    for (let a = 0; a < 6.283; a += 0.1) {
        const far = size * 0.36 * (1 + waves.reduce((sum, [n, from, much]) => sum + much * Math.sin(n * a + from), 0));
        g.lineTo(far * Math.cos(a), far * Math.sin(a));
    }
    g.fill();
    return canvas.toDataURL();
}

export const FlightStars = {
    props: {
        won: { type: Number, required: true }, // 1 to 3
        size: { type: Number, default: 100 }, // px, the middle one larger and higher
        landing: { type: Function, default: null }, // painted now, one by one, with the bells it tells of; else they are already
    },
    emits: ['painted'],
    mounted() {
        const dpr = Math.min(3, devicePixelRatio || 1);
        const moves = this.landing && !!this.$el.animate && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
        const at = moves ? paintedAt(this.won, this.landing()) : [];
        const runs = [];
        this.$refs.star.forEach((host, i) => {
            const wide = this.wide(i);
            const lay = (canvas) => {
                Object.assign(canvas.style, { position: 'absolute', inset: 0, width: '100%', height: '100%' });
                host.append(canvas);
                return canvas;
            };
            lay(paperStar(wide * dpr, i + 1));
            if (i >= this.won) return;
            const paint = lay(starPaint(wide * dpr, i + 1));
            if (!moves) return;
            const delay = at[i] * 1000;
            const run = (el, frames, duration, wait = delay, easing = 'cubic-bezier(0.2, 0.7, 0.2, 1)') => runs.push(el.animate(frames, { duration, delay: wait, easing, fill: 'both' }));
            const mask = `url(${blot(120, i + 1)}) 50% 50% / 0% no-repeat`;
            Object.assign(paint.style, { webkitMask: mask, mask });
            run(paint, [{ webkitMaskSize: '0%', maskSize: '0%' }, { webkitMaskSize: '330%', maskSize: '330%' }], POUR * 1000);
            run(host, [{ transform: 'scale(1)' }, { transform: 'scale(1.2)', offset: 0.22 }, { transform: 'scale(1)' }], 420);
            const drops = lay(starDrops(wide * dpr, i + 1));
            run(drops, [{ opacity: 0, transform: 'scale(0.55)' }, { opacity: 1, transform: 'scale(0.95)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.25)' }], 620);
        });
        this.runs = runs;
        if (!runs.length) return void this.$emit('painted');
        Promise.all(runs.map((it) => it.finished)).then(() => this.$emit('painted'), () => {}); // left before the last one
    },
    watch: {
        /** Hurried: whatever isn't painted yet is, at once. */
        landing(now) {
            if (!now) this.runs?.forEach((it) => it.finish());
        },
    },
    beforeUnmount() {
        this.runs?.forEach((it) => it.cancel());
    },
    methods: {
        t,
        wide(i) {
            return Math.round(this.size * (i === 1 ? 1.36 : 1));
        },
        turn: (i) => TURNS[i],
    },
    template: `
        <div class="pointer-events-none flex items-end justify-center" role="img" :aria-label="t('kite.praise.stars', { count: won })" :data-flight-stars="won">
            <span v-for="(_, i) in 3" :key="i" class="block shrink-0" :style="{ rotate: turn(i) + 'deg', marginInline: i === 1 ? '2px' : '0', marginBottom: i === 1 ? size * 0.18 + 'px' : '0' }"><span ref="star" class="relative block" :style="{ width: wide(i) + 'px', height: wide(i) + 'px' }"></span></span>
        </div>`,
};

/** What's known, as it's written: `[{ key, much, what }]`. */
const toldIn = ({ stars, rings, tune, longest }) => [
    { key: 'rings', much: t('kite.praise.of', { stars, rings }), what: t('kite.praise.rings') },
    tune === null ? null : { key: 'tune', much: formatNumber(tune / 100, { style: 'percent' }), what: t('kite.praise.tune') },
    longest === null ? null : { key: 'longest', much: t('kite.praise.seconds', { seconds: formatNumber(longest, { minimumFractionDigits: 1 }) }), what: t('kite.praise.longest') },
].filter(Boolean);

/** All of it at once, for who can't see it: "Great job! 2 of 3 stars: 16 of 24 rings, 56% in tune and 1.4 s longest note." */
export const saidOf = (praise) => t('kite.praise.said', { line: t(praise.line), stars: t('kite.praise.stars', { count: praise.won }), told: formatList(toldIn(praise).map(({ much, what }) => `${much} ${what}`)) });

/** The words under the stars: the line of praise, which comes as the last star is painted, the song (`sang`), and what's known of the flight. */
export const FlightPraise = {
    props: {
        praise: { type: Object, required: true }, // { won, line, stars, rings, tune, longest }
        painted: { type: Boolean, required: true },
        best: { type: Boolean, default: false },
        sang: { type: String, required: true },
        dress: { type: Object, required: true },
        low: { type: Boolean, default: false }, // a phone on its side
        wide: { type: Boolean, default: false }, // a computer's card, or a tablet's
    },
    computed: {
        told() {
            return toldIn(this.praise);
        },
    },
    methods: { t },
    template: `
        <p id="kite-end" :style="[dress.heading, { fontSize: wide ? '2.75rem' : low ? '1.5rem' : 'min(2.1rem, 8vw)', opacity: painted ? 1 : 0, transition: 'opacity 0.3s ease' }]" data-kite-praise>{{ t(praise.line) }}</p>
        <p class="mt-1" :style="[dress.red, { fontFamily: dress.heading.fontFamily, fontWeight: dress.heading.fontWeight, fontSize: wide ? '1.375rem' : low ? '1rem' : '1.1875rem', textWrap: 'balance' }]" data-kite-sang>{{ sang }}</p>
        <dl class="flex justify-center" :class="low ? 'mt-1.5' : wide ? 'mt-4' : 'mt-2.5'" :style="{ fontFamily: dress.font }" data-kite-told-of>
            <div v-for="(one, i) in told" :key="one.key" class="flex min-w-0 flex-1 flex-col-reverse justify-end px-1" :style="{ maxWidth: wide ? '11rem' : '8.5rem', borderInlineStart: i ? '1px solid rgba(59, 44, 42, 0.18)' : 'none' }" :data-told="one.key">
                <dt :style="{ fontSize: wide ? '15px' : '13px', lineHeight: 1.25 }">{{ one.what }}<span v-if="one.key === 'rings' && best" class="block font-bold" :style="{ color: dress.red.color }" data-kite-new-best>{{ t('kite.end.newBest') }}</span></dt>
                <dd class="whitespace-nowrap font-bold tabular-nums" :style="{ fontSize: wide ? '28px' : low ? '17px' : '21px', lineHeight: 1.3 }" :data-kite-result="one.key === 'rings' ? '' : null">{{ one.much }}</dd>
            </div>
        </dl>`,
};
