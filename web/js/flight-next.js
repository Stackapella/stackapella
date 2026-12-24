// What a singer is shown of the tune in Fly the Song: the note to sing now, the next, and at most one after
// (docs/kite-game-plan.md, "Now, next and one after"; Hillel, 2026-12-22: "we should show the current next and maybe one
// after but not more"). One rule for the rings and the notes on the staff, so the same notes are on both, in the same
// order of strength. Pure: no page, no picture, no clock.
//
//   const next = nowNext(course)          the same one each time it's asked for a course
//   next.shownFrom[i]                     the beat note `i` comes into the picture on: always as another note begins
//   next.at(beat)                         [{ index, place }], by the song alone: `place` 0 the one to sing (sounding, or the first after a
//                                         breath), 1 the next, 2 the one after
//   next.toSing(state, beat)              those of them not caught or missed: [{ index, place, wait, rank }], `wait` seconds to its
//                                         beat, `rank` how strongly to show it, 0 the one to sing to 2 the faintest

export const QUICK = 1.2; // seconds: a note this close behind another, and
export const LEAP = 4; // semitones or more from it, is shown a note sooner, so a leap in a quick place is seen coming
export const READY = 0.7; // seconds before its beat, once the one before it is caught, the next grows into the one to sing

const smooth = (x) => x * x * (3 - 2 * x);
const made = new WeakMap();

/**
 * When each note comes into the picture. Fixed by the song and never by what's caught, so the count can't flicker. In a slow place the
 * next is enough: it has seconds to be seen in. So it is where the one after is no leap: its ring would only lie over the next one's.
 */
export function shownFrom({ notes, secondsPerBeat }, { quick = QUICK, leap = LEAP } = {}) {
    return notes.map((note, i) => {
        const before = notes[i - 1];
        const sooner = before && (note.beat - before.beat) * secondsPerBeat < quick && Math.abs(note.midi - before.midi) >= leap;
        return notes[i - (sooner ? 2 : 1)]?.beat ?? -Infinity;
    });
}

export function nowNext(course) {
    if (made.has(course)) return made.get(course);
    const { notes, secondsPerBeat, only = [0, course.notes.length] } = course; // one line alone (flight-again.js): its notes, as if there were no others
    const from = shownFrom(course).map((beat, i) => (i === only[0] ? -Infinity : beat));
    const next = {
        shownFrom: from,
        at(beat) {
            const list = [];
            const first = notes.findIndex((note, i) => i >= only[0] && beat < note.beat + note.length);
            if (first < 0) return list;
            for (let i = first; i < only[1] && i < first + 3 && beat >= from[i]; i++) list.push({ index: i, place: i - first });
            return list;
        },
        toSing(state, beat) {
            // Gone on with (flight-pause.js): in the count, already the line it goes on from, `state.from`, never the end of the one before.
            const list = next.at(Math.max(beat, state.from ?? beat)).filter(({ index }) => state.rings[index].state === 'ahead');
            const caught = list[0]?.place > 0; // till it is, nothing else may look like the one to sing
            return list.map(({ index, place }) => {
                const wait = Math.max(0, notes[index].beat - beat) * secondsPerBeat;
                return { index, place, wait, rank: place === 1 && caught ? 1 - smooth(Math.max(0, 1 - wait / READY)) : place };
            });
        },
    };
    made.set(course, next);
    return next;
}

/** A look given for each whole rank, `[now, next, after]`, at a rank between. */
export const byRank = (looks, rank) => {
    const k = Math.min(looks.length - 2, Math.floor(rank));
    return looks[k] + (looks[k + 1] - looks[k]) * (rank - k);
};
