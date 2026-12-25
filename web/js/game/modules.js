// The rewards' own modules (stars and badges on; js/stores/appearance.js, rewards()), each fetched when a screen first needs it, so
// a singer who has them off, or never opens a leaderboard, never downloads them. One look since 2026-12-24
// (docs/one-look-plan.md): the arcade look's pieces that were loaded here (its title cards, its cues, its map) are not any more.

import { defineAsyncComponent, markRaw, reactive } from 'vue';

const LOADERS = {
    daily: () => import('./daily.js'),
    ghost: () => import('./ghost.js'),
    badgeNews: () => import('./badge-news.js'),
    boards: () => import('../components/boards.js'),
};

/** The modules loaded so far, by name (reactive, so a template using one draws again once it's in). */
export const loaded = reactive({});
const pending = {};

/** Module `name`, loading it once. */
export function load(name) {
    return (pending[name] ??= LOADERS[name]().then((module) => (loaded[name] = markRaw(module))));
}

/** A component of one of them, drawn once its module is in. */
export const lazyComponent = (name, exportName) => defineAsyncComponent(() => load(name).then((module) => module[exportName]));

// badge-news.js: new badges, said once where they were earned.
export function sayBadges(ids) {
    if (!ids.length) return;
    load('badgeNews').then((module) => module.sayBadges(ids)).catch((error) => console.error('Badges not said', error));
}

/** The first lesson's badges aren't said (badge-news.js, quietBadges). */
export const quietBadges = (on) => load('badgeNews').then((module) => module.quietBadges(on)).catch((error) => console.error('Badges not hushed', error));

// ghost.js: the line of your best take, kept so it can be drawn again one day (docs/one-look-ux.md, section 7).
export const ghostModule = () => load('ghost');

// components/boards.js: the leaderboards.
export const setGlobal = (on) => load('boards').then((module) => module.setGlobal(on));
