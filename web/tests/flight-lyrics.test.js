// The words of a flight: how they break into rows, and what's lit at a beat (js/flight-lyrics.js, js/flight-words.js; docs/kite-game-plan.md, "The words").
import { FILM, LOW, lyricLook, lyricSheet, PAGE, strokePath, wordsOf } from '/js/flight-lyrics.js';
import { nowNext } from '/js/flight-next.js';
import { paintWords, wordsCard, wordsFor } from '/js/flight-words.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const wide = (text, size) => text.length * size * 0.52; // every letter alike
const song = (phrases, notes, tempo = 60) => courseFrom({ id: 'x', tempo, timeSignature: '4/4', sections: [{ phrases }], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, lyric, pitch = 60 + (beat % 5)]) => ({ beat, length, pitch, lyric })) }, range: { low: 60, high: 72 } }] });
/** A phrase of words, a beat each. */
const said = (text, from = 0) => text.split(' ').map((word, i) => [from + i, 1, word]);
const text = (row) => row.words.map((word) => word.text).join(' ');
const rowsOf = (course, options = {}) => lyricSheet(course, { wide, width: 330, ...PAGE, ...options }).rows.map(text);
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

test('flight words: a phrase that fits is one row; a longer one breaks at a comma, or evenly, never leaving a word or two alone', () => {
    const line = 'that saved a wretch like me.';
    assert(rowsOf(song([[0, 6]], said(line))).join('|') === line, 'whole');
    const smaller = 'was blind but now I see it all'; // too long at the largest size, not at the smallest
    const sheet = lyricSheet(song([[0, 8]], said(smaller)), { wide, width: 330, ...PAGE });
    assert(sheet.rows.length === 1 && sheet.size < PAGE.big && sheet.size >= PAGE.least, `${sheet.size}: a little smaller, and whole`);
    const comma = rowsOf(song([[0, 12]], said('I once was lost, but now am found at home')));
    assert(comma[0] === 'I once was lost,', comma.join('|'));
    const even = rowsOf(song([[0, 12]], said('sing it over and over again until the morning comes at last')));
    assert(even.length > 1 && even.every((row) => row.split(' ').length > 2), even.join('|'));
    assert(rowsOf(song([[0, 8], [8, 12]], [...said('with a very sharp and carving knife: Did'), ...said('you ever see it', 8)])).at(-1) === 'Did you ever see it', 'a word left after a full stop goes with the next');
});

test('flight words: words sung joined are one, and one longer than the card is set smaller, never over its edge', () => {
    const joined = ['No-', 'tre u-', 'ni-', 'que es-', 'pé-', 'ran-', 'ce,'].map((syllable, i) => [i, 1, syllable]);
    const course = song([[0, 7], [7, 9]], [...joined, [7, 1, 'Jour'], [8, 1, 'la']]);
    const wider = (word, size) => word.length * size * 0.6; // a face that isn't ours, as until ours comes
    const sheet = lyricSheet(course, { wide: wider, width: 264, ...PAGE });
    assert(text(sheet.rows[0]) === 'Notre unique espérance,', text(sheet.rows[0]));
    assert(sheet.rows.every((row) => row.wide <= 264) && sheet.size > PAGE.least * 0.85 && sheet.size < PAGE.least, `${sheet.rows[0].wide} at ${sheet.size}`);
    assert(lyricSheet(course, { wide, width: 264, ...PAGE }).size >= PAGE.least, 'and in ours, no smaller than ever');
});

test('flight words: over every song in the library, each row fits its card, in order, with every word once', async () => {
    const all = await library();
    assert(all.length > 100, `${all.length} songs`);
    const g = document.createElement('canvas').getContext('2d');
    for (const template of all) for (const { key } of template.parts) {
        const course = courseFrom(template, { line: key });
        const every = wordsOf(course).map((word) => word.text).join(' ');
        for (const [width, sizes] of [[264, PAGE], [319, PAGE], [334, PAGE], [640, PAGE], [640, LOW], [900, FILM]]) {
            const sheet = wordsFor(g, course, { width, ...sizes });
            assert(sheet.rows.map(text).join(' ') === every, `${template.id} ${key} at ${width}: a word lost`);
            sheet.rows.forEach((row, i) => {
                assert(row.wide <= width + 0.5, `${template.id} ${key}: "${text(row)}" is ${row.wide} of ${width}`);
                assert(!i || (row.beat >= sheet.rows[i - 1].end - 0.01 && row.up > sheet.rows[i - 1].up && row.up < row.beat), `${template.id} ${key}: "${text(row)}" out of turn`);
            });
            const joined = sheet.rows.some((row) => row.words.length === 1 && row.wide > width * 0.95); // one long word, in a wider face than ours
            assert(sheet.size >= sizes.least * (joined ? 0.85 : 1) && sheet.height <= 100 * (sizes === FILM ? 2.5 : 1), `${template.id}: ${sheet.size}, ${sheet.height}`);
        }
    }
});

