// The free tuner (/tools/tuner, docs/tools-plan.md): Hillel's tuner v3 (shots-review/designs/hillel/
// tuner-v3), on the tools' one layout (tool-layout.js), over the competitor review's spec
// (docs/tools/competitors-tuner-metronome-range.md, "UX spec (tuner)"). The brand row holds only the
// logo and the Theme button (Hillel: "I think you can assume 440, maybe we move it to behind the more
// button"); Voice | Instrument are the modes; the hero is the note
// with its octave and its neighbours labelled lower and higher (the one you're drifting toward
// brightens); the status pill says the state and what to do ("● In tune · Hold it there"; green in
// tune, amber out, grey paused, never colour alone); the readout is a meter from −50 to +50 cents with
// the in-tune zone and a glowing needle, the cents big in the state's colour beside the Hz; an
// instrument's strings light green when in tune; the panel is the last 8 seconds with how much of it
// was in tune; the bar is Listen / Stop listening and Settings, whose sheet holds the reference A (a
// stepper and presets; a chip near the readout says it when it isn't 440), transposition, instrument and tuning, note names, sensitivity and the zone. Any setting that isn't
// the default shows as a chip.
//
// A thin wrapper (docs/tools-plan.md, "Shared modules"): the mic and the app's pitch tracker come
// from live-mic.js, what to show from tuner-reading.js, note names from notes.js, the strings'
// notes from voices.js, the screen kept on by wake-lock.js. The mic opens only on Start; nothing is
// recorded, kept or sent. The settings stay on this device. The words come from the page (its view
// translates them), never from here.
//
//   import { mountTuner, WORDS } from '/js/public/tools/tuner.js';
//   const tuner = mountTuner(el, { words, onError: (reason) => ... });   // words: every key in WORDS
//
//
// `tuner.stop()` lets the mic go. onError(reason) hears 'denied', 'no-mic' or 'unsupported'. `open`
// stands in for the mic in tests: a function like listen() that hands back onFrame and returns { stop }.

import { listen, reasonOf, TRACKER_FILES } from '../live-mic.js';
import { micRow, onPicked, savedMic, settleMic } from '../mic-pick.js';
import { toolPrefs } from '../tool-prefs.js';
import { segmented, sheetRow, toolLayout } from '../tool-layout.js';
import { a4Row, barRow, selectRow, sliderRow } from '../tool-settings.js';
import { audio, voice } from '../voices.js';
import { keepAwake } from '../wake-lock.js';
import { unlock } from '../demo-player.js';
import { midiToHz } from '../../dsp.js';
import { pageNaming, pitchName } from '../../notes.js';
import { REFERENCE, stepTuner, TUNER, tunerReading } from '../tuner-reading.js';

// The pitch tracker's files, kept offline by the tools' service worker (page.js) before a first Listen or Start.
export const WARM = TRACKER_FILES;

/** The words a page passes, each translated (:cents, :hz, :note and :key are filled in here). */
export const WORDS = [
    'start', 'stop', 'listening', 'paused', 'resume', 'idleSing', 'idlePlay', 'idlePluck', 'idleBow', 'idleHint', 'tooQuiet', 'lastNote', 'inTune', 'hold', 'nearly',
    'sharp', 'flat', 'singDown', 'singUp', 'tuneDown', 'tuneUp', 'loosen', 'tighten',
    'cents', 'hz', 'noMic', 'voice', 'instrument', 'modes', 'settings', 'done', 'trace', 'traceSing', 'tracePlay', 'inTuneShare', 'traceSharp', 'traceFlat', 'scaleFlat', 'scaleSharp', 'lowerNote', 'higherNote',
    'spokenInTune', 'spokenFlat', 'spokenSharp',
    'reference', 'transposition', 'concert', 'inKey',
    'instrumentLabel', 'instrumentHint', 'chromatic', 'guitar', 'bass4', 'bass5', 'ukulele', 'violin', 'viola', 'cello', 'mandolin', 'banjo',
    'strings', 'stringHint', 'stringLocked', 'tuningLabel', 'standard', 'dropD', 'halfDown', 'dropC', 'dadgad', 'openG', 'openD', 'openE',
    'dStandard', 'dropCs', 'dropB', 'openC', 'openA', 'lowG', 'ukeD', 'baritone', 'hearNote', 'tapToHear', 'voiceLowHint',
    'naming', 'letters', 'fixedDo', 'german', 'sensitivity', 'sensitivityLow', 'sensitivityHigh', 'zone', 'zoneValue',
    'settingsTitle', 'reset', 'soundingPitch', 'writtenPitch', 'sensLow', 'sensMedium', 'sensHigh', 'zoneStrict', 'zoneForgiving', 'zoneShort',
    'micLabel',
];

