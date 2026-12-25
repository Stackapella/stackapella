// How the app looks (docs/decisions.md, "themes"): Mode (Light, Dark, or Match my device) and
// Colour (Stage, Warm, Midnight or Graphite, each named by mode: Stage and Spotlight, Ember and Warm,
// Midnight and Sky, Graphite and Paper), any with any. Plum went (Hillel, 2026-10-27): a choice of it
// shows as the mode's own colour. Kept on this device (js/theme-boot.js
// applies it before the page paints) and, signed in, on the account, so a new device picks it up.
// Until the person chooses, it follows the device (Auto; Hillel, 2026-11-17: "Auto everywhere, calm"); a colour not chosen
// is the mode's own (Graphite in dark, Warm in light). One look since 2026-12-24 (docs/one-look-plan.md). Stars and badges, on
// or off, are kept beside it (`rewards`, below): the account holds both in its `appearance`.

import { reactive } from 'vue';
import { api } from '../api.js';
import { local } from '../storage.js';
import { onRead } from '../colors.js';
import { account } from './account.js';
import { count } from '../usage.js';

export const MODES = ['light', 'dark', 'system'];
export const FAMILIES = ['stage', 'warm', 'midnight', 'graphite'];
/** The colour of each mode until one is chosen (docs/decisions.md, "themes and songs, adjusted"). */
// The mode's own colour when none is chosen (js/theme-boot.js): Graphite in dark since 2026-11-23.
export const DEFAULT_COLOUR = { dark: 'graphite', light: 'warm' };
const KEY = 'stackapella.appearance';

/** The choice the boot script applied (this address's, or the other host's if newer), or null. */
function stored() {
    const choice = window.stackapellaTheme?.chosen?.();
    if (choice && Object.keys(choice).length) return choice; // any part of one: a choice made on the site is only in the cookie
    try {
        return JSON.parse(local.get(KEY) || 'null');
    } catch (error) {
        console.warn('The remembered look was unreadable', error);
        return null;
    }
}

/**
 * `mode`, `colour` and `accent` as chosen (null before a choice; a null accent is the palette's own),
 * `theme` the one showing ("warm-dark"), `version` bumped on each change.
 */
export const appearance = reactive({ mode: stored()?.mode ?? null, colour: stored()?.colour ?? null, accent: stored()?.accent ?? null, customAccent: stored()?.customAccent ?? null, theme: document.documentElement.dataset.theme || 'warm-dark', version: 0 });

// The boot script applies every change (and the system's, in Match my device): canvases redraw.
document.addEventListener('stackapella:theme', (event) => {
    appearance.theme = event.detail;
    const chosen = window.stackapellaTheme?.chosen?.() ?? {};
    // Every choice: light or dark chosen elsewhere (the account, another tab) showed stale here
    // (the panel said "Dark" on a light page).
    if ('mode' in chosen) appearance.mode = chosen.mode ?? null;
    if ('colour' in chosen) appearance.colour = chosen.colour ?? null;
    if ('accent' in chosen) appearance.accent = chosen.accent ?? null;
    if ('customAccent' in chosen) appearance.customAccent = chosen.customAccent ?? null;
    appearance.version++;
});
onRead(() => appearance.version); // a color painted into a view follows the look too

/**
 * Whether the arcade look is on: never, since 2026-12-24. What still asks goes with the rest of that look
 * (docs/one-look-plan.md, step 2). What was a reward behind it asks rewards() instead.
 */
export const game = () => false;

// ---- Stars and badges, on or off ------------------------------------------------------------------
// The one switch (Settings; docs/one-look-ux.md, section 2): stars, XP, the level, badges, weeks in a row and leaderboards. On
// for everyone (Hillel, 2026-12-24: "lets default the game featur son for people but they can turn them off ig they prefer").
// Off shows the plain measures alone, and everything is still recorded. Kept on this device as { on, sent } once chosen (`sent`:
// the account has it), and on the account as appearance.rewards, null until chosen.
const REWARDS = 'stackapella.rewards';

function keptRewards() {
    try {
        const kept = JSON.parse(local.get(REWARDS) || 'null');
        return typeof kept?.on === 'boolean' ? { on: kept.on, sent: kept.sent === true } : null;
    } catch (error) {
        console.warn('Stars and badges, on or off, was unreadable; they start as they do for anyone', error);
        return null;
    }
}

