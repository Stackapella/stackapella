// The finished choir track (Hear yourself as a choir; Hillel, 2026-11-20: "some people will just want a finished
// track"): every part made from the singer's singing, played together on the choir page through the one engine on the
// audio clock (review-mix.js's way), and mixed on the device into one WAV to download, its name saying AI.

import { engine, unlock } from './audio.js';
import { guideKey, loadRecordedGuide, trimDecoded } from './recorded-guides.js';
import { encodeWav } from './wav.js';
import { aiMark } from './ai-mark.js';
import { fetchFile } from './silence.js';

const RATE = 48000; // every part decoded at one rate, so the download mixes them sample for sample
const PREFIX = 'choir:';

/** Decodes a ready request's parts (kept on the device after the first time): `[{ partKey, samples, sampleRate, offsetSeconds }]`. */
export async function loadChoir(request) {
    const decoder = new OfflineAudioContext(1, 1, RATE);
    const voices = [];
    for (const part of request.parts) {
        const voice = await loadRecordedGuide({ ...part, choir: true }, { key: guideKey(request.templateId, request.version, part.partKey, part.id), sampleRate: RATE, decode: (bytes) => decoder.decodeAudioData(bytes) });
        voices.push({ partKey: part.partKey, seed: request.id, ...voice });
    }
    return voices;
}

/** Download's full-quality parts, fetched for this one file and never kept (the device keeps the listening copy). */
export async function loadChoirFull(request) {
    const decoder = new OfflineAudioContext(1, 1, RATE);
    const voices = [];
    for (const part of request.parts) {
        const response = await fetchFile(part.url, { mode: 'cors', credentials: 'omit' });
        if (!response.ok) throw new Error(`The choir part answered ${response.status}`);
        const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
        voices.push({ partKey: part.partKey, seed: request.id, ...trimDecoded(buffer.getChannelData(0), part, RATE) });
    }
    return voices;
}

/** What's playing: its voices' part keys, for the screen and the flows; `heard`, those not muted. */
export const choirPlaying = { parts: [], heard: [] };

let asked = 0; // each time a play was asked for: one still being worked out for an earlier press is dropped

/**
 * Plays every part together (after the tap: unlocks first), each its own part in the engine, through the room: muting one,
 * its level or the room is heard at once (mixPlaying), on the audio clock. Anything else in the engine is taken out.
 * `fromSeconds`: where to start, or a function asked once it's ready (null: don't). `heard`: the part keys not muted (all).
 */
export async function playChoir(voices, sound = null, fromSeconds = 0, { tune = null, heard = null } = {}) {
    const turn = ++asked;
    await unlock();
    // What's playing plays on until this is ready.
    const { gain, samples } = await liveVoices(voices, sound, { tune });
    if (turn !== asked) return;
    const from = typeof fromSeconds === 'function' ? fromSeconds() : fromSeconds;
    if (from === null) return;
    [...engine.parts.keys()].forEach((id) => engine.removePart(id));
    engine.projectId = 'choir';
    const mix = choirMix(voices, sound, { tune });
    voices.forEach((v, i) => engine.addPart(PREFIX + v.partKey, engine.toBuffer(samples[i], RATE), liveMix(v, mix, gain, heard), v.offsetSeconds));
    await liveRoom(sound);
    if (turn !== asked) return;
    playingNow(voices, heard);
    engine.play({ fromSeconds: from, leadSeconds: 0.1 });
}

/** The same voices, moved: muted, turned up or down, in another room; heard at once, and nothing starts again. */
export async function mixPlaying(voices, sound = null, { tune = null, heard = null } = {}) {
    const turn = asked;
    const { gain } = await liveVoices(voices, sound, { tune });
    if (turn !== asked) return; // stopped, or something else played meanwhile
    const mix = choirMix(voices, sound, { tune });
    for (const v of voices) engine.updatePart(PREFIX + v.partKey, { ...liveMix(v, mix, gain, heard), offsetSeconds: v.offsetSeconds });
    await liveRoom(sound);
    playingNow(voices, heard);
}

function playingNow(voices, heard) {
    choirPlaying.parts = voices.map((v) => v.partKey);
    choirPlaying.heard = choirPlaying.parts.filter((key) => !heard || heard.includes(key));
}

const liveMix = (v, mix, gain, heard) => ({ volume: gain * 10 ** (mix[v.partKey].db / 20), pan: mix[v.partKey].pan, audible: !heard || heard.includes(v.partKey) });

// Each voice as it plays in a room: levelled and gently compressed, as the download's mix has it (polish.js).
const levelled = new WeakMap();
// How loud the choir plays, worked out once for its voices: from every part as it is before anyone moves it, so one muted or
// turned down never makes the rest louder.
const gains = new WeakMap();

