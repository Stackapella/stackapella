// What a flight tells a screen reader (js/flight-said.js, docs/design-rules.md "Told in words, for who can't see it"): how many rings, in a rest long enough for it, never over a note.
import { courseFrom } from '/js/kite-game.js';
import { leaning, linesTold, restsToSpeakIn } from '/js/flight-said.js';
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

/** What's said on a speaker of `course(...gaps)`, `way(beat)` the sign's and `voiced(beat)` whether they're heard: `[beat, words]`, null as it goes. */
function onSpeaker(track, way, voiced, from = -4) {
    const { tell } = linesTold(track);
    const lean = leaning();
    const heard = [];
    for (let beat = from; beat < track.notes.at(-1).beat + 1; beat += 0.02) {
        const some = tell(beat, 'tttmttttmmtt', { lean, voiced: voiced(beat) });
        if (some !== undefined) heard.push([Math.round(beat * 100) / 100, some && (some.way ?? `${some.caught}/${some.of}`)]);
        lean.hear(way(beat), 0.02);
    }
    return heard;
}
const within = (track) => (beat) => track.notes.some((note) => beat >= note.beat && beat < note.beat + note.length);

test('told on a speaker: the way waits until the line is over and they have let its last note go, is said once, and that rest has nothing else', () => {
    const track = course(4, 4);
    const low = (beat) => (beat > 1 && beat < 2.5 ? 'higher' : null); // in the first line only
    const heard = onSpeaker(track, low, (beat) => within(track)(beat) || (beat >= 4 && beat < 4.5)); // the last note held on
    equal(heard.map(([, said]) => said ?? 'quiet').join(), 'higher,quiet,7/8,quiet');
    assert(heard[0][0] >= 4.5 && heard[0][0] < 4.6, `as soon as it is quiet: ${heard[0][0]}`);
    assert(heard[1][0] <= 8.1, 'gone as the next line begins, so the same word is told again');
});
test('told on a speaker: nothing for a line both too high and too low, for a slip, nor where the next word is too near', () => {
    const track = course(0.7, 0.5);
    const always = (beat) => (within(track)(beat) ? 'lower' : null);
    equal(onSpeaker(track, always, within(track)).map(([, said]) => said ?? 'quiet').join(), 'lower,quiet'); // 0.7 s has room for it, 0.5 not
    equal(onSpeaker(track, (beat) => (beat < 0 || beat > 3 ? null : beat < 1.5 ? 'lower' : 'higher'), within(track)).length, 0);
    equal(onSpeaker(track, (beat) => (beat > 1 && beat < 1.2 ? 'lower' : null), within(track)).length, 0);
    equal(onSpeaker(track, always, (beat) => within(track)(beat) || (beat >= 4 && beat < 4.3)).length, 0); // held on into the breath: no room is left
});
test('told on a speaker: a line sung again has its word again', () => {
    const track = course(2, 2);
    const { tell } = linesTold(track);
    const lean = leaning();
    const line = () => {
        let said = null;
        for (let beat = 0; beat < 5; beat += 0.05) {
            said ??= tell(beat, 'ttttaaaaaaaa', { lean, voiced: beat < 4 })?.way ?? null;
            if (beat < 4) lean.hear('higher', 0.05);
        }
        return said;
    };
    equal([line(), line()].join(), 'higher,higher');
});
