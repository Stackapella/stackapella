// Printed bar numbers (contract/schemas/template.json `barNumbers`): a song that starts partway through the composer's
// score, or sings a left-out interlude as one bar's rest, numbers its bars as the singer's printed copy does (For Unto
// Us's bar 1 is Prout's 7), everywhere a bar number shows: the printed score and song pages, Sing's Notes lane and the
// studio (barLines), and the MusicXML download. A song without it counts 1, 2, 3 as before.
import { toMusicXML } from '/js/musicxml.js';
import { printLayout } from '/js/print-score.js';
import { validateTemplate } from '/js/templates.js';
import { barLines, numberBars } from '/js/theory.js';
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

test('bar numbers: the song check takes good marks, and refuses one off a bar line, in the pickup, out of order or not rising', async () => {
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
    assert(refused([{ beat: pickup, bar: 7 }, { beat: pickup + per, bar: 7 }]), 'not rising');
    assert(refused([{ beat: pickup, bar: 0 }]) && refused([]), 'bar 0, or an empty list');
});
