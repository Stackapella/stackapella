// Plus (docs/pricing-plan.md; contract/api.md "Plus and billing"): the account's plan and
// subscription, the prices, Checkout and the billing portal. The app never sees a card: it opens
// Stripe's page, and reads the plan again when it comes back to the foreground.

import { reactive } from 'vue';
import { api } from '../api.js';
import { account, loadAccount, selfHosted } from './account.js';
import { mine } from './templates.js';
import { hasTake } from '../practice.js';
import { teams } from '../teams.js';
import { count, openedAs } from '../usage.js';
import { mayReload, notSaved } from './session-live.js';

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
 * Stripe's page. Resolves with nothing (the page is left, or components/stripe-link.js shows the link), or throws the refusal.
 */
export async function checkout({ interval, currency, moment, startNowConsent = false }) {
    const { data } = await api.billing.checkout({ interval, currency, moment, startNowConsent });
    await openStripe(data.url, 'plus');
}

/** Stripe's billing portal: change plan or card, see invoices, cancel. `at`: the button's place, for its link (StripeLink). */
export async function portal(at) {
    const { data } = await api.billing.portal();
    await openStripe(data.url, at, 'billing');
}

/**
 * Stripe's page: in a tab, the tab goes there ('here'); in the installed app it opens a window of its own ('window'), which
 * an iPhone may refuse, since the tap is over by the time the server has answered ('blocked'). Never 'noopener' here: with
 * it window.open always answers null, and a refusal can't be told; the opener is cut by hand. (A flow replaces `open`.)
 */
export const stripe = {
    open(url) {
        if (openedAs() !== 'app') {
            location.assign(url);
            return 'here';
        }
        const opened = window.open(url, '_blank');
        if (!opened) return 'blocked';
        try {
            opened.opener = null;
        } catch (error) {
            console.info('The Stripe window is already its own', error?.message ?? error);
        }
        return 'window';
    },
};

/**
 * In the installed app, the Stripe page just asked for, as a link to tap (components/stripe-link.js): a tap on a link always
 * opens, and a window that says it opened may still not be seen. `at`: the place whose button asked; `blocked`: no window.
 */
export const stripeLink = reactive({ url: null, at: null, kind: 'payment', blocked: false });
const PORTAL_MS = 4 * 60_000; // a billing portal's address works for about 5 minutes
let portalTimer = null;

/** The link goes: `at`'s, or whichever there is. */
export function clearStripeLink(at = stripeLink.at) {
    if (stripeLink.at !== at) return;
    clearTimeout(portalTimer);
    Object.assign(stripeLink, { url: null, at: null, kind: 'payment', blocked: false });
}

/** Opens Stripe's page for the button at `at` (`kind`: payment, or billing for the portal), leaving its link in the installed app. In a tab, this page goes. */
export async function openStripe(url, at, kind = 'payment') {
    if (openedAs() !== 'app' && notSaved.any() && !(await mayReload())) return;
    clearStripeLink();
    const how = stripe.open(url);
    if (how !== 'window' && how !== 'blocked') return;
    Object.assign(stripeLink, { url, at, kind, blocked: how === 'blocked' });
    if (kind === 'billing') portalTimer = setTimeout(() => clearStripeLink(at), PORTAL_MS);
    else if (how === 'blocked') count('checkout_open:blocked');
}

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
 * Downloading a song's mix as a file (docs/plus-sales-plan.md 7.4, Hillel 2026-11-28): the first 3 songs free, counted
 * per account on the server (auth.config `mixes` { used, limit (null with Plus), projects }), then Plus; MP3 and WAV alike. A download
 * claims its place (mixes.claim) before the file is made, and the same song again stays free. Not counted: a library
 * song's learning tracks (trackAccess), sheet music and share links; every part on its own (stems) stays Plus.
 *   - 'owned': Plus, this song already one of the free ones, or no count from the server; and a guest, whose songs are
 *     on this device only: Export works as a guest as it always has, and the count starts with an account;
 *   - 'claim': a free one left: this download takes it;
 *   - 'locked': the free ones used on other songs: the Plus sheet.
 */
export function mixAccess(projectId, mixes = account.config?.mixes ?? null) {
    if (!account.me || isPlus() || !mixes || mixes.limit === null || mixes.limit === undefined) return 'owned'; // no limit: Plus
    if ((mixes.projects ?? []).includes(String(projectId).toLowerCase())) return 'owned';
    return (mixes.used ?? 0) < mixes.limit ? 'claim' : 'locked';
}

