// The free metronome (/tools/metronome, docs/tools-plan.md), on the tools' one layout
// (tool-layout.js, Hillel's tuner v3 look), built to the competitor review's spec
// (docs/tools/competitors-tuner-metronome-range.md, "UX spec (metronome)"), to Hillel's metronome
// design (shots-review/designs/hillel/metronome). The hero is the tempo, the control people change
// most: huge, between round minus and plus that repeat while held, with "BPM · Andante" under it (tap
// the name for the list), then the slider with its scale and Tap. The panel is the bar: a tall bar a
// beat, the accent taller, numbered, with a dot a subdivision under each, lighting as they play (tap
// one: accent, normal, silent). Over the pinned Start sit the time (TIME − 4/4 +) and the subdivisions
// with their names under the notes; the status pill shows only while playing ("● Playing · Bar 3 ·
// Beat 1 of 4", the count-in). The bar is Start / Stop and Settings, whose sheet holds the metre's note value, the sound and three
// volumes, a count-in, the speed trainer, silent bars, a timer, groupings for odd metres, a soft
// full-screen pulse, presets on this device, and tempos up to 400. Space, T and the arrows work too.
//
// A thin wrapper (docs/tools-plan.md, "Shared modules"): what to play comes from
// metronome-beats.js, the sounds from click-sounds.js, the timing from ticker.js (the audio clock,
// never a timer, so it never drifts and keeps going in a background tab), the screen kept on by
// wake-lock.js. The words come from the page (its view translates them).
//
//   import { mountMetronome, WORDS } from '/js/public/tools/metronome.js';
//   const metronome = mountMetronome(el, { words });   // words: every key in WORDS
//
// `metronome.stop()` stops it; `metronome.playing` says whether it's going.

import { heardTime } from '../../../engine/clock.js';
import { clickSound, CLICK_SOUNDS } from '../click-sounds.js';
import { ticker } from '../ticker.js';
import { toolPrefs } from '../tool-prefs.js';
import { segmented, sheetRow, stepper, toolLayout } from '../tool-layout.js';
import { sound } from '../tones.js';
import { slider, barRow, selectRow, switchRow } from '../tool-settings.js';
import { audio, reducedMotion } from '../voices.js';
import { keepAwake } from '../wake-lock.js';
import { unlock } from '../demo-player.js';
import {
    BEATS, defaultAccents, defaultGroups, groupingsOf, markingOf, MARKINGS, nextAccent, nextStep, startPosition, SUBDIVISIONS, tap, tapTempo, TEMPO,
} from '../metronome-beats.js';

/** The words a page passes, each translated (:n, :state and :name are filled in here). */
export const WORDS = [
    'play', 'stop', 'tap', 'tempo', 'bpm', 'slower', 'faster', 'markings', 'beats', 'subdivision', 'subNone', 'subEighths', 'subTriplets',
    'subSixteenths', 'beatDot', 'accent', 'normal', 'silent', 'more', 'done', 'sound', 'woodblock', 'click', 'beep', 'soft', 'cowbell',
    'volume', 'volAccent', 'volBeat', 'volSub', 'countIn', 'countInHint', 'off', 'oneBar', 'bars', 'counting', 'trainer', 'trainerSay', 'trainerAdd', 'trainerEvery',
    'trainerMax', 'silentBars', 'silentSay', 'silentPlay', 'silentMute', 'timer', 'timerHint', 'timerMinutes', 'timeUp', 'timeLeft', 'grouping', 'groupingHint',
    'visualPulse', 'visualHint', 'presets', 'presetsHint', 'presetName', 'save', 'remove', 'extend', 'extendHint', 'percent', 'tempoOf', 'fewerBeats', 'moreBeats', 'playing', 'beatOf', 'bar',
    'time', 'beatsPerBar', 'tapBeat', 'subNoneShort', 'subEighthsShort', 'subTripletsShort', 'subSixteenthsShort', 'settingsTitle', 'reset',
];

