// Real notes on Fly the Song's staff (js/flight-written.js; docs/kite-game-plan.md, "The staff"), for whoever has the Staff view in Sing.
import { flightWriting, partOf } from '/js/flight-written.js';
import { comesIn, flightNotes, reachFor, unitFor } from '/js/flight-notes.js';
import { staffOf } from '/js/flight-staff.js';
import { courseFrom, everyNote, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

let songs = null;
const library = () => (songs ??= fetch('/tests/templates.json').then((r) => r.json())
    .then((ids) => Promise.all(ids.map((id) => fetch(`/tests/templates/${id}.json`).then((r) => r.json()))))
    .then((all) => all.filter(({ parts }) => parts?.length)));

const song = (notes, more = {}) => ({ id: 'x', key: 'C', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, pitch, lyric = 'la']) => ({ beat, length, pitch, lyric })) }, range: { low: 60, high: 72 } }], ...more });
/** A ring as it's written, in short: w h q 8 16 32, `.` dotted, `3` a triplet's, `~` tied on, `)` sliding on. */
const said = (heads) => heads.map(({ glyph, flag, dot, triplet, ties, slides }) => `${{ whole: 'w', half: 'h', black: flag ? flag[0].match(/\d+/)[0] : 'q' }[glyph]}${dot ? '.' : ''}${triplet ? '3' : ''}${ties ? '~' : ''}${slides ? ')' : ''}`).join(' ');
function written(template) {
    const { headsOf } = flightWriting(template);
    return courseFrom(template).notes.map((note) => said(headsOf(note)));
}

test('flight written: each value as the sheet music has it, split at the bar lines and tied', () => {
    const rows = [
        ['4/4', [[0, 4], [4, 3], [7, 1], [8, 2], [10, 1.5], [11.5, 0.5]], 'w|h.|q|h|q.|8'],
        ['4/4', [[0, 0.75], [0.75, 0.25], [1, 0.5], [2, 0.3333], [2.3333, 0.6667]], '8.|16|8|83|q3'],
        ['4/4', [[3, 3], [6, 2.5]], 'q~ h|h~ 8'],
        ['3/4', [[0, 1], [1, 0.666667], [1.666667, 0.333333], [2, 0.5], [2.5, 0.166667], [2.666667, 0.333333]], 'q|q3|83|8.3|163|83'], // inside a triplet a dotted eighth is a triplet's too
        ['2/4', [[0, 0.333333], [0.333333, 0.833333], [1.166667, 0.833333]], '83|q3~ 163|163~ q3'], // over the beat
        ['6/8', [[0, 1], [1, 0.6667], [1.6667, 0.3333], [2, 2], [4, 1.6667]], 'q.|q|8|h.|h~ 8'], // a beat is a dotted quarter
        ['9/8', [[0, 3], [3, 0.5], [3.5, 0.166667], [3.666667, 0.333333], [4, 2]], 'h.~ q.|8.|16|8|h.'],
        ['12/8', [[0, 4]], 'w.'],
    ];
    for (const [timeSignature, notes, want] of rows) {
        const got = written(song(notes.map(([beat, length], i) => [beat, length, 60 + 2 * (i % 5)]), { timeSignature })).join('|');
        assert(got === want, `${timeSignature}: ${got}, not ${want}`);
    }
    assert(written(song([[0, 1, 60], [1, 4, 62]], { pickupBeats: 1 })).join('|') === 'q|w', 'its bars begin after the pickup');
    assert(written(song([[0, 4, 60], [4, 4, 62]], { meters: [{ beat: 4, timeSignature: '3/4' }] })).join('|') === 'w|h.~ q', 'and follow a new time signature');
});

test('flight written: a syllable that slides has a head for each pitch, and two on one pitch are two notes', () => {
    assert(written(song([[0, 0.5, 60], [0.5, 0.5, 64, null], [1, 1, 62]])).join('|') === '8) 8|q', 'a slide');
    assert(written(song([[0, 1, 60], [1, 1, 60], [2, 1, 67]])).join('|') === 'q q|q', 'Twin-kle');
});

