// The chord transposer, /tools/chord-transposer (docs/tools-plan.md, batch 5; the check in
// docs/tools/competitors-transposer-satb.md, section 1), on the tools' one layout (js/public/tool-layout.js):
// paste a whole chord sheet (chords on their own lines over the lyrics, ChordPro's [G]inline chords, or
// chords alone) and move it up or down, the lyrics, blank lines and section labels kept as they are and
// each chord kept over its syllable (a longer name pushes the rest along, never onto the words).
// Your chart | Transposed are the modes; the chart is the main thing (its chords in color once moved), what was
// found in it said over it; under it the key it was in and the key it's in now (guessed from the first chord) beside
// the shift in semitones, then the guitar's capo for the new key (the key finder's own rule); Copy is the action. Any
// suffix is kept as written (C7#9/G, Bbmaj9), and the new key is spelled as it's written (flats in flat
// keys), or in sharps or flats as asked. In Settings: straight to a key, sharps or flats, a sample, clear.
//
// A thin wrapper: chord symbols read by notes.js parseChordSymbol() (the root, the suffix as written, the
// slash bass), spelled by noteSpelling() and flatKey(), the capo from theory.js capoFor(). The chart
// stays on this device only (a convenience: it's there when you come back), with the settings, through
// js/public/tool-prefs.js; nothing is sent. The words
// come from the page (:n, :from, :to, :shape and :key are filled in here), set as text, never markup.
//
//   import { mountChordTransposer, WORDS } from '/js/public/tools/chord-transposer.js';
//   const transposer = mountChordTransposer(el, { words });
//
// The handle: set(text), shift(by), output() and stop(). readSheet(), transposeSheet() and guessKey() are pure.

import { flatKey, noteSpelling, parseChordSymbol } from '../../notes.js';
import { capoFor } from '../../theory.js';
import { iconSvg, segmented, stepper, toolLayout } from '../tool-layout.js';
import { toolPrefs } from '../tool-prefs.js';
import { actionsRow, barRow, noteRow, selectRow } from '../tool-settings.js';
import { partInk, SHARE_FILES, shareCard, shareUrl } from './share-card.js';

/** The words a page passes, each translated. */
export const WORDS = [
    'transpose', 'lower', 'higher', 'modes', 'yourChart', 'transposed', 'pasteTitle', 'movedTitle', 'idleHint', 'chordsFound', 'chordFound', 'notChords', 'placeholder',
    'key', 'keyLater', 'yourKey', 'newKey', 'asWritten', 'shiftUp', 'shiftUpOne', 'shiftDown', 'shiftDownOne', 'guitar', 'guitarOpen', 'copy', 'copied', 'copyLater', 'settings', 'settingsTitle', 'reset', 'done',
    'toKey', 'noChart', 'chartFirst', 'spelling', 'auto', 'sharps', 'flats', 'sample', 'sampleText', 'clear', 'clearChart', 'kept',
    'share', 'shareText', 'cardTitle', 'cardWas', 'cardNow', 'cardChallenge', 'cardTagline', 'cardSite', 'cardSaved',
];

// The share card's drawing (share-card.js), kept offline by the tools' service worker (page.js).
export const WARM = SHARE_FILES;
const CARD_CHORDS = 6; // a card shows the chart's first six different chords, never its words

const RANGE = 11; // up or down by up to 11 semitones
// What may sit between chords on a chord line: bar lines, repeats, rests, "N.C.", "x2", parentheses.
const FILLER = /^(\|+|:?\|\|?:?|\/+|-+|%|\.+|x\d+|\d+x|N\.?C\.?|\(|\))$/i;
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));
const pc = (n) => ((n % 12) + 12) % 12;

/** Whether a key's chords are spelled with flats: as the key is written (notes.js flatKey), F# major as F#, as charts write it. */
export function flatsFor(tonic, minor = false) {
    return pc(tonic) === 6 && !minor ? false : flatKey(tonic, minor);
}

