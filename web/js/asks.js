// The ask ledger's rules live in js/ask-ledger.js (no Vue, so the site's pages read them too); here the app adds the
// walls on screen, which hold every other account ask while one is up, and askDue, the check every ask makes.

import { defineAsyncComponent, h, reactive } from 'vue';
import { askAllowed, isAccountAsk, readLedger } from './ask-ledger.js';

export * from './ask-ledger.js';

/** The walls on screen now, by their own id: held in memory only, so nothing waits once they're gone. Reactive, so an ask hides as one comes. */
const walls = reactive(new Set());

/** A wall is on screen (its id): every other account ask waits while it's up. */
export function wallUp(id) {
    walls.add(id);
}

/** That wall is gone. */
export function wallDown(id) {
    walls.delete(id);
}

let lazyWalls = 0;

/**
 * An account wall loaded when it shows (`load`, lazy.js lazyView's loader): up from the moment it's put on the page, not
 * once its module arrives, so an account ask lower down (the Safari loss card) doesn't show, and keep the day's ask and
 * start its month, in the gap before the wall's own created() runs. Its props and class pass through.
 */
export function lazyWall(load) {
    const Wall = defineAsyncComponent(load);
    return {
        name: 'LazyWall',
        inheritAttrs: false,
        data: () => ({ wallId: `lazy-wall-${++lazyWalls}` }),
        created() {
            wallUp(this.wallId);
        },
        unmounted() {
            wallDown(this.wallId);
        },
        render() {
            return h(Wall, this.$attrs);
        },
    };
}

/** What holds every other ask while it's on screen (Home's one question, js/home-question.js): in memory only, as the walls. */
const holds = reactive(new Set());

/** `id` is on screen (`on`), or gone: meanwhile no other ask starts. */
export function askHold(id, on) {
    if (on) holds.add(id);
    else holds.delete(id);
}

/** Whether an ask other than `name` is on screen now and holds the rest. */
export const askHeld = (name) => [...holds].some((id) => id !== name);

/** Whether a wall is on screen now. */
export const wallShowing = () => walls.size > 0;

/** Whether the ask `name` may show now on this device: within the caps, nothing holding it, and an account ask only with no wall up. */
export const askDue = (name, now = Date.now()) => !holds.size && !(isAccountAsk(name) && wallShowing()) && askAllowed(name, readLedger(), now);


/**
 * The first session's wrap on screen (components/session-wrap.js): `shown` once it has drawn, `asking` while its keep-it ask
 * is up. Its loader is lazy, so a lesson end's song offer reads this to wait beside the wrap's ask (ux-coherence item 9).
 */
export const wrapAsk = reactive({ shown: false, asking: false });
