// Real voices as guides (docs/beta-singers-plan.md, "How a recorded guide plays"). A part's
// guide.recording (contract/schemas/guide.recording.json) is an AAC in an MP4 on the CDN. It's kept
// on the device (the `guides` store, by templateId@version:partKey) so an installed app plays it
// offline, and decoded at the AudioContext's rate.
//
// Sample-exact: every frame count is at the file's own rate, so it's scaled to the context's
// (decodeAudioData resamples). The MP4's edit list hides the encoder's priming; a browser that
// ignores it decodes the priming too, which is spotted by the length and skipped.

import * as db from './db.js';
import { softenBreaths } from './soften-breaths.js';

const PRIMING_FRAMES = 1024; // ffmpeg's AAC encoder delay, at the file's rate

// A singer's own singing (the AI choir's "You, your recording" and their whole-song take, wherever it's played), and the
// song an invite plays to someone who hasn't joined it: played, never kept on the device (privacy, 2026-12-08: a kept one
// outlived its deletion and the sign-out, and its key was the same for every take and account). The server's id for a
// whole-song take starts with "lead-" (OwnChoir::leadTake).
const NEVER_KEPT = /@listen:|:(?:your-recording|lead-take)(?:#|$)|#lead-/;
export const neverKept = (key) => NEVER_KEPT.test(key);

// A private file's link is signed: how a choir part kept before they were marked (`choir`) is told from a library voice.
const SIGNED = /[?&](?:X-Amz-Signature|signature)=/i;
let wiped = 0; // each time every choir file here went: one still on its way then isn't kept

/**
 * When a part plays its recorded guide: the template's own key, full speed, the version the
 * recording belongs to (`version`, its catalogue entry's), and the singer hasn't chosen the synth.
 */
export function recordingApplies({ recording, version, template, transpose = 0, speed = 1, voice = 'real' }) {
    return !!recording && transpose === 0 && speed === 1 && voice !== 'synth' && version === template.version;
}

/**
 * The guide's audio at `sampleRate` (the AudioContext's), decoded with `decode` (the context's
 * decodeAudioData): `{ samples, sampleRate, offsetSeconds }`.
 * With the part's `notes` and the song's `secondsPerBeat`, its breaths are softened as it's decoded (js/soften-breaths.js;
 * Hillel, 2026-11-16: a library voice always plays so): once, on this decode's own samples, before whoever asked
 * keeps them, so nothing is done when it plays. Every player of a library voice passes them.
 */
export async function loadRecordedGuide(recording, { key, sampleRate, decode, fetchImpl = fetch, notes = null, secondsPerBeat = 0 }) {
    // The bytes are this call's own (fetched, or read from the device), so decoding may take them.
    const bytes = await fileFor(recording, key, fetchImpl);
    const buffer = await decode(bytes);
    const voice = trimDecoded(buffer.getChannelData(0), recording, sampleRate);
    if (notes) await softenBreaths(voice.samples, sampleRate, notes, secondsPerBeat, voice.offsetSeconds);
    return voice;
}

/** The decoded samples, priming skipped and cut to the exact length, and the guide's offset. */
export function trimDecoded(decoded, recording, sampleRate) {
    const scale = sampleRate / recording.sampleRate;
    const expected = Math.round(recording.frames * scale);
    const priming = Math.round(PRIMING_FRAMES * scale);
    // Priming still there: the decode is longer by at least the encoder's delay.
    const start = decoded.length >= expected + priming ? priming : 0;
    const samples = decoded.subarray(start, start + expected); // a view: no copy of a long voice
    return { samples, sampleRate, offsetSeconds: recording.offsetFrames / recording.sampleRate, primingSkipped: start > 0 };
}

/** The file's bytes: from the device when kept, otherwise fetched and kept. */
async function fileFor(recording, key, fetchImpl) {
    const passing = neverKept(key);
    const at = wiped;
    const kept = passing ? null : await db.get('guides', key).catch(() => null);
    // A part made from the singer's own singing has a fresh signed URL each time: kept by its key (its id), whatever the URL.
    if (kept && (kept.url === recording.url || recording.choir)) {
        return kept.bytes;
    }
    const response = await fetchImpl(recording.url, { mode: 'cors', credentials: 'omit', ...(passing ? { cache: 'no-store' } : {}) });
    if (!response.ok) {
        throw new Error(`The guide ${recording.url} answered ${response.status}`);
    }
    const bytes = await response.arrayBuffer();
    if (passing || (recording.choir && at !== wiped)) return bytes;
    // Kept on the device (IndexedDB copies it), so the caller's copy is free to be decoded.
    await db.put('guides', { url: recording.url, bytes, ...(recording.choir ? { choir: true } : {}) }, key).catch((error) => console.warn('The guide was not kept on the device', error));
    return bytes;
}

/**
 * A recorded guide's file fetched and kept ahead of time (the song's sheet, while it's read), so the session that opens
 * next reads it from the device instead of waiting on the network for its first note (2026-11-12, the speed pass).
 */
export async function keepAhead(recording, key, fetchImpl = fetch) {
    await fileFor(recording, key, fetchImpl);
}

/** Every choir file on this device goes (signing out, another person, all of it deleted): library voices stay. */
export async function forgetChoirFiles() {
    wiped++;
    await db.removeWhere('guides', (key, kept) => neverKept(key) || !!kept?.choir || SIGNED.test(kept?.url ?? ''));
}

/** The choir files of parts not in `ids` go (a song deleted, a friend gone, a part made again). */
export async function forgetOtherChoirFiles(ids) {
    await db.removeWhere('guides', (key, kept) => neverKept(key) || (!!kept?.choir && !ids.has(key.split('#')[1])));
}

/** The key a recorded guide is kept under: templateId@version:partKey, and its version's id. */
export function guideKey(templateId, version, partKey, id = null) {
    return `${templateId}@${version}:${partKey}${id ? `#${id}` : ''}`;
}

/**
 * Several voices sung together as one part (the custom choir, later): mixed into one track at
 * their offsets, each at an equal share so the part isn't louder. One voice is returned as it is.
 */
export function mixVoices(voices) {
    if (voices.length === 1) return voices[0];
    const { sampleRate } = voices[0];
    const start = Math.min(...voices.map((v) => v.offsetSeconds));
    const length = Math.max(...voices.map((v) => Math.round((v.offsetSeconds - start) * sampleRate) + v.samples.length));
    const out = new Float32Array(length);
    const share = 1 / Math.sqrt(voices.length);
    for (const v of voices) {
        const at = Math.round((v.offsetSeconds - start) * sampleRate);
        for (let i = 0; i < v.samples.length; i++) out[at + i] += v.samples[i] * share;
    }
    return { samples: out, sampleRate, offsetSeconds: start };
}
