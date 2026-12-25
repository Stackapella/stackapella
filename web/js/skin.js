// One look since 2026-12-24 (docs/one-look-plan.md): `rewards()` says whether stars, XP, the level, badges, weeks in a row and
// leaderboards show (Settings > Stars and badges; js/stores/appearance.js), and <Rewards> shows its slot only then. `game()`
// (never on now), <GameOnly> and `sk()` are the arcade look's, kept until its code goes (step 2 there).

import { t } from './i18n.js';
import { game, rewards } from './stores/appearance.js';

export { game, rewards };

/** The words of the one look: the first key's. The second was the arcade's. */
export function sk(key, gameKey, values = {}) {
    return t(game() ? gameKey : key, values);
}

/** Its slot only while stars and badges are on. */
export const Rewards = {
    setup: () => ({ rewards }),
    template: `<template v-if="rewards()"><slot /></template>`,
};

/** The arcade look's: nothing, now. */
export const GameOnly = {
    setup: () => ({ game }),
    template: `<template v-if="game()"><slot /></template>`,
};
