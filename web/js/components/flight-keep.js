// A guest's invitation to an account, on Fly the Song's end cards (docs/kite-game-plan.md, "A guest's way"): one quiet row where a signed-in singer's
// choir is, never before a flight and never over one. Not now puts it away for a week (`laterNow`); the saved line's "sign in" is the way back.

import { t } from '../i18n.js';
import { local } from '../storage.js';

const LATER = 'stackapella.flight.keepLater'; // when they said Not now
const WEEK = 7 * 24 * 3600 * 1000;

export const keptForLater = (now = Date.now()) => now - Number(local.get(LATER) ?? 0) < WEEK;
export const laterNow = (now = Date.now()) => local.set(LATER, String(now));

export const FlightKeepRow = {
    props: { dress: { type: Object, required: true } },
    emits: ['shown', 'keep', 'later'],
    created() {
        this.$emit('shown');
    },
    methods: { t },
    template: `
        <div class="mt-2 flex items-center gap-1" :style="{ fontFamily: dress.font }" data-kite-invite>
            <button type="button" class="min-w-0 flex-1 px-4 py-1.5 text-start leading-tight" style="min-height: 48px; border-radius: 16px;" :style="{ border: '1.5px solid ' + dress.line }" data-kite-invite-keep @click="$emit('keep')">
                <span class="block text-sm font-bold">{{ t('kite.invite.name') }}</span><span class="block" style="font-size: 13px; text-wrap: balance;">{{ t('kite.invite.what') }}</span>
            </button>
            <button type="button" class="shrink-0 px-2 font-semibold underline" style="min-height: 44px; font-size: 13px;" data-kite-invite-later @click="$emit('later')">{{ t('kite.invite.later') }}</button>
        </div>`,
};
