// The staff Fly the Song is flown on (js/flight-staff.js; docs/kite-game-plan.md, "The staff").
import { frameOf, heightIn, heightOfStep, viewOf } from '/js/flight-frame.js';
import { LINES, staffOf } from '/js/flight-staff.js';
import { courseFrom, everyNote, flight } from '/js/kite-game.js';
import { spellLine, staffLayout } from '/js/staff-layout.js';
import { assert, test } from './harness.js';

const song = (key, notes, more = {}) => ({ key, line: 'soprano', shift: 0, forks: [], notes: notes.map((midi, beat) => ({ beat, length: 1, midi })), ...more });
let songs = null;
const library = () => (songs ??= fetch('/tests/templates.json').then((r) => r.json())
    .then((ids) => Promise.all(ids.map((id) => fetch(`/tests/templates/${id}.json`).then((r) => r.json()))))
    .then((all) => all.filter(({ parts }) => parts?.length)));

test('flight staff: a note of the key is on a line or in a space, and any pitch between two is between them', () => {
    const { stepOf } = staffOf(song('G', [62, 74]));
    assert([64, 66, 67, 69, 71, 72, 74, 76, 78].map((midi) => Math.round(stepOf(midi) * 1000) / 1000).join() === '0,1,2,3,4,5,6,7,8', 'E on the bottom line, F sharp on the top');
    assert(stepOf(65) === 0.5 && stepOf(70) === 3.5 && Math.abs(stepOf(71.5) - 4.5) < 1e-9 && Math.abs(stepOf(67.5) - 2.25) < 1e-9, 'a sign, and a voice off its note');
    for (const key of ['C', 'G', 'Db', 'F#', 'Em', 'Bbm', 'C#']) {
        const staff = staffOf(song(key, [60]));
        for (let midi = 40; midi < 84; midi += 0.1) assert(staff.stepOf(midi + 0.1) > staff.stepOf(midi), `${key}: higher is higher at ${midi}`);
    }
});

test('flight staff: every note of every part in the library is where the Staff view has it, in the key it is moved to, with its sign when it is outside the key', async () => {
    let signs = 0;
    for (const template of await library()) for (const part of template.parts) for (const shift of [0, 3]) {
        if (!part.guide?.notes?.some((note) => Number.isFinite(note.pitch))) continue;
        const course = courseFrom(template, { shift, line: part.key });
        const staff = staffOf(course);
        const line = everyNote(course.notes);
        const laid = staffLayout(line.map(({ beat, length, midi }) => ({ beat, length, pitch: midi })), { key: course.key, clef: staff.clef }).notes;
        const spelled = spellLine(line.map((note) => note.midi), course.key);
        line.forEach((note, i) => {
            const off = staff.stepOf(note.midi) - laid[i].position;
            assert(off === 0 || Math.abs(off) === 0.5, `${template.id} ${part.key} ${note.beat}: ${off} from its place`);
        });
        course.notes.forEach((note) => {
            const i = line.findIndex((one) => one.beat === note.beat);
            const off = staff.stepOf(note.midi) - laid[i].position;
            const sign = staff.signOf(note);
            assert(!sign === (off === 0), `${template.id} ${part.key} ${note.beat}: ${sign}, ${off}`);
            if (sign) signs += 1;
            if (off) assert(Math.sign(off) === { sharp: 1, doubleSharp: 1, flat: -1, doubleFlat: -1, natural: staff.signature[0]?.sign === 'flat' ? 1 : -1 }[sign], `${template.id} ${note.beat}: a ${sign} is on the side it says (${spelled[i].letter})`);
        });
    }
    assert(signs > 100, `${signs} signs`);
});

test('flight staff: the clef is the voice\'s own, and what it sings is read the same an octave down', () => {
    const tune = [62, 67, 74];
    const at = (shift, octave = 0, line = 'soprano', notes = tune) => staffOf(song('G', notes.map((midi) => midi + shift), { shift, octave, line }));
    assert(at(0).clef === 'treble' && at(-12).clef === 'treble8' && at(-17).clef === 'bass', 'where it is sung');
    assert(at(0, 12).clef === 'treble8', 'the project keeps its key, the voice is an octave under it');
    assert(at(0).stepOf(67) === 2 && at(-12).stepOf(55) === 2 && at(0, 12).stepOf(67) === 2, 'G on its line, all three');
    assert(at(0, 0, 'lead', [48, 57, 64]).clef === 'treble8' && at(0, 0, 'alto', [55, 57, 64]).clef === 'treble', 'a barbershop lead is not hung under the staff, an alto keeps the plain one');
    assert(at(0, 0, 'bass', [43, 50]).clef === 'bass' && at(0, 0, 'tenor', [55, 60]).clef === 'treble8' && at(12, 0, 'tenor', [55, 60]).clef === 'treble', 'a part\'s own, and a tenor\'s sung by a high voice');
});

test('flight staff: the signature is on the lines a reader looks for it on, and a note past the five has its own short lines', () => {
    const of = (key, line = 'soprano') => staffOf(song(key, [60], { line })).signature.map(({ sign, step }) => `${sign[0]}${step}`).join(' ');
    assert(of('G') === 's8' && of('D') === 's8 s5' && of('F') === 'f4' && of('Bb') === 'f4 f7' && of('C') === '' && of('G', 'bass') === 's6', `${of('D')}, ${of('Bb')}`);
    const { ledgers } = staffOf(song('C', [60]));
    assert(ledgers(60).join() === '-2' && ledgers(57).join() === '-2,-4' && ledgers(62).length === 0 && ledgers(81).join() === '10' && ledgers(79).length === 0, 'middle C, A under it, D, A over the staff, G on top of it');
});

test('flight staff: all five lines are in the picture for every tune in the library, a readable step apart, on a small phone and a wide screen', async () => {
    for (const template of await library()) for (const [width, height, lens] of [[320, 568, 60], [390, 844, 60], [844, 390, 48], [1440, 900, 48]]) {
        const course = courseFrom(template);
        assert(flight(course).octave === 0);
        const frame = frameOf(course);
        const view = viewOf(frame, { width, height, lens });
        const lines = LINES.map((step) => heightIn(view, frame, heightOfStep(course)(step)));
        assert(lines[4] >= 29.9 && lines[0] <= height - 79 && lines[0] - lines[1] > 24, `${template.id} ${width}: ${lines.map(Math.round)}`);
    }
});
