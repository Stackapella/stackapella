// Metre changes (docs/meters-plan.md): a song whose time signature changes has its bar lines, accents, count-in, staff,
// printed score and exports where its bars fall. The fixture is the parked Here We Come A-wassailing: verse 1 in 6/8,
// two chorus phrases in 4/4, verse 2 begun in 6/8 again (web/tests/fixtures/wassail-meters.json). A song with no
// `meters` takes exactly the old path.
import { Engine } from '/engine/engine.js';
import { toMidi } from '/js/midi.js';
import { gridFor } from '/js/creator.js';
import { countInBeats, countNow, courseFrom } from '/js/kite-game.js';
import { barsOf, DIVISIONS, measuresOf, quartersAt, toMusicXML, valuesFor } from '/js/musicxml.js';
import { withClicks } from '/js/practice.js';
import { barsPerSystem, printLayout } from '/js/print-score.js';
import { staffLayout } from '/js/sing.js';
import { validateTemplate } from '/js/templates.js';
import { barAt, barLines, bars, beatsPerBar, compound, meterAt } from '/js/theory.js';
import { assert, test } from './harness.js';

const fixture = () => fetch('/tests/fixtures/wassail-meters.json').then((r) => r.json());
const oldDownbeat = (beat, perBar, pickup) => (((beat - pickup) % perBar) + perBar) % perBar === 0;

test('meters: a song in one metre has its bar lines where they always were, count-in included', () => {
    for (const timeSignature of ['4/4', '3/4', '6/8', '2/4', '9/8', '12/8']) {
        const perBar = beatsPerBar(timeSignature);
        for (const pickupBeats of [0, 1, perBar - 1].filter((p) => p >= 0 && p < perBar)) {
            for (let beat = -2 * perBar; beat < 6 * perBar; beat++) {
                const bar = barAt({ timeSignature, pickupBeats }, beat);
                assert(bar.downbeat === oldDownbeat(beat, perBar, pickupBeats), `${timeSignature} pickup ${pickupBeats} beat ${beat}: ${JSON.stringify(bar)}`);
                assert(bar.beats === perBar && bar.timeSignature === timeSignature, `${timeSignature} beat ${beat}: ${JSON.stringify(bar)}`);
            }
        }
    }
});

test('meters: two changes, the bars run in each metre from where it starts', async () => {
    const song = await fixture();
    const list = bars(song, 40).map((b) => `${b.start}:${b.beats}:${b.timeSignature}`);
    const want = [0, 2, 4, 6, 8, 10, 12, 14].map((s) => `${s}:2:6/8`).concat([16, 20, 24, 28].map((s) => `${s}:4:4/4`), [32, 34, 36, 38].map((s) => `${s}:2:6/8`));
    assert(list.join() === want.join(), list.join());
    assert(meterAt(song, 15.5) === '6/8' && meterAt(song, 16) === '4/4' && meterAt(song, 31) === '4/4' && meterAt(song, 32) === '6/8', 'meterAt');
    assert(barAt(song, 22).start === 20 && !barAt(song, 22).downbeat && barAt(song, 24).downbeat, 'a 4/4 bar');
    assert(barAt(song, -1).start === -2 && barAt(song, -2).downbeat, 'the count-in before the song runs in its first metre');
    // A pickup: the short first bar, then the metre's bars from the pickup.
    const pickup = { timeSignature: '3/4', pickupBeats: 1, meters: [{ beat: 7, timeSignature: '2/4' }] };
    assert(bars(pickup, 11).map((b) => `${b.start}:${b.beats}`).join() === '0:1,1:3,4:3,7:2,9:2', bars(pickup, 11).map((b) => `${b.start}:${b.beats}`).join());
});

