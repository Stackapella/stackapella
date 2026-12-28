// The free vocal range test (/tools/vocal-range-test, docs/tools-plan.md), built to the competitor
// review's spec (docs/tools/competitors-tuner-metronome-range.md, "UX spec (range test)"). Two
// guided steps, low then high, each retryable: a note held for about a second counts, a keyboard
// shows the note live, and each found note is played back ("We heard G2") so an octave error is a
// ten-second fix, never a silent one. The two steps stand as two numbered cards all the way through, each filling with
// its note, and on the result a stepper to move it. The result: the voice type it's closest to, phrased as a guess with one
// honest line, the range in notes and its span, and the choir part that suits it. It sits on the tools' one layout
// (tool-layout.js): the hero is the step (its words and the live note, big), the status pill says how it's going, the bar
// carries the step's one action (Start, Done, Sounds right, Start again), and the panel is a piano with every voice type's
// usual range along it, yours over them once it's found; under it, on the result, the range on a staff and what it means.
// Settings holds an optional comfortable range, note names and the results saved on this device. A manual mode
// serves anyone without a mic (tap your lowest and highest keys).
//
// A thin wrapper (docs/tools-plan.md, "Shared modules"): the mic and the pitch tracker from
// live-mic.js, the held note from listen.js (the app's own Find your note, its range check's one
// second hold), the voice types from theory.js, note names from notes.js, the notes played back
// through voices.js, the staff from staff.js. Nothing is recorded or sent; saved results stay on
// this device. The words come from the page (its view translates them).
//
//   import { mountRangeTest, WORDS } from '/js/public/tools/vocal-range-test.js';
//   mountRangeTest(el, { words, onResult: ({ low, high, type }) => ..., onError: (reason) => ... });

import { listen, reasonOf, TRACKER_FILES } from '../live-mic.js';
import { micRow, onPicked, savedMic, settleMic } from '../mic-pick.js';
import { iconSvg, segmented, sheetRow, stepper, toolLayout } from '../tool-layout.js';
import { toolPrefs } from '../tool-prefs.js';
import { barRow } from '../tool-settings.js';
import { across, isBlack, PIANO, spanBar } from '../piano.js';
import { grandStaff } from '../staff.js';
import { audio, voice } from '../voices.js';
import { hzToMidi, midiToHz } from '../../dsp.js';
import { hear, listener } from '../../listen.js';
import { SHARE_FILES, shareCard, shareUrl } from './share-card.js';
import { pageNaming, pitchName } from '../../notes.js';
import { CHOIR_PARTS, VOICE_TYPES, voiceTypes } from '../../theory.js';

// The pitch tracker's files, kept offline by the tools' service worker (page.js) before a first Listen or Start.
// The pitch tracker for the mic, and the share card's drawing (Share my range), kept for offline use.
export const WARM = [...TRACKER_FILES, ...SHARE_FILES];

/** The words a page passes, each translated (:note, :low, :high, :n, :type, :part and the span's pieces are filled in here). */
export const WORDS = [
    'heroTitle', 'heroSub', 'singLow', 'singLowHow', 'singHigh', 'singHighHow', 'lowestNote', 'highestNote', 'lower', 'higher', 'warmUp', 'start', 'rangeValue', 'lowTitle', 'lowHow', 'highTitle', 'highHow', 'noStrain', 'listening', 'tooQuiet', 'lowest', 'highest',
    'done', 'again', 'heard', 'playIt', 'right', 'tryAgain', 'falsetto', 'yes', 'no', 'notSure', 'yourRange', 'span', 'spanOctaves',
    'spanNotes', 'octave', 'octaves', 'note', 'notes', 'closest', 'choir', 'caveat', 'whatIs', 'whatIsAnswer',
    'bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano', 'bassOrTenor2', 'sopranoOrAlto',
    'more', 'ranges', 'you', 'typeRange', 'comfortTitle', 'comfortHow', 'comfortStart', 'comfortable', 'falsettoNote',
    'naming', 'letters', 'fixedDo', 'save', 'saved', 'history', 'retake', 'share', 'shareText', 'copied',
    'cardTitle', 'cardChallenge', 'cardTagline', 'cardSite', 'cardSaved',
    'manual', 'manualHow', 'manualLow', 'manualHigh', 'restart', 'keyboard', 'noMic', 'holding', 'settingsTitle', 'reset',
    'noFry', 'sinceLast', 'sinceSame', 'semitoneHigher', 'semitonesHigher', 'semitoneLower', 'semitonesLower', 'theSame',
    'micLabel',
];

