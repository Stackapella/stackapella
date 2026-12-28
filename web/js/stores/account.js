// Who's signed in (contract/api.md, "Accounts and sign-in"). An account is never needed to learn or
// record (docs/roadmap.md, M3): signed out, `account.me` is null and everything else works. The
// server's session cookie is the sign-in; this only remembers what account.show said.

import { reactive, watch } from 'vue';
import { api, ApiError, tellAccount } from '../api.js';
import { mockWanted } from '../api-mode.js';
import { local, session as tabStorage } from '../storage.js';
import { mayReload } from './session-live.js';

// The signed-in account, kept on the device (Hillel, 2026-11-02: "keep it on the device"), so a screen
// opened offline shows who's signed in. It's what account.show answered (name, plan, settings): never a
// password or a token (the session cookie is the sign-in). Online, the server decides: a 401 clears it.
// Gone the moment no one is signed in (sign-out, a deleted account, every session ended), and with
// Start fresh (device.js clears every stackapella. key). Not with the mock, so test runs never share it.
const KEPT = 'stackapella.account';

function keptAccount() {
    if (mockWanted()) return null;
    try {
        return JSON.parse(local.get(KEPT) || 'null');
    } catch (error) {
        console.info('The kept account was unreadable', error?.message ?? error);
        return null;
    }
}

/** Who signed in last in this browser, in this tab or another: their id, or null where that isn't known. */
export const lastHere = () => keptAccount()?.id ?? null;

export const account = reactive({ me: keptAccount(), loaded: false, config: null, configStale: false });
tellAccount(() => account.me?.id ?? null);

let shown = account.me?.id ?? null; // who this tab had last
watch(() => account.me, (me) => {
    if (mockWanted()) return;
    if (me) local.set(KEPT, JSON.stringify(me));
    else if ([null, shown].includes(lastHere())) local.remove(KEPT); // someone who signed in meanwhile in another tab stays
    shown = me?.id ?? null;
}, { deep: true });

// Someone no longer signed in here, however it came about (a session that ended, another account signing in): the choir
// files kept on this device are theirs, and go. Signing out waits for the same thing itself (signOut).
watch(() => account.me?.id, (id, was) => {
    if (was) local.remove('stackapella.flight.tunes'); // how in tune they sang (js/flight-better.js)
    if (was) import('../own-choir.js').then((m) => m.forgetAllHere({ now: id ?? null })).catch((error) => console.warn('Choir parts not cleared', error));
});

// Who signed out on this device themselves, the last one who did: their account was there to answer it. A session that ended says nothing of that: the account
// may have been deleted on another device, and the songs here be the last of it (js/sync.js, forget).
const LEFT = 'stackapella.signedOutHere';
export const signedOutHere = (id) => !!id && local.get(LEFT) === id;
watch(() => account.me?.id, (id) => id && signedOutHere(id) && local.remove(LEFT)); // here again: the next time counts

let loading = null;

/** Loads the signed-in account once (again with `fresh`); signed out leaves `me` null. */
export function loadAccount({ fresh = false } = {}) {
    if (loading && !fresh) return loading;
    loading = (async () => {
        try {
            account.me = (await api.account.show()).data;
        } catch (error) {
            if (error instanceof ApiError && (error.status === 401 || error.code === 'unauthenticated')) account.me = null;
            else console.warn('The account could not be checked', error); // offline: keep what we had
        } finally {
            account.loaded = true;
        }
        return account.me;
    })();
    return loading;
}

let looking = null;
/** The server said someone else is signed in, in another tab: who, asked once however many requests were told so. Resolves to whether it's another account now. */
export function lookWhosHere() {
    const was = account.me?.id ?? null;
    looking ??= loadAccount({ fresh: true }).then((me) => {
        if ((me?.id ?? null) === was) return false;
        configChanged();
        return true;
    }).finally(() => (looking = null));
    return looking;
}

