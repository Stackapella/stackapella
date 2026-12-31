// The words of a flight, each a stroke that comes in along the staff: what they are, where they are at a beat, and what's painted of them (js/flight-lyrics.js, js/flight-words.js; docs/kite-game-plan.md, "The words").
import { abreast, asideFor, frameOf, heightIn, heightsOf, staffIn, unitOf, viewOf } from '/js/flight-frame.js';
import { phrasesOf, strokePath, wordsOf } from '/js/flight-lyrics.js';
import { planesFor } from '/js/flight-beside.js';
import { clefTo, startOf as staffFrom, staysAt } from '/js/flight-notes.js';
import { flightWords, overNote, sizeFor, strokesOf, wordsInPicture } from '/js/flight-words.js';
import { LENS } from '/js/flight-world/passes.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const wide = (text, size) => text.length * size * 0.52; // every letter alike
const song = (phrases, notes, tempo = 60) => courseFrom({ id: 'x', tempo, timeSignature: '4/4', sections: [{ phrases }], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, lyric, pitch = 60 + (beat % 5)]) => ({ beat, length, pitch, lyric })) }, range: { low: 60, high: 72 } }] });
/** A phrase of words, a beat each. */
const said = (text, from = 0) => text.split(' ').map((word, i) => [from + i, 1, word]);
/** The picture's own frame on a screen, as the scene gives it (kite-watercolor.js, `framed`). */
function framed(course, [width, height]) {
    const frame = frameOf(course);
    const view = viewOf(frame, { width, height, lens: width < height ? LENS.tall : LENS.wide, top: 64 });
    const ring = course.tolerance * unitOf(course) * view.pixels;
    const at = heightsOf(course);
    // The plane stays at one place across: near the clef on a tall picture, near the middle on a wide one.
    const x = width < height ? staysAt({ width, height }, staffIn(course), ring) : width / 2 - asideFor({ width, ring, start: staffFrom({ width, height }) });
    return { width, height, heightOf: (midi) => heightIn(view, frame, at(midi)), xOf: () => x, ring };
}
const PHONE = [390, 844];
const SCREENS = [PHONE, [320, 568], [844, 390], [1280, 720]];
const sung = (course, options = {}) => flightWords(course, { wide, ...options });
const written = (shown) => shown.filter(({ patch }) => patch); // the words, without their lines for holding
let songs = null;
const json = (path) => fetch(path).then((r) => r.json());
/** Every song in the library, as the server keeps them, and the free ones, which come with the app. */
const library = () => (songs ??= Promise.all([json('/tests/templates.json'), json('/templates/index.json')])
    .then(([ids, { templates: free }]) => Promise.all([...ids.map((id) => json(`/tests/templates/${id}.json`)), ...free.map((id) => json(`/templates/${id}.json`))]))
    .then((all) => all.filter(({ parts }) => parts?.length)));

test('flight words: syllables make their word, and a slide is held on the syllable it began on', () => {
    const course = song([[0, 8]], [[0, 1, 'A-'], [1, 1, 'maz-'], [2, 1, 'ing'], [3, 1, 'lost,', 60], [4, 0.5, null, 62], [4.5, 0.5, null, 64], [5, 2, null, 65]]);
    const [amazing, lost] = wordsOf(course);
    assert(amazing.text === 'Amazing' && amazing.syllables.length === 3 && amazing.end === 3, JSON.stringify(amazing));
    assert(lost.syllables.length === 1 && lost.beat === 3 && lost.end === 7, 'to the end of its last note');
});

test('flight words: while the picture is hung again no word is painted anew, those there are do in every size on the way, and the new size is made once it is still', () => {
    const course = song([[0, 8]], [...said('twinkle little star how I wonder what you')]);
    const at = (zoom) => { const view = framed(course, [1280, 720]); return { ...view, heightOf: (midi) => 360 + (view.heightOf(midi) - 360) * zoom }; };
    const kept = new Map();
    const words = sung(course, { dpr: 1, kept });
    const [was, now] = [at(0.6), at(0.4)];
    assert(sizeFor(was) > sizeFor(now) * 1.2, `another size in the new key: ${sizeFor(was)}, ${sizeFor(now)}`);
    words.ready(was);
    const had = kept.size;
    const g = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }).getContext('2d');
    /** The top and foot of what `by` paints of the first word that's all there, right of where it's sung. */
    const rowsOf = (by, view, beat) => {
        g.clearRect(0, 0, 1280, 720);
        const shown = by.look(beat, view, { counts: false });
        by.paint(g, shown);
        const one = written(shown).toReversed().find(({ x, patch, written: all = 1 }) => all === 1 && x > shown.edge && x + patch < 1270);
        const { data } = g.getImageData(Math.round(one.x + one.patch / 2) - 2, 0, 4, 720);
        const rows = Array.from({ length: 720 }, (_, y) => y).filter((y) => data[y * 16 + 3] > 200);
        return [rows[0], rows.at(-1)];
    };
    for (let k = 1; k <= 20; k += 1) {
        const [view, beat] = [at(0.6 - 0.01 * k), 2 + 0.05 * k];
        words.ready(view, 2);
        const [does, own] = [rowsOf(words, view, beat), rowsOf(sung(course, { dpr: 1 }), view, beat)];
        assert(does.every((y, end) => Math.abs(y - own[end]) <= 2), `where it is and as tall as one made for that size: ${does}, ${own}`);
    }
    assert(kept.size === had, `nothing made for a size that's gone the next frame: ${kept.size - had}`);
    for (let k = 0; k < 40 && !words.ready(at(0.4), 2); k += 1);
    assert(kept.size > had && words.ready(at(0.4), 2), 'and made once it holds still');
});

