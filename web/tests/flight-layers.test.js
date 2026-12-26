// The singer's own voices over one another (js/flight-layers.js, js/flight-beside.js): which are still there, who leads, and the planes flown beside.
import { ensemble, planesFor } from '/js/flight-beside.js';
import { beforeIn, inOrder, levelOf, middleOf, noteOf, overOf, ownFlights, songOf, stackOf } from '/js/flight-layers.js';
import { flightBeside } from '/js/flight-share.js';
import { courseFrom, flight, step } from '/js/kite-game.js';
import { flightLine, packLine, ringLetters, RUN_UP, unpackLine } from '/js/flight-line.js';
import { STEP } from '/js/flight-ears.js';
import { flightMiddle, ringAt } from '/js/flight-middle.js';
import { layerLimitReached } from '/js/stores/plan.js';
import { flownAt, projects } from '/js/stores/projects.js';
import { assert, test } from './harness.js';

const notes = (pitches) => pitches.map((pitch, i) => ({ beat: i * 2, length: 2, pitch, lyric: 'la' }));
const part = (key, pitches, more = {}) => ({ key, name: key, range: { low: Math.min(...pitches), high: Math.max(...pitches) }, guide: { notes: notes(pitches) }, ...more });
const song = { id: 'three-lines', tempo: 90, timeSignature: '4/4', chords: [], sections: [{ phrases: [[0, 8]] }], parts: [part('soprano', [67, 69, 71, 67], { melody: true }), part('alto', [60, 62, 64, 60]), part('bass', [43, 45, 48, 43])] };

/** A flight as it's kept: `key` sung right up to its last note, or, with none, the same notes sung freely. */
function flown(key, sings = key) {
    const course = courseFrom(song, { line: sings });
    const state = flight(course);
    const ear = flightLine();
    for (let at = -RUN_UP; !state.done; at += STEP) {
        const beat = at / course.secondsPerBeat;
        const note = beat < 6 ? course.notes.find((n) => beat >= n.beat && beat < n.beat + n.length * 0.9) : null;
        step(state, course, { beat, midi: ear.hear(at, note?.midi ?? null), dt: STEP });
        state.events.length = 0;
    }
    return { v: 2, land: 7, shift: 0, octave: 0, open: null, part: key, fork: null, forks: null, rings: key ? ringLetters(state.rings) : '', ...packLine(ear.line) };
}
const kept = (id, key, over = [], more = {}, sings = key) => ({ id, takeId: `t-${id}`, frames: 10, templatePartKey: key, flight: { ...flown(key, sings), takeId: `t-${id}`, over: overOf(over), ...more } });

test('own voices: a stack is what is still there, the first sung first', () => {
    const tune = kept('a', 'soprano');
    const alto = kept('b', 'alto', [tune]);
    const bass = kept('c', 'bass', [tune, alto]);
    const names = (stack) => stack.map(({ id }) => id).join('');
    assert(names(stackOf(bass, [bass, tune, alto])) === 'abc', names(stackOf(bass, [bass, tune, alto])));
    assert(names(stackOf(bass, [bass, tune, { ...alto, takeId: 'sung again' }])) === 'ac', 'one sung again since is no longer under it');
    assert(names(stackOf(bass, [bass, alto])) === 'bc', 'nor one deleted');
    assert(names(stackOf({ ...alto, takeId: 'newer' }, [tune])) === '', 'a take that is not the flight’s');
    assert(names(stackOf(kept('d', 'alto', [tune], { leaves: true }), [tune])) === '', 'one gone back from');
});

test('own voices: sung freely, it needs one with rings, and that one leads', () => {
    const tune = kept('a', 'soprano');
    const free = kept('f', null, [tune], {}, 'alto');
    assert(stackOf(free, [tune, free]).length === 2 && inOrder([tune, free])[0] === tune, 'the tune leads');
    assert(stackOf(free, [free]).length === 0, 'alone, there is nothing to fly it over');
    const alto = kept('b', 'alto', [tune, free]);
    assert(inOrder([tune, free, alto]).map(({ id }) => id).join('') === 'baf', 'else the newest with rings');
});

