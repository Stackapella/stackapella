// What a flight says to a screen reader as it goes (docs/design-rules.md, "Told in words, for who can't see it"): in a rest long enough for it, how many of the rings since it last
// spoke were caught. Never over a note, the mic being open; with no such rest nothing is said until the end card's own numbers. Pure: beats and rings in, numbers out.

const ROOM = 1.5; // s of rest it takes to say "5 of 6 rings" and be done before the next word. Most songs only take a breath between lines (half a second): there it waits for a longer rest
const SETTLED = 0.12; // s after a line's last note its ring is decided

/** The rests worth speaking in: from which beat, until which, and how many rings are behind by then. Never the end: the card says that. */
export function restsToSpeakIn({ phrases, notes, secondsPerBeat }) {
    return phrases.slice(0, -1).flatMap(([from, to]) => {
        const last = notes.findLastIndex((note) => note.beat >= from - 0.01 && note.beat < to - 0.01);
        const next = notes[last + 1];
        if (last < 0 || !next) return [];
        const at = notes[last].beat + notes[last].length + SETTLED / secondsPerBeat;
        return (next.beat - at) * secondsPerBeat >= ROOM ? [{ at, by: next.beat - (ROOM - 0.2) / secondsPerBeat, until: next.beat, rings: last + 1 }] : [];
    });
}

/** `tell(beat, rings)` on each frame, `rings` a letter for each as the page has them ('a' still ahead, 'm' missed): `{ caught, of }` once in each such rest, null when there's nothing more to say, undefined for no change. */
export function linesTold(course) {
    const rests = restsToSpeakIn(course);
    let [from, was, now] = [0, -Infinity, null];
    return {
        tell(beat, rings) {
            if (beat < was - 0.01) { // gone back to the start of a line: its rings are there to be sung again
                const again = course.notes.findIndex((note) => note.beat >= beat - 0.01);
                from = Math.min(from, again < 0 ? 0 : again);
                now = null;
            }
            was = beat;
            const rest = rests.find(({ at, until }) => beat >= at && beat < until) ?? null;
            if (!rest) {
                if (!now) return undefined;
                now = null;
                return null;
            }
            if (rest === now || beat > rest.by || rest.rings <= from) return undefined;
            now = rest;
            const flown = [...rings].slice(from, rest.rings);
            from = rest.rings;
            return { caught: flown.filter((ring) => ring !== 'a' && ring !== 'm').length, of: flown.length };
        },
    };
}
