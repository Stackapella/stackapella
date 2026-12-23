// New badges, said one celebration at a time (docs/onboarding-review-2.md, Must 5): in a lesson they wait
// for its end and are said there once, merged, as a line in the result (never a toast over the stars,
// the heading or the main button, and never carried into the next lesson); anywhere else, one short
// toast, replacing any badge toast still up. Game mode only: learning.js never says badges in serious.

import { reactive, watch } from 'vue';
import { formatList, t } from '../i18n.js';
import { route } from '../router.js';
import { dismissToast, toast, toasts } from '../components/ui.js';

export const BADGE_TOAST_SECONDS = 3;

/** Badges earned in the lesson running now, not yet said (their names, in order). */
export const badgeNews = reactive({ names: [] });

/**
 * Badges held while the choir's clip is sung and reviewed (the coordinator's review: a toast covered four screens'
 * headings): set by Sing on a clip take, and when it lets go what was earned is said once. Fly the Song holds them too, from the
 * first note to the end of a flight, sung or watched: one covered the AI choir's switch.
 */
export const badgeHold = reactive({ on: false });

/** "New badge: X" or "New badges: X, Y and Z". */
export const badgeWords = (names) => (names.length === 1 ? t('badges.new', { name: names[0] }) : t('badges.newMany', { names: formatList(names) }));

let lately = []; // the names in the toast last shown

/** The badge toast still up, taken down: the names it said, or none. */
function takeDown() {
    const up = toasts.list.filter((item) => item.tone === 'badge');
    for (const item of up) dismissToast(item.id);
    return up.length ? lately : [];
}

function toastBadges(names) {
    takeDown();
    lately = names;
    toast(badgeWords(names), { seconds: BADGE_TOAST_SECONDS, tone: 'badge' });
}

/** Says newly earned badges: kept for the lesson's end in a lesson, else one short toast. */
export function sayBadges(names) {
    if (!names.length) return;
    if (route.name === 'learn' || badgeHold.on) return keep(names);
    toastBadges(names);
}

function keep(names) {
    for (const name of names) if (!badgeNews.names.includes(name)) badgeNews.names.push(name);
}

// Held just as one was being said: it waits with the rest.
watch(
    () => badgeHold.on,
    (held) => held && keep(takeDown()),
    { flush: 'sync' },
);

// A lesson left before its end (or a choir clip's take let go): what it earned is said once, on the way out.
watch(
    () => [route.name, badgeHold.on],
    ([name, held]) => {
        if (name === 'learn' || held || !badgeNews.names.length) return;
        const names = badgeNews.names.splice(0);
        toastBadges(names);
    },
);

/**
 * The lesson end's line for the badges it brought (NoteResult, LessonEnd): it takes them from the
 * queue as they arrive (the save may land just after the screen) and says them once, after the stars
 * and the count have landed.
 */
export const BadgeLine = {
    data: () => ({ said: [] }),
    // Short, so a result's reward row stays one line and the way on stays in view (the first-15-minutes review, item
    // 20): one badge by name, several as a count with their names for a screen reader (Your voice lists them all).
    template: `<p v-if="said.length" class="ge-badge-line" role="status" data-badge-line><template v-if="said.length === 1">{{ badgeWords(said) }}</template><template v-else><span aria-hidden="true">{{ t('badges.newCount', { count: said.length }) }}</span><span class="sr-only">{{ badgeWords(said) }}</span></template></p>`,
    setup: () => ({ badgeWords }),
    created() {
        this.stop = watch(
            () => badgeNews.names.length,
            () => {
                if (badgeNews.names.length) this.said.push(...badgeNews.names.splice(0));
            },
            { immediate: true },
        );
    },
    unmounted() {
        this.stop?.();
    },
};
