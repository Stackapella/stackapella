// The backing band (Hillel's MVP, docs/mvp-music-plan.md): a song's chords played by keys, a bass and
// an optional groove, in three styles, by the real instruments (js/instruments.js) when they're there
// and by the synth when they aren't (nothing said). It's the song builder's backing, Sing's chords
// underneath and Export's piano. bandFor() is the arrangement (pure: notes in beats); renderBand()
// plays it into a mono Float32Array on an OfflineAudioContext, which the engine then plays on the
// AudioContext clock. Good defaults and few options: a style, and the groove on or off.

import { PIECES, synthGroove } from './instrument-parts.js';
import { renderNotes } from './instruments.js';
import { QUALITY, renderBacking, voicing } from './synth.js';
import { styleOf } from './band-style.js';
import { bars, beatsPerBar, compound } from './theory.js';

export { STYLES, styleOf } from './band-style.js';
// Which sample set plays each track in each style.
const SETS = {
    gentle: { keys: 'piano', bass: 'upright-bass', drums: 'brushes' },
    pop: { keys: 'electric-piano', bass: 'electric-bass', drums: 'drums' },
    swing: { keys: 'piano', bass: 'upright-bass', drums: 'brushes' },
};
const LEVELS = { keys: 0.7, bass: 0.85, drums: 0.45 };
const SWING = 2 / 3; // a swung off-beat lands two thirds of the way through the beat
const GM = Object.fromEntries(Object.entries(PIECES).map(([note, piece]) => [piece, Number(note)]));
const pc = (n) => ((n % 12) + 12) % 12;

/** A beat, counted from its bar's first, that is the bar's second or fourth: the back beat. */
const isOdd = (n) => Math.abs((n % 2) - 1) < 1e-6;

/** The chord sounding at a beat (each until the next). */
function chordAt(chords, beat) {
    return chords.findLast((c) => c.beat <= beat + 1e-6) ?? chords[0];
}

/** A chord's keys voicing an octave up from synth.js's (around middle C), without the bass. */
function keysOf(chord) {
    return voicing(chord).slice(1).map((p) => p + 12);
}

/** A note where a bass player has it: E1 to D#2 lifted into E2 up. */
function low(note) {
    const at = 36 + pc(note);
    return at < 40 ? at + 12 : at;
}

/** A chord's root, or its written bass. */
const bassOf = (chord) => low(chord.bass ?? chord.root);

/**
 * What a walking bass plays on a chord, over and over: its root, third (or what stands for it) and fifth by its quality, from
 * its written bass when that is one of them. Any other written bass (a passing note, a seventh) comes first, and once.
 */
function walkOf(chord, count) {
    const tones = (QUALITY[chord.quality] ?? QUALITY.maj).slice(0, 3).map((step) => pc(chord.root + step));
    const from = tones.indexOf(pc(chord.bass ?? chord.root));
    return Array.from({ length: count }, (_, k) => (from < 0 && k === 0 ? bassOf(chord) : low(tones[(from < 0 ? k - 1 : from + k) % tones.length])));
}

/**
 * The bars the band plays, each `{ start, end, first, beats, thirds }`: `first` is where its first beat is (before `start` in a
 * pickup, which is the end of a bar), `beats` its whole beats, `thirds` a compound beat (6/8), which divides in three. A
 * `song`'s own, by its pickup and its meters (theory.js); without one, `perBar` beats each from the start. In a pickup the band
 * comes in on the first whole beat: less than a beat before the bar is the singer's alone.
 */
function barsOf(song, { endBeat, perBar }) {
    const all = song ? bars(song, endBeat) : Array.from({ length: Math.ceil(endBeat / perBar - 1e-6) }, (_, i) => ({ start: i * perBar, beats: perBar }));
    const pickup = song?.pickupBeats ?? 0;
    return all.map((bar) => {
        const lead = bar.start < pickup - 1e-6;
        const first = lead ? pickup - beatsPerBar(bar.timeSignature) * Math.ceil(pickup / beatsPerBar(bar.timeSignature) - 1e-6) : bar.start;
        const start = lead ? first + Math.ceil(bar.start - first - 1e-6) : bar.start;
        const end = Math.min(endBeat, bar.start + bar.beats);
        const beats = [];
        for (let b = start; b < end - 1e-6; b += 1) beats.push(b);
        return { start, end, first, beats, thirds: compound(bar.timeSignature) };
    }).filter((bar) => bar.beats.length);
}

/**
 * The band's notes for `chords` ({ beat, root, quality, bass }, each until the next) to `endBeat`,
 * in `style`: `{ keys, strikes, bass, drums }`. The bars are the `song`'s (its timeSignature, pickupBeats and meters), or for
 * a loop, which starts on the beat, `perBar` beats each. Keys and bass are pitched notes
 * `{ beat, length, pitch, velocity }`; drums are `{ beat, piece, velocity }`; `strikes` are the keys'
 * chords for the synth (renderBacking's form).
 */
