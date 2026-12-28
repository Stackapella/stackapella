// The tap tempo tool, /tools/tap-tempo (docs/tools-plan.md, batch 3; the review in
// docs/tools/competitors-tap-tempo-mic-test-pitch-memory.md, section 1), on the tools' one layout
// (js/public/tool-layout.js): tap along to a song and read its tempo. The main thing is one big pad (Space, Enter or T
// tap; Escape starts again), and the tempo shows on it, huge, where the word Tap was; eight marks under it fill as you
// tap, and the pill says its Italian name and how steady the taps are. Then "Counted too slow or too fast?": Half, As
// tapped or Double; "Play in metronome" opens ours at that tempo. The reading is the metronome's own
// (js/public/metronome-beats.js tap() and tapReading(), the median gap, so one fumbled tap doesn't move it), kept over the
// last 32 taps for a finer number; a 2-second pause starts a new count, and the number fades to say so. In Settings: what
// each tap is (half a beat, a beat, or a bar of 2, 3 or 4), a decimal, a click on each tap, ms per beat and per eighth,
// copy, start over; the options stay on this device (tool-prefs.js), nothing is sent. The words come from the page (:n,
// :bpm, :beat, :eighth and :name are filled in here), set as text, never markup. Hooks for the arcade skin: data-ui on
// the bpm and the tap-pad, data-phase and data-steadiness on the tool.
//
//   import { mountTapTempo, WORDS } from '/js/public/tools/tap-tempo.js';
//   const tool = mountTapTempo(el, { words, metronome: '/tools/metronome' });
//
// The handle: tap(seconds), reset(), reading() and stop(). Tests tap with their own clock.

import { markingOf, TAP, tap, tapReading, tapTempo, TEMPO } from '../metronome-beats.js';
import { clickSound } from '../click-sounds.js';
import { sound } from '../tones.js';
import { audio } from '../voices.js';
import { segmented, toolLayout } from '../tool-layout.js';
import { actionsRow, selectRow, switchRow } from '../tool-settings.js';
import { toolPrefs } from '../tool-prefs.js';

/** The words a page passes, each translated. */
export const WORDS = ['bpm', 'counted', 'half', 'asTapped', 'twice', 'tap', 'along', 'space', 'idleHint', 'startAgain', 'taps', 'steady', 'fair', 'uneven',
    'metronome', 'more', 'settingsTitle', 'reset', 'done', 'eachTap', 'aHalfBeat', 'aBeat', 'aBarOf', 'eachTapSay', 'decimal', 'decimalHint', 'tapSound', 'tapSoundHint',
    'copy', 'copied', 'copyText', 'copyFirst', 'perBeat', 'clearTaps'];

const PER_TAP = [0.5, 1, 2, 3, 4]; // half a beat, a beat, or a bar of 2, 3 or 4
/** The settings, remembered on this device (js/public/tool-prefs.js): what a tap is, a decimal, a click on each tap. */
const DEFAULTS = { perTap: 1, decimal: false, sound: false };
const VALID = { perTap: (v) => PER_TAP.includes(v) };

const KEEP = 32; // taps read at most, for a finer number than the metronome's quick six
const FACTORS = { half: 0.5, asTapped: 1, twice: 2 };
const MARKS = 8; // the marks under the pad: this many taps make a steady reading
const TONES = { steady: 'good', fair: 'muted', uneven: 'warn' };
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));

const HERO = `
<button type="button" class="s-tap-pad" data-ui="tap-pad" data-pad>
  <span class="s-tap-word" data-pad-word></span>
  <span class="s-tap-number" translate="no"><b data-ui="bpm" data-bpm></b><span data-bpm-label></span></span>
  <span class="s-tap-hint" data-pad-hint></span>
</button>
<div class="s-tap-under"><span class="s-tap-marks" aria-hidden="true" data-marks>${'<i></i>'.repeat(MARKS)}</span><span class="text-sm font-medium tabular-nums text-muted" data-taps></span></div>`;

const READOUT = '<h2 class="s-tap-ask" data-counted></h2><div data-time></div>';

