// Your voice (docs/vocal-coaching-plan.md, "Your voice"; Hillel's 63.png): your range big, with Hear
// it and Measure again; a keyboard with your range shaded (tap a key to hear it) and how much of each
// part's usual range you can sing; the four numbers (lowest, highest, most comfortable, span) and a
// part to find; your badges by kind, the ones still to earn with how far there is to go; with Plus,
// your history (on pitch over time, the way you tend to lean, recent highlights; without Plus a
// sample shows what it would be, not a lock wall); and your week.

import { api } from '../api.js';
import { listTemplates } from '../templates.js';
import { midiName } from '../dsp.js';
import { formatDate, t, tk } from '../i18n.js';
import { spanWords } from '../results.js';
import { goBack, navigate } from '../router.js';
import { VOICE_TYPES, voiceType } from '../course.js';
import { hearNotes } from '../creator-audio.js';
import { RangeDialog } from '../components/dialogs.js';
import { account } from '../stores/account.js';
import { learning, loadLearning, setRange } from '../stores/learning.js';
import { Modal } from '../components/ui.js';
import { CourseStats } from '../components/home.js';
import { AppScreen } from '../components/page.js';
import { SingingTestCard, lastTest } from '../components/singing-test-card.js';
import { singingTestOn } from '../singing-test/store.js';
import { LoadingBlock } from '../components/screen-loading.js';
import { Icon, Logo } from '../components/icon.js';
import { PartBadge } from '../components/painted.js';
import { rewards } from '../stores/appearance.js';
import { BadgesCard } from '../components/badges.js';
import { change, rangeChange, rolling } from '../progress-measures.js';
import { inFirstWeek } from '../components/voice-care.js';
import { count } from '../usage.js';

const LOW = 36; // C2
const HIGH = 84; // C6
const BLACK = new Set([1, 3, 6, 8, 10]);
const SUITS = { soprano: tk('voice.suits.soprano'), alto: tk('voice.suits.alto'), tenor: tk('voice.suits.tenor'), bass: tk('voice.suits.bass') };
const FIND = { soprano: tk('voice.findSongs.soprano'), alto: tk('voice.findSongs.alto'), tenor: tk('voice.findSongs.tenor'), bass: tk('voice.findSongs.bass') };
const PARTS = ['soprano', 'alto', 'tenor', 'bass'];
const PART_WORDS = { soprano: tk('parts.soprano'), alto: tk('parts.alto'), tenor: tk('parts.tenor'), bass: tk('parts.bass') };
// What the history looks like, for a guest (an account has its own, free): plainly marked as a sample.
const SAMPLE = [52, 58, 55, 63, 61, 67, 70, 66, 72, 75, 74, 79, 81, 78, 84].map((pitchPercent, i) => ({ id: `sample-${i}`, recordedAt: null, summary: { pitchPercent, tendency: -9 + i * 0.4 } })).reverse(); // newest first, as a singer's own come

/**
 * Your range on a keyboard: the keys you sing lit, your comfortable note marked. A keyboard looks
 * like one in every theme (ivory and near-black keys, as the voices keep their colours); on a
 * phone it scrolls sideways rather than squeeze four octaves into the width.
 */
const IVORY = '#f4efe6';
const EBONY = '#3a2b28';
// Your range is tinted in the red of your voice's line, your note is gold (Hillel's learning screens, 2026-12-24): a piano is a piano in every theme.
const KEY_LIT = '#f3c6b9';
const KEY_LIT_BLACK = '#a8361f';
const GOLD = '#e9a93b';
/**
 * Your voice's Change it (Hillel, 2026-10-28): a voice type, or your lowest and highest notes set a
 * semitone at a time (with Hear it). Saved as your range, "chosen by you", used everywhere from then on.
 */
