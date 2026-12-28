// What a ring caught rings (docs/kite-game-plan.md): one soft stroke of the winning sound's own bar, a tone of the chord that's played just then, high over the tune. It goes by
// what really sounds, the piano's own notes in the singer's own time (`sounds`, flight-music.js): never a half step from any of them, nor from the voice, never the pitch being
// sung or the next, so a mic can't take it for the singer. Where another part of the song (`course.second`, the alto under a tune) comes to a new note
// it's that note, so all the rings together are a music box's second tune. While that part stays, or its note can't be had, it climbs with the rings caught and comes down again,
// and never strikes the same bar twice where there's another. On a speaker there's none while a mic is open: that's the view's to say. Pure, and nothing here changes a score.
//
//   const chimes = chimesOf(course)          a flight's: it counts the rings as they ring
//   chimes.ring(beat, sounds, way)           `[{ midi, after }]`, `after` in seconds; none where nothing would go
//   chimes.right(beat, sounds)               the second note, for a ring sung right on its note; or null

import { chordAt, everyNote, noteAt } from './kite-game.js';

export const CHIME_TOP = 96; // midi, 2093 Hz: a chime over it is a whistle
const ROOM = 23; // half steps it goes about in: two octaves
const CLIMB = 8; // rings from its lowest to its highest
const RINGS = 0.3; // seconds one sounds (flight-bells.js, CHIME_SECONDS)
const DAMPED = [0.15, -0.03]; // seconds a piano's note is still heard once it's let go; and where nothing's left without that, only what's held
const AHEAD = 0.12; // seconds: a chord that comes this soon is the one it's heard in
const APART = 0.075; // seconds between a ring's tones, while a rare moment's there
const FIVE = { major: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10] }; // the home key's five notes: they go with nearly anything in it
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10, 11] };

const mod = (a, b) => ((a % b) + b) % b;
const pc = (midi) => mod(midi, 12);
const half = (a, b) => [1, 11].includes(mod(a - b, 12)); // in any octave

/** The lowest one rings: over the tune, but never so high that there's no room left. */
const lowestOf = (course) => Math.min(course.high + 4, CHIME_TOP - ROOM + 11);
const highestOf = (course) => Math.min(CHIME_TOP, lowestOf(course) + ROOM);
/** The notes of the key the song comes home in, of `kind`. */
function homeOf(course, kind = FIVE) {
    const last = course.chords.at(-1);
    if (!last) return [];
    return kind[String(last.quality).startsWith('min') ? 'minor' : 'major'].map((step) => pc(last.root + course.shift + step));
}

/** Another part of the song (`course.second`, kite-game.js) as the bars play it: an octave or more up, all of it by the same, so its line is its own; what would be a whistle is an octave under that. */
function secondOf(course) {
    const line = course.second ?? [];
    if (!line.length) return [];
    const up = 12 * Math.ceil((lowestOf(course) - Math.min(...line.map(({ midi }) => midi))) / 12);
    return line.map((note) => ({ ...note, midi: note.midi + up - (note.midi + up > highestOf(course) ? 12 : 0) }));
}

/** What sounds where the music isn't there to say: the song's chords, held (the pad under a flight). */
function padOf(course) {
    const { secondsPerBeat: spb } = course;
    const chords = course.chords.map(({ beat }, i) => ({ from: i ? beat * spb : -Infinity, to: (course.chords[i + 1]?.beat ?? Infinity) * spb, tones: chordAt(course, i ? beat : Math.max(0, beat)) }));
    return { chords, notes: chords.flatMap(({ from, to, tones }) => tones.map((pitch) => ({ pitch, from, to }))) };
}