test("flight words: a word's own hyphen, written with two, is kept once; a syllable's is dropped", () => {
    const course = song([[0, 8]], [[0, 1, 'a--', 60], [1, 1, 'lay-', 62], [2, 1, 'ing', 64], [3, 1, 'one--', 65], [4, 1, 'horse', 67], [5, 1, 'sleigh', 69]]);
    const said = 'a-laying one-horse sleigh';
    assert(strokesOf(course).filter(({ n }) => !n).map(({ text }) => text).join(' ') === said && wordsOf(course).map(({ text }) => text).join(' ') === said, JSON.stringify(wordsOf(course)));
    const heads = course.notes.map((_, index) => ({ index, x: 50 + 50 * index, y: 400, space: 15, spent: 0, strength: 1 }));
    const under = sung(course).look(1, { ...framed(course, PHONE), written: true, heads }, { counts: false }).map(({ text }) => text).join(' ');
    assert(under === 'a- lay- ing one- horse sleigh', `and under written notes: ${under}`);
});

test('flight words: a part that comes in on the middle of a word has the whole word, there on the beat it comes in', () => {
    const notes = (all) => ({ notes: all.map(([beat, length, lyric, pitch = 60]) => ({ beat, length, pitch, lyric })) });
    const tune = [[0, 1, 'A-'], [1, 2, 'maz-'], [3, 1, 'ing'], [4, 2, 'grace,'], [7, 1, 'in-'], [8, 1, 'to']];
    const under = (all) => courseFrom({ id: 'x', tempo: 60, timeSignature: '4/4', sections: [{ phrases: [[0, 10]] }], parts: [{ key: 'soprano', melody: true, guide: notes(tune) }, { key: 'alto', guide: notes(all) }] }, { line: 'alto' });
    const course = under([[1, 2, 'maz-'], [3, 1, 'ing'], [4, 2, 'grace,'], [8, 1, 'to']]);
    assert(wordsOf(course).map(({ text: said, begun }) => `${begun}|${said}`).join(' ') === 'A|Amazing |grace, in|into', JSON.stringify(wordsOf(course)));
    assert(strokesOf(course).find(({ n }) => !n).beat === 1, 'and it comes in where they do');
    const [words, view] = [sung(course), framed(course, PHONE)];
    const first = (beat) => { const shown = words.look(beat, view); return { ...shown.find(({ word }) => word.begun), edge: shown.edge }; };
    const one = first(1);
    assert(one.skip > 0 && Math.abs(one.x + one.skip - one.edge) < 0.01 && first(0.9).to < one.skip && first(1.2).to > one.skip, `what others sing of it is past by then, and never painted: ${JSON.stringify(one)}`);
    const crossed = under([[1, 1, 'maz-'], [2, 1, 'es']]);
    assert(wordsOf(crossed).map(({ text: said }) => said).join(' ') === 'mazes', 'nor is another word that begins alike');
    const own = under([[0, 1, 'oh'], [1, 2, 'maz-'], [3, 1, 'ing'], [7, 1, 'in'], [8, 1, 'to']]);
    assert(wordsOf(own).map(({ text: said }) => said).join(' ') === 'oh mazing in to', 'one with words of its own there keeps them');
});

test('flight words: in the library, only the parts that come in on the middle of a word are given its start', async () => {
    const whole = [];
    for (const template of await library()) for (const { key } of template.parts) {
        for (const { begun, text: said } of wordsOf(courseFrom(template, { line: key }))) if (begun) whole.push(`${template.id} ${key} ${begun}|${said}`);
    }
    // A new one here is right when that part does rest on the word's start, and its own words are the rest of it.
    assert(whole.join(', ') === 'amazing-grace alto A|Amazing, amazing-grace tenor A|Amazing', whole.join(', '));
});

