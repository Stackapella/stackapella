// Beta takes waiting to be sent (docs/beta-singers-plan.md, "Send"). A take is kept on the device,
// in the betaTakes store, until the server has it: ask for an upload (beta.submissions.create),
// PUT the WAV, then confirm (beta.submissions.complete); it goes from the device only when the answer names it as saved. A presigned PUT is all or nothing, so a
// failure starts the take's send again from the start when the connection is back. A take that
// was already uploaded is confirmed first (confirming twice is safe), so a lost answer never
// sends it twice. The WAV is kept apart from the take's details (in the `audio` store, under
// `betaTake:<id>`), so listing the outbox never reads every take into memory.

import { reactive } from 'vue';
import { api, ApiError, askedIn, isSaved, uploadTo } from './api.js';
import * as db from './db.js';
import { encodeWav } from './wav.js';
import { oneRun } from './one-run.js';
import { uploadTime } from './silence.js';
import { account, loadAccount } from './stores/account.js';

/** What My parts shows: every take still on the device, with its state. */
export const outbox = reactive({ takes: [], sending: false });

/** Refusals that sending again won't fix: the take needs recording again (or Hillel). */
const FINAL = new Set(['not_yours', 'not_recordable', 'template_changed', 'validation_failed', 'singer_revoked', 'below_bar']);
// Signed out, or signed in as someone who isn't the singer: the take waits for the singer's account.

export async function loadOutbox() {
    outbox.takes = (await waiting().catch(() => [])).map(summary);
}

/** This account's takes, in the order they were sung (one kept before they said whose it was is anyone's, as it was). */
async function waiting() {
    return (await db.all('betaTakes')).filter((take) => !take.account || take.account === account.me?.id).sort((a, b) => a.createdAt - b.createdAt);
}

function summary(take) {
    const { wav, ...rest } = take; // a take kept before the WAV moved out still has it inline
    return rest;
}

const wavKey = (id) => `betaTake:${id}`;

/** A take's WAV bytes. */
async function wavOf(take) {
    return take.wav ?? (await db.get('audio', wavKey(take.id)));
}

/** Sends what's waiting whenever the connection comes back or the app comes to the front. */
if (typeof window !== 'undefined') {
    window.addEventListener('online', () => sendAll().catch((error) => console.error('Sending takes failed', error)));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && outbox.takes.some((take) => take.state === 'waiting')) {
            sendAll().catch((error) => console.error('Sending takes failed', error));
        }
    });
}

/**
 * Keeps a take to send: `{ assignmentId, templateId, partKey, templateVersion, key, samples,
 * sampleRate, latencyFrames, device, mic, scores, note }`. Returns its id. The take is stored as
 * the WAV that's uploaded (mono, 16-bit), dry, as recorded.
 */
export async function enqueue(take) {
    const wav = await encodeWav([take.samples], take.sampleRate).arrayBuffer();
    const record = {
        id: crypto.randomUUID(),
        account: account.me?.id ?? null, // whose: nobody else signing in here sends it, or sees it
        assignmentId: take.assignmentId,
        templateId: take.templateId,
        partKey: take.partKey,
        templateVersion: take.templateVersion,
        key: take.key,
        sampleRate: take.sampleRate,
        frames: take.samples.length,
        latencyFrames: take.latencyFrames,
        bytes: wav.byteLength,
        sha256: await sha256(wav),
        print: await printOf(take.samples), // the sound alone: the WAV of one take differs each time it's made
        device: take.device,
        mic: take.mic,
        scores: JSON.parse(JSON.stringify(take.scores ?? null)), // a plain copy: the report's is reactive
        note: take.note || null,
        state: 'waiting', // waiting | sending | refused
        refusal: null,
        submissionId: null,
        upload: null,
        createdAt: Date.now(),
    };
    await db.put('audio', wav, wavKey(record.id));
    await db.put('betaTakes', record);
    await loadOutbox();
    return record.id;
}

let again = false;

/**
 * Sends every waiting take, one after another. Safe to call at any time: a call while sending
 * makes the run go round once more, for a take kept meanwhile. One that stands still is ended,
 * and the next begins once it's over (js/one-run.js); its takes are still here, waiting.
 */
