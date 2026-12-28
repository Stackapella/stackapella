// Somebody the mic doesn't hear is told after one line, not after the whole song (docs/design-rules.md, "Told soon, and once"): the flight then stands still, as a pause does
// (views/kite.js), with the mic's name and what to look at. Pure: beats and whether there was a voice in, the line out.

const A_VOICE = 0.5; // seconds sung while a note was due that are somebody, though no ring was caught
/** Whether somebody has been heard in this flight, by its rules' `state`: from then on nothing says that nobody was. */
export const wasHeard = ({ rings = [], forks = [], sung = 0 }) => sung >= A_VOICE || [...rings, ...forks].some((ring) => ring.state === 'through');

/**
 * What a silence is, a whole line's or a whole wait's (`waited`, flight-waits.js): 'unheard', once in a flight and only before anybody was `heard`; 'pause', an ordinary one, for a singer who has stopped; or null, and the
 * song goes on. `again`: it's where they went on from after such a pause, waited for once more: then they're only listening, and it doesn't stop them a second time.
 */
export const whenSilent = ({ heard, asked, waited, again = false }) => (heard ? (waited && !again ? 'pause' : null) : asked ? null : 'unheard');

const LEAST = 4; // rings: a shorter line may be sung past, or only listened to
const EARLY = 0.5; // beats before its first note a voice already counts, and by which it's still the whole line that was listened to
const BEFORE = 0.1; // beats before the end of its last note: it's still that line then, so going on begins it again

/** The lines long enough to tell by, `[from, to]` in beats: never the last, the end card says it then. */
export const linesToTellBy = ({ phrases, notes }) => phrases.slice(0, -1).flatMap(([from, to]) => {
    const line = notes.filter((note) => note.beat >= from - 0.01 && note.beat < to - 0.01);
    return line.length < LEAST ? [] : [[line[0].beat, line.at(-1).beat + line.at(-1).length - BEFORE]];
});

/** `hear(beat, voiced)` for each moment listened to: once in a flight, as a whole line ends in which there was no voice at all, the beat its first note is on; else null. */
export function linesUnheard(course) {
    const lines = linesToTellBy(course);
    let [now, voice, told] = [null, false, false];
    return {
        hear(beat, voiced) {
            if (told) return null;
            if (now && (beat >= now[1] || beat < now[0] - EARLY)) {
                const [from, to] = now;
                told = beat >= to && !voice;
                now = null;
                if (told) return from;
            }
            const line = lines.find(([from]) => Math.abs(beat - from) <= EARLY);
            if (line && line !== now) [now, voice] = [line, false];
            voice ||= voiced;
            return null;
        },
    };
}