/**
 * What a device that hasn't chosen starts with: on, but for one where game mode was turned off by hand before it went, which was
 * a no to all of this (the stored `skin`, 'serious' only once chosen; js/theme-boot.js keeps it as it was). Pure, for the tests.
 */
export const rewardsGuess = (choice) => choice?.skin !== 'serious';

const rewardsNow = reactive({ kept: keptRewards(), guess: rewardsGuess(stored()) });
const keepRewards = (kept) => {
    rewardsNow.kept = kept;
    local.set(REWARDS, JSON.stringify(kept));
};

/** Whether stars, XP, the level, badges, weeks in a row and leaderboards show. */
export const rewards = () => rewardsNow.kept?.on ?? rewardsNow.guess;

/** Whether anyone has chosen, here or on the account taken in here. */
export const rewardsChosen = () => rewardsNow.kept !== null;

/** Whether this device had game mode on when it went: its scores went to the boards by themselves, and it's told once. */
export const hadArcade = () => stored()?.skin === 'game';

/** The switch: shown at once, kept on this device and, signed in, on the account. */
export async function setRewards(on) {
    if (rewards() !== on) count(on ? 'rewards_on' : 'rewards_off');
    keepRewards({ on, sent: false });
    if (account.me) await toAccount({ rewards: on, ...firstLook(account.me.appearance) });
}

/**
 * This device's answer against the account's, signed in: 'device' (this one goes to the account), 'account' (its answer is
 * taken) or 'same'. A tap not yet on the account always goes; a guess only fills an account that has no answer, and only where
 * it's a no; an answer that went to one account is never passed to another signed in here later. Pure, for the tests.
 */
export function rewardsFrom(kept, guess, theirs) {
    if (kept && !kept.sent) return 'device';
    if (typeof theirs === 'boolean') return kept?.on === theirs ? 'same' : 'account';
    return !kept && !guess ? 'device' : 'same';
}

let waiting = null; // the choices not yet sent, merged: the latest of each field
let sending = null; // the save on its way, if any
const UNSENT = 'stackapella.appearanceUnsent'; // choices the account hasn't confirmed yet, kept through a reload
// When this device's look and the account's last agreed (a time): a choice made after it, here or on
// the other host (the shared cookie), is newer than the account's and goes to it, never undone by it.
const SYNCED = 'stackapella.appearanceSynced';
const agreed = (at = Date.now()) => local.set(SYNCED, String(at));

function unsent() {
    try {
        const kept = JSON.parse(local.get(UNSENT) || 'null');
        return kept && typeof kept === 'object' ? kept : null;
    } catch {
        return null; // unreadable: nothing waiting
    }
}

/**
 * Sends the choices to the account one save at a time, the latest of each field: a switch
 * flipped twice in a second used to send two saves at once, and the first to reach the account
 * could be the last kept. What isn't confirmed yet is also kept on the device, so a page left (or
 * offline) before the save gets there sends it on the next load instead of taking the account's
 * older answer (the arranger's funnel run: flipped off and on, then reloaded, it came back off).
 */
function toAccount(fields) {
    waiting = { ...(waiting ?? {}), ...fields };
    local.set(UNSENT, JSON.stringify({ ...(unsent() ?? {}), ...fields }));
    sending ??= (async () => {
        try {
            while (waiting && account.me) {
                const appearance = waiting;
                waiting = null;
                try {
                    account.me = (await api.account.update({ appearance })).data;
                    if ('rewards' in appearance && (rewardsNow.kept?.on ?? appearance.rewards) === appearance.rewards) keepRewards({ on: appearance.rewards, sent: true });
                    if (!waiting) {
                        local.remove(UNSENT); // confirmed, with nothing newer behind it
                        agreed();
                    }
                } catch (error) {
                    console.warn('The look was not saved to the account', error); // kept here; sent with the next choice
                }
            }
        } finally {
            sending = null;
            waiting = null;
        }
    })();
    return sending;
}

/** The light or dark chosen: 'light', 'dark' or 'system' (Auto, until chosen). */
export const modeChosen = () => appearance.mode ?? 'system';

/** The mode showing now (Match my device resolved). */
export const shownMode = () => (appearance.theme.endsWith('-light') ? 'light' : 'dark');

/** The colour showing now (the chosen one, or the mode's own). */
export const shownColour = () => appearance.theme.split('-')[0];

/**
 * Chooses a mode, colour or accent: shown at once, kept here, and sent to the account. A colour
 * left unchosen (null) stays the mode's own; a null accent is the palette's own.
 */