const ChangeRange = {
    components: { Modal, Icon },
    props: { range: { type: Object, default: null } },
    emits: ['close', 'save'],
    setup: () => ({ PARTS, PART_WORDS, VOICE_TYPES, name: midiName }),
    data() {
        const r = this.range ?? VOICE_TYPES.alto;
        return { low: r.low, high: r.high };
    },
    template: `
        <Modal :title="t('voice.change.title')" :subtitle="t('voice.change.hint')" wide @close="$emit('close')">
            <div class="space-y-5" data-change-range>
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" :aria-label="t('voice.change.types')">
                    <button v-for="part in PARTS" :key="part" type="button" role="radio" :aria-checked="low === VOICE_TYPES[part].low && high === VOICE_TYPES[part].high ? 'true' : 'false'"
                        class="radio-card flex-col gap-0 p-3" @click="pick(part)">
                        <span class="block font-semibold text-cream">{{ t(PART_WORDS[part]) }}</span>
                        <span class="block text-xs tabular-nums text-muted" translate="no">{{ t('voice.rangeBig', { low: name(VOICE_TYPES[part].low), high: name(VOICE_TYPES[part].high) }) }}</span>
                    </button>
                </div>
                <div class="grid gap-3 sm:grid-cols-2">
                    <div v-for="end in ['low', 'high']" :key="end" class="card flex items-center justify-between gap-2 p-3">
                        <span class="text-sm text-muted">{{ end === 'low' ? t('voice.lowest') : t('voice.highest') }}</span>
                        <span class="flex items-center gap-1">
                            <button type="button" class="btn-ghost btn-sm" :aria-label="t('voice.change.lower', { end: end === 'low' ? t('voice.lowest') : t('voice.highest') })" :disabled="!can(end, -1)" @click="step(end, -1)"><Icon name="minus" :size="16" /></button>
                            <span class="w-12 text-center text-xl font-bold tabular-nums text-cream" translate="no" :data-range-end="end">{{ name(end === 'low' ? low : high) }}</span>
                            <button type="button" class="btn-ghost btn-sm" :aria-label="t('voice.change.higher', { end: end === 'low' ? t('voice.lowest') : t('voice.highest') })" :disabled="!can(end, 1)" @click="step(end, 1)"><Icon name="plus" :size="16" /></button>
                        </span>
                    </div>
                </div>
                <div class="flex flex-wrap justify-between gap-2">
                    <button type="button" class="btn-secondary" @click="hearIt"><Icon name="play" :size="16" /> {{ t('voice.hearIt') }}</button>
                    <button type="button" class="btn-primary" @click="$emit('save', { low, high })">{{ t('voice.change.save') }}</button>
                </div>
            </div>
        </Modal>`,
    methods: {
        pick(part) {
            this.low = VOICE_TYPES[part].low;
            this.high = VOICE_TYPES[part].high;
        },
        /** A range stays a fifth or more wide (else it's not enough to fit parts to), within C2 to C6. */
        can(end, by) {
            const low = end === 'low' ? this.low + by : this.low;
            const high = end === 'high' ? this.high + by : this.high;
            return low >= 36 && high <= 84 && high - low >= 7;
        },
        step(end, by) {
            if (!this.can(end, by)) return;
            this[end] += by;
            hearNotes([{ beat: 0, length: 0.9, pitch: this[end] }], { tempo: 90 });
        },
        hearIt() {
            hearNotes([{ beat: 0, length: 0.9, pitch: this.low }, { beat: 1, length: 0.9, pitch: this.high }], { tempo: 80 });
        },
    },
};

