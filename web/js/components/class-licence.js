// The class licence, the app's side (docs/class-license-plan.md; contract/api.md "Class licences"; behind auth.config's
// `classLicense`). On a teacher's class codes page: their licences and student places, Buy a class licence (a sheet: the
// price in their currency, then card through Stripe or an invoice or purchase order), and Billing (Stripe's portal,
// where the Checkout terms send them to cancel). Back from Checkout (?licence=bought) the list is read until it holds.

import { api } from '../api.js';
import { count } from '../usage.js';
import { formatNumber, t, tk } from '../i18n.js';
import { account } from '../stores/account.js';
import { clearStripeLink, guessCurrency, loadPrices, openStripe, plan, portal, stripeLink } from '../stores/plan.js';
import { StripeLink } from './stripe-link.js';
import { BillingFields, dayWithYear } from './choir-plan.js';
import { Modal, toast } from './ui.js';
import { session as tabStorage } from '../storage.js';
import { POSTAL_REQUIRED, likelyCountry } from '../countries.js';

const REFUSED = {
    school_not_approved: tk('school.licence.refused.notApproved'),
    email_unverified: tk('school.error.email'),
    adult_required: tk('school.error.adult'),
    paused: tk('school.licence.refused.paused'),
    rate_limited: tk('groups.plan.refused.rateLimited'),
    offline: tk('common.offline'),
};
const refusal = (error) => t(REFUSED[error?.code] ?? tk('school.error.other'));
/** How often, and how many times, the list is read after Checkout until the new licence holds. */
const POLL_MS = 2000;
const POLL_TRIES = 15;
/** This tab's licences held as it left for Checkout, so the return knows when the new one holds. */
const HELD = 'stackapella.licenceHeld';

/** Whether class licences are on here. */
export const licencesOn = () => !!account.config?.classLicense;

/** A licence's state, said in a line: renewing, ending, its invoice due, or what's wrong. */
export function licenceLine(l) {
    if (l.status === 'past_due') return t('school.licence.pastDue');
    if (l.status === 'unpaid') return t('school.licence.unpaid');
    if (l.status === 'ended') return t('school.licence.ended', { date: dayWithYear(l.endsAt) });
    if (l.status === 'canceled') return t('school.licence.ends', { date: dayWithYear(l.endsAt) });
    if (l.invoiceDueAt) return t('school.licence.invoiceDue', { date: dayWithYear(l.invoiceDueAt) });
    return t('school.licence.renews', { date: dayWithYear(l.renewsAt) });
}

