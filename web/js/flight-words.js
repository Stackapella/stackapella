// The words of a flight in Fly the Song (Hillel, 2026-12-24: "i like the word scrolling acros from the right as the notes did before", "the words shsould dissapear t the right of the
// plane"): the word is the note. Each is a stroke of the brush on its own line or space of the staff, and all of them go by at one steady speed, from the picture's right edge to the ring:
// none waits, hurries or pops up. A word is read whole or not yet: it comes out of nothing, paper and letters together, once there's room for all of it. Right of the ring there's a place where a word's front is on its beat; from there it's painted violet as it's sung, and dissolves like wet paint before the plane
// could cover it. Where it's held on past its letters a thin violet line follows, used up at that same place just as the note is over: how long to hold. The count comes along the same way.
// On a page `wordsInPicture` (singing, watching again, a shared flight's own page) and on a canvas `flightWords` (its video): the same words. Nothing here keeps time: each frame says its beat.
//
//   const words = flightWords(course, { wide, dpr, still, line })     `wide(text, size)` measures; `line` where it's gone on from (flight-pause.js), null: the start
//   words.ready(view, ms)                                             makes what's still to make of them, for so long; true once all of it is there
//   const shown = words.look(beat, view, { counts })                  what's there at a beat and where: pure
//   words.paint(g, shown)
//
// `view`, CSS px (kite-watercolor.js, `framed`): { width, height, heightOf(midi), xOf(beat), ring }: a pitch's height, where the plane flies and a ring's half; for who reads the staff
// (`written`) also `heads`, where its notes are: those are the notes then, and each has its own syllables small under it, as in printed music. `wing`: how far right the plane is, `hung`: where it hung before it came over (`{ wing, half, y }`, null: nowhere), and `row`, the last of the planes beside it.

import { lineWords } from './flight-again.js';
import { phrasesOf, strokePath } from './flight-lyrics.js';
import { flightFaces, INK, PAPER, SONG, SONG_WEIGHT } from './flight-paper.js';
import { startOf } from './kite-game.js';

const VIOLET = '#5a3ec8'; // what's sung: 6.8 to 1 under the light letters
const TEAL = '#0f8285'; // a harmony's own way, as its ring
const LIGHT = '#fffaf0';
const TALL = 1.34; // a stroke's height, to its letters' size
const [PAD, AIR] = [0.3, 0.3]; // paper at a word's two ends, and what's between a stroke and the next on its line, to the letters' size
const [CLOSE, TOUCH] = [0.12, 0.03]; // and where words come quicker than that: near enough to be read as one stroke with a space between its words
const [LINE, FAINT] = [0.26, 0.55]; // the line for holding: its height to a stroke's, and how strong it is till it's sung
const SHORT = 1; // a line shorter than this, to the letters' size, would read as a dash between two words
const PACES = { narrow: [3.55, 4.8], wide: [4.4, 5.6] }; // px a second, to the letters' size; the second where a song's words need it, all of them alike
const [OFF, RUSH, STEP] = [0.35, 1.22, 1.03]; // a line with a word further off its beat than this, in seconds, goes by faster still (quick words on one note: the Battle Hymn's), so much faster at the most, a step at a time
const CROWDED = 7.5; // letters' sizes there should be at least from where words are gone to the picture's edge
const SIGHT = 2.5; // seconds of the song there are in the picture, from its edge to where words are gone, but for a few of the quickest
const [NEAT, SIGHT_QUICK] = [0.1, 2.1]; // where the smallest letters there are would put a word further off its beat than this, in seconds, the song goes by a little faster, till there's only so much of it in the picture
// All of a song is written in one size, what nine lines in ten have room for. A line that hasn't is this much of it at the least; no letters are under so much of this screen's largest,
// nor under so many px; and what's too long even so begins a little early and ends a little late.
const [SMALLER, SMALLEST, LEAST] = [0.8, 0.6, 17];
const LONGER = [[16, 1], [15, 0.9]]; // where its words are so long that one in ten isn't whole in the picture for so many seconds before it's sung, they may be as small as this
const TIGHT = 0.78; // with other planes beside the singer all of it is this much smaller at the most
const [CLEAR, GAP] = [1.32, 3]; // where the last of a word is gone: as wide as a ring grows as it's flown through, to half of one, and px more
const ZONE = { narrow: 1.8, wide: 2.3 }; // and how far before that they're sung, to the letters' size: about a word, so a short one can be read as its note begins
const HAIRS = 7; // it dissolves in, each at its own place, so there's never an edge
const UNDER = 0.95; // a word under its written note, to a space of the staff
const READS = 0.7; // seconds before its beat all of a word is in the picture, or it's written smaller
const [WRITES, BY] = [0.15, 0.5]; // seconds a word takes to come once its letters all have room; and it has begun to this long before its beat, whatever room there is
const GOES = 0.3; // seconds what's left of one takes to go, once its note is over
const SOFT = 10; // px over which the row's coming into its own place, further along till the plane is there, eases
const [NEAR, SPARE] = [1.3, 0.3]; // half the plane's height and some air, to half its width where it hung; and how far short of where words are gone its wing is once it's there, to half a ring
const SWAYS = 3; // px it sways to a side as it comes
const COMES = 0.5; // seconds the first ones take to come, before the count

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
/** What's above 0 of it, bending there over `soft` px each way. */
const above = (x, soft = SOFT) => (x >= soft ? x : x > -soft ? (x + soft) ** 2 / (4 * soft) : 0);
const ease = (x) => ((k) => k * k * (3 - 2 * k))(clamp(x));
const random = (seed) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
};
const seedOf = (text) => 1 + ([...text].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 5);

