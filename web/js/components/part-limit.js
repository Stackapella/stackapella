// Parts on your own songs: 2 free, unlimited with Plus (docs/plus-value-plan.md, feature 1; Hillel, 2026-12-21: "free
// gets 2 tracks, plus is unlimited"; the part_limit switch, auth.config partLimit). Pulled, never pushed: the sheet shows
// only when a free singer goes to record a third part on a song of their own (Record, or Add track), before the mic opens,
// never ahead of it and never on a library song, a lesson or someone else's arrangement (stores/plan.js
// partLimitReached). It's the shared Plus sheet (PlusMoment: the price, Get Plus, Not now), titled with the exact thing.

import { defineAsyncComponent } from 'vue';
import { t } from '../i18n.js';

// The sheet's prices and plan load when it's first shown: the studio and Sing carry this module from the start.
const PlusMoment = defineAsyncComponent(() => import('./plus-moment.js').then((m) => m.PlusMoment));

/** The Plus page's ?from= (billing.checkout's `moment`) for this sheet. */
export const PART_LIMIT_MOMENT = 'part_limit';

/** Whether a refusal is this rule's (takes.create's 403 plus_required, reason part_limit). */
export const partLimitRefusal = (error) => error?.code === 'plus_required' && error?.body?.reason === 'part_limit';

export const PartLimitPlus = {
    components: { PlusMoment },
    props: {
        used: { type: Number, default: 2 }, // the song's parts with a take now
        limit: { type: Number, default: 2 },
        next: { type: String, default: '' }, // where the Plus page brings them back to
    },
    emits: ['close'],
    computed: {
        /** "Add a third part to your song with Plus" at the free two; "another" on a song with more from before. */
        title() {
            return this.used === this.limit && this.limit === 2 ? t('plus.parts.titleThird') : t('plus.parts.titleMore');
        },
        backTo() {
            return this.next || window.location.pathname;
        },
    },
    setup: () => ({ PART_LIMIT_MOMENT }),
    template: `<PlusMoment :title="title" :text="t('plus.parts.text')" :from="PART_LIMIT_MOMENT" :next="backTo" price data-part-limit @close="$emit('close')" />`,
};