const RangeKeyboard = {
    components: { Icon, PartBadge },
    setup: () => ({ IVORY, EBONY, KEY_LIT, KEY_LIT_BLACK, GOLD, PARTS, PART_WORDS, VOICE_TYPES }),
    props: { range: { type: Object, default: null }, home: { type: Number, default: null }, type: { type: String, default: null } },
    emits: ['key'],
    template: `
        <div ref="scroller" class="overflow-x-auto [scrollbar-width:thin]" data-scrolls-sideways>
            <div class="min-w-[30rem] space-y-2.5">
                <!-- The side columns hold the parts' names and percents under it: with no range there are none, so the keys
                     take the width (the finish-line audit: an empty third at the left). -->
                <div :class="range ? 'pa-keys grid gap-3' : 'pa-keys-only'">
                <span v-if="range" class="pa-keys-side sticky start-0 z-10 bg-panel" aria-hidden="true"></span>
                <div class="relative" :class="homeX !== null ? 'pt-[30px]' : ''">
                <span v-if="homeX !== null" class="pa-key-star" :style="{ insetInlineStart: (homeX / width) * 100 + '%' }" aria-hidden="true" translate="no"><Icon name="starFilled" :size="13" />{{ name(home) }}</span>
                <svg :viewBox="'0 0 ' + width + ' 94'" class="block w-full" role="img" :aria-label="label">
                    <rect v-for="key in whites" :key="'w' + key.midi" :x="key.x" y="0" width="13" height="92" rx="2.5" class="cursor-pointer" :style="{ fill: key.midi === home ? GOLD : lit(key.midi) ? KEY_LIT : IVORY }" @click="$emit('key', key.midi)" />
                    <rect v-for="key in blacks" :key="'b' + key.midi" :x="key.x" y="0" width="9" height="56" rx="1.5" class="cursor-pointer" :style="{ fill: key.midi === home ? GOLD : lit(key.midi) ? KEY_LIT_BLACK : EBONY }" @click="$emit('key', key.midi)" />
                </svg>
                <span class="relative mt-1 block h-4 text-xs font-semibold text-muted" aria-hidden="true" translate="no"><span v-for="key in whites.filter((k) => k.midi % 12 === 0)" :key="'c' + key.midi" class="pa-key-name" :style="{ insetInlineStart: (key.x / width) * 100 + '%' }">{{ key.midi === 60 ? t('capture.keys.middleCLabel') : name(key.midi) }}</span></span>
                </div>
                <span v-if="range" aria-hidden="true"></span>
                </div>
                <!-- Each part's usual range (outlined) and the part of it you can sing (filled), on the keyboard's scale. -->
                <ul v-if="range" class="space-y-2">
                    <li v-for="part in PARTS" :key="part" class="pa-keys grid items-center gap-3" :data-part-voice="part" :data-best="part === type ? '' : null">
                        <span class="pa-keys-part sticky start-0 z-10 bg-panel"><PartBadge :part="part" /><span>{{ t(PART_WORDS[part]) }}</span></span>
                        <span class="relative block h-3.5 rounded-full bg-raised">
                            <span class="absolute inset-y-0 rounded-full border-2" :style="{ insetInlineStart: x(VOICE_TYPES[part].low) + '%', width: (x(VOICE_TYPES[part].high) - x(VOICE_TYPES[part].low)) + '%', borderColor: 'var(--v)' }"></span>
                            <span v-if="fit(part).have" class="absolute inset-y-0 rounded-full" :style="{ insetInlineStart: x(fit(part).low) + '%', width: (x(fit(part).high) - x(fit(part).low)) + '%', background: 'var(--v)' }"></span>
                        </span>
                        <span class="flex items-center justify-end gap-1 tabular-nums text-cream" :class="part === type ? 'font-extrabold' : 'font-semibold'"><Icon v-if="part === type" name="starFilled" :size="15" class="pa-star" />{{ fit(part).percent }}%</span>
                    </li>
                </ul>
            </div>
        </div>`,
    computed: {
        whites() {
            const keys = [];
            let x = 0;
            for (let midi = LOW; midi <= HIGH; midi++) {
                if (BLACK.has(midi % 12)) continue;
                keys.push({ midi, x });
                x += 14;
            }
            return keys;
        },
        blacks() {
            return this.whites.filter((k) => BLACK.has((k.midi + 1) % 12) && k.midi + 1 <= HIGH).map((k) => ({ midi: k.midi + 1, x: k.x + 9.5 }));
        },
        width() {
            return this.whites.length * 14;
        },
        homeX() {
            if (this.home === null) return null;
            const key = this.whites.find((k) => k.midi === this.home) ?? this.blacks.find((k) => k.midi === this.home);
            return key ? key.x + (BLACK.has(this.home % 12) ? 4.5 : 6.5) : null;
        },
        label() {
            return this.range ? t('voice.rangeLabel', { low: midiName(this.range.low), high: midiName(this.range.high) }) : t('voice.noRange');
        },
    },
    watch: {
        range() {
            this.$nextTick(() => this.toRange());
        },
    },
    mounted() {
        this.toRange();
    },
    methods: {
        lit(midi) {
            return !!this.range && midi >= this.range.low && midi <= this.range.high;
        },
        name: (midi) => midiName(midi),
        /** A note's place on the keyboard, as a percent of its width (a key's middle). */
        x(midi) {
            const m = Math.max(LOW, Math.min(HIGH, midi));
            const white = this.whites.find((k) => k.midi === m);
            const left = white ? white.x + 6.5 : (this.whites.find((k) => k.midi === m - 1)?.x ?? 0) + 14;
            return (left / this.width) * 100;
        },
        /** How much of a part's usual range is inside yours. */
        fit(part) {
            const r = VOICE_TYPES[part];
            const low = Math.max(r.low, this.range.low);
            const high = Math.min(r.high, this.range.high);
            const have = high > low;
            return { have, low, high, percent: have ? Math.round(((high - low) / (r.high - r.low)) * 100) : 0 };
        },
        /** On a phone the keyboard scrolls: it opens on your range, or with none yet on your note or middle C, and always from a whole C with its name. */
        toRange() {
            const box = this.$refs.scroller;
            if (!box || box.scrollWidth <= box.clientWidth) return;
            const centre = this.range ? (this.x(this.range.low) + this.x(this.range.high)) / 2 : this.x(this.home ?? 60);
            const keys = box.querySelector('svg[role=img]').getBoundingClientRect();
            const names = keys.left + box.scrollLeft - box.getBoundingClientRect().left; // the parts' names stay put over the keys' left
            const left = (centre / 100) * keys.width - (box.clientWidth - names) / 2;
            const flag = this.homeX === null ? Infinity : (this.homeX / this.width) * keys.width - 36; // your note's flag is read whole, not half under the names
            const at = (percent) => (percent / 100) * keys.width;
            const starts = this.whites.filter((k) => k.midi % 12 === 0).map((k) => (k.x / this.width) * keys.width).filter((px) => px === 0 || (px <= flag && px <= box.scrollWidth - box.clientWidth));
            const whole = this.range ? starts.filter((px) => px <= at(this.x(this.range.low)) && px + box.clientWidth - names >= at(this.x(this.range.high))) : [];
            box.scrollLeft = (whole.length ? whole : starts).reduce((best, px) => (Math.abs(px - left) < Math.abs(best - left) ? px : best));
        },
    },
};