test('flight written: every part in the library adds up, and the note to sing and the next are always there whole on any phone', async () => {
    let [least, short, all] = [1, 0, 0];
    for (const template of await library()) for (const part of template.parts) {
        if (!part.guide?.notes?.some((note) => Number.isFinite(note.pitch))) continue;
        const course = courseFrom(template, { line: part.key });
        const staff = staffOf(course);
        const writing = flightWriting(template);
        const about = (note, size) => ({ heads: writing.headsOf(note), size, wide: (range) => writing.widthOf(writing.headsOf(note), range, staff) });
        course.notes.forEach((note, i) => {
            const heads = writing.headsOf(note);
            const where = `${template.id} ${part.key} ${note.beat}`;
            const long = heads.reduce((sum, { beat, until }) => sum + until - beat, 0);
            const want = everyNote([note]).length > 1 || note.sung ? long : note.length;
            assert(heads.length && Math.abs(long - want) < 0.01 && heads.every(({ ties, slides }, k) => !(ties || slides) || k < heads.length - 1), `${where}: ${said(heads)}`);
            const next = course.notes[i + 1];
            if (!next) return;
            for (const [width, height] of [[320, 640], [360, 780], [390, 844], [430, 932]]) {
                const unit = unitFor(width, height, 0);
                const room = reachFor(width, height) - 4 * unit;
                const [first, second] = [about(note, 1), about(next, 0.34 + 0.66 * 0.62)];
                for (const beat of [note.beat - 1, note.beat, note.beat + note.length * 0.9]) {
                    const fit = writing.fitted(first, second, { room, gap: 7 * unit, space: 17.5 * unit, beat });
                    const wide = (first.wide(fit.first) + second.wide(fit.next) * second.size) * 17.5 * unit * fit.scale + 7 * unit;
                    assert(wide <= room + 0.01, `${where} on ${width}: ${wide} px in ${room}`);
                    const now = heads.findLastIndex((head) => head.beat <= beat + 1e-6);
                    assert(fit.next.from === 0 && fit.next.to >= 1 && fit.first.from <= Math.max(0, now) && fit.first.to > Math.max(0, fit.first.from), `${where} on ${width}: ${JSON.stringify(fit)}`);
                    if (width === 390) [least, short, all] = [Math.min(least, fit.scale), short + (fit.first.to < heads.length || fit.next.to < second.heads.length), all + 1];
                }
            }
        });
    }
    assert(least > 0.5, `never too small to read: ${least}`);
    assert(short / all < 0.2, `most are written in full: ${short} of ${all} are not`);
});

