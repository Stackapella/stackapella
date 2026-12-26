// "Prefer the real key" (Hillel, 2026-11-02): a real voice plays only in the song's own key (recorded-guides.js
// recordingApplies), so when a part has one and the singer's range covers all of it, the song opens in its own key,
// said in one line ("Real voices sing this key: Alto fits your range."). Otherwise the key moves to fit, and the synth
// sings: easy to sing comes before a real voice (Hillel, 2026-12-22: "best we make it easy for people to sing"; until
// then a part up to two semitones past the range kept its key). A key chosen from the header still wins (its callers ask
// only before a key is chosen).

import { recordingApplies } from './recording-applies.js';
import { catalogueStore } from './lazy-stores.js';

/** Whether all of `part` (a template part) sits in `range` ({ low, high } MIDI) at the song's own key. */
export function covers(range, part) {
    return !!range && !!part?.range && part.range.low >= range.low && part.range.high <= range.high;
}

/**
 * The fit for `partKey` of `template` when its real voice decides the key: `{ transpose: 0, octave: 0, fits: true,
 * real: true }`, or null (no real voice for this version of the song, no range known, or a note of the part outside it).
 */
export async function realKeyFit(template, partKey, range) {
    const part = template?.parts?.find((p) => p.key === partKey);
    if (!covers(range, part)) return null;
    const { loadCatalogue, versionsFor } = await catalogueStore();
    await loadCatalogue();
    const found = versionsFor(template.id, partKey);
    const recording = found ? (found.versions.find((v) => v.default) ?? found.versions[0]) : null;
    if (!recording || !recordingApplies({ recording, version: found.version, template })) return null;
    // An AI voice keeps the song's key too, but it's never said to be a real one (js/ai-voices.js).
    return { transpose: 0, octave: 0, fits: true, real: recording.source !== 'ai' };
}
