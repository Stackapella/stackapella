// A guest's invitation to an account, on Fly the Song's end cards (docs/kite-game-plan.md, "A guest's way"): the violet row that
// says what's next, never before a flight and never over one. Not now puts it away for a week (`laterNow`); the saved line's "sign in" is the way back.

import { FlightNext } from './flight-look.js';
import { t } from '../i18n.js';
import { local } from '../storage.js';

const LATER = 'stackapella.flight.keepLater'; // when they said Not now
const WEEK = 7 * 24 * 3600 * 1000;

export const keptForLater = (now = Date.now()) => now - Number(local.get(LATER) ?? 0) < WEEK;
export const laterNow = (now = Date.now()) => local.set(LATER, String(now));

export const FlightKeepRow = {
    components: { FlightNext },
    emits: ['shown', 'keep', 'later'],
    created() {
        this.$emit('shown');
    },
    methods: { t },
    template: `<FlightNext :name="t('kite.invite.name')" :what="t('kite.invite.what')" :label="t('kite.next.keepGo')" :later="t('kite.invite.later')" drawn="keep" :attrs="{ 'data-kite-invite-keep': '' }" :later-attrs="{ 'data-kite-invite-later': '' }" data-kite-invite @go="$emit('keep')" @later="$emit('later')" />`,
};