export function bandFor(chords, { endBeat, perBar = 4, style = 'gentle', song = null }) {
    const keys = [];
    const strikes = [];
    const bass = [];
    const drums = [];
    if (!chords?.length) return { keys, strikes, bass, drums };
    const s = styleOf(style);
    const strike = (beat, length, velocity) => {
        const chord = chordAt(chords, beat);
        strikes.push({ ...chord, beat });
        for (const pitch of keysOf(chord)) keys.push({ beat, length, pitch, velocity });
    };
    for (const { start: bar, end: last, first, beats, thirds } of barsOf(song, { endBeat, perBar })) {
        // A chord change inside the bar (two to a bar, say) splits it.
        const changes = [bar, ...chords.map((c) => c.beat).filter((b) => b > bar + 1e-6 && b < last - 1e-6)];
        changes.forEach((from, i) => {
            const to = changes[i + 1] ?? last;
            const span = to - from;
            const chord = chordAt(chords, from);
            const next = chordAt(chords, to) ?? chord;
            // Where the chord arrives, then each beat of the bar: a chord that comes between two beats doesn't move the ones after it.
            const at = [from, ...beats.filter((b) => b > from + 1e-6 && b < to - 1e-6)];
            const room = (k) => Math.min(1, (at[k + 1] ?? to) - at[k]);
            if (s === 'gentle') {
                strike(from, span * 0.95, 64);
                bass.push({ beat: from, length: span * 0.9, pitch: bassOf(chord), velocity: 80 });
            } else if (s === 'pop') {
                at.forEach((b, k) => strike(b, 0.8 * room(k), b === first ? 92 : 74));
                at.forEach((b, k) => bass.push({ beat: b, length: 0.85 * room(k), pitch: bassOf(chord), velocity: b === first ? 96 : 82 }));
            } else {
                // Swing: the keys comp on the back beats; the bass walks the chord's own notes and a half step into the next
                // chord's bass (a loop's last into its first); a song's last chord leads nowhere, so it ends on a note of its own.
                at.forEach((b, k) => (isOdd(b - first) || span < 2) && strike(b, 0.45 * room(k), 78));
                const walk = walkOf(chord, at.length);
                const into = to < endBeat - 1e-6 ? next : song ? null : chords[0];
                at.forEach((b, k) => {
                    const approach = into && k === at.length - 1 && span > 1;
                    const pitch = approach ? bassOf(into) + (pc(into.root - chord.root) <= 6 ? -1 : 1) : walk[k];
                    bass.push({ beat: b, length: 0.9 * room(k), pitch, velocity: 84 });
                });
            }
        });
        // The groove.
        for (const b of beats) {
            const back = isOdd(b - first);
            if (s === 'pop') {
                if (!back) drums.push({ beat: b, piece: 'kick', velocity: 100 });
                else drums.push({ beat: b, piece: 'snare', velocity: 92 });
                drums.push(...(thirds ? [0, 1 / 3, 2 / 3] : [0, 0.5]).map((part) => ({ beat: b + part, piece: 'hat-closed', velocity: part ? 55 : 70 })));
            } else if (s === 'swing') {
                drums.push({ beat: b, piece: 'brush-sweep', velocity: 60 });
                if (back) drums.push({ beat: b, piece: 'brush-tap', velocity: 85 });
                drums.push({ beat: b + SWING, piece: 'brush-tap', velocity: 45 });
            } else if (back) {
                drums.push({ beat: b, piece: 'brush-tap', velocity: 60 });
            }
        }
    }
    return { keys, strikes, bass, drums };
}

/**
 * The band as audio: a mono Float32Array at `sampleRate`, from beat 0. Each track plays on its
 * sample set when it's there, else the synth (the keys as a struck piano with the bass in it, the
 * groove on synth.js's small kit). `tracks` picks which play (the groove only with `drums`).
 * `loop`: exactly `endBeat` long, a tail past the end sounding at the start, as it does going round.
 */
export async function renderBand(band, { bpm, sampleRate, endBeat, style = 'gentle', transpose = 0, speed = 1, drums = true, tracks = ['keys', 'bass', 'drums'], loop = false, level = 1 }) {
    const s = styleOf(style);
    const beatSeconds = 60 / bpm / speed;
    const length = Math.round(endBeat * beatSeconds * sampleRate);
    const out = new Float32Array(loop ? length : length + Math.round(2 * sampleRate));
    const add = (samples, gain) => {
        if (!samples) return;
        for (let i = 0; i < samples.length; i++) {
            const at = loop && i >= length ? i - length : i;
            if (at < out.length) out[at] += samples[i] * gain * level;
        }
    };
    const options = { bpm, sampleRate, transpose, speed, endBeat };
    const keys = tracks.includes('keys') ? await renderNotes(SETS[s].keys, band.keys, options) : null;
    if (keys) add(keys, LEVELS.keys);
    const bass = tracks.includes('bass') ? await renderNotes(SETS[s].bass, band.bass, options) : null;
    if (bass) add(bass, LEVELS.bass);
    // No samples for the keys: the synth's struck piano, which carries the bass too when that has none.
    if (!keys && tracks.includes('keys')) add(renderBacking(band.strikes, { bpm, sampleRate, endBeat, transpose, speed, voice: 'piano' }), bass ? 0.45 : 0.6);
    if (drums && tracks.includes('drums') && band.drums.length) {
        const sampled = await renderNotes(SETS[s].drums, band.drums, { ...options, transpose: 0 });
        if (sampled) add(sampled, LEVELS.drums);
        else add(synthGroove(band.drums.filter((d) => GM[d.piece] || d.piece === 'brush-tap').map((d) => ({ beat: d.beat, length: 0.25, pitch: GM[d.piece] ?? GM.snare, velocity: d.velocity })), { bpm, sampleRate, speed }), LEVELS.drums * 0.6);
    }
    return out;
}