export { REFERENCE } from '../tuner-reading.js';
// A transposing instrument reads its written note: a B♭ trumpet's C sounds as concert B♭.
export const TRANSPOSITIONS = { C: 0, 'B♭': 2, 'E♭': 9, F: 7, G: 5, A: 3 };
const FLAT_KEYS = new Set(['B♭', 'E♭', 'F']);
// Each instrument's open strings (concert MIDI, lowest first); a guitar's by tuning.
// The tunings guitarists reach for, standard first, then the lowered ones, then the open ones (the tools review,
// 2026-11-14: D standard, drop C♯, drop B, open C and open A joined them).
export const GUITAR_TUNINGS = {
    standard: [40, 45, 50, 55, 59, 64], dropD: [38, 45, 50, 55, 59, 64], halfDown: [39, 44, 49, 54, 58, 63],
    dStandard: [38, 43, 48, 53, 57, 62], dropCs: [37, 44, 49, 54, 58, 63], dropC: [36, 43, 48, 53, 57, 62], dropB: [35, 42, 47, 52, 56, 61],
    dadgad: [38, 45, 50, 55, 57, 62], openG: [38, 43, 50, 55, 59, 62], openD: [38, 45, 50, 54, 57, 62], openE: [40, 47, 52, 56, 59, 64],
    openC: [36, 43, 48, 55, 60, 64], openA: [40, 45, 52, 57, 61, 64],
};
// A ukulele's, in playing order (the string nearest your chin first), as every strong ukulele tuner offers them
// (marketing's read of page one, 2026-11-29): standard G4 C4 E4 A4 with its high G, low G (G3), D tuning a whole step
// up with its high A (A4 D4 F♯4 B4), and the baritone's D3 G3 B3 E4, a guitar's top four.
export const UKULELE_TUNINGS = {
    standard: [67, 60, 64, 69], lowG: [55, 60, 64, 69], ukeD: [69, 62, 66, 71], baritone: [50, 55, 59, 64],
};
// The instruments with a choice of tuning, each with its own list (the key a picker shows and saves).
const TUNINGS = { guitar: GUITAR_TUNINGS, ukulele: UKULELE_TUNINGS };
export const INSTRUMENTS = {
    chromatic: null, guitar: 'guitar', bass4: [28, 33, 38, 43], bass5: [23, 28, 33, 38, 43], ukulele: 'ukulele',
    violin: [55, 62, 69, 76], viola: [48, 55, 62, 69], cello: [36, 43, 50, 57], mandolin: [55, 62, 69, 76], banjo: [67, 50, 55, 59, 62],
};
// How low and high the tracker looks: a voice from a bass's low notes to a soprano's C6; an instrument
// from a five-string bass's B0 (31 Hz, which needs a longer window) to a flute's or violin's top.
// The strings that are plucked, for the words before the first note; the others are bowed.
const PLUCKED = new Set(['guitar', 'bass4', 'bass5', 'ukulele', 'mandolin', 'banjo']);
const REACH = { voice: { minHz: 60, maxHz: 1100, window: 2048 }, instrument: { minHz: 28, maxHz: 1500, window: 4096 } };
const SENSITIVITY = { min: -75, max: -35, standard: -60 }; // the quietest level that counts, dBFS
const ZONE = { min: 2, max: 15 };
const DEFAULTS = { mode: 'voice', reference: REFERENCE.standard, transposition: 'C', instrument: 'chromatic', tuning: 'standard', naming: pageNaming(), quietDb: SENSITIVITY.standard, zone: null };

// The page's words fill :names, as Laravel's language files write them (one regex, so :note never eats into :notes).
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

// Each setting's check: the store keeps a saved value only when it passes (tool-prefs.js).
const VALID = {
    mode: (v) => ['voice', 'instrument'].includes(v),
    reference: (v) => Number.isFinite(v) && v >= REFERENCE.low && v <= REFERENCE.high,
    transposition: (v) => typeof v === 'string' && v in TRANSPOSITIONS,
    instrument: (v) => typeof v === 'string' && v in INSTRUMENTS,
    tuning: (v) => typeof v === 'string' && Object.values(TUNINGS).some((list) => v in list),
    naming: (v) => ['letters', 'fixed-do', 'german'].includes(v),
    quietDb: (v) => Number.isFinite(v) && v >= SENSITIVITY.min && v <= SENSITIVITY.max,
    zone: (v) => v === null || (Number.isFinite(v) && v >= ZONE.min && v <= ZONE.max),
};

/** A variant page's preset as the tuner's visit values: an instrument (not chromatic) implies the Instrument mode. */
export function presetOf({ mode = null, instrument = null, tuning = null } = {}) {
    const values = {};
    if (instrument) values.instrument = instrument;
    if (tuning) values.tuning = tuning;
    if (mode) values.mode = mode;
    else if (instrument && instrument !== 'chromatic' && instrument in INSTRUMENTS) values.mode = 'instrument'; // an unknown one changes nothing
    return values;
}

/** An instrument's tunings ({ key: strings }), or null when it has only the one. */
export function tuningsOf(instrument) {
    return TUNINGS[instrument] ?? null;
}

/** An instrument's open strings (concert MIDI), or null for chromatic; a tuning it doesn't have means its standard. */
export function stringsOf(instrument, tuning = 'standard') {
    const list = tuningsOf(instrument);
    if (list) return list[tuning] ?? list.standard;
    return INSTRUMENTS[instrument] ?? null;
}

