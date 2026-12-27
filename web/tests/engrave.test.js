// The score engraver (js/engrave.js; docs/song-sheet-music-plan.md): on the pinned songs (a hymn with an upbeat, a
// round, a 6/8 tune) every written note is drawn once with when it sounds, every word is under its staff, quick notes
// in a beat share a beam, every system stays inside its page and names its bars in order, and the SVG is well formed
// with only signs the glyph module has.
import { engrave, glyphDefs, roundOf, textWidth } from '/js/engrave.js';
import { GLYPHS } from '/js/engrave-glyphs.js';
import { barsOf, measuresOf } from '/js/musicxml.js';
import { assert, test } from './harness.js';

const SONGS = ['amazing-grace', 'are-you-sleeping', 'greensleeves'];
const song = async (id) => (await fetch(`/tests/fixtures/export-pin/${id}.json`)).json();
const parse = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml');

test('engrave: every note once with its beat, every word, and well-formed systems inside the page, at three widths', async () => {
    for (const id of SONGS) {
        const template = await song(id);
        for (const options of [{}, { page: 560, perSystem: 3, names: 54 }, { page: 430, perSystem: 3, names: 54 }, { page: 1150, perSystem: 6 }]) {
            const { systems } = engrave(template, options);
            const what = `${id} at ${options.page ?? 1000}`;
            const docs = systems.map((sys) => parse(sys.svg));
            docs.forEach((doc, s) => assert(!doc.querySelector('parsererror'), `${what}: system ${s} parses`));
            assert(!systems.some((sys) => /NaN|undefined|Infinity/.test(sys.svg)), `${what}: no broken numbers`);
            // The bars, once each and in order.
            const order = systems.flatMap((sys) => Array.from({ length: sys.bars[1] - sys.bars[0] + 1 }, (_, i) => sys.bars[0] + i));
            // (A round's bars are its tune's: the first voice's, sung while the others come in.)
            const round = roundOf(template);
            const bars = barsOf(round ? { ...template, parts: [round.lead] } : template);
            assert(order.join() === bars.map((_, i) => i).join(), `${what}: bars ${order}`);
            for (const sys of systems) assert(sys.width <= (options.page ?? 1000) + 0.5 && sys.height > 0, `${what}: a system ${sys.width} wide`);
            // A round's tune is written once: its first voice's notes stand for every voice's.
            for (const part of round ? [round.lead] : template.parts.filter((p) => p.guide?.notes?.length)) {
                const drawn = docs.flatMap((doc) => [...doc.querySelectorAll(`.eg-note[data-part="${part.key}"]`)]);
                // Every written note is drawn, in one piece or tied over a bar line: never one missing, never one made up. (The
                // pieces can differ from the export's: a breath's sliver of rest is drawn as the whole note.)
                const sorted = [...part.guide.notes].sort((a, b) => a.beat - b.beat);
                const seen = new Set(drawn.map((el) => Number(el.getAttribute('data-note'))));
                assert(seen.size === sorted.length && [...seen].every((n) => n >= 0 && n < sorted.length), `${what} ${part.key}: ${seen.size} notes drawn of ${sorted.length}`);
                assert(drawn.length <= measuresOf(part, template, bars).flatMap((m) => m.items).filter((it) => !it.rest).length + sorted.length, `${what} ${part.key}: ${drawn.length} pieces`);
                for (const el of drawn) {
                    const n = sorted[Number(el.getAttribute('data-note'))];
                    assert(Math.abs(Number(el.getAttribute('data-beat')) - n.beat) < 0.006 && Math.abs(Number(el.getAttribute('data-length')) - n.length) < 0.006, `${what} ${part.key}: note ${el.getAttribute('data-note')} sounds at its beat`);
                }
                const words = docs.flatMap((doc) => [...doc.querySelectorAll(`.eg-word[data-part="${part.key}"]`)]).map((el) => el.textContent);
                const sung = sorted.filter((n) => n.lyric).map((n) => n.lyric.replace(/-$/, ''));
                assert(words.join('|') === sung.join('|'), `${what} ${part.key}: its words`);
            }
            // A beam under a staff never reaches its words: they move down for it.
            for (const doc of docs) {
                for (const staff of doc.querySelectorAll('[data-staff]')) {
                    const line = Math.min(...[...staff.querySelectorAll('.eg-word')].map((el) => Number(el.getAttribute('y'))));
                    const beams = [...staff.querySelectorAll(':scope > path')].map((p) => p.getAttribute('d')).filter((d) => /^M[\d. -]+L[\d. -]+L[\d. -]+L[\d. -]+Z$/.test(d));
                    const low = Math.max(...beams.flatMap((d) => d.match(/[\d.-]+/g).map(Number).filter((_, i) => i % 2)));
                    assert(!Number.isFinite(line) || !beams.length || low <= line - 13.5, `${what} ${staff.getAttribute('data-staff')}: a beam at ${low} over words at ${line}`);
                }
            }
            // Only signs we carry.
            for (const doc of docs) for (const use of doc.querySelectorAll('use')) assert(use.getAttribute('href').slice(4) in GLYPHS, `${what}: ${use.getAttribute('href')}`);
        }
    }
});