async function liveVoices(voices, sound, { tune = null } = {}) {
    const room = sound?.room ?? 'dry';
    if (room === 'dry') return { gain: 1 / Math.sqrt(Math.max(1, voices.length)), samples: voices.map((v) => v.samples) }; // as made
    const { compress, levelGains, loudness, TARGET_LUFS } = await import('./polish.js');
    const samples = voices.map((v) => {
        let made = levelled.get(v.samples);
        if (!made) {
            const [gain] = levelGains([v]);
            made = compress(v.samples.map((x) => x * gain), RATE);
            levelled.set(v.samples, made);
        }
        return made;
    });
    const choir = voices.map((v, i) => ({ ...v, samples: samples[i] })).filter((v) => v.partKey !== 'your-recording');
    const key = choir[0]?.samples ?? samples[0];
    const which = choir.map((v) => v.partKey).join();
    if (gains.get(key)?.which !== which) {
        const mixed = plainMix(choir, choirMix(choir, null, { tune }), 1);
        const lufs = loudness(mixed, RATE);
        const peak = mixed.reduce((most, channel) => channel.reduce((m, x) => Math.max(m, Math.abs(x)), most), 0);
        // As loud as the download, with a little headroom for the room over it (nothing here limits).
        const wanted = Number.isFinite(lufs) ? 10 ** ((TARGET_LUFS - lufs) / 20) : 1;
        gains.set(key, { which, gain: peak > 0 ? Math.min(wanted, 0.8 / peak) : wanted });
    }
    return { gain: gains.get(key).gain, samples };
}

let roomNow = null;

/** The room round what plays (none when dry), changed only when it's another. */
async function liveRoom(sound) {
    const room = sound?.room ?? 'dry';
    if (room === roomNow && (room === 'dry' || engine.room)) return;
    const { impulseResponse, ROOMS } = await import('./polish.js');
    engine.setRoom(impulseResponse(room, engine.sampleRate), ROOMS[room]?.wet ?? 0);
    roomNow = room;
}

/** The room goes with the choir: the studio sets its own. */
function leaveRoom() {
    if (roomNow !== null && engine.ctx) engine.setRoom(null);
    roomNow = null;
}

/** Whether a sound setting changes anything (a room, or any part not at 0 dB); else the plain mix plays, as ever. */
export function shaped(sound) {
    return !!sound && ((sound.room && sound.room !== 'dry') || (sound.balance ?? []).some((b) => b.db));
}

// Where each part sits, small (the coordinator for a singer's "old over-tracking trick", 2026-11-22): the soprano a little
// left, the alto right, the tenor left of centre, the bass right of it. Other parts alternate, narrowing.
const PANS = { soprano: -0.3, alto: 0.3, tenor: -0.15, bass: 0.15 };
const VARIANCE_DB = 1.5;

/** A number in [-1, 1] from a string, the same every time (FNV-1a), so a song's mix never changes between plays. */
export function seededUnit(text) {
    let h = 0x811c9dc5;
    for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
    return (h / 0xffffffff) * 2 - 1;
}

/**
 * Every choir's default mix, so copies of one voice don't sound like one track: each part a little louder or softer
 * (seeded by the song, within ±1.5 dB) and a small choir-like stereo spread. The tune stays clear: never quieter than
 * any other part, and nearer the middle. Plus's Balance moves a part up or down from there; the lead take and their own
 * recording take the tune's place and the middle. `{ [partKey]: { db, pan } }`.
 */
export function choirMix(voices, sound = null, { tune = null } = {}) {
    // A level set (Plus's Balance, the lead blend) is from the part's own level, so one step down is always softer.
    const set = Object.fromEntries((sound?.balance ?? []).filter((b) => b.db).map((b) => [b.partKey, b.db]));
    const parts = voices.map((v) => v.partKey).filter((key) => key !== 'lead-take' && key !== 'your-recording');
    const melody = tune && parts.includes(tune) ? tune : parts[0];
    const varied = Object.fromEntries(parts.map((key) => [key, VARIANCE_DB * seededUnit(`${voices[0]?.seed ?? ''}:${key}`)]));
    const loudest = Math.max(0, ...Object.values(varied));
    const mix = {};
    parts.forEach((key, i) => {
        const pan = PANS[key] ?? (i % 2 ? 1 : -1) * Math.max(0.1, 0.3 - 0.05 * Math.floor(i / 2));
        mix[key] = { db: (key === melody ? loudest : varied[key]) + (set[key] ?? 0), pan: key === melody ? pan / 2 : pan };
    });
    if (voices.some((v) => v.partKey === 'lead-take')) mix['lead-take'] = { db: set['lead-take'] ?? loudest, pan: mix[melody]?.pan ?? 0 };
    if (voices.some((v) => v.partKey === 'your-recording')) mix['your-recording'] = { db: set['your-recording'] ?? 0, pan: 0 };
    return mix;
}