/**
 * Your range over time (Brief F; progress.rangeHistory): a band from each day's lowest note to its highest, oldest to
 * newest, the notes named at the left and the first and last dates under it. Shown with two ranges or more.
 */
const WIDE = '(min-width: 768px)'; // a wide card draws a wider band, so it fills the card and its notes stay readable
const RangeBand = {
    props: { history: { type: Array, required: true } },
    data: () => ({ wide: matchMedia(WIDE).matches }),
    setup: () => ({ midiName }),
    template: `
        <section class="card space-y-3 p-6" aria-labelledby="range-band-heading" data-range-band>
            <h2 id="range-band-heading" class="text-lg font-bold text-cream">{{ t('voice.rangeOverTime') }}</h2>
            <p v-if="widened" class="text-sm text-cream" data-range-change>{{ widened }}</p>
            <svg :viewBox="'0 0 ' + box.width + ' 116'" class="block w-full" role="img" :aria-label="label">
                <g v-for="m in marks" :key="m">
                    <line :x1="box.left" :x2="box.right" :y1="yOf(m)" :y2="yOf(m)" class="stroke-line" stroke-width="0.5" />
                    <text :x="box.left - 6" :y="yOf(m) + 3" text-anchor="end" class="fill-muted text-[9px]" aria-hidden="true" translate="no">{{ midiName(m) }}</text>
                </g>
                <polygon :points="shape" class="fill-part-2" opacity="0.18" />
                <polyline :points="edge('high')" fill="none" class="stroke-part-2" stroke-width="2" stroke-linejoin="round" />
                <polyline :points="edge('low')" fill="none" class="stroke-part-2" stroke-width="2" stroke-linejoin="round" />
                <text :x="box.left" y="112" class="fill-muted text-[9px]" aria-hidden="true">{{ dateOf(history[0]) }}</text>
                <text :x="box.right" y="112" text-anchor="end" class="fill-muted text-[9px]" aria-hidden="true">{{ dateOf(history.at(-1)) }}</text>
            </svg>
        </section>`,
    mounted() {
        this.media = matchMedia(WIDE);
        this.onMedia = () => (this.wide = this.media.matches);
        this.media.addEventListener('change', this.onMedia);
    },
    unmounted() {
        this.media?.removeEventListener('change', this.onMedia);
    },
    computed: {
        box() {
            const width = this.wide ? 640 : 320;
            return { width, left: 34, right: width - 4, top: 8, bottom: 96 };
        },
        lowest() {
            return Math.min(...this.history.map((r) => r.low)) - 2;
        },
        highest() {
            return Math.max(...this.history.map((r) => r.high)) + 2;
        },
        /** Every C and G in view, for the scale. */
        marks() {
            const out = [];
            for (let m = Math.ceil(this.lowest); m <= this.highest; m++) if (m % 12 === 0 || m % 12 === 7) out.push(m);
            return out;
        },
        shape() {
            return [...this.history.map((r, i) => this.at(i, r.high)), ...[...this.history].reverse().map((r, j) => this.at(this.history.length - 1 - j, r.low))].join(' ');
        },
        /** "Up a whole step at the top since Nov 19": a widening of a whole step or more at an end (progress-measures.js). */
        widened() {
            const change = rangeChange(this.history);
            if (!change) return '';
            const date = this.dateOf({ date: change.since });
            const by = (n) => (n === 2 ? t('voice.rangeChange.wholeStep') : t('voice.rangeChange.halfSteps', { count: n }));
            if (change.top && change.bottom) return t('voice.rangeChange.widerBoth', { top: by(change.top), bottom: by(change.bottom), date });
            return change.top ? t('voice.rangeChange.upTop', { by: by(change.top), date }) : t('voice.rangeChange.downBottom', { by: by(change.bottom), date });
        },
        label() {
            const first = this.history[0];
            const last = this.history.at(-1);
            return t('voice.rangeOverTimeLabel', { from: t('voice.rangeSpan', { low: midiName(first.low), high: midiName(first.high) }), to: t('voice.rangeSpan', { low: midiName(last.low), high: midiName(last.high) }) });
        },
    },
    methods: {
        x(i) {
            const n = this.history.length;
            return this.box.left + 3 + (n > 1 ? (i / (n - 1)) * (this.box.right - this.box.left - 6) : 0);
        },
        yOf(midi) {
            return this.box.bottom - ((midi - this.lowest) / (this.highest - this.lowest)) * (this.box.bottom - this.box.top);
        },
        at(i, midi) {
            return `${this.x(i).toFixed(1)},${this.yOf(midi).toFixed(1)}`;
        },
        edge(side) {
            return this.history.map((r, i) => this.at(i, r[side])).join(' ');
        },
        dateOf: (entry) => formatDate(`${entry.date}T12:00:00`, { month: 'short', day: 'numeric' }),
    },
};