test('flight words: joined words are one, and a word left after a full stop goes with the next phrase', () => {
    const phrases = phrasesOf(song([[0, 8], [8, 12]], [...said('with a very sharp and carving knife: Did'), ...said('you ever see it', 8)]));
    assert(phrases.map((words) => words.map(({ text }) => text).join(' ')).join('|') === 'with a very sharp and carving knife:|Did you ever see it', JSON.stringify(phrases));
    const joined = ['No-', 'tre u-', 'ni-', 'que es-', 'p\u00e9-', 'ran-', 'ce,'].map((syllable, i) => [i, 1, syllable]);
    assert(wordsOf(song([[0, 7]], joined)).map(({ text }) => text).join('|') === 'Notre unique esp\u00e9rance,', 'one word');
});

test('flight words: they all come from the right at one steady speed, the front of each at one place on its beat, and none is ever over the ring', async () => {
    for (const id of ['twinkle-twinkle-little-star', 'row-row-row', 'amazing-grace', 'happy-birthday']) {
        const course = courseFrom(await json(`/templates/${id}.json`), { open: 1.5 });
        const pace = course.secondsPerBeat;
        for (const screen of SCREENS) {
            const [words, view] = [sung(course), framed(course, screen)];
            const { speed } = words.layOut(view);
            const where = `${id} ${screen}`;
            let before = new Map();
            for (let beat = -course.countIn; beat < course.beats; beat += 0.05) {
                const shown = words.look(beat, view);
                assert(shown.ends[1] > view.xOf(beat) + view.ring * 1.3, `${where}: gone before the ring`);
                const keyOf = (one) => `${one.word.beat} ${one.y} ${one.patch} ${one.long}`; // a word may have two lines alike: each was where one of them was
                for (const one of shown) {
                    const was = before.get(keyOf(one)) ?? [];
                    assert(one.x > view.width - 40 || !was.length || was.some((x) => Math.abs(x - one.x - speed * 0.05 * pace) < 0.01), `${where} ${beat}: "${one.word.text}" went from ${was} to ${one.x}`);
                }
                before = new Map();
                for (const one of shown) before.set(keyOf(one), [...(before.get(keyOf(one)) ?? []), one.x]);
            }
            for (const word of words.list) {
                const shown = words.look(word.beat, view);
                const one = shown.find((it) => it.word === word && it.patch);
                assert(one && Math.abs(one.x - shown.edge) < 0.01, `${where}: "${word.text}" isn't there on its beat`);
                assert(Math.abs(one.y - view.heightOf(word.notes[0].midi)) < 0.01, `${where}: "${word.text}" is at its note's height`);
            }
        }
    }
});

test('flight words: held on, a line follows the word and is used up just as its note is over; sung on at another height, it goes on there', () => {
    const course = song([[0, 12]], [[0, 6, 'long', 60], [6, 1, 'A-', 60], [7, 3, 'men', 67]]);
    const [words, view] = [sung(course), framed(course, PHONE)];
    const long = (beat) => words.look(beat, view).find(({ word }) => word.text === 'long');
    const edge = words.look(0, view).edge;
    assert(long(0).long > 2 * long(0).patch, 'a line after it');
    for (const beat of [1, 3, 5.9]) assert(Math.abs(long(beat).x + long(beat).long - edge - (6 - beat) * words.layOut(view).speed) < 30, `${beat}: what's left of it is what's left to sing`);
    const { x, long: all } = long(5.99) ?? { x: 0, long: 0 };
    assert(!all || x + all - edge < 20, 'gone as it is over');
    const higher = words.look(6.5, view).filter(({ word }) => word.text === 'Amen');
    assert(higher.length === 2 && higher.some(({ patch, y }) => !patch && Math.abs(y - view.heightOf(67)) < 0.01), 'the word once, on its first note, and a line at the next height');
});

