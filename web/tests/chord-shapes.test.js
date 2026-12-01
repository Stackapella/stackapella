// Play along's chord shapes (js/chord-shapes.js) and their diagram (components/chord-box.js): every shape playable by a
// real hand and spelling its chord, the open shapes a player learns first offered first, the barre forms after, the capo
// naming the shape played, and a left-handed diagram the right-handed one mirrored, string for string.
import { INSTRUMENTS, QUALITIES, chordName, fingersFor, misspelled, parseChord, shapeFor, shapesFor, unplayable, writtenShapes } from '/js/chord-shapes.js';
import { ChordBox, layout, shapeLabel } from '/js/components/chord-box.js';
import { assert, test } from './harness.js';

const INSTRUMENT_NAMES = Object.keys(INSTRUMENTS);
const frets = (s) => s.frets.map((f) => (f < 0 ? 'x' : f)).join('');
const first = (instrument, name) => shapesFor(instrument, parseChord(name))[0];

test('chord shapes: every written shape is playable and spells its chord', () => {
    for (const instrument of INSTRUMENT_NAMES) {
        const shapes = writtenShapes(instrument);
        assert(shapes.length > 20, `${instrument}: a table of shapes (${shapes.length})`);
        for (const { name, chord, shape } of shapes) {
            const why = unplayable(shape) ?? misspelled(instrument, shape, chord);
            assert(why === null, `${instrument} ${name} ${frets(shape)}: ${why}`);
        }
    }
});

test('chord shapes: every chord on every instrument has a shape, and every shape offered is playable and right', () => {
    for (const instrument of INSTRUMENT_NAMES) {
        for (let root = 0; root < 12; root++) {
            for (const quality of Object.keys(QUALITIES)) {
                const chord = { root, quality, bass: null };
                const shapes = shapesFor(instrument, chord);
                assert(shapes.length > 0, `${instrument} ${chordName(chord)}: no shape`);
                for (const shape of shapes) {
                    const why = unplayable(shape) ?? misspelled(instrument, shape, chord);
                    assert(why === null, `${instrument} ${chordName(chord)} ${frets(shape)}: ${why}`);
                    const fretted = shape.frets.filter((f) => f > 0);
                    if (fretted.length) assert(Math.max(...fretted) - Math.min(...fretted) <= 3, `${instrument} ${chordName(chord)}: a stretch of at most 4 frets`);
                    assert(Math.max(...shape.frets) <= 12, `${instrument} ${chordName(chord)}: within the 12th fret`);
                }
            }
        }
    }
});

test('chord shapes: the open shapes a player learns first come first', () => {
    const want = {
        guitar: { C: 'x32010', G: '320003', D: 'xx0232', A: 'x02220', E: '022100', Am: 'x02210', Em: '022000', Dm: 'xx0231', G7: '320001', D7: 'xx0212', A7: 'x02020', E7: '020100', B7: 'x21202' },
        ukulele: { C: '0003', F: '2010', G: '0232', A: '2100', D: '2220', Am: '2000', Dm: '2210', Em: '0432', C7: '0001', G7: '0212', A7: '0100', E7: '1202', Bb: '3211', 'F#m': '2120', Fm: '1013', 'C#m': '1104' },
        baritone: { G: '0003', C: '2010', D: '0232', Em: '2000', Am: '2210', E7: '0100', D7: '0212', Am7: '2213', Cm7: '1313' },
    };
    for (const [instrument, chords] of Object.entries(want)) {
        for (const [name, shape] of Object.entries(chords)) assert(frets(first(instrument, name)) === shape, `${instrument} ${name}: ${frets(first(instrument, name))}, not ${shape}`);
    }
});

