// Choir plans, the app's side (docs/plus-sales-plan.md sections 1 and 5; contract/api.md "Choir plans"; behind
// `choir_seats`, auth.config's `choirSeats`). They replace per-singer seats: Choir 25 and Choir 60, yearly, by card or by
// invoice or purchase order, after a free trial for the whole choir (one a director: the coordinator, 2026-11-28) that
// ends two weeks after its first rehearsal. Here: the director's plan card on the group page, the plan sheet (the two
// plans, then card or invoice), the trial's two sheets the server says are due (`plan.offer`), and the line before
// Start a group. Members never see a price: a paused choir says only "ask your director".

import { api } from '../api.js';
import { count } from '../usage.js';
import { formatDate, formatNumber, t, tk } from '../i18n.js';
import { account } from '../stores/account.js';
import { clearStripeLink, guessCurrency, loadPrices, openStripe, plan, portal, stripeLink } from '../stores/plan.js';
import { StripeLink } from './stripe-link.js';
import { local } from '../storage.js';
import { confirmAction } from './confirm.js';
import { Field } from './form.js';
import { Modal, toast } from './ui.js';
import { navigate } from '../router.js';
import { contactPath } from '../feedback.js';
import { game } from '../skin.js';
import { POSTAL_REQUIRED, countries, likelyCountry } from '../countries.js';

/** The plans a director can choose here (larger and founding are set by hand). */
export const PLANS = ['choir_25', 'choir_60'];
const PLAN_NAMES = { choir_25: tk('groups.plan.name.choir_25'), choir_60: tk('groups.plan.name.choir_60'), larger: tk('groups.plan.name.larger'), founding: tk('groups.plan.name.founding') };
/** The surfaces a plan sheet is counted by (plan_offer_shown:<surface>, plan_offer_tap:<surface>). */
export const SURFACES = ['set', 'group_new', 'trial_rehearsal', 'trial_end'];
const PAID = ['active', 'past_due', 'canceled'];
const REFUSED = {
    email_unverified: tk('groups.plan.refused.emailUnverified'),
    paused: tk('groups.plan.refused.paused'),
    checkout_pending: tk('groups.plan.refused.pending'), // the last Checkout just paid, or another being made
    too_many_singers: tk('groups.plan.refused.tooMany'),
    director_only: tk('groups.refused.directorOnly'),
    not_found: tk('groups.refused.notFound'),
    rate_limited: tk('groups.plan.refused.rateLimited'),
    offline: tk('common.offline'),
};
const refusal = (error) => t(REFUSED[error?.code] ?? tk('groups.refused.other'));

/** Whether choir plans are on here. */
export const plansOn = () => !!account.config?.choirSeats;

/** "$149", or "€12.50": whole amounts without the cents. */
export const money = (cents, currency) => formatNumber(cents / 100, { style: 'currency', currency: currency.toUpperCase(), ...(cents % 100 ? {} : { minimumFractionDigits: 0, maximumFractionDigits: 0 }) });

/** Each plan with its price in the person's currency (a subscriber's own, else the region's): `[{ plan, singers, cents, currency }]`. */
export function choirPrices(prices = plan.prices) {
    const currency = plan.billing?.subscription?.currency ?? guessCurrency();
    return (prices?.choir?.plans ?? []).filter((p) => PLANS.includes(p.plan) && p.prices?.length).map((p) => {
        const price = p.prices.find((x) => x.currency === currency) ?? p.prices.find((x) => x.currency === 'usd') ?? p.prices[0];
        return { plan: p.plan, singers: p.singers, cents: price.amountCents, currency: price.currency };
    });
}

/** "Choir 25 ($149 a year) or Choir 60 ($249 a year)", or '' before the prices load. */
export function plansLine(prices = plan.prices) {
    const [small, big] = choirPrices(prices);
    return small && big ? t('groups.plan.both', { small: planName(small.plan), smallPrice: money(small.cents, small.currency), big: planName(big.plan), bigPrice: money(big.cents, big.currency) }) : '';
}

