// A song's chord page (site/song-chords.blade.php, /songs/<song>/chords; docs/play-along-plan.md, section 6): draws each
// chord's shape for the instrument picked (js/chord-shapes.js shapeFor at that instrument's capo, drawn by
// js/chord-diagram.js), and on a pick shows that instrument's facts and capo line (data-for), names the chords as it plays
// them (over the words too), and points Play along in the app at it. Left-handed mirrors the shapes. Print prints the
// page as it is (css: the words, chords and shapes, black on white). The server wrote everything else; with no script the
// page still reads, the guitar's chords over the words. Nothing is kept: a visit leaves nothing behind.

import { chordName, shapeFor } from '../chord-shapes.js';
import { chordSvg } from '../chord-diagram.js';

const INSTRUMENTS = ['guitar', 'ukulele', 'baritone'];
// By name, not by what looks like a word, so ":fretfr" is "5fr".
export const fill = (text, values) => Object.entries(values).reduce((out, [name, value]) => out.replaceAll(`:${name}`, value), String(text ?? ''));

/**
 * A diagram's spoken name, from the instrument's first string whichever way it's drawn: "G on Guitar, from the low E
 * string: fret 3, fret 2, open, open, open, fret 3" (`kind` the instrument, `instrument` its name in the page's words).
 */
export function spokenShape(shape, name, kind, instrument, words) {
    const frets = shape.frets.map((f) => (f < 0 ? words.muted : f === 0 ? words.open : fill(words.fret, { fret: f })));
    return fill(words.diagram, { chord: name, instrument, string: words.strings?.[kind] ?? '', frets: frets.join(', ') });
}

export function mountChordPage(root = document.querySelector('[data-chords-page]')) {
    const holder = document.querySelector('[data-chords-data]');
    if (!root || !holder) return null;
    const data = JSON.parse(holder.textContent);
    const key = data.key;
    let instrument = 'guitar';
    let leftHanded = false;

    const shapeKey = (capo) => ({ tonic: (((key.tonic - capo) % 12) + 12) % 12, mode: key.mode });

    function draw() {
        const capo = data.capo[instrument] ?? 0;
        root.dataset.instrument = instrument;
        for (const el of root.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== instrument;
        for (const button of root.querySelectorAll('[data-instrument-pick]')) button.setAttribute('aria-pressed', String(button.dataset.instrumentPick === instrument));
        for (const el of root.querySelectorAll('[data-guitar]')) el.textContent = el.dataset[instrument];
        // Over the words: each chord as it's played on this instrument, at its capo.
        for (const b of root.querySelectorAll('.ch-c b[data-root]')) {
            b.textContent = chordName({ root: Number(b.dataset.root) - capo, quality: b.dataset.quality, bass: null }, shapeKey(capo));
        }
        data.chords.forEach((chord, i) => {
            const box = root.querySelector(`[data-chord-box="${i}"]`);
            const shape = box && shapeFor(instrument, { ...chord, bass: null }, { capo, key });
            if (!box) return;
            box.innerHTML = shape ? chordSvg(shape, { leftHanded, label: spokenShape(shape, shape.name, instrument, data.names[instrument], data.words), base: fill(data.words.base, { fret: shape.base }) }) : '';
        });
        for (const app of root.querySelectorAll('[data-chords-app]')) app.href = app.getAttribute(`data-app-${instrument}`);
    }

    for (const button of root.querySelectorAll('[data-instrument-pick]')) {
        button.addEventListener('click', () => {
            if (!INSTRUMENTS.includes(button.dataset.instrumentPick)) return;
            instrument = button.dataset.instrumentPick;
            draw();
        });
    }
    root.querySelector('[data-left-handed]')?.addEventListener('change', (event) => {
        leftHanded = event.target.checked;
        draw();
    });
    root.querySelector('[data-chords-print]')?.addEventListener('click', () => window.print());
    for (const el of root.querySelectorAll('[data-chords-tools], [data-chords-print]')) el.hidden = false;
    draw();
    return { pick: (name) => root.querySelector(`[data-instrument-pick="${name}"]`)?.click() };
}

mountChordPage();
