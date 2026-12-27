// What a flight tells a screen reader (js/flight-said.js, docs/design-rules.md "Told in words, for who can't see it"): how many rings, in a rest long enough for it, never over a note.
import { courseFrom } from '/js/kite-game.js';
import { linesTold, restsToSpeakIn } from '/js/flight-said.js';
import { assert, test } from './harness.js';

const equal = (is, wanted) => assert(is === wanted, `${is}, not ${wanted}`);

/** Three lines of four notes, a beat each and a second a beat, with `gaps` beats between them. */
const course = (...gaps) => {
    const starts = [0, 4 + gaps[0], 8 + gaps[0] + gaps[1]];
    return { secondsPerBeat: 1, notes: starts.flatMap((from) => [0, 1, 2, 3].map((n) => ({ beat: from + n, length: 1 }))), phrases: starts.map((from, i) => [from, starts[i + 1] ?? from + 4]) };
};

test('told: each line in its rest, once, and it is gone before the next word', () => {
    const { tell } = linesTold(course(4, 4));
    const heard = [];
    for (let beat = -4; beat < 20; beat += 0.05) {
        const some = tell(beat, 'tttmttttmmtt');
        if (some !== undefined) heard.push([Math.round(beat * 10) / 10, some && `${some.caught}/${some.of}`]);
    }
    equal(heard.map(([, said]) => said ?? 'quiet').join(), '3/4,quiet,4/4,quiet');
    assert(heard[1][0] <= 8.1 && heard[3][0] <= 16.1, 'gone as the next line begins');
    assert(heard[0][0] < 4.4 && heard[2][0] < 12.4, 'as soon as the last ring is decided');
});

test('told: a short rest says nothing, and the next long one tells of both lines', () => {
    const { tell } = linesTold(course(1, 5));
    const heard = [];
    for (let beat = -4; beat < 22; beat += 0.05) heard.push(tell(beat, 'ttttmtttaaaa'));
    const said = heard.filter(Boolean);
    equal(said.length, 1);
    equal(`${said[0].caught}/${said[0].of}`, '7/8');
});

test('told: a line sung again is told again, a frame late says nothing', () => {
    const { tell } = linesTold(course(4, 4));
    equal(tell(5, 'ttttaaaaaaaa')?.of, 4);
    tell(-1, 'aaaaaaaaaaaa'); // back to its start
    equal(tell(4.3, 'mtttaaaaaaaa')?.caught, 3);
    const late = linesTold(course(4, 4));
    equal(late.tell(7.4, 'ttttaaaaaaaa'), undefined); // the next line is half a second away
});

test('told: never over a note, in the real songs', async () => {
    for (const id of ['twinkle-twinkle-little-star', 'amazing-grace', 'happy-birthday']) {
        const real = courseFrom(await (await fetch(`/templates/${id}.json`)).json());
        for (const { at, by, until } of restsToSpeakIn(real)) {
            assert(!real.notes.some((note) => note.beat < until - 0.01 && note.beat + note.length > at), `${id}: a note at ${at}`);
            assert((until - by) * real.secondsPerBeat >= 1.2, `${id}: over before the next word`);
        }
    }
});
