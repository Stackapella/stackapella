// Easy chords for Play along (docs/play-along-plan.md, section 4; Hillel's approval, 2026-12-01): a library arrangement's
// `chords` are choir harmony, often two or more a bar with slash basses and colours, so a player gets a strumming version
// made from them at run time, unless a musician has checked the song's own `playChords`. The rules:
// - strong beats only: the chord sounding on each bar's first beat, and on a 4/4 bar's third (3/4, 2/4 and 6/8 bars get
//   one), so a passing chord between them is dropped and a change on a weak beat moves to the next strong one;
// - slash basses dropped (the root is the bass);
// - colours dropped to their triad: maj7, maj6, add9, sus2, sus4 and aug to major; min7 and min6 to minor; dim7 and
//   hdim7 to dim. A dominant seventh is kept only on the key's fifth (V7, in major or minor); elsewhere it's major;
// - repeats merged: a chord the same as the one before it isn't a change.
// Pure, with no state: the same chords in, the same Easy chords out. Same schema as `chords` ({ beat, root, quality, bass }).

import { parseKey } from './song-key.js';
import { bars } from './theory.js';

const TRIAD = {
    maj: 'maj', maj7: 'maj', maj6: 'maj', add9: 'maj', sus2: 'maj', sus4: 'maj', aug: 'maj',
    min: 'min', min7: 'min', min6: 'min',
    dim: 'dim', dim7: 'dim', hdim7: 'dim',
};
const EPS = 1e-6;

/** The beats a player changes chord on, from 0 up to `end`: each bar's first beat, and a 4/4 bar's third. */
export function strongBeats(song, end) {
    const out = [];
    for (const bar of bars(song, end)) {
        out.push(bar.start);
        if (bar.timeSignature === '4/4' && bar.beats === 4) out.push(bar.start + 2);
    }
    return out;
}

/** One chord made easy: no slash bass, its triad, a dominant seventh only on the key's fifth. */
export function easyChord(chord, tonic) {
    const quality = chord.quality === 'dom7' ? ((chord.root - tonic + 12) % 12 === 7 ? 'dom7' : 'maj') : TRIAD[chord.quality] ?? 'maj';
    return { beat: chord.beat, root: chord.root, quality, bass: null };
}

/**
 * The Easy chords of `song` (a template: its `chords`, `key`, `timeSignature`, `pickupBeats` and `meters`), up to `end`
 * (in beats; the last chord's bar by default). `[]` when the song has no chords.
 */
export function simplifyChords(song, { chords = song?.chords, end = null } = {}) {
    const list = (Array.isArray(chords) ? chords : []).filter((c) => c && Number.isFinite(c.beat)).sort((a, b) => a.beat - b.beat);
    if (!list.length) return [];
    const { tonic } = parseKey(song?.key);
    const last = end ?? list.at(-1).beat + 4;
    const out = [];
    let i = -1;
    for (const beat of strongBeats(song, last)) {
        while (i + 1 < list.length && list[i + 1].beat <= beat + EPS) i++;
        if (i < 0) continue; // before the first chord: nothing sounds yet
        const chord = easyChord({ ...list[i], beat }, tonic);
        const prev = out.at(-1);
        if (prev && prev.root === chord.root && prev.quality === chord.quality) continue;
        out.push(chord);
    }
    return out;
}