export const sendAll = () => sendRun();

const sendRun = oneRun(sendEach, { joined: () => (again = true) });

async function sendEach(run) {
    // Only a singer's account sends (another account signed in on this device leaves them waiting).
    if (!account.loaded) await run.outside(loadAccount);
    if (!account.me?.betaSinger) return;
    outbox.sending = true;
    try {
        do {
            again = false;
            for (const take of await waiting()) {
                run.check();
                if (take.state === 'refused') continue;
                if (!(await db.get('betaTakes', take.id))) continue; // a newer one of the same clip has arrived meanwhile
                try {
                    await send(take, run);
                } catch (error) {
                    if (error?.code === 'run_ended') throw error;
                    console.error('A take could not be sent', error); // the next take still goes
                }
            }
        } while (again);
    } finally {
        outbox.sending = false;
        await loadOutbox();
    }
}

/** One take: create (if needed), upload, confirm. Leaves it waiting on anything temporary. */
async function send(take, run) {
    const ask = (request) => run.outside(() => askedIn(run, request));
    const upload = (wav) => {
        run.heard(uploadTime(wav.size ?? wav.byteLength));
        return run.outside(() => uploadTo(take.upload, wav, run));
    };
    await save(take, { state: 'sending' });
    try {
        const wav = await wavOf(take);
        if (!wav) {
            await save(take, { state: 'refused', refusal: 'lost' }); // storage was cleared: record it again
            return;
        }
        if (take.submissionId && take.uploaded) {
            // Uploaded, but the confirmation's answer was lost: confirm again, upload only if asked.
            try {
                await confirmSent(take, ask);
                return;
            } catch (error) {
                if (!(error instanceof ApiError && ['upload_incomplete', 'upload_mismatch', 'not_found'].includes(error.code))) throw error;
                // One never confirmed is gone from the server after an hour, its file too: sent again from the start.
                await save(take, { uploaded: false, ...(error.code === 'not_found' ? { submissionId: null, upload: null } : {}) });
            }
        }
        const fresh = take.upload && Date.parse(take.upload.expiresAt) > Date.now() + 60000;
        if (!take.submissionId || !fresh) {
            const created = await ask(() => api.beta.submissions.create({
                assignmentId: take.assignmentId,
                // A song's part names its version and key; a course clip has neither, so they're left out.
                ...(take.templateVersion != null ? { templateVersion: take.templateVersion, key: take.key } : {}),
                sampleRate: take.sampleRate,
                frames: take.frames,
                latencyFrames: take.latencyFrames,
                bytes: take.bytes,
                sha256: take.sha256,
                device: take.device,
                mic: take.mic,
                scores: take.scores,
                note: take.note,
            }));
            await save(take, { submissionId: created.data.id, upload: created.upload, uploaded: false });
        }
        await upload(wav);
        await save(take, { uploaded: true });
        try {
            await confirmSent(take, ask);
        } catch (error) {
            // The server didn't get the whole file: send it once more, then confirm again.
            if (!(error instanceof ApiError && ['upload_incomplete', 'upload_mismatch'].includes(error.code))) throw error;
            await upload(wav);
            await confirmSent(take, ask);
        }
    } catch (error) {
        if (error?.code === 'run_ended') {
            await save(take, { state: 'waiting', refusal: 'offline' }); // not known to have arrived: it stays, and goes again
            throw error;
        }
        const code = error instanceof ApiError ? error.code : 'server_error';
        if (FINAL.has(code)) {
            await save(take, { state: 'refused', refusal: code });
        } else {
            if (error instanceof ApiError && error.code === 'upload_failed') await save(take, { upload: null, uploaded: false }); // a new upload next time
            await save(take, { state: 'waiting', refusal: code });
        }
    }
}

/** Asks whether the take is in, and takes it off the device only when the answer names it as saved (api.js isSaved). */
async function confirmSent(take, ask) {
    const { status } = (await ask(() => api.beta.submissions.complete(take.submissionId)))?.data ?? {};
    if (isSaved('submission', { status })) return sent(take);
    // It came whole, and isn't sound the server can read: it stays until the singer removes it.
    if (status === 'failed') return save(take, { state: 'refused', refusal: 'failed' });
    // Another confirm is still checking the file: asked again on a later run, not sent again.
    throw new ApiError({ status: 200, code: 'upload_pending', operation: 'beta.submissions.complete' });
}