const PRESETS = 'stackapella.tools.metronome.presets';
// The subdivisions' notes, drawn, so they look the same on every device: stems, heads and beams on a 24 px high line.
const head = (x, top) => `<ellipse cx="${x}" cy="19" rx="3.9" ry="2.9" transform="rotate(-20 ${x} 19)"/><path d="M${x + 3.4} 18.5V${top}" stroke="currentColor" stroke-width="1.7"/>`;
const notes = (xs, width, over = '', top = 4) => `<svg viewBox="0 0 ${width} 24" height="22" fill="currentColor" aria-hidden="true">${xs.map((x) => head(x, top)).join('')}${over}</svg>`;
const beam = (a, b, y) => `<path d="M${a + 2.5} ${y}h${b - a + 1.7}v3.2h-${(b - a + 1.7).toFixed(1)}z"/>`;
const SUB_NOTES = {
    none: notes([5], 13),
    eighths: notes([5, 16], 24, beam(5, 16, 3)),
    triplets: notes([5, 14, 23], 31, `${beam(5, 23, 9)}<text x="17.4" y="7" text-anchor="middle" font-size="8.5" font-weight="800">3</text>`, 10),
    sixteenths: notes([5, 13, 21, 29], 37, `${beam(5, 29, 3)}${beam(5, 29, 7.6)}`),
};
const SUB_WORDS = { none: 'subNone', eighths: 'subEighths', triplets: 'subTriplets', sixteenths: 'subSixteenths' };
const SUB_SHORT = { none: 'subNoneShort', eighths: 'subEighthsShort', triplets: 'subTripletsShort', sixteenths: 'subSixteenthsShort' };
const SCALE = [40, 80, 120, 160, 200, 240, 280]; // the slider's marks
const SCALE_WIDE = [40, 100, 200, 300, 400]; // with the tempos up to 400
// How long until it stops by itself, in minutes: the steps the timer takes (0 is off).
const MINUTES = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120, 180, 240, 300, 600];
const DEFAULTS = {
    bpm: TEMPO.standard, beats: 4, unit: 4, subdivision: 'none', accents: defaultAccents(4), groups: null, sound: 'woodblock',
    volumes: { accent: 1, beat: 1, sub: 0.8 }, countIn: 0, trainer: { on: false, add: 5, every: 4, max: 160 },
    silent: { on: false, play: 3, mute: 1 }, minutes: 0, pulse: false, extended: false,
};
const PULSE_LIMIT = 180; // above this a full-screen pulse only marks the one (three flashes a second, WCAG 2.3.1)

// The page's words fill :names, as Laravel's language files write them (one regex, so :note never eats into :notes).
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function read(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
    } catch {
        return fallback;
    }
}
function write(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // private browsing: kept until the page closes
    }
}

// Each setting's check (the store keeps a saved value only when it passes, tool-prefs.js), then what
// depends on more than one: a bar's accents and groups to its beats, the tempo to its range.
const VALID = {
    bpm: (v) => Number.isFinite(v) && v >= TEMPO.min && v <= TEMPO.extended,
    beats: (v) => Number.isInteger(v) && v >= BEATS.min && v <= BEATS.max,
    unit: (v) => [4, 8].includes(v),
    subdivision: (v) => typeof v === 'string' && v in SUBDIVISIONS,
    accents: (v) => Array.isArray(v) && v.every((a) => ['accent', 'normal', 'silent'].includes(a)),
    groups: (v) => v === null || (Array.isArray(v) && v.every((g) => Number.isInteger(g) && g > 0)),
    sound: (v) => CLICK_SOUNDS.includes(v),
    countIn: (v) => [0, 1, 2].includes(v),
    minutes: (v) => Number.isFinite(v) && v >= 0 && v <= 600,
};
function mend(s) {
    s.bpm = clamp(Math.round(s.bpm), TEMPO.min, s.extended ? TEMPO.extended : TEMPO.max);
    if (s.accents.length !== s.beats) s.accents = defaultAccents(s.beats);
    if (s.groups && s.groups.reduce((a, b) => a + b, 0) !== s.beats) s.groups = null;
    for (const k of ['accent', 'beat', 'sub']) s.volumes[k] = clamp(s.volumes[k], 0, 1);
    for (const k of ['add', 'every', 'max']) s.trainer[k] = Math.max(1, Math.round(s.trainer[k]));
    for (const k of ['play', 'mute']) s.silent[k] = Math.max(1, Math.round(s.silent[k]));
    s.minutes = Math.round(s.minutes);
    return s;
}

