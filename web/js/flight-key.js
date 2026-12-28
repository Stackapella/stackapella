// The song comes to a singer who has lost its key (docs/kite-game-plan.md, "The key follows a singer who has lost it"). On a speaker nothing sounds while they sing, so one who slips to another
// key has nothing to find the first by: they sing the tune right, and catch nothing. After such a line the song moves to their key, in the rest before the next, never while a word is sung.
// Worked out from the voice alone, at the rules' own steps, so a flight kept or shared makes the same move again. Pure: no page, no clock, no sound.
//
//   const follows = follower(course, notes)     in a flight's state (kite-game.js), from version BY_KEY on
//   follows.glides(state, beat)                 each step, before the voice is heard: `state.key`, what's added to the voice, on its way in the rest
//   follows.hears(state, beat)                  each step, after it: whether the line just sung was in another key
//   state.moves                                 [{ from, to, by, since }], beats and whole semitones, `since` the beat they're known to have been there from
//   inKey(course, by)                           the course as it's written `by` semitones away: for the staff, and what's heard after
//   asSung(template, course, moves)             { template, course } for the piano, every line in the key it was sung in

import { stillWide } from './flight-reach.js';
import { transposeKey } from './staff-layout.js';

export const BY_KEY = 4; // the rules' version it's flown by

const NOTES = 6; // of a line that were heard, at the least: a few say too little, and a beginner's may lean one way by chance
const OFF = 2.5; // semitones from the key it's in: nearer, a wide ring is still caught (flight-reach.js), and a beginner may only be out of tune
const SHARE = 0.7; // of those notes that are off by the same,
const SAME = 0.75; // as near as this
const SPAN = 3; // semitones the line itself goes up and down, or it doesn't say which tune it is
const SHAPE = 0.6; // how much of that way up and down the voice went, and no more than that much over
const HARDLY = 0.34; // the share of a line's rings that may have been caught
const HEARD = [0.35, 0.95]; // of a note: past its start, before the next
const FEW = 3; // steps
const QUIET = 6; // steps, a tenth of a second, without a voice before it begins
const [GLIDE, LEAST] = [0.9, 0.3]; // seconds it takes, and the shortest it may
const BEFORE = 0.05; // seconds before the next word that it's there

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const wander = (list) => {
    const mean = list.reduce((sum, x) => sum + x, 0) / list.length;
    return Math.sqrt(list.reduce((sum, x) => sum + (x - mean) ** 2, 0) / list.length);
};
const smooth = (u) => u * u * (3 - 2 * u);

/** Whether a flight is one the key follows: `on`, the fly_key switch (fly-song.js, flyKeyOn), `alone` with nobody else's voice in it. */
export const mayFollow = ({ speaker, open, alone = true, on = false }) => on && !!speaker && alone && stillWide(open);

/** How far off, whole semitones, a line was sung: `sung`, `[{ midi, off }]`, its notes and how far from each the voice was. 0 when it wasn't the tune in another key. */
export function keyOf(sung) {
    if (sung.length < NOTES) return 0;
    const off = middle(sung.map((note) => note.off));
    if (Math.abs(off) < OFF || sung.filter((note) => Math.abs(note.off - off) <= SAME).length < SHARE * sung.length) return 0;
    const written = sung.map(({ midi }) => midi);
    if (Math.max(...written) - Math.min(...written) < SPAN) return 0;
    const [goes, went] = [wander(written), wander(sung.map((note) => note.midi + note.off))];
    return went >= SHAPE * goes && went <= goes / SHAPE ? Math.round(off) : 0;
}