/** A chord symbol moved `by` semitones, its suffix as written, spelled with flats or sharps. Unchanged when it isn't a chord. */
export function transposeSymbol(symbol, by, flats = false) {
    const chord = parseChordSymbol(symbol);
    if (!chord) return symbol;
    const bass = chord.bass === null ? '' : `/${noteSpelling(chord.bass + by, flats)}`;
    return `${noteSpelling(chord.root + by, flats)}${chord.suffix}${bass}`;
}

// A token that's a chord, perhaps in parentheses ("(Em)"): its chord and what wraps it.
function chordToken(token) {
    const m = /^(\(?)(.*?)(\)?)$/.exec(token);
    const chord = parseChordSymbol(m[2]);
    return chord ? { open: m[1], symbol: m[2], close: m[3] } : null;
}

/**
 * A sheet's lines, each as `{ text, kind }`: 'chords' (every word on it a chord, a bar line or a rest),
 * 'inline' (ChordPro chords in brackets: "[G]Amazing [C]grace"), or 'text' (lyrics, labels, blank).
 */
export function readSheet(text) {
    return String(text ?? '').split(/\r?\n/).map((line) => {
        const words = line.trim().split(/\s+/).filter(Boolean);
        if (/\[[^\]]+\]/.test(line) && [...line.matchAll(/\[([^\]]+)\]/g)].some((m) => parseChordSymbol(m[1].trim()))) return { text: line, kind: 'inline' };
        if (words.length && words.some((w) => chordToken(w)) && words.every((w) => chordToken(w) || FILLER.test(w))) return { text: line, kind: 'chords' };
        return { text: line, kind: 'text' };
    });
}

/** Every chord in a sheet, in order, as parsed. */
export function chordsOf(text) {
    return readSheet(text).flatMap(({ text: line, kind }) => {
        if (kind === 'inline') return [...line.matchAll(/\[([^\]]+)\]/g)].map((m) => parseChordSymbol(m[1].trim())).filter(Boolean);
        if (kind === 'chords') return line.trim().split(/\s+/).map((w) => chordToken(w)).filter(Boolean).map((t) => parseChordSymbol(t.symbol));
        return [];
    });
}

/** A sheet's chord names as written, in order (inline and on chord lines); its words never. */
export function symbolsOf(text) {
    return readSheet(text).flatMap(({ text: line, kind }) => {
        if (kind === 'inline') return [...line.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim()).filter((symbol) => parseChordSymbol(symbol));
        if (kind === 'chords') return line.trim().split(/\s+/).map((w) => chordToken(w)).filter(Boolean).map((t) => t.symbol);
        return [];
    });
}

/** The key a sheet seems to be in: its first chord's root, minor when that chord is (Am, Am7; not Amaj7). Null with no chords. */
export function guessKey(text) {
    const first = chordsOf(text)[0];
    if (!first) return null;
    return { tonic: first.root, minor: /^(m(?!aj)|min|-)/.test(first.suffix) };
}

/**
 * A sheet moved `by` semitones: chords over lyrics stay in their columns (a longer name pushes the next
 * one along, with a space between), inline chords change in place, every other line is left as it was.
 */
export function transposeSheet(text, by, { flats = false } = {}) {
    return readSheet(text).map(({ text: line, kind }) => {
        if (kind === 'inline') return line.replace(/\[([^\]]+)\]/g, (whole, inside) => (parseChordSymbol(inside.trim()) ? `[${transposeSymbol(inside.trim(), by, flats)}]` : whole));
        if (kind !== 'chords') return line;
        let out = '';
        for (const m of line.matchAll(/\S+/g)) {
            const token = chordToken(m[0]);
            const word = token ? `${token.open}${transposeSymbol(token.symbol, by, flats)}${token.close}` : m[0];
            const gap = out.length ? Math.max(1, m.index - out.length) : m.index;
            out += ' '.repeat(gap) + word;
        }
        return out;
    }).join('\n');
}