// The hero: the tempo, minus and plus either side, what it counts and its Italian name under it.
const HERO = `
<div class="grid w-full grid-cols-[auto_1fr_auto] items-center gap-2">
  <button type="button" class="s-tl-nudge" data-nudge="-1" data-ui="metronome-slower">−</button>
  <label class="block min-w-0">
    <span class="sr-only" data-w="tempo"></span>
    <input type="number" inputmode="numeric" class="w-full min-w-0 border-0 bg-transparent p-0 text-center text-[clamp(5rem,26vw,8.5rem)] font-black leading-[0.9] tracking-[-0.04em] tabular-nums text-cream outline-none focus-visible:rounded-2xl focus-visible:ring-2 focus-visible:ring-[var(--ring)] [@media(max-height:640px)]:text-[3.75rem]" data-bpm data-ui="metronome-bpm">
  </label>
  <button type="button" class="s-tl-nudge" data-nudge="1" data-ui="metronome-faster">+</button>
</div>
<p class="text-base text-muted"><span data-w="bpm"></span>, <button type="button" class="min-h-11 font-bold text-cream underline decoration-dotted underline-offset-4 [@media(max-height:640px)]:min-h-8" aria-expanded="false" translate="no" data-marking data-ui="metronome-marking"></button></p>
<div class="mt-1 flex flex-wrap justify-center gap-1.5" role="group" data-markings data-ui="metronome-markings" hidden></div>`;

// The readout: the slider and its marks.
const READOUT = `
<div>
  <input type="range" class="range" step="1" data-slider data-ui="metronome-slider">
  <span class="relative -mt-1 block h-5 text-sm tabular-nums text-muted [@media(max-height:640px)]:hidden" aria-hidden="true" data-scale></span>
</div>`;

// Over Start: the time beside Tap, then the subdivisions, each with its note drawn.
const CONTROLS = `
<div class="grid gap-3 [@media(max-height:640px)]:gap-2">
  <div class="flex items-stretch gap-2.5"><span class="contents" data-beats-slot></span><button type="button" class="s-tl-second min-w-0 flex-1" data-tap data-ui="metronome-tap"></button></div>
  <div data-subdivision-slot></div>
</div>`;

// The panel: the bar's beat lights, as big as the panel allows.
const PANEL = `<div class="absolute inset-0 flex items-stretch gap-2 p-3.5 [@media(max-height:640px)]:p-2" role="group" data-dots data-ui="metronome-dots"></div>`;