// The hero: before a note, what to do; then the note, its sharp or flat and octave, the neighbors either side.
const HERO = `
<div class="grid *:[grid-area:1/1]">
<div class="grid content-center justify-items-center gap-1.5 px-2" data-idle>
  <p class="s-tl-title" data-idle-title></p>
  <p class="text-base text-balance text-muted" data-idle-line></p>
</div>
<div class="grid w-full grid-cols-[1fr_auto_1fr] items-center pt-2 [@media(max-height:640px)]:pt-0" translate="no" data-reading-block>
  <span class="grid justify-items-start gap-0.5 transition-opacity" data-prev-block>
    <span class="text-[1.75rem] font-bold transition-colors" data-prev data-ui="tuner-neighbours"></span>
    <span class="text-[0.8125rem] font-semibold text-muted" data-w="lowerNote"></span>
  </span>
  <!-- The note is a button: a tap plays it (the tools review, 2026-11-14: a singer wants to hear the target). -->
  <button type="button" class="flex min-h-[clamp(4.4rem,24vw,7.5rem)] items-end rounded-2xl leading-[0.8] transition-opacity enabled:cursor-pointer [@media(max-height:640px)]:min-h-[4.4rem]" data-hear-note data-ui="tuner-note">
    <span class="text-[clamp(5.5rem,30vw,9.375rem)] font-black tracking-[-0.05em] text-cream [@media(max-height:640px)]:text-[5.5rem]" data-name></span>
    <span class="mb-1 ms-1 flex flex-col items-start leading-none">
      <span class="text-[2.25rem] font-bold text-cream [@media(max-height:640px)]:text-2xl" data-acc></span>
      <span class="text-[2.25rem] font-bold tabular-nums text-muted [@media(max-height:640px)]:text-2xl" data-octave></span>
    </span>
  </button>
  <span class="grid justify-items-end gap-0.5 transition-opacity" data-next-block>
    <span class="text-[1.75rem] font-bold transition-colors" data-next data-ui="tuner-neighbours"></span>
    <span class="text-[0.8125rem] font-semibold text-muted" data-w="higherNote"></span>
  </span>
</div>
</div>
<p class="sr-only" aria-live="polite" data-live></p>`;

// The readout: the scale (its middle the in-tune zone, the needle only once there's a note), the cents and Hz, any setting
// that isn't its default.
const READOUT = `
<div class="grid gap-2 transition-opacity" data-meter-block>
  <div class="relative h-[4.5rem] [@media(max-height:640px)]:h-11" role="meter" aria-valuemin="-50" aria-valuemax="50" aria-valuenow="0" data-ui="tuner-meter">
    <div class="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-[var(--tl-edge)] opacity-50" aria-hidden="true"></div>
    <div class="absolute inset-y-1 -translate-x-1/2 rounded-[10px] bg-good/20 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-good)_45%,transparent)] transition-colors" style="left:50%" data-band data-ui="tuner-band"></div>
    <div class="absolute inset-0 flex items-center justify-between" aria-hidden="true" data-ticks></div>
    <div class="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-current text-muted transition-[left,color] duration-100" style="left:50%" data-needle data-ui="tuner-needle"></div>
  </div>
  <div class="grid min-h-9 grid-cols-[1fr_auto_1fr] items-baseline gap-1 tabular-nums">
    <span class="justify-self-start text-sm font-medium whitespace-nowrap text-muted" aria-hidden="true" data-w="scaleFlat"></span>
    <span class="flex items-baseline gap-2"><span class="text-sm font-bold text-good" aria-hidden="true" data-zero data-w="inTune"></span><b class="text-[1.625rem] font-bold empty:hidden" data-cents></b><span class="text-[0.9375rem] font-semibold whitespace-nowrap text-muted empty:hidden" data-hz></span></span>
    <span class="justify-self-end text-sm font-medium whitespace-nowrap text-muted" aria-hidden="true" data-w="scaleSharp"></span>
  </div>
</div>
<div class="flex flex-wrap items-center justify-center gap-2 empty:hidden" data-ui="tuner-summary"></div>`;

// Under the main card on a wide screen: an instrument's strings, each found by itself or locked by a tap.
const EXTRA = `
<div class="grid gap-2 text-start" data-ui="tuner-strings" hidden>
  <div class="flex items-center justify-between gap-3 [@media(max-height:640px)]:has-[[data-tuning-quick-field][hidden]]:hidden">
    <span class="text-base font-bold text-cream" data-strings-label></span>
    <!-- A guitar's or a ukulele's tuning, picked right here on the first screen (the tools review: every rival shows it); the same as Settings'. -->
    <label class="min-w-0" data-tuning-quick-field hidden><select class="s-tl-pick" data-tuning-quick data-ui="tuner-tuning-quick"></select></label>
  </div>
  <div class="grid gap-1.5" role="group" data-strings></div>
  <!-- On the guitar and ukulele tuners the page may offer a song once every string is in tune (page.js, tool-offer): in the
       hint's own place, whose height is kept for it from the start, so nothing moves under a hand that is tuning. -->
  <div class="s-tn-foot">
    <p class="text-sm text-muted [@media(max-height:640px)]:hidden" aria-live="polite" data-string-hint></p>
    <p class="s-tn-offer" aria-live="polite" data-ui="tool-offer"></p>
  </div>
</div>`;

// The panel: the last 8 seconds, sharp at the top and flat at the bottom; before there's any, what will be there.
const PANEL = `
<canvas class="absolute inset-0 block size-full" role="img" data-trail data-ui="tuner-trace"></canvas>
<span class="absolute start-3.5 top-2 text-sm font-semibold text-muted" aria-hidden="true" data-w="traceSharp"></span>
<span class="absolute bottom-2 start-3.5 text-sm font-semibold text-muted" aria-hidden="true" data-w="traceFlat"></span>
<p class="absolute inset-0 grid place-items-center px-4 text-center text-[0.9375rem] [@media(max-height:640px)]:px-16 font-medium text-balance text-cream" aria-hidden="true"><span class="rounded-2xl bg-[var(--box-tool,var(--color-raised))] px-3 py-0.5 empty:hidden" data-trail-empty></span></p>`;