/** A tall picture (a phone, a tablet upright, a saved video), or a small one: there's less of the song in sight, so everything is closer together. */
const narrow = ({ width, height }) => width < 700 || width < height;

/** The biggest the letters may be on this screen; `larger` by the reader's own text size, which is `largerNow`. */
const biggest = (view, larger) => (view.height < 500 ? 22 : narrow(view) ? view.width / 17 : clamp(view.width / 27, 34, 60)) * larger;
const largerNow = () => Math.max(1, Math.min(1.4, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1));

/** How far over its note a word may reach on this screen, px, and a little air: the highest note stands this far under whatever is over the picture, so no word goes by behind a button. */
export const overNote = ({ width, height }, larger = largerNow()) => Math.ceil((Math.max(LEAST, biggest({ width, height }, larger)) * TALL) / 2) + 6;

/** The letters' size on this screen, `larger` by the reader's own text size: a stroke stands in its own space of the staff, clear of the next, and is never under 17 px. */
export function sizeFor(view, larger = 1) {
    const step = Math.abs(view.heightOf(72) - view.heightOf(60)) / 7;
    return Math.max(LEAST, Math.min(biggest(view, larger), step * 0.7));
}

/**
 * What's to sing, the count first: `[{ text, beat, end, notes: [{ midi, beat, end }], n }]`. Sung on at one height is one note, and one stroke; a hum has no text, only its notes.
 * `line`: a flight gone on with has its count before that line, and nothing from before it.
 */
export function strokesOf(course, line = null) {
    const from = line?.beat ?? startOf(course);
    const [first, last] = course.only ? [course.notes[course.only[0]].beat, course.notes[course.only[1] - 1].beat] : [-Infinity, Infinity];
    const words = [];
    let open = false;
    for (const note of course.notes.flatMap((ring) => ring.sung ?? [ring])) {
        const before = words.at(-1);
        const on = before && note.beat - before.notes.at(-1).end < 0.01;
        if (note.lyric ? !open : !on || !before.text) words.push({ text: note.lyric ? (note.begun ?? '') : '', begun: note.begun ?? '', notes: [] });
        const word = words.at(-1);
        if (note.lyric) {
            word.text += note.lyric.replace(/-$/, '');
            open = note.lyric.endsWith('-');
        }
        for (const { midi, beat, length } of [note, ...(note.slide ?? [])]) {
            const held = word.notes.at(-1);
            if (held?.midi === midi && beat - held.end < 0.01) held.end = Math.max(held.end, beat + length);
            else {
                if (held) held.end = Math.min(held.end, beat);
                word.notes.push({ midi, beat, end: beat + length });
            }
        }
    }
    const sung = words.map((word) => ({ ...word, beat: word.notes[0].beat, end: word.notes.at(-1).end })).filter(({ beat }) => beat >= Math.max(first, line?.sings ?? -Infinity) - 0.01 && beat <= last + 0.01);
    const { midi } = sung[0]?.notes[0] ?? course.notes[0];
    const count = Array.from({ length: course.countIn }, (_, k) => {
        const beat = from - course.countIn + k;
        return { n: k + 1, text: String(k + 1), beat, end: beat + 1, notes: [{ midi, beat, end: beat + 1 }] };
    });
    return [...count, ...sung];
}

/**
 * Between which pitches the words stand that are being read at `beat`, `{ low, high, on }`: the one sung, and what comes in the next second and a half. `on`, 0 to 1: whether there are any.
 * It goes softly from one line's height to the next. For what flies in the picture, which keeps out of there (flight-world/life/rig.js, `keeper`).
 */
