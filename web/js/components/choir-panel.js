// Home's "Hear yourself as a choir" panel (Hillel, 2026-11-22: "add the new your-choir feature as a main panel on the app
// page, I'm thinking in the top right"). The Reference layout: a small label, the title, then what's true now: a song
// ready and not yet heard (a row each, Listen; a friend's parts or a friend leaving said by name), one being made, or
// the offer (one muted line, Try it). It replaces Home's old ready card, so a choir is never said twice. On a wide screen
// it sits in the course card's side column (`side`: no card of its own); on a phone, its own card after the course.

import { homeCardSlot } from '../home-card-slot.js';
import { reactive } from 'vue';
import { t } from '../i18n.js';
import { aiOn } from '../ai-choice.js';
import { AiHide } from './ai-hide.js';
import { navigate } from '../router.js';
import { clipSongs, isOpen, ownChoir, ownChoirOn, readyUnseen, togetherOn } from '../own-choir-state.js';

/** A friend who left this song since it was last seen (a choir with friends), if any. */
function leftOf(request) {
    return (request.left ?? []).find((l) => !l.seen) ?? null;
}

/** The friend whose parts just came into this ready song, if any (a choir with friends). */
function friendReady(request) {
    return togetherOn() ? (request.members ?? []).find((m) => m.status === 'ready' && !m.seen) ?? null : null;
}

/** Home's ready songs: ready and not yet heard, or one a friend left since (said whatever the switch). */
export function choirReady() {
    if (!aiOn()) return []; // AI features off: none of the AI choir's news (docs/ai-optional-plan.md)
    const left = (ownChoir.data?.requests ?? []).filter((r) => (r.left ?? []).some((l) => !l.seen));
    const ready = ownChoirOn() ? readyUnseen() : [];
    return [...ready, ...left.filter((r) => !ready.includes(r))];
}

/**
 * Whether Home shows the panel: a song to hear, or the choir on (AI on here: undecided counts, Hillel 2026-11-26, with Hide
 * AI features on the panel itself).
 */
export function choirPanelShown() {
    return choirReady().length > 0 || ownChoirOn();
}

// The plain Try it offer, or the AI choir's "ready" news, showing on Home right now (side column or the one card), by
// instance: Explore leaves its AI choir tile out meanwhile, so the AI choir is on Home once (the Home redesign; the ready
// news too, the coordinator for Hillel, 2026-12-03); dismissed, tried or heard, the tile is back.
const offers = reactive({});
export const choirOfferShowing = () => Object.values(offers).some(Boolean);

export const ChoirPanel = {
    mixins: [homeCardSlot], // one card a visit on Home (js/home-card-slot.js)
    watch: {
        offerShowing: {
            immediate: true,
            handler(on) {
                offers[this.$.uid] = !!on;
            },
        },
    },
    unmounted() {
        delete offers[this.$.uid];
    },
    components: { AiHide },
    props: { side: Boolean },
    computed: {
        rows: () => choirReady(),
        /** A song on its way (the newest), when nothing is waiting to be heard. */
        making: () => (ownChoirOn() ? (ownChoir.data?.requests ?? []).filter((r) => isOpen(r)).at(-1) ?? null : null),
        shown: () => choirPanelShown(),
        /** Its plain offer, or the ready news, on screen (the plan's side slot, or under the plan on a phone). */
        offerShowing() {
            return (this.state === 'try' || this.state === 'ready') && !!this.cardShown;
        },
        state() {
            return this.rows.length ? 'ready' : this.making ? 'making' : 'try';
        },
        together: () => togetherOn(),
    },
    methods: {
        line(r) {
            const left = leftOf(r);
            if (left) return t('ownChoir.together.friendLeft', { name: left.name, song: r.title });
            const friend = friendReady(r);
            if (friend) return t('ownChoir.together.home.owner', { name: friend.name, song: r.title });
            return this.together ? t('ownChoir.together.joined.mine', { song: r.title }) : t('ownChoir.ready.notice', { song: r.title });
        },
        open(templateId) {
            navigate('/t/' + encodeURIComponent(templateId) + '/choir');
        },
        /** Try it: the free song is the one they sing (Hillel), so the first tune's own song (Happy Birthday by default). */
        tryIt() {
            const first = clipSongs()[0];
            this.open(first?.songId ?? (first?.templateId === 'voice-capture' ? 'happy-birthday' : first?.templateId ?? 'happy-birthday'));
        },
    },
    template: `
        <section v-if="cardShown" :class="side ? '' : 'card p-5'" aria-labelledby="choir-panel-title" data-choir-panel :data-choir-panel-state="state">
            <p class="t-section" :class="side ? 'text-accent-strong' : ''">{{ t('ownChoir.home.label') }}</p>
            <h2 id="choir-panel-title" class="mt-1.5 font-semibold leading-snug text-cream" :class="side ? 'text-base' : 'text-lg'">{{ t('ownChoir.title') }}</h2>
            <ul v-if="rows.length" class="mt-2 divide-y divide-line" role="status" data-choir-ready>
                <li v-for="r in rows" :key="r.id" class="flex flex-wrap items-center gap-x-3 gap-y-2 py-3" data-choir-notice>
                    <p class="min-w-0 flex-1 basis-40 text-sm text-cream">{{ line(r) }}</p>
                    <button type="button" class="btn-secondary btn-sm min-h-11" @click="open(r.templateId)">{{ t('ownChoir.ready.button') }}</button>
                </li>
            </ul>
            <template v-else-if="making">
                <p class="mt-1.5 text-sm text-muted" role="status" data-choir-panel-making>{{ t('ownChoir.home.making', { song: making.title }) }}</p>
                <button type="button" class="btn-secondary btn-sm mt-4 min-h-11" @click="open(making.templateId)">{{ t('ownChoir.home.see') }}</button>
            </template>
            <template v-else>
                <p class="mt-1.5 text-sm text-muted">{{ t('ownChoir.home.body') }}</p>
                <!-- Not for me beside Try it, as the install card's Not now (AI's first showing only). -->
                <div class="mt-4 flex flex-wrap items-center gap-3">
                    <!-- The plan's rail is quieter (layout 1b): Try it a link there, a button on its own card. -->
                    <button type="button" :class="side ? 'link inline-flex min-h-11 items-center gap-1.5 font-semibold' : 'btn-secondary btn-sm min-h-11'" data-choir-try @click="tryIt">{{ t('ownChoir.home.try') }}<span v-if="side" aria-hidden="true" class="rtl:-scale-x-100">→</span></button>
                    <AiHide where="home_choir" />
                </div>
            </template>
            <div v-if="rows.length || making" class="flex justify-end"><AiHide where="home_choir" /></div>
        </section>`,
};
