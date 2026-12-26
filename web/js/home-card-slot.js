// One card for you (the Home redesign, 2026-12-02, section 3.4; Hillel's "ship"): Home shows at most one of its cards a
// visit, the first that fits in this order: news by email, the first week card, Install, Remind me, What should we call you? (The AI
// choir's news and offer are the plan's side slot since Home v2.) Each card mounted on Home with a `home-card`
// key says whether it would show; only the first wanting one in order() renders. Off Home (no key) a card is as it was.

import { defineAsyncComponent, reactive } from 'vue';
import { count } from './usage.js';

// The AI choir's news and offer left this list for the plan's side slot (Home v2, home-v2-spec.md section 3).
/**
 * Hillel's order (2026-12-02), with news by email before it (2026-12-24). `firstWeekLeads`: the first week card, which is about their
 * own singing, goes before Install and Remind me, and a card whose file is still on its way keeps its turn meanwhile (the
 * coordinator, 2026-12-26, while Hillel is away; false is the order as it was). web/tests/home-card-slot.test.js holds both.
 */
export const rules = { firstWeekLeads: true };
export const order = () => (rules.firstWeekLeads ? ['news', 'first_week', 'install', 'remind', 'name'] : ['news', 'install', 'remind', 'first_week', 'name']);
const wants = reactive({}); // { key: { [instance uid]: true } }: a card mounted twice (Install) claims once per copy

const turn = reactive({ held: null }); // the card that showed this visit: it keeps the place while it still wants it

const wanted = (key) => Object.values(wants[key] ?? {}).some(Boolean);
const late = reactive({}); // { key: how many of that card are waiting for its file }
const keepsTurn = (key) => rules.firstWeekLeads && late[key] > 0;
/** The first in order that wants the place; nobody while one before it might, its file not here yet. */
const next = () => {
    const key = order().find((k) => wanted(k) || keepsTurn(k));
    return key && wanted(key) ? key : null;
};
/**
 * The card whose turn it is: the one already shown this visit while it still wants to show (a card that arrives later,
 * Install on a phone, never swaps it out), else the first in order() that wants to, or null.
 */
export const cardTurn = () => (turn.held && wanted(turn.held) ? turn.held : next());
const claim = (key, uid, on) => {
    if (!key) return;
    wants[key] = { ...(wants[key] ?? {}), [uid]: !!on };
};

/** A card whose code is fetched when first drawn (`load`): known to be on its way until it's in, or couldn't be had. */
export function lateHomeCard(key, load) {
    const onItsWay = {
        data: () => ({ over: false }),
        created() {
            late[key] = (late[key] ?? 0) + 1;
            loading.catch(() => this.end());
        },
        unmounted() {
            this.end();
        },
        methods: {
            end() {
                if (!this.over) late[key] -= 1;
                this.over = true;
            },
        },
        render: () => null,
    };
    let loading = Promise.resolve();
    return defineAsyncComponent({ delay: 0, loadingComponent: onItsWay, loader: () => (loading = load()) });
}

/** For a card component (Options API): `homeCard` names it on Home; `cardShown` is its render condition there. */
export const homeCardSlot = {
    props: { homeCard: { type: String, default: '' } },
    computed: {
        /** What the card would show by its own rules (a card may narrow this for Home, as ChoirPanel does). */
        homeCardWants() {
            return !!this.shown;
        },
        /** Its place in order(): its key, unless the card says otherwise (ChoirPanel's plain offer). */
        cardKey() {
            return this.homeCard;
        },
        cardShown() {
            if (!this.homeCard) return !!this.shown;
            return this.homeCardWants && cardTurn() === this.cardKey;
        },
    },
    watch: {
        homeCardWants: {
            immediate: true,
            handler(on) {
                claim(this.cardKey, this.$.uid, on);
            },
        },
        cardKey(now, before) {
            claim(before, this.$.uid, false);
            claim(now, this.$.uid, this.homeCardWants);
        },
        // After the render: every card on Home has said by then whether it wants the place, so the first in order() has it, not the
        // first to be worked out.
        cardShown: {
            flush: 'post',
            handler: 'takeCardTurn',
        },
    },
    mounted() {
        this.takeCardTurn();
    },
    methods: {
        /**
         * On screen: it keeps the place this visit, and is counted once. A card's own `onScreen` runs only here (off Home too), so
         * one that's due while another has the place isn't used up: its day, its week's rest and its count wait until it's seen.
         */
        takeCardTurn() {
            if (!this.cardShown) return;
            this.onScreen?.();
            if (!this.homeCard) return;
            turn.held = this.cardKey;
            if (this.cardCounted) return;
            this.cardCounted = true;
            count(`home_card_shown:${this.homeCard}`);
        },
    },
    unmounted() {
        claim(this.cardKey, this.$.uid, false);
        // Home left (no copy of it anywhere now): the place was this visit's, so at the next the order decides again.
        if (turn.held === this.cardKey && !wanted(this.cardKey)) turn.held = null;
    },
};
