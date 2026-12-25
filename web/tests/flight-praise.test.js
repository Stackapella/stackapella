// How a flight went, said at its end (js/flight-praise.js, js/components/flight-stars.js; docs/kite-game-plan.md, "The stars"): one to three stars from the
// rings, to which singing in tune and holding a note only ever add; a warm line, never the last one said; and only what's good to hear told.
import { paintedAt } from '/js/components/flight-stars.js';
import { starPaint, starRow } from '/js/flight-star.js';
import { heardMusic, PRAISE, praiseFor, starsFor, toldOf } from '/js/flight-praise.js';
import { courseFrom, everyNote, flight, result, step } from '/js/kite-game.js';
import { victoryOf } from '/js/flight-victory.js';
import { assert, test } from './harness.js';

const song = (id) => fetch(`/templates/${id}.json`).then((r) => r.json());

/** A whole flight, `sing(note, seconds into it)` the voice: a pitch, or null for silence. */
function flown(course, sing) {
    const state = flight(course);
    const dt = 1 / 60;
    const notes = everyNote(course.notes);
    for (let seconds = -course.countIn * course.secondsPerBeat; !state.done; seconds += dt) {
        const beat = seconds / course.secondsPerBeat;
        const note = notes.findLast((n) => beat >= n.beat);
        step(state, course, { beat, midi: note && beat < note.beat + note.length ? sing(note, (beat - note.beat) * course.secondsPerBeat) : null, dt });
    }
    return result(state);
}

test('praise: every ring is three stars, half of them two, and everyone who flies has one', () => {
    const of = (stars, more) => starsFor({ stars, rings: 28, ...more });
    assert(of(28) === 3 && of(28, { tune: 0.2 }) === 3, 'every ring, however it was sung');
    assert(of(26) === 3 && of(25) === 2 && of(14) === 2 && of(13) === 1 && of(0) === 1, 'by the rings alone');
    assert(of(0, { tune: 1, longest: 9 }) === 1, 'no ring caught, one star');
    assert(starsFor({ stars: 0, rings: 0 }) === 0, 'nothing to catch, nothing to reckon');
});

test('praise: singing in tune and holding a note only add, and never take one away', () => {
    for (let stars = 0; stars <= 28; stars++) {
        const alone = starsFor({ stars, rings: 28 });
        for (const tune of [null, 0, 0.3, 0.7, 1]) for (const longest of [0, 0.4, 2, 8]) {
            assert(starsFor({ stars, rings: 28, tune, longest }) >= alone, `${stars}: ${tune}, ${longest}`);
        }
    }
    assert(starsFor({ stars: 21, rings: 28, tune: 0.95 }) === 3 && starsFor({ stars: 21, rings: 28 }) === 2, 'a voice in tune lifts three quarters of the rings');
});

test('praise: a note let go early costs nothing, and too little sung says nothing of the voice', async () => {
    const course = courseFrom(await song('twinkle-twinkle-little-star'));
    const [whole, short, off, silent] = [(note) => note.midi, (note, at) => (at < 0.45 * note.length * course.secondsPerBeat ? note.midi : null), (note) => note.midi + 4.6, () => null].map((sing) => flown(course, sing));
    assert(whole.tune > 0.9 && whole.longest >= 1, `sung: ${JSON.stringify(whole)}`);
    assert(short.tune > 0.9 && short.longest < whole.longest, `let go early: ${JSON.stringify(short)}`);
    assert(starsFor(short) === starsFor(whole), 'as many stars');
    assert(off.tune < 0.2, `off the note: ${off.tune}`);
    assert(silent.tune === null && silent.longest === 0 && starsFor(silent) === 1, 'silence');
});

test('praise: a song of quick notes is told by its rings, whatever has none of its own', async () => {
    const course = courseFrom(await song('amazing-grace'));
    assert(everyNote(course.notes).length > course.notes.length, 'fewer rings than notes');
    const done = flown(course, (note) => note.midi);
    assert(done.stars === done.rings && starsFor(done) === 3, JSON.stringify(done));
});

