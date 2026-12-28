// The four-part harmony voicer, /tools/four-part-harmony (docs/tools-plan.md, batch 5; the check in
// docs/tools/competitors-transposer-satb.md, section 2), on the tools' one layout (js/public/tool-layout.js):
// type chords ("C Am F G7 C") and get four singable parts, soprano, alto, tenor and bass, voiced as the
// app's own arranger voices a song for a choir: voices that hold or move by step, no parallel fifths or
// octaves, the third there, the leading tone and the seventh resolving, each part in its range. The setup
// is the chords, with Share beside them; the main thing is the grand staff, one color a part, over the parts' own table,
// a column of the table under the same chord's column of the staff (the one sounding lit in both), each part's name a
// checkbox to leave it out (hear one part alone, or sing it yourself); the pill says the key and that it's voiced, or
// what it couldn't read; Play is the action. In Settings: the arranger's styles (Simple keeps every root in the bass, as
// a chord symbol means; Warm lets the bass take a first inversion for a smoother line; Bright lifts the alto and tenor),
// the tempo, and copying the parts.
//
// A thin wrapper: the chords read by notes.js parseChordSymbol() and chordQuality() (the arranger's
// qualities; richer chords sung as the chord under them), the soprano chosen here from each chord's tones
// (the smoothest line in the soprano's range, ending on the root), and alto, tenor and bass from
// js/arrange.js arrange() with the chords given, as the template creator voices a song. The staff is
// js/public/staff.js grandStaff(), the sound voices.js voice() on the audio clock. A slash chord keeps its
// bass (G/B: B in the bass, the arranger's slashBass). The settings stay on this device (tool-prefs.js).
// The words come from the page (:n, :chord, :key and :bar are filled in here), set as text.
//
//   import { mountSatbVoicer, WORDS } from '/js/public/tools/satb-voicer.js';
//   const voicer = mountSatbVoicer(el, { words });
//
// The handle: set(text), voiced(), play(), stop() and element. readChords(), keyOf() and voiceSatb() are pure.

import { arrange, STYLES, TONES } from '../../arrange.js';
import { midiToHz } from '../../dsp.js';
import { chordQuality, parseChordSymbol } from '../../notes.js';
import { grandStaff } from '../staff.js';
import { toolLayout } from '../tool-layout.js';
import { toolPrefs } from '../tool-prefs.js';
import { actionsRow, barRow, sliderRow } from '../tool-settings.js';
import { audio, voice } from '../voices.js';
import { partInk, SHARE_FILES, shareCard, shareUrl } from './share-card.js';

/** The words a page passes, each translated. */
export const WORDS = [
    'chords', 'placeholder', 'idleHint', 'voicedHint', 'unknown', 'parallels', 'inKey', 'hear', 'soprano', 'alto', 'tenor', 'bass',
    'partOn', 'play', 'playSome', 'stop', 'settings', 'settingsTitle', 'reset', 'done', 'style', 'simple', 'warm', 'bright', 'simpleSays', 'warmSays', 'brightSays',
    'tempo', 'slower', 'faster', 'bpm', 'copy', 'copied',
    'staffLabel', 'sample', 'share', 'shareText', 'cardTitle', 'cardChallenge', 'cardTagline', 'cardSite', 'cardSaved',
];

// The share card's drawing (share-card.js), kept offline by the tools' service worker (page.js).
export const WARM = SHARE_FILES;
const CARD_CHORDS = 6; // a card shows the first six chords (and says there are more)

export const PARTS = ['soprano', 'alto', 'tenor', 'bass'];
const SOPRANO = { low: 62, high: 77, home: 67 }; // D4 to F5, around G4 (where a hymnal's soprano sits)
const BEATS = 2; // each chord held two beats
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));
const pc = (n) => ((n % 12) + 12) % 12;

