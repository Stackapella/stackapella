// Admin > Choir groups (docs/choir-tracks-plan.md, "How we'll know"; contract: admin.groups.list): the groups and
// how much their singers practise their own songs, week by week, so stage 1 can be read ("3 send a song and their
// singers practise it in the week before rehearsal"). A plain table, newest groups first as the server orders
// them (singers over the last two weeks, then the newest): each group's name, director, members and songs, and its
// last 8 weeks as a small bar of singers, with this week's singers and the 8 weeks' takes and scored runs. Totals
// only: never which member. A group paused because its leader's Plus ended (docs/pricing-plan.md, top: readOnly
// true) is tagged, and the paused are counted.

import { api } from '../api.js';
import { formatDate, formatNumber, t, tk } from '../i18n.js';
import { Field, StatusChip } from '../components/form.js';
import { Modal, toast } from '../components/ui.js';
import { ChangeSheet, errorsFrom, LoadFailed, refused, zoneName } from './common.js';
import { countries, POSTAL_REQUIRED } from '../countries.js';

const week = (date) => formatDate(`${date}T12:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const sum = (weeks, key) => weeks.reduce((n, w) => n + (w[key] ?? 0), 0);

/** A group's last 8 weeks as bars of singers, each against the group's members (how much of the choir sang). */
const WeekBars = {
    props: { group: { type: Object, required: true } },
    setup: () => ({ week }),
    template: `
        <span class="inline-flex h-10 shrink-0 items-end gap-1" role="img" :aria-label="label" data-group-weeks>
            <span v-for="w in group.weeks" :key="w.week" class="w-2.5 rounded-sm" :class="w.singers ? 'bg-accent' : 'bg-raised'" :style="{ height: height(w) }" :title="t('admin.choirGroups.weekTitle', { week: week(w.week), singers: w.singers, takes: w.takes, scores: w.scores })" :data-week="w.week" :data-singers="w.singers"></span>
        </span>`,
    computed: {
        label() {
            return t('admin.choirGroups.weeksLabel', { singers: this.group.weeks.map((w) => w.singers).join(', '), members: this.group.members });
        },
    },
    methods: {
        // A week nobody sang is a sliver, so the eight still read as weeks; a week the whole choir sang is full height.
        height(w) {
            if (!w.singers) return '3px';
            return `${Math.max(20, Math.round((100 * w.singers) / Math.max(1, this.group.members, w.singers)))}%`;
        },
    },
};

const PLAN_STATUS = {
    trial: { label: tk('admin.choirGroups.plan.status.trial'), tone: 'info' },
    active: { label: tk('admin.choirGroups.plan.status.active'), tone: 'good' },
    past_due: { label: tk('admin.choirGroups.plan.status.pastDue'), tone: 'warn' },
    canceled: { label: tk('admin.choirGroups.plan.status.canceled'), tone: 'warn' },
    paused: { label: tk('admin.choirGroups.plan.status.paused'), tone: 'bad' },
    off: { label: tk('admin.choirGroups.plan.status.off'), tone: 'muted' }, // choir plans switched off
};
// The founding invoice's states, as Admin says them (the words checker reads each key).
const FOUNDING_STATUS = { open: tk('admin.choirGroups.plan.founding.status.open'), paid: tk('admin.choirGroups.plan.founding.status.paid'), void: tk('admin.choirGroups.plan.founding.status.void'), uncollectible: tk('admin.choirGroups.plan.founding.status.uncollectible') };
const PLAN_NAMES = { choir_25: tk('admin.choirGroups.plan.name.choir_25'), choir_60: tk('admin.choirGroups.plan.name.choir_60'), larger: tk('admin.choirGroups.plan.name.larger'), founding: tk('admin.choirGroups.plan.name.founding') };

/**
 * A group's choir plan for staff (admin.groups.plan.show; docs/plus-sales-plan.md section 1): where it stands, the
 * director's one trial (from which group, its rehearsal, its end), an invoice's due date, and Stripe's page. Staff set a
 * larger choir's plan or the founding season's by hand, or end one set by hand, in sudo with a reason.
 */
const PlanSheet = {
    components: { ChangeSheet, Field, Modal, StatusChip },
    props: { group: { type: Object, required: true }, me: { type: Object, required: true } },
    emits: ['close'],
    data: () => ({ info: null, failed: false, acting: null, plan: 'larger', limit: 120, until: '', busy: false, errors: null,
        // The founding season's invoice (admin.groups.founding.create): who's billed, where, and in what currency.
        found: { currency: 'usd', billingEmail: '', organisation: '', po: '', country: '', postalCode: '', line1: '', city: '' } }),
    setup: () => ({ PLAN_STATUS, PLAN_NAMES, FOUNDING_STATUS, formatNumber, COUNTRIES: countries(), FOUNDING_FIELDS: ['currency', 'billingEmail', 'organisation', 'po', 'billingAddress.country', 'billingAddress.postalCode', 'billingAddress.line1', 'billingAddress.city'] }),
    template: `
        <Modal :title="t('admin.choirGroups.plan.title', { name: group.name })" @close="$emit('close')">
            <div class="space-y-5" data-admin-plan>
                <p v-if="failed" class="text-bad" role="alert">{{ t('admin.choirGroups.plan.failed') }}</p>
                <p v-else-if="!info" class="text-muted" role="status">{{ t('admin.loading') }}</p>
                <template v-else>
                    <div class="space-y-1">
                        <p class="flex flex-wrap items-center gap-2"><StatusChip :tone="(PLAN_STATUS[p.status] ?? PLAN_STATUS.trial).tone" :label="t((PLAN_STATUS[p.status] ?? PLAN_STATUS.trial).label)" :data-admin-plan-status="p.status" /><span v-if="PLAN_NAMES[p.plan]" class="font-semibold text-cream" data-admin-plan-name>{{ t(PLAN_NAMES[p.plan]) }}</span><span class="tabular-nums text-cream" data-admin-plan-used>{{ t('admin.choirGroups.plan.used', { used: formatNumber(p.used ?? 0), limit: formatNumber(p.limit ?? 0) }) }}</span></p>
                        <p class="text-sm text-muted">{{ t('admin.choirGroups.plan.director', { name: info.group.director?.name ?? '' }) }}<template v-if="info.startedAt"> · {{ t('admin.choirGroups.plan.since', { date: day(info.startedAt) }) }}</template><template v-if="p.endsAt"> · {{ t('admin.choirGroups.plan.ends', { date: day(p.endsAt) }) }}</template></p>
                        <p v-if="p.invoiced" class="text-sm text-cream" data-admin-plan-invoice>{{ info.invoiceDueAt ? t('admin.choirGroups.plan.invoiceDue', { date: day(info.invoiceDueAt) }) : t('admin.choirGroups.plan.invoiced') }}</p>
                        <p v-if="info.override" class="text-sm text-cream" data-admin-plan-override>{{ info.override.until ? t('admin.choirGroups.plan.byHandUntil', { plan: t(PLAN_NAMES[info.override.plan]), limit: formatNumber(info.override.limit ?? 60), date: day(info.override.until) }) : t('admin.choirGroups.plan.byHand', { plan: t(PLAN_NAMES[info.override.plan]), limit: formatNumber(info.override.limit ?? 60) }) }}</p>
                        <a v-if="info.stripeUrl" :href="info.stripeUrl" target="_blank" rel="noopener noreferrer" class="link inline-flex min-h-11 items-center text-sm" data-admin-plan-stripe>{{ t('admin.choirGroups.plan.stripe') }}</a>
                        <!-- The founding season's invoice, once sent: where it stands, and Stripe's page for it. -->
                        <p v-if="info.founding" class="flex flex-wrap items-center gap-x-3 text-sm text-cream" :data-admin-plan-founding="info.founding.status"><span>{{ FOUNDING_STATUS[info.founding.status] ? t(FOUNDING_STATUS[info.founding.status]) : info.founding.status }}</span><a v-if="info.founding.hostedUrl" :href="info.founding.hostedUrl" target="_blank" rel="noopener noreferrer" class="link inline-flex min-h-11 items-center" data-admin-plan-founding-link>{{ t('admin.choirGroups.plan.founding.open') }}</a></p>
                    </div>
                    <!-- The director's one trial: from which group, counted from which rehearsal, to when. -->
                    <dl v-if="info.trial" class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl bg-raised p-3 text-sm" data-admin-plan-trial>
                        <dt class="text-muted">{{ t('admin.choirGroups.plan.trialFrom') }}</dt><dd class="text-cream"><span translate="no">{{ info.trial.firstGroup ?? group.name }}</span>, {{ day(info.trial.startedAt) }}</dd>
                        <dt class="text-muted">{{ t('admin.choirGroups.plan.trialRehearsal') }}</dt><dd class="text-cream">{{ info.trial.rehearsalOn ? day(info.trial.rehearsalOn + 'T12:00:00Z') : t('admin.choirGroups.plan.noRehearsal') }}</dd>
                        <dt class="text-muted">{{ t('admin.choirGroups.plan.trialEnds') }}</dt><dd class="text-cream">{{ day(info.trial.endsAt) }}</dd>
                    </dl>
                    <div class="flex flex-wrap justify-end gap-3">
                        <button v-if="info.override" type="button" class="btn-secondary btn-sm" data-admin-plan-end @click="acting = 'none'">{{ t('admin.choirGroups.plan.end') }}</button>
                        <button v-if="canFound" type="button" class="btn-secondary btn-sm" data-admin-plan-founding-send @click="openFounding">{{ t('admin.choirGroups.plan.founding.send') }}</button>
                        <button type="button" class="btn-secondary btn-sm" data-admin-plan-set @click="openSet">{{ t('admin.choirGroups.plan.set') }}</button>
                    </div>
                </template>
            </div>
        </Modal>
        <ChangeSheet v-if="acting" :title="sheetTitle" :me="me" :busy="busy" :errors="errors" :fields="acting === 'founding' ? FOUNDING_FIELDS : ['plan', 'limit', 'until']" :confirm-label="confirmLabel" @close="acting = null; errors = null" @confirm="act">
            <template v-if="acting === 'founding'">
                <p class="text-sm text-cream" data-admin-founding-summary>{{ t('admin.choirGroups.plan.founding.summary', { amount: foundingAmount, email: found.billingEmail.trim() || t('admin.choirGroups.plan.founding.theContact') }) }}</p>
                <Field :label="t('admin.choirGroups.plan.founding.currency')" :error="errors?.currency" required v-slot="f">
                    <select :id="f.id" v-model="found.currency" class="input w-44" required data-admin-founding-currency><option value="usd">{{ t('admin.choirGroups.plan.founding.currencyUsd') }}</option><option value="eur">{{ t('admin.choirGroups.plan.founding.currencyEur') }}</option><option value="gbp">{{ t('admin.choirGroups.plan.founding.currencyGbp') }}</option></select>
                </Field>
                <Field :label="t('admin.choirGroups.plan.founding.email')" :help="t('admin.choirGroups.plan.founding.emailHelp')" :error="errors?.billingEmail" required v-slot="f">
                    <input :id="f.id" v-model="found.billingEmail" type="email" autocomplete="off" maxlength="254" required class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-admin-founding-email />
                </Field>
                <Field :label="t('admin.choirGroups.plan.founding.organisation')" :help="t('admin.choirGroups.plan.founding.organisationHelp')" :error="errors?.organisation" v-slot="f">
                    <input :id="f.id" v-model="found.organisation" type="text" maxlength="100" class="input" :aria-describedby="f.describedby" data-admin-founding-organisation />
                </Field>
                <Field :label="t('admin.choirGroups.plan.founding.po')" :error="errors?.po" v-slot="f">
                    <input :id="f.id" v-model="found.po" type="text" maxlength="64" class="input w-44" data-admin-founding-po />
                </Field>
                <Field :label="t('admin.choirGroups.plan.founding.country')" :help="t('admin.choirGroups.plan.founding.countryHelp')" :error="errors?.['billingAddress.country']" required v-slot="f">
                    <select :id="f.id" v-model="found.country" class="input" required :aria-describedby="f.describedby" data-admin-founding-country><option value="" disabled>{{ t('admin.choirGroups.plan.founding.pickCountry') }}</option><option v-for="c in COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option></select>
                </Field>
                <div class="grid gap-x-4 sm:grid-cols-2">
                    <Field :label="t('admin.choirGroups.plan.founding.postalCode')" :error="errors?.['billingAddress.postalCode']" :required="postalNeeded" v-slot="f">
                        <input :id="f.id" v-model="found.postalCode" type="text" maxlength="20" autocomplete="off" class="input" :required="postalNeeded" data-admin-founding-postal />
                    </Field>
                    <Field :label="t('admin.choirGroups.plan.founding.city')" :error="errors?.['billingAddress.city']" v-slot="f">
                        <input :id="f.id" v-model="found.city" type="text" maxlength="100" autocomplete="off" class="input" data-admin-founding-city />
                    </Field>
                </div>
                <Field :label="t('admin.choirGroups.plan.founding.line1')" :error="errors?.['billingAddress.line1']" v-slot="f">
                    <input :id="f.id" v-model="found.line1" type="text" maxlength="200" autocomplete="off" class="input" data-admin-founding-line1 />
                </Field>
            </template>
            <template v-else-if="acting === 'set'">
                <Field :label="t('admin.choirGroups.plan.which')" :error="errors?.plan" required v-slot="f">
                    <select :id="f.id" v-model="plan" class="input" required data-admin-plan-which><option value="larger">{{ t(PLAN_NAMES.larger) }}</option><option value="founding">{{ t(PLAN_NAMES.founding) }}</option></select>
                </Field>
                <Field :label="t('admin.choirGroups.plan.limit')" :help="plan === 'founding' ? t('admin.choirGroups.plan.limitFounding') : ''" :error="errors?.limit" :required="plan === 'larger'" v-slot="f">
                    <input :id="f.id" v-model.number="limit" type="number" min="1" class="input w-32" :aria-describedby="f.describedby" data-admin-plan-limit />
                </Field>
                <Field :label="t('admin.choirGroups.plan.until')" :help="t('admin.choirGroups.plan.untilHelp')" :error="errors?.until" v-slot="f">
                    <input :id="f.id" v-model="until" type="date" class="input w-44" :aria-describedby="f.describedby" data-admin-plan-until />
                </Field>
            </template>
            <p v-else class="text-sm text-muted">{{ t('admin.choirGroups.plan.endHint') }}</p>
        </ChangeSheet>`,
    computed: {
        p() {
            return this.info?.plan ?? {};
        },
        /** One founding invoice a choir: offered while its price is set and none is open or paid. */
        canFound() {
            return Boolean(this.info?.foundingOffer?.ready) && !['open', 'paid'].includes(this.info?.founding?.status);
        },
        foundingAmount() {
            const cents = this.info?.foundingOffer?.amounts?.[this.found.currency] ?? 0;
            // A whole amount with no cents, as every price is written ("$99", not "$99.00").
            return formatNumber(cents / 100, { style: 'currency', currency: this.found.currency.toUpperCase(), ...(cents % 100 === 0 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) });
        },
        postalNeeded() {
            return POSTAL_REQUIRED.includes(this.found.country);
        },
        sheetTitle() {
            return { none: t('admin.choirGroups.plan.endTitle'), founding: t('admin.choirGroups.plan.founding.title'), set: t('admin.choirGroups.plan.setTitle') }[this.acting];
        },
        confirmLabel() {
            if (this.acting === 'founding') return t('admin.choirGroups.plan.founding.go', { amount: this.foundingAmount });
            return this.acting === 'none' ? t('admin.choirGroups.plan.endGo') : t('admin.choirGroups.plan.setGo');
        },
    },
    created() {
        this.load();
    },
    methods: {
        day: (iso) => formatDate(iso, { dateStyle: 'medium' }),
        async load() {
            try {
                this.info = (await api.admin.groups.plan.show(this.group.id)).data;
            } catch (error) {
                console.warn('The group plan did not load', error);
                this.failed = true;
            }
        },
        openSet() {
            this.plan = this.info.override?.plan ?? 'larger';
            this.limit = this.info.override?.limit ?? 120;
            this.until = this.info.override?.until?.slice(0, 10) ?? '';
            this.acting = 'set';
        },
        /** The director's country is chosen each time: staff's own browser says nothing about where the choir is. */
        openFounding() {
            this.found = { currency: 'usd', billingEmail: '', organisation: '', po: '', country: '', postalCode: '', line1: '', city: '' };
            this.errors = null;
            this.acting = 'founding';
        },
        async sendFounding(reason) {
            const f = this.found;
            const body = { currency: f.currency, billingEmail: f.billingEmail.trim(), organisation: f.organisation.trim() || null, po: f.po.trim() || null, reason,
                billingAddress: { country: f.country, postalCode: f.postalCode.trim() || null, line1: f.line1.trim() || null, city: f.city.trim() || null } };
            this.info = (await api.admin.groups.plan.founding(this.group.id, body)).data;
            toast(t('admin.choirGroups.plan.founding.sent'));
        },
        async act(reason) {
            this.busy = true;
            this.errors = null;
            try {
                if (this.acting === 'founding') {
                    await this.sendFounding(reason);
                    this.acting = null;
                    return;
                }
                const body = this.acting === 'none' ? { plan: 'none', reason } : { plan: this.plan, limit: this.limit || null, until: this.until ? `${this.until}T23:59:59Z` : null, reason };
                this.info = (await api.admin.groups.plan.update(this.group.id, body)).data;
                toast(this.acting === 'none' ? t('admin.choirGroups.plan.ended') : t('admin.choirGroups.plan.saved'));
                this.acting = null;
            } catch (error) {
                const fields = errorsFrom(error);
                if (fields) this.errors = fields;
                else {
                    refused(error);
                    this.errors = {};
                }
            } finally {
                this.busy = false;
            }
        },
    },
};

export const ChoirGroupsSection = {
    components: { LoadFailed, PlanSheet, StatusChip, WeekBars },
    props: { me: { type: Object, required: true } },
    data: () => ({ report: null, failed: false, planOf: null }),
    setup: () => ({ formatNumber, zoneName }),
    template: `
        <section class="space-y-6" aria-labelledby="choir-groups-h" data-choir-groups>
            <div>
                <h1 id="choir-groups-h" class="t-title text-cream">{{ t('admin.choirGroups.title') }}</h1>
                <p class="mt-1 text-sm text-muted">{{ report ? t('admin.choirGroups.intro', { shown: groups.length, total: report.total, zone: zoneName(report.timezone) }) : t('admin.choirGroups.introLoading') }}<template v-if="report?.paused"> {{ t('admin.choirGroups.pausedCount', { count: report.paused }) }}</template></p>
            </div>
            <LoadFailed v-if="failed" :message="failed" @retry="load" />
            <p v-else-if="!report" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <p v-else-if="!groups.length" class="card p-5 text-muted" data-choir-groups-none>{{ t('admin.choirGroups.none') }}</p>
            <template v-else>
                <!-- Wider screens: one table. -->
                <div class="card hidden overflow-x-auto p-4 sm:block md:p-5">
                    <table class="w-full text-sm" data-choir-groups-table>
                        <thead class="text-xs text-muted">
                            <tr class="border-b border-line">
                                <th scope="col" class="py-2 pe-2 text-start font-semibold">{{ t('admin.choirGroups.col.group') }}</th>
                                <th scope="col" class="px-2 py-2 text-start font-semibold">{{ t('admin.choirGroups.col.director') }}</th>
                                <th scope="col" class="px-2 py-2 text-end font-semibold">{{ t('admin.choirGroups.col.members') }}</th>
                                <th scope="col" class="px-2 py-2 text-end font-semibold">{{ t('admin.choirGroups.col.songs') }}</th>
                                <th scope="col" class="px-2 py-2 text-start font-semibold">{{ t('admin.choirGroups.col.weeks') }}</th>
                                <th scope="col" class="px-2 py-2 text-end font-semibold">{{ t('admin.choirGroups.col.thisWeek') }}</th>
                                <th scope="col" class="px-2 py-2 text-end font-semibold">{{ t('admin.choirGroups.col.takes') }}</th>
                                <th scope="col" class="ps-2 py-2 text-end font-semibold">{{ t('admin.choirGroups.col.scores') }}</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-line">
                            <tr v-for="g in groups" :key="g.id" :data-group="g.id">
                                <th scope="row" class="py-2.5 pe-2 text-start font-normal"><span class="flex flex-wrap items-center gap-x-2 font-semibold text-cream">{{ g.name }}<StatusChip v-if="paused(g)" tone="muted" :label="t('admin.choirGroups.paused')" data-paused /></span><span class="block text-xs text-muted">{{ t('admin.choirGroups.started', { date: formatDate(g.createdAt, { dateStyle: 'medium' }) }) }}</span><button type="button" class="link inline-flex min-h-11 items-center text-xs" :data-admin-plan-open="g.id" @click="planOf = g">{{ t('admin.choirGroups.plan.open') }}</button></th>
                                <td class="px-2 py-2.5 text-cream">{{ g.director?.name ?? '' }}</td>
                                <td class="px-2 py-2.5 text-end tabular-nums text-cream" data-col="members">{{ formatNumber(g.members) }}</td>
                                <td class="px-2 py-2.5 text-end tabular-nums text-cream" data-col="songs">{{ formatNumber(g.songs) }}</td>
                                <td class="px-2 py-2.5"><WeekBars :group="g" /></td>
                                <td class="px-2 py-2.5 text-end tabular-nums" data-col="thisWeek"><b class="text-cream">{{ formatNumber(thisWeek(g)) }}</b></td>
                                <td class="px-2 py-2.5 text-end tabular-nums text-cream" data-col="takes">{{ formatNumber(total(g, 'takes')) }}</td>
                                <td class="ps-2 py-2.5 text-end tabular-nums text-cream" data-col="scores">{{ formatNumber(total(g, 'scores')) }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <!-- Phones: a card a group, in the same order. -->
                <ul class="space-y-3 sm:hidden" data-choir-groups-cards>
                    <li v-for="g in groups" :key="g.id" class="card p-4" :data-group="g.id">
                        <div class="flex items-start justify-between gap-3">
                            <div class="min-w-0">
                                <p class="flex flex-wrap items-center gap-x-2 font-semibold text-cream">{{ g.name }}<StatusChip v-if="paused(g)" tone="muted" :label="t('admin.choirGroups.paused')" data-paused /></p>
                                <p class="text-sm text-muted">{{ g.director?.name ?? '' }} · {{ t('admin.choirGroups.started', { date: formatDate(g.createdAt, { dateStyle: 'medium' }) }) }}</p>
                                <button type="button" class="link inline-flex min-h-11 items-center text-sm" :data-admin-plan-open="g.id" @click="planOf = g">{{ t('admin.choirGroups.plan.open') }}</button>
                            </div>
                            <WeekBars :group="g" />
                        </div>
                        <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                            <div class="flex items-baseline justify-between gap-2"><dt class="text-muted">{{ t('admin.choirGroups.col.members') }}</dt><dd class="tabular-nums text-cream">{{ formatNumber(g.members) }}</dd></div>
                            <div class="flex items-baseline justify-between gap-2"><dt class="text-muted">{{ t('admin.choirGroups.col.songs') }}</dt><dd class="tabular-nums text-cream">{{ formatNumber(g.songs) }}</dd></div>
                            <div class="flex items-baseline justify-between gap-2"><dt class="text-muted">{{ t('admin.choirGroups.col.thisWeek') }}</dt><dd class="tabular-nums text-cream"><b>{{ formatNumber(thisWeek(g)) }}</b></dd></div>
                            <div class="flex items-baseline justify-between gap-2"><dt class="text-muted">{{ t('admin.choirGroups.col.takes') }}</dt><dd class="tabular-nums text-cream">{{ formatNumber(total(g, 'takes')) }}</dd></div>
                            <div class="flex items-baseline justify-between gap-2"><dt class="text-muted">{{ t('admin.choirGroups.col.scores') }}</dt><dd class="tabular-nums text-cream">{{ formatNumber(total(g, 'scores')) }}</dd></div>
                        </dl>
                    </li>
                </ul>
                <p class="text-xs text-muted">{{ t('admin.choirGroups.note') }}</p>
            </template>
            <PlanSheet v-if="planOf" :group="planOf" :me="me" @close="planOf = null" />
        </section>`,
    computed: {
        groups() {
            return this.report?.groups ?? [];
        },
    },
    created() {
        this.load();
    },
    methods: {
        formatDate,
        thisWeek: (g) => g.weeks.at(-1)?.singers ?? 0,
        paused: (g) => g.readOnly === true,
        total: (g, key) => sum(g.weeks, key),
        async load() {
            this.failed = false;
            this.report = null;
            try {
                this.report = (await api.admin.groups.list()).data;
            } catch (error) {
                console.warn('Choir groups did not load', error);
                this.failed = t('admin.choirGroups.failed');
            }
        },
    },
};
