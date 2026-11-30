// Coming back, at the top of Growth (Hillel, 2026-11-30: "a key stat i want to see in the email and in admin is how
// often/many are people coming back"; contract: admin.growth.comingBack). Each first week's new singers, then how many
// came back on day 1, in week 1, and on days 7, 14 and 30, as "x of n", its percentage only where the server sends one
// (both counts at its floor); a window not yet over for the whole week says "not yet", never 0. Under it, returning
// singers a day for the last 8 weeks, in ink, with the same numbers as a table. Anonymous daily counts only.
// Inline SVG, no library; the plot measures its own width so text stays its real size.

import { api } from '../api.js';
import { formatDate, formatNumber, t, tk } from '../i18n.js';
import { LoadFailed } from './common.js';
import { ticks } from './growth-chart.js';

export const BACK_COLUMNS = ['d1', 'w1', 'd7', 'd14', 'd30'];
const COLUMN_WORDS = {
    d1: tk('admin.growth.comingBack.col.d1'), w1: tk('admin.growth.comingBack.col.w1'), d7: tk('admin.growth.comingBack.col.d7'),
    d14: tk('admin.growth.comingBack.col.d14'), d30: tk('admin.growth.comingBack.col.d30'),
};

// Each key named as written, so the words check sees them used.
const LEAD = { up: tk('admin.growth.comingBack.leadUp'), down: tk('admin.growth.comingBack.leadDown'), same: tk('admin.growth.comingBack.leadSame') };
const NEW_WORDS = { n: tk('admin.growth.comingBack.newN'), soFar: tk('admin.growth.comingBack.newSoFar') };

const H = 200; // the plot's height in px
const M = { top: 14, right: 10, bottom: 24, left: 40 };

const day = (date, options = { month: 'short', day: 'numeric' }) => formatDate(`${date}T12:00:00Z`, { ...options, timeZone: 'UTC' });
const pct = (rate) => `${formatNumber(Math.round(rate * 1000) / 10)}%`;