export function wordsBand(course) {
    const [STEP, WIDE, SOON, LATE] = [0.1, 6, 1.6, 0.2]; // seconds, and steps either way it's smoothed over
    const spb = course.secondsPerBeat;
    const from = (startOf(course) - course.countIn) * spb - 3;
    const notes = strokesOf(course).filter(({ text }) => text).flatMap((word) => word.notes.map(({ midi, beat, end }) => ({ midi, from: beat * spb - SOON, to: end * spb + LATE })));
    const all = Array.from({ length: Math.ceil((course.beats * spb + 4 - from) / STEP) }, () => null);
    for (const note of notes) {
        for (let i = Math.max(0, Math.ceil((note.from - from) / STEP)); i < all.length && from + i * STEP <= note.to; i++) {
            all[i] = all[i] ? [Math.min(all[i][0], note.midi), Math.max(all[i][1], note.midi), 1] : [note.midi, note.midi, 1];
        }
    }
    let last = all.find((one) => one) ?? [course.low, course.high, 0];
    const whole = all.map((one) => (one ? (last = one) : [last[0], last[1], 0])); // between two lines it waits where the last one was
    const weights = Array.from({ length: 2 * WIDE + 1 }, (_, k) => 1 + Math.cos(((k - WIDE) / (WIDE + 1)) * Math.PI));
    const total = weights.reduce((a, b) => a + b);
    const soft = whole.map((_, i) => [0, 1, 2].map((c) => weights.reduce((sum, w, k) => sum + w * whole[clamp(i + k - WIDE, 0, whole.length - 1)][c], 0) / total));
    return (beat) => {
        const x = clamp((beat * spb - from) / STEP, 0, soft.length - 1.001);
        const [a, b] = [soft[Math.floor(x)], soft[Math.floor(x) + 1]];
        const [low, high, on] = a.map((one, c) => one + (b[c] - one) * (x % 1));
        return { low, high, on };
    };
}

/** A stroke of a flat, dryish brush, `w` by `h` px: a body, and at its ends the hairs that ran on. */
function brushed(g, w, h, seed, color) {
    const next = random(seed * 7919 + 17);
    g.fillStyle = color;
    g.fill(new Path2D(strokePath(w, h, seed)));
    const hairs = 7;
    for (let i = 0; i < hairs; i++) {
        const y = h * (0.17 + (0.66 * i) / (hairs - 1));
        const thick = h * (0.05 + 0.07 * next());
        const [left, right] = [h * 0.1 * next(), h * 0.1 * next()];
        g.beginPath();
        g.roundRect(-left, y - thick / 2, w + left + right, thick, thick / 2);
        g.fill();
    }
}

/** A word as it's painted, once: to be sung, and sung, one over the other on one sheet, `{ sheet, w, h, room, high }`; `room`, px round the stroke for its hairs and the paper left bare, `high` one's height on the sheet. */
function painted(text, size, pad, { wide, dpr }) {
    const [w, h, room] = [wide(text, size) + 2 * pad * size, size * TALL, Math.ceil(size * 0.4 * dpr) / dpr];
    const [all, high] = [Math.ceil((w + 2 * room) * dpr), Math.ceil((h + 2 * room) * dpr)];
    const sheet = Object.assign(document.createElement('canvas'), { width: all, height: 2 * high });
    const g = sheet.getContext('2d');
    const seed = seedOf(text);
    for (const [row, sung] of [false, true].entries()) {
        g.setTransform(dpr, 0, 0, dpr, room * dpr, room * dpr + row * high);
        Object.assign(g, { shadowColor: 'rgba(248, 241, 226, 0.6)', shadowBlur: size * 0.22 * dpr }); // the paper left bare round it, as round a ring
        brushed(g, w, h, seed, PAPER);
        g.shadowColor = 'transparent';
        if (sung) { // paper shows round the paint, so it's as plain on a night sky as by day
            const rim = h * 0.055;
            g.translate(rim, rim);
            brushed(g, w - 2 * rim, h - 2 * rim, seed, VIOLET);
            g.translate(-rim, -rim);
        }
        Object.assign(g, { fillStyle: sung ? LIGHT : INK, font: `${SONG_WEIGHT} ${size}px ${SONG}`, textAlign: 'left', textBaseline: 'middle' });
        g.fillText(text, pad * size, h / 2 + size * 0.03);
    }
    return { sheet, w, h, room, high };
}