export function mountMetronome(root, { words = {}, bpm = null } = {}) {
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(root, { more: w('more'), done: w('done'), title: w('settingsTitle'), reset: w('reset') });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    ui.panel.innerHTML = PANEL;
    ui.controls.innerHTML = CONTROLS;
    ui.primary.dataset.play = '';
    const $ = (sel) => root.querySelector(sel);
    const card = ui.element;
    card.dataset.tool = 'metronome';
    // The settings, remembered on this device (tool-prefs.js; the presets keep their own list).
    const prefs = toolPrefs('metronome', { defaults: DEFAULTS, valid: VALID, clean: mend });
    // A tempo handed over (the tap tempo tool's "Play in metronome": the page passes its ?bpm=) wins
    // for the visit without being saved; over 300 it opens the tempos up to 400, as the own Tap does.
    if (Number.isFinite(bpm) && bpm > 0) {
        const tempo = clamp(Math.round(bpm), TEMPO.min, TEMPO.extended);
        prefs.visit(tempo > TEMPO.max ? { bpm: tempo, extended: true } : { bpm: Math.min(tempo, prefs.value.extended ? TEMPO.extended : TEMPO.max) });
    }
    const settings = prefs.value;
    let presets = read(PRESETS, []);
    if (!Array.isArray(presets)) presets = [];
    let clock = null; // the ticker while playing
    let awake = null;
    let pos = startPosition();
    let queue = []; // [{ time, beat, countIn }] scheduled, for lighting the dots as they're heard
    let raf = 0;
    let lit = -1;
    let taps = tapTempo();
    let sounds = null;
    let soundsFor = '';
    let pulseEl = null;
    let ended = false; // the timer ran out

    for (const el of root.querySelectorAll('[data-w]')) el.textContent = w(el.dataset.w);
    $('[data-tap]').textContent = w('tap');
    $('[data-nudge="-1"]').setAttribute('aria-label', w('slower'));
    $('[data-nudge="1"]').setAttribute('aria-label', w('faster'));
    $('[data-slider]').setAttribute('aria-label', w('tempo'));
    $('[data-markings]').setAttribute('aria-label', w('markings'));
    const subdivisions = segmented($('[data-subdivision-slot]'), Object.keys(SUBDIVISIONS).map((key) => ({ key, icon: SUB_NOTES[key], name: w(SUB_WORDS[key]), caption: w(SUB_SHORT[key]) })), {
        current: settings.subdivision,
        label: w('subdivision'),
        pick: (key) => {
            settings.subdivision = key;
            save();
            renderBar(); // each beat's subdivision dots
        },
    });
    const metre = stepper($('[data-beats-slot]'), {
        hook: 'metronome-beats-step',
        label: w('time'),
        name: w('beats'),
        lower: w('fewerBeats'),
        higher: w('moreBeats'),
        step: (by) => setMetre(settings.beats + by, settings.unit),
    });
    // The slider's scale: its marks where they fall on the slider.
    const placeScale = () => $('[data-scale]').replaceChildren(...(settings.extended ? SCALE_WIDE : SCALE).map((n) => {
        const mark = document.createElement('span');
        mark.className = 'absolute -translate-x-1/2';
        mark.style.left = `calc(11px + (100% - 22px) * ${(n - TEMPO.min) / (top() - TEMPO.min)})`;
        mark.textContent = String(n);
        return mark;
    }));
    const chip = (label, data) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's-ts-pill';
        b.textContent = label;
        Object.assign(b.dataset, data);
        return b;
    };
    $('[data-markings]').append(...MARKINGS.map((m) => {
        const b = chip(`${m.name} ${m.jump}`, { jump: m.jump });
        b.classList.add('px-3.5!');
        return b;
    }));

    // ---- Settings ----

    const sheet = ui.sheet;
    const bars = (n) => (n === 1 ? w('oneBar') : fill(w('bars'), { n }));
    const metrePick = selectRow(sheet, {
        label: w('beats'),
        attr: 'metre',
        hook: 'metronome-beats',
        options: [4, 8].map((unit) => ({ group: `/${unit}`, options: Array.from({ length: BEATS.max - BEATS.min + 1 }, (_, i) => [`${BEATS.min + i}/${unit}`, `${BEATS.min + i}/${unit}`]) })),
        pick: (value) => {
            const [beats, unit] = value.split('/').map(Number);
            setMetre(beats, unit);
        },
    });
    // How an odd time falls into groups (2+2+3), when it can fall more than one way.
    const grouping = sheetRow(sheet, { label: w('grouping'), hint: w('groupingHint') });
    grouping.element.dataset.groupingField = '';
    grouping.body.innerHTML = '<div class="s-ts-pills" role="group" data-groupings></div>';
    grouping.body.firstElementChild.setAttribute('aria-label', w('grouping'));
    const soundPick = selectRow(sheet, {
        label: w('sound'),
        attr: 'sound',
        hook: 'metronome-sound',
        options: CLICK_SOUNDS.map((k) => [k, w(k)]),
        pick: (value) => {
            settings.sound = value;
            save();
            if (!clock) {
                unlock();
                sound(soundsNow().accent, { level: settings.volumes.accent });
            }
        },
    });
    const countIns = barRow(sheet, {
        label: w('countIn'),
        hint: w('countInHint'),
        attr: 'countin',
        items: [['0', w('off')], ['1', bars(1)], ['2', bars(2)]].map(([key, label]) => ({ key, label })),
        pick: (key) => {
            settings.countIn = Number(key);
            save();
        },
    });
    const volume = sheetRow(sheet, { label: w('volume') });
    const volumes = Object.fromEntries([['accent', 'volAccent'], ['beat', 'volBeat'], ['sub', 'volSub']].map(([key, word]) => [key, slider(volume.body, {
        label: w(word),
        line: true,
        attr: 'volume',
        key,
        say: (n) => fill(w('percent'), { n }),
        input: (n) => {
            settings.volumes[key] = n / 100;
            save();
        },
    })]));
    /** A number a row steps through: its value and limits read from `settings` when it's shown. */
    const steps = [];
    const field = (box, { name, caption = '', by = 1, min, max, get, put, say }) => {
        const one = stepper(box, {
            label: caption,
            name: caption || w('timer'),
            lower: words.steps?.down ?? '',
            higher: words.steps?.up ?? '',
            hook: 'metronome-field',
            step: (way) => {
                put(typeof by === 'function' ? by(get(), way) : clamp((way > 0 ? Math.floor(get() / by) + 1 : Math.ceil(get() / by) - 1) * by, min, max));
                save();
                renderMore();
            },
        });
        one.element.dataset.field = name;
        steps.push(() => one.set(say(get()), { atLow: get() <= min, atHigh: get() >= max }));
    };
    const flip = (key) => (on) => {
        settings[key].on = on;
        save();
        renderMore();
    };
    const trainer = switchRow(sheet, { label: w('trainer'), attr: 'toggle', hook: 'metronome-trainer', flip: flip('trainer') });
    trainer.button.dataset.toggle = 'trainer';
    for (const [key, word, by, min, max, say] of [['add', 'trainerAdd', 1, 1, 50, (n) => fill(w('tempoOf'), { n })], ['every', 'trainerEvery', 1, 1, 64, bars], ['max', 'trainerMax', 5, 20, TEMPO.extended, (n) => fill(w('tempoOf'), { n })]]) {
        field(trainer.body, { name: `trainer.${key}`, caption: w(word), by, min, max, say, get: () => settings.trainer[key], put: (n) => { settings.trainer[key] = n; } });
    }
    const silent = switchRow(sheet, { label: w('silentBars'), hook: 'metronome-silent', attr: 'toggle', flip: flip('silent') });
    silent.button.dataset.toggle = 'silent';
    for (const [key, word] of [['play', 'silentPlay'], ['mute', 'silentMute']]) {
        field(silent.body, { name: `silent.${key}`, caption: w(word), min: 1, max: 32, say: bars, get: () => settings.silent[key], put: (n) => { settings.silent[key] = n; } });
    }
    const pulsing = switchRow(sheet, {
        label: w('visualPulse'),
        hint: w('visualHint'),
        attr: 'pulse',
        flip: (on) => {
            settings.pulse = on;
            save();
        },
    });
    const extended = switchRow(sheet, {
        label: w('extend'),
        hint: w('extendHint'),
        attr: 'toggle',
        flip: (on) => {
            settings.extended = on;
            settings.bpm = Math.min(settings.bpm, top());
            save();
            renderTempo();
        },
    });
    extended.button.dataset.toggle = 'extended';
    const timer = sheetRow(sheet, { label: w('timer'), hint: w('timerHint') });
    timer.element.dataset.beside = '';
    field(timer.side, {
        name: 'minutes',
        min: 0,
        max: MINUTES.at(-1),
        by: (now, way) => (way > 0 ? MINUTES.find((n) => n > now) : MINUTES.findLast((n) => n < now)) ?? now,
        get: () => settings.minutes,
        put: (n) => { settings.minutes = n; },
        say: (n) => (n ? fill(w('timerMinutes'), { n }) : w('off')),
    });
    const kept = sheetRow(sheet, { label: w('presets'), hint: w('presetsHint') });
    kept.body.innerHTML = `<form class="flex gap-2" data-preset-form><input class="input min-w-0 flex-1" maxlength="40" data-preset-name><button type="submit" class="btn-secondary min-h-12 rounded-full px-5"></button></form>
      <ul class="mt-3 flex flex-wrap gap-2 empty:hidden" data-presets></ul>`;
    kept.body.querySelector('[data-preset-name]').placeholder = w('presetName');
    kept.body.querySelector('[data-preset-name]').setAttribute('aria-label', w('presetName'));
    kept.body.querySelector('button').textContent = w('save');

    const top = () => (settings.extended ? TEMPO.extended : TEMPO.max);
    const save = () => prefs.save();

    function renderTempo() {
        const bpm = $('[data-bpm]');
        if (document.activeElement !== bpm) bpm.value = String(settings.bpm);
        bpm.min = String(TEMPO.min);
        bpm.max = String(top());
        const slider = $('[data-slider]');
        slider.min = String(TEMPO.min);
        slider.max = String(top());
        slider.value = String(settings.bpm);
        slider.style.setProperty('--p', `${((settings.bpm - TEMPO.min) / (top() - TEMPO.min)) * 100}%`);
        $('[data-marking]').textContent = markingOf(settings.bpm).name;
        placeScale();
        $('[data-nudge="-1"]').disabled = settings.bpm <= TEMPO.min;
        $('[data-nudge="1"]').disabled = settings.bpm >= top();
    }

    function renderBar() {
        // A tall bar a beat, told apart at a glance: the accent full and dark, a normal one lower and gray, a silent one a
        // short dashed outline. Under it its number and a dot for each note of its subdivision; the gaps narrow as the beats grow.
        const per = SUBDIVISIONS[settings.subdivision] ?? 1;
        $('[data-dots]').style.gap = settings.beats > 8 ? '0.25rem' : '0.5rem';
        $('[data-dots]').replaceChildren(...settings.accents.map((accent, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.dot = i;
            b.dataset.accent = accent;
            b.className = 's-mt-beat';
            b.setAttribute('aria-label', fill(w('beatDot'), { n: i + 1, state: w(accent) }));
            b.innerHTML = '<span class="s-mt-room"><span class="s-mt-bar" data-bar></span></span><span class="s-mt-n"></span><span class="s-mt-subs" aria-hidden="true"></span>';
            b.children[1].textContent = String(i + 1);
            b.children[2].append(...Array.from({ length: per }, () => document.createElement('i')));
            return b;
        }));
        lit = -1;
        metrePick.set(`${settings.beats}/${settings.unit}`);
        subdivisions.set(settings.subdivision);
        metre.set(`${settings.beats}/${settings.unit}`, { atLow: settings.beats <= BEATS.min, atHigh: settings.beats >= BEATS.max });
        renderStatus();
        $('[data-dots]').setAttribute('aria-label', fill(w('beatsPerBar'), { n: settings.beats }));
        const options = groupingsOf(settings.beats, settings.unit);
        grouping.element.hidden = options.length < 2;
        const current = (settings.groups ?? defaultGroups(settings.beats, settings.unit)).join('+');
        $('[data-groupings]').replaceChildren(...options.map((g) => {
            const b = chip(g.join('+'), { groups: g.join('+') });
            b.setAttribute('aria-pressed', String(g.join('+') === current));
            return b;
        }));
    }

    function renderMore() {
        soundPick.set(settings.sound);
        countIns.set(String(settings.countIn));
        for (const [key, one] of Object.entries(volumes)) one.set(Math.round(settings.volumes[key] * 100));
        trainer.set(settings.trainer.on);
        trainer.say(fill(w('trainerSay'), { add: settings.trainer.add, every: bars(settings.trainer.every), max: settings.trainer.max }));
        silent.set(settings.silent.on);
        silent.say(fill(w('silentSay'), { play: bars(settings.silent.play), mute: bars(settings.silent.mute) }));
        extended.set(settings.extended);
        pulsing.set(settings.pulse);
        for (const show of steps) show();
        $('[data-presets]').replaceChildren(...presets.map((p, i) => {
            const li = document.createElement('li');
            li.className = 'flex items-center';
            const use = chip(`${p.name} · ${p.bpm}`, { preset: i });
            use.classList.add('px-4!');
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'grid size-11 place-items-center rounded-full text-muted hover:text-cream';
            remove.textContent = '×';
            remove.dataset.removePreset = i;
            remove.setAttribute('aria-label', fill(w('remove'), { name: p.name }));
            li.append(use, remove);
            return li;
        }));
    }

    function renderPlay() {
        card.dataset.state = clock ? 'playing' : 'stopped';
        ui.setPrimary({ label: clock ? w('stop') : w('play'), active: Boolean(clock), icon: 'play' });
        renderStatus();
    }

    /** With the timer on, how long is left ("4:32 left"), so a practice block shows its end coming (the tools review). */
    function timeLeft(beat) {
        if (!(settings.minutes > 0) || !Number.isFinite(beat?.elapsed)) return '';
        const left = Math.max(0, Math.ceil(settings.minutes * 60 - beat.elapsed));
        return fill(w('timeLeft'), { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });
    }

    /** The bar's own line: what's sounding now (the count-in, the beat, the time left), the timer's end, or what a tap does. In its place, so nothing moves when it starts. */
    function renderStatus(beat = null) {
        const line = document.createElement('span');
        line.dataset.metronomeStatus = '';
        if (clock) line.className = 'font-bold text-cream';
        if (clock && beat?.countIn) line.textContent = `${w('counting')} · ${beat.beat + 1}`;
        else if (clock) line.textContent = beat ? [fill(w('bar'), { n: beat.bar + 1 }), fill(w('beatOf'), { n: beat.beat + 1, total: settings.beats }), timeLeft(beat)].filter(Boolean).join(' · ') : w('playing');
        else if (ended) line.textContent = w('timeUp');
        else {
            line.className = 'max-[374px]:hidden'; // it gives way on a narrow phone; the bars still answer a tap
            line.textContent = w('tapBeat');
        }
        ui.setLabel(fill(w('beatsPerBar'), { n: settings.beats }), line);
    }

    function renderAll() {
        renderTempo();
        renderBar();
        renderMore();
        renderPlay();
    }

    function setTempo(bpm) {
        if (!Number.isFinite(bpm)) return;
        settings.bpm = clamp(Math.round(bpm), TEMPO.min, top());
        save();
        renderTempo();
    }

    function setMetre(beats, unit) {
        settings.beats = clamp(beats, BEATS.min, BEATS.max);
        settings.unit = unit;
        settings.accents = defaultAccents(settings.beats);
        settings.groups = null;
        save();
        renderBar();
    }

    // ---- Sound and the clock ----

    function soundsNow() {
        const rate = audio().sampleRate;
        const key = `${settings.sound}:${rate}`;
        if (soundsFor !== key) {
            sounds = { accent: clickSound(settings.sound, rate, { accent: true }), beat: clickSound(settings.sound, rate), sub: clickSound(settings.sound, rate) };
            soundsFor = key;
        }
        return sounds;
    }

    function step(time, n, late) {
        const s = nextStep(pos, { ...settings, groups: settings.groups ?? defaultGroups(settings.beats, settings.unit) });
        pos = s.pos;
        if (s.end) {
            queue.push({ time, end: true });
            return null;
        }
        if (s.sound && !late) {
            const volume = settings.volumes[s.sound === 'accent' ? 'accent' : s.sound] ?? 1;
            if (volume > 0) sound(soundsNow()[s.sound], { at: time, level: s.level * volume });
        }
        if (s.beat !== null) queue.push({ time, beat: s.beat, bar: s.bar, countIn: s.countIn, bpm: s.bpm, sounded: Boolean(s.sound), elapsed: s.pos.elapsed });
        // In a background tab nothing draws: keep only the latest few beats for when it's seen again.
        if (queue.length > 64) queue.splice(0, queue.length - 64);
        return s.gap;
    }

    // The dots light as each beat is heard (the output's delay taken off), on animation frames: only
    // the picture waits on the screen, never the sound.
    function frame() {
        raf = requestAnimationFrame(frame);
        const c = audio();
        const now = heardTime(c); // the beat being heard now, the output's delay taken off
        let current = null;
        while (queue.length && queue[0].time <= now) current = queue.shift();
        if (!current) return;
        if (current.end) {
            ended = true;
            stop();
            return;
        }
        light(current);
    }

    function light(beat) {
        const dots = root.querySelectorAll('[data-dot]');
        unlight(dots[lit]);
        lit = beat.beat;
        const dot = dots[lit];
        if (dot && beat.sounded) {
            dot.dataset.lit = 'true';
        }
        renderStatus(beat);
        if (settings.trainer.on && !beat.countIn && beat.bpm !== Number($('[data-bpm]').value) && document.activeElement !== $('[data-bpm]')) $('[data-bpm]').value = String(beat.bpm);
        if (settings.pulse && beat.sounded && !reducedMotion() && (beat.beat === 0 || beat.bpm <= PULSE_LIMIT)) pulse(beat.beat === 0);
    }

    function unlight(dot) {
        if (!dot) return;
        delete dot.dataset.lit;
    }

    // A soft full-screen pulse (an option): a faint wash over the page, never a hard flash.
    function pulse(strong) {
        if (!pulseEl) {
            pulseEl = document.createElement('div');
            pulseEl.className = 'pointer-events-none fixed inset-0 z-50 bg-accent opacity-0';
            pulseEl.setAttribute('aria-hidden', 'true');
            document.body.append(pulseEl);
        }
        pulseEl.animate([{ opacity: strong ? 0.18 : 0.1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });
    }

    function play() {
        if (clock) return;
        // Inside the tap: on an iPhone it sounds with the silent switch on, as the pitch pipe and drone do (the tools
        // review, 2026-11-14: the metronome alone stayed silent there).
        const c = unlock();
        soundsNow();
        pos = startPosition();
        queue = [];
        ended = false;
        clock = ticker(step, { at: c.currentTime + 0.08 });
        awake = keepAwake();
        raf = requestAnimationFrame(frame);
        renderPlay();
    }

    function stop() {
        clock?.stop();
        clock = null;
        awake?.release();
        awake = null;
        cancelAnimationFrame(raf);
        queue = [];
        unlight(root.querySelectorAll('[data-dot]')[lit]);
        lit = -1;
        if (settings.trainer.on) renderTempo();
        renderPlay();
    }

    function tapNow() {
        const result = tap(taps, performance.now() / 1000);
        taps = result.state;
        if (result.bpm !== null) {
            if (result.bpm > TEMPO.max && !settings.extended) settings.extended = true;
            setTempo(result.bpm);
            renderMore();
        }
    }

    // ---- Controls ----

    ui.onPrimary(() => {
        ended = false;
        if (clock) stop();
        else play();
    });
    $('[data-tap]').addEventListener('click', tapNow);
    $('[data-marking]').addEventListener('click', () => {
        const list = $('[data-markings]');
        list.hidden = !list.hidden;
        $('[data-marking]').setAttribute('aria-expanded', String(!list.hidden));
    });
    // − and + repeat while held: a press steps once at once, then again and again after a pause (only
    // the controls repeat this way; the clicks are all on the audio clock).
    for (const b of root.querySelectorAll('[data-nudge]')) {
        let hold = 0;
        const by = Number(b.dataset.nudge);
        const end = () => clearTimeout(hold);
        b.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            setTempo(settings.bpm + by);
            const again = (delay) => { hold = setTimeout(() => { setTempo(settings.bpm + by); again(60); }, delay); };
            again(400);
        });
        for (const type of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(type, end);
        b.addEventListener('click', (event) => {
            // A keyboard press (Enter, Space) has no pointer: step once.
            if (event.detail === 0) setTempo(settings.bpm + by);
        });
    }
    $('[data-bpm]').addEventListener('change', (event) => setTempo(Number(event.target.value)));
    $('[data-bpm]').addEventListener('blur', renderTempo);
    $('[data-slider]').addEventListener('input', (event) => setTempo(Number(event.target.value)));
    $('[data-preset-form]').addEventListener('submit', (event) => {
        event.preventDefault();
        const name = $('[data-preset-name]').value.trim() || `${settings.bpm} ${settings.beats}/${settings.unit}`;
        const { bpm, beats, unit, subdivision, accents, groups, sound: kind } = settings;
        presets = [{ name, bpm, beats, unit, subdivision, accents: [...accents], groups, sound: kind }, ...presets.filter((p) => p.name !== name)].slice(0, 12);
        write(PRESETS, presets);
        $('[data-preset-name]').value = '';
        renderMore();
    });
    root.addEventListener('click', (event) => {
        const b = event.target.closest('button');
        if (!b || !root.contains(b)) return;
        if (b.dataset.dot !== undefined) {
            const i = Number(b.dataset.dot);
            settings.accents[i] = nextAccent(settings.accents[i]);
            save();
            renderBar();
            root.querySelector(`[data-dot="${i}"]`)?.focus();
        } else if (b.dataset.jump) {
            setTempo(Number(b.dataset.jump));
            $('[data-markings]').hidden = true;
            $('[data-marking]').setAttribute('aria-expanded', 'false');
        } else if (b.dataset.groups) {
            settings.groups = b.dataset.groups.split('+').map(Number);
            save();
            renderBar();
        } else if (b.dataset.preset !== undefined) {
            const p = presets[Number(b.dataset.preset)];
            if (!p) return;
            Object.assign(settings, { bpm: clamp(p.bpm, TEMPO.min, TEMPO.extended), beats: p.beats, unit: p.unit, subdivision: p.subdivision, accents: [...p.accents], groups: p.groups, sound: p.sound });
            if (settings.bpm > TEMPO.max) settings.extended = true;
            save();
            renderAll();
        } else if (b.dataset.removePreset !== undefined) {
            presets.splice(Number(b.dataset.removePreset), 1);
            write(PRESETS, presets);
            renderMore();
        }
    });

    // Space plays and stops, T taps, the arrows nudge the tempo (shift: by 5). Not while typing, and
    // a focused control keeps its own keys (Space on a button presses it).
    function onKey(event) {
        if (!root.isConnected) {
            document.removeEventListener('keydown', onKey);
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const t = event.target;
        if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, select, textarea'))) return;
        // Only on the tool, or with nothing focused: the rest of the page keeps its keys.
        const here = card.contains(t) || t === document.body || t === document.documentElement;
        if (!here) return;
        if (event.key === ' ' || event.code === 'Space') {
            if (t instanceof HTMLElement && t.closest('button, a, summary')) return;
            event.preventDefault();
            ui.primary.click();
        } else if (event.key === 't' || event.key === 'T') {
            tapNow();
        } else if (['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(event.key) && (card.contains(t) || clock)) {
            // With nothing focused the arrows scroll the page, unless it's playing.
            event.preventDefault();
            const by = (event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 5 : 1);
            setTempo(settings.bpm + by);
        }
    }
    document.addEventListener('keydown', onKey);

    // Reset puts every setting back to its default (the presets stay: they're the singer's own).
    ui.onReset(() => {
        if (clock) stop();
        prefs.reset();
        renderAll();
    });

    renderAll();
    return {
        stop,
        element: card,
        get playing() {
            return Boolean(clock);
        },
        get settings() {
            return structuredClone(settings);
        },
    };
}