/** Buy a class licence: the price in a currency they choose, then card (Stripe Checkout) or invoice. */
export const LicenceSheet = {
    components: { BillingFields, Modal, StripeLink },
    // held: the licences they hold now, kept as they leave for Checkout.
    props: { prices: { type: Array, required: true }, held: { type: Number, default: 0 } },
    emits: ['close', 'bought'],
    setup: () => ({ stripeLink }),
    data: () => ({ currency: null, step: 'choose', consent: false, busy: false, error: null, po: '', organisation: '', billingEmail: '', country: '', postalCode: '', line1: '', city: '', errors: {} }),
    template: `
        <Modal sheet :title="t('school.licence.buyTitle')" :lead="t('school.licence.buyLead')" @close="$emit('close')">
            <div class="space-y-5" data-licence-sheet>
                <div v-if="prices.length > 1" class="grid gap-2 sm:grid-cols-3" role="radiogroup" :aria-label="t('school.licence.currency')">
                    <button v-for="p in prices" :key="p.currency" type="button" role="radio" class="flex min-h-[56px] flex-col justify-center rounded-xl border-[1.5px] px-4 py-2 text-start transition-colors"
                        :class="currency === p.currency ? 'border-accent bg-accent/10' : 'border-line hover:border-muted hover:bg-raised'" :aria-checked="currency === p.currency ? 'true' : 'false'" :tabindex="currency === p.currency ? 0 : -1" :data-licence-currency="p.currency" @click="currency = p.currency" @keydown="arrow($event, p)">
                        <span class="tabular-nums font-semibold text-cream" data-licence-price>{{ t('groups.plan.perYear', { price: p.price }) }}</span>
                        <span class="text-xs text-muted">{{ p.currency.toUpperCase() }}</span>
                    </button>
                </div>
                <p v-else-if="prices.length" class="tabular-nums font-semibold text-cream" data-licence-price>{{ t('groups.plan.perYear', { price: prices[0].price }) }}</p>
                <label v-if="consentNeeded" class="check-row" data-licence-consent><input v-model="consent" type="checkbox" class="checkbox" /><span class="text-sm">{{ consentWords }}</span></label>
                <form v-if="step === 'invoice'" class="space-y-4" novalidate data-licence-invoice-form @submit.prevent="invoice">
                    <p class="text-sm text-muted">{{ t('school.licence.invoiceHint') }}</p>
                    <BillingFields v-model:billingEmail="billingEmail" v-model:organisation="organisation" v-model:country="country" v-model:postalCode="postalCode" v-model:line1="line1" v-model:city="city" v-model:po="po" :errors="errors" />
                    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
                    <div class="flex flex-wrap items-center justify-end gap-3">
                        <button type="button" class="btn-secondary" @click="step = 'choose'">{{ t('common.back') }}</button>
                        <button type="submit" class="btn-primary" :disabled="!ready || !billingEmail.trim() || !country || (postalRequired && !postalCode.trim())" :aria-disabled="busy ? 'true' : null" data-licence-invoice-send>{{ t('groups.plan.invoiceSend') }}</button>
                    </div>
                </form>
                <template v-else>
                    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
                    <div class="space-y-2">
                        <StripeLink at="licence" />
                        <button v-if="stripeLink.at !== 'licence'" type="button" class="btn-primary w-full justify-center" :disabled="!ready || busy" data-licence-card @click="card">{{ t('groups.plan.card') }}</button>
                        <button type="button" class="link inline-flex min-h-11 items-center text-sm" :disabled="!currency" data-licence-invoice @click="openInvoice">{{ t('groups.plan.invoice') }}</button>
                    </div>
                    <p class="t-hint">{{ t('school.licence.renewsEach') }}</p>
                </template>
            </div>
        </Modal>`,
    computed: {
        consentNeeded: () => !!plan.prices?.startNowConsent,
        consentWords: () => plan.prices?.startNowWords?.text || t('plus.startNow'),
        ready() {
            return !!this.currency && (!this.consentNeeded || this.consent);
        },
        postalRequired() {
            return POSTAL_REQUIRED.includes(this.country);
        },
    },
    watch: {
        // Another currency is another Checkout: the link to the first goes.
        currency: () => clearStripeLink('licence'),
    },
    async created() {
        this.billingEmail = account.me?.email ?? '';
        const guess = guessCurrency();
        this.currency = (this.prices.find((p) => p.currency === guess) ?? this.prices[0])?.currency ?? null;
        // The start-now consent and its words are the account's, as for Plus and the choir plans.
        await loadPrices().catch((error) => console.warn('The prices did not load', error));
    },
    methods: {
        /** Arrow keys move through the currencies, choosing each, as a radio group does. */
        arrow(event, p) {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            const at = this.prices.findIndex((x) => x.currency === p.currency);
            const next = this.prices[(at + step + this.prices.length) % this.prices.length];
            this.currency = next.currency;
            this.$nextTick(() => document.querySelector(`[data-licence-sheet] [data-licence-currency="${next.currency}"]`)?.focus());
        },
        fail(error) {
            if (error?.code === 'validation_failed') {
                const e = error.errors ?? {};
                this.errors = { billingEmail: e.billingEmail?.[0], po: e.po?.[0], organisation: e.organisation?.[0], country: e['billingAddress.country']?.[0], postalCode: e['billingAddress.postalCode']?.[0], line1: e['billingAddress.line1']?.[0], city: e['billingAddress.city']?.[0] };
                this.error = e.startNowConsent?.[0] ?? e.currency?.[0] ?? (Object.values(this.errors).some(Boolean) ? null : refusal(error));
                this.$nextTick(() => document.querySelector('[data-licence-invoice-form] [aria-invalid="true"]')?.focus());
            } else this.error = refusal(error);
        },
        async card() {
            count('class_license_tap:card');
            this.busy = true;
            this.error = null;
            try {
                tabStorage.set(HELD, String(this.held));
                const { data } = await api.school.licenses.checkout({ currency: this.currency, startNowConsent: this.consentNeeded ? this.consent : false });
                await openStripe(data.url, 'licence');
            } catch (error) {
                this.fail(error);
            } finally {
                this.busy = false;
            }
        },
        openInvoice() {
            count('class_license_tap:invoice');
            this.error = null;
            if (!this.country) this.country = likelyCountry(this.currency);
            this.step = 'invoice';
        },
        async invoice() {
            if (this.busy) return;
            this.busy = true;
            this.error = null;
            this.errors = {};
            const or = (value) => value.trim() || null;
            try {
                const { data } = await api.school.licenses.invoice({ currency: this.currency, po: or(this.po), organisation: or(this.organisation), billingEmail: this.billingEmail.trim(), billingAddress: { country: this.country, postalCode: or(this.postalCode), line1: or(this.line1), city: or(this.city) }, startNowConsent: this.consentNeeded ? this.consent : false });
                this.$emit('bought', data);
                toast(t('school.licence.invoiced', { email: this.billingEmail.trim() }));
                this.$emit('close');
            } catch (error) {
                this.fail(error);
            } finally {
                this.busy = false;
            }
        },
    },
};

