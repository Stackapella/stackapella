// Choir plans on Growth (ai-backend, 2026-12-01; contract: admin.growth.choirPlans): the morning digest's choir plans
// table as it is, yesterday against a week before. Groups and trials started, trials running and ending, plans by card,
// invoices asked for and paid, founding seasons, each plan offer's shown and tapped, and the revenue a year by currency.
// Admins only (it carries revenue: a Growth viewer gets 403). The table's words are the digest's own, from the server.
// Anonymous counts and totals only: nothing about anyone.

import { api } from '../api.js';
import { formatDate, t } from '../i18n.js';
import { LoadFailed } from './common.js';

const TONES = { good: 'text-good', bad: 'text-bad', flat: 'text-muted' };

export const GrowthChoirPlans = {
    components: { LoadFailed },
    // `me`: admin.me's, from the shell (Growth's own prop).
    props: { me: { type: Object, default: null } },
    data: () => ({ report: null, failed: false }),
    template: `
        <section v-if="shown" class="card space-y-4 p-5 md:p-6" aria-labelledby="growth-choir-plans-h" data-growth-choir-plans>
            <div class="space-y-1">
                <h2 id="growth-choir-plans-h" class="text-lg font-semibold text-cream">{{ report?.table?.title || t('admin.growth.choirPlans.title') }}</h2>
                <p class="t-hint">{{ report ? t('admin.growth.choirPlans.sub', { date: day(report.day) }) : t('admin.loading') }}</p>
            </div>
            <LoadFailed v-if="failed" :message="t('admin.growth.choirPlans.failed')" @retry="load" />
            <div v-else-if="report?.table" class="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] md:-mx-6 md:px-6">
                <table class="w-full text-sm" :class="report.table.wrap ? '' : 'min-w-[32rem]'" data-choir-plans-table>
                    <thead><tr class="border-b border-edge">
                        <th v-for="(h, i) in report.table.head" :key="i" scope="col" class="py-2 t-section" :class="i ? 'px-2 text-end' : 'pe-3 text-start'">{{ h }}</th>
                    </tr></thead>
                    <tbody>
                        <tr v-for="(row, r) in report.table.rows" :key="r" class="border-b border-edge/60 last:border-0" data-choir-plans-row>
                            <template v-for="(cell, c) in row" :key="c">
                                <th v-if="c === 0" scope="row" class="py-2 pe-3 text-start font-medium text-cream" :class="report.table.wrap ? '' : 'whitespace-nowrap'">{{ cell }}</th>
                                <td v-else class="px-2 py-2 text-end" :class="cellClass(r, c)" :data-tone="c === report.table.toneColumn ? report.table.tones?.[r] ?? null : null">{{ cell }}</td>
                            </template>
                        </tr>
                    </tbody>
                </table>
            </div>
            <p v-else-if="report" class="text-muted" data-choir-plans-off>{{ t('admin.growth.choirPlans.off') }}</p>
            <p v-if="report?.table?.note" class="t-hint" data-choir-plans-note>{{ report.table.note }}</p>
        </section>`,
    computed: {
        /** Admins only: the table carries revenue, which a Growth viewer isn't shown (the server answers them 403). */
        shown() {
            return this.me?.role === 'admin';
        },
    },
    created() {
        if (this.shown) this.load();
    },
    methods: {
        day: (date) => (date ? formatDate(`${date}T12:00:00Z`, { weekday: 'short', month: 'short', day: 'numeric' }) : ''),
        cellClass(r, c) {
            const table = this.report.table;
            const number = (table.numbers ?? []).includes(c) ? 'tabular-nums' : '';
            const tone = c === table.toneColumn ? TONES[table.tones?.[r]] ?? 'text-cream' : 'text-cream';
            return `${number} ${tone}`;
        },
        async load() {
            this.failed = false;
            try {
                this.report = (await api.admin.growth.choirPlans()).data;
            } catch (error) {
                console.warn('Growth: choir plans did not load', error);
                this.failed = true;
            }
        },
    },
};