test('flight words: in every song of the library, on every screen, none touch, none is late, and each can be read in time', async () => {
    const all = await library();
    assert(all.length > 100, `${all.length} songs`);
    const wrong = [];
    let [count, slow, cut, songs, brief, briefest, off, small] = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const template of all) for (const { key, guide } of template.parts) {
        if (!guide?.notes?.length) continue;
        const course = courseFrom(template, { line: key });
        const said = sung(course).list.filter(({ n, text }) => !n && text).map(({ text }) => text).join(' ');
        if (said !== wordsOf(course).map(({ text }) => text).join(' ')) wrong.push(`${template.id} ${key}: a word lost`);
        for (const screen of SCREENS) {
            const [words, view] = [sung(course), framed(course, screen)];
            const { strokes, speed } = words.layOut(view);
            const { edge, ends } = words.look(0, view);
            const line = written(strokes);
            const sizes = line.map(({ size }) => size);
            if (Math.min(...sizes) < Math.max(...sizes) * 0.799) wrong.push(`${template.id} ${key} ${screen[0]}: from ${Math.max(...sizes).toFixed(1)} to ${Math.min(...sizes).toFixed(1)} px in one song`);
            songs += 1;
            brief += Number((screen[0] - ends[1]) / speed < 2.49);
            briefest += Number((screen[0] - ends[1]) / speed < 2.09);
            small += Number(Math.min(...sizes) < 16.99);
            const lines = Map.groupBy(line.filter(({ word }) => !word.n), ({ word }) => course.phrases.findLastIndex(([from]) => word.beat >= from - 0.01));
            for (const [at, some] of lines) if (new Set(some.map(({ size }) => size)).size > 1) wrong.push(`${template.id} ${key} ${screen[0]}: line ${at} is in ${[...new Set(some.map(({ size }) => size.toFixed(1)))]} px`);
            line.forEach((one, i) => {
                const where = `${template.id} ${key} ${screen[0]}: "${one.word.text}" at ${one.word.beat}`;
                const late = (one.at + one.skip) / speed - one.word.beat * course.secondsPerBeat;
                if (Math.abs(late) > 0.35) wrong.push(`${where} is ${late.toFixed(2)} s late`);
                if (one.size < 14.99) wrong.push(`${where} is ${one.size.toFixed(1)} px`);
                if (line.slice(i + 1, i + 12).some((next) => Math.abs(next.y - one.y) < one.tall * 0.95 && next.at < one.at + one.patch - 0.01)) wrong.push(`${where} touches the next`);
                if (strokes.some((held) => held !== one && Math.abs(held.y - one.y) < one.tall * 0.95 && held.at + held.long > one.at + 0.01 && held.at + held.patch < one.at + one.patch - 0.01 && held.long > held.patch)) wrong.push(`${where} has a line for holding under it`);
                if (one.word.n) return;
                count += 1;
                off += Number(Math.abs(late) > 0.101);
                slow += Number((screen[0] - edge - one.patch) / speed - late < 0.69);
                cut += Number(edge - one.skip + 0.5 * speed + one.patch - one.pad * one.size > screen[0]);
            });
        }
    }
    assert(!wrong.length, `${wrong.length}: ${wrong.slice(0, 6).join('; ')}`);
    // These letters are a fifth wider than the words' own (`wide`), so more songs count as having very long words than do.
    assert(small / songs < 0.06, `17 px at the least, but for ${small} of ${songs} with very long words in a quick song`);
    // The rule is each song's: never under 2.1 s. How many come near it follows the library (9.9% of 181 songs, 10.4% with the year-round hymns, 2026-12-31).
    assert(brief / songs < 0.125 && briefest / songs < 0.01, `two and a half seconds of the song in sight, but for ${brief} of ${songs} that go by faster for their letters' sake, and ${briefest} with less than 2.1`);
    assert(off / count < 0.01, `on its beat to a tenth of a second, but for ${off} of ${count}`);
    assert(slow / count < 0.01, `whole in the picture 0.7 s before its beat, but for ${slow} of ${count}`);
    assert(cut / count < 0.001, `${cut} of ${count} are begun to be written before they have room for all their letters`);
});

test("flight words: on its way in there's nothing of a word till all its letters have room, then it's there, long before it's sung", () => {
    const course = song([[0, 8]], said('one splendiferous three four five extraordinary seven eight'));
    for (const screen of SCREENS) {
        const [words, view] = [sung(course), framed(course, screen)];
        const { speed } = words.layOut(view);
        const came = new Map();
        for (let beat = -1; beat < 8; beat += 1 / 60) for (const one of written(words.look(beat, view, { counts: false }))) {
            const right = one.x + one.patch - one.pad * one.size;
            if (one.written === undefined) came.set(one.word, Math.min(came.get(one.word) ?? Infinity, beat));
            else if (beat < one.word.beat - 0.5) assert(one.written === 0 || right <= screen[0] + 0.01, `${screen}: "${one.word.text}" is cut at ${right.toFixed(0)} px`);
            if (one.written === undefined && one.x > screen[0]) assert(false, `${screen}: "${one.word.text}" isn't in sight`);
            assert(one.written === undefined || (one.written >= 0 && one.written < 1 && one.x > view.xOf(0)), 'only as it comes');
        }
        for (const word of words.list.filter(({ n }) => !n)) assert(word.beat - came.get(word) > 0.33, `${screen}: "${word.text}" is whole ${(word.beat - came.get(word)).toFixed(2)} s before it's sung, at ${speed.toFixed(0)} px a second`);
    }
});

