// Your choir (the Home redesign, 2026-12-02, section 3 (d); Hillel: "ship"): a director's choir leads Home, one card per
// group they direct (two, then See all): the name, the next rehearsal and how many singers have started their part
// (groups.list `progress`, the director's own), Open as a quiet button and Invite singers as a link: Home's one dark button is
// what they do every day, their own lesson (Hillel's designs, 2026-12-25).

import { formatDate, formatNumber, t } from '../i18n.js';
import { navigate } from '../router.js';
import { count } from '../usage.js';

const SHOWN = 2;

/** The groups this account directs, with their progress, as Home shows them (at most two). */
export const directed = (groups = []) => groups.filter((g) => g?.role === 'director' && g.progress);

export const YourChoir = {
    props: { groups: { type: Array, default: () => [] } },
    template: `
        <section v-if="cards.length" class="space-y-3" aria-labelledby="your-choir-title" data-your-choir>
            <div v-if="more" class="flex justify-end">
                <a href="/groups" class="btn-go" data-your-choir-all @click.prevent="navigate('/groups')">{{ t('home.seeAllCount', { count: formatNumber(all.length) }) }}</a>
            </div>
            <article v-for="(g, i) in cards" :key="g.id" class="pa-choir relative overflow-hidden rounded-stage border border-edge bg-panel p-5 md:p-8" :data-your-choir-card="g.id">
                <!-- The eyebrow names the section and sits on its first sheet, over the choir's name (Hillel's painted Home). -->
                <p v-if="i === 0" id="your-choir-title" class="t-section mb-2">{{ t('home.yourChoir.eyebrow') }}</p>
                <h2 class="t-title text-cream" translate="no">{{ g.name }}</h2>
                <p class="mt-2 text-sm text-muted" data-your-choir-line>{{ line(g) }}</p>
                <!-- The line's own numbers again as a row of dashes, one a singer (up to 24): decoration, so nothing is said twice. -->
                <p v-if="dashes(g)" class="pa-dashes" aria-hidden="true"><i v-for="n in dashes(g)" :key="n" :data-on="n <= g.progress.started ? '' : null"></i></p>
                <div class="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <a :href="'/groups/' + g.id" class="btn-secondary btn-sm" data-your-choir-open @click.prevent="open(g)"><span translate="no">{{ t('home.yourChoir.open', { name: g.name }) }}</span></a>
                    <a :href="'/groups/' + g.id + '?invite=1'" class="link tap-44" data-your-choir-invite @click.prevent="navigate('/groups/' + g.id + '?invite=1')">{{ t('home.yourChoir.invite') }}</a>
                </div>
                <span v-if="i === 0" class="pa-village" aria-hidden="true"></span>
            </article>
            <!-- The groups they don't direct (or past the two cards), once, as a line: the old groups band goes while this shows. -->
            <p v-if="others.length" class="text-sm text-muted" data-your-choir-others>{{ t('home.yourChoir.others') }}
                <template v-for="(g, i) in others" :key="g.id"><a :href="'/groups/' + g.id" class="link" translate="no" @click.prevent="navigate('/groups/' + g.id)">{{ g.name }}</a>{{ i < others.length - 1 ? ', ' : '' }}</template>
            </p>
        </section>`,
    setup: () => ({ formatNumber, navigate }),
    computed: {
        all: (vm) => directed(vm.groups),
        cards: (vm) => vm.all.slice(0, SHOWN),
        more: (vm) => vm.all.length > SHOWN,
        /** Every other group: the ones they sing in, and directed ones past the two cards. */
        others: (vm) => (vm.groups ?? []).filter((g) => g && !vm.cards.some((c) => c.id === g.id)),
    },
    mounted() {
        if (this.cards.length) count('home_card_shown:your_choir');
    },
    methods: {
        /** How many dashes a card draws: one a singer, none for a choir of one or past 24 (the line says the numbers). */
        dashes: (g) => (g.progress.singers > 1 && g.progress.singers <= 24 ? g.progress.singers : 0),
        /** "Rehearsal Thursday 4 December · 6 of 14 singers have started their part", or the singers alone. */
        line(g) {
            const started = t('home.yourChoir.started', { started: formatNumber(g.progress.started), singers: formatNumber(g.progress.singers) });
            const day = g.progress.nextRehearsal;
            if (!day) return started;
            const date = formatDate(`${day}T12:00:00`, { weekday: 'long', day: 'numeric', month: 'long' });
            return `${t('home.yourChoir.rehearsal', { date })} · ${started}`;
        },
        open(g) {
            count('home_choir_card_tap');
            navigate('/groups/' + g.id);
        },
    },
};
