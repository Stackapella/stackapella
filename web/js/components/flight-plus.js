// Plus, asked for from a flight of Fly the Song (docs/design-rules.md, "Share and Plus, from a flight"; Hillel's design, 2026-12-24): what it's for, the
// two plans, and one button that says what it buys. The plan that's picked is the one Checkout opens, straight from here. The rest of the app asks with
// PlusMoment (plus-moment.js), whose counts and way back these are too.
//
//   <FlightPlus from="video_flight" :title="..." :text="..." :next="..." :seen="picture" @close="..." />

import { formatNumber, t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { account, selfHosted } from '../stores/account.js';
import { checkout, clearStripeLink, guessCurrency, isPlus, loadBilling, loadPrices, plan, stripeLink } from '../stores/plan.js';
import { consentWords, moneyIn, priceIn, refusal, savingIn } from '../plus-prices.js';
import { count } from '../usage.js';
import { FlightStill } from './flight-share.js';
import { Icon } from './icon.js';
import { keepNext } from './plus-moment.js';
import { StripeLink } from './stripe-link.js';
import { Modal } from './ui.js';

const PLANS = { year: { price: tk('plus.flight.year'), buy: tk('plus.flight.buyYear'), renews: tk('plus.renewsYear') }, month: { price: tk('plus.flight.month'), buy: tk('plus.flight.buyMonth'), renews: tk('plus.renewsMonth') } };

export const FlightPlus = {
    components: { FlightStill, Icon, Modal, StripeLink },
    props: {
        title: { type: String, required: true },
        text: { type: String, required: true },
        more: { type: String, default: '' }, // a quieter line under it
        free: { type: String, default: '' }, // what stays free, with a check
        from: { type: String, required: true }, // the moment (billing.checkout's `moment`, and the Plus page's ?from=)
        next: { type: String, required: true }, // where to come back to once Plus is on
        seen: { type: String, default: null }, // the flight's picture
        picture: Boolean,
    },
    emits: ['close'],
    data: () => ({ PLANS, interval: 'year', failed: false, busy: false, consent: false, consentAsked: false, notice: '' }),
    setup: () => ({ plan, selfHosted, stripeLink }),
    template: `
        <Modal :title="title" @close="$emit('close')">
            <span hidden data-flight-plus></span><!-- its sheet is torn (css/input.css) -->
            <div class="flex flex-col gap-4 md:gap-[18px]" data-plus-moment :data-moment="from">
                <div class="flex items-center gap-[18px]">
                    <FlightStill v-if="picture" small :film="from.startsWith('video')" :seen="seen" />
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <p class="text-[1.0625rem] leading-[1.4] text-cream" style="text-wrap: pretty;">{{ text }}</p>
                        <p v-if="more" class="fly-small">{{ more }}</p>
                    </div>
                </div>
                <div v-if="!failed" class="flex min-h-[156px] flex-col gap-3" role="radiogroup" :aria-label="t('plus.choose')" data-flight-plans>
                    <button v-for="p in plans" :key="p.interval" type="button" role="radio" class="fly-choice is-plan" :aria-checked="interval === p.interval ? 'true' : 'false'" :tabindex="interval === p.interval ? 0 : -1" :data-plan="p.interval" @click="interval = p.interval" @keydown.up.prevent="other" @keydown.down.prevent="other" @keydown.left.prevent="other" @keydown.right.prevent="other">
                        <span class="fly-dot" aria-hidden="true"></span>
                        <span class="fly-choice-words"><span class="fly-choice-name">{{ p.price }}</span><span class="fly-choice-what">{{ p.what }}</span></span>
                        <span v-if="p.saves" class="fly-plus is-tag">{{ p.saves }}</span>
                    </button>
                </div>
                <p v-if="free" class="flex items-center gap-2 text-[0.9375rem] text-cream"><Icon name="check" :size="20" class="shrink-0" style="color: var(--fly-green);" />{{ free }}</p>
                <!-- In the EU, EEA and UK, Plus starts at once only with this consent, as on the Plus page. -->
                <label v-if="consentNeeded" class="check-row" data-plus-consent><input v-model="consent" type="checkbox" class="checkbox" @change="notice = ''" /><span class="text-sm">{{ consentWords() }}</span></label>
                <p v-if="notice" class="text-[0.9375rem] font-semibold text-bad" role="alert" data-flight-plus-notice>{{ notice }}</p>
                <StripeLink at="plus" />
                <!-- What they agree to by pressing it is right under the button, also on a phone, where the way out is last. -->
                <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                    <button type="button" class="fly-btn is-soft is-tall order-3 sm:order-1 sm:w-[175px]" @click="$emit('close')">{{ t('common.notNow') }}</button>
                    <button v-if="!selfHosted() && stripeLink.at !== 'plus'" type="button" class="fly-btn order-1 min-w-0 sm:order-2 sm:flex-1" :disabled="busy" :aria-busy="busy" data-plus-go @click="go"><Icon name="starFilled" :size="19" class="shrink-0" style="color: #e9a93a;" />{{ price ? t(PLANS[interval].buy, { price: money(price.amountCents) }) : t('plus.subscribe') }}</button>
                    <p v-if="price" class="fly-small order-2 text-center sm:order-3 sm:basis-full" data-plus-renews>{{ t(PLANS[interval].renews) }} {{ price.taxInclusive ? t('plus.taxIncluded') : t('plus.taxAdded') }}</p>
                </div>
            </div>
        </Modal>`,
    computed: {
        /** A returning subscriber's own, else the region's, as on the Plus page. */
        currency: () => plan.billing?.subscription?.currency ?? guessCurrency(),
        price() {
            return priceIn(this.interval, this.currency);
        },
        /** The two plans as the rows say them; none until the prices are here. */
        plans() {
            const [year, month] = ['year', 'month'].map((interval) => priceIn(interval, this.currency));
            if (!year || !month) return [];
            const saves = savingIn(this.currency);
            return [
                { interval: 'year', price: t(PLANS.year.price, { price: this.money(year.amountCents) }), what: t('plus.flight.worksOut', { price: this.money(year.amountCents / 12) }), saves: saves ? t('plus.flight.save', { percent: formatNumber(saves / 100, { style: 'percent' }) }) : '' },
                { interval: 'month', price: t(PLANS.month.price, { price: this.money(month.amountCents) }), what: t('plus.flight.monthly'), saves: '' },
            ];
        },
        consentNeeded() {
            return !!this.price && (this.consentAsked || !!plan.prices?.startNowConsent);
        },
        onPlus: () => isPlus(),
    },
    watch: {
        // Another choice is another Checkout: the link to the first goes, and the button is back.
        interval() {
            this.notice = '';
            clearStripeLink('plus');
        },
        // Paid in a window of its own (the installed app): nothing left to ask.
        onPlus(now) {
            if (now) this.$emit('close');
        },
    },
    created() {
        if (selfHosted()) return;
        count('plus_sheet_shown');
        count(`plus_sheet_shown:${this.from}`);
        loadPrices().catch((error) => {
            console.info('The prices were not read', error?.message ?? error);
            this.failed = true; // the button leads to the Plus page, which can try again
        });
        if (account.me && !plan.billing) loadBilling().catch((error) => console.info('The plan was not read', error?.message ?? error));
    },
    methods: {
        consentWords,
        money(cents) {
            return moneyIn(cents, this.currency);
        },
        /** An arrow key: the other plan, picked as a radio button is. */
        other(event) {
            const row = event.currentTarget.parentElement;
            this.interval = this.interval === 'year' ? 'month' : 'year';
            this.$nextTick(() => row.querySelector('[aria-checked=true]')?.focus());
        },
        /** Checkout for the plan that's picked; the Plus page, with it picked there, when there's no account or no price yet. */
        async go() {
            if (this.consentNeeded && !this.consent) {
                this.notice = t('plus.consentFirst');
                return;
            }
            count('plus_sheet_tap');
            count(`plus_sheet_tap:${this.from}`);
            keepNext(this.next, this.from);
            const page = `/plus?from=${encodeURIComponent(this.from)}&plan=${this.interval}`;
            if (!account.me || !this.price) return navigate(page);
            this.busy = true;
            this.notice = '';
            try {
                await checkout({ interval: this.interval, currency: this.currency, moment: this.from, startNowConsent: this.consentNeeded && this.consent });
            } catch (error) {
                if (error?.code === 'validation_failed' && error.errors?.startNowConsent) {
                    this.consentAsked = true;
                    this.notice = t('plus.consentFirst');
                } else if (error?.code === 'checkout_pending') navigate(page); // the one before was paid after all: confirmed there, never a second
                else this.notice = refusal(error);
            } finally {
                this.busy = false;
            }
        },
    },
};