export async function setAppearance({ mode = appearance.mode ?? 'system', colour = appearance.colour, accent = appearance.accent, customAccent = appearance.customAccent } = {}) {
    // A custom accent (accent 'custom') carries its colour; any other choice drops it.
    const custom = accent === 'custom' ? customAccent ?? null : null;
    Object.assign(appearance, { mode, colour: colour ?? null, accent: accent ?? null, customAccent: custom });
    // Kept here and shared with Stackapella's other host by the boot script (one writer for every page).
    const choice = { mode, colour: colour ?? null, accent: accent ?? null, customAccent: custom };
    if (window.stackapellaTheme?.choose) window.stackapellaTheme.choose(choice);
    else local.set(KEY, JSON.stringify({ ...choice, at: Date.now() }));
    if (account.me) await toAccount({ mode, ...(colour ? { colour } : {}), accent: accent ?? null, ...(custom ? { customAccent: custom } : { customAccent: undefined }) });
}

/**
 * Signed in: the account's choice wins (Hillel's "the theme follows you"), and goes into this
 * device's choice and the shared cookie, so the public pages follow too. The account's default
 * (nothing chosen yet) changes nothing.
 */
export function adoptAccountAppearance(theirs) {
    // null until chosen (contract/api.md, account.show's `appearance`); undefined signed out.
    if (sending) return; // an answer to this device's own save, with another choice on its way
    // Choices this device made that never reached the account (the page left first, or offline):
    // they're newer than the account's, so they go now, and the account's look waits.
    const left = unsent();
    if (left) {
        if (account.me) toAccount(left);
        return;
    }
    if (theirs === undefined) return;
    const answer = rewardsFrom(rewardsNow.kept, rewardsNow.guess, theirs?.rewards ?? null);
    if (answer === 'account') keepRewards({ on: theirs.rewards, sent: true });
    if (answer === 'device' && account.me) toAccount({ rewards: rewards(), ...firstLook(theirs) });
    if (!theirs) return;
    const mine = stored() ?? {};
    const synced = local.get(SYNCED);
    const decision = accountOrDevice(mine, theirs, synced === null ? null : Number(synced));
    if (decision === 'same') return agreed(mine.at || Date.now());
    if (decision === 'device') {
        // Chosen here (or on the other host) since the two last agreed: it goes to the account.
        if (account.me && mine.mode) toAccount(lookOf(mine));
        return;
    }
    const same = (mine.mode ?? null) === (theirs.mode ?? null) && (mine.colour ?? null) === (theirs.colour ?? null) && (mine.accent ?? null) === (theirs.accent ?? null) && (mine.customAccent ?? null) === (theirs.customAccent ?? null);
    if (same) return;
    const choice = { mode: theirs.mode, colour: theirs.colour ?? null, accent: theirs.accent ?? null, customAccent: theirs.accent === 'custom' ? theirs.customAccent ?? null : null };
    Object.assign(appearance, choice);
    if (window.stackapellaTheme?.choose) window.stackapellaTheme.choose(choice);
    else local.set(KEY, JSON.stringify({ ...choice, at: Date.now() }));
    agreed();
}

/** The account's fields for this device's look. */
const lookOf = (mine) => ({ mode: mine.mode, colour: mine.colour ?? null, accent: mine.accent ?? null, ...(mine.accent === 'custom' && mine.customAccent ? { customAccent: mine.customAccent } : {}) });

/** This device's look, to go along with the first thing an account that has none is told: else it would read as Auto, and win over this one. */
function firstLook(theirs) {
    const mine = stored();
    return !theirs && mine?.mode ? lookOf(mine) : {};
}

/**
 * Whose look stands, signed in: 'same' (nothing to do), 'device' (this device's choice is newer than
 * the last time the two agreed, so it goes to the account) or 'account' (the account's is taken).
 * A device that has never agreed with the account (`synced` null) takes the account's, as a new
 * device does, unless the account's says nothing (all as it starts: the server fills that in when something else is saved
 * first) and this device has chosen. Pure, for the tests.
 */
export function accountOrDevice(mine, theirs, synced) {
    const look = (x) => [x?.mode ?? null, x?.colour ?? null, x?.accent ?? null, x?.accent === 'custom' ? x?.customAccent ?? null : null].join('|');
    if (!theirs?.mode || look(mine) === look(theirs)) return 'same';
    if (synced === null) return mine?.mode && look(theirs) === look({ mode: 'system' }) ? 'device' : 'account';
    return (mine?.at || 0) > synced ? 'device' : 'account';
}