test('engrave: quick notes in one beat share a beam and lose their flags; one alone keeps its flag', async () => {
    const template = await song('amazing-grace');
    const doc = parse(engrave(template).systems[0].svg);
    const soprano = doc.querySelector('[data-staff="soprano"]');
    // "-ing" in bar 1: two eighths in one beat.
    assert(soprano.querySelectorAll(':scope > path').length >= 2, 'a beam and its slur are drawn');
    assert(!soprano.querySelector('use[href^="#eg-flag"]'), 'beamed notes carry no flags');
    const alone = { ...template, parts: template.parts.map((p) => (p.key === 'soprano' ? { ...p, guide: { ...p.guide, notes: p.guide.notes.filter((n) => n.beat !== 3.5) } } : p)) };
    assert(parse(engrave(alone).systems[0].svg).querySelector('[data-staff="soprano"] use[href^="#eg-flag8th"]'), 'an eighth alone keeps its flag');
    // A leap between two close notes (here an octave, on a phone's narrow system) leans its beam by a quarter of its
    // length at most, never stands it on end.
    const leap = { ...template, parts: template.parts.map((p) => (p.key === 'soprano' ? { ...p, guide: { ...p.guide, notes: p.guide.notes.map((n) => (n.beat === 3.5 ? { ...n, pitch: n.pitch + 12 } : n)) } } : p)) };
    const beam = parse(engrave(leap, { page: 430, perSystem: 3, names: 54 }).systems[0].svg).querySelector('[data-staff="soprano"] > path[d$="Z"]');
    const [x1, y1, x2, y2] = beam.getAttribute('d').match(/^M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)/).slice(1).map(Number);
    assert(Math.abs(y2 - y1) <= (x2 - x1) / 4 + 0.05, `the leap's beam leans ${(y2 - y1).toFixed(1)} over ${(x2 - x1).toFixed(1)}`);
});

test('engrave: a triplet has its "3" over its notes, and a bracket where no beam says which they are', () => {
    const third = 1 / 3;
    let beat = 0;
    const notes = [1, 2 * third, third, third, third, third].map((length) => ({ beat: (beat += length) - length, length, pitch: 71, lyric: 'la' }));
    const template = { key: 'C', timeSignature: '3/4', pickupBeats: 0, tempo: 60, chords: [], parts: [{ key: 'soprano', name: 'Soprano', melody: true, guide: { type: 'notes', notes } }] };
    const doc = parse(engrave(template, { nameOf: () => '' }).systems[0].svg);
    const heads = [...doc.querySelectorAll('.eg-note use[href^="#eg-notehead"]')].map((el) => Number(el.getAttribute('x')));
    const threes = [...doc.querySelectorAll('use[href="#eg-tuplet3"]')].map((el) => Number(el.getAttribute('x')));
    assert(threes.length === 2 && threes[0] > heads[1] && threes[0] < heads[2] && Math.abs(threes[1] - heads[4]) < 6, `the 3s at ${threes}, the notes at ${heads}`);
    const brackets = [...doc.querySelectorAll('.eg-bracket')].map((el) => el.getAttribute('d').match(/^M([\d.]+).*H([\d.]+)V/).slice(1).map(Number));
    assert(brackets.length === 1 && brackets[0][0] < heads[1] && brackets[0][1] > heads[2] && brackets[0][1] < heads[3], `one bracket, over the quarter and the eighth: ${JSON.stringify(brackets)}`);
});

