// The two lines said once as the one look came in (js/new-here.js; docs/one-look-ux.md, sections 6 and 8).

import { askHold } from '../asks.js';
import { navigate } from '../router.js';
import { lazyComponent, quietBadges } from '../game/modules.js';
import { earned, newHereDue, newHereSaid, retiredSeen } from '../new-here.js';
import { learning } from '../stores/learning.js';
import { rewards, setRewards } from '../stores/appearance.js';

const BadgeLine = lazyComponent('badgeNews', 'BadgeLine');

/** A lesson's end's one line of news: new here (once, for someone who already had stars), else a badge just earned. */
export const RewardLine = {
    components: { BadgeLine },
    data: () => ({ newHere: newHereDue(), had: earned(learning.progress), off: false }),
    setup: () => ({ rewards, navigate }),
    template: `
        <p v-if="newHere" class="text-[0.9375rem] text-cream" role="status" data-new-here><template v-if="off">{{ t('newHere.off') }}</template><template v-else>{{ had.badges ? t('newHere.line', had) : t('newHere.lineStars', had) }}
            <a href="/voice" class="link tap-44" @click.prevent="navigate('/voice')">{{ t('newHere.see') }}</a> <span aria-hidden="true">·</span>
            <button type="button" class="link tap-44" data-new-here-off @click="turnOff">{{ t('newHere.turnOff') }}</button></template></p>
        <BadgeLine v-else-if="rewards()" />`,
    created() {
        if (!this.newHere) return;
        newHereSaid();
        quietBadges(true); // a badge this lesson earned waits on Your voice: one line, not two
    },
    methods: {
        turnOff() {
            this.off = true;
            setRewards(false);
        },
    },
};

/** Home, once, to someone who had game mode on; no other ask shows beside it. */
export const ArcadeRetired = {
    emits: ['seen'],
    template: `
        <section class="card flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4" role="note" data-arcade-retired>
            <p class="min-w-0 flex-1 basis-64 text-cream">{{ t('newHere.retired') }}</p>
            <button type="button" class="btn-secondary btn-sm shrink-0" @click="ok">{{ t('common.ok') }}</button>
        </section>`,
    created() {
        askHold('arcade_retired', true);
    },
    unmounted() {
        askHold('arcade_retired', false);
    },
    methods: {
        ok() {
            retiredSeen();
            this.$emit('seen');
        },
    },
};
