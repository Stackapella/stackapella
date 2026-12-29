// Easy chords for Play along (docs/play-along-plan.md, section 4; Hillel's approval, 2026-12-01): a library arrangement's
// `chords` are choir harmony, often two or more a bar with slash basses and colours, so a player gets a strumming version
// made from them at run time, unless a musician has checked the song's own `playChords`. The rules:
// - strong beats: the chord sounding on each bar's first beat, and on the third of a bar of four beats (4/4 and 12/8; 3/4,
//   2/4 and 6/8 bars have one), so a chord that comes and goes between them is dropped;
// - a change after a strong beat is played where it comes, on its whole beat, when its chord is still there at the next
//   strong beat or lasts half a bar or more. Held back to the next strong beat, as it was until 2026-12-29, the chord before
//   it stayed a beat or two too long, under a tune and a bass that had moved. Faster than QUICK a one-beat chord goes by
//   before a beginner's hand gets there, so the change waits for the strong beat. The last chord never waits: the song
//   would be over on the chord before it;
// - slash basses dropped (the root is the bass);
// - colours dropped to their triad: maj7, maj6, add9, sus2, sus4 and aug to major; min7 and min6 to minor; dim7 and
//   hdim7 to dim. A dominant seventh is kept only on the key's fifth (V7, in major or minor); elsewhere it's major;
// - repeats merged: a chord the same as the one before it isn't a change.
// Pure, with no state: the same chords in, the same Easy chords out. Same schema as `chords` ({ beat, root, quality, bass }).

import { parseKey } from './song-key.js';
import { bars, beatsPerBar } from './bars.js';

const TRIAD = {
    maj: 'maj', maj7: 'maj', maj6: 'maj', add9: 'maj', sus2: 'maj', sus4: 'maj', aug: 'maj',
    min: 'min', min7: 'min', min6: 'min',
    dim: 'dim', dim7: 'dim', hdim7: 'dim',
};
const EPS = 1e-6;
const QUICK = 92; // beats a minute: past this a beat is under 0.65 s

/** The strong beats from 0 up to `end`: each bar's first beat, and the third of a bar of four. */
export function strongBeats(song, end) {
    return strongPlaces(song, end).map((place) => place.beat);
}

/** The strong beats, each with half a full bar's length: how long a chord between them must last to be played. */
function strongPlaces(song, end) {
    const out = [];
    for (const bar of bars(song, end)) {
        out.push({ beat: bar.start, half: beatsPerBar(bar.timeSignature) / 2 });
        if (bar.beats === 4) out.push({ beat: bar.start + 2, half: 2 });
    }
    return out;
}

/** One chord made easy: no slash bass, its triad, a dominant seventh only on the key's fifth. */
export function easyChord(chord, tonic) {
    const quality = chord.quality === 'dom7' ? ((chord.root - tonic + 12) % 12 === 7 ? 'dom7' : 'maj') : TRIAD[chord.quality] ?? 'maj';
    return { beat: chord.beat, root: chord.root, quality, bass: null };
}

/**
 * The Easy chords of `song` (a template: its `chords`, `key`, `timeSignature`, `pickupBeats`, `meters` and `tempo`), up to `end`
 * (in beats; the last chord's bar by default). `[]` when the song has no chords.
 */
export function simplifyChords(song, { chords = song?.chords, end = null } = {}) {
    const list = (Array.isArray(chords) ? chords : []).filter((c) => c && Number.isFinite(c.beat)).sort((a, b) => a.beat - b.beat);
    if (!list.length) return [];
    const { tonic } = parseKey(song?.key);
    const last = end ?? list.at(-1).beat + 4;
    const out = [];
    const same = (a, b) => a?.root === b.root && a.quality === b.quality;
    const play = (chord, beat) => { if (!same(out.at(-1), chord)) out.push({ ...chord, beat }); };
    const easy = list.map((c) => easyChord(c, tonic)).filter((c, i, all) => i === 0 || !same(all[i - 1], c));
    const strong = strongPlaces(song, last);
    const quick = song?.tempo > QUICK;
    let i = -1;
    strong.forEach(({ beat, half }, k) => {
        while (i + 1 < easy.length && easy[i + 1].beat <= beat + EPS) i++;
        if (i >= 0) play(easy[i], beat); // before the first chord nothing sounds yet
        const next = strong[k + 1]?.beat ?? last;
        for (let j = i + 1; j < easy.length && easy[j].beat < next - EPS; j++) {
            const until = easy[j + 1]?.beat ?? Infinity;
            const on = beat + Math.ceil(easy[j].beat - beat - EPS); // the whole beat a hand changes on
            if (on > next - 1 + EPS) continue; // none left before the strong beat
            if (quick && until < Infinity) continue;
            if (until > next + EPS || Math.min(until, next) - on >= half - EPS) play(easy[j], on);
        }
    });
    return out;
}
