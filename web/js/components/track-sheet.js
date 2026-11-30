// The track sheet (docs/plus-sales-plan.md, section 2; behind tracks_plus): a library song's practice tracks, taken as a
// file, once the free first song is another (Hillel, 2026-11-28: the first song free with an account, then Plus; no
// one-off purchase). "Take your part with you": Get Plus for every song, its price beside it, as the one primary, and
// "Play it here instead", since playing is free everywhere. A tap on the locked track always shows it (pulled, outside
// the one-ask-a-day cap). Counted as the Plus sheet by surface (plus_sheet_shown:track, plus_sheet_tap:track).

import { formatNumber, t } from '../i18n.js';
import { navigate } from '../router.js';
import { guessCurrency, loadPrices, plan } from '../stores/plan.js';
import { count } from '../usage.js';
import { keepNext } from './plus-moment.js';
import { Modal } from './ui.js';

export const TrackSheet = {
    components: { Modal },
    props: {
        templateId: { type: String, required: true },
        next: { type: String, default: '' }, // where Plus comes back to
        // Where it opened: a learning track, or every part's at once (the pack, next-features item 1), counted by it.
        from: { type: String, default: 'track', validator: (v) => ['track', 'pack'].includes(v) },
        action: { type: Object, default: null }, // what to finish once Plus is on (plus-moment.js keepNext), or null
    },
    emits: ['close'],
    template: `
        <Modal :title="t('tracks.sheet.title')" @close="$emit('close')">
            <div class="space-y-5" data-plus-moment :data-moment="from" data-track-sheet>
                <p class="text-cream/85">{{ from === 'pack' ? t('tracks.sheet.packText') : t('tracks.sheet.text') }}</p>
                <!-- Get Plus with its price beside it (a priceless button reads as the expensive unknown: the coordinator). -->
                <button type="button" class="btn-primary w-full justify-center" data-plus-go data-track-plus @click="plus">{{ plusLine }}</button>
                <p class="text-center"><button type="button" class="link-quiet inline-flex min-h-11 items-center text-sm" data-track-play @click="$emit('close')">{{ t('tracks.sheet.play') }}</button></p>
                <!-- What's free (UX review ★5): the free plan's list in Settings. -->
                <p class="text-center"><a href="/settings#plan" class="link-quiet inline-flex min-h-11 items-center text-sm" data-whats-free @click.prevent="whatsFree">{{ t('plus.whatsFree') }}</a></p>
            </div>
        </Modal>`,
    computed: {
        /** "Get Plus: every song, $39.99 a year", in the account's currency (else the region's), as the Plus sheet's prices. */
        plusLine() {
            const currency = plan.billing?.subscription?.currency ?? guessCurrency();
            const cents = plan.prices?.prices?.find((p) => p.interval === 'year' && p.currency === currency)?.amountCents;
            return cents ? t('tracks.sheet.plusPrice', { price: formatNumber(cents / 100, { style: 'currency', currency: currency.toUpperCase() }) }) : t('tracks.sheet.plus');
        },
    },
    created() {
        count('plus_sheet_shown');
        count(this.from === 'pack' ? 'plus_sheet_shown:pack' : 'plus_sheet_shown:track');
        loadPrices().catch((error) => console.info('The prices were not read', error?.message ?? error));
    },
    methods: {
        whatsFree() {
            this.$emit('close');
            navigate('/settings#plan');
        },
        plus() {
            count('plus_sheet_tap');
            count(this.from === 'pack' ? 'plus_sheet_tap:pack' : 'plus_sheet_tap:track');
            if (this.next) keepNext(this.next, this.from, this.action);
            navigate(this.from === 'pack' ? '/plus?from=pack' : '/plus?from=track');
        },
    },
};