test('own voices: every plane is flown as it was, seen together, and its rings are as kept', () => {
    const [tune, free, bass] = [flown('soprano'), flown(null, 'alto'), flown('bass')];
    assert(tune.rings === 'cccm', tune.rings);
    const met = ensemble(song, 0, [tune, free, bass]);
    assert(met.sang.join() === 'soprano,bass' && met.course.free && met.lifts.join() === '0,0,12', `${met.sang} ${met.lifts}`);
    assert(met.course.beside.length === 4 && Math.min(...met.course.beside.map(({ midi }) => midi)) === 55, 'the bass an octave up in the picture; the free voice asks for no room');
    const beside = met.setOut();
    beside.until(1.2);
    const [one, two, three] = beside.seen();
    assert(Math.abs(one.y - 67) < 1 && Math.abs(two.y - 60) < 7 && Math.abs(three.y - 55) < 1, `${one.y} ${two.y} ${three.y}`);
    beside.until(Infinity);
    assert(ringLetters(beside.state.rings) === 'cccm', ringLetters(beside.state.rings));
    assert(met.setOut(undefined, 1).seen().length === 2, 'the first is flown by whoever leads');
    assert(planesFor(3).map(({ side }) => side).join() === '-1,1,-2', 'the first away from the notes, and one on each side before two on one');
});

