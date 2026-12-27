// The one to three stars at the top of Fly the Song's end card (docs/kite-game-plan.md, "The stars"; Hillel, 2026-12-23: "a 1, 2, 3 kind of top level
// score"): three stars cut from the game's paper, and as many as were won painted gold, one by one, each with a bell of the win's own (flight-victory.js, `stars`). One not painted is
// still paper: never gray, never crossed out. Painted on a canvas, once (flight-star.js).

import { createApp } from 'vue';
import { formatList, formatNumber, t } from '../i18n.js';
import { badgeWords } from '../game/badge-news.js';
import { BADGES } from '../badges.js';
import { BadgeGem } from './badges.js';
import { Icon } from './icon.js';
import { roundNumber } from '../flight-count.js';
import { QUIET_HELPS, tellsRight } from '../flight-praise.js';
import { dice, laidOn, paperStar, sheet, starDrops, starPaint, starWide, TURNS } from '../flight-star.js';

const [FIRST, APART] = [0.5, 0.4]; // seconds from the card's coming until the first is painted, and between two, where there's no bell to go by
const LEAST = 0.15; // the card is seen first, however late it comes
const POUR = 0.5; // how long the paint takes to run to a star's points

/** When each of `won` stars is painted, in seconds from now: with its bell (`bells`, the same), never two at once. */
export function paintedAt(won, bells = []) {
    const from = bells.length === won ? bells : Array.from({ length: won }, (_, i) => FIRST + i * APART);
    return from.reduce((all, at, i) => [...all, Math.max(at, i ? all[i - 1] + 0.2 : LEAST)], []);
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
        apart: { type: Number, default: 2 }, // px, on both sides of the middle one
        landing: { type: Function, default: null }, // painted now, one by one, with the bells it tells of; else they are already
        poured: { type: Boolean, default: false }, // their gold comes with the rings counted (flight-one-paper.js); with its bell each is only pressed on
    },
    emits: ['painted'],
    mounted() {
        const dpr = Math.min(3, devicePixelRatio || 1);
        const moves = this.landing && !!this.$el.animate && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
        const at = moves ? paintedAt(this.won, this.landing()) : [];
        const runs = [];
        const left = []; // what's only there while they're painted
        this.$refs.star.forEach((host, i) => {
            const wide = this.wide(i);
            const lay = (canvas) => laidOn(host, canvas);
            lay(paperStar(wide * dpr, i + 1));
            if (i >= this.won) return;
            const paint = lay(starPaint(wide * dpr, i + 1));
            paint.dataset.paint = i;
            if (!moves) return;
            const delay = at[i] * 1000;
            const run = (el, frames, duration, wait = delay, easing = 'cubic-bezier(0.2, 0.7, 0.2, 1)') => runs.push(el.animate(frames, { duration, delay: wait, easing, fill: 'both' }));
            if (!this.poured) {
                const mask = `url(${blot(120, i + 1)}) 50% 50% / 0% no-repeat`;
                Object.assign(paint.style, { webkitMask: mask, mask });
                run(paint, [{ webkitMaskSize: '0%', maskSize: '0%' }, { webkitMaskSize: '330%', maskSize: '330%' }], POUR * 1000);
            }
            run(host, [{ transform: 'scale(1)' }, { transform: 'scale(1.2)', offset: 0.22 }, { transform: 'scale(1)' }], 420);
            const drops = lay(starDrops(wide * dpr, i + 1));
            left.push(() => drops.remove(), () => Object.assign(paint.style, { webkitMask: '', mask: '' }));
            run(drops, [{ opacity: 0, transform: 'scale(0.55)' }, { opacity: 1, transform: 'scale(0.95)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.25)' }], 620);
        });
        this.runs = runs;
        if (!runs.length) return void this.$emit('painted');
        Promise.all(runs.map((it) => it.finished)).then(() => {
            left.forEach((gone) => gone());
            runs.forEach((it) => it.cancel());
            this.$emit('painted');
        }, () => {}); // left before the last one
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
            return starWide(this.size, i);
        },
        turn: (i) => TURNS[i],
    },
    template: `
        <div class="pointer-events-none flex items-end justify-center" role="img" :aria-label="t('kite.praise.stars', { count: won })" :data-flight-stars="won">
            <span v-for="(_, i) in 3" :key="i" class="block shrink-0" :style="{ rotate: turn(i) + 'deg', marginInline: i === 1 ? apart + 'px' : '0', marginBottom: i === 1 ? size * 0.12 + 'px' : '0' }"><span ref="star" class="relative block" :style="{ width: wide(i) + 'px', height: wide(i) + 'px' }"></span></span>
        </div>`,
};

const percent = (whole) => formatNumber(whole / 100, { style: 'percent' });
/** What's known, as it's written: `[{ key, much, what }]`. More in tune than before says from what, or that it's the most yet, in the longest note's room, so the card is no taller for it; many right on the note (`right`) take that room as well. */
const toldIn = ({ stars, rings, right = 0, tune, before = null, yet = false, longest }) => [
    { key: 'rings', much: t('kite.praise.of', { stars, rings }), what: t('kite.praise.rings') },
    tune === null ? null : { key: 'tune', much: percent(tune), what: yet ? t('kite.praise.tuneYet') : before === null ? t('kite.praise.tune') : t('kite.praise.tuneUp', { before: percent(before) }) },
    before === null && !yet && tellsRight({ rings, right }) ? { key: 'right', much: formatNumber(right), what: t('kite.praise.onNote') } : longest === null || before !== null || yet ? null : { key: 'longest', much: t('kite.praise.seconds', { seconds: formatNumber(longest, { minimumFractionDigits: 1 }) }), what: t('kite.praise.longest') },
].filter(Boolean);