/** The settings, remembered on this device (js/public/tool-prefs.js): the chart (a convenience) and its spelling. */
const DEFAULTS = { text: '', spelling: 'auto' };
const VALID = { spelling: (v) => ['auto', 'sharps', 'flats'].includes(v) };

// The chart: what it is and what's in it, a sample while it's empty (Clear once it isn't), the chart itself. It's set in a
// monospace face so a chord sits over its syllable (the one place a tool uses it); a line wider than a phone slides sideways
// inside its own box, in both views, so the chords never leave their words (never the page).
const HERO = `
<section class="s-ct-chart" data-ui="transposer-chart">
  <div class="s-ct-head">
    <div class="min-w-0"><h2 data-chart-title></h2><p aria-live="polite" data-found></p></div>
    <button type="button" class="s-ts-pill" data-ui="transposer-sample" data-try data-w="sample"></button>
    <button type="button" class="s-ts-pill" data-ui="transposer-clear" data-empty data-w="clear"></button>
  </div>
  <div class="s-ct-paper">
    <textarea spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" data-ui="transposer-input" data-input></textarea>
    <pre tabindex="0" translate="no" data-ui="transposer-output" data-output hidden></pre>
  </div>
</section>`;

// The keys and the shift side by side; under them what it did, the guitar's capo, and Share the change once the chart
// has moved (docs/improvement-log.md, row 5).
const READOUT = `
<div class="s-ct-keys" data-ui="transposer-keys">
  <p class="s-ct-later" data-key-later><b data-w="key"></b><span data-w="keyLater"></span></p>
  <p class="s-ct-pair" translate="no" data-keys><span><small data-w="yourKey"></small><b data-key-from></b></span><i aria-hidden="true" data-arrow></i><span data-to><small data-w="newKey"></small><b data-key-to></b></span></p>
</div>
<div class="s-ct-line">
  <p><span data-shift></span> <span data-ui="transposer-capo" data-capo></span></p>
  <button type="button" class="s-ts-pill" data-share data-ui="transposer-share" data-w="share"></button>
  <span class="text-good empty:hidden" aria-live="polite" data-share-said></span>
</div>`;

const MAJOR_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']; // i18n-ignore: key names