// Some of auth.config's answers are an account's own (its age, its plan): read before someone signed in, or before they gave a birth date, it's not theirs.
let changes = 0;
/** Said when the account changes (signed in, a birth date given): auth.config is read again before anything that rests on it is offered (configForMe). */
export function configChanged() {
    changes += 1;
    account.configStale = true;
}
async function readConfig() {
    const before = changes;
    const { data } = await api.auth.config();
    account.config = data;
    if (before === changes) account.configStale = false; // else it was asked for before they signed in
    return data;
}

let configLoading = null; // the one auth.config on its way: callers at once share it (app start asked twice)

/** auth.config once it's known: the one already on its way (the app asks at start), never a new request; null if none. */
export function configKnown() {
    return account.config ? Promise.resolve(account.config) : (configLoading ?? Promise.resolve(null)).catch(() => null);
}

/** The sign-in screens' settings: the methods on offer, sign-ups open or paused, shield mode's key. */
export function loadAuthConfig() {
    if (account.config) return Promise.resolve(account.config);
    configLoading ??= readConfig().finally(() => (configLoading = null));
    return configLoading;
}

/** auth.config as it is for whoever is signed in now: the one there is, or read again when it was read for someone else (a guest, before signing up). */
export const configForMe = () => (account.configStale ? readConfig() : loadAuthConfig());

/** A self-hosted install (auth.config.selfHosted): every account has Plus, and nothing offers it. */
export function selfHosted() {
    return !!account.config?.selfHosted;
}

/** This device's own time zone (an IANA name, "America/New_York"), or null: the account keeps it for its emails' calendar links. */
export function deviceZone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch (error) {
        console.info('The time zone was unreadable', error?.message ?? error);
        return null;
    }
}

/** After any sign-in: the account the server answered with. */
export function signedIn(me, method = null) {
    configChanged();
    account.me = me;
    account.loaded = true;
    if (method) local.set('stackapella.lastSignIn', method);
}

// A tab closed as it signs out still sends it, and tells the others: what they ask for at that moment (one of them comes to the front) goes with the cookies
// there still are, and its answer would bring the person back. So each of them signs out as well, after its own.
const leavers = typeof BroadcastChannel === 'function' ? new BroadcastChannel('stackapella.leaving') : null;
leavers?.addEventListener('message', ({ data: { who, at, everywhere } }) => {
    const still = () => Date.now() - at < 30_000; // a tab the phone had frozen hears of it much later, or was frozen as it was about to send it: they can be back by then
    if (!who || account.me?.id !== who || !still()) return;
    signOut({ everywhere, still }).catch((error) => console.info('Signed out in a tab that was closed, and not here', error?.code ?? error));
});

/** Whoever this tab has signs out as it's closed: said to the others. */
export const sayLeaving = (everywhere = false, who = account.me?.id) => leavers?.postMessage({ who, at: Date.now(), everywhere });

/**
 * Signs out whoever this tab has, and refused if someone else has signed in here since (api.js, X-Account). Whether it was `everywhere`, as asked: signed out
 * already, from another tab, it's this browser alone. `still`: asked as it's sent, whether it's still to be.
 */
export async function signOut({ everywhere = false, still = null } = {}) {
    // This device's reminders stop first (the account can't send them once nobody's signed in here).
    const quiet = () => import('../reminders.js').then((r) => r.turnOffHere()).catch((error) => console.warn('Reminders not stopped', error));
    const first = still ? null : quiet; // one that may be dropped as too late leaves them on: they stop once it's done (the device's own token is enough)
    let done = everywhere;
    let answered = true;
    const me = account.me?.id;
    const leaving = () => sayLeaving(everywhere, me);
    await (everywhere ? api.auth.signout.everywhere : api.auth.signout)({ first, leaving, still }).catch((error) => {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        done = answered = false;
    });
    if (me && answered) local.set(LEFT, me);
    if (account.me?.id !== me) return done; // someone else signed in meanwhile: what's here is theirs
    if (still) await quiet();
    // Hear yourself as a choir's parts kept here are the singer's: they go with the sign-out (the security review).
    await import('../own-choir.js').then((m) => m.forgetAllHere()).catch((error) => console.warn('Choir parts not cleared', error));
    if (account.me?.id === me) account.me = null;
    return done;
}

