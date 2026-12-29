// Printed bar numbers (contract/schemas/template.json `barNumbers`): a song that starts partway through the composer's
// score, or sings a left-out interlude as one bar's rest, numbers its bars as the singer's printed copy does (For Unto
// Us's bar 1 is Prout's 7), everywhere a bar number shows: the printed score and song pages, Sing's Notes lane and the
// studio (barLines), and the MusicXML download. A song without it counts 1, 2, 3 as before.
import { t } from '/js/i18n.js';
import { toMusicXML } from '/js/musicxml.js';
import { printLayout } from '/js/print-score.js';
import { validateTemplate } from '/js/templates.js';
import { printedBarLines } from '/js/bars.js';
import { barLines, numberBars } from '/js/theory.js';
import { StudioView } from '/js/views/studio.js';
import { assert, test } from './harness.js';

const song = () => fetch('/templates/amazing-grace.json').then((r) => r.json());

test('bar numbers: counted on from each mark, a mark off a bar line counting for nothing', () => {
    const s = { timeSignature: '4/4', pickupBeats: 1, barNumbers: [{ beat: 1, bar: 7 }, { beat: 13, bar: 20 }] };
    assert(numberBars(s, [1, 5, 9, 13, 17]).join() === '7,8,9,20,21', numberBars(s, [1, 5, 9, 13, 17]).join());
    assert(numberBars({ timeSignature: '4/4' }, [0, 4, 8]).join() === '1,2,3', 'none: 1, 2, 3');
    assert(numberBars({ barNumbers: [{ beat: 6, bar: 40 }] }, [0, 4, 8]).join() === '1,2,3', 'off a bar line');
    const at = (x, to) => barLines(x, to).map((b) => `${b.number}@${b.beat}`).join(' ');
    assert(at(s, 20) === '7@1 8@5 9@9 20@13 21@17', at(s, 20));
    assert(at({ timeSignature: '4/4', pickupBeats: 1 }, 9) === '1@1 2@5', 'the Notes lane without marks');
});

test('bar numbers: the printed score and the download carry them; the first system says its number when it isn\'t 1', async () => {
    const plain = await song();
    const pickup = plain.pickupBeats ?? 0;
    const marked = { ...plain, barNumbers: [{ beat: pickup, bar: 7 }] };
    const numbers = (t) => printLayout(t).systems.map((s) => s.barNumber);
    const before = numbers(plain);
    const after = numbers(marked);
    assert(before[0] === null, 'bar 1 says nothing');
    after.forEach((n, i) => {
        if (i === 0) assert(n === (pickup ? null : 7), `the first system: ${n}`);
        else assert(n === before[i] + 6, `system ${i}: ${n}, was ${before[i]}`);
    });
    const measures = (t) => [...toMusicXML(t).matchAll(/<measure number="(\d+)"/g)].map((m) => +m[1]);
    const was = measures(plain);
    const now = measures(marked);
    assert(now.length === was.length && now.every((n, i) => n === was[i] + 6), `${was.slice(0, 4)} > ${now.slice(0, 4)}`);
});

test('bar numbers: the song check takes good marks, and refuses one off a bar line, in the pickup, out of order or falling', async () => {
    const plain = await song();
    const pickup = plain.pickupBeats ?? 0;
    validateTemplate({ ...plain, barNumbers: [{ beat: pickup, bar: 7 }, { beat: pickup + 8 * 3, bar: 40 }] });
    const refused = (barNumbers) => {
        try {
            validateTemplate({ ...plain, barNumbers });
            return false;
        } catch {
            return true;
        }
    };
    const per = { '3/4': 3, '4/4': 4, '6/8': 2, '2/4': 2 }[plain.timeSignature] ?? 4;
    assert(refused([{ beat: pickup + 1, bar: 7 }]) || per === 1, 'off a bar line');
    assert(!pickup || refused([{ beat: 0, bar: 7 }]), 'in the pickup');
    assert(refused([{ beat: pickup + per, bar: 7 }, { beat: pickup, bar: 9 }]), 'out of order');
    assert(!refused([{ beat: pickup, bar: 7 }, { beat: pickup + per, bar: 7 }, { beat: pickup + 2 * per, bar: 7 }]), 'the same bar again, for as long as it lasts');
    assert(refused([{ beat: pickup, bar: 7 }, { beat: pickup + per, bar: 6 }]), 'falling');
    assert(refused([{ beat: pickup, bar: 7 }, { beat: pickup, bar: 7 }]), 'the same beat twice');
    assert(refused([{ beat: pickup, bar: 0 }]) && refused([]), 'bar 0, or an empty list');
});

