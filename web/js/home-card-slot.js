// One card for you (the Home redesign, 2026-12-02, section 3.4; Hillel's "ship"): Home shows at most one of its cards a
// visit, the first that fits in this order: an AI choir song ready (ChoirPanel's news), Install, Remind me, the first week
// card, What should we call you?, then ChoirPanel's plain offer. Each card mounted on Home with a `home-card`
// key says whether it would show; only the first wanting one in ORDER renders. Off Home (no key) a card is as it was.

import { reactive } from 'vue';
import { count } from './usage.js';

// choir_offer: ChoirPanel's plain Try it, kept on Home last of all for AI's first showing and its Not for me (Hillel,
// 2026-11-26), beside Explore's tile.
export const ORDER = ['choir_panel', 'install', 'remind', 'first_week', 'name', 'choir_offer'];
const wants = reactive({}); // { key: { [instance uid]: true } }: a card mounted twice (Install) claims once per copy

const turn = reactive({ held: null }); // the card that showed this visit: it keeps the place while it still wants it

const wanted = (key) => Object.values(wants[key] ?? {}).some(Boolean);
/**
 * The card whose turn it is: the one already shown this visit while it still wants to show (a card that arrives later,
 * Install on a phone, never swaps it out), else the first in ORDER that wants to, or null.
 */
export const cardTurn = () => (turn.held && wanted(turn.held) ? turn.held : ORDER.find(wanted) ?? null);
const claim = (key, uid, on) => {
    if (!key) return;
    wants[key] = { ...(wants[key] ?? {}), [uid]: !!on };
};

/** For a card component (Options API): `homeCard` names it on Home; `cardShown` is its render condition there. */
export const homeCardSlot = {
    props: { homeCard: { type: String, default: '' } },
    computed: {
        /** What the card would show by its own rules (a card may narrow this for Home, as ChoirPanel does). */
        homeCardWants() {
            return !!this.shown;
        },
        /** Its place in ORDER: its key, unless the card says otherwise (ChoirPanel's plain offer). */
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
        cardShown: {
            immediate: true,
            handler(on) {
                if (on && this.homeCard) turn.held = this.cardKey;
                if (on && this.homeCard && !this.cardCounted) {
                    this.cardCounted = true;
                    count(`home_card_shown:${this.homeCard}`);
                }
            },
        },
    },
    unmounted() {
        claim(this.cardKey, this.$.uid, false);
    },
};