export function chimesOf(course) {
    const { secondsPerBeat: spb } = course;
    const [low, top] = [lowestOf(course), highestOf(course)];
    const sung = everyNote(course.notes);
    const besides = (course.beside ?? []).map(({ midi, beat, length }) => ({ pitch: midi, from: beat * spb, to: (beat + length) * spb }));
    const home = homeOf(course);
    const pad = padOf(course);
    const second = secondOf(course);
    /** Its note at `beat`: the one that sounds, or begins in a moment. */
    const partAt = (beat) => second.findLast((note) => note.beat <= beat + AHEAD / spb && note.beat + note.length > beat)?.midi ?? null;
    let caught = 0;
    let rung = []; // the last two

    /** The tones that go with what sounds from `beat` for `long` seconds: the chord's own, then others as they're needed, until there's one that will do (`fits`). */
    function tonesAt(beat, sounds, fits, long = RINGS, only = null) {
        const at = beat * spb;
        const all = sounds?.some(({ chords }) => chords?.length) ? sounds : [...(sounds ?? []), pad];
        const { chords } = all.find((one) => one.chords?.length) ?? pad;
        const chord = (chords.findLast(({ from }) => from <= at + AHEAD) ?? chords[0])?.tones ?? [];
        const near = noteAt(course, beat);
        const never = new Set(everyNote([course.notes[near], course.notes[near + 1]].filter(Boolean)).map(({ midi }) => pc(midi)));
        const voice = sung.filter((note) => note.beat * spb < at + long && (note.beat + note.length) * spb > at).map(({ midi }) => midi);
        const played = [...all.flatMap(({ notes }) => notes), ...besides];
        const heard = (still) => played.filter(({ from, to }) => from < at + long && to > at - still).map(({ pitch }) => pitch);
        const bars = Array.from({ length: top - low + 1 }, (_, i) => low + i).filter((midi) => !never.has(pc(midi)));
        const clear = (tones, against) => bars.filter((midi) => tones.includes(pc(midi)) && !against.some((pitch) => half(pitch, midi)));
        const [damped, held] = DAMPED.map(heard);
        if (only !== null) return !chord.length ? [] : clear([pc(only)], [...held, ...voice]).filter((midi) => midi === only);
        const could = [];
        for (const [tones, against] of [[chord, [...damped, ...voice]], [chord, [...held, ...voice]], [home, [...held, ...voice]], [[...chord, ...home, ...held.map(pc)], held]]) {
            could.push(...clear(tones, against).filter((midi) => !could.includes(midi)));
            if (could.some(fits)) break;
        }
        return could.sort((a, b) => a - b);
    }
    /** The nearest to where the climb has come that hasn't just rung. */
    function next(could, soon) {
        const way = mod(caught, 2 * CLIMB);
        const wanted = low + 2 + ((top - low - 2) * Math.min(way, 2 * CLIMB - way)) / CLIMB;
        const far = (midi) => Math.abs(midi - wanted) + (midi === rung.at(-1) ? 99 : midi === soon ? 20 : midi === rung.at(-2) ? 6 : 0);
        return could.reduce((best, midi) => (far(midi) < far(best) ? midi : best));
    }

    return {
        ring(beat, sounds = null, way = 0) {
            const long = RINGS + (way ? 2 * APART : 0);
            const part = partAt(beat);
            // The other part's own note where it has come to a new one; while it stays, or can't be had, another that goes with it, and not the one it comes to next.
            const its = part !== null && part !== rung.at(-1) && tonesAt(beat, sounds, () => false, long, part).includes(part);
            const soon = partAt(course.notes[noteAt(course, beat) + 1]?.beat ?? Infinity);
            const could = its && !way ? [] : tonesAt(beat, sounds, (midi) => midi !== rung.at(-1) && midi !== soon, long);
            if (!its && !could.length) return [];
            const usual = its ? part : next(could, soon);
            caught++;
            rung = [...rung.slice(-1), usual];
            if (!way) return [{ midi: usual, after: 0 }];
            // Up to three with a rare moment there (flight-moment-sounds.js), this one among them: up from it, or from under it where that would be too high.
            const few = [usual];
            for (const step of [1, -1]) for (let midi = usual + step; few.length < 3 && midi >= low && midi <= top; midi += step) if (could.includes(midi) && !few.some((one) => half(one, midi))) few.push(midi);
            return few.sort((a, b) => (a - b) * way).map((midi, i) => ({ midi, after: i * APART }));
        },
        right(beat, sounds = null) {
            const first = rung.at(-1);
            if (first === undefined) return null;
            const fits = (midi) => midi !== first && Math.abs(midi - first) <= 12 && !half(midi, first);
            const could = tonesAt(beat, sounds, fits).filter(fits);
            return could.find((midi) => midi > first) ?? could.at(-1) ?? null;
        },
    };
}

/** The bars the rings of this flight are struck on, near enough all of them, to have them made before they're wanted (flight-victory.js, bellsFor): its chords' tones, and its key's, which the piano may play where the song has one chord. */
export function everyChime(course) {
    const tones = new Set([...course.chords.flatMap(({ beat }) => chordAt(course, beat)), ...homeOf(course, SCALE)]);
    const low = lowestOf(course);
    return Array.from({ length: highestOf(course) - low + 1 }, (_, i) => low + i).filter((midi) => tones.has(pc(midi)));
}
