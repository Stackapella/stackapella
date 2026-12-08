// Takes a singer has recorded on My parts and not sent yet (the singers' UX report, 2026-12-08): each is kept on the device as
// soon as it's recorded, through leaving it, recording again, a reload or iOS closing the tab, until one of its clip arrives or
// they delete it. Each is its account's alone: nobody else signing in here sees it. Apart from beta-outbox.js, whose takes
// were sent: nothing here ever goes by itself.

import { reactive } from 'vue';
import * as db from './db.js';
import { account } from './stores/account.js';

/** This account's, oldest first: `{ id, assignmentId, sampleRate, frames, check, createdAt, unsaved }`. */
export const drafts = reactive({ list: [] });

const here = new Map(); // the sound of the ones recorded in this visit, so hearing one again reads nothing
const prefix = (who) => `betaDraft:${who}:`;
const soundKey = (id) => `betaDraft:${id}`;

export async function loadDrafts() {
    const who = account.me?.id;
    const keys = who ? (await db.keys('meta').catch(() => [])).filter((key) => typeof key === 'string' && key.startsWith(prefix(who))) : [];
    const kept = (await Promise.all(keys.map((key) => db.get('meta', key)))).filter(Boolean);
    const unsaved = drafts.list.filter((d) => d.unsaved && d.account === who);
    drafts.list = [...kept, ...unsaved].sort((a, b) => a.createdAt - b.createdAt);
}

/** Keeps a take of `assignmentId`: `{ samples, sampleRate }` and its check (js/beta-clip.js checkClip). With no room, it's here until the page goes (`unsaved`). */
export async function keepDraft({ assignmentId, take, check, latencyFrames = 0, device = '', mic = '' }) {
    const draft = { id: crypto.randomUUID(), account: account.me?.id ?? null, assignmentId, sampleRate: take.sampleRate, frames: take.samples.length, check: { ...check }, latencyFrames, device, mic, createdAt: Math.max(Date.now(), (drafts.list.at(-1)?.createdAt ?? 0) + 1) };
    here.set(draft.id, take.samples);
    try {
        await db.putAudio(soundKey(draft.id), take.samples);
        await db.put('meta', draft, prefix(draft.account) + draft.id);
    } catch (error) {
        console.warn('The take could not be kept on the device', error);
        draft.unsaved = true;
    }
    drafts.list = [...drafts.list, draft];
    return draft;
}

/** A take's sound, `{ samples, sampleRate }`, or null when the device no longer has it. */
export async function draftTake(id) {
    const draft = drafts.list.find((d) => d.id === id);
    const samples = draft ? here.get(id) ?? (await db.getAudio(soundKey(id)).catch(() => null)) : null;
    return samples ? { samples, sampleRate: draft.sampleRate } : null;
}

/** Deletes one. */
export async function dropDraft(id) {
    const draft = drafts.list.find((d) => d.id === id);
    if (!draft) return;
    here.delete(id);
    drafts.list = drafts.list.filter((d) => d.id !== id);
    await db.remove('meta', prefix(draft.account) + id).catch((error) => console.warn('A take was not deleted', error));
    await db.remove('audio', soundKey(id)).catch((error) => console.warn('A take\'s sound was not deleted', error));
}

/** A take of `assignmentId` arrived: the ones recorded before it was sent (`until`) go. */
export async function dropDraftsOf(assignmentId, until) {
    await loadDrafts(); // sent from any screen: My parts may not have read them
    for (const draft of drafts.list.filter((d) => d.assignmentId === assignmentId && d.createdAt <= until)) await dropDraft(draft.id);
}