const LETTERS = [0, 2, 4, 5, 7, 9, 11]; // C D E F G A B, as pitch classes
const LETTER_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B']; // i18n-ignore: note names
const DEGREES = { 0: 0, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6 }; // letters above the root, by semitones above it

/**
 * A part's note written as its chord has it (B♭ in a B♭ chord, never A♯): `{ midi, letter, octave, accidental, name }`,
 * letter 0 to 6 from C (staff.js's spelled note).
 */
export function spellIn(chord, midi) {
    const [, root, bass = ''] = /^([A-G])[^/]*(?:\/([A-G]))?/.exec(chord.symbol) ?? [];
    const above = pc(midi - chord.root);
    const slash = bass && pc(midi) === chord.bass;
    const steps = above === 9 && chord.quality === 'dim7' ? 6 : DEGREES[above] ?? 0;
    const letter = slash ? LETTER_NAMES.indexOf(bass) : (LETTER_NAMES.indexOf(root) + steps) % 7;
    const accidental = pc(midi - LETTERS[letter] + 6) - 6;
    const octave = Math.floor((midi - accidental) / 12) - 1;
    const sign = { 1: '♯', 2: '♯♯', '-1': '♭', '-2': '♭♭' }[accidental] ?? '';
    return { midi, letter, octave, accidental, name: `${LETTER_NAMES[letter]}${sign}${octave}` };
}

/** Typed chords ("C | Am F | G7 C", commas too) as `{ chords, unknown }`: each chord `{ symbol, root, quality, bass }`. */
export function readChords(text) {
    const chords = [];
    const unknown = [];
    for (const word of String(text ?? '').split(/[\s,|]+/).filter(Boolean)) {
        const c = parseChordSymbol(word);
        const quality = c ? chordQuality(c.suffix) : null;
        if (c && quality) chords.push({ symbol: word, root: c.root, quality, bass: c.bass });
        else unknown.push(word);
    }
    return { chords, unknown };
}

/** The key the chords are in: the last chord's root (songs end at home) when it's major or minor, else the first's. */
export function keyOf(chords) {
    const home = ['maj', 'min'].includes(chords.at(-1)?.quality) ? chords.at(-1) : chords[0];
    return home ? { tonic: home.root, mode: home.quality === 'min' ? 'minor' : 'major' } : { tonic: 0, mode: 'major' };
}

/**
 * The soprano: one note a chord from its tones in the soprano's range, the smoothest line (steps over
 * leaps, near the middle of the range, no parallel octaves or fifths against the root in the bass),
 * ending on the root when the last chord is home, and resolving as the top line must (the arranger's
 * check: a dominant seventh steps down, and the leading tone on V rises to the tonic on I). A search over
 * the whole line.
 */
export function sopranoLine(chords, key = keyOf(chords)) {
    const leading = pc(key.tonic + 11);
    const options = chords.map((c) => {
        const tones = TONES[c.quality].map((t) => pc(c.root + t));
        const out = [];
        for (let p = SOPRANO.low; p <= SOPRANO.high; p++) if (tones.includes(pc(p))) out.push(p);
        return out;
    });
    // Over a slash chord's bass (G/B), not the same note on top: it's usually the third, and never doubled in the outer parts.
    const standing = (p, i) => 0.08 * Math.abs(p - SOPRANO.home) + (i === chords.length - 1 && pc(p) !== chords[i].root ? 2 : 0)
        + (chords[i].bass !== null && chords[i].bass !== undefined && chords[i].bass !== chords[i].root && pc(p) === chords[i].bass ? 4 : 0);
    const moving = (p, q, i) => {
        const leap = Math.abs(q - p);
        let cost = leap <= 2 ? leap * 0.3 : leap <= 4 ? 0.6 + leap * 0.4 : 2 + leap * 0.6;
        // The bass sings the root: the same fifth or octave over it twice running, both moving, is a parallel.
        const was = pc(p - chords[i - 1].root);
        const now = pc(q - chords[i].root);
        if (chords[i].root !== chords[i - 1].root && p !== q && was === now && (now === 0 || now === 7)) cost += 6;
        // A dominant seventh on top steps down (G7's F to E).
        if (chords[i - 1].quality === 'dom7' && was === 10 && !(q < p && p - q <= 2)) cost += 6;
        // The leading tone on top, V going to I, rises to the tonic (B to C).
        if (pc(p) === leading && chords[i - 1].root === pc(key.tonic + 7) && chords[i].root === key.tonic && q !== p + 1) cost += 6;
        return cost;
    };
    let total = options[0].map((p) => standing(p, 0));
    const back = [];
    for (let i = 1; i < options.length; i++) {
        const from = [];
        total = options[i].map((q) => {
            let best = Infinity;
            let arg = 0;
            options[i - 1].forEach((p, j) => {
                const cost = total[j] + moving(p, q, i);
                if (cost < best) [best, arg] = [cost, j];
            });
            from.push(arg);
            return best + standing(q, i);
        });
        back.push(from);
    }
    let k = total.indexOf(Math.min(...total));
    const picked = [k];
    for (let i = back.length - 1; i >= 0; i--) picked.unshift((k = back[i][k]));
    return picked.map((j, i) => options[i][j]);
}