test('meters: the song check takes the fixture, and refuses a change off a bar line, out of order or to the same metre', async () => {
    const song = await fixture();
    validateTemplate(structuredClone(song)); // throws on a problem
    const refuses = (meters, what) => {
        let error = null;
        try {
            validateTemplate({ ...structuredClone(song), meters });
        } catch (e) {
            error = e;
        }
        assert(error, `took ${what}`);
    };
    refuses([{ beat: 15, timeSignature: '4/4' }], 'a change mid-bar (6/8 bars at even beats)');
    refuses([{ beat: 16, timeSignature: '4/4' }, { beat: 10, timeSignature: '6/8' }], 'changes out of order');
    refuses([{ beat: 16, timeSignature: '6/8' }], 'a change to the same metre');
    refuses([{ beat: 16, timeSignature: '5/4' }], 'a metre the app has no beat for');
    refuses([], 'an empty list');
    refuses([{ beat: 16, timeSignature: '4/4' }, { beat: 30, timeSignature: '6/8' }], 'a change mid 4/4 bar');
});

test("meters: the engine accents each metre's bar lines, and counts in the metre it leads into", async () => {
    const song = await fixture();
    const grid = { beatsPerBar: 2, pickupBeats: 0, meters: song.meters, timeSignature: song.timeSignature };
    const accents = [];
    for (let beat = 0; beat < 40; beat++) if (Engine.prototype.isBarLine(beat, grid)) accents.push(beat);
    assert(accents.join() === [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 34, 36, 38].join(), accents.join());
    // One metre: the old grid, untouched.
    const plain = { beatsPerBar: 3, pickupBeats: 1, meters: null };
    for (let beat = -3; beat < 12; beat++) assert(Engine.prototype.isBarLine(beat, plain) === oldDownbeat(beat, 3, 1), `plain ${beat}`);
    // Recording from the chorus (beat 16, a 4/4 bar) with a bar's count-in: four clicks, the first accented, as play() lays them.
    const bar = barAt(song, 16);
    const countGrid = { beatsPerBar: bar.beats, pickupBeats: bar.start, meters: null };
    const clicks = [12, 13, 14, 15].map((b) => (Engine.prototype.isBarLine(b, countGrid) ? 'A' : 'n')).join('');
    assert(bar.beats === 4 && clicks === 'Annn', `${bar.beats} ${clicks}`);
});

test("meters: the practice track's clicks accent the bar lines as they change", async () => {
    const song = await fixture();
    const sampleRate = 1000;
    const beatSeconds = 0.1; // 100 samples a beat
    const silent = { channels: [new Float32Array(40 * 100)], sampleRate };
    const out = withClicks(silent, { beatSeconds, beatsPerBar: 2, pickupBeats: 0, meters: song.meters, timeSignature: song.timeSignature, accent: new Float32Array([1]), normal: new Float32Array([0.25]) });
    const lead = 2 * 100; // a bar of count-in before the song
    const accented = [];
    for (let beat = 0; beat < 40; beat++) if (out.channels[0][lead + beat * 100] > 0.4) accented.push(beat);
    assert(accented.join() === [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 34, 36, 38].join(), accented.join());
});

test('meters: the staff draws bar lines where the bars fall, and writes the new time signature', async () => {
    const song = await fixture();
    const notes = song.parts[0].guide.notes.filter((n) => n.beat >= 12 && n.beat < 22);
    const laid = staffLayout(notes, { key: song.key, beatsPerBar: 2, pickupBeats: 0, timeSignature: song.timeSignature, meters: song.meters });
    assert(laid.bars.join() === '14,16,20', laid.bars.join());
    assert(laid.changes.length === 1 && laid.changes[0].beat === 16 && laid.changes[0].timeSignature === '4/4', JSON.stringify(laid.changes));
    // Without meters: every second beat, as before (18 among them, where the chorus has none), and nothing written.
    const plain = staffLayout(notes, { key: song.key, beatsPerBar: 2, pickupBeats: 0 });
    assert(plain.bars.every((b, i) => b === 14 + 2 * i) && plain.bars.includes(18) && plain.changes.length === 0, plain.bars.join());
});