test('flight words: a word comes out of nothing, its paper and its letters together, and its line for holding with it', () => {
    const course = song([[0, 4]], [[0, 3, 'mmmmmmm'], [3, 1, 'four']]);
    const [words, view] = [flightWords(course, { wide, dpr: 1 }), framed(course, PHONE)];
    const seen = (written) => {
        const canvas = Object.assign(document.createElement('canvas'), { width: 390, height: 844 });
        const g = canvas.getContext('2d');
        const shown = words.look(-0.2, view, { counts: false });
        const one = shown.find(({ word }) => word.text === 'mmmmmmm');
        words.paint(g, Object.assign([{ ...one, written }], { ends: shown.ends, edge: shown.edge }));
        const { data } = g.getImageData(Math.round(one.x), Math.round(one.y - one.tall / 2), Math.round(one.patch), Math.round(one.tall));
        let [ink, most] = [0, 0]; // dark px, and all there is of it
        for (let i = 0; i < data.length; i += 4) {
            most += data[i + 3];
            ink += Number(data[i + 3] > 120 && data[i] < 120);
        }
        return { ink, most };
    };
    const [none, half, whole] = [0, 0.5, 1].map(seen);
    assert(none.most === 0 && none.ink === 0, `no blank paper waits: ${none.most}`);
    assert(half.most > whole.most * 0.35 && half.most < whole.most * 0.75 && whole.ink > 40, `half as strong on its way in: ${half.most / whole.most}, ${whole.ink} dark px`);
});

test('flight words: the count comes along the same way, a number a beat, onto the first word, and is never over a flight watched again', () => {
    const course = song([[0, 4]], said('one two three four'));
    const [words, view] = [sung(course), framed(course, PHONE)];
    const numbers = (beat, options) => words.look(beat, view, options).filter(({ word }) => word.n);
    for (const n of [1, 2, 3, 4]) {
        const beat = n - 5;
        const one = numbers(beat).find(({ word }) => word.n === n);
        assert(one.word.text === String(n) && Math.abs(one.x - words.look(beat, view).edge) < 0.01, `${n} on its beat`);
        assert(one.y === view.heightOf(course.notes[0].midi), 'along the line of the note to come');
    }
    assert(numbers(-0.5).every(({ word }) => word.n === 4) && !numbers(1).length, 'each gone as the next is said');
    assert([-4, -3, -2, -1, 0].every((beat) => !numbers(beat, { counts: false }).length) && words.look(-1, view, { counts: false }).length, 'watched again: the words alone');
    const wing = view.xOf(0) + view.ring * 2;
    assert(words.look(-3.5, { ...view, wing }).ends[1] >= wing && words.look(0.5, { ...view, wing }).ends[1] < wing, 'coming over from the grass, the plane is never on a number');
    const pushed = words.look(-3, { ...view, wing });
    assert(pushed.find(({ word }) => word.n === 2).x === pushed.edge && pushed.edge > words.look(-3, view).edge, 'and none is lost by it: the row is as much further along, each on its beat');
    assert(words.look(-1, { ...view, wing }, { counts: false }).edge === words.look(-1, view).edge, 'and with no count nothing is moved');
});

test('flight words: on a phone held upright every number of the count is there whole until its beat, painted on it, and never under the plane', async () => {
    const { putAway, watercolorSceneSoon } = await import('/js/kite-watercolor.js');
    // 1 2 3 4, 1 2 3, and two bars of two in 6/8, from the grass to the first note as the game flies them.
    for (const [id, count] of [['twinkle-twinkle-little-star', 4], ['amazing-grace', 3], ['row-row-row', 4]]) for (const [width, height] of [PHONE, [320, 568]]) {
        const course = courseFrom(await json(`/templates/${id}.json`), { open: 1.5 });
        assert(course.countIn === count, `${id} counts ${course.countIn}`);
        const sky = document.createElement('canvas');
        Object.assign(sky.style, { position: 'fixed', left: '-2000px', top: '0', width: `${width}px`, height: `${height}px` });
        document.body.append(sky);
        let scene = null;
        try {
            scene = await watercolorSceneSoon(sky, course, { phone: true, sunrise: true, flight: 2 }, { signal: new AbortController().signal });
            const [state, words, dt] = [flight(course, { octave: 0 }), sung(course), 1 / 60];
            for (let t = 0; t < 1.6; t += dt) scene.rest(dt, { progress: Math.min(1, t), voiced: true });
            const painted = new Set();
            const steps = []; // how far the row goes by from frame to frame
            let before = null;
            for (let beat = -count; beat < 0.5; beat += dt / course.secondsPerBeat) {
                scene.update(state, beat, dt);
                const view = { width, height, ...scene.framed() };
                const shown = words.look(beat, view);
                const { top, bottom } = scene.inSight().plane;
                const [whole, gone] = shown.ends;
                const at = `${id} ${width} px at ${beat.toFixed(2)}`;
                for (let n = 1; n <= count; n += 1) if (n - 1 - count >= beat) {
                    const one = shown.find(({ word }) => word.n === n);
                    assert(one ? one.x >= whole && (one.x + one.patch <= width || n - 1 - count > beat + 0.3) : n - 1 - count > beat + 0.6, `${at}: ${n} isn't whole: ${one?.x} from ${whole}`);
                }
                for (const { word: { n }, x, y, long, tall, to, patch } of shown) {
                    if (n && to >= patch && x >= gone) painted.add(n);
                    const [from, till] = [Math.max(x, gone), x + long];
                    const under = from < till && from < view.wing && y - tall / 2 < bottom * height && y + tall / 2 > top * height;
                    assert(!under, `${at}: the plane is on ${n ?? 'a word'}: its wing at ${view.wing.toFixed(1)}, ${(top * height).toFixed(1)} to ${(bottom * height).toFixed(1)} down, that from ${from.toFixed(1)} at ${y.toFixed(1)}, ${tall.toFixed(1)} high`);
                }
                const first = shown.find(({ word, patch }) => patch && word.beat === 0)?.x ?? null;
                if (before !== null && first !== null) steps.push(before - first);
                before = first;
            }
            const usual = steps.at(-1);
            assert(Math.min(...steps) > usual * 0.9 && Math.max(...steps) < usual * 2, `${id} ${width} px: the row goes by at ${(Math.min(...steps) / usual).toFixed(2)} to ${(Math.max(...steps) / usual).toFixed(2)} of its speed`);
            assert(painted.size === count, `${id} ${width} px: painted ${[...painted]}`);
        } finally {
            putAway(sky);
            scene?.dispose();
            sky.remove();
        }
    }
});