test('chord shapes: a guitarist\'s corrections (2026-12-01 review) stay made', () => {
    const shape = (instrument, name) => shapeFor(instrument, parseChord(name));
    const is = (instrument, name, f, g) => {
        const s = shape(instrument, name);
        assert(frets(s) === f && (!g || s.fingers.join('') === g), `${instrument} ${name}: ${frets(s)} [${s.fingers.join('')}], not ${f}${g ? ` [${g}]` : ''}`);
    };
    is('guitar', 'Bm/D', 'xx0432', '000321');
    is('guitar', 'D/E', '0x0232');
    is('guitar', 'A7/C#', 'x42223', '031112');
    is('guitar', 'Dm/F', 'xx3231', '003241');
    is('guitar', 'F6', 'xx3231');
    is('guitar', 'Fadd9', 'xx3213');
    is('guitar', 'Bb6', 'x13333', '013333'); // the second barre is the ring finger's
    is('guitar', 'Esus2', 'xx2452', '001341');
    is('guitar', 'Gaug', '321003');
    is('baritone', 'F#m', '4222', '3111');
    is('baritone', 'Csus4', '3011', '3011');
    is('baritone', 'Gsus4', '0013', '0013');
    is('baritone', 'A', '2220', '1230');
    is('baritone', 'C#m7', '2420');
});

test('chord shapes: the common barre forms, the index finger across', () => {
    const bb = first('guitar', 'Bb');
    assert(frets(bb) === 'x13331' && bb.barre?.fret === 1 && bb.barre.from === 1 && bb.barre.to === 5 && bb.barre.finger === 1, `Bb is the A form at the 1st fret: ${frets(bb)} ${JSON.stringify(bb.barre)}`);
    const fsm = first('guitar', 'F#m');
    assert(frets(fsm) === '244222' && fsm.barre.from === 0 && fsm.barre.to === 5, `F#m is the E form at the 2nd fret: ${frets(fsm)}`);
    assert(shapesFor('guitar', parseChord('F')).some((s) => frets(s) === '133211'), 'the full barre F is offered after the small one');
    assert(first('guitar', 'Cm').base === 3 && frets(first('guitar', 'Cm')) === 'x35543', `Cm drawn from the 3rd fret: ${frets(first('guitar', 'Cm'))}`);
    assert(first('guitar', 'B').base === 1, 'a shape within the first four frets draws the nut');
    const ub = first('ukulele', 'Bb');
    assert(ub.barre?.fret === 1 && ub.barre.from === 2 && ub.barre.to === 3, `the ukulele's Bb bars the E and A strings: ${JSON.stringify(ub.barre)}`);
});

test('chord shapes: slash chords keep their bass where the hand can, and say so where it can\'t', () => {
    for (const [name, shape] of Object.entries({ 'D/F#': '200232', 'G/B': 'x20033', 'C/E': '032010', 'C/G': '332010', 'A/C#': 'x4222x', 'Am/G': '302210', 'F/A': 'x03211' })) {
        const s = shapeFor('guitar', parseChord(name));
        assert(frets(s) === shape && !s.bassDropped && s.name === name, `guitar ${name}: ${frets(s)}`);
    }
    // Every major and minor chord over its third, fifth or seventh on guitar: the bass lowest, or the plain chord said so.
    for (let root = 0; root < 12; root++) {
        for (const [quality, over] of [['maj', 4], ['maj', 7], ['min', 3], ['min', 7], ['maj', 10]]) {
            const chord = { root, quality, bass: (root + over) % 12 };
            const s = shapeFor('guitar', chord);
            assert(s, `guitar ${chordName(chord)}: a shape`);
            assert(misspelled('guitar', s, chord) === null, `guitar ${chordName(chord)} ${frets(s)}: ${misspelled('guitar', s, chord)}`);
        }
    }
    const uke = shapeFor('ukulele', parseChord('D/F#'));
    assert(uke.bassDropped && uke.name === 'D/F#' && frets(uke) === '2220', `the ukulele plays D for D/F#, and says the bass is dropped: ${frets(uke)}`);
});

