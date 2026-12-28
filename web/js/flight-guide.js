// The tune under the singer in Fly the Song (docs/fly-easy-plan.md, "A voice to follow"): heard softly on headphones while the rings are open,
// and fading as they close, so it goes as it's needed less. It's Sing's own guide while recording (flight-take.js), so a real voice sings it in
// a key it was recorded in, and the app's tone in any other. On a speaker there's none. A harmony sung over their own voice, or a friend's, has its own part
// under it the same way (docs/decisions.md, 2026-12-27). Pure.

import { WIDEST } from './flight-reach.js';

export const HEARD = 0.3; // at its loudest, against a part's own level: under a voice, as Sing's guide is
const NEW = 0.12; // and that much more while the rings are at their widest: a new singer has it 3 dB louder, still under the piano
const WIDE = 2.2; // half steps: the last of that has gone by here, eight rings caught
const BESIDE = 1.5; // times that beside a voice already singing the tune: some 10 dB under it, where 14 was lost
const FULL = 2; // rings as open as this, or wider: all of it
const GONE = 1.3; // and as closed as this: none
export const MOVES = 2; // half steps a singer's key may move to have a real voice
export const NEIGHBOR = 1; // and with no tune under them (a speaker, or closed rings), where she's only heard with them afterward: the note they hum, or the one beside it

/** How loud the tune is for rings as open as `open` (flight-reach.js); 0 when they're a good singer's, or there's no such thing. `beside`: a harmony, sung over a voice they hear. */
export function guideFor(open, beside = false) {
    if (open === null) return 0;
    const under = (from, to) => Math.min(1, Math.max(0, (open - from) / (to - from)));
    return HEARD * (beside ? BESIDE : 1) * under(GONE, FULL) + (beside ? 0 : NEW * under(WIDE, WIDEST));
}

/** As loud as it gets, all the way: they asked to sing with a real singer (the end card's offer, for somebody under half in tune). None beside a voice of theirs. */
export const LED = HEARD + NEW;
/**
 * Who sings the tune with them next, for somebody whose last flight wavered (flight-praise.js): of `voices` ([{ transpose, recording }], those of the line they flew), the one in the key it's kept in,
 * `shift`. Null when nobody sang it so, or they had one under them all through already (`had`): the same again is no help.
 */
export function leadFor(voices, shift, { had = false } = {}) {
    return (!had && voices.find(({ transpose }) => (shift - transpose) % 12 === 0)?.recording) || null;
}

/**
 * The key to fly in, near the one their note asks for: `wanted` half steps from the song's own, `keys` the ones a real voice sang it in, `part` its range as
 * written and `range` the singer's own when the app has it. One octave from a recorded key is that key: it's the same song, the voice an octave away. Too far, or past
 * what they can sing, and it's the key they asked for. `most`: how far it may move.
 */
export function nearestKey(wanted, keys, { part, range = null, most = MOVES }) {
    const near = keys
        .map((key) => key + 12 * Math.round((wanted - key) / 12))
        .filter((key) => Math.abs(key - wanted) <= most && (!range || (part.low + key >= Math.min(range.low, part.low + wanted) && part.high + key <= Math.max(range.high, part.high + wanted))))
        .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b);
    return near[0] ?? wanted;
}
