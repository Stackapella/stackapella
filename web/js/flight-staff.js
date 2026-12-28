// The staff Fly the Song is flown on (docs/kite-game-plan.md, "The staff"; Hillel, 2026-12-22: "more like music staff. the notes would
// appear either on the line or between line ... work both for people who can read music and others who just want to see the relative pitch").
// On a staff every letter is one step up, whether it's a tone away or half of one, so that's how heights go here: a note of the song's key is
// a whole step, and any pitch between two of them (a sharp, a slide, a voice off its note) is between them, in proportion. The bars, the rings
// and the plane all take their heights from it (flight-frame.js), so they're level with each other. Judging stays in semitones.
// Which letter a pitch is, the signature and the clefs are the Staff view's own (staff-layout.js), so the two never disagree. Pure.
//
//   const staff = staffOf(course);                the course's key, the part flown and the octave it's sung in (`course.octave`), so the clef is the voice's own
//   staff.stepOf(midi)                            how high, in steps, any pitch between the notes too; 0 the bottom line, 8 the top
//   staff.clef, staff.signature                   'treble' | 'treble8' | 'bass'; [{ sign, step }]
//   staff.signOf(note)                            the sign a note outside the key is written with, every time it's sung, since there are no bar lines; or null
//   staff.ledgers(midi)                           its own short lines, over or under the five
//   homesOf(course, staff)                        where home is on it: every 1 and 5 of the key within the tune's own range, `[{ step, degree }]`, lowest first

import { everyNote } from './kite-game.js';
import { spell, spellNotes, tonicOf } from './spelling.js';
import { clefFor, keySignature } from './staff-layout.js';

export const LINES = [0, 2, 4, 6, 8];
const BOTTOM_STEP = { treble: 30, treble8: 23, bass: 18 }; // E4, E3, G2 (staff-layout.js), at the pitch that sounds
const SHARPS = [8, 5, 9, 6, 3, 7, 4]; // where a treble signature's stand; the bass's two lower
const FLATS = [4, 7, 3, 6, 2, 5, 1];
const SIGNS = ['doubleFlat', 'flat', 'natural', 'sharp', 'doubleSharp'];
const MIDDLE_C = 60;

/** The clef a line is read in where it's sung: its part's own, or an octave from where it's written the next one down or up; a tune written for men's voices, the treble with the small 8. */
export function clefOf(course) {
    if (course.clefIn) return clefOf(course.clefIn); // its key moved in the air (flight-key.js), and a clef never does
    const own = clefFor(course.line);
    const octave = course.octave ?? 0;
    const moved = Math.round(((course.shift ?? 0) - octave) / 12);
    const sung = everyNote(course.notes).map((note) => note.midi - octave);
    if (!moved) return own === 'treble' && Math.min(...sung) < 55 && Math.max(...sung) <= MIDDLE_C + 4 ? 'treble8' : own; // a barbershop lead's, all of it under the staff
    if (moved > 0) return own === 'bass' ? 'treble8' : 'treble';
    return own !== 'treble' || (Math.max(...sung) <= MIDDLE_C + 1 && Math.min(...sung) < 50) ? 'bass' : 'treble8';
}

export function staffOf(course) {
    const key = course.key ?? 'C';
    const clef = clefOf(course);
    const signature = keySignature(key);
    const inKey = ({ letter, alter }) => alter === (signature.letters.includes(letter) ? (signature.type === 'sharp' ? 1 : -1) : 0);
    const written = Array.from({ length: 129 }, (_, midi) => spell(midi, key));
    const steps = written.map((one, midi) => (inKey(one) || !midi || midi === 128 ? one.step : (written[midi - 1].step + written[midi + 1].step) / 2));
    const base = BOTTOM_STEP[clef] + (7 * (course.octave ?? 0)) / 12;
    const stepOf = (midi) => {
        const at = Math.max(0, Math.min(127, Math.floor(midi)));
        return steps[at] + (steps[at + 1] - steps[at]) * (midi - at) - base;
    };
    // Each note as a musician writes it, by the song's chords, moved to the key it's flown in, and the notes beside it in its own line.
    const signs = new Map();
    const moved = (pc) => (pc == null ? null : pc + (course.shift ?? 0));
    const chords = (course.chords ?? []).map((chord) => ({ ...chord, root: moved(chord.root), bass: moved(chord.bass) }));
    for (const line of [course.notes, course.forks ?? []]) {
        const notes = everyNote(line);
        spellNotes(notes.map(({ beat, midi }) => ({ beat, pitch: midi })), key, { chords }).forEach((one, i) => {
            if (!inKey(one)) signs.set(`${notes[i].beat}:${notes[i].midi}`, SIGNS[one.alter + 2]);
        });
    }
    return {
        clef,
        key,
        stepOf,
        signature: signature.letters.map((_, i) => ({ sign: signature.type, step: (signature.type === 'sharp' ? SHARPS : FLATS)[i] - (clef === 'bass' ? 2 : 0) })),
        signOf: ({ beat, midi }) => signs.get(`${beat}:${midi}`) ?? null,
        ledgers(midi) {
            const step = stepOf(midi);
            const list = [];
            for (let s = -2; s >= step - 0.5; s -= 2) list.push(s);
            for (let s = 10; s <= step + 0.5; s += 2) list.push(s);
            return list;
        },
    };
}

/**
 * Where home is on the staff (Hillel, 2026-12-23: "show the 1 and 8 more prominently and lightly show the 5", "there may be a lower 5 as well
 * depending on song"): the key's own note and the fifth over it, wherever the tune goes, `degree` 1, 5, or 8 for the same 1 an octave up. A place
 * on the staff, never a pitch, so it's right in any key, clef and octave. A minor or modal song's 1 is its own ("Em": E).
 */
export function homesOf(course, staff = staffOf(course)) {
    const { pc } = tonicOf(staff.key);
    const steps = everyNote(course.notes).map((note) => staff.stepOf(note.midi));
    const [least, most] = [Math.min(...steps), Math.max(...steps)];
    const homes = [];
    let first = true;
    // A course may be sung an octave or two from where it's written, and in steps an octave is always seven.
    for (let midi = pc; midi < 128; midi += 12) for (const [at, fifth] of [[midi, false], [midi + 7, true]]) {
        const step = staff.stepOf(at);
        if (at > 127 || step < least - 0.01 || step > most + 0.01) continue;
        homes.push({ step: Math.round(step), degree: fifth ? 5 : first ? 1 : 8 });
        if (!fifth) first = false;
    }
    return homes;
}