export function mountChordTransposer(root, { words = {}, onShared = null } = {}) {
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(root, { more: w('settings'), done: w('done'), title: w('settingsTitle'), reset: w('reset') });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    const card = ui.element;
    card.dataset.tool = 'chord-transposer';
    const $ = (selector) => card.querySelector(selector);
    const text = (selector, value) => ($(selector).textContent = value ?? '');
    for (const el of card.querySelectorAll('[data-w]')) el.textContent = w(el.dataset.w);
    $('[data-arrow]').innerHTML = iconSvg('next', 22); // our own drawing
    $('[data-input]').placeholder = w('placeholder');
    $('[data-input]').setAttribute('aria-label', w('yourChart'));

    const prefs = toolPrefs('chord-transposer', { defaults: DEFAULTS, valid: VALID });
    const settings = prefs.value;
    let by = 0;
    let view = 'input';
    $('[data-input]').value = settings.text;

    const shiftStep = stepper($('.s-ct-keys'), { hook: 'transposer-shift', label: w('transpose'), name: w('transpose'), lower: w('lower'), higher: w('higher'), step: (d) => shift(by + d) });
    const modes = segmented(ui.modes, [{ key: 'input', label: w('yourChart') }, { key: 'output', label: w('transposed') }], { current: view, label: w('modes'), pick: (key) => {
        view = key;
        render();
    } });
    // Settings: straight to a key, how the new key is spelled, a sample or a clean sheet, and that it all stays here.
    const toKey = selectRow(ui.sheet, { label: w('toKey'), attr: 'toKey', options: [['', w('noChart')]], pick: (value) => {
        const k = key();
        if (!k) return;
        // The nearer way, up or down.
        let d = pc(Number(value) - k.tonic);
        if (d > 6) d -= 12;
        shift(d);
    } });
    const spelled = barRow(ui.sheet, { label: w('spelling'), items: ['auto', 'sharps', 'flats'].map((key) => ({ key, label: w(key) })), current: settings.spelling, attr: 'spelling', pick: (value) => {
        settings.spelling = value;
        prefs.save();
        render();
    } });
    const [, clearButton] = actionsRow(ui.sheet, { buttons: [
        { label: w('sample'), hook: 'sample', press: sample },
        { label: w('clearChart'), hook: 'clear', press: clear },
    ] }).buttons;
    noteRow(ui.sheet, w('kept'), { lock: true });

    const key = () => guessKey(settings.text);
    /** Flats or sharps for the new key: as asked, or as the new key is written. */
    function flatsNow() {
        if (settings.spelling !== 'auto') return settings.spelling === 'flats';
        const k = key();
        return k ? flatsFor(k.tonic + by, k.minor) : false;
    }
    const keyText = (tonic, minor) => `${noteSpelling(tonic, settings.spelling === 'auto' ? flatsFor(tonic, minor) : settings.spelling === 'flats')}${minor ? 'm' : ''}`;
    const output = () => transposeSheet(settings.text, by, { flats: flatsNow() });

    function render() {
        const k = key();
        const count = chordsOf(settings.text).length;
        card.dataset.view = view;
        card.dataset.shift = String(by);
        modes.set(view);
        shiftStep.set(by > 0 ? `+${by}` : by < 0 ? `−${-by}` : '0', { atLow: by <= -RANGE, atHigh: by >= RANGE });
        // Before there's a chart, what the keys will be; then its key, and the new one once it has moved.
        $('[data-key-later]').hidden = !!k;
        $('[data-keys]').hidden = !k;
        text('[data-key-from]', k ? keyText(k.tonic, k.minor) : '');
        text('[data-key-to]', k ? keyText(k.tonic + by, k.minor) : '');
        for (const el of [$('[data-arrow]'), $('[data-to]')]) el.hidden = !by;
        text('[data-shift]', !k ? (settings.text.trim() ? '' : w('copyLater')) : !by ? w('asWritten') : fill(w(Math.abs(by) === 1 ? (by > 0 ? 'shiftUpOne' : 'shiftDownOne') : by > 0 ? 'shiftUp' : 'shiftDown'), { n: Math.abs(by) }));
        const empty = !settings.text.trim();
        $('[data-try]').hidden = !empty;
        $('[data-empty]').hidden = empty;
        // The guitar in the new key: the capo for open shapes.
        const capo = k ? capoFor(pc(k.tonic + by), k.minor) : null;
        text('[data-capo]', !capo ? '' : capo.capo ? fill(w('guitar'), { n: capo.capo, shape: keyText(capo.shape, k.minor) }) : fill(w('guitarOpen'), { key: keyText(k.tonic + by, k.minor) }));
        $('[data-capo]').hidden = !capo;
        $('[data-share]').hidden = !k || !by || !count;
        $('[data-input]').hidden = view !== 'input';
        $('[data-output]').hidden = view !== 'output';
        if (view === 'output') draw($('[data-output]'), empty ? '' : output());
        text('[data-chart-title]', w(view === 'output' ? 'movedTitle' : empty ? 'pasteTitle' : 'yourChart'));
        text('[data-found]', empty ? w('idleHint') : !count ? w('notChords') : count === 1 ? w('chordFound') : fill(w('chordsFound'), { n: count }));
        $('[data-found]').dataset.tone = !empty && !count ? 'warn' : '';
        ui.setPrimary({ label: w('copy'), icon: 'copy' });
        ui.primary.disabled = !count;
        spelled.set(settings.spelling);
        clearButton.disabled = empty;
        toKey.refill(k ? MAJOR_NAMES.map((_, i) => [String(i), keyText(i, k.minor)]) : [['', w('noChart')]]);
        toKey.set(k ? String(pc(k.tonic + by)) : '');
        toKey.select.disabled = !k;
        toKey.say(k ? '' : w('chartFirst'));
    }

    /** The moved chart, its chords in color: a chord line's every word, an inline chord with its brackets. */
    function draw(into, chart) {
        into.replaceChildren(...readSheet(chart).flatMap(({ text: line, kind }, i) => {
            const parts = kind === 'text' ? [line] : line.split(kind === 'inline' ? /(\[[^\]]+\])/ : /(\S+)/);
            const nodes = parts.map((part, k) => (k % 2 ? Object.assign(document.createElement('b'), { textContent: part }) : part));
            return i ? ['\n', ...nodes] : nodes;
        }));
    }

    /** Moves the chart to `next` semitones from as written (and shows the result). */
    function shift(next) {
        by = Math.max(-RANGE, Math.min(RANGE, next));
        if (settings.text.trim()) view = 'output';
        render();
    }

    function set(value) {
        settings.text = value;
        prefs.save();
        render();
    }

    // Settings' Reset: the settings back to their defaults; the chart stays (it's the person's, not a setting).
    ui.onReset(() => {
        const kept = settings.text;
        prefs.reset();
        settings.text = kept;
        prefs.save();
        by = 0;
        render();
    });
    $('[data-input]').addEventListener('input', (event) => set(event.target.value));
    function sample() {
        $('[data-input]').value = w('sampleText');
        view = 'input';
        set(w('sampleText'));
        ui.openSheet(false);
    }
    function clear() {
        $('[data-input]').value = '';
        by = 0;
        view = 'input';
        set('');
        ui.openSheet(false);
    }
    $('[data-try]').addEventListener('click', () => {
        sample();
        modes.element.querySelector('[data-segment=output]').focus();
    });
    $('[data-empty]').addEventListener('click', () => {
        clear();
        $('[data-input]').focus();
    });
    // Share the change: the keys and the first chords, before and after, as a card made on the device (result-card.js
    // drawAnswerCard), with the line and the tool's link (?ref=share-chord-transposer). Never the chart's words.
    $('[data-share]').addEventListener('click', async () => {
        const k = key();
        if (!k || !by) return;
        const button = $('[data-share]');
        const was = [...new Set(symbolsOf(settings.text))];
        const more = was.length > CARD_CHORDS ? ' …' : '';
        const from = keyText(k.tonic, k.minor);
        const to = keyText(k.tonic + by, k.minor);
        button.disabled = true;
        const done = await shareCard({
            fileName: 'chords-in-a-new-key.png',
            text: fill(w('shareText'), { from, to }),
            url: shareUrl('chord-transposer', 'share-chord-transposer'),
            draw: ({ drawAnswerCard }) => drawAnswerCard({
                words: {
                    title: w('cardTitle'), hero: `${from} → ${to}`, line: $('[data-shift]').textContent,
                    rows: [
                        [w('cardWas'), was.slice(0, CARD_CHORDS).join(' ') + more],
                        [w('cardNow'), was.slice(0, CARD_CHORDS).map((symbol) => transposeSymbol(symbol, by, flatsNow())).join(' ') + more],
                        ['', $('[data-capo]').hidden ? '' : $('[data-capo]').textContent],
                    ].filter((row) => row[1]),
                    challenge: w('cardChallenge'), tagline: w('cardTagline'), site: w('cardSite'),
                },
                color: partInk(2),
            }),
        });
        if (done === 'saved') text('[data-share-said]', w('cardSaved'));
        if (done) onShared?.('chord-transposer', done);
        button.disabled = false;
    });
    ui.onPrimary(async () => {
        try {
            await navigator.clipboard.writeText(output());
            ui.setPrimary({ label: w('copied'), icon: 'copy' });
        } catch (error) {
            console.warn('The chart was not copied', error);
        }
    });
    render();
    return {
        set(value) {
            $('[data-input]').value = value;
            set(value);
        },
        shift,
        output,
        stop() {
            shiftStep.destroy();
        },
        element: card,
    };
}