test('flight words: the word being sung is the ring being sung, in every song and part', async () => {
    for (const template of await library()) for (const { key } of template.parts) {
        const course = courseFrom(template, { line: key });
        const sheet = lyricSheet(course, { wide, width: 330, ...PAGE });
        const state = flight(course);
        for (let beat = -2.003; beat < course.beats; beat += 0.23) {
            const look = lyricLook(sheet, beat);
            const now = look?.rows.flatMap(({ index, words }) => words.flatMap((word, i) => (word.now ? [sheet.rows[index].words[i]] : []))) ?? [];
            const ring = course.notes.find((note) => beat >= note.beat && beat < note.beat + note.length);
            assert(now.length <= 1, `${template.id} ${key} ${beat}: ${now.length} words at once`);
            if (now[0] && ring) assert(ring.beat + ring.length > now[0].beat + 0.01 && ring.beat < now[0].end, `${template.id} ${key} ${beat}: "${now[0].text}"`);
            if (!ring) assert(!now[0] || now[0].syllables.length > 1, `${template.id} ${key} ${beat}: "${now[0]?.text}" with nothing sounding`);
            if (ring?.lyric) assert(now[0], `${template.id} ${key} ${beat}: "${ring.lyric}" isn't marked`);
            const first = nowNext(course).toSing(state, beat)[0];
            assert(!ring || course.notes[first.index] === ring, 'and the ring is the first to sing');
        }
    }
});