export function flightWords(course, { wide, dpr = 2, still = false, line = null, larger = 1, kept = new Map() }) {
    const pace = course.secondsPerBeat;
    const list = strokesOf(course, line);
    const forks = (course.forks ?? []).filter(({ beat }) => beat >= (line?.sings ?? startOf(course)) - 0.01);
    const begins = list.find(({ n }) => !n)?.beat ?? 0; // the first word
    let laid = null;
    let left = null; // sheets still to make
    let seen = -Infinity; // the beat last looked at
    const [masks, lines] = [new Map(), new Map()];
    const one = document.createElement('canvas'); // where a word is put together
    const whole = one.getContext('2d');

    const sheetOf = (text, size, pad) => {
        const key = `${size.toFixed(2)} ${pad.toFixed(3)} ${dpr} ${text}`;
        if (!kept.has(key)) kept.set(key, { ...painted(text, size, pad, { wide, dpr }), text, size });
        return kept.get(key);
    };
    /** That one, or while it isn't made yet the nearest there is in another size, to be laid on larger or smaller: while the picture is hung again (flight-key.js) every frame has a size of its own. */
    const nearest = (text, size, pad) => kept.get(`${size.toFixed(2)} ${pad.toFixed(3)} ${dpr} ${text}`)
        ?? [...kept.values()].filter((one) => one.text === text).reduce((best, one) => (best && Math.abs(best.size - size) <= Math.abs(one.size - size) ? best : one), null) ?? sheetOf(text, size, pad);

    /** Where the last of a word is gone, px across, right of the ring as it grows, and of any plane beside it; and where they're sung. */
    const goneAt = (view, beat) => Math.max(view.xOf(Math.max(startOf(course), beat)) + view.ring * CLEAR, view.row ?? 0) + GAP;
    const sungAt = (view, size, beat) => goneAt(view, beat) + ZONE[narrow(view) ? 'narrow' : 'wide'] * size;
    /**
     * How much further right all of that is, px, while the plane comes over from the grass: on a phone held upright its wing is past there till just before the first word. Each number is
     * seen and painted on its beat, and the plane is never on one (Hillel, 2026-12-22: "1 2 3 4 or 1 2 3 so it's a music countin"). While they're apart in height a number goes by over or
     * under it, so the row is only as much further along as it has to be by the time they're level, the same all the while, and comes into its own place with the wing.
     */
    const asideOf = (view, size, beat) => {
        const past = view.wing === undefined || beat >= begins ? -SOFT : view.wing + GAP + SWAYS - goneAt(view, beat);
        const { hung, ring } = view;
        const now = above(past);
        if (!hung) return now;
        const near = hung.half * NEAR + (size * TALL) / 2; // as close as they come in height with air between them
        const comes = Math.max(0, hung.wing + GAP + SWAYS - goneAt(view, beat)) + ring * SPARE; // all of its way across, and it's as far along that as on its way up or down
        const level = Math.min(1, near / Math.max(1, Math.abs(hung.y - view.heightOf(list[0].notes[0].midi))));
        const most = clamp(comes * level - ring * SPARE, 0, view.width - sungAt(view, size, beat) - size * 1.6); // and the first number is all in the picture
        return most && most - above(most - now, Math.min(SOFT, most));
    };

    /** Where everything is along the song on this screen, px from its first beat: `{ size, speed, strokes }`. It only ever slides by, all of it as one. */
    function layOut(view) {
        const whole = sizeFor(view, larger);
        const size = Math.min(whole, Math.max(whole * TIGHT, (view.width - goneAt(view, startOf(course))) / CROWDED)); // with another plane beside it on a phone there's less room to come in
        const edge = sungAt(view, size, startOf(course));
        const key = [size, edge.toFixed(0), view.width, view.height, view.heightOf(60), view.heightOf(72)].join(' ');
        if (laid?.key === key) return laid;
        const tall = size * TALL;
        const [slow, fast] = PACES[narrow(view) ? 'narrow' : 'wide'];
        const spots = list.map((word) => ({ word, y: view.heightOf(word.notes[0].midi), says: word.text ? wide(word.text, size) / size : 0 }));
        const meets = (a, b) => Math.abs(a.y - b.y) < tall;
        // How long each has till something else is on its line, and the speed at which every word has room, near its neighbors if it must be.
        spots.forEach((one, i) => {
            const next = spots.slice(i + 1).find((other) => meets(one, other));
            one.time = next ? (next.word.beat - one.word.beat) * pace : Infinity;
        });
        let least = Math.max(LEAST, size * SMALLEST);
        const far = view.width - goneAt(view, startOf(course));
        const most = Math.min(fast * size * RUSH, far / SIGHT);
        const begun = Math.min(most, Math.max(slow * size, ...spots.map(({ says, time }) => (says ? ((says + 2 * CLOSE + TOUCH) * size) / time : 0))));
        let speed = begun;
        const words = spots.filter(({ says }) => says);
        const lineOf = ({ word: { n, beat } }) => (n ? -1 : Math.max(0, course.phrases.findLastIndex(([from]) => beat >= from - 0.01)));
        words.forEach((one) => (one.line = lineOf(one)));
        /** Each word's size and place at this speed, the song's own or its line's; how far off its beat the worst of them is, in seconds. */
        const place = () => {
            const fits = view.width - edge - READS * speed;
            const nearAt = ({ says, time }, letters) => clamp(Math.max((says + 2 * PAD + AIR - (time * speed) / letters) / (2 * (PAD - CLOSE) + AIR - TOUCH), (says + 2 * PAD - fits / letters) / (2 * (PAD - CLOSE))));
            const sizes = new Map();
            for (const one of words) {
                const own = nearAt(one, size) < 1 ? size : Math.min(size, Math.max(least, Math.min((one.time * speed) / (one.says + 2 * CLOSE + TOUCH), fits / (one.says + 2 * CLOSE))));
                sizes.set(one.line, Math.min(own, sizes.get(one.line) ?? size));
            }
            const alike = [...sizes].filter(([at]) => at >= 0).map(([, own]) => own).sort((a, b) => a - b);
            const song = alike[Math.floor(alike.length / 10)] ?? size;
            for (const one of words) {
                const room = one.time * speed;
                one.size = Math.min(song, Math.max(sizes.get(one.line), song * SMALLER, least));
                one.near = nearAt(one, one.size);
                one.pad = PAD + (CLOSE - PAD) * one.near;
                const air = AIR + (TOUCH - AIR) * one.near;
                one.patch = (one.says + 2 * one.pad) * one.size;
                one.takes = one.patch + air * one.size;
                one.room = room - air * one.size;
            }
            // Each one's front is there on its beat. In a run too quick for that they keep in line, half of what's too much before the beat and half after.
            words.forEach((one, i) => {
                one.late = Math.max(one.word.beat * pace * speed, ...words.slice(Math.max(0, i - 12), i).filter((before) => meets(one, before)).map((before) => before.late + before.takes));
            });
            words.toReversed().forEach((one, i, back) => {
                one.soon = Math.min(one.word.beat * pace * speed, ...back.slice(Math.max(0, i - 12), i).filter((after) => meets(one, after)).map((after) => after.soon - one.takes));
            });
            return Math.max(0, ...words.map(({ word, late, soon }) => Math.abs((late + soon) / 2 / speed - word.beat * pace)));
        };
        const quick = Math.min(fast * size * RUSH, far / SIGHT_QUICK);
        const paced = () => {
            speed = begun;
            while (place() > NEAT && speed < quick && words.some((one) => one.size <= least)) speed = Math.min(speed * 1.01, quick);
            while (place() > OFF && speed < fast * size * RUSH) speed = Math.min(speed * STEP, fast * size * RUSH);
        };
        paced();
        // Very long words in a quick song (Oy Chanukah's, Shchedryk's) are written a little smaller still, to be whole in the picture for long enough to be read.
        for (const [letters, enough] of LONGER) {
            const whole = words.map(({ patch }) => (view.width - edge - patch) / speed).sort((a, b) => a - b);
            if (!(whole[Math.floor(whole.length / 10)] < enough) || !words.some((one) => one.size <= least)) break;
            least = Math.min(least, letters);
            paced();
        }
        const strokes = [];
        const hold = (word, note, more = {}) => {
            const long = (note.end - note.beat) * pace * speed - (word.text ? 0 : AIR * size);
            if (long > size * 0.5) strokes.push({ word, at: note.beat * pace * speed, y: view.heightOf(note.midi), over: note.end, size, tall, patch: 0, long, ...more });
        };
        for (const { word, y, says, size: mine, pad, patch, room, late, soon } of spots) {
            if (says) {
                const own = word.notes[0];
                const long = word.n ? patch : Math.min(room, (own.end - own.beat) * pace * speed); // its end is where it's sung just as the note is over
                const skip = word.begun ? (pad + wide(word.begun, mine) / mine) * mine : 0; // what others sing of it first: only read, never painted, and past the ring by the beat they come in
                strokes.push({ word, at: (late + soon) / 2 - skip, skip, y, over: own.end, size: mine, tall: mine * TALL, pad, patch, long: long - patch < size * SHORT ? patch : long });
            }
            // Sung on at other heights, the word is there once, whole, on its first note's line; the line for holding goes on at each, level. A hum is only lines.
            word.notes.slice(says ? 1 : 0).forEach((note) => hold(word, note));
        }
        for (const { midi, beat, length } of forks) hold({ text: '', beat, end: beat + length }, { midi, beat, end: beat + length }, { teal: true });
        // A line for holding keeps off every word: it ends short of the next at its height, and begins past the one before.
        const said = strokes.filter(({ patch }) => patch);
        const clear = TOUCH * 2 * size;
        for (const one of strokes) {
            for (const other of said) {
                if (other === one || !meets(one, other)) continue;
                const [from, till] = [other.at - clear, other.at + other.patch + clear];
                if (!one.patch && one.at >= from && one.at < till) [one.long, one.at] = [one.long - (till - one.at), till];
                else if (one.at < from && one.at + one.long > from) one.long = Math.max(one.patch, from - one.at);
            }
            if (one.patch && one.long - one.patch < size * SHORT) one.long = one.patch;
        }
        laid = { key, size, speed, strokes: strokes.filter(({ patch, long }) => patch || long > size * 0.5) };
        left = [...new Map(said.map((one) => [`${one.word.text} ${one.size} ${one.pad}`, one])).values()];
        return laid;
    }

    /** Under each written note its own syllables, one hyphen after one that goes on ("a--" is a word's own: a-laying): it moves with its note, and is painted as that is. */
    function under({ heads = [], width }) {
        return heads.flatMap(({ index, x, y, space, spent, strength }) => {
            const note = course.notes[index];
            const text = (note.sung ?? [note]).map(({ lyric }) => lyric ?? '').reduce((all, one) => (!one || !all ? all + one : all.endsWith('-') ? all.slice(0, -1) + one : `${all} ${one}`), '').replace(/--$/, '-');
            const size = clamp(space * UNDER, 13, 18);
            const w = wide(text, size);
            const at = clamp(x + space * 0.6 - w / 2, 4, width - 4 - w);
            return text ? [{ text, size, x: at, y: y + space * 1.35, long: w, tall: size * 1.2, to: w * spent, alpha: strength }] : [];
        });
    }

    /** The line for holding, from `from` px of it on, whose end is `long`: on a little paper, plainer while it's the one being held. */
    function holdLine(g, { x, y, long, patch, size, alpha, teal, word }, edge) {
        const from = Math.max(patch ? patch - size * 0.2 : 0, edge - x);
        if (from >= long) return;
        const high = size * TALL * LINE;
        const seed = seedOf(word.text);
        g.save();
        g.translate(x + from, y);
        g.beginPath();
        g.rect(0, -high * 2, long - from + high, high * 4);
        g.clip();
        for (const [color, tall, much] of [[PAPER, high * 1.8, 1], [teal ? TEAL : VIOLET, high, FAINT + (1 - FAINT) * clamp((edge - x) / size)]]) {
            g.globalAlpha = alpha * much;
            g.fillStyle = color;
            if (edge - x > patch) { // used up just where words are sung, softly
                const run = g.createLinearGradient(from, 0, from + size * 0.3, 0);
                run.addColorStop(0, `${color}00`);
                run.addColorStop(1, color);
                g.fillStyle = run;
            }
            g.save();
            g.translate(-from, -tall / 2);
            const key = `${long.toFixed(1)} ${tall.toFixed(1)} ${seed}`;
            if (!lines.has(key)) lines.set(key, new Path2D(strokePath(long, tall, seed)));
            g.fill(lines.get(key));
            g.restore();
        }
        g.restore();
    }

    /** What's left of a word where they dissolve, `there` (all of it) to `gone`, px across the picture: a slanting run of clear to full, each hair of the brush a little further on. */
    function mask(size, high, there, gone) {
        const key = `${size.toFixed(2)} ${high}`;
        if (masks.has(key)) return masks.get(key);
        const far = Math.ceil((there - gone + size * 0.55) * dpr);
        const fade = Object.assign(document.createElement('canvas'), { width: far, height: high });
        const g = fade.getContext('2d');
        const hairs = still ? 1 : HAIRS; // with less motion it only fades
        for (let i = 0; i < hairs; i += 1) {
            const later = still ? 0 : size * 0.55 * Math.sin(i * 2.4 + 0.6) * dpr;
            const [a, b] = [Math.max(0, -later), Math.max(4, (there - gone) * dpr - later)];
            const run = g.createLinearGradient(a, 0, Math.max(a + 4, b), 0);
            [0, 0.42, 1].forEach((much, k) => run.addColorStop(k / 2, `rgba(0, 0, 0, ${much})`));
            g.fillStyle = run;
            g.fillRect(0, Math.floor((i * high) / hairs), far, Math.ceil(high / hairs));
        }
        masks.set(key, { fade, far });
        return masks.get(key);
    }

    /**
     * One word: ink as far as it's still to sing, violet as far as it has been, and what's past `there` dissolving. It's put together on a sheet of its own, in whole px, and laid on the
     * picture once: laid on in pieces, the picture showed between them as a hairline (2026-12-24).
     */
    function word(g, { word: { text }, x, y, size, pad, to, patch, skip, alpha, written = 1 }, [there, gone]) {
        const { sheet, h, room, high, size: made } = nearest(text, size, pad);
        const as = size / made; // 1 but for a moment, while the picture is hung again
        const px = as / dpr;
        const across = sheet.width;
        const start = x - room * as;
        const { fade, far } = mask(made, high, there / as, gone / as);
        const first = Math.round((gone - start) / px); // the sheet's px where the last of it is gone: that place holds still, and the word goes by it, all the way
        if (first >= across) return; // gone, though its line for holding goes on
        if (one.width < across || one.height < high) Object.assign(one, { width: Math.max(one.width, across), height: Math.max(one.height, high) });
        whole.globalCompositeOperation = 'source-over';
        whole.clearRect(0, 0, one.width, one.height);
        const sung = to >= patch ? across : to > 0 ? Math.round((room + to / as) * dpr) : 0;
        const plain = skip ? Math.round((room + skip / as) * dpr) : 0;
        const put = (a, b, row) => b > a && whole.drawImage(sheet, a, row, b - a, high, a, 0, b - a, high);
        put(0, plain, 0);
        put(plain, sung, high);
        put(Math.max(plain, sung), across, 0);
        const all = Math.min(across, first + far); // from here on it's all there
        if (all > 0) {
            if (first > 0) whole.clearRect(0, 0, first, high);
            const from = Math.max(0, first);
            whole.save();
            whole.beginPath();
            whole.rect(from, 0, all - from, high);
            whole.clip();
            whole.globalCompositeOperation = 'destination-in';
            whole.drawImage(fade, first, 0);
            whole.restore();
        }
        g.globalAlpha = alpha * written;
        g.drawImage(one, 0, 0, across, high, start, y - (h / 2 + room) * as, across * px, high * px);
    }

    return {
        list,
        layOut,
        ready(view, ms = Infinity, made = null) {
            const was = laid;
            // On its way to another size, nothing is painted for one that's gone the next frame: that was a stop at every frame of it on a computer. Those there are do till it's still.
            if (layOut(view) !== was && kept.size && ms !== Infinity) return false;
            const until = performance.now() + ms;
            while (left.length) {
                const [{ word: { text }, size, pad }] = left.splice(Math.max(0, left.findIndex(({ word }) => word.end >= seen)), 1); // what's still to come first
                const one = sheetOf(text, size, pad);
                made?.(one);
                if (performance.now() >= until) break;
            }
            return !left.length;
        },
        /** `counts`: whether the count is there: for who is singing, never over a flight watched again. `[{ word, x, y, patch, long, to, tall, size, alpha, written }]`, `written` 0 to 1 while a word's letters are still to come, the last to come first, with `ends`, where they're all there and gone, and `edge`, where they're sung. */
        look(beat, view, { counts = true } = {}) {
            seen = beat;
            const { strokes, speed, size } = layOut(view);
            const aside = counts ? asideOf(view, size, beat) : 0;
            const edge = sungAt(view, size, beat) + aside;
            const gone = goneAt(view, beat) + aside;
            const now = beat * pace * speed;
            const shown = Object.assign([], { ends: [edge - size * 0.5, gone], edge });
            const alpha = list.length ? ease(((beat - list[0].beat) * pace + COMES) / COMES) : 0;
            if (!alpha) return shown;
            for (const { at, word: one, over, ...rest } of strokes) {
                const x = edge + at - now;
                if ((one.n && !counts) || (view.written && !one.n) || x > view.width + size || x + rest.long < gone) continue;
                // As it comes to its place; one longer than its note is done in time all the same.
                const sung = rest.patch ? rest.skip + ((rest.long - rest.skip) * (beat - one.beat)) / (one.end - one.beat) : 0;
                const goes = 1 - ease(((beat - over) * pace) / GOES - (x + rest.long - edge) / size);
                const { patch, pad, size: mine, skip } = rest;
                const has = patch && Math.max((view.width - (x + patch - pad * mine)) / speed, BY - (x + skip - edge) / speed); // seconds that all its letters have had room
                if (goes > 0) shown.unshift({ word: one, ...rest, ...(patch && has < WRITES ? { written: ease(has / WRITES) } : {}), x, alpha: alpha * goes, to: clamp(Math.max(edge - x, sung), 0, rest.long) });
            }
            if (view.written) shown.push(...under(view));
            return shown;
        },
        paint(g, shown) {
            const before = g.globalAlpha;
            for (const one of shown) {
                if (one.word) {
                    if (one.long > one.patch) holdLine(g, { ...one, alpha: before * one.alpha * (one.written ?? 1) }, shown.edge);
                    if (one.patch && one.written !== 0) word(g, { ...one, alpha: before * one.alpha }, shown.ends);
                    continue;
                }
                const { text, size, x, y, long, to, alpha } = one;
                g.save();
                g.globalAlpha = before * alpha;
                Object.assign(g, { font: `${SONG_WEIGHT} ${size}px ${SONG}`, textAlign: 'left', textBaseline: 'middle', fillStyle: PAPER });
                g.translate(x, y);
                g.save();
                g.translate(-size * 0.25, -size * 0.6);
                g.fill(new Path2D(strokePath(long + size * 0.5, size * 1.2, 2)));
                g.restore();
                g.fillStyle = INK;
                g.fillText(text, 0, 0);
                if (to > 0) {
                    g.beginPath();
                    g.rect(-size, -size, size + to, 2 * size);
                    g.clip();
                    g.fillStyle = PAPER;
                    g.fillRect(0, -size * 0.55, to, size * 1.1);
                    g.fillStyle = VIOLET;
                    g.fillText(text, 0, 0);
                }
                g.restore();
            }
            g.globalAlpha = before;
        },
    };
}