test('chord shapes: a capo names the shape played, spelled for the song\'s key', () => {
    const a = shapeFor('guitar', { root: 9, quality: 'maj', bass: null }, { capo: 2, key: { tonic: 9, mode: 'major' } });
    assert(a.name === 'G' && frets(a) === '320003', `A at capo 2 is played as G: ${a.name} ${frets(a)}`);
    const bb = shapeFor('guitar', { root: 10, quality: 'maj', bass: null }, { capo: 3, key: { tonic: 5, mode: 'major' } });
    assert(bb.name === 'G', `Bb at capo 3 is a G shape: ${bb.name}`);
    assert(chordName({ root: 2, quality: 'maj', bass: 6 }, { tonic: 7, mode: 'major' }) === 'D/F#', 'D/F# in G');
    assert(chordName({ root: 10, quality: 'maj', bass: null }, { tonic: 5, mode: 'major' }) === 'Bb', 'Bb in F');
    assert(chordName({ root: 1, quality: 'min', bass: null }, { tonic: 9, mode: 'major' }) === 'C#m', 'C#m in A');
    assert(chordName({ root: 1, quality: 'maj', bass: null }, { tonic: 8, mode: 'major' }) === 'Db', 'Db in Ab');
    assert(chordName({ root: 2, quality: 'maj', bass: 6 }) === 'D/F#' && chordName({ root: 10, quality: 'dom7', bass: null }) === 'Bb7', 'C\'s own spelling borrows F# and Bb');
    assert(chordName({ root: 11, quality: 'hdim7', bass: null }) === 'Bm7b5' && chordName({ root: 4, quality: 'min', bass: 4 }) === 'Em', 'm7b5, and a bass that is the root is no slash');
});

test('chord shapes: what no hand can hold is refused', () => {
    const shape = (f, g) => ({ frets: f, fingers: g, barre: null, base: 1 });
    assert(unplayable(shape([1, 3, 5, -1, -1, -1], [1, 2, 4, 0, 0, 0]))?.includes('stretch'), 'five frets is too far');
    assert(unplayable(shape([3, 2, 0, 0, 0, 3], [1, 2, 0, 0, 0, 3]))?.includes('finger 1 above'), 'fingers out of order up the neck');
    assert(unplayable(shape([-1, 3, 2, 0, 1, 0], [0, 3, 2, 0, 0, 0]))?.includes('no finger'), 'a fretted string with no finger');
    assert(unplayable(shape([1, 3, 3, 2, 1, 1], [1, 3, 4, 2, 1, 1]))?.includes('without a barre'), 'one finger on two strings is a barre or nothing');
    assert(unplayable({ frets: [1, 3, 3, 0, 1, 1], fingers: [1, 3, 4, 0, 1, 1], barre: { fret: 1, from: 0, to: 5, finger: 1 }, base: 1 })?.includes('barre over'), 'a barre over an open string');
    assert(misspelled('guitar', shape([-1, 3, 2, 0, 1, 1], [0, 3, 2, 0, 1, 0]), parseChord('C'))?.includes('not in the chord'), 'a wrong note');
    assert(misspelled('guitar', shape([0, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0]), parseChord('C'))?.includes('lowest'), 'C with E lowest is C/E, not C');
    assert(JSON.stringify(fingersFor([1, 3, 3, 2, 1, 1])) === '[1,3,4,2,1,1]', `the E form's fingers: ${fingersFor([1, 3, 3, 2, 1, 1])}`);
    assert(fingersFor([1, 2, 3, 4, 2, 3]) === null, 'six notes with no barre to hold them');
});

test('chord box: left-handed mirrors the strings, and nothing else', () => {
    for (const name of ['C', 'F', 'Bb', 'D/F#']) {
        const shape = first('guitar', name);
        const right = layout(shape);
        const left = layout(shape, { leftHanded: true });
        assert(right.width === left.width && right.height === left.height, `${name}: the same size`);
        const mirror = (x) => right.left + right.right - x;
        for (const dot of right.dots) {
            const twin = left.dots.find((d) => d.string === dot.string);
            assert(twin && twin.x === mirror(dot.x) && twin.y === dot.y && twin.finger === dot.finger, `${name}: string ${dot.string + 1}'s dot mirrored, the same fret and finger`);
        }
        for (const mark of right.marks) assert(left.marks.find((m) => m.string === mark.string && m.kind === mark.kind)?.x === mirror(mark.x), `${name}: string ${mark.string + 1}'s ${mark.kind} mark mirrored`);
        if (right.barre) assert(left.barre.x === mirror(right.barre.x + right.barre.w) && left.barre.w === right.barre.w, `${name}: the barre mirrored`);
        assert(left.strings[0].string === 5 && right.strings[0].string === 0, `${name}: the high string leftmost when left-handed`);
    }
    const c = layout(first('guitar', 'C'));
    const cl = layout(first('guitar', 'C'), { leftHanded: true });
    assert(c.marks.find((m) => m.kind === 'muted').x === c.left && cl.marks.find((m) => m.kind === 'muted').x === cl.right, 'C\'s muted low E: left for the right hand, right for the left');
});