export const planName = (key) => (PLAN_NAMES[key] ? t(PLAN_NAMES[key]) : '');
/** A plan date (an ISO day or time) as "12 December", in the person's language. */
/** A date a year or more away, with its year: "December 13, 2027" (a plan's renewal). */
export const dayWithYear = (iso) => (iso ? formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
export const day = (iso) => (iso ? formatDate(iso.length === 10 ? `${iso}T12:00:00Z` : iso, { day: 'numeric', month: 'long', ...(iso.length === 10 ? { timeZone: 'UTC' } : {}) }) : '');

/** The days before the trial's end its one reminder email goes (the server's ChoirPlans::END_OFFER_DAYS). */
const REMIND_DAYS = 3;

/** A count by surface, only for the plan's four surfaces. */
function counted(kind, surface) {
    if (SURFACES.includes(surface)) count(`${kind}:${surface}`);
}

/**
 * An invoice's billing fields (groups.plan.invoice's, and a class licence's): the billing email, the organisation and its
 * address (for Stripe Tax and printed on the invoice; a postal code required in the US and Canada) and a PO number. Each
 * a v-model; `errors` the server's, by field.
 */
export const BillingFields = {
    components: { Field },
    props: { billingEmail: String, organisation: String, country: String, postalCode: String, line1: String, city: String, po: String, errors: { type: Object, default: () => ({}) } },
    emits: ['update:billingEmail', 'update:organisation', 'update:country', 'update:postalCode', 'update:line1', 'update:city', 'update:po'],
    setup: () => ({ game }),
    template: `
        <div class="space-y-4" data-billing-fields>
                <Field :label="t('groups.plan.billingEmail')" required :error="errors.billingEmail" v-slot="f">
                    <input :id="f.id" :value="billingEmail" @input="$emit('update:billingEmail', $event.target.value)" type="email" autocomplete="email" class="input" required :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-billing-email />
                </Field>
                <!-- The billing organisation's address, for Stripe Tax and printed on the invoice (Hillel's A, 2026-11-30): the
                     country from the browser's region or the plan's currency, a postal code required in the US and Canada. -->
                <div class="grid gap-4 sm:grid-cols-2" data-plan-address>
                    <Field :label="t('groups.plan.organisation')" :help="t('groups.plan.organisationHelp')" :error="errors.organisation" class="sm:col-span-2" v-slot="f">
                        <input :id="f.id" :value="organisation" @input="$emit('update:organisation', $event.target.value)" maxlength="100" class="input" autocomplete="organization" translate="no" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-organisation />
                    </Field>
                    <!-- Game mode's wider type clips a country in half a row (the UX check): there it takes the whole row, with
                         the postal code beside the town and the street after them, in that order for the keyboard too. -->
                    <Field :label="t('groups.plan.country')" :help="t('groups.plan.countryHelp')" required :error="errors.country" :class="game() ? 'sm:col-span-2' : ''" v-slot="f">
                        <select :id="f.id" :value="country" @change="$emit('update:country', $event.target.value)" class="input" required autocomplete="country" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-country>
                            <option value="" disabled>{{ t('groups.plan.countryPick') }}</option>
                            <option v-for="c in countryList" :key="c.code" :value="c.code">{{ c.name }}</option>
                        </select>
                    </Field>
                    <Field :label="t('groups.plan.postalCode')" :help="postalRequired ? t('groups.plan.postalHelp') : null" :required="postalRequired" :error="errors.postalCode" v-slot="f">
                        <input :id="f.id" :value="postalCode" @input="$emit('update:postalCode', $event.target.value)" maxlength="20" class="input" autocomplete="postal-code" translate="no" :required="postalRequired" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-postal />
                    </Field>
                    <Field v-if="!game()" :label="t('groups.plan.line1')" :error="errors.line1" v-slot="f">
                        <input :id="f.id" :value="line1" @input="$emit('update:line1', $event.target.value)" maxlength="200" class="input" autocomplete="address-line1" translate="no" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-line1 />
                    </Field>
                    <Field :label="t('groups.plan.city')" :error="errors.city" v-slot="f">
                        <input :id="f.id" :value="city" @input="$emit('update:city', $event.target.value)" maxlength="100" class="input" autocomplete="address-level2" translate="no" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-city />
                    </Field>
                    <Field v-if="game()" class="sm:col-span-2" :label="t('groups.plan.line1')" :error="errors.line1" v-slot="f">
                        <input :id="f.id" :value="line1" @input="$emit('update:line1', $event.target.value)" maxlength="200" class="input" autocomplete="address-line1" translate="no" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-line1 />
                    </Field>
                </div>
                <Field :label="t('groups.plan.po')" :help="t('groups.plan.poHelp')" :error="errors.po" v-slot="f">
                    <input :id="f.id" :value="po" @input="$emit('update:po', $event.target.value)" maxlength="64" class="input" translate="no" :aria-describedby="f.describedby" :aria-invalid="f.invalid" data-plan-po />
                </Field>
        </div>`,
    computed: {
        /** Every country, named in the page's language (js/countries.js). */
        countryList: () => countries(),
        postalRequired() {
            return POSTAL_REQUIRED.includes(this.country);
        },
    },
};

/**
 * The plan sheet: the two plans, chosen as two cards, then card (Stripe) or invoice (a PO and a billing email). `surface`
 * says where it was opened (and what it's counted as); `group` is groups.show's. The trial's sheets lead with their own
 * line (after the rehearsal; three days before the end), a paused choir's with what it means; Not now on a pushed one.
 */
export const PlanSheet = {
    components: { BillingFields, Modal, StripeLink },
    props: { group: { type: Object, required: true }, surface: { type: String, default: null }, pushed: Boolean },
    setup: () => ({ game, stripeLink }),
    emits: ['close', 'updated'],
    data: () => ({ account, sent: false, chosen: null, step: 'choose', consent: false, busy: false, error: null, po: '', organisation: '', billingEmail: '', country: '', postalCode: '', line1: '', city: '', errors: {} }),
    template: `
        <Modal sheet :title="title" :lead="lead" @close="close">
            <div class="space-y-5" data-plan-sheet :data-plan-surface="surface || null">
                <!-- What the plan buys, said at the moment of choosing (the UX review, "help them say yes" 2). -->
                <ul class="space-y-1 text-sm text-cream" data-plan-buys>
                    <li>{{ t('groups.plan.buysPractice') }}</li>
                    <li>{{ t('groups.plan.buysSee') }}</li>
                    <li>{{ t('groups.plan.buysTracks') }}</li>
                </ul>
                <!-- The two plans, as two cards in one radio group; Choir 25 says why it can't be chosen when the choir is bigger.
                     One Tab stop, the chosen plan; the arrow keys move and choose, as a radio group does (the a11y pass, 2026-12-01). -->
                <div v-if="prices.length" class="grid gap-2 sm:grid-cols-2" role="radiogroup" :aria-label="t('groups.plan.choose')">
                    <button v-for="p in prices" :key="p.plan" type="button" role="radio" class="flex min-h-[72px] flex-col justify-center gap-0.5 rounded-xl border-[1.5px] px-4 py-3 text-start transition-colors disabled:opacity-50"
                        :class="chosen === p.plan ? 'border-accent bg-accent/10' : 'border-line hover:border-muted hover:bg-raised'" :aria-checked="chosen === p.plan ? 'true' : 'false'" :disabled="tooSmall(p)" :tabindex="tabStop(p) ? 0 : -1" :data-plan-option="p.plan" @click="chosen = p.plan" @keydown="arrow($event, p)">
                        <!-- The name, then its price and size under it, so nothing wraps inside a card on a desktop (the UX check). -->
                        <span class="text-[17px] font-semibold text-cream">{{ planName(p.plan) }}</span>
                        <span class="text-sm text-muted"><span class="tabular-nums text-cream" data-plan-price>{{ t('groups.plan.perYear', { price: money(p.cents, p.currency) }) }}</span> · {{ tooSmall(p) ? t('groups.plan.tooSmall', { count: group.plan?.used ?? 0 }) : t('groups.plan.upTo', { count: p.singers }) }}</span>
                    </button>
                </div>
                <p v-else class="text-muted" role="status">{{ t('create.loading') }}</p>
                <!-- The director's own Plus comes with a paid plan, from the paid year (the UX review, 2026-11-30). -->
                <p v-if="prices.length" class="t-hint" data-plan-director-plus>{{ t('groups.plan.directorPlus') }}</p>
                <!-- In the EU, EEA and UK, consent to start at once (the server's versioned words), for card and invoice alike. -->
                <label v-if="consentNeeded" class="check-row" data-plan-consent><input v-model="consent" type="checkbox" class="checkbox" /><span class="text-sm">{{ consentWords }}</span></label>
                <!-- An unconfirmed email can't pay (email_unverified): said before the buttons, with the link sent again. -->
                <div v-if="unconfirmed" class="space-y-3" data-plan-confirm>
                    <p class="font-semibold text-cream">{{ t('groups.plan.confirmTitle') }}</p>
                    <p class="text-sm text-muted" role="status">{{ sent ? t('groups.plan.confirmSent', { email: account.me?.email ?? '' }) : t('groups.plan.confirmBody', { email: account.me?.email ?? '' }) }}</p>
                    <div class="flex flex-wrap items-center justify-between gap-x-5">
                        <button type="button" :class="sent ? 'btn-secondary' : 'btn-primary'" :aria-disabled="busy ? 'true' : null" :aria-busy="busy ? 'true' : null" data-plan-confirm-send @click="resend">{{ t('groups.plan.confirmSend') }}</button>
                        <button v-if="pushed" type="button" class="link inline-flex min-h-11 items-center text-sm text-muted" data-plan-not-now @click="close">{{ t('common.notNow') }}</button>
                    </div>
                </div>
                <form v-else-if="step === 'invoice'" class="space-y-4" novalidate data-plan-invoice-form @submit.prevent="invoice">
                    <p class="text-sm text-muted" data-plan-invoice-hint>{{ invoiceHint }}</p>
                    <BillingFields v-model:billingEmail="billingEmail" v-model:organisation="organisation" v-model:country="country" v-model:postalCode="postalCode" v-model:line1="line1" v-model:city="city" v-model:po="po" :errors="errors" />
                    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
                    <div class="flex flex-wrap items-center justify-end gap-3">
                        <button type="button" class="btn-secondary" @click="step = 'choose'">{{ t('common.back') }}</button>
                        <button type="submit" class="btn-primary" :disabled="!ready || !billingEmail.trim() || !country || (postalRequired && !postalCode.trim())" :aria-disabled="busy ? 'true' : null" data-plan-invoice-send>{{ t('groups.plan.invoiceSend') }}</button>
                    </div>
                </form>
                <template v-else>
                    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
                    <!-- When the paid year starts (contract/api.md, choosing a plan in the trial): nothing is charged before. -->
                    <p v-if="yearLine" class="text-sm text-cream" data-plan-year-starts>{{ yearLine }}</p>
                    <div class="space-y-2">
                        <StripeLink at="choir_plan" />
                        <button v-if="stripeLink.at !== 'choir_plan'" type="button" class="btn-primary w-full justify-center" :disabled="!ready || busy" data-plan-card @click="card">{{ t('groups.plan.card') }}</button>
                        <div class="flex flex-wrap items-center justify-between gap-x-5">
                            <button type="button" class="link inline-flex min-h-11 items-center text-sm" :disabled="!chosen" data-plan-invoice @click="openInvoice">{{ t('groups.plan.invoice') }}</button>
                            <button v-if="pushed" type="button" class="link inline-flex min-h-11 items-center text-sm text-muted" data-plan-not-now @click="close">{{ t('common.notNow') }}</button>
                        </div>
                        <!-- What Not now means, beside it on the ending sheet, so the lead stays short and Pay by card stays above
                             the fold on a phone (the UX second look, 2026-12-01). -->
                        <p v-if="surface === 'trial_end'" class="t-hint" data-plan-end-pause>{{ t('groups.plan.pausedLead') }}</p>
                    </div>
                    <p class="t-hint" data-plan-renews>{{ t('groups.plan.renews') }}</p>
                    <p class="t-hint" data-plan-larger>{{ t('groups.plan.larger') }} <a :href="contactHref" class="link" data-plan-larger-link @click.prevent="writeToUs">{{ t('groups.plan.largerLink') }}</a></p>
                </template>
            </div>
        </Modal>`,
    computed: {
        /** A postal code is required for the US and Canada (groups.plan.invoice). */
        postalRequired() {
            return POSTAL_REQUIRED.includes(this.country);
        },
        prices: () => choirPrices(),
        consentNeeded: () => !!plan.prices?.startNowConsent,
        /** Their email isn't confirmed yet: the server would refuse to pay (email_unverified). */
        unconfirmed: () => account.me?.emailVerified === false,
        contactHref: () => contactPath({ from: location.pathname, topic: 'choir_plan' }),
        consentWords: () => plan.prices?.startNowWords?.text || t('plus.startNow'),
        ready() {
            return !!this.chosen && (!this.consentNeeded || this.consent);
        },
        p() {
            return this.group.plan ?? {};
        },
        /** In the trial, when a plan chosen now starts its paid year; nothing from a server that doesn't say. */
        yearLine() {
            if (this.p.status !== 'trial' || !('yearStartsAt' in this.p)) return '';
            return this.p.yearStartsAt ? t('groups.plan.nothingUntil', { date: day(this.p.yearStartsAt) }) : t('groups.plan.startsToday');
        },
        invoiceHint() {
            return this.p.status === 'trial' && this.p.yearStartsAt ? t('groups.plan.invoiceOn', { date: day(this.p.yearStartsAt) }) : t('groups.plan.invoiceHint');
        },
        title() {
            if (this.p.status === 'paused') return this.p.trialUsedWith ? t('groups.plan.needsTitle') : t('groups.plan.pausedTitle');
            if (this.surface === 'trial_end') return t('groups.plan.endTitle', { date: day(this.p.trialEndsAt) });
            if (this.surface === 'trial_rehearsal') return t('groups.plan.keepTitle');
            return t('groups.plan.chooseTitle');
        },
        lead() {
            if (this.p.status === 'paused') return this.p.trialUsedWith ? `${t('groups.plan.usedWith', { name: this.p.trialUsedWith })} ${t('groups.plan.pausedLead')}` : t('groups.plan.pausedLead');
            // Two weeks after the rehearsal only when that set the end (`rehearsalAt`); the 30 days won, the date alone.
            if (this.surface === 'trial_rehearsal' && this.p.rehearsalAt) return t('groups.plan.keepLead', { date: day(this.p.trialEndsAt), rehearsal: day(this.p.rehearsalAt) });
            if (this.surface === 'trial_end') return t('groups.plan.endLead');
            return this.p.status === 'trial' && this.p.trialEndsAt ? t('groups.plan.trialUntil', { date: day(this.p.trialEndsAt) }) : '';
        },
    },
    async created() {
        counted('plan_offer_shown', this.surface);
        this.billingEmail = account.me?.email ?? '';
        await loadPrices().catch((error) => console.warn('The choir plan prices did not load', error));
        // The plan that fits: Choir 25 while the choir does, else Choir 60.
        this.chosen = (this.prices.find((p) => !this.tooSmall(p)) ?? this.prices.at(-1))?.plan ?? null;
    },
    watch: {
        // Another plan is another Checkout: the link to the first goes.
        chosen() {
            clearStripeLink('choir_plan');
        },
        // A field's own error goes once it's changed (the UX check, 2026-11-29: the email's error stayed under a good email).
        billingEmail() {
            if (this.errors.billingEmail) this.errors = { ...this.errors, billingEmail: null };
        },
        po() {
            if (this.errors.po) this.errors = { ...this.errors, po: null };
        },
        country() {
            if (this.errors.country || this.errors.postalCode) this.errors = { ...this.errors, country: null, postalCode: null };
        },
        postalCode() {
            if (this.errors.postalCode) this.errors = { ...this.errors, postalCode: null };
        },
        organisation() {
            if (this.errors.organisation) this.errors = { ...this.errors, organisation: null };
        },
        line1() {
            if (this.errors.line1) this.errors = { ...this.errors, line1: null };
        },
        city() {
            if (this.errors.city) this.errors = { ...this.errors, city: null };
        },
    },
    methods: {
        planName,
        money,
        tooSmall(p) {
            return (this.group.plan?.used ?? 0) > p.singers;
        },
        /** The radio group's one Tab stop: the chosen plan, or the first that can be chosen. */
        tabStop(p) {
            const open = this.prices.filter((x) => !this.tooSmall(x));
            return this.chosen && open.some((x) => x.plan === this.chosen) ? p.plan === this.chosen : p.plan === open[0]?.plan;
        },
        /** Arrow keys move through the plans that can be chosen, choosing each, and wrap at the ends. */
        arrow(event, p) {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            const open = this.prices.filter((x) => !this.tooSmall(x));
            const at = open.findIndex((x) => x.plan === p.plan);
            const next = open[(at + step + open.length) % open.length];
            if (!next) return;
            this.chosen = next.plan;
            this.$nextTick(() => document.querySelector(`[data-plan-sheet] [data-plan-option="${next.plan}"]`)?.focus()); // the sheet is teleported
        },
        close() {
            this.$emit('close');
        },
        price() {
            return this.prices.find((p) => p.plan === this.chosen);
        },
        fail(error) {
            if (error?.code === 'validation_failed') {
                const e = error.errors ?? {};
                this.errors = { billingEmail: e.billingEmail?.[0], po: e.po?.[0], organisation: e.organisation?.[0], country: e['billingAddress.country']?.[0], postalCode: e['billingAddress.postalCode']?.[0], line1: e['billingAddress.line1']?.[0], city: e['billingAddress.city']?.[0] };
                this.error = e.startNowConsent?.[0] ?? e.plan?.[0] ?? e.billingAddress?.[0] ?? (Object.values(this.errors).some(Boolean) ? null : refusal(error));
                // The first field the server refused takes focus, so its error is heard where it is (the a11y pass, 2026-12-01).
                this.$nextTick(() => document.querySelector('[data-plan-invoice-form] [aria-invalid="true"]')?.focus());
            } else if (error?.code === 'plan_active') this.$emit('updated', null);
            else if (error?.code === 'email_unverified' && account.me) account.me = { ...account.me, emailVerified: false };
            else this.error = refusal(error);
        },
        async card() {
            counted('plan_offer_tap', this.surface);
            this.busy = true;
            this.error = null;
            try {
                const { data } = await api.groups.plan.checkout(this.group.id, { plan: this.chosen, currency: this.price().currency, startNowConsent: this.consentNeeded ? this.consent : false });
                openStripe(data.url, 'choir_plan');
            } catch (error) {
                this.fail(error);
            } finally {
                this.busy = false;
            }
        },
        /** More than 60 singers: Contact us, on the choir plan topic. */
        writeToUs() {
            this.$emit('close');
            navigate(this.contactHref);
        },
        /** The confirmation link, sent again to their address. */
        async resend() {
            if (this.busy) return; // aria-disabled, not disabled, so focus stays on it
            this.busy = true;
            try {
                await api.auth.verification.resend({ email: account.me.email });
                this.sent = true;
            } catch (error) {
                console.warn('The confirmation email was not sent', error);
                toast(error?.code === 'rate_limited' ? t('auth.error.wait') : t('common.didntWork'), { tone: 'error' });
            } finally {
                this.busy = false;
            }
        },
        openInvoice() {
            counted('plan_offer_tap', this.surface);
            this.error = null;
            if (!this.country) this.country = likelyCountry(this.price()?.currency);
            this.step = 'invoice';
        },
        /** The invoice's address as groups.plan.invoice takes it: a country, and the rest or null. */
        address() {
            const or = (value) => value.trim() || null;
            return { country: this.country, postalCode: or(this.postalCode), line1: or(this.line1), city: or(this.city) };
        },
        async invoice() {
            if (this.busy) return;
            this.busy = true;
            this.error = null;
            this.errors = {};
            try {
                const { data } = await api.groups.plan.invoice(this.group.id, { plan: this.chosen, currency: this.price().currency, po: this.po.trim() || null, organisation: this.organisation.trim() || null, billingEmail: this.billingEmail.trim(), billingAddress: this.address(), startNowConsent: this.consentNeeded ? this.consent : false });
                this.$emit('updated', data);
                // Chosen in the trial, the first invoice waits for the paid year (contract/api.md, "Choosing a plan in the trial").
                const later = data?.plan?.yearStartsAt;
                toast(later ? t('groups.plan.invoicedLater', { email: this.billingEmail.trim(), date: day(later) }) : t('groups.plan.invoiced', { email: this.billingEmail.trim() }));
                this.$emit('close');
            } catch (error) {
                this.fail(error);
            } finally {
                this.busy = false;
            }
        },
    },
};

/**
 * Whether a trial sheet the server says is due may show now: once each per group on this device. They're billing
 * notices about the director's own choir, not a pushed Plus offer, so Plus's daily ask cap doesn't hold them back
 * (docs/director-path-v2.md fix 10).
 */
export function offerDue(group) {
    const offer = group?.role === 'director' ? group.plan?.offer : null;
    if (!offer || !SURFACES.includes(offer)) return null;
    return local.get(`stackapella.planOffer.${group.id}.${offer}`) === '1' ? null : offer;
}

/** A trial sheet shown: not again for that group and offer on this device. */
export const offerShown = (group, offer) => local.set(`stackapella.planOffer.${group.id}.${offer}`, '1');

/**
 * The director's plan card (the group page, above Singers): where the choir stands, and one way on. `group` is
 * groups.show's; `updated` gives back a group the server answered with.
 */
export const PlanPanel = {
    components: { PlanSheet, StripeLink },
    props: { group: { type: Object, required: true } },
    emits: ['updated', 'reload', 'rehearsal'],
    data: () => ({ choosing: false, settingUp: false, moving: false }),
    template: `
        <section class="space-y-3" aria-labelledby="group-plan" data-plan :data-plan-status="status">
            <h2 id="group-plan" class="t-section">{{ t('groups.plan.title') }}</h2>
            <div class="card space-y-4 p-5">
                <p v-if="settingUp" class="text-cream" role="status" data-plan-setting-up>{{ t('groups.plan.settingUp') }}</p>
                <!-- The trial: the whole choir free until its end, said with why that date; the plans, quietly. -->
                <template v-else-if="status === 'trial'">
                    <div class="space-y-1">
                        <p class="font-semibold text-cream" data-plan-trial>{{ t('groups.plan.trialUntil', { date: day(p.trialEndsAt) }) }}</p>
                        <p class="text-sm text-muted">{{ p.rehearsalAt ? t('groups.plan.trialWhy', { rehearsal: day(p.rehearsalAt) }) : t('groups.plan.trialNoRehearsal') }}</p>
                        <p v-if="remindAt" class="text-sm text-muted" data-plan-remind>{{ t('groups.plan.remindOn', { date: day(remindAt) }) }}</p>
                    </div>
                    <p class="text-sm text-muted tabular-nums" data-plan-used>{{ t('groups.plan.singers', { count: p.used ?? 0 }) }}</p>
                    <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <button type="button" class="btn-secondary btn-sm" data-plan-choose @click="choosing = true">{{ t('groups.plan.chooseButton') }}</button>
                        <button v-if="!p.rehearsalAt && !group.rehearsal" type="button" class="link inline-flex min-h-11 items-center text-sm" data-plan-set-rehearsal @click="$emit('rehearsal')">{{ t('groups.plan.setRehearsal') }}</button>
                    </div>
                </template>
                <!-- Paused: what it means for the singers, why (a trial used with another group), and the plans. -->
                <template v-else-if="status === 'paused'">
                    <div class="space-y-1">
                        <!-- A second group after the trial was never running: it needs a plan, not "paused" (the UX review, item 13). -->
                        <p class="font-semibold text-cream" data-plan-paused>{{ p.trialUsedWith ? t('groups.plan.needsTitle') : t('groups.plan.pausedTitle') }}</p>
                        <p v-if="p.trialUsedWith" class="text-sm text-muted" data-plan-used-with>{{ t('groups.plan.usedWith', { name: p.trialUsedWith }) }}</p>
                        <p class="text-sm text-muted">{{ t('groups.plan.pausedLead') }}</p>
                    </div>
                    <button type="button" class="btn-primary btn-sm" data-plan-choose @click="choosing = true">{{ t('groups.plan.chooseButton') }}</button>
                </template>
                <!-- A plan: which, how full, and its state. -->
                <template v-else>
                    <div class="space-y-2">
                        <p class="flex flex-wrap items-baseline justify-between gap-x-3 text-cream"><span class="font-semibold" data-plan-name>{{ planName(p.plan) }}</span><span class="text-sm tabular-nums text-muted" data-plan-used>{{ t('groups.plan.used', { used: p.used ?? 0, limit: p.limit ?? 0 }) }}</span></p>
                        <div class="h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full" :class="full ? 'bg-warn' : 'bg-good'" :style="{ width: Math.min(100, ((p.used ?? 0) / Math.max(1, p.limit ?? 1)) * 100) + '%' }"></div></div>
                        <p v-if="full" class="text-sm text-warn" data-plan-full>{{ t('groups.plan.fullDirector', { count: p.limit }) }}</p>
                    </div>
                    <p v-if="status === 'active' && p.yearStartsAt" class="text-sm text-cream" data-plan-year-starts>{{ t('groups.plan.yearStartsOn', { date: day(p.yearStartsAt) }) }}</p>
                    <p v-if="p.invoiced" class="text-sm text-cream" data-plan-invoiced>{{ invoicedLine }}</p>
                    <!-- When and at what it renews (the UX review, item 8); a canceled plan says its end instead. -->
                    <p v-if="status === 'active' && p.renewal" class="text-sm text-muted" data-plan-renewal>{{ renewalLine }}</p>
                    <p v-if="status === 'past_due'" class="alert-inline text-sm" style="--alert-c: var(--color-warn)" role="status" data-plan-past-due><span>{{ t('groups.plan.pastDue') }}</span></p>
                    <p v-else-if="status === 'canceled'" class="text-sm text-cream" data-plan-canceled>{{ t('groups.plan.canceled', { date: day(p.endsAt) }) }}</p>
                    <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <button v-if="status === 'past_due'" type="button" class="btn-secondary btn-sm" data-plan-portal @click="openPortal">{{ t('groups.plan.updatePayment') }}</button>
                        <button v-else-if="status === 'canceled'" type="button" class="btn-secondary btn-sm" data-plan-portal @click="openPortal">{{ t('groups.plan.keep') }}</button>
                        <button v-else-if="p.plan === 'choir_25' && !p.invoiced" type="button" class="btn-secondary btn-sm" :aria-disabled="moving ? 'true' : null" data-plan-up @click="moveUp">{{ t('groups.plan.moveUp') }}</button>
                        <button v-if="!p.invoiced && status !== 'past_due' && status !== 'canceled'" type="button" class="link inline-flex min-h-11 items-center text-sm" data-plan-billing @click="openPortal">{{ t('groups.plan.billing') }}</button>
                    </div>
                    <StripeLink at="choir_billing" />
                </template>
            </div>
            <PlanSheet v-if="choosing" :group="group" :surface="p.offer ?? null" @close="choosing = false" @updated="updated" />
        </section>`,
    computed: {
        p() {
            return this.group.plan ?? { status: 'trial' };
        },
        status() {
            return this.p.status;
        },
        /** When and at what it renews: plus tax where tax is added (taxIncluded false, as in US dollars). */
        renewalLine() {
            const r = this.p.renewal;
            if (!r) return '';
            const values = { date: dayWithYear(r.at), price: r.price };
            return r.taxIncluded ? t('groups.plan.renewsOn', values) : t('groups.plan.renewsOnTax', values);
        },
        /** The invoice: when it goes and when it's due, chosen in the trial; else sent, due when (the UX review, item 9). */
        invoicedLine() {
            const due = this.p.invoiceDueAt ? day(this.p.invoiceDueAt) : '';
            if (this.p.yearStartsAt) return due ? t('groups.plan.invoiceOnDue', { date: day(this.p.yearStartsAt), due }) : t('groups.plan.invoiceOn', { date: day(this.p.yearStartsAt) });
            return due ? t('groups.plan.invoicedDue', { date: due }) : t('groups.plan.invoicedLine');
        },
        /** The trial's one reminder with the plans, said up front: its last END_OFFER_DAYS start (the server's ChoirPlans). */
        remindAt() {
            const end = this.p.trialEndsAt ? Date.parse(this.p.trialEndsAt) : NaN;
            const at = end - REMIND_DAYS * 86400000;
            return Number.isFinite(at) && at > Date.now() ? new Date(at).toISOString() : null;
        },
        full() {
            return PAID.includes(this.status) && (this.p.used ?? 0) >= (this.p.limit ?? Infinity);
        },
    },
    async created() {
        const back = new URLSearchParams(location.search).get('plan');
        if (back) history.replaceState(history.state, '', location.pathname);
        // The trial's ending email (?plan=1&ref=trial-email) opens the plans' sheet, unless a plan is already on.
        if (back === '1' && !PAID.includes(this.status)) this.choosing = true;
        if (back === 'bought' && !PAID.includes(this.status)) await this.waitForPlan();
    },
    methods: {
        day,
        planName,
        updated(group) {
            if (group) this.$emit('updated', group);
            else this.$emit('reload');
        },
        /** Back from Checkout: the plan appears once Stripe's webhook lands, so the group is read again a few times. */
        async waitForPlan() {
            this.settingUp = true;
            try {
                for (let i = 0; i < 6; i++) {
                    await new Promise((r) => setTimeout(r, i ? 2000 : 800));
                    const { data } = await api.groups.show(this.group.id);
                    this.$emit('updated', data);
                    if (PAID.includes(data.plan?.status)) {
                        toast(t('groups.plan.ready'));
                        return;
                    }
                }
            } catch (error) {
                console.warn('The choir plan did not load after Checkout', error);
            } finally {
                this.settingUp = false;
            }
        },
        /** Choir 25 to 60 on a card plan: said with its price and Stripe's proration, then done. */
        async moveUp() {
            if (this.moving) return;
            await loadPrices().catch((error) => console.warn('The choir plan prices did not load', error));
            const big = choirPrices().find((p) => p.plan === 'choir_60');
            const yes = await confirmAction({ title: t('groups.plan.moveUpTitle'), body: big ? t('groups.plan.moveUpBody', { price: money(big.cents, big.currency) }) : null, action: t('groups.plan.moveUpAction'), destructive: false });
            if (!yes) return;
            this.moving = true;
            try {
                this.$emit('updated', (await api.groups.plan.update(this.group.id, { plan: 'choir_60' })).data);
                toast(t('groups.plan.movedUp'));
            } catch (error) {
                if (error?.code === 'no_plan') this.$emit('reload');
                toast(refusal(error), { tone: 'error' });
            } finally {
                this.moving = false;
            }
        },
        async openPortal() {
            try {
                await portal('choir_billing');
            } catch (error) {
                toast(refusal(error), { tone: 'error' });
            }
        },
    },
};