/**
 * On pitch over time: the percents oldest to newest, on a scale marked at the left: from 60% where every score is over
 * that, else from the ten below the lowest, so a climb is seen (Hillel's designs, 2026-12-25). The first and latest take are named, with the first and
 * last dates under it (the finish-line audit: a lone line with no scale read as nothing). Made honest (Brief F): the
 * line is the rolling average of the last 5 takes, each take a faint dot behind it, and a change is said in words only
 * when it's large and well counted (js/progress-measures.js change).
 */
const PLOT = { left: 40, right: 316, top: 16, bottom: 92 }; // in the 320 by 116 drawing
const HistoryChart = {
    props: { scores: { type: Array, required: true }, sample: Boolean },
    setup: () => ({ PLOT }),
    template: `
        <svg viewBox="0 0 320 116" class="block w-full" :class="sample ? 'opacity-60' : ''" role="img" :aria-label="label" data-history-chart>
            <g v-for="y in [floor, (floor + 100) / 2, 100]" :key="y">
                <line :x1="PLOT.left" :x2="PLOT.right" :y1="yOf(y)" :y2="yOf(y)" class="stroke-line" stroke-width="0.5" />
                <text :x="PLOT.left - 6" :y="yOf(y) + 3" text-anchor="end" class="fill-muted tabular-nums" aria-hidden="true">{{ y }}%</text>
            </g>
            <circle v-for="(p, i) in dots" :key="i" :cx="p.x" :cy="p.y" :r="i ? 2.2 : 3.6" class="pa-trail-dot" :data-first="i ? null : ''" data-history-dot />
            <polyline v-if="ordered.length > 1" :points="points" fill="none" class="pa-trail pa-trail-chart" data-history-line />
            <!-- Your singing is one red line that ends in a round dot, as in Sing. -->
            <circle v-if="dots.length > 1" :cx="line.at(-1).x" :cy="line.at(-1).y" r="5" class="pa-chart-dot" aria-hidden="true" data-history-latest />
            <g v-for="tag in tags" :key="tag.x" class="pa-chart-tag" aria-hidden="true"><rect :x="tag.x - 17" :y="tag.y - 8" width="34" height="16" rx="8" /><text :x="tag.x" :y="tag.y" text-anchor="middle" dominant-baseline="central">{{ tag.percent }}%</text></g>
            <template v-if="ordered.length">
                <text :x="PLOT.left" y="112" class="fill-muted" aria-hidden="true">{{ dateOf(ordered[0]) }}</text>
                <text v-if="ordered.length > 1" :x="PLOT.right" y="112" text-anchor="end" class="fill-muted" aria-hidden="true">{{ dateOf(ordered.at(-1)) }}</text>
            </template>
        </svg>`,
    computed: {
        ordered() {
            return [...this.scores].reverse().filter((s) => s.summary?.pitchPercent !== null && s.summary?.pitchPercent !== undefined);
        },
        floor() {
            const lowest = Math.min(100, ...this.ordered.map((s) => s.summary.pitchPercent));
            return lowest >= 60 ? 60 : Math.max(0, Math.floor((lowest - 10) / 10) * 10);
        },
        /** The first take's percent and the latest's, over their dots: under them near the top, or where the line's end is over it. */
        tags() {
            const ends = this.dots.length > 1 ? [this.dots[0], this.dots.at(-1)] : this.dots;
            const under = (p, i) => p.y <= PLOT.top + 14 || (i > 0 && this.line.at(-1).y < p.y - 2 && p.y < PLOT.bottom - 24);
            return ends.map((p, i) => ({ x: Math.min(PLOT.right - 17, Math.max(PLOT.left + 14, p.x)), y: under(p, i) ? Math.max(p.y, i ? this.line.at(-1).y : p.y) + 17 : Math.min(p.y, i ? this.line.at(-1).y : p.y) - 15, percent: (i ? this.ordered.at(-1) : this.ordered[0]).summary.pitchPercent }));
        },
        dots() {
            const n = this.ordered.length;
            const span = PLOT.right - PLOT.left - 6;
            return this.ordered.map((s, i) => ({ x: PLOT.left + 3 + (n > 1 ? (i / (n - 1)) * span : span / 2), y: this.yOf(s.summary.pitchPercent) }));
        },
        /** The line itself: the average of the takes around each. */
        line() {
            const average = rolling(this.ordered.map((s) => s.summary.pitchPercent));
            return this.dots.map((p, i) => ({ x: p.x, y: this.yOf(average[i]) }));
        },
        points() {
            return this.line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        },
        label() {
            const list = this.ordered;
            if (!list.length) return t('voice.history.none');
            return t('voice.history.label', { first: list[0].summary.pitchPercent, last: list.at(-1).summary.pitchPercent, count: list.length });
        },
    },
    methods: {
        yOf(percent) {
            return PLOT.bottom - ((percent - this.floor) / (100 - this.floor)) * (PLOT.bottom - PLOT.top);
        },
        dateOf: (score) => (score.recordedAt ? formatDate(score.recordedAt, { month: 'short', day: 'numeric' }) : ''),
    },
};