test('own voices: a plane beside is drawn in the middle of its own part\'s rings, however many notes the one that leads has', () => {
    const line = (key, all, more = {}) => ({ key, name: key, range: { low: 40, high: 80 }, guide: { notes: all.map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' })) }, ...more });
    const uneven = { id: 'uneven', tempo: 60, timeSignature: '4/4', chords: [], sections: [{ phrases: [[0, 12]] }], parts: [
        line('soprano', [[0, 2, 67], [2, 2, 69], [4, 2, 71], [6, 2, 72], [8, 2, 71], [10, 2, 67]], { melody: true }), line('alto', [[0, 4, 60], [4, 8, 62]]), line('bass', [[0, 6, 41], [6, 6, 43]])] };
    const sings = (key) => {
        const own = courseFrom(uneven, { line: key });
        const heard = Array.from({ length: 13 * 60 }, (_, i) => own.notes.find(({ beat, length }) => i / 60 >= beat && i / 60 < beat + length)?.midi ?? null);
        const ear = flightLine();
        heard.forEach((midi, i) => ear.hear(i * STEP, midi));
        return { v: 2, octave: 0, open: null, part: key, fork: null, forks: null, rings: 'c'.repeat(own.notes.length), ...packLine(ear.line) };
    };
    for (const [first, second] of [['alto', 'soprano'], ['soprano', 'alto'], ['soprano', 'bass']]) {
        const met = ensemble(uneven, 0, [sings(first), sings(second)]);
        const own = courseFrom(uneven, { line: second });
        const beside = met.setOut(undefined, 1);
        const middle = flightMiddle({ heightOf: (midi) => midi, unit: 1 });
        for (let at = 0; at < 11.9; at += 1 / 60) {
            beside.until(at);
            const [theirs] = beside.seen();
            const on = ringAt(theirs, theirs.flies, at);
            const note = own.notes.find(({ beat, length }) => at < beat + length);
            assert(on.note.beat === note.beat && on.midi === note.midi + met.lifts[1], `${second} beside ${first} at ${at}: on ${on.midi}, not its own ${note.midi}`);
            const height = middle.at({ sung: theirs.y, midi: on.midi, note: on.note, reach: on.reach, radius: 1, dt: 1 / 60 });
            if (at > note.beat + 1) assert(Math.abs(height - on.midi) < 0.05, `${second} beside ${first} at ${at}: in tune, it is drawn at ${height}, its note ${on.midi}`);
        }
        assert(ringAt(beside.seen()[0], beside.seen()[0].flies, 12.5) === null, 'and over, it is as high as it is sung');
    }
    const free = ensemble(uneven, 0, [sings('alto'), { ...sings('soprano'), part: null, rings: '' }]).setOut(undefined, 1).seen()[0];
    assert(ringAt(free, free.flies ?? null, 1) === null, 'one sung freely has no rings to be in');
});

test('own voices: where the music is not ready, the chords under them are sound to play, never a promise of it', async () => {
    const slow = { ...song, tempo: 2, chords: [{ beat: 0, root: 0, quality: 'maj', bass: null }] }; // too long a song for the music, so the chords play
    const tune = { ...kept('a', 'soprano'), projectId: 'p' };
    const voices = await ownFlights(slow, [tune], { but: tune }).voices({ sampleRate: 8000 });
    assert(voices.length === 1 && voices[0].under && voices[0].samples instanceof Float32Array && voices[0].samples.some(Boolean), `${voices.length} ${voices[0]?.samples?.constructor?.name}`);
});

test('own voices: what is sent with a share is only what each flight is', () => {
    const sent = flightBeside(kept('b', 'alto', [], { speaker: true, links: ['x'], before: 'y' }));
    assert(Object.keys(sent).sort().join() === 'fork,forks,from,line,octave,open,part,partId,rings,v' && sent.partId === 'b', JSON.stringify(Object.keys(sent)));
});

test('own voices: a comfortable note from the voice itself, and their level together', () => {
    const note = noteOf(flown('alto'));
    assert(note >= 60 && note <= 64, String(note));
    assert(noteOf({ from: 0, line: '' }) === null, 'nothing sung says nothing');
    assert(levelOf(1) === 1 && levelOf(2) === 1 && levelOf(4) < 0.75, 'two as they are');
});

test('own voices: gone back from, its part has what it had before any of this', () => {
    const tune = kept('a', 'soprano');
    const over = overOf([tune]);
    assert(beforeIn(null, over) === null && beforeIn({ frames: 0 }, over) === null, 'nothing');
    assert(beforeIn({ takeId: 'sing', frames: 9 }, over) === 'sing', 'a take from Sing');
    assert(beforeIn(kept('b', 'alto', [tune], { before: 'sing' }), over) === 'sing', 'sung again over the same one: not the try before');
    assert(beforeIn(kept('b', 'alto'), over) === 't-b', 'a flight of its own');
});

test('own voices: Home knows when the last was flown, only while its take is the one flown and stays', () => {
    const one = { ...kept('a', 'soprano'), recordedAt: 5 };
    assert(flownAt([one, { ...kept('b', 'alto'), recordedAt: 9 }, { frames: 4, takeId: 'sung', recordedAt: 20 }]) === 9, 'the last flown, not the last sung');
    assert(flownAt([]) === 0 && flownAt([{ ...one, takeId: 'another' }]) === 0 && flownAt([{ ...one, frames: 0 }]) === 0, 'another take, or none');
    assert(flownAt([{ ...one, flight: { ...one.flight, leaves: true } }]) === 0, 'gone back from');
});

test('own voices: two are free, the third takes Plus', () => {
    const rule = { limit: 2, since: '2026-12-21' };
    assert(!layerLimitReached(1, rule), 'the second');
    assert(layerLimitReached(2, rule)?.used === 2 && layerLimitReached(3, rule), 'the third');
    assert(!layerLimitReached(3, null) && !layerLimitReached(3, { limit: null }), 'with the switch off, none');
});

test('own voices: one kept before any of this is sung over too, in the song and at the tempo it was sung in', () => {
    const tune = kept('a', 'soprano');
    delete tune.flight.over;
    tune.projectId = 'then';
    assert(stackOf(tune, [tune]).length === 1, 'a flight with no word of what it was over');
    const had = projects.list;
    projects.list = [{ id: 'then', bpm: 72, template: { ...song, version: 1 } }];
    try {
        const sung = songOf([tune], { ...song, version: 2 });
        assert(sung.version === 1 && sung.tempo === 72, `version ${sung.version} at ${sung.tempo}`);
        assert(songOf([{ ...tune, projectId: 'gone' }], song) === song, 'with no copy of it, the song as it is');
    } finally {
        projects.list = had;
    }
    assert(noteOf(tune.flight) === middleOf(unpackLine(tune.flight)), 'the voice just heard and the kept one say the same note');
});
