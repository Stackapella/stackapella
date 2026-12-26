// New badges, said one celebration at a time (docs/onboarding-review-2.md, Must 5): in a lesson they wait
// for its end and are said there once, merged, as a line in the result (never a toast over the stars,
// the heading or the main button, and never carried into the next lesson); anywhere else, one short
// toast, replacing any badge toast still up. Only while stars and badges are on (learning.js asks), and only what was earned
// just now: what was earned before is on Your voice, dated, never said late. The first lesson's end says none (`quiet`).

import { reactive, watch } from 'vue';
import { BADGES } from '../badges.js';
import { formatList, t } from '../i18n.js';
import { navigate, route } from '../router.js';
import { BadgeGem } from '../components/badges.js';
import { dismissToast, toast, toasts } from '../components/ui.js';
import { notSaved } from '../stores/session-live.js';

export const BADGE_TOAST_SECONDS = 3;

const badgeOf = (id) => BADGES.find((b) => b.id === id);
const nameOf = (id) => t(badgeOf(id)?.name ?? id);

/** Badges earned in the lesson running now, not yet said (their ids, in order). `quiet`: this lesson's are never said. */
export const badgeNews = reactive({ ids: [], quiet: false });

/** The first lesson's end has one job, and it can earn four at once: its badges wait on Your voice, unsaid. */
export function quietBadges(on) {
    badgeNews.quiet = on;
    if (on) badgeNews.ids.splice(0);
}

/**
 * Badges held while the choir's clip is sung and reviewed (the coordinator's review: a toast covered four screens'
 * headings): set by Sing on a clip take, and when it lets go what was earned is said once. Fly the Song holds them too, from the
 * first note to the end of a flight, sung or watched: one covered the AI choir's switch.
 */
export const badgeHold = reactive({ on: false });
/** Held for those, or while a take couldn't be saved: no cheer comes with bad news, it waits until the take is kept. */
const held = () => badgeHold.on || notSaved.any();

/** "New badge: X" or "New badges: X, Y and Z". */
export const badgeWords = (names) => (names.length === 1 ? t('badges.new', { name: names[0] }) : t('badges.newMany', { names: formatList(names) }));

let lately = []; // the badges in the toast last shown

/** The badge toast still up, taken down: what it said, or none. */
function takeDown() {
    const up = toasts.list.filter((item) => item.tone === 'badge');
    for (const item of up) dismissToast(item.id);
    return up.length ? lately : [];
}

function toastBadges(ids) {
    takeDown();
    lately = ids;
    toast(badgeWords(ids.map(nameOf)), { seconds: BADGE_TOAST_SECONDS, tone: 'badge' });
}

/** Says newly earned badges: kept for the lesson's end in a lesson, else one short toast. */
export function sayBadges(ids) {
    if (!ids.length || (route.name === 'learn' && badgeNews.quiet)) return;
    if (route.name === 'learn' || held()) return keep(ids);
    toastBadges(ids);
}

function keep(ids) {
    for (const id of ids) if (!badgeNews.ids.includes(id)) badgeNews.ids.push(id);
}

// Held just as one was being said: it waits with the rest.
watch(
    held,
    (now) => now && keep(takeDown()),
    { flush: 'sync' },
);

// A lesson left before its end (or a choir clip's take let go): what it earned is said once, on the way out.
watch(
    () => [route.name, held()],
    ([name, waits]) => {
        if (name === 'learn' || waits || !badgeNews.ids.length) return;
        toastBadges(badgeNews.ids.splice(0));
    },
);

/**
 * The lesson end's line for the badges it brought (NoteResult, LessonEnd): it takes them from the
 * queue as they arrive (the save may land just after the screen) and says them once: one with its picture
 * and name, several as a count, a link to Your voice where they all are.
 */
export const BadgeLine = {
    components: { BadgeGem },
    data: () => ({ said: [] }),
    template: `
        <p v-if="said.length" role="status" data-badge-line><a href="/voice" class="tap-44 inline-flex min-h-11 items-center gap-2.5 text-start text-[0.9375rem] font-semibold text-cream hover:underline" @click.prevent="navigate('/voice')">
            <BadgeGem :badge="badgeOf(said[0])" :size="28" /><span v-if="said.length === 1">{{ badgeWords(said.map(nameOf)) }}</span><template v-else><span aria-hidden="true">{{ t('badges.newCount', { count: said.length }) }}</span><span class="sr-only">{{ badgeWords(said.map(nameOf)) }}</span></template>
        </a></p>`,
    setup: () => ({ badgeOf, badgeWords, nameOf, navigate }),
    created() {
        this.stop = watch(
            () => badgeNews.ids.length,
            () => {
                if (badgeNews.ids.length) this.said.push(...badgeNews.ids.splice(0));
            },
            { immediate: true },
        );
    },
    unmounted() {
        this.stop?.();
    },
};