/** Returning singers a day: ink columns, a tooltip per day, and a table with the same numbers. */
export const ComingBackChart = {
    props: { daily: { type: Array, required: true }, sang: { type: Boolean, default: false }, to: { type: String, default: '' } },
    data: () => ({ width: 560, hover: null, pinned: null, table: false }),
    setup: () => ({ M, H, formatNumber, day }),
    template: `
        <figure class="min-w-0 space-y-2" data-coming-back-chart>
            <figcaption class="space-y-0.5">
                <span class="block font-semibold text-cream">{{ t('admin.growth.comingBack.chart.title') }}</span>
                <span class="block text-sm text-muted">{{ t('admin.growth.comingBack.chart.sub', { from: day(daily[0]?.day ?? to), to: day(daily.at(-1)?.day ?? to) }) }}</span>
            </figcaption>
            <!-- Two series only once singing back is counted: then a legend, each with its mark's sample. -->
            <ul v-if="sang" class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" data-chart-legend>
                <li class="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill="var(--color-cream)" opacity="0.85" /></svg>{{ t('admin.growth.comingBack.chart.back') }}</li>
                <li class="inline-flex items-center gap-1.5"><svg width="6" height="10" aria-hidden="true"><rect width="6" height="10" rx="1.5" fill="var(--color-muted)" /></svg>{{ t('admin.growth.comingBack.chart.sang') }}</li>
            </ul>
            <div v-show="!table" ref="box" class="relative" @pointerleave="hover = pinned">
                <svg :width="width" :height="H" class="block max-w-full select-none overflow-visible" role="img" :aria-label="summary">
                    <g class="text-[11px]" fill="var(--color-muted)">
                        <g v-for="v in yTicks" :key="'y' + v">
                            <line :x1="M.left" :x2="width - M.right" :y1="sy(v)" :y2="sy(v)" stroke="var(--color-line)" stroke-width="1" :opacity="v === 0 ? 1 : 0.5" />
                            <text :x="M.left - 6" :y="sy(v) + 3.5" text-anchor="end" class="tabular-nums">{{ formatNumber(v) }}</text>
                        </g>
                        <!-- Each Monday named under its column. -->
                        <text v-for="i in mondays" :key="'x' + i" :x="x0(i)" :y="H - 6" text-anchor="start" data-x-label>{{ day(daily[i].day) }}</text>
                    </g>
                    <g v-for="(d, i) in daily" :key="d.day" :data-day="d.day" @pointerenter="hover = i" @pointerdown="pin(i)">
                        <rect :x="x0(i)" :y="M.top" :width="step" :height="H - M.top - M.bottom" fill="transparent" />
                        <path v-if="!d.soFar" :d="column(i, d.returning, 0.72)" fill="var(--color-cream)" :opacity="hover === null || hover === i ? 0.85 : sang ? 0.7 : 0.5" data-column />
                        <path v-else :d="column(i, d.returning, 0.72)" fill="var(--color-cream)" fill-opacity="0.5" stroke="var(--color-cream)" stroke-width="1" stroke-dasharray="3 2" data-column data-so-far />
                        <path v-if="sang && d.sangBack > 0" :d="column(i, d.sangBack, 0.32)" fill="var(--color-muted)" data-column-sang />
                    </g>
                </svg>
                <div v-if="hover !== null && daily[hover]" class="pointer-events-none absolute top-1 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-cream shadow" :style="tipStyle" role="status" data-chart-tip>{{ tip }}</div>
            </div>
            <p v-if="daily.at(-1)?.soFar" class="text-xs text-muted" data-today-so-far>{{ t('admin.growth.comingBack.chart.todaySoFar') }}</p>
            <button type="button" class="link inline-flex min-h-6 items-center text-xs" :aria-expanded="table ? 'true' : 'false'" data-chart-table-toggle @click="table = !table">{{ table ? t('admin.growth.chart.showChart') : t('admin.growth.chart.showTable') }}</button>
            <div v-if="table" class="max-h-96 overflow-auto" data-chart-table>
                <table class="w-full text-sm">
                    <caption class="pb-1 text-start text-xs text-muted">{{ t('admin.growth.comingBack.chart.tableCaption') }}</caption>
                    <thead class="text-xs text-muted"><tr class="border-b border-line">
                        <th scope="col" class="py-1 pe-2 text-start font-semibold">{{ t('admin.growth.chart.col.day') }}</th>
                        <th scope="col" class="px-2 py-1 text-end font-semibold">{{ t('admin.growth.comingBack.chart.back') }}</th>
                        <th v-if="sang" scope="col" class="ps-2 py-1 text-end font-semibold">{{ t('admin.growth.comingBack.chart.sang') }}</th>
                    </tr></thead>
                    <tbody class="divide-y divide-line tabular-nums">
                        <tr v-for="d in [...daily].reverse()" :key="d.day" :data-day-row="d.day">
                            <th scope="row" class="py-1 pe-2 text-start font-normal text-muted">{{ day(d.day, { weekday: 'short', month: 'short', day: 'numeric' }) }}<span v-if="d.soFar"> · {{ t('admin.growth.comingBack.soFar') }}</span></th>
                            <td class="px-2 py-1 text-end text-cream">{{ formatNumber(d.returning) }}</td>
                            <td v-if="sang" class="ps-2 py-1 text-end text-cream">{{ formatNumber(d.sangBack) }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </figure>`,
    computed: {
        max() {
            return Math.max(1, ...this.daily.map((d) => d.returning));
        },
        yTicks() {
            return ticks(this.max);
        },
        step() {
            return (this.width - M.left - M.right) / Math.max(1, this.daily.length);
        },
        /** The Mondays named under the axis: each one with room for its label (about 52 px), never past the plot's end. */
        mondays() {
            const out = [];
            let last = -Infinity;
            this.daily.forEach((d, i) => {
                if (new Date(`${d.day}T12:00:00Z`).getUTCDay() !== 1) return;
                const x = this.x0(i);
                if (x - last < 52 || x + 44 > this.width - M.right) return;
                out.push(i);
                last = x;
            });
            return out;
        },
        tip() {
            const d = this.daily[this.hover];
            const when = day(d.day, { weekday: 'short', month: 'short', day: 'numeric' }) + (d.soFar ? ` · ${t('admin.growth.comingBack.soFar')}` : '');
            return this.sang
                ? t('admin.growth.comingBack.chart.tipSang', { day: when, n: formatNumber(d.returning), sang: formatNumber(d.sangBack) })
                : t('admin.growth.comingBack.chart.tip', { day: when, n: formatNumber(d.returning) });
        },
        tipStyle() {
            const x = this.x0(this.hover) + this.step / 2;
            return x > this.width / 2 ? { insetInlineEnd: `${this.width - x + 8}px` } : { insetInlineStart: `${x + 8}px` };
        },
        summary() {
            const counts = this.daily.map((d) => d.returning);
            if (!counts.length) return t('admin.growth.comingBack.chart.title');
            return t('admin.growth.comingBack.chart.summary', {
                from: day(this.daily[0].day), to: day(this.daily.at(-1).day),
                low: formatNumber(Math.min(...counts)), high: formatNumber(Math.max(...counts)), last: formatNumber(counts.at(-1)),
            });
        },
    },
    mounted() {
        this.fit();
        this.observer = new ResizeObserver(() => this.fit());
        this.observer.observe(this.$refs.box);
    },
    beforeUnmount() {
        this.observer?.disconnect();
    },
    methods: {
        fit() {
            const w = this.$refs.box?.clientWidth;
            if (w) this.width = Math.max(260, Math.round(w));
        },
        x0(i) {
            return M.left + i * this.step;
        },
        sy(v) {
            const top = this.yTicks.at(-1) || 1;
            return H - M.bottom - (v / top) * (H - M.top - M.bottom);
        },
        /** A column from the baseline, its data end rounded (2 px), `share` of the day's slot wide, centred. */
        column(i, n, share) {
            if (!(n > 0)) return '';
            const w = Math.max(1, this.step * share);
            const x = this.x0(i) + (this.step - w) / 2;
            const y = this.sy(n);
            const base = this.sy(0);
            const r = Math.min(2, w / 2, base - y);
            return `M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${base} Z`;
        },
        pin(i) {
            this.pinned = this.pinned === i ? null : i;
            this.hover = this.pinned ?? i;
        },
    },
};