test('flight words: with planes beside the singer they are gone before the last of them, and can still be read in time', async () => {
    for (const id of ['twinkle-twinkle-little-star', 'row-row-row', 'amazing-grace', 'happy-birthday']) {
        const course = courseFrom(await json(`/templates/${id}.json`), { open: 1.5 });
        for (const screen of SCREENS) for (const count of [1, 2, 3]) {
            const [width, height] = screen;
            const alone = framed(course, screen);
            const from = clefTo({ width, height }, staffIn(course));
            const { pixels } = viewOf(frameOf(course), { width, height, lens: width < height ? 50 : 46, top: 64 });
            const row = abreast({ width, height, pixels }, planesFor(count).map(({ side }) => side), { from, start: staffFrom({ width, height }) });
            const x = width < height ? Math.max(alone.xOf(), from - row.left * pixels) : width / 2;
            const view = { ...alone, xOf: () => x, row: x + row.right * pixels };
            const words = sung(course);
            const { strokes, speed } = words.layOut(view);
            const { edge, ends } = words.look(0, view);
            assert(ends[1] > view.row && ends[1] > x + view.ring * 1.3, `${id} ${screen}, ${count} beside: gone at ${ends[1]}, the last wing at ${view.row}`);
            const least = Math.min(...written(strokes).map((one) => (width - edge - one.patch) / speed - (one.at / speed - one.word.beat * course.secondsPerBeat)));
            assert(least > 0.6, `${id} ${screen}, ${count} beside: whole ${least.toFixed(2)} s before`);
        }
    }
});

test('flight words: gone on with, the count leads to that line\'s first word, and none before it is there', () => {
    const course = song([[0, 4], [6, 10]], [...said('one two three four'), ...said('five six seven eight', 6)]);
    const [words, view] = [sung(course, { line: { beat: 6, sings: 6 } }), framed(course, PHONE)];
    assert(words.list.map(({ text }) => text).join(' ') === '1 2 3 4 five six seven eight', words.list.map(({ text }) => text).join(' '));
    for (const n of [1, 2, 3, 4]) {
        const shown = words.look(n + 1, view);
        assert(Math.abs(shown.find(({ word }) => word.n === n).x - shown.edge) < 0.01, `${n}: its count`);
    }
});

test('flight words: the paint runs along the word as it is sung, never back, and all of it is done with the note', () => {
    const course = song([[0, 8]], [[0, 1, 'A-', 60], [1, 3, 'maz-', 60], [4, 1, 'ing', 60], [5, 1, 'grace,', 62]]);
    const [words, view] = [sung(course), framed(course, PHONE)];
    const at = (beat) => words.look(beat, view).find(({ word }) => word.beat === 0 && !word.n);
    let before = 0;
    assert(at(-0.1).to === 0, 'none before its beat');
    for (let beat = 0; beat < 4.9; beat += 0.05) {
        const one = at(beat);
        if (!one) break;
        assert(one.to >= before && one.to <= one.long, `${beat}: never back`);
        before = one.to;
    }
    assert(!words.look(30, view).length, 'nothing after the song');
});

