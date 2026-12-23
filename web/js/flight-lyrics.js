// The words of a flight in Fly the Song, and how they look at a beat (docs/kite-game-plan.md, "The words"; Hillel, 2026-12-22: "make it
// clear what word should be sung now and which words are coming up", and of three ideas, "go with paint fills the word"). One rule for the
// card on a page (flight-words.js) and the one in a film, so they can't drift apart. Pure: no page, no clock; `wide(text, size)`
// measures.
//
//   const sheet = lyricSheet(course, { wide, width, ...PAGE })    its rows, laid out, and the card's one size
//   const look = lyricLook(sheet, beat)                           what's drawn at a beat, or null: no words yet, or no more
//
// Two rows, always: the one being sung and the one after it. The words stand still. Paint runs along the word being sung, as far as it has
// got, with a darker line along its foot; a word waited for, in the count-in or a breath, only has its place washed in.

const ENDS = /[,.;:!?\u2026][\u201d\u2019"')]*$/;
const STOPS = /[.;:!?\u2026][\u201d\u2019"')]*$/;
const REST = 0.25; // beats between two words that make a breath, where a row may break
const COMES = 0.3; // seconds for a row to come up: in place on its first word's beat, or as soon as the last one is over when there's a breath
const DRIES = 0.3; // and for a sung word's paint to go
const WAITED = 0.4; // seconds of rest worth washing in the next word's place for
const PAD = 4.5; // px of paint either side of a word, at a phone's size
const GAP = 0.29; // between two words at least, to the letters' size: a word's paint keeps clear of the comma before it, and no word moves for it
const PAINT = 1.24; // the paint's height, to the letters' size

/** Sizes, px: `big` the row sung at its largest and `least` at its smallest, for a whole phrase to fit on it; `small` the row after it; `pad` over and under them. */
export const PAGE = { big: 26, least: 20, small: 19, pad: 7 };
export const LOW = { big: 20, least: 18, small: 15, pad: 4 }; // a phone on its side
export const FILM = { big: 68, least: 54, small: 50, pad: 20 };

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

/**
 * A phrase on one row where it fits, else on as few as it takes, as even as they come: broken at a comma or a breath before anywhere else, never
 * after a little word that belongs to the next, and never leaving a word or two alone while there's another way. `cost`: how much was given up.
 */
function broken(words, long) {
    const best = [{ cost: 0, from: 0, lost: 0 }];
    for (let to = 1; to <= words.length; to++) {
        best[to] = { cost: Infinity, from: to - 1 };
        for (let from = to - 1; from >= 0; from--) {
            const part = long(words.slice(from, to));
            if (part > 1 && from < to - 1) break;
            const [last, next] = [words[to - 1], words[to]];
            const natural = !next || ENDS.test(last.text) || next.beat - last.end >= REST;
            const torn = natural ? 0 : last.text.length <= 3 ? 2.3 : 1.2;
            const count = to - from;
            const alone = count === words.length || count > 2 ? 0 : count === 1 ? 2 : natural ? 0.5 : 1.5;
            const lost = 1 + torn + alone;
            const cost = best[from].cost + lost + (1 - Math.min(1, part)) ** 2;
            if (cost < best[to].cost) best[to] = { cost, from, lost: best[from].lost + lost };
        }
    }
    const rows = [];
    for (let to = words.length; to > 0; to = best[to].from) rows.unshift(words.slice(best[to].from, to));
    return { rows, cost: best[words.length].lost };
}

/**
 * The song's rows, `width` px at most, and the one size its card keeps: the largest that breaks the words best, the most phrases whole and the
 * fewest torn. Each word has its place, `x` from the row's middle and `w` wide, at the one weight they keep, so none moves when it's sung; `paint` is its paint's.
 */
export function lyricSheet(course, { wide, width, big = PAGE.big, least = PAGE.least, small = PAGE.small, pad = PAGE.pad, still = false }) {
    const phrases = phrasesOf(course);
    const at = (size) => {
        const space = Math.max(wide(' ', size), size * GAP);
        const long = (words) => words.reduce((sum, { text }) => sum + wide(text, size), space * (words.length - 1)) / width;
        const set = phrases.map((words) => broken(words, long));
        return { size, space, long, rows: set.flatMap(({ rows }) => rows), cost: set.reduce((sum, { cost }) => sum + cost, 0) };
    };
    let chosen = at(big);
    for (let step = 1; chosen.cost > phrases.length && step <= 6; step++) {
        const next = at(big + ((least - big) * step) / 6);
        if (next.cost < chosen.cost - 1e-6) chosen = next;
    }
    // Words sung joined ("No-tre u-ni-que es-pé-ran-ce,") are one, and can't be broken: one longer than the card is set smaller, never over its edge.
    const over = Math.max(0, ...chosen.rows.map(chosen.long));
    if (over > 1) chosen = at((chosen.size / over) * 0.99);
    const { size, space, long } = chosen;
    const rows = chosen.rows.map((words) => {
        const total = long(words) * width;
        let x = -total / 2;
        const laid = words.map((word) => {
            const w = wide(word.text, size);
            let said = word.begun;
            const from = said ? wide(said, size) : 0;
            const pad = (PAD * size) / 26;
            const left = said ? 0 : pad; // its paint begins where its singing does, clear of what isn't sung
            const syllables = word.syllables.map((syllable) => {
                said += syllable.text;
                return { ...syllable, to: wide(said, size) };
            });
            const place = { ...word, x, w, syllables, paint: { x: x + from - left, w: w - from + left + pad } };
            x += w + space;
            return place;
        });
        return { words: laid, wide: total, beat: words[0].beat, end: words.at(-1).end };
    });
    rows.forEach((row, i) => {
        const before = rows[i - 1];
        const last = before?.words.at(-1);
        row.comes = last ? Math.min(COMES, (row.beat - last.beat) * course.secondsPerBeat * 0.6) : COMES; // never before the last word has been begun
        row.up = last ? (still ? before.end : Math.min(before.end, row.beat - row.comes / course.secondsPerBeat)) : -Infinity;
    });
    const scale = Math.min(1, small / size);
    const [tall, low] = [size * 1.3, size * scale * 1.3];
    return {
        rows, size, scale, still, secondsPerBeat: course.secondsPerBeat,
        width: Math.max(0, ...rows.map((row) => row.wide)),
        height: Math.round(2 * pad + tall + low),
        lines: [pad + tall / 2, pad + tall + low / 2], // each row's middle, from the card's top
        paint: { height: size * PAINT, foot: Math.max(2.5, size * 0.11), under: size * PAINT * 0.09 }, // the line along its foot, and how far up from its edge
    };
}

const ease = (x) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
};

/**
 * At `beat`: `rows` [{ index, y, scale, alpha, words }], one leaving, the one sung and the next, `words` [{ now, sung }] (`sung` once its paint is
 * nearly dry, so gray is never on wet paint); `row` the index of the one being sung; and `paint` [{ row, word, to, alpha, coming }], `to` how far
 * along it has run, px (the whole of it with reduced motion), `coming` when it's only a place washed in.
 */
export function lyricLook(sheet, beat) {
    const { rows, still, lines, secondsPerBeat, scale } = sheet;
    const since = (from) => (beat - from) * secondsPerBeat;
    const row = rows.findLastIndex(({ up }) => beat >= up);
    if (row < 0 || (row === rows.length - 1 && since(rows[row].end) > DRIES)) return null;
    const up = still ? 1 : ease(since(rows[row].up) / rows[row].comes);
    const [, second] = lines;
    const place = (index) => (index === rows.length - 1 ? sheet.height / 2 : lines[0]); // the last, with none after it, in the middle
    const shown = [];
    const show = (index, y, size, alpha) => {
        if (rows[index] && alpha > 0) shown.push({ index, y, scale: size, alpha, words: rows[index].words.map((word) => ({ now: beat >= word.beat && beat < word.end, sung: since(word.end) >= DRIES * 0.6 })) });
    };
    show(row - 1, lines[0] - (second - lines[0]) * up, 1, 1 - up);
    show(row, second + (place(row) - second) * up, scale + (1 - scale) * up, 1);
    show(row + 1, second + (second - lines[0]) * (1 - up), scale, up);

    const paint = [];
    for (const index of up < 1 ? [row - 1, row] : [row]) rows[index]?.words.forEach((word, i) => {
        if (beat < word.beat) {
            const before = rows[index].words[i - 1] ?? rows[index - 1]?.words.at(-1);
            const rest = before ? before.end : -Infinity;
            if (beat >= rest && (word.beat - rest) * secondsPerBeat >= WAITED && up === 1) paint.push({ row: index, word: i, to: 0, alpha: still || !before ? 1 : ease(since(Math.max(rest, rows[index].up)) / COMES), coming: true });
            return;
        }
        const alpha = still ? Number(beat < word.end) : 1 - ease(since(word.end) / DRIES);
        if (alpha <= 0) return;
        let to = word.paint.w;
        const sounding = word.syllables.findIndex(({ end }) => beat < end);
        if (!still && sounding >= 0) {
            const { beat: from, end } = word.syllables[sounding];
            const start = word.paint.x - word.x;
            const ran = (word.syllables[sounding - 1]?.to ?? start) - start;
            const goal = sounding === word.syllables.length - 1 ? word.paint.w : word.syllables[sounding].to - start;
            to = ran + (goal - ran) * Math.max(0, Math.min(1, (beat - from) / (end - from)));
        }
        paint.push({ row: index, word: i, to, alpha, coming: false });
    });
    return { row, rows: shown, paint };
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
