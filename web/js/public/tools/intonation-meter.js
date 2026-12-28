// The just intonation tuner, /tools/just-intonation-tuner (docs/tools-plan.md, batch 4; the review in
// docs/tools/competitors-key-finder-intonation-frequencies.md, section 2), on the tools' one layout
// (js/public/tool-layout.js): is my chord ringing? A drone holds the root; you sing a chord tone over it
// and see how far you are from pure (just) tuning, not from the piano: a major third rings about 14
// cents below the piano's, a barbershop seventh 31. The setup is Major, Minor or Barbershop and the root; the hero says what
// to do, then names the note you sing with its cents from pure, in the state's color, and the chord tone it is; the pill
// says ringing, or which way to move; the readout is a meter centered on pure with the piano's pitch marked, so the gap
// between them is seen; the panel is the chord's tones, each with its pure pitch drawn against the piano's, lighting as you sing
// it, a tap to hear it pure over the drone. Settings: the drone's level, its fifth, A4, the mic.
//
// A thin wrapper: pure targets and the ringing zone from just.js (the barbershop course's own, RING),
// the voice from the tuner's reading (tuner-reading.js stepTuner), the mic from live-mic.js, the drone
// and the reference tones from tones.js held() and strike(), names from notes.js. The mic opens on
// Start; nothing is recorded or sent. The settings stay on this device. The words come from the page
// (:n and :note are filled in here), set as text, never markup.
//
//   import { mountIntonationMeter, WORDS } from '/js/public/tools/intonation-meter.js';
//   const meter = mountIntonationMeter(el, { words });
//
// The handle: start(), stop() and element. `open` stands in for the mic in tests. toneOf() is pure.

import { midiToHz } from '../../dsp.js';
import { chordTones, pureOffset, RING } from '../../just.js';
import { pitchName } from '../../notes.js';
import { listen, TRACKER_FILES } from '../live-mic.js';
import { onPicked, PICKER_ROW, savedMic, showPicker } from '../mic-pick.js';
import { held, strike } from '../tones.js';
import { segmented, sheetRow, stepper, toolLayout } from '../tool-layout.js';
import { a4Row, sliderRow, switchRow } from '../tool-settings.js';
import { toolPrefs } from '../tool-prefs.js';
import { REFERENCE, stepTuner, tunerReading } from '../tuner-reading.js';
import { keepAwake } from '../wake-lock.js';

/** The files the tool loads only when the mic opens: its page keeps them, so it works offline before a first Start. */
export const WARM = TRACKER_FILES;

/** The words a page passes, each translated. The chord tones are by semitones above the root (tone4 the major third). */
export const WORDS = [
    'start', 'stop', 'settings', 'settingsTitle', 'reset', 'done', 'idleHint', 'idleSub', 'headphones', 'listening', 'listeningHint',
    'ringing', 'ringingHint', 'close', 'high', 'highHint', 'low', 'lowHint', 'notInChord', 'notInChordHint',
    'root', 'lower', 'higher', 'modes', 'maj', 'min', 'dom7', 'chordTones', 'against', 'heldFor', 'centsHigh', 'centsLow', 'centsPure', 'flatEnd', 'sharpEnd', 'samePiano', 'belowPiano', 'abovePiano', 'pureBelow', 'pureAbove', 'pureSame',
    'pure', 'piano', 'hearTone', 'tone0', 'tone3', 'tone4', 'tone7', 'tone10', 'tone11',
    'fifthInDrone', 'fifthHint', 'droneLevel', 'percent', 'quiet', 'loud', 'micLabel', 'denied', 'noMic',
];

export const QUALITIES = ['maj', 'min', 'dom7'];
export const ROOTS = { low: 36, high: 60, standard: 48 }; // C2 to C4, C3 to start
const SPAN = 50; // the meter's reach, ± cents from pure
const LOUDEST = 0.3; // the drone's level at 100%
const TONE_SECONDS = 1.6;
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));

/**
 * Where a sung pitch (fractional MIDI) sits in the chord on `root` (MIDI) of `quality`: the chord tone
 * by semitones above the root (0, 3, 4, 7, 10, 11), its pure target's cents from the piano, and the
 * voice's cents from that pure target, in any octave. Null `semis` when the nearest note isn't in the chord.
 */