export function mountTapTempo(root, { words = {}, metronome = '/tools/metronome', go = (url) => location.assign(url), clock = () => performance.now() / 1000 } = {}) {
    const ui = toolLayout(root, { more: words.more ?? '', done: words.done ?? '', title: words.settingsTitle ?? '', reset: words.reset ?? '' });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    const card = ui.element;
    card.dataset.tool = 'tap-tempo';
    const $ = (selector) => card.querySelector(selector);
    const text = (selector, value) => ($(selector).textContent = value ?? '');
    const w = (key) => words[key] ?? '';
    let state = tapTempo();
    let time = 'asTapped'; // or half, or twice
    const prefs = toolPrefs('tap-tempo', { defaults: DEFAULTS, valid: VALID });
    const settings = prefs.value; // perTap: half a beat, a beat, or a bar of 2, 3 or 4
    let faded = 0; // the UI's fade after a pause (a display timer only; no sound waits on it)
    let click = null;

    text('[data-bpm-label]', words.bpm);
    text('[data-pad-word]', words.tap);
    text('[data-counted]', words.counted);
    text('[data-pad-hint]', words.along);
    // Where there's a keyboard, its key too.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) $('[data-pad-hint]').append(document.createElement('br'), w('space'));
    const times = segmented($('[data-time]'), Object.keys(FACTORS).map((key) => ({ key, label: w(key) })), { current: time, label: w('counted'), pick: (key) => {
        time = key;
        shown();
    } });

    // ---- Settings ----

    const each = selectRow(ui.sheet, {
        label: w('eachTap'),
        attr: 'perTap',
        options: PER_TAP.map((n) => [String(n), n === 0.5 ? w('aHalfBeat') : n === 1 ? w('aBeat') : fill(words.aBarOf, { n })]),
        pick: (value) => {
            settings.perTap = Number(value) || 1;
            prefs.save();
            shown();
        },
    });
    each.say(w('eachTapSay'));
    const decimal = switchRow(ui.sheet, { label: w('decimal'), hint: w('decimalHint'), attr: 'decimal', flip: (on) => {
        settings.decimal = on;
        prefs.save();
        shown();
    } });
    const clicks = switchRow(ui.sheet, { label: w('tapSound'), hint: w('tapSoundHint'), attr: 'sound', flip: (on) => {
        settings.sound = on;
        prefs.save();
    } });
    let copied = false; // the tempo shown is on the clipboard
    const actions = actionsRow(ui.sheet, { buttons: [
        { label: w('copy'), icon: 'copy', hook: 'copy', press: copyTempo },
        { label: w('clearTaps'), hook: 'reset', press: () => {
            reset();
            ui.openSheet(false);
        } },
    ] });

    /** The tempo now, with the time and a bar's beats counted in; null under 3 taps. */
    function reading() {
        const r = tapReading(state.taps);
        if (!r) return null;
        const bpm = Math.max(TEMPO.min / 2, Math.min(TEMPO.extended * 2, r.bpm * FACTORS[time] * settings.perTap));
        return { ...r, bpm };
    }

    const metronomeAt = (bpm) => `${metronome}?bpm=${Math.round(Math.max(TEMPO.min, Math.min(TEMPO.extended, bpm)))}`;

    function shown() {
        const r = reading();
        const n = state.taps.length;
        const paused = card.dataset.phase === 'paused';
        card.dataset.reading = String(Boolean(r));
        text('[data-bpm]', r ? (settings.decimal ? r.bpm.toFixed(1) : String(Math.round(r.bpm))) : '');
        card.dataset.steadiness = r?.steadiness ?? '';
        if (r) ui.setStatus({ tone: paused ? 'muted' : TONES[r.steadiness], text: markingOf(Math.round(r.bpm)).name, hint: paused ? words.startAgain : words[r.steadiness] });
        else ui.setStatus({ hint: paused ? words.startAgain : words.idleHint });
        [...$('[data-marks]').children].forEach((mark, i) => mark.toggleAttribute('data-on', i < n));
        text('[data-taps]', n ? fill(words.taps, { n }) : '');
        times.set(time);
        for (const b of times.element.children) b.disabled = !r;
        ui.setPrimary({ label: words.metronome ?? '' });
        ui.primary.disabled = !r;
        ui.primary.dataset.href = r ? metronomeAt(r.bpm) : '';
        actions.buttons[0].disabled = !r;
        actions.buttons[1].disabled = !n;
        actions.say(!r ? w('copyFirst') : copied ? w('copied') : fill(words.perBeat, { beat: Math.round(60000 / r.bpm), eighth: Math.round(30000 / r.bpm) }));
    }

    /** A tap at `at` seconds (the pad, a key, or a test's clock). */
    function tapAt(at = clock()) {
        const fresh = !state.taps.length || at - state.taps.at(-1) > TAP.resetSeconds;
        if (fresh) time = 'asTapped';
        copied = false;
        state = tap(state, at, { keep: KEEP }).state;
        card.dataset.phase = 'tapping';
        if (settings.sound) sound(click ??= clickSound('woodblock', audio().sampleRate));
        shown();
        // After a pause the count starts again on the next tap: the number fades to say so.
        clearTimeout(faded);
        faded = setTimeout(() => {
            card.dataset.phase = 'paused';
            shown();
        }, TAP.resetSeconds * 1000);
    }

    function reset() {
        clearTimeout(faded);
        state = tapTempo();
        time = 'asTapped';
        card.dataset.phase = 'idle';
        shown();
    }

    // The pad answers on the press itself, not the release, so a tap lands when the finger does.
    $('[data-pad]').addEventListener('pointerdown', (event) => {
        event.preventDefault();
        tapAt(event.timeStamp / 1000);
    });
    $('[data-pad]').addEventListener('keydown', (event) => ['Enter', ' '].includes(event.key) && event.preventDefault());
    const sheetOpen = () => card.querySelector('[data-ui=tool-sheet]').open;
    const onKey = (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || sheetOpen() || !card.isConnected) return;
        if (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target?.tagName)) return;
        if (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyT') {
            if (event.target?.tagName === 'BUTTON' && event.target !== $('[data-pad]') && event.code !== 'KeyT') return; // another button's own Space
            event.preventDefault();
            tapAt(event.timeStamp / 1000);
        } else if (event.code === 'Escape') {
            reset();
        }
    };
    document.addEventListener('keydown', onKey);
    ui.onPrimary(() => ui.primary.dataset.href && go(ui.primary.dataset.href));
    const showOptions = () => {
        each.set(String(settings.perTap));
        decimal.set(settings.decimal);
        clicks.set(settings.sound);
    };
    // Settings' Reset: the options back to their defaults (the taps stay).
    ui.onReset(() => {
        prefs.reset();
        showOptions();
        shown();
    });
    async function copyTempo() {
        const r = reading();
        if (!r) return;
        try {
            await navigator.clipboard.writeText(fill(words.copyText, { bpm: Math.round(r.bpm), name: markingOf(Math.round(r.bpm)).name }));
            copied = true;
            shown();
        } catch (error) {
            console.warn('The tempo was not copied', error);
        }
    }
    showOptions();
    reset();
    return {
        tap: tapAt,
        reset,
        reading,
        stop() {
            clearTimeout(faded);
            document.removeEventListener('keydown', onKey);
        },
        element: card,
    };
}
