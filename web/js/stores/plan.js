// Plus (docs/pricing-plan.md; contract/api.md "Plus and billing"): the account's plan and
// subscription, the prices, Checkout and the billing portal. The app never sees a card: it opens
// Stripe's page, and reads the plan again when it comes back to the foreground.

import { reactive } from 'vue';
import { api } from '../api.js';
import { account, loadAccount } from './account.js';
import { teams } from '../teams.js';

export const plan = reactive({ billing: null, prices: null, loaded: false });

/** On Plus now: the account says so (a trial counts). */
export function isPlus() {
    return account.me?.plan === 'plus';
}

/** The account's plan and subscription (billing.show), kept for the offline grace. */
export async function loadBilling() {
    if (!account.me) {
        plan.billing = null;
        plan.loaded = true;
        return null;
    }
    try {
        const { data } = await api.billing.show();
        plan.billing = data;
        // The account's own plan follows (a Checkout just finished, a plan that ended).
        if (account.me && data.plan !== account.me.plan) await loadAccount({ fresh: true });
    } catch (error) {
        if (error?.code !== 'offline') console.warn('The plan was not read', error);
    } finally {
        plan.loaded = true;
    }
    return plan.billing;
}

export async function loadPrices() {
    if (plan.prices) return plan.prices;
    plan.prices = (await api.billing.prices()).data;
    return plan.prices;
}

/** The currency to show first: the person's region's, else dollars (a returning subscriber's is theirs). */
export function guessCurrency(language = navigator.language, zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '') {
    const region = (language.split('-')[1] ?? '').toUpperCase();
    if (region === 'GB' || zone === 'Europe/London') return 'gbp';
    const euro = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'];
    if (euro.includes(region) || (zone.startsWith('Europe/') && !['Europe/London', 'Europe/Zurich', 'Europe/Oslo', 'Europe/Stockholm', 'Europe/Copenhagen', 'Europe/Warsaw', 'Europe/Prague', 'Europe/Budapest', 'Europe/Bucharest', 'Europe/Sofia', 'Europe/Istanbul', 'Europe/Moscow', 'Europe/Kiev', 'Europe/Kyiv'].includes(zone))) return 'eur';
    return 'usd';
}

/**
 * Starts Checkout from an upgrade `moment` (counted on the server, never in the browser) and opens
 * Stripe's page. Resolves with nothing (the page is left), or throws the refusal.
 */
export async function checkout({ interval, currency, moment, startNowConsent = false }) {
    const { data } = await api.billing.checkout({ interval, currency, moment, startNowConsent });
    openStripe(data.url);
}

/** Stripe's billing portal: change plan or card, see invoices, cancel. */
export async function portal() {
    const { data } = await api.billing.portal();
    openStripe(data.url);
}

/** In the installed app, Stripe opens in the system browser; in a tab, the tab goes there. (A flow replaces `open`.) */
export const stripe = {
    open(url) {
        if (window.matchMedia?.('(display-mode: standalone)').matches) window.open(url, '_blank', 'noopener');
        else location.assign(url);
    },
};
const openStripe = (url) => stripe.open(url);

let watching = false;
/** Back in the app (after Checkout in another window, say): the plan is read again. */
export function watchPlan() {
    if (watching) return;
    watching = true;
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && account.me && loadBilling());
}

// ---- Read-only projects (contract/api.md, "Plus and billing") -------------------------------------

/**
 * Why a project can be played and exported but not changed, or null: past the free plan's limit
 * after a downgrade ('limit'). Every library song is free since 2026-11-07 (Plus is for singing with
 * others), so a song never locks a project any more, online or off.
 */
export function lockReason(project) {
    if (!project || project.beta || project.course) return null;
    // A friend's song paused because its starter's Plus ended (teaming up is Plus, behind plus_teams): listened to and kept,
    // nothing new recorded until it opens again.
    if (project.readOnly === 'plus_ended' && project.shared && teams.on) return 'plus_ended';
    // A shared private arrangement without this person's own Plus (plus_private, Hillel 2026-11-17), its creator too: kept,
    // every take with it, nothing new recorded, and the Plus sheet on opening it.
    if (project.readOnly === 'plus_needed' && teams.private) return 'plus_needed';
    return project.readOnly === 'limit' ? 'limit' : null;
}

// ---- The app-only gates (docs/features.md, "In the app only") -------------------------------------
// Courses, songs and workouts are free (2026-11-06 and 11-07); Plus is singing with others, and the solo extras.

/** Learning tracks are sold (auth.config's tracksPlus, the tracks_plus switch; docs/plus-sales-plan.md, section 2). */
export const tracksSold = () => !!account.config?.tracksPlus;

/**
 * Whether this account may take a library song's learning tracks (`templateId`), as a file, while tracks_plus is on:
 *   - 'account': a guest, who makes a free account first;
 *   - 'owned': Plus (a choir plan's seat counts: account.show's plan), the song bought or their free one, a song of a
 *     choir they sing in (auth.config `tracks`.songs), or the December pass running;
 *   - 'claim': the free song not taken yet: this one becomes it, by tracks.claim, before the file is made;
 *   - 'locked': the free song is another, so this one is the track sheet's: Plus (Hillel, 2026-11-28: no one-offs).
 * Playing is free everywhere; only the file is gated. Off, practice tracks are as before (free with an account).
 */
export function trackAccess(templateId, tracks = account.config?.tracks ?? null) {
    if (!account.me) return 'account';
    if (isPlus()) return 'owned';
    if (!tracks) return 'owned'; // the server sends none while tracks_plus is off
    if (tracks.freeSong === templateId || (tracks.songs ?? []).includes(templateId)) return 'owned';
    return tracks.freeSong ? 'locked' : 'claim';
}

/**
 * MP3 and stems are Plus. A library song's practice track (your part louder, or without it) is MP3 with a free account
 * (brief C, 2026-11-23); with tracks_plus on, as MP3 or WAV, it's the first song free with an account, then Plus
 * (trackAccess; the dialog asks for the account itself, and the track sheet takes the rest).
 */
export function exportNeedsPlus(format, { practiceTrack = false, templateId = null } = {}) {
    if (practiceTrack && tracksSold() && (format === 'mp3' || format === 'wav')) return trackAccess(templateId) === 'locked';
    if (practiceTrack && format === 'mp3') return false;
    return (format === 'mp3' || format === 'stems') && !isPlus();
}