/** Measures in the words' own face. */
export function measuring() {
    const g = document.createElement('canvas').getContext('2d');
    const kept = new Map();
    const wide = (text, size) => {
        const key = `${size} ${text}`;
        if (!kept.has(key)) {
            g.font = `${SONG_WEIGHT} ${size}px ${SONG}`;
            kept.set(key, g.measureText(text).width);
        }
        return kept.get(key);
    };
    wide.again = () => kept.clear();
    return wide;
}

/** The picture's own frame for the words; with no picture (the phone took it away, or can't draw one) they come along all the same, each at its own height. */
function viewIn(scene, width, height, course) {
    if (scene) return { width, height, ...scene.framed() };
    const heights = course.notes.map(({ midi }) => midi);
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    return { width, height, heightOf: (midi) => height * (0.5 - (0.36 * (midi - (low + high) / 2)) / Math.max(12, high - low)), xOf: () => Math.max(8, width / 2 - 190), ring: 0 };
}

/**
 * On a page, over the whole of `place`: `show(beat, { scene, line, counts })` each frame, `ready(ms, scene)` while the song is waited for, `hide()`, `away()`. The canvas is only for
 * the eye; beside it the phrase being sung and the one after stand as text, out of sight, for a screen reader to read when it's asked to, and never aloud by itself.
 */