export const HOLD_SECONDS = 1; // the app's range check holds a note this long (RANGE_HOLD_SECONDS)
const KEYS = { low: 36, high: 84 }; // C2 to C6 on the keyboard strip, widened to fit a range outside it
const COMFORT_SECONDS = 10;

// The page's words fill :names, as Laravel's language files write them (one regex, so :note never eats into :notes).
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));

// Note names and the saved results, remembered on this device (tool-prefs.js); a result must be a real range.
const DEFAULTS = { naming: pageNaming(['letters', 'fixed-do']), history: [] }; // German pages: letters until it offers German
const VALID = {
    naming: (v) => ['letters', 'fixed-do'].includes(v),
    history: (v) => Array.isArray(v) && v.every((h) => Number.isInteger(h?.low) && Number.isInteger(h?.high) && h.low < h.high),
};

/** A range's span in words: "1 octave and 9 semitones". */
export function spanWords(low, high, w) {
    const octaves = Math.floor((high - low) / 12);
    const rest = (high - low) % 12;
    const o = octaves === 1 ? w('octave') : fill(w('octaves'), { n: octaves });
    const n = rest === 1 ? w('note') : fill(w('notes'), { n: rest });
    if (!octaves) return fill(w('spanNotes'), { notes: n });
    if (!rest) return fill(w('spanOctaves'), { octaves: o });
    return fill(w('span'), { octaves: o, notes: n });
}

// The hero: the step's words and its live reading, or the result, over the two steps' cards.
const HERO = `
<div class="s-vr">
  <section data-panel="intro"><h2 class="s-lat-title" data-w="heroTitle"></h2><p class="s-lat-sub" data-w="heroSub"></p></section>
  <section data-panel="manual" hidden><h2 class="s-lat-title" aria-live="polite" data-manual-status></h2><p class="s-lat-sub" data-w="manualHow"></p></section>
  <section data-panel="result" data-ui="range-result" hidden><h2 class="s-lat-title" data-type data-ui="range-type"></h2><p class="s-lat-sub"><b translate="no" data-range></b>, <span data-span></span></p></section>
  <ol class="s-vr-steps" data-ui="range-steps" data-steps><li data-of="low"><b data-w="singLow"></b><span data-low-says></span><div data-low-slot hidden></div></li><li data-of="high"><b data-w="singHigh"></b><span data-high-says></span><div data-high-slot hidden></div></li></ol>
  <section data-panel="sing" hidden>
    <h2 class="sr-only" data-title></h2>
    <p class="s-vr-live" data-ui="range-live"><b translate="no" data-live-name>·</b><span translate="no" data-live-octave></span></p>
    <div class="s-vr-hold" aria-hidden="true"><i data-hold></i></div>
    <p class="s-vr-how" data-how></p>
    <p class="s-vr-how" data-strain></p>
  </section>
  <section data-panel="check" hidden>
    <h2 class="s-lat-title" data-heard data-ui="range-heard"></h2>
    <div class="s-vr-do"><button type="button" class="s-ts-pill" data-play-found></button><button type="button" class="s-ts-pill" data-retry data-ui="range-retry" data-w="tryAgain"></button></div>
    <div class="s-vr-falsetto" data-falsetto data-ui="range-falsetto" hidden><p data-w="falsetto"></p></div>
  </section>
  <p class="s-vr-how" data-warm data-w="warmUp"></p>
  <div data-found hidden>
    <p class="s-vr-choir" data-choir data-ui="range-choir"></p>
    <!-- Against the last result saved on this device (the tools review, 2026-11-14: rivals sell retesting; ours kept the history but never used it). -->
    <p class="s-vr-how" data-since data-ui="range-since" hidden></p>
    <div class="s-vr-do"><button type="button" class="s-ts-pill" data-share data-ui="range-share" data-w="share"></button><button type="button" class="s-ts-pill" data-save data-ui="range-save"></button></div>
    <p class="s-vr-how text-good empty:hidden" aria-live="polite" data-share-said></p>
  </div>
</div>`;