export function mountTuner(root, { words = {}, onError = null, onLesson = null, deviceId = '', open = listen, a4 = null, preset = null } = {}) {
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(root, { more: w('settings'), done: w('done'), title: w('settingsTitle'), reset: w('reset') });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    ui.extra.innerHTML = EXTRA;
    ui.panel.innerHTML = PANEL;
    ui.primary.dataset.start = '';
    const $ = (sel) => root.querySelector(sel);
    const card = ui.element;
    card.dataset.tool = 'tuner';
    if (preset?.play) $('.s-tn-foot').dataset.play = '';
    else $('[data-ui=tool-offer]').remove();
    // The settings, remembered on this device (tool-prefs.js); A4 from the link (?a4=) wins for the visit.
    const prefs = toolPrefs('tuner', { defaults: DEFAULTS, valid: VALID });
    if (a4 !== null) prefs.visit({ reference: Number(a4) });
    // A variant page's preset (docs/seo-growth-plan.md, item 3: the ukulele tuner, the violin tuner, the voice tuner):
    // `{ mode, instrument, tuning }` shown first for this visit, never over what the person saved (an instrument
    // implies the Instrument mode). A value the tuner doesn't know is ignored.
    if (preset) prefs.visit(presetOf(preset));
    const settings = prefs.value;
    let session = null;
    let awake = null;
    let state = tunerReading();
    let view = null;
    let target = null; // a string tapped: the tuner measures from it
    let quietUntil = 0; // while a string's note plays, the mic's readings are its own sound: ignored
    const tuned = new Set(); // the strings once in tune, ticked
    let tunedFor = '';
    let started = false; // listened once: stopped now reads as paused
    let spokenAt = -Infinity;
    let tunedSince = null; // a sung note in tune since (s, the mic's clock), for the page's lesson line
    let spoken = '';

    // The mic chooser (mic-pick.js), first in the sheet: shown once the mic is allowed and there's more than one input.
    micRow(ui.sheet, sheetRow);
    for (const el of root.querySelectorAll('[data-w]')) el.textContent = w(el.dataset.w);
    // A mic chosen in Settings: remembered (here and for the app, by name), and the tuner moves to it as it listens.
    onPicked(root.querySelector('[data-picker]'), (id) => session?.use?.(id).catch((error) => console.warn('That mic could not be opened', error)));
    const modes = segmented(ui.modes, [{ key: 'voice', label: w('voice') }, { key: 'instrument', label: w('instrument') }], {
        current: settings.mode,
        label: w('modes'),
        pick: (mode) => {
            settings.mode = mode;
            changed({ restart: true });
        },
    });
    // An instrument's own page (the guitar tuner, the ukulele tuner): its instrument is the point, so no Voice to switch to
    // (the tools review: tapping Voice there hid the strings).
    if (preset?.instrument && preset.instrument !== 'chromatic') ui.modes.hidden = true;
    // The pitch of A4 as it stands, beside the modes: a tap opens Settings at it.
    const a4Pill = document.createElement('button');
    a4Pill.type = 'button';
    a4Pill.className = 's-tl-fact';
    a4Pill.dataset.ui = 'tuner-a4';
    a4Pill.addEventListener('click', () => {
        ui.openSheet(true);
        reference.element.scrollIntoView({ block: 'nearest' });
        reference.stepper.querySelector('[data-step="1"]').focus({ preventScroll: true });
    });
    ui.setup.append(a4Pill);
    // On an instrument's own page the tuning stands where the modes would.
    if (ui.modes.hidden) ui.setup.prepend($('[data-tuning-quick-field]'));
    $('[data-trail]').setAttribute('aria-label', w('trace'));
    $('[data-ui=tuner-strings] [role=group]').setAttribute('aria-label', w('strings'));
    // A tick every 10 cents: the ends taller, the middle dashed, where the note lies.
    $('[data-ticks]').append(...Array.from({ length: 11 }, (_, i) => {
        const tick = document.createElement('span');
        tick.className = i === 5 ? 'h-full border-s-2 border-dashed border-good' : `w-0.5 rounded-full bg-[var(--tl-edge)] ${i === 0 || i === 10 ? 'h-9' : 'h-5 opacity-70'}`;
        return tick;
    }));
    const chip = (label, data) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's-ts-pill';
        b.textContent = label;
        Object.assign(b.dataset, data);
        return b;
    };

    // ---- Settings ----

    const reference = a4Row(ui.sheet, {
        words: words.a4,
        reference: REFERENCE,
        value: settings.reference,
        attr: 'preset',
        hook: 'tuner-reference',
        pick: (hz) => {
            settings.reference = hz;
            changed();
        },
    });
    const transpositions = barRow(ui.sheet, {
        label: w('transposition'),
        items: Object.keys(TRANSPOSITIONS).map((key) => ({ key, label: key === 'C' ? w('concert') : key })),
        current: settings.transposition,
        attr: 'key',
        pick: (key) => {
            settings.transposition = key;
            changed();
        },
    });
    const instruments = selectRow(ui.sheet, {
        label: w('instrumentLabel'),
        attr: 'instrument',
        hook: 'tuner-instrument',
        options: Object.keys(INSTRUMENTS).map((key) => [key, w(key)]),
        pick: (key) => {
            settings.instrument = key;
            const restart = key !== 'chromatic' && settings.mode !== 'instrument';
            if (restart) settings.mode = 'instrument';
            changed({ restart });
        },
    });
    const retune = (key) => {
        settings.tuning = key;
        changed();
    };
    const tuningPick = selectRow(ui.sheet, { label: w('tuningLabel'), attr: 'tuning', hook: 'tuner-tuning', pick: retune });
    $('[data-tuning-quick]').addEventListener('change', (event) => retune(event.target.value));
    const namings = barRow(ui.sheet, {
        label: w('naming'),
        items: [{ key: 'letters', label: w('letters') }, { key: 'fixed-do', label: w('fixedDo') }, { key: 'german', label: w('german') }],
        current: settings.naming,
        attr: 'naming',
        pick: (naming) => {
            settings.naming = naming;
            changed();
        },
    });
    const share = (quietDb) => (-quietDb - -SENSITIVITY.max) / (SENSITIVITY.max - SENSITIVITY.min);
    const sensitivity = sliderRow(ui.sheet, {
        label: w('sensitivity'),
        min: -SENSITIVITY.max,
        max: -SENSITIVITY.min,
        attr: 'sensitivity',
        hook: 'tuner-sensitivity',
        // In a word: the quietest third of the slider, the middle, the loudest.
        say: (v) => w(share(-v) < 1 / 3 ? 'sensLow' : share(-v) < 2 / 3 ? 'sensMedium' : 'sensHigh'),
        low: w('sensitivityLow'),
        high: w('sensitivityHigh'),
        input: (v) => {
            settings.quietDb = -v;
            changed();
        },
    });
    const zone = sliderRow(ui.sheet, {
        label: w('zone'),
        ...ZONE,
        attr: 'zone',
        hook: 'tuner-zone',
        say: (cents) => fill(w('zoneShort'), { cents }),
        low: w('zoneStrict'),
        high: w('zoneForgiving'),
        input: (cents) => {
            settings.zone = cents === TUNER.tolerance[settings.mode] ? null : cents;
            changed();
        },
    });
    // The zone as the scale will show it, small.
    const zonePicture = document.createElement('div');
    zonePicture.className = 's-tn-zone';
    zonePicture.setAttribute('aria-hidden', 'true');
    zonePicture.innerHTML = '<i></i>';
    zone.body.append(zonePicture);
    // Reset forgets the saved settings: everything back to its default.
    ui.onReset(() => {
        const was = settings.mode;
        prefs.reset();
        changed({ restart: settings.mode !== was, keep: true });
    });
    // The tuning pickers list the instrument's own tunings, refilled when the instrument changes.
    let tuningsFor = null;
    const fillTunings = () => {
        if (tuningsFor === settings.instrument) return;
        tuningsFor = settings.instrument;
        const keys = Object.keys(tuningsOf(settings.instrument) ?? {});
        tuningPick.refill(keys.map((key) => [key, w(key)]));
        $('[data-tuning-quick]').replaceChildren(...keys.map((key) => new Option(w(key), key)));
    };
    $('[data-tuning-quick]').setAttribute('aria-label', w('tuningLabel'));

    const zoneOf = () => settings.zone ?? TUNER.tolerance[settings.mode];
    /** A concert note as the player reads it: its name in their naming, transposed for their instrument. */
    const named = (midi) => pitchName(midi + TRANSPOSITIONS[settings.transposition], { naming: settings.naming, flats: FLAT_KEYS.has(settings.transposition) });
    const strings = () => (settings.mode === 'instrument' ? stringsOf(settings.instrument, settings.tuning) : null);

    function renderSettings() {
        modes.set(settings.mode);
        reference.set(settings.reference);
        // On a very narrow phone the pill says only "440 Hz" (its name says the rest).
        const [before, after] = fill(w('reference'), { hz: `|${fill(w('hz'), { hz: settings.reference })}` }).split('|');
        a4Pill.replaceChildren(Object.assign(document.createElement('span'), { className: 'max-[359px]:hidden', textContent: before }), after);
        a4Pill.setAttribute('aria-label', `${before}${after}`);
        a4Pill.dataset.changed = String(settings.reference !== REFERENCE.standard);
        transpositions.set(settings.transposition);
        transpositions.say(settings.transposition === 'C' ? w('soundingPitch') : fill(w('writtenPitch'), { key: settings.transposition, note: pitchName(60, { naming: settings.naming }).name }));
        namings.set(settings.naming);
        instruments.set(settings.instrument);
        instruments.say(settings.instrument === 'chromatic' ? w('instrumentHint') : '');
        fillTunings();
        const tunings = tuningsOf(settings.instrument);
        const tuning = tunings && settings.tuning in tunings ? settings.tuning : 'standard';
        tuningPick.set(tuning);
        $('[data-tuning-quick]').value = tuning;
        tuningPick.element.hidden = !tunings;
        // The strings the instrument is tuned to, under its tuning (E A D G B E).
        tuningPick.say((stringsOf(settings.instrument, settings.tuning) ?? []).map((m) => named(m).name).join('  '));
        sensitivity.set(-settings.quietDb);
        zone.set(zoneOf());
        zonePicture.firstElementChild.style.width = `${zoneOf() * 2}%`;
        // The first screen's row: only what isn't the default, so a changed setting is never hidden (the reference has its
        // own pill; an instrument names itself over its strings).
        const summary = [];
        if (settings.transposition !== 'C') summary.push(fill(w('inKey'), { key: settings.transposition }));
        if (settings.naming !== DEFAULTS.naming) summary.push(w({ letters: 'letters', 'fixed-do': 'fixedDo', german: 'german' }[settings.naming]));
        if (settings.quietDb !== SENSITIVITY.standard) summary.push(`${w('sensitivity')} ${Math.round(((-settings.quietDb + SENSITIVITY.max) / (SENSITIVITY.max - SENSITIVITY.min)) * 100)}%`);
        if (settings.zone !== null) summary.push(fill(w('zoneValue'), { cents: settings.zone }));
        $('[data-ui=tuner-summary]').replaceChildren(...summary.map((text) => {
            const b = chip(text, { summary: '' });
            b.classList.add('px-4!');
            b.addEventListener('click', () => ui.openSheet(true));
            return b;
        }));
        // The strings, for a stringed instrument: each named as the player reads it.
        const list = strings();
        $('[data-ui=tuner-strings]').hidden = !list;
        $('[data-strings-label]').textContent = w(settings.instrument);
        $('[data-tuning-quick-field]').hidden = !list || !tunings;
        ui.setup.toggleAttribute('data-alone', ui.modes.hidden && !tunings);
        if (`${list}` !== tunedFor) {
            tuned.clear();
            tunedFor = `${list}`;
        }
        if (list) {
            if (target !== null && !list.includes(target)) target = null;
            $('[data-strings]').replaceChildren(...list.map((midi) => {
                const n = named(midi);
                const b = chip(`${n.name}${n.octave}`, { string: midi });
                b.setAttribute('translate', 'no');
                return b;
            }));
            // Every string on one row, a phone's six included.
            $('[data-strings]').style.gridTemplateColumns = `repeat(${list.length}, minmax(0, 1fr))`;
        } else target = null;
    }

    /** A note's name split for the big face: the letter (or syllable) and its sharp or flat. */
    const split = (name) => (/[♯♭]$/.test(name) ? [name.slice(0, -1), name.slice(-1)] : [name, '']);

    function render() {
        const listening = session !== null;
        const live = view?.status === 'live';
        const shown = view && view.midi !== null;
        const cents = shown ? Math.round(view.cents) : 0;
        const inTune = shown && view.inTune;
        const settling = shown && view.settling;
        card.dataset.state = !listening ? (started ? 'paused' : 'idle') : !shown ? 'listening' : inTune ? 'in-tune' : settling ? 'settling' : cents < 0 ? 'flat' : 'sharp';
        card.dataset.reading = view?.status ?? 'none';
        const midi = shown ? view.note : target;
        const note = midi !== null && midi !== undefined ? named(midi) : null;
        const [letter, acc] = note ? split(note.name) : ['', ''];
        // Before a note, words in its place: what to do, and what comes of it.
        const picked = strings();
        $('[data-idle]').style.visibility = note ? 'hidden' : '';
        $('[data-reading-block]').style.visibility = note ? '' : 'hidden';
        $('[data-idle-title]').textContent = w(settings.mode === 'voice' ? 'idleSing' : !picked ? 'idlePlay' : PLUCKED.has(settings.instrument) ? 'idlePluck' : 'idleBow');
        $('[data-idle-line]').textContent = listening || started ? '' : w('idleHint');
        $('[data-string-hint]').textContent = target === null ? w('stringHint') : fill(w('stringLocked'), { note: `${named(target).name}${named(target).octave}` });
        $('[data-name]').textContent = letter;
        $('[data-zero]').hidden = Boolean(shown);
        $('[data-name]').classList.toggle('text-[4.5rem]', letter.length > 1); // a syllable (Sol) or a German name (Cis)
        $('[data-acc]').textContent = acc;
        $('[data-octave]').textContent = note ? String(note.octave) : '';
        $('[data-ui=tuner-note]').style.opacity = live ? '1' : shown ? '0.5' : '0.6';
        $('[data-hear-note]').disabled = !note;
        // With no note yet there's nothing to press or name: a screen reader passes it by.
        if (note) $('[data-hear-note]').setAttribute('aria-label', fill(w('hearNote'), { note: `${note.name}${note.octave}` }));
        else $('[data-hear-note]').removeAttribute('aria-label');
        $('[data-hear-note]').toggleAttribute('inert', !note);
        // The neighbours either side; the one the pitch is drifting toward brightens.
        const toward = live && !inTune && Math.abs(cents) > 10 ? Math.sign(cents) : 0;
        for (const [sel, step] of [['[data-prev]', -1], ['[data-next]', 1]]) {
            const el = $(sel);
            el.textContent = note ? named(midi + step).name : '';
            el.className = el.className.replace(/\btext-(muted|line|cream)\b/g, '').trim() + (toward === step ? ' text-cream' : ' text-muted');
            $(step < 0 ? '[data-prev-block]' : '[data-next-block]').style.opacity = !note ? '0' : toward === step ? '1' : '0.55';
        }
        // The state in words, a hint of what to do, and a colour that only repeats the words.
        const voiced = settings.mode === 'voice';
        const stringed = Boolean(strings());
        let status = '';
        let hint = '';
        let tone = 'muted';
        if (!listening) [status, hint] = started ? [w('paused'), w('resume')] : ['', ''];
        else if (view?.status === 'held') [status, hint] = [w('lastNote'), w('tapToHear')];
        // Voice reads nothing under 60 Hz, so a bass's low strings stay silent there: say where to go (the tools review).
        else if (!shown) [status, hint, tone] = view?.quiet ? [w('tooQuiet'), '', 'warn'] : [w('listening'), voiced && !ui.modes.hidden ? w('voiceLowHint') : '', 'muted'];
        else if (inTune) [status, hint, tone] = [w('inTune'), w('hold'), 'good'];
        else if (settling) [status, hint, tone] = [w('nearly'), w('hold'), 'good'];
        else {
            const sharp = cents > 0;
            status = w(sharp ? 'sharp' : 'flat');
            hint = w(voiced ? (sharp ? 'singDown' : 'singUp') : stringed ? (sharp ? 'loosen' : 'tighten') : sharp ? 'tuneDown' : 'tuneUp');
            tone = 'warn';
        }
        ui.setStatus({ tone, text: status, hint });
        const colour = !listening || !shown ? 'text-muted' : inTune || settling ? 'text-good' : 'text-warn';
        const band = $('[data-band]');
        band.style.width = `${zoneOf() * 2}%`;
        band.classList.toggle('bg-good/20', !(inTune && live));
        band.classList.toggle('bg-good/35', Boolean(inTune && live));
        const needle = $('[data-needle]');
        needle.style.left = `${50 + Math.max(-50, Math.min(50, cents))}%`;
        needle.className = needle.className.replace(/\btext-(muted|good|warn)\b/, colour);
        needle.style.opacity = live ? '1' : shown ? '0.6' : '0'; // no needle until there's a note: idle never looks in tune
        const meter = $('[data-ui=tuner-meter]');
        meter.setAttribute('aria-valuenow', String(Math.max(-50, Math.min(50, cents))));
        meter.setAttribute('aria-valuetext', shown ? `${note.name}${note.octave} ${fill(w('cents'), { cents: signed(cents) })}` : '');
        $('[data-cents]').textContent = shown ? fill(w('cents'), { cents: signed(cents) }) : '';
        $('[data-cents]').className = `text-[1.625rem] font-bold empty:hidden ${colour}`;
        $('[data-hz]').textContent = shown ? fill(w('hz'), { hz: view.hz.toFixed(1) }) : '';
        // One big action: Listen, then Stop listening (a quiet one, the reading being what matters).
        ui.setPrimary({ label: listening ? w('stop') : w('start'), active: listening, icon: 'mic' });
        for (const b of root.querySelectorAll('[data-string]')) {
            const s = Number(b.dataset.string);
            // The string being tuned: the one tapped, or else the one nearest the note heard; green once in tune.
            const nearest = target === null && shown && strings()?.reduce((best, x) => (Math.abs(x - view.midi) < Math.abs(best - view.midi) ? x : best));
            const current = s === target || s === nearest;
            // In tune on the string's own note: a C string tuned to B is nearest C and in tune, but not done.
            const done = Boolean(current && inTune && live && view.note === s);
            // A string once in tune keeps a tick until the instrument or tuning changes, so "4 of 6 done" shows.
            if (done) tuned.add(s);
            const label = `${named(s).name}${named(s).octave}${tuned.has(s) ? ' ✓' : ''}`;
            if (b.textContent !== label) b.textContent = label;
            b.setAttribute('aria-pressed', String(current));
            b.classList.toggle('bg-good!', done);
            b.classList.toggle('text-ink!', done);
        }
        // The guitar and ukulele tuners, with Play along on (the page's preset.play): every string ticked is the moment for
        // the page's line to play a song on it (page.js), once.
        const list = strings();
        if (preset?.play && onLesson && list?.length && list.every((m) => tuned.has(m))) {
            onLesson();
            onLesson = null;
        }
        // The panel's label and its live stat: how much of the last 8 s was in tune, the number in green.
        const share = inTuneShare();
        let stat = '';
        if (share !== null) {
            const [before, after = ''] = w('inTuneShare').split(':percent');
            const number = document.createElement('b');
            number.className = 'font-bold text-good';
            const pct = after.startsWith('%') ? '%' : '';
            number.textContent = `${share}${pct}`;
            stat = document.createElement('span');
            stat.append(before, number, after.slice(pct.length));
        }
        ui.setLabel(w('trace'), stat);
        $('[data-trail-empty]').textContent = state.trail.length ? '' : w(voiced ? 'traceSing' : 'tracePlay');
        speak(note, shown, cents, inTune);
        drawTrail(colour);
    }

    // A screen reader hears the reading at most once a second, and only when it changes.
    function speak(note, shown, cents, inTune) {
        const now = performance.now();
        if (now - spokenAt < 1000) return;
        const text = !shown || view.status !== 'live' ? '' : inTune ? fill(w('spokenInTune'), { note: `${note.name}${note.octave}` })
            : fill(w(cents < 0 ? 'spokenFlat' : 'spokenSharp'), { note: `${note.name}${note.octave}`, cents: Math.abs(cents) });
        if (!text || text === spoken) return;
        spoken = text;
        spokenAt = now;
        $('[data-live]').textContent = text;
    }

    /** The share of the last 8 s sung or played inside the in-tune zone (a whole percent), null before any. */
    function inTuneShare() {
        if (!state.trail.length) return null;
        const inside = state.trail.filter((p) => Math.abs((p.midi - (target ?? Math.round(p.midi))) * 100) <= zoneOf()).length;
        return Math.round((100 * inside) / state.trail.length);
    }

    // The pitch over time: the last few seconds in cents from the note shown, ±50 tall, over the
    // in-tune band, in the state's colour.
    function drawTrail(colour) {
        const canvas = $('[data-trail]');
        const ratio = window.devicePixelRatio || 1;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return;
        if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
        if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
        const g = canvas.getContext('2d');
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        g.clearRect(0, 0, width, height);
        const css = getComputedStyle(card);
        const token = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
        const y = (c) => height / 2 - (Math.max(-50, Math.min(50, c)) / 100) * height;
        // The zone, green on the paper's own color (over the panel's wash alone it turned gray).
        for (const [name, fallback, alpha] of [['--color-panel', '#fff', 1], ['--color-good', '#3c3', 0.2]]) {
            g.fillStyle = token(name, fallback);
            g.globalAlpha = alpha;
            g.fillRect(0, y(zoneOf()), width, y(-zoneOf()) - y(zoneOf()));
        }
        g.globalAlpha = 1;
        g.strokeStyle = token('--color-line', '#555');
        g.lineWidth = 1;
        g.beginPath();
        if (state.trail.length) {
            g.moveTo(0, height / 2);
            g.lineTo(width, height / 2);
        }
        g.stroke();
        const centre = view?.note ?? null;
        if (centre === null || !state.trail.length) return;
        const now = state.at;
        g.strokeStyle = token(colour === 'text-good' ? '--color-good' : colour === 'text-warn' ? '--color-warn' : '--color-muted', '#3c3');
        g.lineWidth = 2.5;
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.beginPath();
        let last = null;
        for (const p of state.trail) {
            const x = width - ((now - p.at) / TUNER.trailSeconds) * width;
            const py = y((p.midi - centre) * 100);
            if (last === null || p.at - last > 0.2) g.moveTo(x, py);
            else g.lineTo(x, py);
            last = p.at;
        }
        g.stroke();
    }

    function feed(frame) {
        if (!session) return;
        if (frame.at < quietUntil) return;
        view = stepTuner(state, frame, { mode: settings.mode, reference: settings.reference, target, tolerance: zoneOf(), quietDb: settings.quietDb });
        render();
        // A sung note held in tune for 2 s (the mic's own clock) is the moment for the page's free lesson (page.js), once.
        if (view?.midi !== null && view?.inTune && view.status === 'live' && settings.mode === 'voice') {
            tunedSince ??= frame.at;
            if (onLesson && frame.at - tunedSince >= 2) {
                onLesson();
                onLesson = null;
            }
        } else tunedSince = null;
    }

    async function start() {
        if (session) return;
        session = { stop() {} }; // marked listening at once (the tap answers within a frame)
        // A string's note may have set an iPhone's session to playback only; listening needs it to record too.
        if ('audioSession' in navigator) {
            try {
                navigator.audioSession.type = 'play-and-record';
            } catch (error) {
                console.warn('audioSession.type could not be set', error);
            }
        }
        started = true;
        awake = keepAwake();
        state = tunerReading();
        quietUntil = 0; // a new listen reads the room from its first frame, even just after a note was played
        view = null;
        render();
        const reach = REACH[settings.mode];
        try {
            const opened = await open({ deviceId: deviceId || savedMic(), ...reach, quietDb: -90, onFrame: feed });
            if (!session) {
                opened.stop(); // stopped while the mic was being asked for
                return;
            }
            session = opened;
            await settleMic(opened, root.querySelector('[data-picker]'));
        } catch (error) {
            session = null;
            awake?.release();
            awake = null;
            started = false;
            render();
            ui.setStatus({ tone: 'warn', text: w('noMic') });
            onError?.(error?.reason ?? reasonOf(error));
            return;
        }
        render();
    }

    function stop() {
        session?.stop?.();
        session = null;
        awake?.release();
        awake = null;
        view = null;
        render();
    }

    function changed({ restart = false, keep = false } = {}) {
        if (!keep) prefs.save();
        renderSettings();
        state = tunerReading();
        view = null;
        if (restart && session) {
            stop();
            start(); // the tracker's reach changes with the mode
        } else render();
    }


    // A note heard: a pitch pipe's reed so a low string is heard on a phone's speaker too; the mic's readings are
    // ignored while it sounds.
    function sound(midi) {
        // Inside the tap: on an iPhone it sounds with the silent switch on, as the metronome, pitch pipe and drone do (the
        // tools review, 2026-11-14); while the mic listens, a session that records too, so the reading carries on.
        unlock(session ? 'play-and-record' : 'playback');
        voice(midiToHz(midi, settings.reference), { timbre: 'reed', level: 0.12, attack: 0.02, release: 0.1 }).stop(1.4);
        quietUntil = audio().currentTime + 1.9; // its 1.4 s and the fade, on the clock the readings carry
    }

    ui.onPrimary(() => (session ? stop() : start()));
    root.addEventListener('click', (event) => {
        const b = event.target.closest('button');
        if (!b || !root.contains(b)) return;
        if (b.dataset.string) {
            const midi = Number(b.dataset.string);
            target = target === midi ? null : midi;
            if (target !== null) sound(midi);
            state = tunerReading();
            view = null;
            render();
        } else if (b.dataset.hearNote !== undefined) {
            const midi = view && view.midi !== null ? view.note : target;
            if (midi !== null && midi !== undefined) sound(midi);
        }
    });
    renderSettings();
    render();
    return {
        stop,
        element: card,
        get reference() {
            return settings.reference;
        },
        get settings() {
            return { ...settings };
        },
    };
}
