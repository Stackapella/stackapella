// Train your ear (components/ear-rounds.js; experiment ear1): the rounds' notes and their clips.
import { EAR_RANGE, ROUNDS, roundClip } from '/js/components/ear-rounds.js';
import { assert, test } from './harness.js';

test('ear rounds: three rounds, every note inside lesson 1\'s range (G3 to G4), each with one right answer', () => {
    assert(ROUNDS.length === 3, 'three rounds');
    for (const round of ROUNDS) {
        for (const chord of round.chords) for (const pitch of chord) assert(pitch >= EAR_RANGE[0] && pitch <= EAR_RANGE[1], `${pitch} is outside G3 to G4`);
        assert(round.answer >= 0 && round.answer < round.choices.length, 'an answer among the choices');
    }
    const [moved, rings, gap] = ROUNDS;
    // Round 1: exactly one voice moves, and it's the answer.
    const changed = moved.chords[0].map((p, i) => p !== moved.chords[1][i]);
    assert(changed.filter(Boolean).length === 1 && changed[moved.answer], 'one voice moves, the one asked for');
    // Round 2: the answer is the chord in tune; the other has a voice off by a fraction of a semitone.
    const tuned = rings.chords[rings.answer];
    const other = rings.chords[1 - rings.answer];
    assert(tuned.every(Number.isInteger) && other.some((p) => !Number.isInteger(p)), 'one chord in tune, one with a voice off');
    // Round 3: four voices, then three; the one gone is the second from the top, the alto's place.
    const gone = gap.chords[0].filter((p) => !gap.chords[1].includes(p));
    assert(gap.chords[0].length === 4 && gone.length === 1 && gap.chords[0].indexOf(gone[0]) === gap.answer && gap.choices[gap.answer] === 'second', 'the alto drops out');
});

test('ear rounds: each round is one clip, its chords in turn, never clipping', () => {
    for (const round of ROUNDS) {
        const { samples, seconds } = roundClip(round, 8000);
        assert(seconds > 3 && seconds < 5, `about four seconds, got ${seconds}`);
        let peak = 0;
        for (const v of samples) peak = Math.max(peak, Math.abs(v));
        assert(peak > 0.05 && peak <= 0.9 + 1e-6, `heard and under the ceiling, got ${peak}`);
    }
});