/** All of it at once, for who can't see it: "Great job! 2 of 3 stars: 16 of 24 rings, 56% in tune and 1.4 s longest note." */
export const saidOf = (praise) => (praise.unheard ? `${t(praise.line)}. ${t(QUIET_HELPS)}` : t('kite.praise.said', { line: t(praise.line), stars: t('kite.praise.stars', { count: praise.won }), told: formatList([...toldIn({ ...praise, right: 0 }).map(({ much, what }) => `${much} ${what}`), ...(praise.right ? [t('kite.praise.right', { count: praise.right })] : [])]) }));

/** The words under the stars: the line of praise, which comes as the last star is painted, the song (`sang`), and what's known of the flight. */
export const FlightPraise = {
    components: { Icon },
    props: {
        praise: { type: Object, required: true }, // { won, line, stars, rings, right, tune, before, yet, longest, unheard }
        painted: { type: Boolean, required: true },
        best: { type: Boolean, default: false },
        sang: { type: String, required: true },
        low: { type: Boolean, default: false }, // a small phone, or one on its side
        flat: { type: Boolean, default: false }, // on its side: all of it on one row
        wide: { type: Boolean, default: false }, // a computer's card, or a tablet's
        mic: { type: String, default: null }, // the one nobody was heard by
        otherMics: { type: Boolean, default: false },
    },
    emits: ['mic'],
    computed: {
        told() {
            return toldIn(this.flat && this.best ? { ...this.praise, before: null, yet: false } : this.praise); // a new best has that room there
        },
        /** The rings' number with a place of its own, as wide as it will ever be, so it can be counted up in it and nothing round it moves. */
        round() {
            return roundNumber((stars) => t('kite.praise.of', { stars, rings: this.praise.rings }), this.praise.stars);
        },
    },
    setup: () => ({ t, helps: QUIET_HELPS }),
    template: `
        <div data-late>
            <p id="kite-end" class="fly-title" :style="{ fontSize: wide ? '2.875rem' : low ? '1.625rem' : 'min(2.125rem, 8.4vw)', lineHeight: 1.05, opacity: painted ? 1 : 0, transition: 'opacity 0.3s ease' }" data-kite-praise>{{ t(praise.line) }}</p>
            <p class="fly-name" :style="{ marginTop: wide ? '4px' : '2px', fontSize: wide ? '1.5rem' : low ? '1.0625rem' : '1.25rem' }" data-kite-sang>{{ sang }}</p>
        </div>
        <p v-if="praise.unheard" class="fly-text" data-late data-kite-unheard>{{ t(helps) }}</p>
        <p v-if="praise.unheard && mic" class="fly-small flex items-center justify-center gap-1.5" data-late data-kite-unheard-mic><Icon name="mic" :size="17" class="shrink-0" /><span class="min-w-0 truncate"><span class="sr-only">{{ t('kite.sound.micIs') }} </span><span translate="no">{{ mic }}</span></span><button v-if="otherMics" type="button" class="fly-link shrink-0" data-kite-mic-change @click="$emit('mic')">{{ t('capture.change') }}</button></p>
        <dl v-if="!praise.unheard" class="fly-told" :class="{ 'is-wide': wide, 'is-low': low }" data-kite-told-of>
            <div v-for="one in told" :key="one.key" :data-told="one.key" :data-late="one.key === 'rings' ? null : ''">
                <dt>{{ one.what }}<span v-if="one.key === 'rings' && best" class="fly-new-best" data-kite-new-best><Icon name="starFilled" :size="14" />{{ t('kite.end.newBest') }}</span></dt>
                <dd v-if="one.key === 'rings'" data-kite-result>{{ round.before }}<span class="fly-tally" :data-most="round.most"><span data-tally>{{ round.most }}</span></span>{{ round.after }}</dd>
                <dd v-else>{{ one.much }}</dd>
            </div>
        </dl>`,
};

let ready = false;
/**
 * The end card's stars and words made once, out of sight, before the first flight: what the first of a kind takes (its template, how a list is said, the brushes)
 * is done while nothing moves, not among the fireworks. `turn()`: the page let in between two.
 */
export async function readyEnd(turn) {
    if (ready) return;
    ready = true;
    const praise = { won: 1, line: 'kite.praise.one1', stars: 1, rings: 2, right: 1, tune: 50, longest: 1.5 };
    for (const [part, props] of [[FlightStars, { won: 1 }], [FlightPraise, { praise, painted: true, sang: '' }]]) {
        await turn();
        try {
            const app = createApp(part, props);
            app.mount(document.createElement('div'));
            app.unmount();
        } catch (error) {
            console.info('The end card is made as it comes', error?.message ?? error);
        }
    }
    saidOf(praise);
}

/** A badge the flight earned, on its end card under the numbers: one with its name, several as a count (all of them are on Your voice). Never over the picture. */
export const FlightEarned = {
    components: { BadgeGem },
    props: { ids: { type: Array, required: true } },
    setup: () => ({ badgeWords, t }),
    computed: {
        badges() {
            return this.ids.map((id) => BADGES.find((badge) => badge.id === id)).filter(Boolean);
        },
        names() {
            return this.badges.map((badge) => t(badge.name));
        },
    },
    template: `
        <p v-if="badges.length" class="fly-badge" role="status" data-kite-badge><BadgeGem :badge="badges[0]" :size="24" /><span v-if="badges.length === 1">{{ badgeWords(names) }}</span><template v-else><span aria-hidden="true">{{ t('badges.newCount', { count: badges.length }) }}</span><span class="sr-only">{{ badgeWords(names) }}</span></template></p>`,
};