test('meters: MusicXML writes each bar in its own metre, with the time signature and tempo where it changes', async () => {
    const song = await fixture();
    assert(quartersAt(song, 16) === 24 && quartersAt(song, 32) === 40 && quartersAt(song, 34) === 43, `${quartersAt(song, 16)} ${quartersAt(song, 32)} ${quartersAt(song, 34)}`);
    const list = barsOf(song);
    assert(list.length === 16, `${list.length} bars`);
    assert(list.slice(0, 8).every((b) => b.length === 3 * DIVISIONS) && list.slice(8, 12).every((b) => b.length === 4 * DIVISIONS) && list.slice(12).every((b) => b.length === 3 * DIVISIONS), JSON.stringify(list.map((b) => b.length)));
    const xml = toMusicXML(song);
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const first = doc.querySelector('part');
    const times = [...first.querySelectorAll('measure')].map((m, i) => (m.querySelector('time') ? `${i}:${m.querySelector('beats').textContent}/${m.querySelector('beat-type').textContent}` : null)).filter(Boolean);
    assert(times.join() === '0:6/8,8:4/4,12:6/8', times.join());
    assert(first.querySelectorAll('metronome').length === 3, 'a tempo mark at the start and each change');
    // Every measure's notes fill it exactly (no note spills over a changed bar line).
    for (const part of doc.querySelectorAll('part')) {
        [...part.querySelectorAll('measure')].forEach((m, i) => {
            const sum = [...m.querySelectorAll('note')].filter((n) => !n.querySelector('chord')).reduce((s, n) => s + Number(n.querySelector('duration').textContent), 0);
            assert(sum === list[i].length, `${part.id} measure ${i}: ${sum} of ${list[i].length}`);
        });
    }
});

test('meters: MIDI marks each change with its time signature and tempo', async () => {
    const song = await fixture();
    const bytes = toMidi(song);
    const found = [];
    for (let i = 0; i + 3 < bytes.length; i++) if (bytes[i] === 0xff && bytes[i + 1] === 0x58 && bytes[i + 2] === 4) found.push(`${bytes[i + 3]}/${2 ** bytes[i + 4]}`);
    assert(found.join() === '6/8,4/4,6/8', found.join());
    let tempos = 0;
    for (let i = 0; i + 2 < bytes.length; i++) if (bytes[i] === 0xff && bytes[i + 1] === 0x51 && bytes[i + 2] === 3) tempos++;
    assert(tempos === 3, `${tempos} tempo events`);
});

test("meters: the printed score writes the new time signature at the changed bars, and what the beat was", async () => {
    const song = await fixture();
    const layout = printLayout(song, { partKeys: ['soprano'] });
    const changed = layout.systems.flatMap((s) => s.bars.filter((b) => b.time).map((b) => `${b.index}:${b.time.beats}/${b.time.beatType}:${b.time.from}>${b.time.to}`));
    assert(changed.join() === '8:4/4:dotted>plain,12:6/8:plain>dotted', changed.join());
    // Each note sits inside its bar, after the room for a time signature.
    for (const sys of layout.systems) {
        for (const st of sys.staves) {
            for (const item of st.items) {
                const bar = sys.bars.find((b) => item.x >= b.x && item.x <= b.x + b.width);
                assert(bar, `a note at ${item.x} outside every bar`);
                if (bar.time) assert(item.x > bar.x + 18, `a note on the time signature at bar ${bar.index}`);
            }
        }
    }
});

test('meters: the Notes view\'s bar lines fall where the bars do, after a pickup and as the metre changes, bar 1 the first whole one', () => {
    const at = (song, to) => barLines(song, to).map((b) => `${b.number}@${b.beat}`).join(' ');
    assert(at({ timeSignature: '4/4', pickupBeats: 1, meters: [{ beat: 9, timeSignature: '3/4' }, { beat: 12, timeSignature: '4/4' }] }, 16) === '1@1 2@5 3@9 4@12', 'a pickup, then 3/4 and back');
    assert(at({ timeSignature: '3/4', pickupBeats: 1 }, 8) === '1@1 2@4 3@7' && at({ timeSignature: '4/4' }, 8) === '1@0 2@4', 'one metre, with a pickup and without');
});