/**
 * Four parts for the chords: `{ soprano, alto, tenor, bass, key, warnings }`, each part a pitch a chord
 * (MIDI), the lower three from the app's arranger under the soprano. `warnings` are the chords (by
 * index) where the soprano and bass still move in parallel fifths or octaves.
 */
export function voiceSatb(chords, { style = 'simple' } = {}) {
    if (!chords.length) return null;
    const key = keyOf(chords);
    const soprano = sopranoLine(chords, key);
    // Each chord its own syllable ("oo"), so the arranger voices every chord afresh: on no syllable it would
    // hold the alto and tenor over the change, as under a tune's long note.
    const melody = soprano.map((pitch, i) => ({ beat: i * BEATS, length: BEATS, pitch, lyric: 'oo' }));
    // A slash chord's bass (G/B) is kept: the arranger pins it and voices the other three over it.
    const given = chords.map((c, i) => ({ beat: i * BEATS, root: c.root, quality: c.quality, bass: c.bass }));
    // `four`: all four parts always sing (the arranger's textbook voicing: complete chords, the root doubled).
    const result = arrange(melody, { key, timeSignature: '4/4', style, chords: given, phraseEnds: [chords.length * BEATS], four: true, slashBass: true });
    // A part's note at each chord (the arranger may hold a note across chords, or move within one: the first sounding).
    const at = (line, beat) => line.findLast((n) => n.beat <= beat + 1e-6 && n.beat + n.length > beat + 1e-6)?.pitch ?? line.find((n) => n.beat >= beat)?.pitch ?? null;
    const part = (line) => chords.map((_, i) => at(line, i * BEATS));
    const bass = part(result.parts.bass);
    const warnings = result.warnings.map((beat) => Math.round(beat / BEATS));
    return { soprano, alto: part(result.parts.alto), tenor: part(result.parts.tenor), bass, key, warnings };
}

/** The settings, remembered on this device (js/public/tool-prefs.js): the chords typed (a convenience), the style and tempo. */
const DEFAULTS = { text: '', style: 'simple', tempo: 72 };
const VALID = { style: (v) => STYLES.includes(v), tempo: (v) => Number.isInteger(v) && v >= 40 && v <= 160 };

const INPUT = `
<div class="s-4p-setup">
  <label><span class="sr-only" data-w="chords"></span><input type="text" class="input" translate="no" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" data-ui="satb-chords" data-chords></label>
  <button type="button" class="s-tl-second" data-share data-ui="satb-share" data-w="share"></button>
</div>`;

