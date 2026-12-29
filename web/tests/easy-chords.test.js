// Easy chords, capo and chord names, as the app makes them (js/play-chords.js simplifyChords, js/play-along.js
// suggestCapo, js/chord-shapes.js chordName), give the answers in tests/vectors/easy-chords.json: the chord pages port the
// same rules to PHP (server/app/Support/Pages/EasyChords.php) and check themselves against the same file
// (tests/Unit/Pages/EasyChordsTest.php). A rule changed here fails this test: remake the file from this side (the test
// logs the fresh answers), and the PHP test then says what the port must change. Also the chord pages' diagram
// (js/chord-diagram.js chordSvg), drawn as the app's chord box lays it out.
import { simplifyChords } from '/js/play-chords.js';
import { suggestCapo } from '/js/play-along.js';
import { chordName, shapeFor } from '/js/chord-shapes.js';
import { chordSvg, layout } from '/js/chord-diagram.js';
import { parseKey } from '/js/notes.js';
import { fill, spokenShape } from '/js/public/song-chords.js';
import { assert, test } from './harness.js';

const pc = (n) => ((n % 12) + 12) % 12;

function answers(song) {
    const easy = simplifyChords(song);
    const { tonic, minor } = parseKey(song.key);
    const key = { tonic, mode: minor ? 'minor' : 'major' };
    const capo = Object.fromEntries(['guitar', 'ukulele', 'baritone'].map((i) => [i, suggestCapo(easy, { instrument: i }).capo]));
    return {
        easy,
        capo,
        names: easy.map((c) => chordName(c, key)),
        asWritten: song.chords.slice(0, 12).map((c) => chordName(c, key)),
        shapes: easy.map((c) => chordName({ ...c, root: pc(c.root - capo.guitar) }, { tonic: pc(tonic - capo.guitar), mode: key.mode })),
    };
}

test('easy chords: the app gives the answers the chord pages check against', async () => {
    const vectors = await (await fetch('/tests/vectors/easy-chords.json')).json();
    assert(vectors.songs.length > 15, 'the vectors hold the songs');
    const fresh = vectors.songs.map(({ slug, song }) => ({ slug, song, ...answers(song) }));
    const wrong = fresh.filter((got, i) => JSON.stringify({ ...got, song: null }) !== JSON.stringify({ ...vectors.songs[i], song: null }));
    if (wrong.length) console.log('easy-chords.json, as the app makes it now:', JSON.stringify({ ...vectors, songs: fresh }));
    assert(wrong.length === 0, `the app's Easy chords differ for ${wrong.map((w) => w.slug).join(', ')}`);
});

test('chord diagram: the page draws the shape the app lays out, mirrored left-handed, its name escaped', () => {
    const g = shapeFor('guitar', { root: 7, quality: 'maj', bass: null });
    const svg = chordSvg(g, { label: 'G <on> "guitar" & more' });
    const box = layout(g);
    assert(svg.startsWith('<svg class="chord-box" role="img"'), 'an image');
    assert(svg.includes('aria-label="G &lt;on&gt; &quot;guitar&quot; &amp; more"'), 'the name escaped');
    assert((svg.match(/class="cb-string"/g) ?? []).length === 6 && (svg.match(/class="cb-dot"/g) ?? []).length === box.dots.length, 'every string and dot');
    assert(svg.includes('class="cb-nut"') && !svg.includes('cb-base'), 'an open shape has its nut');
    const left = chordSvg(g, { leftHanded: true });
    const lowX = (text) => Number(/class="cb-dot" x="([\d.]+)"/.exec(text)[1]);
    assert(left.includes('data-left-handed') && lowX(left) !== lowX(svg), 'mirrored in the data');
    assert(!chordSvg(g, { fingers: false }).includes('cb-finger'), 'fingers left off when asked');
    const up = shapeFor('guitar', { root: 1, quality: 'min', bass: null });
    assert(chordSvg(up, { base: '4fr' }).includes('>4fr</text>'), "a shape up the neck says its first fret's number");
    const words = { diagram: ':chord on :instrument, from the :string string: :frets', open: 'open', muted: 'muted', fret: 'fret :fret', strings: { guitar: 'low E', ukulele: 'G' } };
    assert(spokenShape(shapeFor('guitar', { root: 2, quality: 'maj', bass: null }), 'D', 'guitar', 'Guitar', words) === 'D on Guitar, from the low E string: muted, muted, open, fret 2, fret 3, fret 2', 'said string by string');
    assert(fill(':fretfr', { fret: 5 }) === '5fr', 'a shape up the neck says its first fret');
    assert(spokenShape(shapeFor('ukulele', { root: 0, quality: 'maj', bass: null }), 'C', 'ukulele', 'Ukulele', words) === 'C on Ukulele, from the G string: open, open, open, fret 3', "a ukulele's from its G");
});