// Slow printed bars written here as two or four of ours (Handel's in Since by Man Came Death): 3/4 to beat 42, then 4/4.
const RUN = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6, 7];

/** Two parts through the slow bars and three of 4/4 after them, a note a beat. */
function slowBars() {
    const notes = (pitch) => Array.from({ length: 54 }, (_, beat) => ({ beat, length: 1, pitch, lyric: 'la' }));
    return {
        id: 'slow-bars', title: 'Slow bars', tempo: 60, key: 'Am', timeSignature: '3/4', pickupBeats: 0, chords: [],
        meters: [{ beat: 42, timeSignature: '4/4' }],
        barNumbers: RUN.map((bar, i) => ({ beat: i * 3, bar })),
        parts: [{ key: 'soprano', name: 'Soprano', melody: true, guide: { type: 'notes', notes: notes(69) } }, { key: 'alto', name: 'Alto', guide: { type: 'notes', notes: notes(64) } }],
    };
}

test('bar numbers: a slow printed bar written as several shows its number on each, and the count goes on after it', async () => {
    const plain = await song();
    const s = slowBars();
    validateTemplate({ ...plain, timeSignature: '3/4', pickupBeats: 0, meters: s.meters, barNumbers: s.barNumbers });
    const lines = barLines(s, 54);
    assert(lines.map((b) => b.number).join() === [...RUN, 8, 9].join(), lines.map((b) => b.number).join());
    const starts = printedBarLines(s, 54).map((b) => `${b.number}@${b.beat}`).join(' ');
    assert(starts === '1@0 2@6 3@12 4@18 5@24 6@30 7@42 8@46 9@50', starts);
    const systems = printLayout(s, { perSystem: 4 }).systems;
    const all = [...RUN, 8, 9];
    systems.forEach((sys, i) => {
        const n = all[sys.bars[0].index];
        assert(sys.barNumber === (i === 0 ? null : n), `system ${i}: ${sys.barNumber}, its first bar is ${n}`);
    });
    assert(systems.length > 2, 'a few systems');
});

test('bar numbers: in a download, a bar with the number before it is implicit, in every part, and no other is', () => {
    const measures = (xml) => [...xml.matchAll(/<measure number="(\d+)"( implicit="yes")?>/g)].map((m) => m[1] + (m[2] ? 'i' : ''));
    const part = '1 1i 2 2i 3 3i 4 4i 5 5i 6 6i 6i 6i 7 8 9';
    const got = measures(toMusicXML(slowBars())).join(' ');
    assert(got === `${part} ${part}`, got);
    const unmarked = { ...slowBars(), barNumbers: undefined };
    assert(!toMusicXML(unmarked).includes('implicit'), 'no repeats, nothing implicit');
    const pickup = { ...unmarked, meters: undefined, pickupBeats: 1, barNumbers: [{ beat: 1, bar: 7 }, { beat: 4, bar: 7 }] };
    assert(measures(toMusicXML(pickup)).slice(0, 4).join(' ') === '6i 7 7i 8', 'after a pickup');
});

test('bar numbers: the studio labels a printed bar once, and counts its beats on through it', () => {
    const { barSeconds, barsSong, marks, barBeat } = StudioView.computed;
    const template = slowBars();
    const vm = { project: { timeSignature: '3/4', bpm: 60, template }, pickup: 0, length: 54, beatSeconds: 1, box: { width: 4000 } };
    vm.barSeconds = barSeconds.call(vm);
    vm.barsSong = barsSong.call(vm);
    const labels = marks.call(vm).map((m) => `${m.label}@${m.at}`).join(' ');
    assert(labels === '1@0 2@6 3@12 4@18 5@24 6@30 7@42 8@46 9@50', labels);
    const said = Array.from({ length: 54 }, (_, position) => barBeat.call({ ...vm, position }));
    assert(new Set(said).size === 54, 'every beat has a place of its own');
    const place = (bar, beat) => t('studio.barBeat', { bar, beat });
    for (const [at, bar, beat] of [[0, 1, 1], [3, 1, 4], [5, 1, 6], [6, 2, 1], [30, 6, 1], [41, 6, 12], [42, 7, 1], [46, 8, 1], [53, 9, 4]]) {
        assert(said[at] === place(bar, beat), `beat ${at}: ${said[at]}`);
    }
});
