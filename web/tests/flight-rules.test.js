// The rules by their version (js/kite-game.js, RULES): a flight kept or shared is flown again by the ones it was flown by, for ever. The flights in
// fixtures/flights/flown.json are the shared page's own and made ones, each with the letters version 1 gave it before there was a 2; rules-<version>.json is what each version makes of them.
import { fly, flightLine, ringLetters } from '/js/flight-line.js';
import { BREATH, courseFlown, courseFrom, driesAt, DRIFT, flight, midiAt, RULES, step } from '/js/kite-game.js';
import { BY_KEY } from '/js/flight-key.js';
import { flownAgain } from './flight-rules.js';
import { lengthBeats } from '/js/bars.js';
import { assert, close, test } from './harness.js';

const read = (name) => fetch(`/tests/fixtures/flights/${name}.json`).then((r) => r.json());
const STEP = 1 / 60;

for (let version = 1; version <= RULES; version++) {
    test(`flight rules: version ${version} is what it was, for ever: the rings, the score, how far each ring reached and the plane's path`, async () => {
        const [{ songs, flights }, kept] = await Promise.all([read('flown'), read(`rules-${version}`)]);
        for (const { name, song, data } of flights) {
            const now = flownAgain(songs[song], { ...data, v: version });
            for (const [what, was] of Object.entries(kept[name])) assert(JSON.stringify(now[what]) === JSON.stringify(was), `${name}, ${what}: ${JSON.stringify(now[what])} for ${JSON.stringify(was)}`);
        }
    });
}

test('flight rules: a flight kept before versions mattered is version 1, and gives the letters it was kept with', async () => {
    const { songs, flights } = await read('flown');
    assert(flights.some(({ data }) => data.v === undefined) && flights.some(({ data }) => data.v === 1), 'some say it, one says none');
    for (const { name, song, data } of flights) assert(flownAgain(songs[song], data).rings === data.rings && flownAgain(songs[song], data).forks === (data.forks ?? ''), name);
});

test('flight rules: a version this app does not know yet is flown by the newest it has', async () => {
    const { songs } = await read('flown');
    assert(courseFlown(songs.star, { rules: BY_KEY + 1 }, null).rules === RULES && courseFlown(songs.star, { rules: BY_KEY }, null).rules === BY_KEY && courseFlown(songs.star, { rules: null }, null).rules === 1 && courseFlown(songs.star, {}, null).rules === 1, 'known, or the first');
    assert(courseFrom(songs.star).rules === RULES, 'and a new flight is flown by the newest');
});

/** A line of notes [pitch, seconds], a beat a second, after a long one, and what `sing(seconds)` catches of them. */
const run = (notes) => {
    let beat = 0;
    const list = notes.map(([pitch, length]) => ({ beat: (beat += length) - length, length, pitch, lyric: 'la' }));
    return { id: 'x', tempo: 60, timeSignature: '4/4', chords: [], sections: [{ phrases: [[0, beat]] }], parts: [{ key: 'soprano', melody: true, range: { low: 55, high: 75 }, guide: { notes: list } }] };
};
/** Sung live: each reading `late` seconds behind the voice, half of what it's taken over. */
function sung(course, sing, late = 0.021) {
    const state = flight(course);
    const ear = flightLine();
    const path = [];
    const caught = [];
    for (let at = -1.6; !state.done; at += STEP) {
        step(state, course, { beat: at / course.secondsPerBeat, midi: ear.hear(at, sing(at - late)), dt: STEP });
        path.push([at, state.y]);
        for (const { type, index } of state.events) if (type === 'catch') caught.push({ index, at });
        state.events.length = 0;
    }
    return { state, line: ear.line, path, caught, rings: ringLetters(state.rings) };
}
const noteAt = (course, at) => course.notes.find((note) => at >= note.beat * course.secondsPerBeat && at < (note.beat + note.length) * course.secondsPerBeat);
const exactly = (course) => (at) => (noteAt(course, at) ? midiAt(noteAt(course, at), at / course.secondsPerBeat) : null);
const QUICKLY = [[60, 1], [67, 0.18], [60, 0.18], [69, 0.18], [62, 0.18], [71, 0.2], [60, 1]];

test('flight rules: a voice that sings every quick note catches every ring, the plane there in time or not', () => {
    const song = run(QUICKLY);
    const [before, now] = [1, RULES].map((rules) => courseFrom(song, { rules }));
    assert(sung(before, exactly(before)).rings !== 'ccccccc', 'the plane alone is not there in time');
    const flown = sung(now, exactly(now));
    assert(flown.rings === 'ccccccc', flown.rings);
    for (const { index, at } of flown.caught) assert(at <= driesAt(now, now.notes[index]) * now.secondsPerBeat + 1e-9, `ring ${index} lights before it would begin to dry: ${at}`);
    const again = flight(now);
    const film = fly(again, now, JSON.parse(JSON.stringify(flown.line)));
    for (let t = -1; !again.done; t += 1 / 13) film.until(t);
    assert(ringLetters(again.rings) === flown.rings && again.score === flown.state.score && again.y === flown.state.y, 'and watched again, the same');
});

