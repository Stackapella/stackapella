// The first week on Growth (docs/first-week-plan.md, "How we'd read it"; contract: admin.growth.firstWeek): back the
// next day, in week one and on day 7 against the new devices each can follow, beside the period before, then the first
// week's own counts (your chord again, the skill line's change, day one beside day seven, the first harmony line).
// Counts under the floor say "too few". Anonymous daily counts only: numbers, nothing about anyone.

import { api } from '../api.js';
import { formatDate, formatNumber, t, tk } from '../i18n.js';
import { CsvLink, LoadFailed, zoneName } from './common.js';

export const WEEK_PERIODS = ['14d', '28d'];
const PERIOD_WORDS = { '14d': tk('admin.growth.week.period.14d'), '28d': tk('admin.growth.week.period.28d') };
const BACK_WORDS = { back_d1: tk('admin.growth.week.back.d1'), back_w1: tk('admin.growth.week.back.w1'), back_d7: tk('admin.growth.week.back.d7') };
const COUNT_WORDS = {
    chord_again_shown: tk('admin.growth.week.count.chordShown'), chord_again_done: tk('admin.growth.week.count.chordDone'), chord_again_up: tk('admin.growth.week.count.chordUp'),
    skill_up_shown: tk('admin.growth.week.count.skillUp'), week_then_now_shown: tk('admin.growth.week.count.thenNowShown'), week_then_now_played: tk('admin.growth.week.count.thenNowPlayed'),
    week_cal_add: tk('admin.growth.week.count.calAdd'), 'h1_shown:chord': tk('admin.growth.week.count.h1Chord'), 'h1_shown:home': tk('admin.growth.week.count.h1Home'),
    h1_open: tk('admin.growth.week.count.h1Open'), h1_done: tk('admin.growth.week.count.h1Done'),
};

const day = (date) => formatDate(`${date}T12:00:00Z`, { month: 'short', day: 'numeric' });
const pct = (rate) => `${formatNumber(Math.round(rate * 1000) / 10)}%`;

export const GrowthFirstWeek = {
    components: { CsvLink, LoadFailed },
    data: () => ({ shown: '14d', report: null, failed: false, loading: false }),
    template: `
        <section class="card space-y-5 p-5 md:p-6" aria-labelledby="growth-week-h" data-growth-week>
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0 space-y-1">
                    <h2 id="growth-week-h" class="text-lg font-semibold text-cream">{{ t('admin.growth.week.title') }}</h2>
                    <p class="t-hint">{{ report ? t('admin.growth.week.sub', { from: day(report.from), to: day(report.to), zone: zoneName(report.timezone), floor: report.floor }) : t('admin.growth.week.subLoading') }}</p>
                </div>
                <CsvLink page="first-week" :params="{ period: shown }" class="ms-auto" />
                <div class="seg seg-inset" role="radiogroup" :aria-label="t('admin.growth.week.period.label')">
                    <button v-for="p in WEEK_PERIODS" :key="p" type="button" role="radio" class="seg-option" :aria-checked="shown === p ? 'true' : 'false'" :data-week-period="p" @click="pick(p)">{{ t(PERIOD_WORDS[p]) }}</button>
                </div>
            </div>
            <LoadFailed v-if="failed" :message="t('admin.growth.week.failed')" @retry="load" />
            <template v-else-if="report">
                <dl class="hairline-grid grid-cols-1 overflow-hidden rounded-2xl border border-edge sm:grid-cols-3" data-week-back :aria-busy="loading ? 'true' : null">
                    <div v-for="row in report.back" :key="row.kind" class="flex min-w-0 flex-col gap-1 p-4" :data-week-back-row="row.kind">
                        <dt class="t-section">{{ t(BACK_WORDS[row.kind]) }}</dt>
                        <dd class="text-3xl font-bold tabular-nums text-cream" data-n>{{ row.rate === null ? t('admin.growth.week.few') : pct(row.rate) }}</dd>
                        <dd class="t-hint">{{ row.n === null ? t('admin.growth.week.few') : t('admin.growth.week.of', { n: formatNumber(row.n), devices: formatNumber(row.newDevices) }) }}</dd>
                        <dd class="text-sm tabular-nums text-muted" data-before>{{ row.before?.rate === null || row.before?.rate === undefined ? t('admin.growth.week.beforeNone') : t('admin.growth.week.before', { rate: pct(row.before.rate) }) }}</dd>
                    </div>
                </dl>
                <div class="space-y-2">
                    <h3 class="t-section">{{ t('admin.growth.week.counts') }}</h3>
                    <ul class="divide-y divide-line rounded-2xl border border-edge" data-week-counts>
                        <li v-for="row in report.counts" :key="row.kind" class="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm" :data-week-count="row.kind">
                            <span class="min-w-0 text-cream">{{ COUNT_WORDS[row.kind] ? t(COUNT_WORDS[row.kind]) : row.kind }}</span>
                            <span class="shrink-0 tabular-nums" :class="row.n === null ? 'text-subtle' : 'text-cream'">{{ row.n === null ? t('admin.growth.week.few') : formatNumber(row.n) }}<span v-if="row.before !== null && row.before !== undefined" class="ms-2 text-muted">{{ t('admin.growth.week.beforeN', { n: formatNumber(row.before) }) }}</span></span>
                        </li>
                    </ul>
                </div>
            </template>
            <p v-else class="text-muted" role="status">{{ t('admin.loading') }}</p>
        </section>`,
    setup: () => ({ WEEK_PERIODS, PERIOD_WORDS, BACK_WORDS, COUNT_WORDS, day, pct, zoneName, formatNumber }),
    created() {
        this.load();
    },
    methods: {
        pick(period) {
            if (this.shown === period) return;
            this.shown = period;
            this.load();
        },
        async load() {
            this.loading = true;
            this.failed = false;
            try {
                this.report = (await api.admin.growth.firstWeek({ period: this.shown })).data;
            } catch (error) {
                console.warn('The first week card did not load', error);
                this.failed = true;
            } finally {
                this.loading = false;
            }
        },
    },
};