/** The account `who` was deleted from this tab. Someone else may have signed in meanwhile, in another: they're who's here then. Whether no one is. */
export async function accountGone(who) {
    if (account.me?.id === who && ![null, who].includes(lastHere())) {
        configChanged();
        await loadAccount({ fresh: true });
    }
    if (account.me?.id === who) account.me = null;
    return !account.me;
}

/** The sign-in method used last on this device, offered first. */
export function lastMethod() {
    return local.get('stackapella.lastSignIn') || null;
}

/**
 * Takes a link's token (and the reset link's email) out of the address bar at once, keeping them in
 * the tab for the screen that uses them (linkToken()). For /verify, /reset, /signin/link, /email/* and
 * /notice (a statement of reasons sent by email, views/notices.js).
 */
export function keepLinkToken(path = location.pathname) {
    if (!/^\/(verify|reset|signin\/link|email\/(confirm|revert)|notice)\/?$/.test(path)) return;
    const params = new URLSearchParams(location.search);
    if (!params.has('token')) return;
    tabStorage.set('stackapella.link', JSON.stringify({ path, token: params.get('token'), email: params.get('email') ?? '' }));
    params.delete('token');
    params.delete('email');
    const rest = params.toString();
    history.replaceState({}, '', path + (rest ? `?${rest}` : ''));
}

/** The token kept by keepLinkToken() for this screen (once: it's forgotten as it's read). */
export function linkToken(path = location.pathname) {
    try {
        const kept = JSON.parse(tabStorage.get('stackapella.link') || 'null');
        tabStorage.set('stackapella.link', '');
        return kept?.path === path ? kept : null;
    } catch {
        return null;
    }
}

// A ?ref= tag as the counts take it (RecordCounts::source, up to SOURCE_MAX 60): a campaign's tag, or an embed's
// with the framing site's host (embed-choir.example.org, dots and all). The sign-up keeps only the plainer tags
// (RegisterRequest: letters, digits and hyphens, up to 40), so an embed's goes to the counts alone.
const REF = /^[A-Za-z0-9.-]{1,60}$/;
const SIGN_UP_REF = /^[A-Za-z0-9-]{1,40}$/;

/** Where people came from (`?ref=` on our links), kept for the counts and the sign-up. */
export function rememberRef(search = location.search) {
    const ref = new URLSearchParams(search).get('ref');
    if (ref && REF.test(ref)) local.set('stackapella.ref', ref);
}

export function ref() {
    return local.get('stackapella.ref') || null;
}

/** The kept tag as the sign-up takes it, or null (an embed's, with its host, is for the counts only). */
export function signUpRef() {
    const kept = ref();
    return kept && SIGN_UP_REF.test(kept) ? kept : null;
}

/**
 * The XSRF cookie's value, for a form that leaves the app (Google and Apple sign-in): a form can't
 * send the header, so it goes as `_token` (contract/api.md, "Sign-in navigations").
 */
export function csrfToken() {
    const found = document.cookie.split('; ').find((part) => part.startsWith('XSRF-TOKEN='));
    return found ? decodeURIComponent(found.slice('XSRF-TOKEN='.length)) : '';
}

/**
 * Signs in (or up) with Google or Apple: a form POST that leaves the app and comes back to
 * `intended` with ?signedIn= or ?authError=. `link` adds the method to the signed-in account;
 * `invite` carries a beta invite through a sign-up.
 */
export async function providerSignIn(provider, { intended = location.pathname, link = false, invite = null, early = null } = {}) {
    if (!(await mayReload())) return;
    local.set('stackapella.lastSignIn', provider);
    // The form carries the session's CSRF token: fetched fresh first (auth.config sets the cookie),
    // so a first visit, or a page left open past its session, doesn't come back as "expired" (419).
    try {
        await readConfig();
    } catch (error) {
        console.warn('The sign-in settings did not refresh; trying with the token there is', error);
    }
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = `/auth/${provider}`;
    const fields = { _token: csrfToken(), intended, ...(link ? { link: '1' } : {}), ...(invite ? { invite } : {}), ...(early ? { early } : {}) };
    for (const [name, value] of Object.entries(fields)) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.append(input);
    }
    document.body.append(form);
    form.submit();
}