export function toneOf(midi, root, quality) {
    // The nearest chord tone, measured from its pure pitch, so a pure third (14 cents under the piano's) is never taken for its neighbour.
    let best = null;
    for (const semis of chordTones(quality)) {
        const pure = pureOffset(root + semis, { root: ((root % 12) + 12) % 12, quality });
        const target = root + semis + pure / 100;
        const off = 100 * (midi - target);
        const folded = off - 1200 * Math.round(off / 1200);
        if (!best || Math.abs(folded) < Math.abs(best.cents)) best = { semis, pure, cents: folded };
    }
    if (Math.abs(best.cents) > 60) return { semis: null, pure: null, cents: null };
    return { semis: best.semis, pure: Math.round(best.pure * 10) / 10, cents: Math.round(best.cents) };
}

/** The settings, remembered on this device (js/public/tool-prefs.js). */
const DEFAULTS = { root: ROOTS.standard, quality: 'maj', fifth: true, level: 0.1, reference: REFERENCE.standard };
const VALID = {
    root: (v) => Number.isInteger(v) && v >= ROOTS.low && v <= ROOTS.high,
    quality: (v) => QUALITIES.includes(v),
    level: (v) => Number.isFinite(v) && v >= 0.01 && v <= LOUDEST,
    reference: (v) => Number.isFinite(v) && v >= REFERENCE.low && v <= REFERENCE.high,
};

const HERO = `
<div class="s-im">
  <div data-ask><p class="s-lat-title" data-ask-title></p><p class="s-lat-sub" data-ask-hint></p></div>
  <div class="s-im-sung" data-sung hidden>
    <p class="s-nf-note" translate="no" data-sung-note></p>
    <div class="s-nf-facts"><p class="s-im-cents" data-ui="intonation-cents" data-cents></p><p class="s-im-tone" data-ui="intonation-tone" data-tone-name></p><p class="s-nf-sub" data-pure-note></p></div>
  </div>
</div>`;

const READOUT = `
<div class="s-im-meter" data-ui="intonation-meter" aria-hidden="true">
  <div class="s-im-line"><i data-zone></i><u></u><s data-piano-tick></s><b data-needle hidden></b></div>
  <div class="s-im-ends"><span data-w="flatEnd"></span><span class="text-good" data-w="pure"></span><span data-w="sharpEnd"></span><em data-piano-label data-w="piano"></em></div>
</div>`;

const PANEL = `
<div class="s-im-panel">
  <div class="s-im-tones" data-ui="intonation-tones" data-tones></div>
  <p class="text-muted" data-headphones data-w="headphones"></p>
</div>`;