export const GrowthComingBack = {
    components: { LoadFailed, ComingBackChart },
    data: () => ({ report: null, failed: false }),
    setup: () => ({ BACK_COLUMNS, COLUMN_WORDS, NEW_WORDS, day, pct, formatNumber }),
    template: `
        <section class="card space-y-5 p-5 md:p-6" aria-labelledby="growth-back-h" data-growth-coming-back>
            <div class="min-w-0 space-y-1">
                <h2 id="growth-back-h" class="text-lg font-semibold text-cream">{{ t('admin.growth.comingBack.title') }}</h2>
                <p class="t-hint">{{ report ? t('admin.growth.comingBack.sub', { to: day(report.to) }) : t('admin.growth.comingBack.subLoading') }}</p>
                <p class="t-hint" data-coming-back-meaning>{{ t('admin.growth.comingBack.meaning') }}</p>
            </div>
            <LoadFailed v-if="failed" :message="t('admin.growth.comingBack.failed')" @retry="load" />
            <template v-else-if="report">
                <!-- The last full week's week 1, against the week before once there is one (the UX review, 2026-11-30). -->
                <p v-if="lead" class="text-base font-semibold text-cream" data-coming-back-lead>{{ lead }}</p>
                <!-- The weeks: a card each below 1024 px (design rules: a dense admin table, cards below), the same numbers. -->
                <ul class="space-y-3 lg:hidden" :aria-label="t('admin.growth.comingBack.tableLabel')" data-coming-back-cards>
                    <li v-for="(w, i) in report.cohorts" :key="w.week" class="rounded-2xl border border-edge p-4" :data-week-card="w.week">
                        <p class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <span class="font-semibold text-cream">{{ t('admin.growth.comingBack.weekOf', { week: day(w.week) }) }}</span>
                            <span class="text-sm tabular-nums text-muted">{{ t(i === 0 && current ? NEW_WORDS.soFar : NEW_WORDS.n, { n: formatNumber(w.newDevices) }) }}</span>
                        </p>
                        <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
                            <div v-for="c in BACK_COLUMNS" :key="c" class="min-w-0" :data-cell="c">
                                <dt class="text-xs text-muted">{{ t(COLUMN_WORDS[c]) }}</dt>
                                <dd v-if="w[c] === null" class="text-subtle" data-not-yet>{{ t('admin.growth.comingBack.notYet') }}</dd>
                                <dd v-else class="tabular-nums text-cream">{{ t('admin.growth.comingBack.of', { n: formatNumber(w[c].n), total: formatNumber(w.newDevices) }) }}<span v-if="rateOf(w, c) !== null" class="ms-1.5 text-muted" data-rate>{{ pct(rateOf(w, c)) }}</span></dd>
                            </div>
                        </dl>
                    </li>
                </ul>
                <!-- From 1024 px, a real table (week and column headers). -->
                <div class="hidden overflow-x-auto rounded-2xl border border-edge lg:block" data-coming-back-weeks>
                    <table class="w-full text-sm">
                        <caption class="sr-only">{{ t('admin.growth.comingBack.tableLabel') }}</caption>
                        <thead class="text-xs text-muted"><tr class="border-b border-line">
                            <th scope="col" class="px-4 py-2.5 text-start font-semibold">{{ t('admin.growth.comingBack.col.week') }}</th>
                            <th scope="col" class="px-3 py-2.5 text-end font-semibold">{{ t('admin.growth.comingBack.col.new') }}</th>
                            <th v-for="c in BACK_COLUMNS" :key="c" scope="col" class="px-3 py-2.5 text-end font-semibold" :data-col="c">{{ t(COLUMN_WORDS[c]) }}</th>
                        </tr></thead>
                        <tbody class="divide-y divide-line tabular-nums">
                            <tr v-for="(w, i) in report.cohorts" :key="w.week" :data-week="w.week">
                                <th scope="row" class="px-4 py-2.5 text-start font-normal text-cream">
                                    {{ day(w.week) }}<span v-if="i === 0 && current" class="block text-xs text-muted" data-so-far>{{ t('admin.growth.comingBack.soFar') }}</span>
                                </th>
                                <td class="px-3 py-2.5 text-end font-semibold text-cream" data-new>{{ formatNumber(w.newDevices) }}</td>
                                <td v-for="c in BACK_COLUMNS" :key="c" class="px-3 py-2.5 text-end" :data-cell="c">
                                    <span v-if="w[c] === null" class="text-subtle" data-not-yet>{{ t('admin.growth.comingBack.notYet') }}</span>
                                    <template v-else>
                                        <span class="block whitespace-nowrap text-cream">{{ t('admin.growth.comingBack.of', { n: formatNumber(w[c].n), total: formatNumber(w.newDevices) }) }}</span>
                                        <span v-if="rateOf(w, c) !== null" class="block text-xs text-muted" data-rate>{{ pct(rateOf(w, c)) }}</span>
                                    </template>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <p class="t-hint" data-coming-back-notes>{{ t('admin.growth.comingBack.notes', { floor: formatNumber(report.floor) }) }}</p>
                <ComingBackChart :daily="report.daily" :sang="report.sangBackLive" :to="report.to" />
            </template>
            <p v-else class="text-muted" role="status">{{ t('admin.loading') }}</p>
        </section>`,
    computed: {
        /** "Last full week (Nov 16): 18.8% came back in their first week, up from 20.5% the week before." */
        lead() {
            const weeks = this.report?.cohorts ?? [];
            const at = weeks.findIndex((w) => w.w1 !== null);
            if (at < 0) return '';
            const w = weeks[at];
            const week = day(w.week);
            const rate = this.rateOf(w, 'w1');
            if (rate === null) return t('admin.growth.comingBack.leadCount', { week, n: formatNumber(w.w1.n), total: formatNumber(w.newDevices) });
            const before = weeks[at + 1] && weeks[at + 1].w1 !== null ? this.rateOf(weeks[at + 1], 'w1') : null;
            if (before === null) return t('admin.growth.comingBack.lead', { week, rate: pct(rate) });
            const [a, b] = [Math.round(rate * 1000), Math.round(before * 1000)];
            return t(a > b ? LEAD.up : a < b ? LEAD.down : LEAD.same, { week, rate: pct(rate), before: pct(before) });
        },
        /** The newest week still running (its Sunday after the report's last day): its count is so far. */
        current() {
            const first = this.report?.cohorts?.[0];
            if (!first) return false;
            const sunday = new Date(`${first.week}T12:00:00Z`);
            sunday.setUTCDate(sunday.getUTCDate() + 6);
            return sunday.toISOString().slice(0, 10) > this.report.to;
        },
    },
    created() {
        this.load();
    },
    methods: {
        /** A cell's share of its week, as the server gives it: every cell of a week of the floor or more new singers, none
         *  for a smaller week (the digest email reads the same rule). */
        rateOf(w, c) {
            return w?.[c]?.rate ?? null;
        },
        async load() {
            this.failed = false;
            try {
                this.report = (await api.admin.growth.comingBack()).data;
            } catch (error) {
                console.warn('The coming back card did not load', error);
                this.failed = true;
            }
        },
    },
};