test('flight words: painted, there is nothing of a word where the ring and the plane are, with less motion too', () => {
    const course = song([[0, 8]], said('wonderful wonderful wonderful wonderful').map(([beat, , text]) => [beat * 2, 2, text, 60]));
    const view = framed(course, PHONE);
    for (const still of [false, true]) {
        const words = sung(course, { dpr: 1, still });
        words.ready(view);
        const canvas = Object.assign(document.createElement('canvas'), { width: 390, height: 844 });
        const g = canvas.getContext('2d', { willReadFrequently: true });
        for (const beat of [0.2, 0.6, 1, 1.4]) {
            g.clearRect(0, 0, 390, 844);
            const shown = words.look(beat, view);
            words.paint(g, shown);
            const clear = Math.floor(shown.ends[1]) - 1;
            assert(!g.getImageData(0, 0, clear, 844).data.some((x, i) => i % 4 === 3 && x > 12), `${beat}: nothing left of its end`);
            assert(g.getImageData(clear, 0, 390 - clear, 844).data.some((x, i) => i % 4 === 3 && x > 200), `${beat}: and the word right of it`);
        }
    }
});

test('flight words: painted all the way, a word held on is gone before the ring and any plane beside it, and shows no seam', () => {
    // Words shorter than their notes used to stop dissolving once all of them was, and slid on over the plane till their line was done; and a hairline showed where their pieces met (2026-12-24).
    const course = song([[0, 16]], [[0, 0.5, 'How', 60], [0.5, 3.5, 'I', 60], [4, 4, 'little', 60], [8, 4, 'wonder', 60], [12, 4, 'star', 60]]);
    for (const [width, height] of [...SCREENS, [1920, 1080]]) {
        const alone = framed(course, [width, height]);
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const g = canvas.getContext('2d', { willReadFrequently: true });
        const y = Math.round(alone.heightOf(60));
        for (const view of [alone, { ...alone, row: alone.xOf(0) + width * 0.12 }]) { // with others beside, up to there
            for (const still of [false, true]) {
                const words = sung(course, { dpr: 1, still });
                words.ready(view);
                for (let beat = 0.13; beat < 15.5; beat += 0.17) {
                    g.clearRect(0, 0, width, height);
                    const shown = words.look(beat, view);
                    words.paint(g, shown);
                    const says = `${width}, ${beat.toFixed(2)}${still ? ', less motion' : ''}`;
                    const gone = Math.floor(shown.ends[1]) - 1;
                    assert(!g.getImageData(0, y - 60, gone, 120).data.some((x, i) => i % 4 === 3 && x > 12), `${says}: something left of where words are gone`);
                    const row = g.getImageData(0, y, width, 1).data;
                    for (const { word, x, patch, size } of shown.filter((one) => one.patch && one.alpha === 1 && (one.written ?? 1) === 1)) {
                        const all = shown.ends[0] + size * 0.55 - 1;
                        for (let at = Math.ceil(Math.max(all, x + size * 0.15)); at < Math.min(width, x + patch - size * 0.15); at += 1) assert(row[at * 4 + 3] > 235, `${says}: a seam in "${word.text}" at ${at}: ${row[at * 4 + 3]}`);
                    }
                }
            }
        }
    }
});

test('flight words: for who reads the staff the notes are the notes, each with its own syllables small under it', () => {
    const course = song([[0, 8]], [[0, 1, 'Twin-', 60], [1, 1, 'kle,', 60], [2, 1, 'A-', 67], [3, 1, 'men', 64]]);
    const heads = course.notes.slice(0, 2).map((note, index) => ({ index, x: 260 + index * 60, y: 400, space: 17, spent: index ? 0 : 0.5, strength: 1 }));
    const view = { ...framed(course, PHONE), written: true, heads };
    const shown = sung(course).look(0.5, view);
    assert(shown.map(({ text }) => text).join('|') === 'Twinkle,|A-', shown.map(({ text }) => text).join('|'));
    assert(shown[0].to > 0 && !shown[1].to && shown.every(({ y, x, long }) => y > 410 && x > 0 && x + long < 390), 'under its head, painted as that is');
    assert(sung(course).look(-2, view).some(({ word }) => word?.n), 'counted in the same way');
});