test('chord box: a screen reader hears the chord and each string', () => {
    const g = first('guitar', 'G');
    assert(shapeLabel('guitar', g, parseChord('G')) === 'G major: 3rd fret on the low E string, 2nd fret on the A string, open D, G, and B strings, 3rd fret on the high E string', shapeLabel('guitar', g, parseChord('G')));
    const c = first('guitar', 'C');
    assert(shapeLabel('guitar', c, parseChord('C')) === 'C major: low E string not played, 3rd fret on the A string, 2nd fret on the D string, open G string, 1st fret on the B string, open high E string', shapeLabel('guitar', c, parseChord('C')));
    const f = shapesFor('guitar', parseChord('F')).find((s) => frets(s) === '133211');
    assert(shapeLabel('guitar', f, parseChord('F')) === 'F major: barre at the 1st fret across all 6 strings, 3rd fret on the A string, 3rd fret on the D string, 2nd fret on the G string', shapeLabel('guitar', f, parseChord('F')));
    const fs = shapeFor('guitar', parseChord('D/F#'));
    assert(shapeLabel('guitar', fs, parseChord('D/F#')).startsWith('D major over F sharp: 2nd fret on the low E string, open A and D strings'), shapeLabel('guitar', fs, parseChord('D/F#')));
    const uke = shapeFor('ukulele', parseChord('Bb7'));
    assert(shapeLabel('ukulele', uke, parseChord('Bb7')).startsWith('B flat 7: '), shapeLabel('ukulele', uke, parseChord('Bb7')));
    const dropped = shapeFor('ukulele', parseChord('D/F#'));
    assert(shapeLabel('ukulele', dropped, parseChord('D/F#')).startsWith('D major: '), 'a ukulele\'s dropped bass isn\'t said as played');
});

test('chord box: one svg, sized by CSS, its parts classed for the skins', async () => {
    const { createApp, h } = await import('vue');
    const el = document.createElement('div');
    document.body.append(el);
    const shape = shapeFor('guitar', parseChord('F'), {});
    const app = createApp({ render: () => h(ChordBox, { shape, chord: parseChord('F'), leftHanded: true }) });
    app.mount(el);
    try {
        const svg = el.querySelector('svg.chord-box');
        assert(svg && svg.getAttribute('role') === 'img' && svg.getAttribute('viewBox') && !svg.hasAttribute('width') && !svg.hasAttribute('height'), 'an svg with a viewBox and no size of its own');
        assert(svg.getAttribute('aria-label').startsWith('F major: barre at the 1st fret across the B and high E strings'), svg.getAttribute('aria-label'));
        assert(svg.hasAttribute('data-left-handed'), 'left-handed is said on the svg');
        assert(el.querySelectorAll('rect.cb-dot').length === 2 && el.querySelectorAll('rect.cb-barre').length === 1, 'two dots and one barre');
        assert(el.querySelectorAll('.cb-muted').length === 2 && el.querySelectorAll('.cb-nut').length === 1 && el.querySelectorAll('.cb-string').length === 6, 'two muted strings, the nut, six strings');
        assert([...el.querySelectorAll('.cb-finger')].map((n) => n.textContent).sort().join('') === '123', 'the barre\'s finger and the dots\'');
        assert(!el.querySelector('circle'), 'every dot is a rect, so the game skin can square it');
    } finally {
        app.unmount();
        el.remove();
    }
});