// The panel: the keyboard, with the Cs named under it, then every voice type's usual range along it.
const PANEL = `
<div class="s-vr-board" data-keyboard-wrap>
  <div class="relative flex w-full select-none" role="group" data-keyboard data-ui="range-keyboard"></div>
  <div class="s-tl-cs" aria-hidden="true" data-key-labels></div>
  <ul class="s-vr-types" data-compare></ul>
</div>`;

// Under the panel, on the result: the range as music, and what it does and doesn't say.
const ABOUT = `
<div data-staff data-ui="range-staff"></div>
<div><p data-w="caveat"></p><p data-falsetto-note hidden></p><details><summary data-w="whatIs"></summary><p data-w="whatIsAnswer"></p></details></div>`;

export function mountRangeTest(root, { words = {}, onResult = null, onShared = null, onError = null, deviceId = '', open = listen } = {}) {
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(root, { more: w('more'), done: w('done'), title: w('settingsTitle'), reset: w('reset') });
    ui.hero.innerHTML = HERO;
    ui.panel.innerHTML = PANEL;
    const about = Object.assign(document.createElement('section'), { className: 's-vr-about', innerHTML: ABOUT, hidden: true });
    ui.element.querySelector('[data-ui=tool-panel-block]').after(about);
    // The mic chooser (mic-pick.js), first in the sheet: shown once the mic is allowed and there's more than one input.
    micRow(ui.sheet, sheetRow);
    const $ = (sel) => root.querySelector(sel);
    const card = ui.element;
    card.dataset.tool = 'range';
    const prefs = toolPrefs('range', { defaults: DEFAULTS, valid: VALID, clean: (s) => ({ ...s, history: s.history.slice(0, 10) }) });
    let naming = prefs.value.naming;
    let history = prefs.value.history;
    // The results saved from the one on screen, so "since last time" compares it with the one before.
    const savedNow = new Set();
    const write = ({ naming: n, history: h }) => {
        prefs.value.naming = n;
        prefs.value.history = h;
        prefs.save();
    };
    let session = null;
    let step = 'intro'; // intro, low, check-low, high, check-high, result, manual
    let heard = listener();
    let lastAt = null;
    let live = null; // the note sounding now (MIDI, fractional), for the keyboard
    let best = null; // this step's lowest or highest held note
    let low = null;
    let high = null;
    let falsetto = null;
    let comfort = null; // { low, high } from the optional step
    let comforting = null; // { until, notes } while it listens
    let ignoreUntil = 0; // while a found note plays back, the mic hears the speaker: ignored
    let tone = null; // the note playing back

    // Settings: the comfortable range (optional), the notes' names, the results saved here.
    const comfortRow = sheetRow(ui.sheet, { label: w('comfortTitle'), hint: w('comfortHow') });
    comfortRow.element.classList.add('s-ts-panel');
    comfortRow.element.dataset.ui = 'range-comfort-row';
    comfortRow.side.innerHTML = `<button type="button" class="btn-secondary s-ts-action" data-comfort data-ui="range-comfort">${iconSvg('mic', 18)}<span data-w="comfortStart"></span></button>`;
    comfortRow.body.innerHTML = '<p class="s-vr-comfort empty:hidden" aria-live="polite" data-comfort-result></p>';
    const names = barRow(ui.sheet, { label: w('naming'), items: [{ key: 'letters', label: w('letters') }, { key: 'fixed-do', label: w('fixedDo') }], current: naming, attr: 'naming', pick: (key) => {
        naming = key;
        write({ naming, history });
        render();
    } });
    const past = sheetRow(ui.sheet, { label: w('history'), hint: w('retake') });
    past.body.innerHTML = '<ul class="s-vr-history" data-history></ul>';

    for (const el of root.querySelectorAll('[data-w]')) el.textContent = w(el.dataset.w);
    // "No mic? Pick your notes": beside the keyboard's name.
    const manualButton = Object.assign(document.createElement('button'), { type: 'button', className: 's-mic-link', textContent: w('manual') });
    manualButton.dataset.manual = '';
    manualButton.dataset.ui = 'range-manual';
    for (const [hook, key] of [['[data-play-found]', 'playIt']]) {
        $(hook).innerHTML = iconSvg('sound', 18); // our own drawing
        $(hook).append(Object.assign(document.createElement('span'), { textContent: w(key) }));
    }
    const answers = segmented($('[data-falsetto]'), [['yes', 'yes'], ['no', 'no'], ['unsure', 'notSure']].map(([key, word]) => ({ key, label: w(word) })), { label: w('falsetto'), pick: (key) => {
        falsetto = key;
        render();
    } });
    for (const b of answers.element.children) b.dataset.falsettoAnswer = b.dataset.segment;
    // The two notes found, each moved by a semitone where the ear (or the mic) was a step off.
    const nudge = (which, by) => {
        if (which === 'low') low = Math.max(24, Math.min(high - 1, low + by));
        else high = Math.min(96, Math.max(low + 1, high + by));
        voice(midiToHz(which === 'low' ? low : high), { level: 0.16, attack: 0.03 }).stop(0.7);
        savedNow.clear();
        render();
        onResult?.({ low, high, type: voiceTypes({ low, high })[0].type });
    };
    const lowStep = stepper($('[data-low-slot]'), { hook: 'range-lowest', label: w('lowestNote'), name: w('lowestNote'), lower: w('lower'), higher: w('higher'), step: (by) => nudge('low', by) });
    const highStep = stepper($('[data-high-slot]'), { hook: 'range-highest', label: w('highestNote'), name: w('highestNote'), lower: w('lower'), higher: w('higher'), step: (by) => nudge('high', by) });
    // A mic chosen in Settings: remembered (here and for the app, by name), and the test moves to it as it listens.
    onPicked(root.querySelector('[data-picker]'), (id) => session?.use?.(id).catch((error) => console.warn('That mic could not be opened', error)));
    $('[data-keyboard]').setAttribute('aria-label', w('keyboard'));
    const name = (midi) => {
        const p = pitchName(midi, { naming });
        return `${p.name}${p.octave}`;
    };
    const show = (panel, on) => { root.querySelector(`[data-panel=${panel}]`).hidden = !on; };

    // ---- The keyboard ----
    function keyRange() {
        const notes = [low, high, best, live === null ? null : Math.round(live), comfort?.low, comfort?.high].filter((n) => n !== null && n !== undefined);
        let from = Math.min(KEYS.low, ...notes);
        let to = Math.max(KEYS.high, ...notes);
        while (isBlack(from)) from -= 1;
        while (isBlack(to)) to += 1;
        return { from, to };
    }

    function renderKeyboard() {
        const { from, to } = keyRange();
        const board = $('[data-keyboard]');
        const manual = step === 'manual';
        board.style.minWidth = manual ? `${(to - from) * 18}px` : '';
        // Manual mode's keys are big enough to tap, so the strip scrolls; singing, it fits the width.
        $('[data-keyboard-wrap]').classList.toggle('overflow-x-auto', manual);
        $('[data-keyboard-wrap]').classList.toggle('overflow-x-hidden', !manual);
        const whites = [];
        for (let m = from; m <= to; m++) if (!isBlack(m)) whites.push(m);
        const pitch = live === null ? null : Math.round(live);
        const inRange = (m) => low !== null && high !== null && m >= Math.min(low, high) && m <= Math.max(low, high);
        const inComfort = (m) => comfort && m >= comfort.low && m <= comfort.high;
        // A piano's own colours in every theme (piano.js), the found and shaded notes in the theme's green.
        const keyClass = (m, black) => {
            const marked = m === best || m === low || m === high;
            if (m === pitch) return 'bg-accent';
            if (marked) return black ? PIANO.markBlack : PIANO.markWhite;
            if (inComfort(m)) return black ? PIANO.strongBlack : PIANO.strongWhite;
            if (inRange(m)) return black ? PIANO.shadeBlack : PIANO.shadeWhite;
            return black ? PIANO.black : PIANO.white;
        };
        const children = [];
        whites.forEach((m, i) => {
            const key = document.createElement(manual ? 'button' : 'span');
            if (manual) key.type = 'button';
            key.dataset.key = m;
            key.className = `relative h-full min-w-0 flex-1 rounded-b-md border ${PIANO.edge} ${keyClass(m, false)}`;
            if (manual) key.setAttribute('aria-label', name(m));
            else key.setAttribute('aria-hidden', 'true');
            children.push(key);
            const next = m + 1;
            if (next <= to && isBlack(next)) {
                const black = document.createElement(manual ? 'button' : 'span');
                if (manual) {
                    black.type = 'button';
                    black.setAttribute('aria-label', name(next));
                } else black.setAttribute('aria-hidden', 'true');
                black.dataset.key = next;
                black.className = `absolute top-0 z-10 h-[60%] -translate-x-1/2 rounded-b-md ${keyClass(next, true)}`;
                black.style.left = `${((i + 1) / whites.length) * 100}%`;
                black.style.width = `${(0.62 / whites.length) * 100}%`;
                children.push(black);
            }
        });
        board.replaceChildren(...children);
        // The Cs named under the keys, where there's room for the names.
        $('[data-key-labels]').replaceChildren(...whites.map((m, i) => (m % 12 === 0 ? [m, i] : null)).filter(Boolean).map(([m, i]) => {
            const label = document.createElement('span');
            label.style.setProperty('--at', `${((i + 0.5) / whites.length) * 100}%`);
            label.textContent = name(m);
            label.setAttribute('translate', 'no');
            return label;
        }));
        $('[data-key-labels]').style.minWidth = board.style.minWidth;
        // Every type's usual range along the keys, the closest marked, and yours over them once it's found.
        const where = across(from, to);
        const found = step === 'result' ? { low: Math.min(low, high), high: Math.max(low, high) } : null;
        const type = found && voiceTypes(found)[0].type;
        const types = $('[data-compare]');
        types.hidden = manual;
        types.replaceChildren();
        for (const [key, t] of [...(found ? [['you', found]] : []), ...Object.entries(VOICE_TYPES).reverse()]) {
            const li = document.createElement('li');
            const range = fill(w('typeRange'), { low: name(t.low), high: name(t.high) });
            li.dataset.type = key;
            if (key === type) li.dataset.closest = '';
            li.setAttribute('aria-label', `${w(key)}: ${range}`);
            const bar = spanBar(li, where);
            bar.set(t.low, t.high);
            bar.element.setAttribute('aria-hidden', 'true');
            bar.element.lastElementChild.append(Object.assign(document.createElement('b'), { textContent: w(key) }), ` ${range}`);
            types.append(li);
        }
        if (pitch !== null && manual === false) {
            const wrap = $('[data-keyboard-wrap]');
            const k = board.querySelector(`[data-key="${pitch}"]`);
            if (k && wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft = k.offsetLeft - wrap.clientWidth / 2;
        }
    }

    // ---- The steps ----
    function render() {
        card.dataset.step = step;
        const singing = step === 'low' || step === 'high';
        show('intro', step === 'intro');
        show('sing', singing);
        show('check', step === 'check-low' || step === 'check-high');
        show('manual', step === 'manual');
        show('result', step === 'result');
        const found = step === 'result';
        for (const [selector, on] of [['[data-warm]', step === 'intro'], ['[data-found]', found], ['[data-steps]', step !== 'manual']]) $(selector).hidden = !on;
        about.hidden = !found;
        // The two cards: the note asked for, the one being sung, the one found (and on the result, moved).
        const now = step.endsWith('low') ? 'low' : step.endsWith('high') ? 'high' : '';
        for (const [which, note, how] of [['low', low, 'singLowHow'], ['high', high, 'singHighHow']]) {
            const li = $(`[data-of=${which}]`);
            li.toggleAttribute('data-now', which === now);
            li.toggleAttribute('data-done', note !== null && step !== 'intro');
            $(`[data-${which}-says]`).hidden = found;
            $(`[data-${which}-slot]`).hidden = !found;
            const got = note ?? (which === now ? best : null);
            $(`[data-${which}-says]`).textContent = got === null ? w(how) : name(got);
        }
        if (singing) {
            $('[data-title]').textContent = w(step === 'low' ? 'lowTitle' : 'highTitle');
            $('[data-how]').textContent = w(step === 'low' ? 'lowHow' : 'highHow');
            // The low step's trap is a creak or growl counted as a note (the tools review: the commonest impossible low
            // result); the high step's is strain.
            $('[data-strain]').textContent = w(step === 'low' ? 'noFry' : 'noStrain');
            const p = live === null ? null : pitchName(live, { naming });
            $('[data-live-name]').textContent = p ? p.name : '·';
            $('[data-live-octave]').textContent = p ? String(p.octave) : '';
            $('[data-hold]').style.width = `${Math.min(1, heard.held / HOLD_SECONDS) * 100}%`;
            // The pill says how it's going; the lowest or highest so far is the panel's stat.
            ui.setStatus(heard.held > 0.15 ? { tone: 'good', text: w('holding') } : { tone: 'muted', text: w('listening') });
        }
        if (step === 'check-low' || step === 'check-high') {
            $('[data-heard]').textContent = fill(w('heard'), { note: name(best) });
            $('[data-falsetto]').hidden = step !== 'check-high';
            answers.set(falsetto);
        }
        if (step === 'manual') {
            $('[data-manual-status]').textContent = low === null ? w('manualLow') : w('manualHigh');
        }
        if (!singing) ui.setStatus({});
        names.set(naming);
        past.element.hidden = !history.length;
        $('[data-history]').replaceChildren(...history.map((h) => Object.assign(document.createElement('li'), { textContent: `${new Date(h.at).toLocaleDateString(document.documentElement.lang || undefined)} · ${fill(w('rangeValue'), { low: name(h.low), high: name(h.high) })}` })));
        comfortRow.body.querySelector('[data-comfort-result]').textContent = comforting ? w('listening') : comfort ? fill(w('comfortable'), { low: name(comfort.low), high: name(comfort.high) }) : '';
        if (step === 'result') renderResult();
        // The bar's one action: the step's next move.
        const action = { intro: 'start', low: 'done', high: 'done', 'check-low': 'right', 'check-high': 'right', manual: 'restart', result: 'restart' }[step];
        ui.setPrimary({ label: w(action), icon: { start: 'mic', done: '', right: step === 'check-low' ? 'next' : '', restart: found ? 'mic' : '' }[action] });
        ui.primary.dataset.action = action;
        ui.primary.disabled = singing && best === null;
        // The panel's own line: the way in without a mic, or the lowest or highest so far.
        ui.setLabel(w(step === 'manual' ? 'keyboard' : 'ranges'), step === 'intro' || found ? manualButton : best !== null && singing ? fill(w(step === 'low' ? 'lowest' : 'highest'), { note: name(best) }) : '');
        renderKeyboard();
    }

    // What changed since the last result saved on this device, before this one: '' when there's none.
    function sinceWords(lo, hi) {
        const last = history.find((h) => !savedNow.has(h.at));
        if (!last) return '';
        const date = new Date(last.at).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
        if (last.low === lo && last.high === hi) return fill(w('sinceSame'), { date, range: fill(w('rangeValue'), { low: name(last.low), high: name(last.high) }) });
        // Semitones higher (+) or lower (-) than last time.
        const move = (d) => (d === 0 ? w('theSame') : Math.abs(d) === 1 ? w(d > 0 ? 'semitoneHigher' : 'semitoneLower') : fill(w(d > 0 ? 'semitonesHigher' : 'semitonesLower'), { n: Math.abs(d) }));
        return fill(w('sinceLast'), {
            date,
            range: fill(w('rangeValue'), { low: name(last.low), high: name(last.high) }),
            top: move(hi - last.high),
            bottom: move(lo - last.low),
        });
    }

    function renderResult() {
        const lo = Math.min(low, high);
        const hi = Math.max(low, high);
        $('[data-range]').textContent = fill(w('rangeValue'), { low: name(lo), high: name(hi) });
        $('[data-span]').textContent = spanWords(lo, hi, w);
        const since = sinceWords(lo, hi);
        $('[data-since]').hidden = !since;
        $('[data-since]').textContent = since;
        $('[data-staff]').replaceChildren(grandStaff([lo, hi], { label: fill(w('rangeValue'), { low: name(lo), high: name(hi) }) }));
        const ranked = voiceTypes({ low: lo, high: hi });
        const type = ranked[0].type;
        $('[data-type]').textContent = fill(w('closest'), { type: w(type) });
        lowStep.set(name(lo), { atLow: lo <= 24, atHigh: lo >= hi - 1 });
        highStep.set(name(hi), { atLow: hi <= lo + 1, atHigh: hi >= 96 });
        const kept = savedNow.size > 0;
        $('[data-save]').textContent = w(kept ? 'saved' : 'save');
        $('[data-save]').disabled = kept;
        $('[data-choir]').textContent = fill(w('choir'), { part: w(CHOIR_PARTS[type]) });
        $('[data-falsetto-note]').hidden = falsetto !== 'yes';
        $('[data-falsetto-note]').textContent = w('falsettoNote');
    }

    function feed(frame) {
        const dt = lastAt === null ? 1 / 60 : Math.min(0.1, Math.max(0, frame.at - lastAt));
        lastAt = frame.at;
        if (frame.at < ignoreUntil) return;
        if (comforting) {
            comforting.until ??= frame.at + COMFORT_SECONDS;
            if (frame.hz > 0) comforting.notes.push(hzToMidi(frame.hz));
            if (frame.at >= comforting.until) finishComfort();
            return;
        }
        if (step !== 'low' && step !== 'high') return;
        heard = hear(heard, { hz: frame.hz, loudness: frame.loudness ?? -30 }, dt);
        live = frame.hz > 0 ? hzToMidi(frame.hz) : heard.held > 0 ? live : null;
        if (heard.held >= HOLD_SECONDS && heard.note !== null) {
            const note = Math.round(heard.note);
            if (best === null || (step === 'low' ? note < best : note > best)) best = note;
        }
        render();
    }

    async function ensureMic() {
        if (session) return true;
        try {
            session = await open({ deviceId: deviceId || savedMic(), onFrame: feed });
            await settleMic(session, root.querySelector('[data-picker]'));
            return true;
        } catch (error) {
            session = null;
            onError?.(error?.reason ?? reasonOf(error));
            return false;
        }
    }

    async function begin(which) {
        tone?.stop();
        tone = null;
        ignoreUntil = 0;
        step = which;
        heard = listener();
        live = null;
        best = null;
        render();
        if (!(await ensureMic())) {
            step = 'intro';
            render();
            ui.setStatus({ tone: 'warn', text: w('noMic') });
        }
    }

    function play(note) {
        // The found note, sung back in an "ah"; the mic's readings meanwhile are the speaker's.
        tone?.stop();
        tone = voice(midiToHz(note), { level: 0.16, attack: 0.04, release: 0.1 });
        tone.stop(1.3);
        ignoreUntil = audio().currentTime + 1.8; // its 1.3 s and the fade, on the clock the readings carry
    }

    function finish() {
        stopMic();
        step = 'result';
        const lo = Math.min(low, high);
        const hi = Math.max(low, high);
        render();
        onResult?.({ low: lo, high: hi, type: voiceTypes({ low: lo, high: hi })[0].type });
    }

    function stopMic() {
        session?.stop?.();
        session = null;
        lastAt = null;
    }

    async function startComfort() {
        if (!(await ensureMic())) return;
        comforting = { until: null, notes: [] }; // ten seconds from the first reading, on the audio clock
        lastAt = null;
        $('[data-comfort]').disabled = true;
        $('[data-comfort-result]').textContent = w('listening');
    }

    function finishComfort() {
        const notes = comforting.notes.sort((a, b) => a - b);
        comforting = null;
        stopMic();
        $('[data-comfort]').disabled = false;
        if (notes.length < 30) {
            $('[data-comfort-result]').textContent = w('tooQuiet');
            return;
        }
        // The easy middle: where most of the singing was (the 20th to the 80th percentile).
        comfort = { low: Math.round(notes[Math.floor(notes.length * 0.2)]), high: Math.round(notes[Math.floor(notes.length * 0.8)]) };
        render();
    }

    /** The voice type's part ink (the four parts' colours as the theme has them), for its card. */
    function typeInk(type) {
        const part = { soprano: 1, mezzo: 1, alto: 2, tenor: 3, baritone: 4, bass: 4 }[type] ?? 1;
        return getComputedStyle(document.documentElement).getPropertyValue(`--color-part-ink-${part}`).trim() || ['#ff9139', '#ffea6b', '#45eca4', '#968dfd'][part - 1];
    }

    function resultText() {
        const lo = Math.min(low, high);
        const hi = Math.max(low, high);
        return fill(w('shareText'), { low: name(lo), high: name(hi), type: w(voiceTypes({ low: lo, high: hi })[0].type) });
    }

    // ---- Controls ----
    // The pinned bar's action for the step: Start, Done (the note played back), Sounds right, Start again.
    ui.onPrimary(() => {
        const action = ui.primary.dataset.action;
        if (action === 'start') {
            [low, high] = [null, null];
            begin('low');
        }
        else if (action === 'done') finishStep();
        else if (action === 'right') confirmFound();
        else restart();
    });
    function finishStep() {
        if (best === null) return;
        step = step === 'low' ? 'check-low' : 'check-high';
        live = null;
        render();
        play(best);
    }
    $('[data-play-found]').addEventListener('click', () => play(best));
    $('[data-retry]').addEventListener('click', () => begin(step === 'check-low' ? 'low' : 'high'));
    function confirmFound() {
        if (step === 'check-low') {
            low = best;
            begin('high');
        } else {
            high = best;
            finish();
        }
    }
    function restart() {
        low = null;
        savedNow.clear();
        high = null;
        comfort = null;
        falsetto = null;
        best = null;
        step = 'intro';
        render();
    }
    manualButton.addEventListener('click', () => {
        stopMic();
        low = null;
        savedNow.clear();
        high = null;
        best = null;
        live = null;
        comfort = null;
        step = 'manual';
        render();
    });
    $('[data-comfort]').addEventListener('click', startComfort);
    $('[data-save]').addEventListener('click', () => {
        const lo = Math.min(low, high);
        const hi = Math.max(low, high);
        const at = Date.now();
        savedNow.add(at);
        history = [{ at, low: lo, high: hi }, ...history].slice(0, 10);
        write({ naming, history });
        render();
    });
    // Share my range: a card made on the device (js/result-card.js drawRangeCard), shared by share-card.js with a line and
    // the tool's link (?ref=share-range, so a friend lands here and tries it). Nothing is uploaded; the page counts it (onShared).
    $('[data-share]').addEventListener('click', async () => {
        const button = $('[data-share]');
        const lo = Math.min(low, high);
        const hi = Math.max(low, high);
        const type = voiceTypes({ low: lo, high: hi })[0].type;
        button.disabled = true;
        const done = await shareCard({
            fileName: 'my-vocal-range.png',
            text: resultText(),
            url: shareUrl('vocal-range-test', 'share-range'),
            draw: ({ drawRangeCard }) => drawRangeCard({
                words: {
                    title: w('cardTitle'), type: w(type).replace(/^./, (c) => c.toLocaleUpperCase()), range: fill(w('rangeValue'), { low: name(lo), high: name(hi) }), span: spanWords(lo, hi, w),
                    lowName: name(lo), highName: name(hi), challenge: w('cardChallenge'), tagline: w('cardTagline'), site: w('cardSite'),
                },
                low: lo,
                high: hi,
                color: typeInk(type),
            }),
        });
        if (done === 'saved') $('[data-share-said]').textContent = w('cardSaved');
        if (done) onShared?.();
        button.disabled = false;
    });
    root.addEventListener('click', (event) => {
        const b = event.target.closest('button');
        if (!b || !root.contains(b)) return;
        if (b.dataset.key !== undefined && step === 'manual') {
            // Manual mode: each key plays its note; the first tap is the lowest, the second the highest.
            const m = Number(b.dataset.key);
            voice(midiToHz(m), { level: 0.16, attack: 0.03 }).stop(0.9);
            if (low === null) {
                low = m;
                render();
                $(`[data-key="${m}"]`)?.focus({ preventScroll: true }); // the keys are drawn anew: the keyboard stays where it was
            } else {
                [low, high] = [Math.min(low, m), Math.max(low, m)];
                if (low === high) high += 1;
                finish();
            }
        }
    });
    // Reset: note names back to letters (the saved results stay: they're the singer's own history).
    ui.onReset(() => {
        naming = 'letters';
        write({ naming, history });
        render();
    });

    render();
    return {
        stop: stopMic,
        element: card,
        get result() {
            return low !== null && high !== null ? { low: Math.min(low, high), high: Math.max(low, high) } : null;
        },
    };
}