test('engrave: a word\'s own hyphen ("Star--") is written once, as a syllable\'s is', () => {
    const lyrics = ['Star--', 'span-', 'gled', 'ban-', 'ner', 'waves', 'on', 'high'];
    const notes = lyrics.map((lyric, i) => ({ beat: i, length: 1, pitch: 60 + i, lyric }));
    const { systems } = engrave({ key: 'C', timeSignature: '4/4', pickupBeats: 0, tempo: 90, chords: [], sections: [{ name: 'A', phrases: [[0, 8]] }], parts: [{ key: 'soprano', name: 'Soprano', melody: true, clef: 'treble', range: { low: 60, high: 72 }, guide: { type: 'notes', notes } }] });
    const said = systems.flatMap((sys) => [...parse(sys.svg).querySelectorAll('text')]).map((el) => el.textContent);
    assert(said.includes('Star') && said.includes('span') && !said.some((w) => w.includes('-')), said.join(' '));
    const drawn = systems.flatMap((sys) => [...parse(sys.svg).querySelectorAll('rect[width="5.2"]')]).length;
    assert(drawn === 3, `one hyphen after each of "Star", "span" and "ban": ${drawn}`);
});

test('engrave: a note outside the key is written by its chord, whose own name isn\'t drawn', () => {
    const notes = [62, 66, 62, 67].map((pitch, i) => ({ beat: i, length: 1, pitch, lyric: 'la' }));
    const song = { key: 'Bb', timeSignature: '4/4', pickupBeats: 0, tempo: 90, chords: [{ beat: 0, root: 2, quality: 'dom7', bass: null }], sections: [{ name: 'A', phrases: [[0, 4]] }], parts: [{ key: 'soprano', name: 'Soprano', melody: true, clef: 'treble', range: { low: 60, high: 72 }, guide: { type: 'notes', notes } }] };
    const signs = (one) => engrave(one).systems.map((sys) => sys.svg).join('');
    const count = (svg, sign) => svg.split(`#eg-accidental${sign}"`).length - 1;
    const [by, without] = [signs(song), signs({ ...song, chords: [] })];
    assert(count(by, 'Sharp') === 1 && count(by, 'Flat') === 2, `F sharp over D7, and the key's two flats: ${count(by, 'Sharp')} ${count(by, 'Flat')}`);
    assert(count(without, 'Sharp') === 1 || count(without, 'Flat') === 3, 'one sign without the chord too');
    assert(!by.includes('D7'), 'no chord names');
});

test('engrave: part names where asked, none where the page has its own; the signs come as one hidden block', async () => {
    const template = await song('amazing-grace');
    const named = parse(engrave(template, { nameOf: (key, first) => (first ? key.toUpperCase() : key[0]) }).systems[0].svg);
    assert([...named.querySelectorAll('text')].some((t) => t.textContent === 'SOPRANO'), 'the first system names its parts');
    const bare = parse(engrave(template, { nameOf: () => '' }).systems[0].svg);
    assert(![...bare.querySelectorAll('text')].some((t) => /soprano/i.test(t.textContent)), 'no names');
    assert(/^<svg[^>]*aria-hidden="true"/.test(glyphDefs()) && glyphDefs().includes('id="eg-gClef"'), 'the signs');
    assert(textWidth('grace,', 15) > 30 && textWidth('grace,', 15) < 50, `a word's width: ${textWidth('grace,', 15)}`);
});