test('meters: 12/8 is four dotted-quarter beats a bar, in the bar lines, the check, the print, MusicXML and MIDI', () => {
    const notes = Array.from({ length: 16 }, (_, i) => ({ beat: i, length: 1, pitch: 60 + (i % 5) }));
    const song = {
        id: 'lacrimosa-test', version: 1, reviewed: true, title: 'Twelve Eight', description: '', difficulty: 'advanced', genre: ['classical'], tempo: 50, key: 'Dm',
        timeSignature: '12/8', pickupBeats: 0, credits: { words: '', tune: '', arrangement: '' }, licence: { words: 'Public domain', tune: 'Public domain', arrangement: 'CC0', recordings: 'CC0', checked: null },
        sections: [], parts: [{ key: 'soprano', name: 'Soprano', melody: true, range: { low: 55, high: 79 }, guide: { type: 'notes', notes } }],
    };
    assert(beatsPerBar('12/8') === 4, 'four beats');
    assert(barLines(song, 16).map((b) => b.beat).join() === '0,4,8,12', barLines(song, 16).map((b) => b.beat).join());
    validateTemplate(structuredClone(song));
    const layout = printLayout(song, { partKeys: ['soprano'] });
    assert(layout.time.beats === 12 && layout.time.beatType === 8, JSON.stringify(layout.time));
    assert(layout.systems.reduce((n, s) => n + s.bars.length, 0) === 4, 'four bars printed');
    const xml = toMusicXML(song);
    assert(xml.includes('<beats>12</beats><beat-type>8</beat-type>') && (xml.match(/<measure /g) ?? []).length === 4, 'MusicXML: 12/8, four measures');
    assert(xml.includes('<beat-unit-dot/>'), 'the tempo in dotted quarters');
    assert(toMidi(song) instanceof Uint8Array || toMidi(song)?.length > 0, 'MIDI writes');
});

