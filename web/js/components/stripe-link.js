// Stripe's page as a link to tap, in the installed app (stores/plan.js openStripe): an iPhone can refuse a window opened
// after the server has answered, and a window can open unseen, so the way on is always here, in the place of the button
// that asked (`at`). A browser tab goes to Stripe itself and never shows this. Focus moves to it when no window opened.

import { t } from '../i18n.js';
import { clearStripeLink, stripeLink } from '../stores/plan.js';
import { count } from '../usage.js';

export const StripeLink = {
    props: { at: { type: String, required: true } }, // the button's place, as openStripe was given it
    setup: () => ({ stripeLink }),
    template: `
        <div v-if="shown" class="space-y-3" data-stripe-link :data-stripe-blocked="stripeLink.blocked ? '' : null">
            <p class="text-sm text-cream" role="status">{{ line }}</p>
            <a ref="go" :href="stripeLink.url" target="_blank" rel="noopener" class="btn-primary w-full justify-center" data-stripe-go @click="tapped">{{ stripeLink.kind === 'billing' ? t('plus.pay.toBilling') : t('plus.pay.toPayment') }}</a>
        </div>`,
    computed: {
        shown() {
            return stripeLink.at === this.at && !!stripeLink.url;
        },
        line() {
            if (stripeLink.kind === 'billing') return stripeLink.blocked ? t('plus.pay.billingReady') : t('plus.pay.billingOpened');
            return stripeLink.blocked ? t('plus.pay.ready') : t('plus.pay.opened');
        },
    },
    watch: {
        shown: {
            handler(now) {
                if (now && stripeLink.blocked) this.$nextTick(() => this.$refs.go?.focus());
            },
            immediate: true,
        },
    },
    unmounted() {
        clearStripeLink(this.at);
    },
    methods: {
        tapped() {
            if (stripeLink.kind === 'payment') count('checkout_open:link');
            stripeLink.blocked = false; // it's open now: the line says where
        },
    },
};