test('engrave: a round is its tune on one staff, each entry numbered over its note, each note saying when the others sing it', async () => {
    const template = await song('are-you-sleeping');
    const round = roundOf(template);
    assert(round && round.voices.map((v) => `${v.key}:${v.off}`).join() === 'soprano:0,alto:8,tenor:16,bass:24', `the voices: ${JSON.stringify(round?.voices)}`);
    assert(roundOf(await song('amazing-grace')) === null, 'a hymn is no round');
    const docs = engrave(template, { page: 560, perSystem: 3, names: 84 }).systems.map((sys) => parse(sys.svg));
    assert(docs.every((doc) => doc.querySelectorAll('[data-staff]').length === 1 && doc.querySelector('[data-staff="soprano"]')), 'one staff, the first voice');
    const numbers = docs.flatMap((doc) => [...doc.querySelectorAll('.eg-entry text')].map((el) => el.textContent));
    assert(numbers.join() === '1,2,3,4', `the entries: ${numbers}`);
    const sorted = [...template.parts[0].guide.notes].sort((a, b) => a.beat - b.beat);
    for (const doc of docs) {
        for (const box of doc.querySelectorAll('.eg-entry')) {
            // On the system of the note it numbers, over it.
            const x = Number(box.querySelector('rect').getAttribute('x')) + 8;
            const n = Number(box.querySelector('text').textContent);
            const note = [...doc.querySelectorAll('.eg-note')].find((el) => Math.abs(Number(el.getAttribute('data-beat')) - sorted[0].beat - round.voices[n - 1].off) < 0.006);
            assert(note, `entry ${n} has its note on the system`);
            const head = note.querySelector('use[href^="#eg-notehead"]');
            assert(Math.abs(Number(head.getAttribute('x')) + 6 - x) < 4, `entry ${n} over its note`);
        }
    }
    const first = docs[0].querySelector('.eg-note');
    assert(first.getAttribute('data-echo') === 'alto:8 tenor:16 bass:24', `a note's echoes: ${first.getAttribute('data-echo')}`);
    // Its own part's sheet is that voice as it sings, with no entries.
    const alto = parse(engrave(template, { partKeys: ['alto'], names: 14 }).systems[0].svg);
    assert(alto.querySelector('[data-staff="alto"]') && !alto.querySelector('.eg-entry') && !alto.querySelector('[data-echo]'), "a voice's own sheet");
});

test('engrave: a breath\'s comma stands clear of the dot of a note on the top line or over it, and where it always did elsewhere', () => {
    // A dotted half and a quarter, a breath between: the comma's left edge from the note's middle, and the dot's right edge.
    const comma = (pitch, length = 3) => {
        const notes = [{ beat: 0, length, pitch, lyric: 'la' }, { beat: length, length: 4 - length, pitch: 71, lyric: 'la', br: true }];
        const doc = parse(engrave({ key: 'C', timeSignature: '4/4', pickupBeats: 0, tempo: 60, chords: [], parts: [{ key: 'soprano', name: 'Soprano', melody: true, clef: 'treble', range: { low: 60, high: 84 }, guide: { type: 'notes', notes } }] }).systems[0].svg);
        const x = (sign) => Number(doc.querySelector(`use[href="#eg-${sign}"]`)?.getAttribute('x') ?? NaN);
        const middle = x('noteheadHalf') + GLYPHS.noteheadHalf.w / 2;
        return { at: x('breathMarkComma') - middle, dot: x('augmentationDot') + GLYPHS.augmentationDot.w - middle };
    };
    for (const [pitch, where] of [[77, 'the top line'], [79, 'the space above it'], [81, 'a ledger line above'], [83, 'the space above that']]) {
        const { at, dot } = comma(pitch);
        assert(at - dot > 2.5 && at - dot < 5, `${where}: the comma ${(at - dot).toFixed(1)} after the dot`);
        assert(Math.abs(comma(pitch, 2).at - 13) < 0.05, `${where}, no dot: the comma ${comma(pitch, 2).at} from the note`);
    }
    for (const pitch of [76, 72, 84]) assert(Math.abs(comma(pitch).at - 13) < 0.05, `a dotted note at ${pitch}: the comma ${comma(pitch).at} from it`);
});
