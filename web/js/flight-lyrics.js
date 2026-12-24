// The words of a flight in Fly the Song (docs/kite-game-plan.md, "The words"): each with its syllables and how long they're held, and which belong together. How they
// look, coming in along the staff, is flight-words.js's. Pure: no page, no clock.
//
//   wordsOf(course)       [{ text, begun, beat, end, syllables }]
//   phrasesOf(course)     the same by phrase
//   strokePath(w, h)      the shape of the brush's stroke a word stands on

const STOPS = /[.;:!?\u2026][\u201d\u2019"')]*$/;
const REST = 0.25; // beats between two words that make a breath

/**
 * The line's words, each with its syllables and how long each is held: a note with no syllable of its own goes on with the one before. One it comes in on the
 * middle of is there whole, `begun` what others sing of it first ("A" of "Amazing"): only read, never painted.
 */
export function wordsOf(course) {
    const words = [];
    let open = false;
    for (const note of course.notes.flatMap((ring) => ring.sung ?? [ring])) {
        const end = note.beat + note.length;
        if (!note.lyric) {
            const held = words.at(-1)?.syllables.at(-1);
            if (held && note.beat - held.end < 0.01) held.end = end;
            continue;
        }
        const syllable = { text: note.lyric.replace(/-$/, ''), beat: note.beat, end };
        if (open) words.at(-1).syllables.push(syllable);
        else words.push({ begun: note.begun ?? '', syllables: [syllable] });
        open = note.lyric.endsWith('-');
    }
    return words.map(({ begun, syllables }) => ({ text: begun + syllables.map(({ text }) => text).join(''), begun, beat: syllables[0].beat, end: syllables.at(-1).end, syllables }));
}

/** The words by phrase. A word or two left over at a phrase's end, after a full stop and sung straight on, belong to the next: "knife: | Did you ever". */
export function phrasesOf(course) {
    const words = wordsOf(course);
    const starts = course.phrases.map(([from]) => from);
    const phrases = starts.map(() => []);
    for (const word of words) phrases[Math.max(0, starts.findLastIndex((from) => word.beat >= from - 0.01))].push(word); // one before the first is the first's
    for (let i = phrases.length - 1; i >= 0; i--) if (!phrases[i].length) phrases.splice(i, 1);
    phrases.forEach((list, i) => {
        const next = phrases[i + 1];
        const over = list.length - 1 - list.findLastIndex((word, j) => j < list.length - 1 && STOPS.test(word.text));
        if (next && over <= 2 && over < list.length && next[0].beat - list.at(-1).end < REST) next.unshift(...list.splice(-over));
    });
    return phrases;
}

/** A stroke of a flat brush, `w` by `h`, as an SVG path: level, its long edges a little uneven, its ends round. */
export function strokePath(w, h, seed = 0) {
    const round = Math.min(w / 2, h * 0.36);
    const n = Math.max(12, Math.ceil(w / (h * 0.09)));
    const give = h * 0.026;
    const wave = (x, side) => give * (Math.sin((x / h) * 5.2 + seed * 7 + side) + Math.sin((x / h) * 2.1 + seed * 3 + side));
    const side = (i, down) => {
        const x = (w * (1 - Math.cos((Math.PI * i) / n))) / 2; // closer together at the ends, which are round
        const end = 1 - Math.min(1, Math.min(x, w - x) / round);
        const reach = (h / 2 - 2 * give) * (0.42 + 0.58 * Math.sqrt(1 - end * end));
        return `${x.toFixed(1)} ${(h / 2 + (down ? 1 : -1) * reach + wave(x, down ? 2 : 0)).toFixed(1)}`;
    };
    const along = Array.from({ length: n + 1 }, (_, i) => i);
    return `M${along.map((i) => side(i, false)).join('L')}L${along.reverse().map((i) => side(i, true)).join('L')}Z`;
}