export function mountIntonationMeter(root, { words = {}, onLesson = null, open = listen } = {}) {
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(root, { more: w('settings'), done: w('done'), title: w('settingsTitle'), reset: w('reset') });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    ui.panel.innerHTML = PANEL;
    const card = ui.element;
    card.dataset.tool = 'intonation-meter';
    const $ = (selector) => card.querySelector(selector);
    const text = (selector, value) => ($(selector).textContent = value ?? '');
    for (const el of card.querySelectorAll('[data-w]')) el.textContent = w(el.dataset.w);

    const prefs = toolPrefs('just-intonation-tuner', { defaults: DEFAULTS, valid: VALID });
    const settings = prefs.value;
    let mic = null;
    let drone = null;
    let awake = null;
    let state = tunerReading();
    let now = null; // { semis, pure, cents } while a voice is heard
    let ringSince = null;
    let lastAt = 0;
    let reference = null; // a chord tone played pure, while it sounds

    const noteName = (midi) => {
        const { name, octave } = pitchName(midi);
        return `${name}${octave}`;
    };
    const rootName = () => noteName(settings.root);
    const rootStep = stepper(ui.key, { hook: 'intonation-root', label: w('root'), name: w('root'), lower: w('lower'), higher: w('higher'), step: (by) => {
        settings.root = Math.max(ROOTS.low, Math.min(ROOTS.high, settings.root + by));
        changed();
    } });
    const modes = segmented(ui.modes, QUALITIES.map((key) => ({ key, label: w(key) })), { current: settings.quality, label: w('modes'), pick: (key) => {
        settings.quality = key;
        modes.set(key);
        changed();
    } });
    // ---- Settings ----

    const level = sliderRow(ui.sheet, {
        label: w('droneLevel'), min: 5, max: 100, step: 5, low: w('quiet'), high: w('loud'), hook: 'level',
        value: Math.round((100 * settings.level) / LOUDEST),
        say: (n) => fill(w('percent'), { n }),
        input: (n) => {
            settings.level = (LOUDEST * n) / 100;
            prefs.save();
            drone?.level(settings.level);
        },
    });
    const fifth = switchRow(ui.sheet, { label: w('fifthInDrone'), hint: w('fifthHint'), on: settings.fifth, attr: 'fifth', flip: (on) => {
        settings.fifth = on;
        changed();
    } });
    const a4 = a4Row(ui.sheet, { words: words.a4, reference: REFERENCE, value: settings.reference, hook: 'intonation-reference', pick: (hz) => {
        settings.reference = hz;
        changed();
    } });
    const micRow = sheetRow(ui.sheet);
    micRow.body.innerHTML = PICKER_ROW;
    micRow.element.classList.add('s-lat-picker');
    text('[data-picker-label] [data-w]', w('micLabel'));

    /** The drone's notes: the root, and its pure fifth (2 cents over the piano's) unless left out. */
    function droneNotes() {
        const notes = [midiToHz(settings.root, settings.reference)];
        const cents = [0];
        if (settings.fifth) {
            notes.push(midiToHz(settings.root + 7, settings.reference));
            cents.push(pureOffset(settings.root + 7, { root: settings.root % 12, quality: 'maj' }));
        }
        return { notes, cents };
    }

    function tiles() {
        $('[data-tones]').replaceChildren(...chordTones(settings.quality).map((semis) => {
            const pure = pureOffset(settings.root + semis, { root: settings.root % 12, quality: settings.quality });
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.tone = String(semis);
            b.dataset.ui = 'intonation-tone-tile';
            b.setAttribute('aria-label', `${w('hearTone')} ${w(`tone${semis}`)}`);
            const part = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
            const drawn = Object.assign(document.createElement('i'), { ariaHidden: 'true' });
            drawn.style.setProperty('--off', String(pure / 35)); // the farthest, the barbershop seventh, near the line's end
            b.append(part('b', w(`tone${semis}`)), part('span', semis ? `${pure > 0 ? '+' : '−'}${Math.abs(pure).toFixed(1)}¢` : '0¢'), drawn, part('small', w(Math.abs(pure) < 1 ? 'samePiano' : pure < 0 ? 'belowPiano' : 'abovePiano')));
            return b;
        }));
        $('[data-tones]').style.gridTemplateColumns = `repeat(${chordTones(settings.quality).length}, minmax(0, 1fr))`;
    }

    function pianoSpot(pure) {
        // The piano's pitch, against pure: a pure third 14 cents low puts the piano 14 cents to the right.
        return 50 + (50 * Math.max(-SPAN, Math.min(SPAN, -pure))) / SPAN;
    }

    function render() {
        const live = !!mic;
        card.dataset.live = String(live);
        card.dataset.tone = now?.semis ?? '';
        const ringing = now?.semis !== null && now?.cents !== null && now && Math.abs(now.cents) <= RING.locked;
        card.dataset.ringing = String(!!ringing);
        rootStep.set(rootName(), { atLow: settings.root <= ROOTS.low, atHigh: settings.root >= ROOTS.high });
        a4.set(settings.reference);
        const heard = now && now.semis !== null;
        // Before a voice, what to do; then the note, how far from pure, and which tone of the chord it is.
        $('[data-ask]').hidden = Boolean(now);
        $('[data-sung]').hidden = !now;
        text('[data-ask-title]', live ? w('listening') : w('idleHint'));
        text('[data-ask-hint]', live ? w('listeningHint') : w('idleSub'));
        text('[data-sung-note]', now ? noteName(now.note) : '');
        text('[data-tone-name]', heard ? w(`tone${now.semis}`) : now ? w('notInChord') : '');
        const cents = $('[data-cents]');
        cents.textContent = !heard ? '' : now.cents === 0 ? w('centsPure') : fill(w(now.cents > 0 ? 'centsHigh' : 'centsLow'), { n: Math.abs(now.cents) });
        cents.dataset.tone = !heard ? '' : ringing ? 'good' : Math.abs(now.cents) <= RING.near ? '' : 'warn';
        text('[data-pure-note]', heard && now.semis ? fill(w(now.pure < -0.5 ? 'pureBelow' : now.pure > 0.5 ? 'pureAbove' : 'pureSame'), { n: Math.abs(Math.round(now.pure)) }) : !heard && now ? w('notInChordHint') : '');
        // The meter: pure in the middle, the ringing zone round it, the piano's pitch marked.
        const zone = (50 * RING.locked) / SPAN;
        Object.assign($('[data-zone]').style, { left: `${50 - zone}%`, width: `${2 * zone}%` });
        const piano = heard ? pianoSpot(now.pure) : 50;
        $('[data-piano-tick]').style.left = `${piano}%`;
        $('[data-piano-label]').style.left = `${piano}%`;
        $('[data-piano-tick]').hidden = !heard || !now.semis || Math.abs(now.pure) < 1;
        $('[data-piano-label]').hidden = $('[data-piano-tick]').hidden || Math.abs(now.pure) < 10; // too near to name beside pure
        $('[data-needle]').hidden = !heard;
        if (heard) $('[data-needle]').style.left = `${50 + (50 * Math.max(-SPAN, Math.min(SPAN, now.cents))) / SPAN}%`;
        for (const b of $('[data-tones]').children) {
            const on = heard && Number(b.dataset.tone) === now.semis;
            b.setAttribute('aria-pressed', String(on));
        }
        $('[data-headphones]').hidden = live;
        const held = ringing && ringSince !== null ? lastAt - ringSince : 0;
        ui.setLabel(w('chordTones'), held >= 1 ? fill(w('heldFor'), { n: held.toFixed(1) }) : w('against'));
        // Rung for 2 s: the page's free lesson line (page.js), once.
        if (held >= 2 && onLesson) {
            onLesson();
            onLesson = null;
        }
        if (!live || !now || !heard) ui.setStatus({});
        else if (ringing) ui.setStatus({ tone: 'good', text: w('ringing'), hint: w('ringingHint') });
        else if (Math.abs(now.cents) <= RING.near) ui.setStatus({ tone: 'muted', text: w('close'), hint: w(now.cents > 0 ? 'highHint' : 'lowHint') });
        else ui.setStatus({ tone: 'warn', text: w(now.cents > 0 ? 'high' : 'low'), hint: w(now.cents > 0 ? 'highHint' : 'lowHint') });
        ui.setPrimary({ label: live ? w('stop') : w('start'), active: live });
    }

    function feed(frame) {
        if (!mic) return;
        const view = stepTuner(state, frame, { mode: 'voice', reference: settings.reference });
        lastAt = frame.at;
        if (view.status === 'live' && view.midi !== null) {
            now = toneOf(view.midi, settings.root, settings.quality);
            now.note = now.semis === null ? Math.round(view.midi) : Math.round(view.midi - (now.cents + now.pure) / 100);
            const ringing = now.semis !== null && Math.abs(now.cents) <= RING.locked;
            if (!ringing) ringSince = null;
            else ringSince ??= frame.at;
        } else {
            now = null;
            ringSince = null;
        }
        render();
    }

    async function start() {
        if (mic || drone) return; // already on, or the mic is being asked for
        const { notes, cents } = droneNotes();
        drone = held(notes, { cents, level: settings.level, timbre: 'reed' });
        awake = keepAwake();
        state = tunerReading();
        try {
            // The browser's echo cancellation only (live-mic's cancelEcho), so it takes the page's own drone back
            // out of the mic; noise suppression and auto gain stay off. Headphones are still the surest.
            const opened = await open({ onFrame: feed, deviceId: savedMic(), cancelEcho: true });
            mic = opened;
            await showPicker($('[data-picker]'), mic.deviceId?.() ?? '').catch((error) => console.warn('The mic picker could not be filled', error));
        } catch (error) {
            stop();
            ui.setStatus({ tone: 'warn', text: w(error?.reason === 'denied' ? 'denied' : 'noMic') });
            return;
        }
        render();
    }

    function stop() {
        mic?.stop();
        mic = null;
        drone?.stop();
        drone = null;
        reference?.stop();
        reference = null;
        awake?.release();
        awake = null;
        now = null;
        ringSince = null;
        render();
    }

    function changed() {
        prefs.save();
        tiles();
        if (drone) {
            const { notes, cents } = droneNotes();
            drone.setNotes(notes, cents);
        }
        state = tunerReading();
        now = null;
        render();
    }

    /** A chord tone played pure over the drone (or alone when the drone is off), an octave above the root. */
    function hearTone(semis) {
        reference?.stop();
        const pure = pureOffset(settings.root + semis, { root: settings.root % 12, quality: settings.quality });
        reference = strike(midiToHz(settings.root + 12 + semis, settings.reference, pure), { level: 0.22, decay: TONE_SECONDS * 2 });
    }

    ui.onPrimary(() => {
        if (mic) stop();
        else start();
    });
    $('[data-tones]').addEventListener('click', (event) => {
        const b = event.target.closest('[data-tone]');
        if (b) hearTone(Number(b.dataset.tone));
    });
    // Settings' Reset: the root, chord, drone and A4 back to their defaults.
    ui.onReset(() => {
        prefs.reset();
        modes.set(settings.quality);
        fifth.set(settings.fifth);
        level.set(Math.round((100 * settings.level) / LOUDEST));
        drone?.level(settings.level);
        changed();
    });
    onPicked($('[data-picker]'), (id) => mic?.use(id).catch((error) => console.warn('That mic could not be opened', error)));
    tiles();
    render();
    return {
        start,
        stop() {
            stop();
            rootStep.destroy();
        },
        element: card,
    };
}