/** The class codes page's licences: what they hold, their places, Buy a class licence and Billing. */
export const LicencePanel = {
    components: { LicenceSheet, StripeLink },
    data: () => ({ list: null, buying: false, waiting: false }),
    setup: () => ({ formatNumber, licenceLine }),
    template: `
        <section class="card space-y-4 p-5" aria-labelledby="licences-h" data-licences>
            <h2 id="licences-h" class="text-lg font-bold text-cream">{{ t('school.licence.title') }}</h2>
            <p class="text-sm text-muted">{{ t('school.licence.lead', { seats: formatNumber(list?.seatsEach ?? 60) }) }}</p>
            <p v-if="!list" class="text-sm text-muted" role="status">{{ t('common.loading') }}</p>
            <template v-else>
                <ul v-if="list.licences.length" class="space-y-2">
                    <li v-for="l in list.licences" :key="l.id" class="text-sm" :data-licence="l.id" :data-licence-status="l.status">
                        <span class="font-semibold text-cream">{{ t('school.licence.item', { seats: formatNumber(l.seats) }) }}</span>
                        <span class="text-muted"> · {{ licenceLine(l) }}</span>
                    </li>
                </ul>
                <p class="text-sm text-cream tabular-nums" data-licence-places>{{ t('school.licence.places', { taken: formatNumber(list.seatsTaken), allowance: formatNumber(list.seatAllowance) }) }}</p>
                <p v-if="waiting" class="text-sm text-muted" role="status" data-licence-waiting>{{ t('school.licence.waiting') }}</p>
                <p v-if="!list.approved" class="text-sm text-muted" data-licence-not-approved>{{ t('school.licence.refused.notApproved') }}</p>
                <div v-else class="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <button type="button" class="btn-secondary btn-sm" :disabled="!list.prices.length" data-licence-buy @click="buying = true">{{ t('school.licence.buy') }}</button>
                    <!-- Cancel and the card are Stripe's portal, where the Checkout terms send them ("under Billing"). -->
                    <button v-if="byCard" type="button" class="link tap-44 text-sm" data-licence-billing @click="billing">{{ t('school.licence.billing') }}</button>
                </div>
                <StripeLink at="licence_billing" />
            </template>
            <LicenceSheet v-if="buying" :prices="list.prices" :held="list.holding" @close="buying = false" @bought="list = $event" />
        </section>`,
    computed: {
        byCard() {
            return (this.list?.licences ?? []).some((l) => l.method === 'card' && l.status !== 'ended');
        },
    },
    async created() {
        await this.load();
        if (this.list) count('class_license_shown');
        const back = new URLSearchParams(location.search).get('licence');
        if (back) history.replaceState(history.state, '', location.pathname);
        if (back === 'bought') this.waitForIt();
    },
    methods: {
        async load() {
            try {
                this.list = (await api.school.licenses.list()).data;
            } catch (error) {
                console.warn('The class licences did not load', error);
            }
        },
        /** Back from Checkout: Stripe's webhook may land after them, so the list is read until it holds one more than before. */
        async waitForIt() {
            const before = Number(tabStorage.get(HELD) ?? -1);
            tabStorage.set(HELD, '');
            const more = () => (this.list?.holding ?? 0) > Math.max(0, before);
            for (let i = 0; i <= POLL_TRIES && !more(); i++) {
                this.waiting = true;
                await new Promise((resolve) => setTimeout(resolve, POLL_MS));
                await this.load();
            }
            this.waiting = false;
            if (more()) toast(t('school.licence.bought', { seats: formatNumber(this.list.seatsEach) }));
        },
        async billing() {
            try {
                await portal('licence_billing');
            } catch (error) {
                toast(refusal(error), { tone: 'error' });
            }
        },
    },
};