/**
 * A flight of Fly the Song as a video (Hillel, 2026-12-23): an account's first one free (auth.config `flightVideo` { take, limit (null
 * with Plus) }), every flight with Plus. It's made on this device and the server can't see it, so this is the rule itself;
 * flightVideos.claim, once a file was handed over, is how the account's other devices know.
 *   - 'owned': Plus, or the flight the free one was made of, as many times as they like;
 *   - 'free': the free one is unused, so this flight may have it;
 *   - 'locked': it was another flight's: the Plus sheet. So is every one with a server from before this.
 * A guest's free one is the same rule by what this device keeps (js/flight-given.js).
 */
export function flightVideoAccess(takeId, video = account.config?.flightVideo ?? null) {
    if (isPlus()) return 'owned';
    if (!video) return 'locked';
    if (video.limit === null || (video.take && video.take === String(takeId).toLowerCase())) return 'owned';
    return video.take ? 'locked' : 'free';
}

/**
 * Whether the project is one of the singer's own songs, the songs the parts limit counts on (docs/plus-value-plan.md,
 * feature 1): a blank song, or one from an arrangement of their own (not one we gave them, not one a choir plan covers).
 * Never a library song, someone else's arrangement (learning), a song kept from a course, a friend's song they joined,
 * an AI choir's take or a beta guide. Their own arrangements are known once `mine` has loaded; before, it says no.
 */
export function ownSong(project, choirSongs = account.config?.partLimit?.choirSongs ?? []) {
    if (!project || project.beta || project.course || project.fromLesson || project.shared || project.choir) return false;
    const id = project.template?.id;
    if (!id) return true;
    if (choirSongs.includes(id)) return false;
    const own = mine.list.find((m) => m.id === id) ?? mine.drafts.find((m) => m.id === id);
    return !!own && !own.given;
}

/**
 * Parts on your own songs: 2 free, unlimited with Plus (auth.config `partLimit`, the part_limit switch; Hillel,
 * 2026-12-21: "free gets 2 tracks, plus is unlimited"). Whether recording on `partId` (null: a new part) would pass the
 * limit: `{ limit, used }`, so the Plus sheet shows before the mic opens, as takes.create would refuse it; else null.
 * A part with a take (a retake), a part made before the switch day, Plus, and every song that isn't their own are never
 * limited. A guest reads the free plan's: their songs go to an account later, under its rule.
 */
export function partLimitReached(project, parts, partId = null, rule = account.config?.partLimit ?? null) {
    if (!rule || rule.limit === null || rule.limit === undefined || isPlus() || selfHosted()) return null;
    if (!ownSong(project, rule.choirSongs ?? [])) return null;
    const target = partId ? parts.find((p) => p.id === partId) ?? null : null;
    if (target && hasTake(target)) return null;
    const since = Date.parse(`${rule.since}T00:00:00Z`);
    if (target && Number.isFinite(since) && Number.isFinite(target.createdAt) && target.createdAt < since) return null;
    const used = parts.filter((p) => p !== target && hasTake(p)).length;
    return used >= rule.limit ? { limit: rule.limit, used } : null;
}

/**
 * The same rule for a flight sung over `voices` of the singer's own in Fly the Song, on any song (PartLimit::ensureMayLayer; Hillel, 2026-12-23:
 * "the 3rd track requires plus"): `{ limit, used }` when the next one takes Plus, else null. A guest reads the free plan's.
 */
export function layerLimitReached(voices, rule = account.config?.partLimit ?? null) {
    if (!rule || rule.limit === null || rule.limit === undefined || isPlus() || selfHosted()) return null;
    return voices >= rule.limit ? { limit: rule.limit, used: voices } : null;
}

/**
 * Whether Show my Plus badge is theirs to set (docs/plus-value-plan.md, feature 11; HarmonyFacts::plusBadge decides on the
 * server): on Plus, known to be 18 or over, their name shown to others, and not a self-hosted install (all are Plus there).
 */
export const badgeOffered = () => isPlus() && account.me?.isAdult === true && !account.me.hideProfile && !selfHosted();

/** The badge beside their name on the page of every song they share, on or off: shown at once, put back if it isn't saved. */
export async function setBadge(on) {
    const before = account.me.showPlusBadge;
    account.me.showPlusBadge = on;
    try {
        account.me = (await api.account.update({ showPlusBadge: on })).data;
    } catch (error) {
        if (account.me) account.me.showPlusBadge = before;
        throw error;
    }
}

/**
 * Stems are Plus. A song's mix is MP3 or WAV alike, its 3 free downloads mixAccess's (the dialog's own gate). A library
 * song's practice track (your part louder, or without it) is free with an account (brief C, 2026-11-23); with
 * tracks_plus on, it's the first song free with an account, then Plus (trackAccess; the dialog asks for the account
 * itself, and the track sheet takes the rest).
 */
export function exportNeedsPlus(format, { practiceTrack = false, templateId = null } = {}) {
    if (practiceTrack && tracksSold() && (format === 'mp3' || format === 'wav')) return trackAccess(templateId) === 'locked';
    return format === 'stems' && !isPlus();
}