export const VoiceView = {
    components: { AppScreen, BadgesCard, CourseStats, ChangeRange, Icon, LoadingBlock, Logo, RangeDialog, RangeKeyboard, HistoryChart, RangeBand, SingingTestCard },
    data: () => ({ history: null, failed: false, titles: {}, measuring: false, changing: false }),
    setup: () => ({ learning, account, navigate, goBack, SUITS, FIND, SAMPLE, formatDate, rewards }),
    template: `
        <AppScreen :title="t('voice.title')" back="/learn" measure="" content-class="gap-6 pt-4 md:gap-8" data-ui="screen" class="bg-ink" data-voice-page>
                <!-- The singing test is found from the top of the page, with its last result (it left Home, 2026-12-25); on a phone its
                     card comes before the history instead. -->
                <template #aside><button v-if="testOn" type="button" class="hidden h-11 shrink-0 items-center gap-2 rounded-full glass-bubble px-4 text-sm font-semibold text-cream hover:bg-raised min-[900px]:flex" data-voice-test-jump @click="toTest">{{ t('home.voice.test') }}<span v-if="testLast" class="font-normal text-muted">{{ testLast }}</span></button></template>
                <!-- Progress you can see (Brief F): a beginner (week one) sees the singing line first; the range, the badges and the
                     course's numbers wait under one fold. Everyone else sees the page as it was. -->
                <component :is="beginner ? 'details' : 'div'" :class="beginner ? 'group order-last rounded-2xl border border-line [&[open]]:space-y-6 [&[open]]:px-4 [&[open]]:pb-4' : 'contents'" data-all-measures @toggle="measuresToggled">
                <summary v-if="beginner" class="tap-44 flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 group-open:px-0 font-semibold text-cream [&::-webkit-details-marker]:hidden">{{ t('voice.allMeasures') }}<Icon name="chevron" :size="18" class="text-muted transition-transform group-open:rotate-180" /></summary>
                <!-- From 900 px (Hillel's width design): the keyboard at left; your range, its line and the ways to change it at
                     right, the four numbers under them. A phone keeps this order: range, keyboard, numbers. -->
                <section class="app-split space-y-4 min-[900px]:gap-y-4 min-[900px]:space-y-0" aria-labelledby="range-heading" data-voice-range>
                    <div class="flex flex-wrap items-end justify-between gap-4 min-[900px]:col-start-2 min-[900px]:row-start-1 min-[900px]:flex-col min-[900px]:items-start min-[900px]:justify-start">
                        <div class="min-w-0 max-w-xl">
                            <p id="range-heading" class="t-section" data-ui="eyebrow">{{ t('voice.range') }}</p>
                            <p v-if="range" class="pa-range" translate="no">{{ name(range.low) }} <span class="pa-red">{{ t('voice.rangeTo') }}</span> {{ name(range.high) }}</p>
                            <p v-if="range && rangeFrom" class="mt-1 text-sm text-muted" data-range-source>{{ rangeFrom }}</p>
                            <p v-if="type" class="mt-2 text-muted">{{ t(SUITS[type]) }} {{ t('voice.suitsNote') }}</p>
                            <p v-else-if="!range" class="mt-2 text-muted">{{ t('voice.noRangeHint') }}</p>
                        </div>
                        <div class="flex flex-wrap gap-2">
                            <button v-if="range" type="button" class="btn-secondary" @click="hearRange"><Icon name="play" :size="16" /> {{ t('voice.hearIt') }}</button>
                            <button type="button" class="btn-secondary" @click="measuring = true">{{ range ? t('voice.measureAgain') : t('voice.measure') }}</button>
                            <button type="button" class="btn-secondary" @click="changing = true">{{ range ? t('voice.change.open') : t('voice.change.choose') }}</button>
                        </div>
                    </div>
                    <div class="card space-y-3 p-4 md:p-5 min-[900px]:col-start-1 min-[900px]:row-span-3 min-[900px]:row-start-1" data-voice-keys>
                        <RangeKeyboard :range="range" :home="learning.progress.home" :type="type" @key="hear" />
                        <p class="text-xs text-muted">{{ range ? t('voice.keyboardNote') : t('voice.keyboardTap') }}</p>
                    </div>
                    <dl v-if="range" class="pa-facts" data-voice-facts>
                        <div v-for="tile in tiles" :key="tile.label">
                            <dt>{{ tile.label }}</dt>
                            <dd :class="tile.words ? 'pa-facts-words' : ''"><span v-if="tile.home" class="pa-ring-gold" aria-hidden="true"></span>{{ tile.value }}</dd>
                        </div>
                    </dl>
                    <button v-if="type" type="button" class="btn-primary btn-lg self-start min-[900px]:col-start-2 min-[900px]:justify-self-start" @click="navigate('/')">{{ t(FIND[type]) }} <Icon name="arrow" :size="16" /></button>
                </section>

                <RangeBand v-if="rangeHistory.length >= 2" :history="rangeHistory" />
                <section v-if="beginner" class="card p-6" aria-labelledby="progress-heading-all">
                    <h2 id="progress-heading-all" class="mb-4 text-lg font-bold text-cream">{{ t('voice.progress') }}</h2>
                    <CourseStats editable />
                </section>
                <BadgesCard v-if="beginner && rewards()" />
                </component>

                <!-- Your history and Your progress side by side from 900 px. -->
                <div class="flex flex-col gap-6 md:gap-8 min-[900px]:grid min-[900px]:grid-cols-2 min-[900px]:items-start min-[900px]:gap-6" data-voice-pair>
                <div class="flex flex-col gap-6 md:gap-8 min-[900px]:gap-6">
                <section class="card space-y-4 p-6" aria-labelledby="history-heading">
                    <h2 id="history-heading" class="text-lg font-bold text-cream">{{ t('voice.history.title') }}</h2>
                    <!-- Free with an account (Hillel, 2026-11-07: "it's free to learn to sing and become a better singer"). -->
                    <template v-if="signedIn && history">
                        <p v-if="!history.length" class="text-sm text-muted">{{ t('voice.history.empty') }}</p>
                        <template v-else>
                            <HistoryChart :scores="history" />
                            <p v-if="pitchChange" class="text-sm text-cream" data-pitch-change :data-dir="pitchChange.dir">{{ pitchChange.dir === 'up' ? t('voice.history.changeUp', { from: pitchChange.from, to: pitchChange.to }) : t('voice.history.changeDown', { from: pitchChange.from, to: pitchChange.to }) }}</p>
                            <p v-if="lean" class="text-sm text-cream">{{ lean }}</p>
                            <h3 class="font-bold text-cream">{{ t('voice.history.highlights') }}</h3>
                            <ul class="pa-highlights">
                                <li v-for="s in highlights" :key="s.id"><Icon name="starFilled" :size="17" class="pa-star" /><span>{{ t('voice.history.highlight', { percent: s.summary.pitchPercent, what: what(s), date: formatDate(s.recordedAt) }) }}</span></li>
                            </ul>
                        </template>
                    </template>
                    <LoadingBlock v-else-if="signedIn && failed" failed :line="failed === 'offline' ? t('common.offline') : t('voice.history.notLoaded')" @retry="loadHistory" />
                    <!-- Loading until the account is known too: a signed-in singer never sees the signed-out sample first. -->
                    <p v-else-if="signedIn || !account.loaded" class="text-sm text-muted" role="status">{{ t('settings.loading') }}</p>
                    <template v-else>
                        <p class="text-sm text-muted">{{ t('voice.history.sample') }}</p>
                        <HistoryChart :scores="SAMPLE" sample />
                        <p class="text-sm text-cream">{{ t('voice.history.withAccount') }} <a href="/signin?mode=signup&for=progress&next=/voice" class="link" @click.prevent="navigate('/signin?mode=signup&for=progress&next=/voice')">{{ t('wrap.makeAccount') }}</a></p>
                    </template>
                </section>
                <!-- The singing test (docs/singing-test-v1.md): take it, the latest result, its history; after the first week. -->
                <SingingTestCard />
                </div>

                <div v-if="!beginner" class="flex flex-col gap-6 md:gap-8 min-[900px]:gap-6">
                    <section class="card p-6" aria-labelledby="progress-heading">
                        <h2 id="progress-heading" class="mb-4 text-lg font-bold text-cream">{{ t('voice.progress') }}</h2>
                        <CourseStats editable />
                    </section>
                    <BadgesCard v-if="rewards()" />
                </div>
                </div>
            <RangeDialog v-if="measuring" :template="{ key: 'C', parts: [] }" :parts="[]" @close="measuring = false" />
            <ChangeRange v-if="changing" :range="range" @close="changing = false" @save="changeRange" />
        </AppScreen>`,
    computed: {
        testOn: () => singingTestOn(),
        testLast: () => lastTest(),
        range: () => learning.progress.range,
        /** A beginner (the first week): the singing line first, the rest under All your measures. */
        beginner: () => inFirstWeek(),
        rangeHistory: () => learning.progress.rangeHistory ?? [],
        /** Where the range came from: "Measured on 28 Oct" (sung), or "Chosen by you" (set here, or a part picked). */
        rangeFrom() {
            const { rangeSource: source, rangeAt: at } = learning.progress;
            if (source === 'chosen' || source === 'picked') return t('voice.chosenByYou');
            return at ? t('voice.measuredOn', { date: formatDate(at) }) : '';
        },
        type: () => voiceType(learning.progress.range),
        tiles() {
            const r = this.range;
            return [
                { label: t('voice.lowest'), value: midiName(r.low) },
                { label: t('voice.highest'), value: midiName(r.high) },
                { label: t('voice.comfortable'), value: learning.progress.home !== null && learning.progress.home !== undefined ? midiName(learning.progress.home) : t('voice.notYetShort'), home: learning.progress.home != null, words: learning.progress.home == null },
                { label: t('voice.span'), value: spanWords(r.high - r.low), words: true }, // plain words, never "semitones" (the UX review)
            ];
        },
        signedIn: () => !!account.me,
        /** The way you lean, from the recent takes: said only past 5 cents. */
        /** "Up from 61% to 74% across your takes": only for a change that's large and well counted. */
        pitchChange() {
            const values = [...(this.history ?? [])].reverse().map((s) => s.summary?.pitchPercent).filter((v) => typeof v === 'number');
            return change(values);
        },
        lean() {
            const values = (this.history ?? []).map((s) => s.summary?.tendency).filter((v) => typeof v === 'number');
            if (values.length < 3) return '';
            const mean = Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
            return mean <= -5 ? t('voice.history.flat', { cents: -mean }) : mean >= 5 ? t('voice.history.sharp', { cents: mean }) : t('voice.history.centred');
        },
        highlights() {
            return [...(this.history ?? [])].filter((s) => s.summary?.pitchPercent !== null && s.summary?.pitchPercent !== undefined).sort((a, b) => b.summary.pitchPercent - a.summary.pitchPercent).slice(0, 3);
        },
    },
    watch: {
        // Opened straight from a link, the account arrives after the page.
        signedIn: {
            handler(signedIn) {
                if (signedIn && !this.history) this.loadHistory();
            },
            immediate: true,
        },
    },
    unmounted() {
        this.left = true; // the history's pages stop being read
    },
    mounted() {
        count('prog_view');
    },
    created() {
        loadLearning();
        // From a result's "Check my range again" (the consultant's UX review, item 3): the range check opens at once.
        if (new URLSearchParams(location.search).get('measure') === '1') this.measuring = true;
    },
    methods: {
        /** Down to the test's card, its title focused (inside a beginner's fold, opened first). */
        toTest() {
            const title = document.getElementById('st-card-heading');
            if (!title) return;
            const fold = title.closest('details');
            if (fold) fold.open = true;
            title.focus({ preventScroll: true });
            title.closest('section').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        },
        /** All your measures opened (a beginner's fold): counted each time it opens. */
        measuresToggled(event) {
            if (event.target?.open) count('prog_all_open');
        },
        async loadHistory() {
            this.failed = false;
            try {
                // Every page of the history (Brief F: the chart read only the first hundred): the first draws at once, the
                // rest follow, newest first as the server sends them.
                let page = await api.scores.list();
                this.history = page.data;
                this.titles = Object.fromEntries((await listTemplates()).map((tpl) => [tpl.id, tpl.title]));
                for (let cursor = page.meta?.nextCursor; cursor && !this.left; cursor = page.meta?.nextCursor) {
                    page = await api.scores.list({ cursor });
                    this.history = [...this.history, ...page.data];
                }
            } catch (error) {
                console.warn('History not loaded', error);
                this.failed = error?.code === 'offline' ? 'offline' : true;
            }
        },
        name: (midi) => midiName(midi),
        /** Low, comfortable and high, one after another on the audio clock. */
        hearRange() {
            const r = this.range;
            const home = learning.progress.home ?? Math.round((r.low + r.high) / 2);
            hearNotes([r.low, home, r.high].map((pitch, i) => ({ beat: i, length: 0.9, pitch })), { tempo: 80 });
        },
        async changeRange({ low, high }) {
            await setRange(low, high, { source: 'chosen' });
            this.changing = false;
        },
        hear(midi) {
            hearNotes([{ beat: 0, length: 1, pitch: midi }], { tempo: 90 });
        },
        what(score) {
            return score.lesson ? t('voice.history.aLesson') : this.titles[score.templateId] ?? t('voice.history.aSong');
        },
    },
};