test('meters: 9/8 is three dotted-quarter beats a bar, in the bar lines, the check, the clicks, the staff, the print, MusicXML and MIDI', async () => {
    const song = await (await fetch('/tests/fixtures/nine-eight.json')).json();
    assert(beatsPerBar('9/8') === 3 && compound('9/8') && gridFor('9/8') === 1 / 3, 'three beats, each three eighths');
    assert(barLines(song, 25).map((b) => `${b.number}@${b.beat}`).join(' ') === '1@1 2@4 3@7 4@10 5@13 6@16 7@19 8@22', 'its bar lines, after the pickup');
    validateTemplate(structuredClone(song));
    let refused = null;
    try {
        validateTemplate({ ...structuredClone(song), pickupBeats: 3 });
    } catch (e) {
        refused = e;
    }
    assert(refused, 'a pickup of a whole bar is refused');
    // The count-in: a bar, "1 2 3", its first beat accented, in the app and in the practice track; and the app's clicks after it.
    assert(countInBeats('9/8') === 3, 'counts 1 2 3');
    const course = courseFrom(song);
    assert([-3, -2, -1, 0].map((beat) => countNow(course, beat)).join() === '1,2,3,', `Fly the Song counts ${[-3, -2, -1, 0].map((beat) => countNow(course, beat))}`);
    const grid = { beatsPerBar: beatsPerBar(song.timeSignature), pickupBeats: song.pickupBeats, meters: null };
    assert([1, 2, 3, 4, 5, 6, 7].map((b) => (Engine.prototype.isBarLine(b, grid) ? 'A' : 'n')).join('') === 'AnnAnnA', 'the clicks');
    const out = withClicks({ channels: [new Float32Array(25 * 100)], sampleRate: 1000 }, { beatSeconds: 0.1, beatsPerBar: 3, pickupBeats: 1, accent: new Float32Array([1]), normal: new Float32Array([0.25]) });
    assert(out.channels[0].length === 28 * 100, `three beats before the song: ${out.channels[0].length}`);
    // The staff's bar lines, and the notes' real values: no "3" anywhere, a dotted eighth where there's one, a whole bar's note tied.
    const notes = song.parts[0].guide.notes;
    const laid = staffLayout(notes.slice(0, 13), { key: song.key, beatsPerBar: 3, pickupBeats: 1 });
    assert(laid.bars.join() === '1,4,7', `the staff's bar lines: ${laid.bars}`);
    const bars = barsOf(song);
    assert(bars.length === 9 && bars[0].length === 36 && bars.slice(1).every((b) => b.length === 108), JSON.stringify(bars));
    const NAMES = { whole: 'w', half: 'h', quarter: 'q', eighth: '8', '16th': '16' };
    const said = measuresOf(song.parts[0], song, bars).map((m) => m.items.map((i) => `${NAMES[i.type]}${i.dot ? '.' : ''}${i.triplet ? '3' : ''}${i.tieOut ? '~' : ''}`).join(' '));
    assert(said[0] === '8 8 8' && said[1] === 'q. q 8 8. 16 8' && said[2] === 'h. 8 8 8' && said[3] === 'q. q. q.' && said[8] === 'h.~ q.', said.join(' | '));
    assert(barsPerSystem('9/8') === 3, `${barsPerSystem('9/8')} bars a system`);
    const layout = printLayout(song);
    assert(layout.time.beats === 9 && layout.time.beatType === 8 && layout.systems.every((s) => s.staves.every((st) => !st.triplets.length)), 'printed in 9/8, with no "3"');
    assert(layout.systems.reduce((n, s) => n + s.bars.length, 0) === 9, 'every bar printed');
    const doc = new DOMParser().parseFromString(toMusicXML(song), 'application/xml');
    const part = doc.querySelector('part');
    assert(part.querySelector('time beats').textContent === '9' && part.querySelector('time beat-type').textContent === '8' && part.querySelector('beat-unit-dot') && !doc.querySelector('time-modification'), 'MusicXML: 9/8, a dotted-quarter beat, no triplets');
    assert(part.querySelector('sound').getAttribute('tempo') === '90', '60 dotted quarters a minute are 90 quarters');
    for (const [i, m] of [...part.querySelectorAll('measure')].entries()) {
        const sum = [...m.querySelectorAll('note > duration')].reduce((s, d) => s + Number(d.textContent), 0);
        assert(sum === bars[i].length, `measure ${i}: ${sum}`);
    }
    const bytes = toMidi(song);
    const at = bytes.findIndex((b, i) => b === 0xff && bytes[i + 1] === 0x58);
    assert(bytes[at + 3] === 9 && 2 ** bytes[at + 4] === 8 && bytes[at + 5] === 36, 'MIDI: 9/8, a click a dotted quarter');
});

test('meters: a bar held in 12/8 is a dotted whole, and three beats of it a dotted half and a dotted quarter', () => {
    const said = (d) => valuesFor(d, true).map((v) => `${v.type}${v.dot ? '.' : ''}`).join(' ');
    assert(said(144) === 'whole.' && said(108) === 'half. quarter.' && said(96) === 'half. quarter' && said(72) === 'half.' && said(36) === 'quarter.', [144, 108, 96, 72, 36].map(said).join(', '));
    assert(valuesFor(96).map((v) => v.type).join() === 'whole', 'and in 4/4 a whole note is a whole note');
    for (let d = 3; d <= 288; d++) assert(valuesFor(d, true).reduce((s, v) => s + v.d, 0) === d, `values for ${d}`);
});