// Each voice levelled for the mix, kept while its samples are: a slider moved works out only the mix again.
const prepared = new WeakMap();

/** The choir through the app's mix: each part at its level and place (choirMix), then the room. `{ channels, sampleRate }`. */
export async function renderChoir(voices, sound, { tune = null } = {}) {
    const { loudness, polishRender, TARGET_LUFS } = await import('./polish.js');
    const mix = choirMix(voices, sound, { tune });
    // Every part as it is before anyone moves it: the mix's loudness is set by that, so lower is lower (their own recording is extra).
    const plain = choirMix(voices, null, { tune });
    const usual = (v) => (v.partKey === 'your-recording' ? 0 : 10 ** (plain[v.partKey].db / 20));
    // Dry, the choir as made plays as it is, with no levelling (playChoir): a part moved there starts from that loudness.
    const target = (sound?.room ?? 'dry') === 'dry' ? loudness(plainMix(voices.filter((v) => v.partKey !== 'your-recording'), plain), RATE) : TARGET_LUFS;
    const lengthSeconds = Math.max(0, ...voices.map((v) => v.offsetSeconds + v.samples.length / v.sampleRate));
    return polishRender({ voices: voices.map((v) => ({ ...v, volume: 10 ** (mix[v.partKey].db / 20), usual: usual(v), pan: mix[v.partKey].pan, spread: 0, audible: true })), lengthSeconds, sampleRate: RATE, room: sound?.room ?? 'dry', target: Number.isFinite(target) ? target : TARGET_LUFS, prepared });
}

/** A sample choir (js/choir-sample.js), one finished recording, through the same engine and clock. */
export async function playSample(buffer) {
    const turn = ++asked;
    await unlock();
    if (turn !== asked) return;
    choirPlaying.parts = ['sample'];
    choirPlaying.heard = ['sample'];
    leaveRoom();
    [...engine.parts.keys()].forEach((id) => engine.removePart(id));
    engine.projectId = 'choir';
    engine.addPart(PREFIX + 'sample', buffer, { volume: 1, pan: 0, audible: true }, 0);
    engine.play({ fromSeconds: 0, leadSeconds: 0.1 });
}

/** Stops it and leaves the engine empty for the studio to load its project again. */
export function stopChoir() {
    asked++;
    engine.stop();
    [...engine.parts.keys()].filter((id) => id.startsWith(PREFIX)).forEach((id) => engine.removePart(id));
    leaveRoom();
    engine.projectId = null;
}

/** Where it's playing, or null when stopped; `done` at the end (read once a frame from the engine's own clock). */
export function choirPosition() {
    const info = engine.positionInfo();
    return info ? { seconds: Math.max(0, info.position), done: !!info.done } : null;
}

/** The parts mixed into one stereo WAV (choirMix's levels and places, never clipping), for the singer to keep. */
export async function mixChoirShaped(voices, sound, { tune = null } = {}) {
    if (!shaped(sound)) return mixChoir(voices, { tune });
    const { channels, sampleRate } = await renderChoir(voices, sound, { tune });
    return encodeWav(channels, sampleRate, { aiMark: aiMark() }); // every part here is AI-made: marked (EU AI Act Article 50)
}

/** The parts added up in stereo at `mix`'s levels and places, as the engine plays them. */
function plainMix(voices, mix, level = 1 / Math.sqrt(Math.max(1, voices.length))) {
    const length = Math.max(0, ...voices.map((v) => Math.round(v.offsetSeconds * RATE) + v.samples.length));
    const out = [new Float32Array(length), new Float32Array(length)];
    for (const v of voices) {
        // Equal-power panning, as the engine's StereoPannerNode plays it.
        const gain = level * 10 ** (mix[v.partKey].db / 20);
        const x = (mix[v.partKey].pan + 1) / 2;
        const [left, right] = [gain * Math.cos((x * Math.PI) / 2), gain * Math.sin((x * Math.PI) / 2)];
        const at = Math.round(v.offsetSeconds * RATE);
        for (let i = 0; i < v.samples.length; i++) {
            out[0][at + i] += v.samples[i] * left;
            out[1][at + i] += v.samples[i] * right;
        }
    }
    return out;
}

export function mixChoir(voices, { tune = null } = {}) {
    const out = plainMix(voices, choirMix(voices, null, { tune }));
    const peak = out.reduce((most, channel) => channel.reduce((m, s) => Math.max(m, Math.abs(s)), most), 0);
    if (peak > 0.98) for (const channel of out) for (let i = 0; i < channel.length; i++) channel[i] *= 0.98 / peak;
    return encodeWav(out, RATE, { aiMark: aiMark() });
}