test('flight words: on a page the words stand over the picture, read as text, and are gone with the song', async () => {
    const place = Object.assign(document.createElement('div'), { style: 'position: fixed; left: 0; top: 0; width: 390px; height: 700px;' });
    document.body.append(place);
    const course = song([[0, 4], [4, 8]], [...said('one two three four'), ...said('five six seven eight', 4)]);
    const words = wordsInPicture(place, course);
    const canvas = place.querySelector('canvas');
    const painted = () => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((x, i) => i % 4 === 3 && x > 60);
    const scene = { framed: () => framed(course, [390, 700]) };
    try {
        for (let i = 0; i < 200 && !words.ready(50, scene); i++) await new Promise((r) => setTimeout(r, 5));
        assert(words.ready(0, scene) && !painted(), 'all of them made before the song, and none of it to be seen');
        words.show(-1, { scene, counts: true });
        assert(painted(), 'the count and the first word');
        words.show(1.5, { scene });
        const read = place.querySelector('p');
        assert(place.querySelector('[data-word="now"]').textContent === 'two' && place.querySelectorAll('[data-word="now"]').length === 1, 'one word marked');
        assert(canvas.getAttribute('aria-hidden') === 'true' && read.textContent.trim() === 'one two three four five six seven eight' && read.getAttribute('translate') === 'no' && !place.querySelector('[aria-live], [role="status"]'), 'read as two phrases, never announced');
        words.show(1.5, {});
        assert(painted(), 'with no picture they are sung all the same');
        words.show(20, { scene });
        assert(!painted() && !read.textContent, 'nothing left, to see or to read');
        words.show(1.5, { scene });
        words.hide();
        assert(!painted() && !read.textContent, 'and hidden, at once');
    } finally {
        words.away();
        place.remove();
    }
});

test('flight words: once the song has moved to the singer\'s own key, each word is at its note\'s height in it', () => {
    // They're made while the singer hums, and the key is known only at lift-off, when the course is given its new notes (views/kite.js): they stayed at the old ones' heights (2026-12-24).
    const place = Object.assign(document.createElement('div'), { style: 'position: relative; width: 390px; height: 844px' });
    document.body.append(place);
    try {
        const written = [0, 1, 2, 3].map((i) => [i * 2, 2, 'la', 72]);
        const course = song([[0, 8]], written);
        const words = wordsInPicture(place, course);
        const heightOf = (midi) => 800 - (midi - 50) * 20;
        const scene = { framed: () => ({ heightOf, xOf: () => 90, ring: 40 }) };
        while (!words.ready(50, scene));
        for (const midi of [72, 65, 60]) {
            Object.assign(course, song([[0, 8]], written.map(([beat, length, lyric]) => [beat, length, lyric, midi])));
            words.show(0.1, { scene });
            const canvas = place.querySelector('canvas');
            const much = canvas.height / 844;
            const painted = (at) => canvas.getContext('2d').getImageData(0, Math.round(heightOf(at) * much), canvas.width, 1).data.some((x, i) => i % 4 === 3 && x > 200);
            for (const at of [72, 65, 60]) assert(painted(at) === (at === midi), `sung at ${midi}: ${painted(at) ? 'a word' : 'nothing'} at ${at}`);
        }
        words.away();
    } finally {
        place.remove();
    }
});

test('flight words: a song with no words has its lines alone, and is counted in all the same', () => {
    const hummed = { ...song([[0, 4]], said('one two three four')) };
    hummed.notes = hummed.notes.map(({ lyric, ...note }) => note);
    const [words, view] = [sung(hummed), framed(hummed, PHONE)];
    assert(words.list.filter(({ n }) => !n).every(({ text }) => !text) && !written(words.look(1.5, view)).length, 'no words');
    assert(words.look(1.5, view, { counts: false }).length > 0, 'the lines for holding say what to sing, and how long');
    assert(words.list.filter(({ n }) => n).map(({ text }) => text).join('') === '1234', 'counted in all the same');
    assert(!words.look(9, view).length, 'and nothing after');
});

test('flight words: in no song does a word pass behind the bar over the picture, on any screen, in any part, with larger text too', async () => {
    const under = 72; // the foot of the bar, px
    for (const template of await library()) {
        for (const { key } of template.parts) {
            const course = courseFrom(template, { line: key });
            const notes = strokesOf(course).flatMap((word) => word.notes.map(({ midi }) => midi));
            for (const [width, height] of [...SCREENS, [768, 1024], [1440, 900], [1920, 1080]]) {
                for (const larger of [1, 1.4]) {
                    const frame = frameOf(course);
                    const view = viewOf(frame, { width, height, lens: width < height ? LENS.tall : LENS.wide, top: under + overNote({ width, height }, larger) });
                    const at = heightsOf(course);
                    const heightOf = (midi) => heightIn(view, frame, at(midi));
                    const reaches = Math.min(...notes.map(heightOf)) - (sizeFor({ width, height, heightOf }, larger) * 1.34) / 2;
                    assert(reaches > under + 4, `${template.id} ${key}, ${width} by ${height}, ${larger}: ${Math.round(reaches)} px`);
                }
            }
        }
    }
});

test('flight words: a stroke is a plain path', () => {
    assert(/^M[\d.\- L]+Z$/.test(strokePath(80, 32, 3)), strokePath(80, 32, 3).slice(0, 80));
});
