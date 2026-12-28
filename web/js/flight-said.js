// What a flight says to a screen reader as it goes (docs/design-rules.md, "Told in words, for who can't see it"): in a rest long enough for it, how many of the rings since it last
// spoke were caught. Never over a note, the mic being open; with no such rest nothing is said until the end card's own numbers. Pure: beats and rings in, numbers out.
// On a speaker the way to the note waits for a rest too: the mic hears what's said, and takes it for them or loses them under it (measured: up to one ring in seven of a flat singer's).

const ROOM = 1.5; // s of rest it takes to say "5 of 6 rings" and be done before the next word. Most songs only take a breath between lines (half a second): there it waits for a longer rest
const WORD = 0.55; // s left before the next note for the way to be said and over: 0.4 of a word, and a moment for the reader to begin it
export const WORD_SECONDS = 0.8; // from the moment it's asked for until the word is over, as a rule; longer would miss them coming in
const LEANT = 0.3; // s of a line the way back was one and the same, for it to be worth a word,
const PLAINLY = 2; // and so many times as long as the other way: one that's both too high and too low is told nothing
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

/** Which way they'd have to go, over a line: `hear(way, dt)` each frame, `way` flight-sign.js's; then `way`, 'higher', 'lower' or null, until `clear()`. */
export function leaning() {
    let on = { higher: 0, lower: 0 };
    return {
        hear(way, dt) {
            if (way) on[way] += dt;
        },
        get way() {
            const [most, least] = on.higher > on.lower ? ['higher', 'lower'] : ['lower', 'higher'];
            return on[most] >= LEANT && on[most] >= PLAINLY * on[least] ? most : null;
        },
        clear() {
            on = { higher: 0, lower: 0 };
        },
    };
}

/** On a speaker, the rests after a line: from the end of its last note until the next one. */
const restsBetween = ({ phrases, notes }) => phrases.slice(0, -1).flatMap(([from, to]) => {
    const last = notes.findLast((note) => note.beat >= from - 0.01 && note.beat < to - 0.01);
    const next = notes.find((note) => note.beat >= to - 0.01);
    return last && next ? [{ at: last.beat + last.length, until: next.beat }] : [];
});

/**
 * `tell(beat, rings)` on each frame, `rings` a letter for each as the page has them ('a' still ahead, 'm' missed): `{ caught, of }` once in each such rest, null when there's nothing more to say, undefined for no change.
 * On a speaker also `{ lean, voiced }`, a `leaning()` of the line and whether they're heard: `{ way, until }` then comes first, `until` the next note's beat, once they've let the line's last note go, and that rest has nothing else.
 */
export function linesTold(course) {
    const rests = restsToSpeakIn(course);
    const breaths = restsBetween(course);
    let [from, was, now] = [0, -Infinity, null];
    let line = null; // the breath before the line they're in
    let told = null; // the breath the way was said in
    return {
        tell(beat, rings, { lean = null, voiced = false } = {}) {
            if (beat < was - 0.01) { // gone back to the start of a line: its rings are there to be sung again
                const again = course.notes.findIndex((note) => note.beat >= beat - 0.01);
                from = Math.min(from, again < 0 ? 0 : again);
                now = told = null;
                lean?.clear();
            }
            was = beat;
            if (lean) {
                const begun = breaths.findLast(({ until }) => beat >= until) ?? null;
                if (begun !== line) {
                    line = begun;
                    lean.clear();
                    if (told) {
                        told = null;
                        return null;
                    }
                }
                const breath = breaths.find(({ at, until }) => beat >= at && beat < until);
                if (breath && breath === told) return undefined;
                if (breath && lean.way && (breath.until - beat) * course.secondsPerBeat >= WORD) {
                    if (voiced) return undefined;
                    told = breath;
                    return { way: lean.way, until: breath.until };
                }
            }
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