test('flight rules: a voice going past a quick note has not sung it, however open the rings are', () => {
    const song = run([[60, 1], [66, 0.3], [72, 1]]);
    for (const open of [null, 2.5]) {
        for (const over of [0.05, 0.1, 0.2]) { // seconds the slide from the first to the last takes
            const [was, now] = [1, RULES].map((rules) => sung(courseFrom(song, { rules, open }), (at) => (at < 1.15 - over / 2 ? 60 : at < 1.15 + over / 2 ? 60 + (12 * (at - 1.15 + over / 2)) / over : at < 2.3 ? 72 : null)).rings);
            assert(now === was, `open ${open}, in ${over} s: ${now} for ${was}`);
        }
    }
    assert(sung(courseFrom(song), (at) => (at < 1.3 ? 60 : at < 2.3 ? 72 : null)).rings[1] === 'm', 'nor has one that waits below it');
});

test('flight rules: the plane waits a breath in the first ring, then sinks, and no later breath is waited for', () => {
    const song = run([[64, 2], [64, 2], [65, 2]]);
    const [before, now] = [1, RULES].map((rules) => courseFrom(song, { rules }));
    const height = (path, seconds) => path.findLast(([at]) => at <= seconds)[1];
    const silent = [before, now].map((course) => sung(course, () => null).path);
    close(height(silent[1], BREATH.waits), 64, 1e-6, 'in the ring still');
    assert(height(silent[0], BREATH.waits) < 64 - 0.8 * DRIFT * BREATH.waits, 'where it had sunk from the first beat');
    close((height(silent[1], 1.5) - height(silent[1], 1)) / 0.5, -DRIFT, 0.1, 'then it sinks as it does');
    // Sung from the start, then a silence in the second note: both sink from it alike.
    const [a, b] = [before, now].map((course) => sung(course, (at) => (at < 2.2 ? 64 : null)).path);
    assert(a.every(([, y], i) => y === b[i][1]), 'sung from the start, the two fly the same path');
    const late = sung(now, (at) => (at < 0.4 ? null : 64)).path.filter(([at]) => at > 0 && at < 1);
    assert(Math.min(...late.map(([, y]) => y)) > 64 - 0.3, 'and 0.4 s late, it is in the ring all along');
});

test('flight rules: a part that comes in later has its breath there too', () => {
    const song = run([[64, 2], [64, 2]]);
    song.parts[0].guide.notes.forEach((note) => (note.beat += 4));
    song.sections[0].phrases = [[0, 8]];
    const { path } = sung(courseFrom(song), () => null);
    const at = (seconds) => path.findLast(([when]) => when <= seconds)[1];
    close(at(4 + BREATH.waits), at(3.9), 1e-6, 'it waits at the first note');
    assert(at(5.5) < at(4) - 1, 'then sinks');
});

test('flight rules: a flight ends with the line that is flown, where a round\'s other voices sing on; with somebody beside it, with the last of them; by the rules before 3, with the whole song', async () => {
    for (const [slug, ends] of [['row-row-row', 48], ['are-you-sleeping', 64]]) {
        const template = await (await fetch(`/templates/${slug}.json`)).json();
        const whole = lengthBeats(template);
        const course = courseFrom(template);
        assert(course.beats === ends && course.whole === whole && whole > ends, `${slug}: ${course.beats} of ${course.whole}`);
        assert(course.phrases.at(-1)[1] === ends && course.chords.every(({ beat }) => beat < ends), `${slug}: nothing of the song after it`);
        for (const rules of [1, 2]) {
            const old = courseFrom(template, { rules });
            assert(old.beats === whole && !old.whole && old.phrases.at(-1)[1] === whole && old.chords.length === template.chords.length, `${slug}: version ${rules}`);
        }
        const second = courseFrom(template, { line: 'alto' });
        assert(second.beats > ends && second.beats < whole, `${slug}: the second voice, later`);
        const beside = second.notes.map(({ beat, length, midi }) => ({ beat, length, midi }));
        assert(courseFrom(template, { beside }).beats === second.beats, `${slug}: with the second voice beside it, both to their end`);
        const state = flight(course);
        let over = null;
        for (let at = 0; over === null && at < whole * course.secondsPerBeat + 5; at += STEP) if (step(state, course, { beat: at / course.secondsPerBeat, midi: null, dt: STEP }).done) over = at / course.secondsPerBeat;
        assert(Math.abs(over - ends - 1) < 0.1, `${slug}: over at ${over}`);
    }
    const plain = courseFrom(await (await fetch('/templates/amazing-grace.json')).json());
    assert(plain.whole === null, 'a song whose parts end together is as it was');
});