/** `notes`: every note of the course one by one. `course.moves`: the moves of a flight this one is sung with, taken as they come in place of its own. */
export function follower(course, notes) {
    const { secondsPerBeat: spb, moves: given = null } = course;
    const ends = (note) => note.beat + note.length;
    const lines = course.phrases.flatMap(([from, to]) => {
        const inside = notes.flatMap(({ beat }, i) => (beat >= from - 0.01 && beat < to - 0.01 ? [i] : []));
        return inside.length ? [{ from: notes[inside[0]].beat, first: inside[0], last: inside.at(-1), over: Math.max(...inside.map((i) => ends(notes[i]))) }] : [];
    });
    const heard = notes.map(() => []);
    let line = 0; // the one being sung, or just over
    let quiet = 0; // steps since a voice was last heard
    let verdict = null; // how far off the line just over was
    let glide = null; // the move on its way, and what the key was before it
    let next = 0; // of those given

    const begin = (state, move) => {
        glide = { ...move, was: state.key };
        state.moves.push(move);
    };
    /** What the line said, once it's over: `{ by, since }`, `since` the beat they're known to have been there from. A line too short to say is taken with the ones before it, back to the last move. */
    function judged(state) {
        const moved = state.moves.at(-1)?.to ?? -Infinity;
        const sung = ({ first, last }) => notes.slice(first, last + 1).flatMap(({ midi }, i) => (heard[first + i].length > FEW ? [{ midi, off: middle(heard[first + i]) }] : []));
        let start = line;
        let all = sung(lines[line]);
        while (all.length < NOTES && start > 0 && lines[start - 1].from >= moved - 0.01) all = [...sung(lines[(start -= 1)]), ...all];
        const rings = course.notes.flatMap(({ beat }, i) => (beat >= lines[start].from - 0.01 && beat < lines[line].over - 0.01 ? [state.rings[i]] : []));
        const by = rings.filter((ring) => ring.state === 'through').length > HARDLY * rings.length ? 0 : keyOf(all);
        const there = (one) => sung(one).every(({ off }) => Math.abs(off - by) <= SAME + 0.5);
        while (by && start < line && !there(lines[start])) start += 1;
        return { by, since: lines[start].from };
    }
    return {
        /** Whether what a line said is about to be known, or the song is on its way for it: nobody's told to sing higher just then. */
        decides: (beat) => !!glide || (!given && !!lines[line + 1] && verdict === null && beat >= lines[line].over && (lines[line + 1].from - beat) * spb > LEAST),
        glides(state, beat) {
            if (given && !glide && given[next] && beat >= given[next].from) begin(state, given[next++]);
            if (!glide) return;
            const by = -glide.by * smooth(Math.min(1, Math.max(0, (beat - glide.from) / (glide.to - glide.from))));
            const moved = glide.was + by - state.key;
            state.key += moved;
            state.y += moved; // the wind has the plane: it's where that voice is, when the next word comes
            if (beat >= glide.to) glide = null;
        },
        hears(state, beat) {
            if (given) return;
            quiet = state.heard === null ? quiet + 1 : 0;
            while (lines[line + 1] && beat >= lines[line + 1].from) [line, verdict] = [line + 1, null];
            const i = notes.findLastIndex((note) => note.beat <= beat);
            const at = i < 0 ? 0 : (beat - notes[i].beat) / notes[i].length;
            if (state.heard !== null && !glide && state.lane <= 0.5 && at > HEARD[0] && at < HEARD[1]) heard[i].push(state.heard - notes[i].midi);
            const coming = lines[line + 1];
            if (!coming || glide || beat < lines[line].over || quiet < QUIET) return;
            const to = Math.min(coming.from - BEFORE / spb, beat + GLIDE / spb);
            if ((to - beat) * spb < LEAST) return;
            verdict ??= judged(state);
            if (verdict.by) begin(state, { from: beat, to, ...verdict });
            verdict = { by: 0 }; // once a rest
        },
    };
}

const moved = (by) => (note) => ({ ...note, midi: note.midi + by, ...(note.slide ? { slide: note.slide.map(moved(by)) } : {}), ...(note.sung ? { sung: note.sung.map(moved(by)) } : {}) });
const kept = new WeakMap();

/** The course as it's written `by` semitones away: the same places and rings, in another key. The clef stays the one it began with. */
export function inKey(course, by) {
    if (!by) return course;
    let had = kept.get(course);
    if (had?.notes !== course.notes) kept.set(course, (had = { notes: course.notes, all: new Map() })); // at lift-off it's given the singer's own key's
    const { all } = had;
    if (!all.has(by)) all.set(by, {
        ...course, notes: course.notes.map(moved(by)), forks: course.forks.map(moved(by)), ...(course.beside ? { beside: course.beside.map(moved(by)) } : {}), ...(course.second ? { second: course.second.map(moved(by)) } : {}),
        shift: course.shift + by, key: transposeKey(course.key, by), low: course.low + by, high: course.high + by, moves: null, clefIn: course,
    });
    return all.get(by);
}

/** The course in the key a flight came to in the end: what its bells ring in, once it's over. */
export const landedIn = (course, moves) => inKey(course, keyAt(moves, Infinity));

/** The semitones a flight's key has moved by `beat`, by where they were `sung` from, or by when it was moved for them. */
export const keyAt = (moves, beat, sung = false) => moves.reduce((sum, move) => sum + (beat >= (sung ? move.since : move.to) - 0.01 ? move.by : 0), 0);

/** The song as it was sung, for the piano to play after: `course` in the key most of it was in, and `template` with every other line moved to its own, chords and all. */
export function asSung(template, course, moves) {
    if (!moves?.length) return { template, course };
    const turns = [0, ...moves.map((move) => move.since)].map((from, i, all) => ({ from: i ? from : -Infinity, by: keyAt(moves, from, true), beats: (all[i + 1] ?? course.beats) - from }));
    const long = new Map();
    for (const { by, beats } of turns) long.set(by, (long.get(by) ?? 0) + beats);
    const [base] = [...long].reduce((most, one) => (one[1] > most[1] ? one : most));
    const by = (beat) => keyAt(moves, beat, true) - base;
    const chordsIn = (chords) => {
        const all = [...chords].sort((a, b) => a.beat - b.beat);
        // A chord still sounding where the key moves is begun again there, in the new one.
        for (const { since } of moves) {
            const last = all.findLast(({ beat }) => beat < since - 0.01);
            if (last && !all.some(({ beat }) => Math.abs(beat - since) <= 0.01)) all.splice(all.indexOf(last) + 1, 0, { ...last, beat: since });
        }
        const pc = (n) => (n == null ? n : ((n % 12) + 12) % 12);
        return all.map((chord) => ({ ...chord, root: pc(chord.root + by(chord.beat)), ...(chord.bass == null ? {} : { bass: pc(chord.bass + by(chord.beat)) }) }));
    };
    return {
        course: inKey(course, base),
        template: {
            ...template,
            parts: template.parts.map((part) => (part.guide?.notes ? { ...part, guide: { ...part.guide, notes: part.guide.notes.map((note) => (Number.isFinite(note.pitch) ? { ...note, pitch: note.pitch + by(note.beat) } : note)) } } : part)),
            ...(template.chords ? { chords: chordsIn(template.chords) } : {}),
            ...(template.playChords ? { playChords: chordsIn(template.playChords) } : {}),
        },
    };
}
