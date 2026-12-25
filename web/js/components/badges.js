// Badges on Your voice (docs/one-look-ux.md, section 4): one card under Your progress. "5 of 28", the newest earned with their
// names, the nearest three still to earn, and See all, which opens the rest in place with each one's line and date. Shown while
// stars and badges are on (js/stores/appearance.js); a new one is said where it was earned (js/game/badge-news.js).

import { BADGES } from '../badges.js';
import { formatDate, t } from '../i18n.js';
import { learning } from '../stores/learning.js';
import { Icon } from './icon.js';

const GROUP_COLORS = { firsts: 'var(--color-part-2)', range: 'var(--color-part-1)', skill: 'var(--color-part-3)', habit: 'var(--color-part-4)', community: 'var(--color-part-5)' };
const NEWEST = 6;
const NEAREST = 3;

/** A badge's picture: a flat disc in its kind's color; one still to earn is an outline. */
export const BadgeGem = {
    components: { Icon },
    props: { badge: { type: Object, required: true }, size: { type: Number, default: 40 }, toEarn: Boolean },
    template: `<span class="grid shrink-0 place-items-center rounded-full" :class="toEarn ? 'border border-dashed border-line text-muted' : ''" :style="{ width: size + 'px', height: size + 'px', ...(toEarn ? {} : { background: color, color: 'var(--badge-ink, #14151a)' }) }" aria-hidden="true" data-badge-gem><Icon :name="badge.icon" :size="glyph" /></span>`,
    computed: { color: (vm) => GROUP_COLORS[vm.badge.group], glyph: (vm) => Math.round(vm.size * 0.45) },
};

export const BadgesCard = {
    components: { BadgeGem },
    data: () => ({ all: false }),
    setup: () => ({ BADGES, formatDate }),
    template: `
        <section class="card space-y-4 p-6" aria-labelledby="badges-heading" data-badges>
            <div class="flex items-baseline justify-between gap-3">
                <h2 id="badges-heading" class="text-lg font-bold text-cream">{{ t('voice.badges') }}</h2>
                <span class="shrink-0 tabular-nums text-sm text-muted" data-badge-count>{{ t('voice.badgeCount', { earned: earned.length, total: BADGES.length }) }}</span>
            </div>
            <ul v-if="earned.length && !all" class="grid grid-cols-2 gap-x-4 gap-y-3 min-[480px]:grid-cols-3" data-badges-earned>
                <li v-for="b in earned.slice(0, NEWEST)" :key="b.id" class="flex min-w-0 items-center gap-2.5"><BadgeGem :badge="b" /><span class="min-w-0 text-sm font-semibold leading-tight text-cream">{{ t(b.name) }}</span></li>
            </ul>
            <ul v-if="earned.length && all" class="divide-y divide-line" data-badges-earned>
                <li v-for="b in earned" :key="b.id" class="flex items-center gap-3 py-3"><BadgeGem :badge="b" /><span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ t(b.name) }}</span><span class="block text-sm text-muted">{{ t(b.line) }}</span></span><span class="shrink-0 text-xs tabular-nums text-muted">{{ formatDate(b.at, { month: 'short', day: 'numeric' }) }}</span></li>
            </ul>
            <div v-if="shownToEarn.length" class="space-y-1">
                <h3 class="text-sm font-semibold text-muted">{{ all ? t('voice.stillToEarn') : t('voice.badgesNext') }}</h3>
                <ul class="divide-y divide-line" data-badges-next>
                    <li v-for="b in shownToEarn" :key="b.id" class="flex items-center gap-3 py-2.5">
                        <BadgeGem :badge="b" to-earn />
                        <span class="min-w-0 flex-1"><span class="block text-sm font-semibold text-cream">{{ t(b.name) }}</span><span class="block text-sm text-muted">{{ t(b.line) }}</span></span>
                        <span v-if="b.goal" class="w-20 shrink-0 text-end">
                            <span class="block text-xs tabular-nums text-muted">{{ t('voice.goal', { have: b.have, need: b.need }) }}</span>
                            <span class="mt-1 block h-1.5 overflow-hidden rounded-full bg-raised" role="progressbar" :aria-valuenow="b.have" aria-valuemin="0" :aria-valuemax="b.need" :aria-label="t(b.name)"><span class="block h-full rounded-full bg-accent" :style="{ width: (b.have / b.need) * 100 + '%' }"></span></span>
                        </span>
                    </li>
                </ul>
            </div>
            <button type="button" class="link tap-44 text-sm" :aria-expanded="all ? 'true' : 'false'" data-badges-all @click="all = !all">{{ all ? t('voice.badgesFewer') : t('voice.badgesAll') }}</button>
        </section>`,
    computed: {
        NEWEST: () => NEWEST,
        /** Earned, the newest first, each with when. */
        earned: () => BADGES.filter((b) => learning.progress.badges?.[b.id]).map((b) => ({ ...b, at: learning.progress.badges[b.id] })).sort((a, b) => b.at - a.at),
        /** Still to earn, the nearest first (most of the way there), each with how far there is to go. */
        toEarn() {
            const share = (b) => (b.goal ? b.have / b.need : 0);
            return BADGES.filter((b) => !learning.progress.badges?.[b.id]).map((b) => {
                const [have, need] = b.goal ? b.goal(learning.progress) : [0, 1];
                return { ...b, have: Math.max(0, Math.min(have, need)), need };
            }).sort((a, b) => share(b) - share(a));
        },
        shownToEarn: (vm) => (vm.all ? vm.toEarn : vm.toEarn.slice(0, NEAREST)),
    },
};