test('flight words: a part that comes in on the middle of a word has the whole word, and only what it sings of it is painted', () => {
    const notes = (all) => ({ notes: all.map(([beat, length, lyric, pitch = 60]) => ({ beat, length, pitch, lyric })) });
    const tune = [[0, 1, 'A-'], [1, 2, 'maz-'], [3, 1, 'ing'], [4, 2, 'grace,'], [7, 1, 'in-'], [8, 1, 'to']];
    const under = (all) => courseFrom({ id: 'x', tempo: 60, timeSignature: '4/4', sections: [{ phrases: [[0, 10]] }], parts: [{ key: 'soprano', melody: true, guide: notes(tune) }, { key: 'alto', guide: notes(all) }] }, { line: 'alto' });
    const course = under([[1, 2, 'maz-'], [3, 1, 'ing'], [4, 2, 'grace,'], [8, 1, 'to']]);
    assert(wordsOf(course).map(({ text: said, begun }) => `${begun}|${said}`).join(' ') === 'A|Amazing |grace, in|into', JSON.stringify(wordsOf(course)));
    const sheet = lyricSheet(course, { wide, width: 330, ...PAGE });
    const [word, next] = sheet.rows[0].words;
    const plain = wide('A', sheet.size);
    assert(Math.abs(word.paint.x - word.x - plain) < 1e-6 && Math.abs(word.paint.x + word.paint.w - word.x - word.w - (next.x - next.paint.x)) < 1e-6, 'its paint is from where it comes in to its end');
    const at = (beat) => lyricLook(sheet, beat).paint.find((paint) => paint.word === 0);
    assert(at(0.5).coming && at(0.5).to === 0 && at(1).to === 0, 'waited for, while others sing the start of it');
    assert(Math.abs(at(2.999).to - wide('maz', sheet.size)) < 0.1 && Math.abs(at(3.999).to - word.paint.w) < 0.1, `${at(2.999).to}: along what it sings`);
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

test('flight words: before the song and in a breath a word is waited for, not sung', () => {
    const sheet = lyricSheet(song([[0, 4], [6, 10]], [...said('one two three four'), ...said('five six seven eight', 6)]), { wide, width: 330, ...PAGE });
    const before = lyricLook(sheet, -2);
    assert(before.row === 0 && before.rows.length === 2 && before.rows.every(({ words }) => words.every(({ now, sung }) => !now && !sung)), 'two rows, nothing sung');
    assert(before.paint.length === 1 && before.paint[0].coming && before.paint[0].to === 0 && before.paint[0].word === 0, JSON.stringify(before.paint));
    const breath = lyricLook(sheet, 5.5);
    assert(breath.row === 1 && breath.paint.length === 1 && breath.paint[0].coming && breath.paint[0].row === 1, 'the next row is up, its first word waited for');
    assert(lyricLook(sheet, 11) === null && lyricLook(sheet, 9.9), 'gone after the last');
});

test('flight words: the paint runs along the word as its syllables are held, and is the word whole with reduced motion', () => {
    const course = song([[0, 8]], [[0, 1, 'A-'], [1, 3, 'maz-'], [4, 1, 'ing'], [5, 1, 'grace,']]);
    const at = (beat, still = false) => lyricLook(lyricSheet(course, { wide, width: 330, ...PAGE, still }), beat).paint.find(({ word }) => word === 0);
    const sheet = lyricSheet(course, { wide, width: 330, ...PAGE });
    const [word] = sheet.rows[0].words;
    let before = 0;
    for (let beat = 0; beat < 5; beat += 0.05) {
        const { to } = at(beat);
        assert(to >= before, `${beat}: never back`);
        before = to;
    }
    const pad = word.x - word.paint.x;
    assert(pad > 0 && Math.abs(at(1).to - pad - word.syllables[0].to) < 1e-6 && Math.abs(at(2.5).to - pad - (word.syllables[0].to + word.syllables[1].to) / 2) < 1e-6, 'half the held syllable, half its letters');
    assert(at(0.01, true).to === word.w + 2 * pad && at(4.9, true).to === at(0.01, true).to, 'whole at once, and still');
    const places = [0, 2, 4.5].map((beat) => JSON.stringify(lyricLook(sheet, beat).rows.map(({ y, scale }) => [y, scale])));
    assert(new Set(places).size === 1, 'the rows stand still');
});

test('flight words: on a page the card keeps one size, reads as text and is gone with the song', async () => {
    const place = Object.assign(document.createElement('div'), { style: 'width: 334px;' });
    document.body.append(place);
    const course = song([[0, 4], [4, 8]], [...said('one two three four'), ...said('five six seven eight', 4)]);
    const card = wordsCard(place, course, { tall: () => 800 });
    try {
        await document.fonts.ready;
        const sizes = new Set();
        for (let beat = -1; beat < 8; beat += 0.1) {
            card.show(beat);
            const { width, height } = place.firstElementChild.getBoundingClientRect();
            sizes.add(`${width} ${height}`);
        }
        assert(sizes.size === 1, [...sizes].join(', '));
        card.show(1.5);
        assert(place.querySelector('[data-word="now"]').textContent === 'two' && place.querySelectorAll('[data-word="now"]').length === 1, 'one word marked');
        assert(place.firstElementChild.getAttribute('aria-hidden') === 'true' && place.lastElementChild.textContent === 'one two three four five six seven eight' && !place.querySelector('[aria-live], [role="status"]'), 'read as two rows, never announced');
        const paper = place.firstElementChild;
        await Promise.all(paper.getAnimations().map((one) => one.finished));
        card.show(20);
        assert(!place.lastElementChild.textContent && paper.style.display === 'block' && paper.getAnimations().length === 1, 'nothing left to read, the card fading');
        card.show(1.5);
        assert(place.lastElementChild.textContent && paper.style.display === 'block', 'back again meanwhile');
        card.hide();
        for (const from = performance.now(); paper.style.display !== 'none' && performance.now() - from < 3000; ) await new Promise((r) => setTimeout(r, 20));
        assert(paper.style.display === 'none', 'faded out');
        assert(!paper.getAnimations().length, 'gone after the last');
        const calm = wordsCard(place, course, { tall: () => 800, still: true });
        calm.show(1.5);
        assert(place.firstElementChild.style.display === 'block' && !place.firstElementChild.getAnimations().length, 'with less motion it is there');
        calm.hide();
        assert(place.firstElementChild.style.display === 'none' && !place.lastElementChild.textContent, 'and gone, at once');
    } finally {
        card.away();
        place.remove();
    }
});

test('flight words: a song with no words has no card', () => {
    const hummed = { ...song([[0, 4]], said('one two three four')) };
    hummed.notes = hummed.notes.map(({ lyric, ...note }) => note);
    const sheet = lyricSheet(hummed, { wide, width: 330, ...PAGE });
    assert(sheet.rows.length === 0 && [-2, 0, 1.5, 9].every((beat) => lyricLook(sheet, beat) === null), 'nothing drawn, and nothing breaks');
});

test('flight words: painted for a film, its card is where it is asked for, and nothing is after the song', () => {
    const g = Object.assign(document.createElement('canvas'), { width: 1080, height: 400 }).getContext('2d');
    const sheet = wordsFor(g, song([[0, 4]], said('one two three four')), { width: 900 });
    paintWords(g, sheet, 1.5, { x: 540, top: 100 });
    const alpha = (x, y) => g.getImageData(x, y, 1, 1).data[3];
    assert(alpha(540, 100 + sheet.height / 2) > 200 && alpha(540, 390) === 0 && alpha(5, 150) === 0, 'the card alone');
    g.clearRect(0, 0, 1080, 400);
    paintWords(g, sheet, 30, { x: 540, top: 100 });
    assert(alpha(540, 100 + sheet.height / 2) === 0, 'nothing');
    assert(/^M[\d.\- L]+Z$/.test(strokePath(80, 32, 3)), 'a stroke is a plain path');
});