/** The staff as it's drawn at `beat`: every piece, `{ kind, how, from, to, top, bottom }` in px. */
function drawnAt(template, { beats, width = 390, height = 844, options = {}, still = true, lane = 0, right = 0 }) {
    const course = courseFrom(template, options);
    const staff = staffOf(course);
    const levelOf = (step) => 600 - step * 50;
    const notes = flightNotes({ uTrue: { value: 0 }, uClef: { value: 0 } }, course, { keep: (one) => one, still, written: flightWriting(template) });
    const state = flight(course);
    state.lane = lane;
    for (const beat of beats) notes.update({ state, beat, width, height, right, heightOf: (midi) => levelOf(staff.stepOf(midi)), levelOf, staff, dt: 1 / 60 });
    const { position, aLook } = notes.mesh.geometry.attributes;
    return {
        course,
        all: Array.from({ length: notes.mesh.geometry.drawRange.count / 6 }, (_, i) => {
            const [xs, ys] = [[0, 1, 2, 3].map((j) => ((position.getX(i * 4 + j) + 1) / 2) * width), [0, 1, 2, 3].map((j) => ((1 - position.getY(i * 4 + j)) / 2) * height)];
            return { kind: aLook.getX(i * 4), how: Math.round(aLook.getW(i * 4)), strength: aLook.getY(i * 4), from: Math.min(...xs), to: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
        }),
    };
}
const settled = (beat) => Array.from({ length: 90 }, () => beat);

test('flight written: on the staff, the clef stays, the next note is after the one to sing, and all of it is in the picture', () => {
    const template = song([[0, 5, 67], [5, 5, 64], [10, 1, 72]], { pickupBeats: 1, key: 'G' });
    for (const [width, height, right] of [[320, 640, 0], [390, 844, 0], [844, 390, 44], [1440, 900, 0]]) for (const beat of [-1, 2, 5.5]) {
        const { all } = drawnAt(template, { beats: settled(beat), width, height, right });
        const begins = width - right - reachFor(width, height, right);
        assert(all.some(({ kind, strength }) => kind === 5 && strength > 0.4), `${width} at ${beat}: the clef`);
        const notes = all.filter(({ kind, how }) => kind >= 7 && how === 1);
        assert(notes.length > 2 && notes.every(({ from }) => from > begins - 17), `${width} at ${beat}: after the staff's start: ${notes.length}, ${Math.min(...notes.map(({ from }) => from)) - begins}`);
        assert(all.filter(({ kind }) => kind === 8).every(({ to }) => to < width - right + 6), `${width} at ${beat}: none cut by the edge`);
    }
});

test('flight written: a harmony is the other voice on the staff, in its own paint with its stems the other way', () => {
    const template = song([[0, 1, 72], [1, 1, 74], [2, 1, 72], [3, 1, 71]]);
    template.parts.push({ key: 'alto', range: { low: 55, high: 72 }, guide: { notes: [[0, 1, 64], [1, 1, 65], [2, 1, 64], [3, 1, 62]].map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' })) } });
    const { all, course } = drawnAt(template, { beats: settled(0.5), options: { harmony: true } });
    assert(course.forks.length > 0, 'there is a harmony');
    const stems = (how) => all.filter((one) => one.kind === 8 && one.how === how);
    assert(stems(3).length > 0 && stems(1).length > 0, 'both are written');
    const heads = (how) => all.filter((one) => one.kind === 7 && one.how === how);
    assert(stems(1)[0].top < heads(1)[0].top + 60 && stems(3)[0].bottom > heads(3)[0].bottom - 60 && stems(1)[0].top < stems(3)[0].top, 'the upper one up, the lower one down');
});

test('flight written: a long tied note waiting its turn is written in full once it is the one to sing', () => {
    const template = song([[0, 3, 60], [3, 5, 67], [8, 1, 64]]);
    const heads = (beats) => drawnAt(template, { beats, width: 320, height: 640, still: false }).all.filter(({ kind, how }) => kind === 9 && how === 1).length;
    assert(heads(settled(0.5)) >= 1, 'its tie runs on');
    assert(comesIn(0) === 1 && heads(settled(3.2)) >= 1, 'and is there as it is sung');
});

test('flight written: two voices written with different numbers of heads each show the heads that sound together, and never none', () => {
    const tune = [{ beat: 0, until: 1 }, { beat: 1, until: 2 }, { beat: 2, until: 4 }];
    const held = [{ beat: 0, until: 4 }];
    const two = [{ beat: 0, until: 2 }, { beat: 2, until: 4 }];
    const of = (heads, from, to) => Object.values(partOf(heads, { from, to }, tune)).join();
    assert(of(tune, 1, 2.5) === '1,2.5', 'its own range as it is');
    assert(of(held, 0, 3) === '0,1' && of(held, 2, 3) === '0,1', 'one held head stays while the other moves on');
    assert(of(two, 0, 2) === '0,1' && of(two, 0, 3) === '0,2' && of(two, 2, 3) === '1,2', 'the head that sounds with them');
});
