// A few seconds of both voices, their own flight's and the part they're offered to add, before they sing it: what they'd be making (docs/kite-game-plan.md). Always two real voices:
// their own recording with a real singer's of that part (flight-harmony.js), or with itself where the song's a round (flight-round.js). Which seconds, here; the view plays them. Pure.

const [LEAST, MOST] = [3, 5]; // seconds
const LEAD = 0.15; // before the first note
const NEARLY = 0.1; // as good as the best: the earliest of those

/**
 * Where in the song to play from and until, in seconds: from a line's start to a note's end three to five seconds on, where the two most sing different notes at once, and most rings
 * were caught (`caught(beat)`, the ring there). `first` and `second` are the two parts' notes, `phrases` the song's lines, `ends` the last beat that both can be heard to. Null when there's no such place.
 */
export function tasteOf({ first, second, phrases, secondsPerBeat, caught = () => true, ends = Infinity }) {
    const at = (notes, beat) => notes.find((note) => Number.isFinite(note.pitch) && beat >= note.beat && beat < note.beat + note.length);
    const places = phrases.map(([a]) => {
        const from = first.find((note) => note.beat >= a - 0.01)?.beat;
        const until = first.map((note) => note.beat + note.length).findLast((end) => end <= ends && (end - from) * secondsPerBeat <= MOST);
        if (from === undefined || !until || (until - from) * secondsPerBeat < LEAST) return null;
        let [both, all] = [0, 0];
        for (let beat = from + 0.05; beat < until; beat += 0.1) {
            const [mine, theirs] = [at(first, beat), at(second, beat)];
            all++;
            if (mine && theirs && (mine.pitch - theirs.pitch) % 12 !== 0 && caught(mine.beat)) both++;
        }
        return { from, until, share: both / all };
    }).filter((place) => place?.share > 0);
    const most = Math.max(...places.map(({ share }) => share));
    const best = places.find(({ share }) => share >= most - NEARLY);
    return best ? { from: best.from * secondsPerBeat - LEAD, until: best.until * secondsPerBeat } : null;
}
