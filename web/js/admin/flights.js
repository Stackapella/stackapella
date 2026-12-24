// Admin > Numbers > Flights (Hillel, 2026-12-24: "add a flight tab to admin > numbers so i can review how we're doing
// with the game"; contract: admin.growth.flights): Fly the Song over today, 7 days or 4 weeks. The chart leads, with
// Growth's own pieces and rules (fair comparisons, too few to tell, today cut at the same time), then where a visit
// stops, whether they fly again, how they came, the songs, what sharing brings and Plus. It counts flights and taps,
// never people, and says so. A share shows only where one thing is truly part of another and there are enough of them; a
// count nothing has reached yet says so, never 0.

import { api } from '../api.js';
import { formatDate, formatNumber, t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { explain, sendToSignIn } from './auth.js';
import { LoadFailed, remembers, zoneName } from './common.js';
import { MetricCard } from './growth-cards.js';
import { HourChart } from './growth-chart.js';
import { ColumnChart } from './growth-columns.js';
import { weekBack } from './growth-compare.js';
import { updatedAgo } from './usage.js';

export const PERIODS = ['today', '7d', '28d'];
const PERIOD_NAMES = { today: tk('admin.growth.periods.today'), '7d': tk('admin.growth.periods.7d'), '28d': tk('admin.growth.periods.28d') };
const REFRESH_MS = 60000; // the server keeps each answer a minute (a timer for the page, never for audio)
const TICK_MS = 1000;

/** The way through: each step's counts, the step it's truly part of (`of`), and how many of that one went no further. */
const STEPS = [
    { key: 'opened', kinds: ['flight_open'], label: tk('admin.flights.step.opened') },
    { key: 'mic', kinds: ['flight_mic'], label: tk('admin.flights.step.mic'), of: 'opened', share: tk('admin.flights.of.opened'), stop: tk('admin.flights.stop.mic') },
    { key: 'started', kinds: ['kite_start'], label: tk('admin.flights.step.started') },
    { key: 'ended', kinds: ['kite_end'], label: tk('admin.flights.step.ended'), of: 'started', share: tk('admin.flights.of.started'), stop: tk('admin.flights.stop.ended') },
    { key: 'share', kinds: ['kite_share'], label: tk('admin.flights.step.share') },
    { key: 'made', kinds: ['flight_link', 'flight_video'], label: tk('admin.flights.step.made') },
    { key: 'signUp', kinds: ['flight_sign_up'], label: tk('admin.flights.step.signUp') },
];
const WORST = { mic: tk('admin.flights.worst.mic'), ended: tk('admin.flights.worst.ended') };
const DOORS = [
    ['card', tk('admin.flights.door.card')], ['page', tk('admin.flights.door.page')], ['shared', tk('admin.flights.door.shared')],
    ['link', tk('admin.flights.door.link')], ['kept', tk('admin.flights.door.kept')], ['none', tk('admin.flights.door.none')],
];
// Our cards for the game: the two counts of each, seen and tapped (a song's sheet counts only its tap).
const CARDS = [
    ['home_fly_shown', 'home_fly_tap', tk('admin.flights.card.app')],
    [null, 'sheet_fly_tap', tk('admin.flights.card.sheet')],
    ['part_fly_end_shown', 'part_fly_end_tap', tk('admin.flights.card.partEnd')],
    ...[
        ['part', tk('admin.flights.card.part')], ['song', tk('admin.flights.card.song')], ['songs', tk('admin.flights.card.songs')], ['home', tk('admin.flights.card.home')],
        ['tool', tk('admin.flights.card.tool')], ['course', tk('admin.flights.card.course')], ['guide', tk('admin.flights.card.guide')], ['reference', tk('admin.flights.card.reference')],
        ['warmup', tk('admin.flights.card.warmup')], ['for', tk('admin.flights.card.for')],
    ].map(([id, label]) => [`fly_pitch_shown:${id}`, `fly_pitch_tap:${id}`, label]),
];
const PLUS = [['video_flight', tk('admin.flights.plus.video')], ['flight_friends', tk('admin.flights.plus.friends')], ['flight_voice', tk('admin.flights.plus.voice')]];

const pct = (share) => `${formatNumber(Math.round(share * 100))}%`;
const day = (date) => (date ? formatDate(`${date}T12:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');

/** A song's id as words, for one that has left the library ("row-row-row" is "Row row row"). */
const words = (id) => id.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase());

/** These counts together over the period, and the day the latest of them began: `n` is null when none has begun. */
export function counted(counts, kinds) {
    const had = kinds.map((kind) => counts?.[kind]).filter((c) => c && c.n !== null);
    return had.length ? { n: had.reduce((sum, c) => sum + c.n, 0), since: had.map((c) => c.since).sort().at(-1) } : { n: null, since: null };
}

/** `n` as a share of `of`, only when it can't be more than it and `of` is enough to say (the report's floor); else null. */
export function shareOf(n, of, floor) {
    return n === null || of === null || of < floor || n > of ? null : n / of;
}

/** The way through, a row a step; `stops` how many of the step it's part of went no further, the larger share of the two marked. */
export function wayThrough(report) {
    const n = Object.fromEntries(STEPS.map((s) => [s.key, counted(report.counts, s.kinds)]));
    const most = Math.max(1, ...Object.values(n).map((c) => c.n ?? 0));
    const rows = STEPS.map((s) => {
        const of = s.of ? n[s.of].n : null;
        const share = s.of ? shareOf(n[s.key].n, of, report.floor) : null;
        return { ...s, ...n[s.key], width: Math.min(100, ((n[s.key].n ?? 0) / most) * 100), portion: share, before: of, stops: share === null ? null : of - n[s.key].n };
    });
    // Only with enough of both: one alone can't be the bigger.
    const parts = rows.filter((r) => r.of);
    const worst = parts.every((r) => r.portion !== null) ? parts.filter((r) => r.stops).sort((a, b) => a.portion - b.portion)[0] : null;
    return rows.map((r) => ({ ...r, worst: r === worst }));
}

/** How they came: a door's openings and the ones that flew, the most opened first; empty until they're counted. */
export function doorRows(report) {
    return DOORS.map(([id, label]) => {
        const opened = counted(report.counts, [`flight_from:${id}`]);
        const flew = counted(report.counts, [`flight_flew:${id}`]).n;
        return { id, label, ...opened, flew, portion: shareOf(flew, opened.n, report.floor) };
    }).filter((d) => d.n !== null).sort((a, b) => b.n - a.n);
}

/** Our cards for the game that have been seen or tapped, the most tapped first. */
export function cardRows(report) {
    return CARDS.map(([seen, tapped, label]) => {
        const shown = seen ? counted(report.counts, [seen]).n : null;
        const taps = counted(report.counts, [tapped]).n;
        return { id: tapped, label, shown, taps, portion: shareOf(taps, shown, report.floor) };
    }).filter((c) => c.shown || c.taps).sort((a, b) => (b.taps ?? 0) - (a.taps ?? 0) || (b.shown ?? 0) - (a.shown ?? 0));
}

/** A number in a list: what it is, its count, and a quiet line under it. */
const CountRow = {
    props: { label: { type: String, required: true }, count: { type: Object, required: true }, note: { type: String, default: '' }, from: { type: String, default: '' } },
    setup: () => ({ formatNumber, day }),
    template: `
        <div class="flex items-baseline justify-between gap-4 py-2.5">
            <dt class="min-w-0 text-cream">{{ label }}<span v-if="under" class="block text-xs text-muted">{{ under }}</span></dt>
            <dd v-if="count.n === null" class="shrink-0 text-muted" data-not-counted>{{ t('admin.growth.compare.noneYet') }}</dd>
            <dd v-else class="shrink-0 font-bold tabular-nums text-cream" data-value>{{ formatNumber(count.n) }}</dd>
        </div>`,
    computed: {
        /** The note, and since when it's counted if that's later than `from`. */
        under() {
            const since = this.count.since && this.count.since > this.from ? t('admin.growth.compare.countingSince', { date: day(this.count.since) }) : '';
            return [this.note, since].filter(Boolean).join(' · ');
        },
    },
};

export const FlightsSection = {
    mixins: [remembers('flights', { period: PERIODS })],
    components: { LoadFailed, MetricCard, HourChart, ColumnChart, CountRow },
    data: () => ({ period: '7d', report: null, failed: false, refreshing: false, updatedAt: null, now: Date.now(), staleSince: null }),
    setup: () => ({ PERIODS, PERIOD_NAMES, PLUS, formatNumber, pct, day, zoneName, navigate }),
    template: `
        <section class="space-y-6" aria-labelledby="flights-h" data-flights>
            <div>
                <h1 id="flights-h" class="t-title text-cream">{{ t('admin.nav.flights') }}</h1>
                <p class="mt-1.5 max-w-prose text-sm text-muted">{{ t('admin.flights.intro') }}</p>
                <p v-if="report" class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                    <span data-flights-clock>{{ t('admin.growth.clock', { zone: zoneName(report.timezone), cut: report.period.cut }) }}</span>
                    <span class="hidden sm:inline" aria-hidden="true">·</span>
                    <span class="inline-flex items-center gap-1.5" data-flights-updated><span class="size-1.5 rounded-full" :class="staleSince ? 'bg-warn' : 'bg-good'" aria-hidden="true"></span>{{ staleSince ? t('admin.usage.notUpdated', { when: updated }) : t('admin.usage.updated', { when: updated }) }}</span>
                    <button type="button" class="btn-secondary btn-sm" :aria-busy="refreshing ? 'true' : null" :disabled="refreshing" @click="refresh"><span v-if="refreshing" class="spinner"></span>{{ t('admin.usage.refresh') }}</button>
                </p>
            </div>
            <LoadFailed v-if="failed" :message="failed" @retry="load" />
            <p v-else-if="!report" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <template v-else>
                <div class="sm:hidden">
                    <select class="input w-auto min-w-40 font-semibold" :aria-label="t('admin.growth.periods.label')" :value="period" data-flights-period-select @change="setPeriod($event.target.value)">
                        <option v-for="p in PERIODS" :key="p" :value="p">{{ t(PERIOD_NAMES[p]) }}</option>
                    </select>
                </div>
                <div class="hidden sm:block">
                    <div class="seg flex w-fit max-w-full" role="radiogroup" :aria-label="t('admin.growth.periods.label')" data-flights-periods>
                        <button v-for="p in PERIODS" :key="p" type="button" role="radio" :aria-checked="period === p" class="seg-option whitespace-nowrap" :data-period="p" @click="setPeriod(p)">{{ t(PERIOD_NAMES[p]) }}</button>
                    </div>
                </div>
                <p v-if="early" class="text-sm text-muted" data-flights-opened>{{ t('admin.flights.opened', { date: day(report.opened) }) }}</p>

                <section class="card p-5 md:p-6" :aria-label="t('admin.flights.chart')" data-flights-chart>
                    <HourChart v-if="report.chart.kind === 'hours'" :chart="report.chart" metric="flights" :label="t('admin.flights.chart')" :cut="report.period.cut" :weekday="context.weekday" :week-back="context.weekBack" />
                    <ColumnChart v-else :key="report.period.key" :chart="report.chart" metric="flights" :label="t('admin.flights.chart')" :period="report.period.key" :cut="report.period.cut" />
                </section>
                <ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-flights-metrics>
                    <MetricCard v-for="m in report.metrics" :key="m.key" :metric="m" :period="report.period" :context="context" />
                </ul>

                <!-- Two stacks, so a long list leaves no gap beside it. On a phone, one: the game itself first, then what comes of it. -->
                <div class="grid items-start gap-6 lg:grid-cols-2">
                    <div class="min-w-0 space-y-6">
                        <!-- The way through: a row a step. Only a step that is truly part of another says a share and how many stopped. -->
                        <section class="card min-w-0 p-5 md:p-6" aria-labelledby="flights-way-h" data-flights-way>
                            <h2 id="flights-way-h" class="text-lg font-bold text-cream">{{ t('admin.flights.way') }}</h2>
                            <p class="text-sm text-muted" data-flights-worst>{{ worst }}</p>
                            <ol class="mt-4 space-y-3 text-sm">
                                <li v-for="s in steps" :key="s.key" :data-step="s.key">
                                    <p class="flex items-baseline justify-between gap-3"><span class="min-w-0 text-cream">{{ t(s.label) }}</span>
                                        <span v-if="s.n === null" class="shrink-0 text-muted">{{ t('admin.growth.compare.noneYet') }}</span>
                                        <b v-else class="shrink-0 tabular-nums text-cream" data-value>{{ formatNumber(s.n) }}</b>
                                    </p>
                                    <div class="mt-1 h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full bg-accent" :style="{ width: s.width + '%' }"></div></div>
                                    <p v-if="s.portion !== null" class="mt-1 text-xs text-muted" data-portion>{{ t(s.share, { share: pct(s.portion) }) }} · <span :class="s.worst ? 'font-semibold text-bad' : ''" :data-worst="s.worst ? '' : null">{{ t(s.stop, { count: s.stops }) }}</span></p>
                                </li>
                            </ol>
                            <p class="mt-4 text-xs text-muted">{{ t('admin.flights.wayNote') }}</p>
                        </section>
                        <section class="card min-w-0 p-5 md:p-6" aria-labelledby="flights-songs-h" data-flights-songs>
                            <h2 id="flights-songs-h" class="text-lg font-bold text-cream">{{ t('admin.flights.songs') }}</h2>
                            <p class="text-sm text-muted">{{ report.songs.top.length ? t('admin.flights.songsSub') : t('admin.flights.songsNone') }}</p>
                            <table v-if="report.songs.top.length" class="mt-3 w-full text-sm">
                                <thead class="t-section"><tr class="border-b border-line">
                                    <th scope="col" class="pb-2 pe-2 text-start font-semibold">{{ t('admin.flights.col.song') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.started') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.finished') }}</th>
                                    <th v-if="songRows.some((x) => x.portion !== null)" scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.share') }}</th>
                                </tr></thead>
                                <tbody class="divide-y divide-line">
                                    <tr v-for="s in songRows" :key="s.song" :data-song="s.song">
                                        <th scope="row" class="py-2.5 pe-2 text-start font-normal text-cream">{{ s.title }}</th>
                                        <td class="py-2.5 ps-3 text-end tabular-nums text-cream">{{ formatNumber(s.started) }}</td>
                                        <td class="py-2.5 ps-3 text-end tabular-nums text-cream">{{ formatNumber(s.finished) }}</td>
                                        <td v-if="songRows.some((x) => x.portion !== null)" class="py-2.5 ps-3 text-end tabular-nums text-muted" data-share>{{ s.portion === null ? '' : pct(s.portion) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </section>
                        <section class="card min-w-0 p-5 md:p-6" aria-labelledby="flights-doors-h" data-flights-doors>
                            <h2 id="flights-doors-h" class="text-lg font-bold text-cream">{{ t('admin.flights.doors') }}</h2>
                            <p class="text-sm text-muted">{{ doorsNote }}</p>
                            <table v-if="doors.length" class="mt-3 w-full text-sm">
                                <thead class="t-section"><tr class="border-b border-line">
                                    <th scope="col" class="pb-2 pe-2 text-start font-semibold">{{ t('admin.flights.col.door') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.opened') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.flew') }}</th>
                                    <th v-if="doors.some((x) => x.portion !== null)" scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.share') }}</th>
                                </tr></thead>
                                <tbody class="divide-y divide-line">
                                    <tr v-for="d in doors" :key="d.id" :data-door="d.id">
                                        <th scope="row" class="py-2.5 pe-2 text-start font-normal text-cream">{{ t(d.label) }}</th>
                                        <td class="py-2.5 ps-3 text-end tabular-nums text-cream">{{ formatNumber(d.n) }}</td>
                                        <td class="py-2.5 ps-3 text-end tabular-nums text-cream">{{ formatNumber(d.flew ?? 0) }}</td>
                                        <td v-if="doors.some((x) => x.portion !== null)" class="py-2.5 ps-3 text-end tabular-nums text-muted" data-share>{{ d.portion === null ? '' : pct(d.portion) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </section>
                    </div>
                    <div class="min-w-0 space-y-6">
                        <section class="card p-5 md:p-6" aria-labelledby="flights-again-h" data-flights-again>
                            <h2 id="flights-again-h" class="text-lg font-bold text-cream">{{ t('admin.flights.again') }}</h2>
                            <dl class="mt-2 divide-y divide-line text-sm">
                                <CountRow :label="t('admin.flights.second')" :count="c('flight_second')" :note="secondNote" :from="from" data-row="second" />
                                <CountRow :label="t('admin.flights.watched')" :count="c('flight_again')" :from="from" data-row="again" />
                                <CountRow :label="t('admin.flights.friend')" :count="c('flight_with')" :from="from" data-row="with" />
                                <CountRow :label="t('admin.flights.own')" :count="c('flight_own')" :from="from" data-row="own" />
                                <CountRow :label="t('admin.flights.kept')" :count="{ n: report.kept, since: null }" data-row="kept" />
                            </dl>
                        </section>
                        <section class="card p-5 md:p-6" aria-labelledby="flights-sharing-h" data-flights-sharing>
                            <h2 id="flights-sharing-h" class="text-lg font-bold text-cream">{{ t('admin.flights.sharing') }}</h2>
                            <dl class="mt-2 divide-y divide-line text-sm">
                                <CountRow :label="t('admin.flights.links')" :count="c('flight_link')" :from="from" data-row="links" />
                                <CountRow :label="t('admin.flights.videos')" :count="c('flight_video')" :from="from" data-row="videos" />
                                <CountRow :label="t('admin.flights.seen')" :count="c('flight_watched')" :note="t('admin.flights.seenNote')" :from="from" data-row="seen" />
                                <CountRow :label="t('admin.flights.fromShared')" :count="c('flight_from:shared')" :from="from" data-row="fromShared" />
                                <CountRow :label="t('admin.flights.flewShared')" :count="c('flight_flew:shared')" :from="from" data-row="flewShared" />
                            </dl>
                        </section>
                        <section class="card min-w-0 p-5 md:p-6" aria-labelledby="flights-cards-h" data-flights-cards>
                            <h2 id="flights-cards-h" class="text-lg font-bold text-cream">{{ t('admin.flights.cards') }}</h2>
                            <p class="text-sm text-muted">{{ cards.length ? t('admin.flights.cardsSub') : t('admin.flights.cardsNone') }}</p>
                            <table v-if="cards.length" class="mt-3 w-full text-sm">
                                <thead class="t-section"><tr class="border-b border-line">
                                    <th scope="col" class="pb-2 pe-2 text-start font-semibold">{{ t('admin.flights.col.card') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.seen') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.tapped') }}</th>
                                    <th v-if="cards.some((x) => x.portion !== null)" scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.share') }}</th>
                                </tr></thead>
                                <tbody class="divide-y divide-line">
                                    <tr v-for="k in cards" :key="k.id" :data-card="k.id">
                                        <th scope="row" class="py-2.5 pe-2 text-start font-normal text-cream">{{ t(k.label) }}</th>
                                        <td class="py-2.5 ps-3 text-end tabular-nums text-cream">{{ k.shown === null ? '-' : formatNumber(k.shown) }}</td>
                                        <td class="py-2.5 ps-3 text-end tabular-nums text-cream">{{ formatNumber(k.taps ?? 0) }}</td>
                                        <td v-if="cards.some((x) => x.portion !== null)" class="py-2.5 ps-3 text-end tabular-nums text-muted" data-share>{{ k.portion === null ? '' : pct(k.portion) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </section>
                        <section class="card min-w-0 p-5 md:p-6" aria-labelledby="flights-plus-h" data-flights-plus>
                            <h2 id="flights-plus-h" class="text-lg font-bold text-cream">{{ t('admin.flights.plus.title') }}</h2>
                            <p class="text-sm text-muted">{{ plus.length ? t('admin.flights.plus.sub') : t('admin.flights.plus.none') }}</p>
                            <table v-if="plus.length" class="mt-3 w-full text-sm">
                                <thead class="t-section"><tr class="border-b border-line">
                                    <th scope="col" class="pb-2 pe-2 text-start font-semibold">{{ t('admin.flights.col.offer') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.seen') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.tapped') }}</th>
                                    <th scope="col" class="pb-2 ps-3 text-end font-semibold">{{ t('admin.flights.col.bought') }}</th>
                                </tr></thead>
                                <tbody class="divide-y divide-line">
                                    <tr v-for="p in plus" :key="p.id" :data-plus="p.id">
                                        <th scope="row" class="py-2.5 pe-2 text-start font-normal text-cream">{{ t(p.label) }}</th>
                                        <td v-for="(n, i) in p.counts" :key="i" class="py-2.5 ps-3 text-end tabular-nums text-cream">{{ formatNumber(n) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                            <dl class="border-t border-line text-sm" :class="plus.length ? '' : 'mt-3'"><CountRow :label="t('admin.flights.plus.free')" :count="c('flight_video_free_used')" :from="from" data-row="free" /></dl>
                        </section>
                    </div>
                </div>

                <section class="card p-5 text-sm text-muted md:p-6" aria-labelledby="flights-read-h" data-flights-read>
                    <h2 id="flights-read-h" class="text-lg font-bold text-cream">{{ t('admin.flights.read.title') }}</h2>
                    <ul class="mt-2 list-disc space-y-1.5 ps-5">
                        <li>{{ t('admin.flights.read.counts') }}</li>
                        <li>{{ t('admin.flights.read.few', { floor: report.floor }) }}</li>
                        <li>{{ t('admin.flights.read.since', { date: day(report.opened) }) }}</li>
                        <li>{{ t('admin.flights.read.cant') }}</li>
                    </ul>
                </section>
                <a href="/admin/growth" class="link tap-44 inline-flex min-h-6 items-center gap-1 text-sm" @click.prevent="navigate('/admin/growth')">{{ t('admin.flights.toGrowth') }}<span aria-hidden="true" class="rtl:-scale-x-100">→</span></a>
            </template>
        </section>`,
    computed: {
        /** From when a row need not say since when it counts: the period's start, or the game's opening, said at the top. */
        from() {
            const { period, opened } = this.report;
            return period.from > opened ? period.from : opened;
        },
        /** The period reaches back to before the game was open for a whole day: say from when these count. */
        early() {
            return this.report.period.from <= this.report.opened;
        },
        /** What Growth's cards and charts say of the earlier period. */
        context() {
            const { period, previous } = this.report;
            return { cut: period.cut, weekday: formatDate(`${period.to}T12:00:00Z`, { weekday: 'long', timeZone: 'UTC' }), previous, weekBack: weekBack(period, previous) };
        },
        steps() {
            return wayThrough(this.report);
        },
        /** Where most of them stop, in a sentence; or that it's too early to say. */
        worst() {
            const step = this.steps.find((s) => s.worst);
            if (!step) return this.steps.filter((s) => s.of).every((s) => s.portion !== null) ? t('admin.flights.worst.none') : t('admin.flights.worst.few', { floor: this.report.floor });
            return t(WORST[step.key], { count: step.stops, of: formatNumber(step.before) });
        },
        /** A second flight, of the visits with a first one. */
        secondNote() {
            const firsts = counted(this.report.counts, DOORS.map(([id]) => `flight_flew:${id}`)).n;
            const share = shareOf(this.c('flight_second').n, firsts, this.report.floor);
            return share === null ? '' : t('admin.flights.secondShare', { share: pct(share) });
        },
        doors() {
            return doorRows(this.report);
        },
        doorsNote() {
            if (!this.doors.length) return t('admin.flights.doorsNone');
            const since = this.doors[0].since;
            return since > this.from ? `${t('admin.flights.doorsSub')} ${t('admin.growth.compare.countingSince', { date: day(since) })}.` : t('admin.flights.doorsSub');
        },
        cards() {
            return cardRows(this.report);
        },
        songRows() {
            const { top, rest } = this.report.songs;
            const rows = top.map((s) => ({ ...s, title: s.title ?? words(s.song) }));
            if (rest.songs) rows.push({ ...rest, song: 'rest', title: t('admin.flights.songsRest', { count: rest.songs }) });
            return rows.map((s) => ({ ...s, portion: shareOf(s.finished, s.started, this.report.floor) }));
        },
        /** What Plus was offered for and what came of it, only once it's been offered. */
        plus() {
            return PLUS.map(([id, label]) => ({ id, label, counts: ['plus_sheet_shown', 'plus_sheet_tap', 'plus_bought'].map((kind) => this.c(`${kind}:${id}`).n ?? 0) })).filter((p) => p.counts.some(Boolean));
        },
        updated() {
            return this.updatedAt ? updatedAgo(this.updatedAt, this.now) : '';
        },
    },
    created() {
        this.load();
    },
    mounted() {
        this.ticker = setInterval(() => document.visibilityState === 'visible' && (this.now = Date.now()), TICK_MS);
        this.poller = setInterval(() => document.visibilityState === 'visible' && this.period === 'today' && this.refresh(), REFRESH_MS);
    },
    unmounted() {
        clearInterval(this.ticker);
        clearInterval(this.poller);
    },
    methods: {
        c(...kinds) {
            return counted(this.report.counts, kinds);
        },
        setPeriod(period) {
            this.period = period;
            this.load();
        },
        async load() {
            this.failed = false;
            this.report = null;
            await this.read((error) => {
                console.warn('Flights did not load', error);
                if (!sendToSignIn(error)) this.failed = explain(error) ?? t('admin.flights.failed');
            });
        },
        /** The same numbers again, quietly; a failed refresh says so and keeps them. */
        async refresh() {
            if (this.refreshing || !this.report) return;
            this.refreshing = true;
            await this.read((error) => {
                console.info('Flights did not refresh', error?.message ?? error);
                this.staleSince ??= Date.now();
            });
            this.refreshing = false;
        },
        async read(failed) {
            const period = this.period;
            try {
                const { data } = await api.admin.growth.flights({ period });
                if (period !== this.period) return;
                const counts = Object.fromEntries(data.counts.map((c) => [c.kind, c]));
                Object.assign(this, { report: { ...data, counts }, updatedAt: Date.now(), now: Date.now(), staleSince: null });
            } catch (error) {
                if (period === this.period) failed(error);
            }
        },
    },
};
