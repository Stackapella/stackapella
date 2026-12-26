// Whether Home shows Fly the Song's announcement (components/fly-news.js; Hillel, 2026-12-24: news is told in the app). It's for
// accounts made before the news, as to a newer one the game was always there; closed, tapped or flown, it's done with, kept on
// this device for each account that has been here. A next announcement has a key and a day of its own.

import { reactive } from 'vue';
import { flySongOn } from './fly-song.js';
import { local } from './storage.js';
import { account } from './stores/account.js';

const KEY = 'stackapella.flyNews'; // the accounts done with it here, newest last: ["<account id>"]
const MOST = 12;
const ANNOUNCED = Date.parse('2026-12-25T00:00:00Z');

function read() {
    try {
        const kept = JSON.parse(local.get(KEY) ?? '[]');
        return Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : [];
    } catch (error) {
        console.info('Which news was closed was unreadable', error?.message ?? error);
        return [];
    }
}

const state = reactive({ done: read() });

/** Here before the news, so it is news to them. */
export const hereBefore = () => !!account.me?.id && !(Date.parse(account.me.createdAt) >= ANNOUNCED);

/** While the game is open to them, until they're done with it. */
export const flyNewsShown = () => hereBefore() && flySongOn() && !state.done.includes(account.me.id);

/** Closed, one of its buttons tapped, or a song flown (views/kite.js). */
export function doneWithFlyNews() {
    const id = account.me?.id;
    if (!id || state.done.includes(id)) return;
    state.done = [...state.done, id].slice(-MOST);
    local.set(KEY, JSON.stringify(state.done));
}