/**
 * The server has it: the take leaves the device, with any older one of the same part. That's the one exception to "only what's saved leaves the device": the
 * singer chose to sing the part again, and the older one, sent later, would count as the newest.
 */
async function sent(take) {
    if (take.print) await db.put('meta', { print: take.print, at: Date.now() }, sentKey(take.account, take.assignmentId)).catch((error) => console.warn("What was sent wasn't noted", error));
    const older = (await waiting()).filter((x) => x.assignmentId === take.assignmentId && x.createdAt < take.createdAt);
    for (const { id } of [take, ...older]) {
        await db.remove('betaTakes', id);
        await db.remove('audio', wavKey(id));
    }
    const { dropDraftsOf } = await import('./beta-drafts.js'); // Home, which loads this, doesn't need it
    await dropDraftsOf(take.assignmentId, take.createdAt);
}

const sentKey = (who, assignmentId) => `betaSent:${who}:${assignmentId}`;

const printOf = (samples) => sha256(db.toInt16(samples).buffer);

/**
 * When this very recording of `assignmentId` was sent from this device (or put in line to go), in ms; null if it wasn't. For the
 * report: a singer who came back to a part sent its old take again, thinking it was the new one (2026-12-28).
 */
export async function sentBefore(assignmentId, samples) {
    if (!samples) return null;
    const print = await printOf(samples);
    const waits = (await waiting()).find((take) => take.assignmentId === assignmentId && take.state !== 'refused' && take.print === print);
    const last = waits ? null : await db.get('meta', sentKey(account.me?.id ?? null, assignmentId));
    return waits?.createdAt ?? (last?.print === print ? last.at : null);
}

async function save(take, fields) {
    Object.assign(take, fields);
    await db.put('betaTakes', take);
}

/** Removes a take the singer won't send (one the server refused, or one they recorded again). */
export async function discard(id) {
    await db.remove('betaTakes', id);
    await db.remove('audio', wavKey(id));
    await loadOutbox();
}

/**
 * A take as from the song's start, which is how Hillel's review and the guide line it up: one
 * recorded from later (or nudged later) is padded with silence, one nudged earlier is cut.
 */
export function alignedTake(samples, { offsetSeconds = 0, nudgeSeconds = 0, sampleRate }) {
    if (!samples) return null;
    const shift = Math.round((offsetSeconds + (nudgeSeconds || 0)) * sampleRate);
    if (shift === 0) return samples;
    if (shift < 0) return samples.subarray(Math.min(samples.length, -shift));
    const out = new Float32Array(shift + samples.length);
    out.set(samples, shift);
    return out;
}

async function sha256(bytes) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** "iPhone, Safari 18 (installed)": the device and browser, for Hillel's review. */
export function describeDevice(ua = navigator.userAgent, installed = matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true) {
    const platform = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Unknown'; // i18n-ignore: names for Hillel
    const browser = (/Edg\/(\d+)/.exec(ua) && ['Edge', /Edg\/(\d+)/.exec(ua)[1]]) // i18n-ignore: names for Hillel
        ?? (/(?:Chrome|CriOS)\/(\d+)/.exec(ua) && ['Chrome', /(?:Chrome|CriOS)\/(\d+)/.exec(ua)[1]]) // i18n-ignore: names for Hillel
        ?? (/(?:Firefox|FxiOS)\/(\d+)/.exec(ua) && ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/.exec(ua)[1]]) // i18n-ignore: names for Hillel
        ?? (/Version\/(\d+).*Safari/.exec(ua) && ['Safari', /Version\/(\d+).*Safari/.exec(ua)[1]]) // i18n-ignore: names for Hillel
        ?? ['Browser', '']; // i18n-ignore: names for Hillel
    return `${platform}, ${browser.join(' ').trim()}${installed ? ' (installed)' : ''}`; // i18n-ignore: for Hillel, not shown to singers
}