export function wordsInPicture(place, course, { still = false, kept = new Map() } = {}) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'absolute', inset: 0, width: '100%', height: '100%' });
    const read = document.createElement('p');
    Object.assign(read.style, { position: 'absolute', width: '1px', height: '1px', margin: '-1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' });
    read.setAttribute('translate', 'no');
    place.replaceChildren(canvas, read);
    const g = canvas.getContext('2d');
    const wide = measuring();
    const phrases = phrasesOf(course.only ? lineWords(course) : course).map((words) => ({ end: words.at(-1).end, words }));
    let words = null;
    let made = '';
    let counted = null; // the line the count led to
    let from = null; // the notes they were made from: at lift-off the song moves to the singer's own key, on the same course (views/kite.js)
    let drawn = [];
    let said = -1;
    let spans = [];
    let here = true;
    flightFaces().then((come) => {
        if (!come || !here) return;
        wide.again(); // measured and painted in the app's own face till now
        kept.clear();
        made = '';
    });
    /** Made for this size of screen and the key it's in, and laid out again only as a count begins: never in the middle of the song. */
    function make(line, beat) {
        const [width, height] = [place.clientWidth, place.clientHeight];
        if (!width || !height) return false;
        const dpr = Math.min(2, devicePixelRatio || 1);
        const key = [width, height, dpr].join(' ');
        if (key === made && from === course.notes && ((line?.beat === counted?.beat && line?.sings === counted?.sings) || beat >= (line?.beat ?? startOf(course)))) return true;
        if (key !== made) {
            kept.clear();
            Object.assign(canvas, { width: Math.round(width * dpr), height: Math.round(height * dpr) });
            drawn = [];
        }
        made = key;
        from = course.notes;
        counted = line;
        words = flightWords(course, { wide, dpr, still, line, larger: largerNow(), kept });
        return true;
    }
    const scaled = () => g.setTransform(canvas.width / (place.clientWidth || 1), 0, 0, canvas.height / (place.clientHeight || 1), 0, 0);
    function wipe() {
        for (const { x, y, long, tall } of drawn) g.clearRect(x - tall, y - tall, long + 2 * tall, 2 * tall);
        drawn = [];
    }
    /** `line`: the one gone on from, whose words are to come, however far into a phrase it begins. */
    function tell(beat, line) {
        const over = (end) => beat >= end || (!!line && end <= line.sings + 0.01); // sung before that
        const at = phrases.findIndex(({ end }) => !over(end));
        if (at !== said) {
            said = at;
            spans = at < 0 ? [] : phrases.slice(at, at + 2).flatMap((phrase) => phrase.words.map((word) => ({ word, el: Object.assign(document.createElement('span'), { textContent: word.text }) })));
            read.replaceChildren(...spans.flatMap(({ el }) => [el, ' ']));
        }
        for (const { word, el } of spans) {
            const how = over(word.end) ? 'sung' : beat < word.beat ? 'ahead' : 'now';
            if (el.dataset.word !== how) el.dataset.word = how;
        }
    }
    const hush = () => {
        said = -1;
        spans = [];
        read.replaceChildren();
    };
    return {
        /** A little of what's still to paint, laid on the page's canvas too faint to see, so nothing is new to the phone once the song has begun. */
        ready(ms = 3, scene = null) {
            if (!make(counted, -Infinity)) return false;
            scaled();
            return words.ready(viewIn(scene, place.clientWidth, place.clientHeight, course), ms, ({ sheet }) => {
                g.globalAlpha = 0.004;
                g.drawImage(sheet, 0, 0, 8, 8);
                g.globalAlpha = 1;
            });
        },
        show(beat, { scene = null, line = null, counts = false } = {}) {
            if (!make(line, beat)) return;
            const view = viewIn(scene, place.clientWidth, place.clientHeight, course);
            words.ready(view, 2); // whatever wasn't in time, a word a frame
            scaled();
            wipe();
            drawn = words.look(beat, view, { counts });
            words.paint(g, drawn);
            tell(line ? Math.max(beat, line.sings - 0.001) : beat, line);
        },
        hide() {
            scaled();
            wipe();
            hush();
        },
        away() {
            here = false;
            hush(); // the words go with their place, which fades (views/kite.js)
        },
    };
}
