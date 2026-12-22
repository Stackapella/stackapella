// Hear yourself as a choir: the state the first screens need (Home's panel, a song's sheet, Choirs you sing in) without
// the rest of own-choir.js (the recording, the clip, the choices), so the app's first screen stays in its budget
// (site_integration's PREFETCH_KB). own-choir.js re-exports all of it.

import { reactive } from 'vue';
import { aiOn } from './ai-choice.js';
import { api } from './api.js';
import { account, loadAccount } from './stores/account.js';
import { locale } from './i18n.js';
import { templatePartName } from './templates.js';

const OPEN = ['uploading', 'queued', 'rendering'];

/** Whether it's on for this account: auth.config `ownChoir`, known to be true, and AI features on here (ai-choice.js). */
export function ownChoirOn() {
    return account.config?.ownChoir === true && aiOn();
}

/** Whether their own songs can be heard in their voice too (auth.config `ownChoirSongs`, the own_choir_songs switch). */
export function ownChoirSongsOn() {
    return ownChoirOn() && account.config?.ownChoirSongs === true;
}

export const CLIP_TEMPLATE = 'voice-capture';

/** The tunes a clip may sing, as the server lists them (the default alone until it has said). */
export function clipSongs() {
    const listed = ownChoir.data?.clipSongs;
    return listed?.length ? listed : [{ templateId: CLIP_TEMPLATE, stopBeat: null }];
}

/** The singer's consent, quota and songs (ownChoir.show), once loaded; null while off or unknown. */
// `whose`: the account `data` is for (own-choir.js forgetAllHere).
export const ownChoir = reactive({ data: null, whose: null, loaded: false });

/** Loads (or reloads) where things stand; quietly nothing while it's off. */
export async function loadOwnChoir({ force = false } = {}) {
    // `force`: even with the switch off, so someone with a kept voice or songs can still see and delete them. A guest has
    // no choir: nothing is asked for (it would only answer 401, a page error on every guest page). Who's signed in is
    // known first (the app's own account check, shared, never a second request).
    if (!account.loaded) await loadAccount().catch((error) => console.warn('The account was not checked', error));
    if ((!ownChoirOn() && !force) || !account.me) {
        ownChoir.data = null;
        ownChoir.loaded = true;
        return null;
    }
    try {
        const whose = account.me.id;
        ownChoir.data = (await api.ownChoir.show()).data;
        ownChoir.whose = whose;
        // Old parts this device kept, cleared by own-choir.js, loaded only for this.
        import('./own-choir.js').then((m) => m.forgetGone()).catch((error) => console.warn('Old choir parts were not cleared', error));
    } catch (error) {
        if (error?.code !== 'not_found') console.warn('Hear yourself as a choir did not load', error);
        if (error?.code === 'not_found') ownChoir.data = null; // off for this person: nothing of theirs to show
    } finally {
        ownChoir.loaded = true;
    }
    return ownChoir.data;
}

/** Whether a choir with friends is on for this account (auth.config `ownChoirTogether`, only when known to be true). */
export function togetherOn() {
    return account.config?.ownChoirTogether === true;
}

/** Part keys as the page's language lists them, lower case: "soprano and alto", "soprano y contralto". */
export function partList(keys, template = null) {
    const names = (keys ?? []).map((key) => {
        const part = template?.parts?.find((p) => p.key === key) ?? { key, name: key };
        return templatePartName(part).toLocaleLowerCase(locale.lang);
    });
    try {
        return new Intl.ListFormat(locale.lang, { style: 'long', type: 'conjunction' }).format(names);
    } catch {
        return names.join(', ');
    }
}

/** Whether a request is still being made. */
export const isOpen = (request) => !!request && OPEN.includes(request.status);

/** The ready songs not yet heard: Home's one quiet notice each. */
export function readyUnseen() {
    return (ownChoir.data?.requests ?? []).filter((r) => r.status === 'ready' && !r.seen);
}

/**
 * The choir wait's one line (docs/decisions.md, 2026-11-24): the song to tell them about, ready first, then failed, then
 * on its way; ready and failed only while unseen. Null when there's none. The app's banner and Home's choir panel share it.
 */
export function bannerRequest() {
    const list = ownChoir.data?.requests ?? [];
    return list.find((r) => r.status === 'ready' && !r.seen) ?? list.find((r) => r.status === 'failed' && !r.seen) ?? list.find((r) => isOpen(r) && r.status !== 'uploading') ?? null;
}

/**
 * Its state, from the server's own fields: `ready`, `failed`, `slow` (past twice its estimate), `tomorrow` (a busy
 * day's wait), `making` (being made, with its parts ready so far) or `queued` (in line, `etaMinutes` when known).
 * The words are choirWait.banner.<state> (queuedSoon when the wait isn't known yet).
 */
export function bannerState(request) {
    if (!request) return null;
    if (request.status === 'ready') return 'ready';
    if (request.status === 'failed') return 'failed';
    if (request.slow) return 'slow';
    if (request.startsAfter) return 'tomorrow';
    return request.status === 'rendering' ? 'making' : 'queued';
}

/** What a choir project keeps of its song: the request, its version and parts (to play offline). */
export function choirOf(request, { lead = false } = {}) {
    // `lead`: their whole-song take sings the tune (You + choir; shared as their real voice, `realVoice: ["take"]`).
    const take = lead ? request.leadTake : null;
    const parts = request.parts.map((p) => (take && p.partKey === take.partKey ? { ...take } : { ...p }));
    // `keyShift`: the key its parts are sung in, so its project opens in it (stores/session.js voiceChoice).
    return { requestId: request.id, templateId: request.templateId, version: request.version, parts, ...(request.keyShift ? { keyShift: request.keyShift } : {}), ...(take ? { lead: true } : {}) };
}

/**
 * A song already made in their voice and ready, for the song's current version (the song sheet's My voice, 2026-11-29):
 * its request, or null. Another version's choir would sing other notes, so it waits for the choir page to make it again.
 */
export function madeChoirFor(template) {
    return (ownChoir.data?.requests ?? []).find((r) => r.templateId === template?.id && r.status === 'ready' && r.version === template.version && r.parts?.length) ?? null;
}

/** The voice kept for their next songs (Hillel: "store a model to make it easier"), or null. */
export function savedVoice() {
    return ownChoir.data?.voice ?? null;
}

/** This tab's one fix for the next choir take, after one that couldn't make a voice: an ownChoir.failed.* key, or none. */
export const CHOIR_FIX = 'stackapella.choirFix';
