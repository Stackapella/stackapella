// Guide audio for template parts, rendered in a worker and kept in memory. The cache key covers
// everything that changes the sound: template version, part, its notes, key, speed and sample rate, and for an
// instrument part (js/instrument-parts.js) its samples or the synth, so the samples take over once
// they're there.

import { renderBacking, renderPart } from './synth.js';
import { sungEnd } from './bars.js';
// The instruments load only for an instrument part: they reach the app's stores (and Vue), which the
// public pages (the landing's mixer renders guides here) don't have.

const cache = new Map();
let worker = null;
let nextId = 1;
const pending = new Map(); // each ask, by its number: { resolve, reject, here }

function getWorker() {
    if (worker === null) {
        try {
            worker = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
            worker.onmessage = (event) => {
                pending.get(event.data.id)?.resolve(event.data.samples);
                pending.delete(event.data.id);
            };
            // One that can't start (the connection gone before its file came, an old browser): what was asked of it is rendered here, or a song would wait for good.
            worker.onerror = (event) => {
                event.preventDefault?.();
                console.warn('Rendering on the main thread', event.message);
                worker = false;
                const asked = [...pending.values()];
                pending.clear();
                for (const { resolve, reject, here } of asked) setTimeout(() => { // each by itself, so the page can draw in between
                    try {
                        resolve(here());
                    } catch (error) {
                        reject(error);
                    }
                });
            };
        } catch {
            worker = false; // no module workers: render on the main thread
        }
    }
    return worker;
}

/** Renders in the worker (or here, without one), once per key. */
function rendered(key, message, here) {
    if (!cache.has(key)) {
        const w = getWorker();
        cache.set(
            key,
            new Promise((resolve, reject) => {
                if (!w) {
                    resolve(here());
                    return;
                }
                const id = nextId++;
                pending.set(id, { resolve, reject, here });
                try {
                    w.postMessage({ id, ...message });
                } catch (error) {
                    console.warn('Rendering on the main thread', error);
                    pending.delete(id);
                    resolve(here());
                }
            }),
        );
    }
    return cache.get(key);
}

/** A song's guides forgotten: its first phrase's (a guest's taste) were kept under the same song and version. */
export function forgetGuides(templateId) {
    for (const key of cache.keys()) if (key.startsWith(`${templateId}@`)) cache.delete(key);
}

/**
 * The guide audio for `part` of `template` (from `templateVersion`), as a Float32Array, sung as a
 * person sings (js/synth.js, the human voice): `human` 'guide' in the app (its held notes stay on
 * pitch, it teaches them), 'full' for the public pages' players. Seeded by the song and part, so the
 * same render every time.
 */
export function renderGuide({ templateId, templateVersion, part, tempo, transpose = 0, speed = 1, sampleRate, human = 'guide' }) {
    if (part.kind === 'instrument') return renderInstrument({ templateId, templateVersion, part, tempo, transpose, speed, sampleRate });
    // How many notes: a song cut short (an AI choir's 30 seconds, js/own-choir.js cutAt) is the same song and version.
    const key = `${templateId}@${templateVersion}:${part.key}:${transpose}:${speed}:${sampleRate}:breaths:${human}:${part.guide?.notes?.length ?? 0}`;
    const seed = [...`${templateId}:${part.key}`].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
    const options = { bpm: tempo, sampleRate, transpose, speed, human, seed };
    // Plain copies: Vue's reactive objects can't be posted to a worker. Each note ends where its
    // singing does: before a new line (`br`) the voice breathes, the gap scoring forgives (a beta
    // singer: "in the tones, there is no place for breath"). Instruments play on.
    // A part with no notes (never from the server; a guard all the same) sings nothing rather than throwing.
    const notes = (part.guide?.notes ?? []).map((n, i, all) => ({ beat: n.beat, length: sungEnd(all, i) - n.beat, pitch: n.pitch }));
    return rendered(key, { notes, options }, () => renderPart(notes, options));
}

/**
 * A drone's notes (js/drone.js) as sound, in the worker too: a whole song of held chords froze a phone for half a second at the
 * moment Fly the Song lifts off. Only the last one is kept: it's as long as the song.
 */
export function renderDroneNotes(notes, options) {
    const plain = notes.map(({ beat, length, pitch, vibrato }) => ({ beat, length, pitch, vibrato: vibrato && typeof vibrato === 'object' ? { ...vibrato } : vibrato }));
    const key = `drone:${JSON.stringify([plain, options])}`;
    for (const kept of cache.keys()) if (kept.startsWith('drone:') && kept !== key) cache.delete(kept);
    return rendered(key, { notes: plain, options }, () => renderPart(plain, options));
}

/**
 * An instrument part: its samples (js/instruments.js) when they're there, else the synth (the voice
 * for the piano, guitar and bass; a synthesized kit for the drums, which never move with the key).
 */
async function renderInstrument({ templateId, templateVersion, part, tempo, transpose, speed, sampleRate }) {
    const [{ instrumentOf, PIECES, synthGroove }, { loadInstrument, renderNotes }] = await Promise.all([import('./instrument-parts.js'), import('./instruments.js')]); // app-only: never on a public page
    const instrument = instrumentOf(part);
    if (!instrument) return renderPart((part.guide?.notes ?? []).map((n) => ({ beat: n.beat, length: n.length, pitch: n.pitch })), { bpm: tempo, sampleRate, transpose, speed });
    const drums = instrument.role === 'groove';
    const shift = drums ? 0 : transpose;
    const played = (await loadInstrument(instrument.sample)) ? 'samples' : 'synth';
    const key = `${templateId}@${templateVersion}:${part.key}:instrument:${instrument.sample}:${played}:${shift}:${speed}:${sampleRate}`;
    if (!cache.has(key)) {
        const notes = (part.guide?.notes ?? []).map((n) => (drums ? { beat: n.beat, length: n.length, pitch: n.pitch, piece: PIECES[n.pitch] ?? 'hat-closed' } : { beat: n.beat, length: n.length, pitch: n.pitch }));
        const options = { bpm: tempo, sampleRate, transpose: shift, speed };
        cache.set(
            key,
            (async () => {
                const samples = played === 'samples' ? await renderNotes(instrument.sample, drums ? notes.map(({ beat, piece }) => ({ beat, piece })) : notes, options) : null;
                return samples ?? (drums ? synthGroove(notes, options) : renderPart(notes, options));
            })(),
        );
    }
    return cache.get(key);
}

/** The chords underneath a template (feature 3), as a pad or piano, as a Float32Array. */
export function renderChords({ templateId, templateVersion, chords, endBeat, tempo, transpose = 0, speed = 1, voice = 'pad', sampleRate }) {
    const key = `${templateId}@${templateVersion}:chords:${voice}:${transpose}:${speed}:${sampleRate}`;
    const options = { bpm: tempo, sampleRate, transpose, speed, voice, endBeat };
    const plain = chords.map((c) => ({ beat: c.beat, root: c.root, quality: c.quality, bass: c.bass ?? null }));
    return rendered(key, { chords: plain, options }, () => renderBacking(plain, options));
}