// The staff over the parts' table, in one box that slides sideways together when there are many chords.
const HERO = `
<div class="s-4p" data-scroller>
  <div class="s-4p-staff" data-ui="satb-staff" data-staff></div>
  <table translate="no" data-ui="satb-table">
    <thead><tr data-head></tr></thead>
    <tbody data-ui="satb-parts" data-rows></tbody>
  </table>
</div>
<p class="text-sm text-good empty:hidden" aria-live="polite" data-share-said></p>`;

const STEMS = { soprano: 'up', alto: 'down', tenor: 'up', bass: 'down' };

export function mountSatbVoicer(root, { words = {}, onShared = null } = {}) {
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(root, { more: w('settings'), done: w('done'), title: w('settingsTitle'), reset: w('reset') });
    ui.modes.innerHTML = INPUT;
    ui.hero.innerHTML = HERO;
    const card = ui.element;
    card.dataset.tool = 'satb-voicer';
    const $ = (selector) => card.querySelector(selector);
    const text = (selector, value) => ($(selector).textContent = value ?? '');
    for (const el of card.querySelectorAll('[data-w]')) el.textContent = w(el.dataset.w);
    $('[data-chords]').placeholder = w('placeholder');

    const prefs = toolPrefs('four-part-harmony', { defaults: DEFAULTS, valid: VALID });
    const settings = prefs.value;
    if (!settings.text) settings.text = w('sample');
    $('[data-chords]').value = settings.text;
    const on = { soprano: true, alto: true, tenor: true, bass: true };
    let read = { chords: [], unknown: [] };
    let parts = null;
    let sounding = [];
    let lit = -1;
    let raf = 0;

    const styles = barRow(ui.sheet, { label: w('style'), items: STYLES.map((key) => ({ key, label: w(key) })), current: settings.style, attr: 'style', pick: (key) => {
        settings.style = key;
        prefs.save();
        compute();
    } });
    const tempo = sliderRow(ui.sheet, { label: w('tempo'), min: 40, max: 160, step: 2, value: settings.tempo, attr: 'tempo', low: w('slower'), high: w('faster'), say: (n) => fill(w('bpm'), { n }), input: (n) => {
        settings.tempo = n;
        prefs.save();
        stop();
        render();
    } });
    const copying = actionsRow(ui.sheet, { buttons: [{ label: w('copy'), icon: 'copy', hook: 'copy', press: copy }] });

    const noteName = (midi, i) => (midi === null ? '–' : spellIn(read.chords[i], midi).name);

    /** The key the chords are in ("C", "Am"), or nothing before they're voiced. */
    function keyText() {
        return parts ? `${['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][parts.key.tonic]}${parts.key.mode === 'minor' ? 'm' : ''}` : ''; // i18n-ignore: key names
    }

    function compute() {
        stop();
        read = readChords(settings.text);
        parts = read.chords.length ? voiceSatb(read.chords, { style: settings.style }) : null;
        render();
    }

    function render() {
        card.dataset.voiced = String(!!parts);
        const names = read.chords.map((c) => c.symbol);
        const shown = PARTS.filter((p) => on[p]);
        // The columns: the staff's stand over the table's, sharing out the width there is; past that, both slide together.
        const width = $('[data-scroller]').clientWidth || 340;
        const first = width < 330 ? 96 : 112;
        const each = Math.max(39, ...names.map((n) => 14 + n.length * 9), names.length ? Math.floor((width - first) / names.length) : 0);
        // The staff's lines closer or further apart, as the screen has room.
        const fits = (query) => matchMedia(query).matches;
        const gap = fits('(max-width: 767px) and (max-height: 640px)') ? 5 : fits('(max-width: 767px) and (min-height: 800px)') ? 9 : fits('(min-width: 768px) and (max-height: 800px)') ? 6 : 7;
        // Soprano and alto on the treble staff, tenor and bass on the bass staff, as a choir's score has them.
        const columns = parts ? read.chords.map((chord, i) => shown.filter((p) => parts[p][i] !== null).map((p) => ({ ...spellIn(chord, parts[p][i]), part: p, stem: STEMS[p] }))) : [];
        const upper = shown.filter((p) => p === 'soprano' || p === 'alto').length;
        $('[data-staff]').replaceChildren(grandStaff(columns, { upper, gap, lead: first + each / 2, column: each, width: first + each * Math.max(1, names.length), label: fill(w('staffLabel'), { n: columns.length }) }));
        // The parts by name, chord by chord: the name is the part's checkbox.
        const cell = (tag, textContent, i) => {
            const el = Object.assign(document.createElement(tag), { textContent });
            if (i !== undefined) el.dataset.column = i;
            return el;
        };
        const table = $('[data-ui=satb-table]');
        table.style.width = `${first + each * Math.max(1, names.length)}px`;
        table.style.setProperty('--first', `${first}px`);
        const focused = document.activeElement?.dataset?.part;
        $('[data-head]').replaceChildren(cell('th', w('hear')), ...names.map((n, i) => cell('th', n, i)));
        $('[data-rows]').replaceChildren(...PARTS.map((p) => {
            const tr = document.createElement('tr');
            tr.dataset.row = p;
            const head = document.createElement('th');
            head.scope = 'row';
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.part = p;
            b.setAttribute('role', 'checkbox');
            b.setAttribute('aria-checked', String(on[p]));
            b.setAttribute('aria-label', fill(w('partOn'), { part: w(p) }));
            b.append(Object.assign(document.createElement('span'), { className: 's-ts-tick' }), w(p));
            head.append(b);
            tr.append(head, ...(parts ? parts[p].map((n, i) => cell('td', noteName(n, i), i)) : [cell('td', '')]));
            return tr;
        }));
        if (focused) $(`[data-part="${focused}"]`)?.focus({ preventScroll: true });
        if (!settings.text.trim()) ui.setStatus({ hint: w('idleHint') });
        else if (read.unknown.length) ui.setStatus({ tone: 'warn', text: fill(w('unknown'), { chord: read.unknown[0] }) });
        else if (parts) ui.setStatus({ tone: parts.warnings.length ? 'muted' : 'good', text: fill(w('inKey'), { key: keyText() }), hint: parts.warnings.length ? fill(w('parallels'), { bar: parts.warnings[0] + 1 }) : w('voicedHint') });
        else ui.setStatus({ hint: w('idleHint') });
        const playing = sounding.length > 0;
        ui.setPrimary({ label: w(playing ? 'stop' : shown.length < PARTS.length ? 'playSome' : 'play'), active: playing });
        ui.primary.disabled = !parts;
        copying.buttons[0].disabled = !parts;
        $('[data-share]').hidden = !parts || read.unknown.length > 0;
        styles.say(w(`${settings.style}Says`));
        lit = null;
        light(-1);
    }

    /** Lights the chord sounding now on the staff and in the table (the display only). */
    function light(i) {
        if (i === lit) return;
        lit = i;
        for (const el of $('[data-scroller]').querySelectorAll('[data-column]')) el.toggleAttribute('data-lit', Number(el.dataset.column) === i);
    }

    function stop() {
        cancelAnimationFrame(raf);
        for (const v of sounding) v.stop();
        sounding = [];
    }

    /** The parts that are on, each chord held its two beats, on the audio clock; the staff follows. */
    function play() {
        if (!parts) return;
        stop();
        const c = audio();
        const beat = 60 / settings.tempo;
        const t0 = c.currentTime + 0.08;
        for (const p of PARTS.filter((x) => on[x])) {
            parts[p].forEach((midi, i) => {
                if (midi === null) return;
                const at = t0 + i * BEATS * beat;
                const v = voice(midiToHz(midi), { at, timbre: 'oo', level: 0.07, attack: 0.05, release: 0.12 });
                v.stop(at + BEATS * beat - 0.04 - c.currentTime);
                sounding.push(v);
            });
        }
        const mine = sounding;
        const length = read.chords.length * BEATS * beat;
        const follow = () => {
            if (sounding !== mine) return;
            const i = Math.floor((c.currentTime - t0) / (BEATS * beat));
            light(i >= 0 && i < read.chords.length ? i : -1);
            raf = requestAnimationFrame(follow);
        };
        raf = requestAnimationFrame(follow);
        render();
        Promise.all(mine.map((v) => v.ended)).then(() => {
            if (sounding !== mine) return;
            cancelAnimationFrame(raf);
            sounding = [];
            render();
        });
        return length;
    }

    // Settings' Reset: the style and tempo back to their defaults; the chords typed stay.
    ui.onReset(() => {
        const kept = settings.text;
        prefs.reset();
        settings.text = kept;
        prefs.save();
        styles.set(settings.style);
        tempo.set(settings.tempo);
        compute();
    });
    $('[data-chords]').addEventListener('input', (event) => {
        settings.text = event.target.value;
        prefs.save();
        compute();
    });
    $('[data-rows]').addEventListener('click', (event) => {
        const b = event.target.closest('[data-part]');
        if (!b) return;
        on[b.dataset.part] = !on[b.dataset.part];
        // Never all four off: the last one stays.
        if (!Object.values(on).some(Boolean)) on[b.dataset.part] = true;
        stop();
        render();
    });
    // Share the parts: the chords and each part's notes as a card made on the device (result-card.js drawAnswerCard), with
    // the line and the tool's link (?ref=share-four-part-harmony). The first six chords; nothing about who.
    $('[data-share]').addEventListener('click', async () => {
        if (!parts) return;
        const button = $('[data-share]');
        const more = read.chords.length > CARD_CHORDS ? ' …' : '';
        const first = (list) => list.slice(0, CARD_CHORDS).join(' ') + more;
        const chords = first(read.chords.map((c) => c.symbol));
        button.disabled = true;
        const done = await shareCard({
            fileName: 'four-part-harmony.png',
            text: fill(w('shareText'), { chords: read.chords.map((c) => c.symbol).join(' ') }),
            url: shareUrl('four-part-harmony', 'share-four-part-harmony'),
            draw: ({ drawAnswerCard }) => drawAnswerCard({
                words: {
                    title: w('cardTitle'), hero: chords, line: fill(w('inKey'), { key: keyText() }),
                    rows: PARTS.map((p) => [w(p), first(parts[p].map(noteName))]),
                    challenge: w('cardChallenge'), tagline: w('cardTagline'), site: w('cardSite'),
                },
                color: partInk(4),
            }),
        });
        if (done === 'saved') text('[data-share-said]', w('cardSaved'));
        if (done) onShared?.('four-part-harmony', done);
        button.disabled = false;
    });
    async function copy() {
        if (!parts) return;
        const lines = [['', ...read.chords.map((c) => c.symbol)], ...PARTS.map((p) => [w(p), ...parts[p].map(noteName)])].map((cells) => cells.join('\t'));
        try {
            await navigator.clipboard.writeText(lines.join('\n'));
            copying.say(w('copied'));
        } catch (error) {
            console.warn('The parts were not copied', error);
        }
    }
    ui.onPrimary(() => {
        if (!sounding.length) return play();
        stop();
        render();
    });
    compute();
    // The columns share out the width there is: again when it changes (a phone turned).
    let drawnAt = $('[data-scroller]').clientWidth;
    const watch = new ResizeObserver(() => {
        if ($('[data-scroller]').clientWidth === drawnAt) return;
        drawnAt = $('[data-scroller]').clientWidth;
        render();
    });
    watch.observe($('[data-scroller]'));
    return {
        set(value) {
            $('[data-chords]').value = value;
            settings.text = value;
            prefs.save();
            compute();
        },
        voiced: () => parts,
        play,
        stop,
        element: card,
    };
}