test('praise: the line fits the flight, and is never the one said last time', () => {
    const lines = Object.values(PRAISE).flat();
    assert(new Set(lines).size === lines.length, 'each line in one row');
    const hard = { stars: 3, rings: 28, tune: 0.3, longest: 0.4 };
    for (const done of [hard, { ...hard, stars: 15 }, { ...hard, stars: 27 }, { ...hard, stars: 28 }]) {
        let last = null;
        for (let i = 0; i < 40; i++) {
            const line = praiseFor(done, { last, random: (i * 0.37) % 1 });
            assert(line !== last && lines.includes(line), `${line} after ${last}`);
            last = line;
        }
    }
    const all = (done) => Array.from({ length: 50 }, (_, i) => praiseFor(done, { random: i / 50 }));
    assert(all(hard).every((line) => PRAISE.one.includes(line)), 'a hard flight is never told it was more than it was');
    assert(all({ ...hard, tune: 0.95 }).includes(PRAISE.tuneful[0]) && all({ ...hard, longest: 5 }).includes(PRAISE.long[0]), 'what was good about it');
    assert(praiseFor({ stars: 0, rings: 28, tune: null, longest: 0 }) === PRAISE.quiet[0], 'nobody heard');
    assert(praiseFor(hard, { random: 1 }), 'whatever the dice say');
    assert(all({ ...hard, better: true }).every((line) => PRAISE.better.includes(line)), 'better than last time is said');
    assert(all({ ...hard, stars: 28, better: true }).every((line) => PRAISE.every.includes(line)), 'but every ring more so');
});

test('praise: only what is known and good to hear is told', () => {
    const done = { stars: 20, rings: 28, tune: 0.876, longest: 3.24 };
    assert(JSON.stringify(toldOf(done)) === JSON.stringify({ stars: 20, rings: 28, tune: 88, longest: 3.2 }), JSON.stringify(toldOf(done)));
    const little = toldOf({ ...done, tune: 0.3, longest: 0.6 });
    assert(little.tune === null && little.longest === null, 'never a bad mark');
    const music = toldOf(heardMusic(done));
    assert(music.stars === 20 && music.tune === null && music.longest === null, 'the music in the mic: the rings, and nothing of the voice');
});

test('praise: each star is painted with a bell of the win\'s own, one after another', async () => {
    const course = courseFrom(await song('amazing-grace'));
    const state = flight(course);
    state.rings.forEach((ring, i) => (ring.state = i % 2 ? 'missed' : 'through'));
    for (const quiet of [false, true]) for (const stars of [1, 2, 3]) {
        const bells = victoryOf(course, state, { quiet, stars }).filter((note) => note.star !== undefined);
        assert(bells.map((note) => note.star).join() === [0, 1, 2].slice(0, stars).join(), `${stars}, quiet ${quiet}`);
        assert(bells.every((note, i) => !i || (note.at > bells[i - 1].at + 0.2 && note.midi > bells[i - 1].midi)), 'rising');
        assert(bells[0].at > 3.4 && bells.at(-1).at < 7, `after the rings are counted: ${bells.map((note) => note.at)}`);
    }
    assert(victoryOf(course, state).every((note) => note.star === undefined), 'a video and a flight watched again sound as they did');
    assert(paintedAt(3, [0.4, 0.8, 1.2]).join() === '0.4,0.8,1.2', 'with the bells');
    assert(paintedAt(2).length === 2 && paintedAt(2)[1] > paintedAt(2)[0], 'none sounding: a pace of their own');
    const late = paintedAt(3, [-1, -0.6, -0.2]);
    assert(late[0] > 0 && late[1] >= late[0] + 0.19 && late[2] >= late[1] + 0.19, `the bells gone by: ${late}`);
});

test('praise: a star\'s paint stays inside its paper, warm, and the same every time', () => {
    const at = (canvas, x, y) => [...canvas.getContext('2d').getImageData(x * canvas.width, y * canvas.width, 1, 1).data];
    const [paint, twin] = [starPaint(200, 2), starPaint(200, 2)];
    const [r, , b, a] = at(paint, 0.5, 0.5);
    assert(a > 240 && r > b + 60, `gold in the middle: ${at(paint, 0.5, 0.5)}`);
    assert(at(paint, 0.05, 0.05)[3] === 0 && at(paint, 0.5, 0.98)[3] === 0, 'none outside');
    assert(paint.toDataURL() === twin.toDataURL(), 'the same');
});

test('praise: a shared flight\'s page has the same three stars, painted as far as they were won, and leaves telling it to the line', () => {
    for (const won of [1, 2, 3]) {
        const row = starRow(won, 60);
        assert(row.childElementCount === 3 && row.querySelectorAll('[data-paint]').length === won && row.querySelectorAll('canvas').length === 3 + won, `${won}`);
        assert(row.getAttribute('aria-hidden') === 'true' && row.dataset.flightStars === String(won), `${won}: told`);
    }
});
