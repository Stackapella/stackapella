// The ear trainers on the free tools' one layout (js/public/tool-layout.js; docs/design-rules.md, "Free tools
// share one layout"): js/public/tools/interval-trainer.js and chord-trainer.js, with Hillel's two trainer
// designs folded in (shots-review/designs/hillel/interval-trainer and chord-trainer) and the competitor
// review's must-haves kept (docs/tools/competitors-pipe-forks-drone-latency-ear.md sections 5 and 6). The
// rounds are the app's own listen-and-choose rounds (js/ear-rounds.js, the lessons' shape and guide voice),
// rendered ahead and played through the free tools' shared player (js/public/tones.js) on the audio clock.
//
// The slots: how it's played (Up, Down, Together) and the level are the setup; the hero is the question, with the two notes as
// discs (the second higher, lower or level with the first) or a small keyboard, then the answer, big, in the result's color, its
// notes in the discs or lit on the keys; the pill says "Right · C4 · G4" or "You said a Major 3rd"; the readout is the level
// bar (the last 10 answers at this level, 8 right opens the next, a miss crossed, not only red) with how close it is, then
// "Hear yours" beside "Hear the right one", a song to remember it by, and the next level once it's open; the panel, named by the
// level, is the answers side by side, each drawn with its size (an interval's width, a chord's steps). The bar: Play, then Play
// it again, then Next. Settings: your own set, the same first note, what the trainer adds, the range on a keyboard, the
// results by answer, a computer's keys: 1 to 9 (then 0, - and =) answer, space plays, A hears it again. The score is for this
// visit; settings and level are kept on this device. Nothing is sent. Hooks: data-ui on the answer-hero, level-bar,
// level-segment, answer, keyboard and key (the layout's own hooks too).
//
//   mountQuiz(el, { words, choices, levels, modes, round, describe, discs, size, steps, sublabel, reminder, toggles, keyboard, store })
//   round({ key, mode, base, low, high, random, ...toggles }) => an ear-rounds.js round
//
// The handle: next(), replay(), answer(key), yours(), current(), score(), stats(), level(), setLevel(),
// stop(). Tests pass `random` (0 to 1) and `play`.

import { pickKey, renderClip } from '../../ear-rounds.js';
import { midiName } from '../../dsp.js';
import { PIANO } from '../piano.js';
import { computerRow, rangeBar, switchRow, tilesRow } from '../tool-settings.js';
import { iconSvg, segmented, sheetRow, stepper, toolLayout } from '../tool-layout.js';
import { toolPrefs } from '../tool-prefs.js';
import { sound } from '../tones.js';
import { audio } from '../voices.js';
import { partInk, shareCard, shareUrl } from './share-card.js';

/** The words every trainer passes (:right, :answer, :n, :name, :need, :level, :song, :accuracy, :streak and :last are filled in here). */
export const QUIZ_WORDS = ['prompt', 'readySub', 'play', 'again', 'next', 'answers', 'right', 'youSaid', 'yours', 'rightOne',
    'level', 'levelShort', 'levelDown', 'levelUp', 'toOpen', 'toNext', 'topLevel', 'goLevel', 'ownSet', 'statRight', 'statStreak',
    'settings', 'settingsTitle', 'reset', 'done', 'practise', 'picked', 'fixedRoot', 'fixedHint', 'range', 'rangeHint', 'from', 'to', 'lower', 'higher', 'needOne', 'results', 'heard', 'missed', 'accuracy', 'computer', 'keySpace', 'keyPlay', 'keysTo', 'keyAnswer', 'keyAgain', 'song', 'playNotes',
    'lastTen', 'share', 'shareText', 'cardTitle', 'cardScore', 'cardLine', 'cardChallenge', 'cardTagline', 'cardSite', 'cardSaved'];

const LOWEST = 36; // C2
const HIGHEST = 84; // C6
const TEMPO = 60; // a beat a second: the rounds' notes are in seconds
const UNLOCK = { answers: 10, right: 8 }; // the next level opens at 8 right of the last 10 at this one
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const WHITE = [0, 2, 4, 5, 7, 9, 11];
const BLACK = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]]; // [pitch class, the white key it follows]
/** A page's word with its :placeholders filled (as the site's language files write them). */
export const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));
/** A note's name in sharps, as the keyboard names it, with its octave if asked: C♯, or C♯4. */
export const noteName = (midi, { octave = false } = {}) => `${NAMES[((midi % 12) + 12) % 12]}${octave ? Math.floor(midi / 12) - 1 : ''}`;
const crypto01 = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const make = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });

let sounding = null;

/** Stops the round playing now, if any. */
export function silence() {
    sounding?.stop();
    sounding = null;
}

/** A round's clip in the guide voice, as samples at the audio context's rate (made ahead, so Play starts at once). */
export function renderRound(round) {
    return renderClip(round.clips[0], round.base, { tempo: TEMPO, sampleRate: audio().sampleRate });
}

/** Plays a round (its samples, if made ahead) through the free tools' shared player, on the audio clock: one at a time. */
export function playRound(round, samples = renderRound(round)) {
    silence();
    const playing = sound(samples, { at: audio().currentTime + 0.05 });
    playing.ended.then(() => sounding === playing && (sounding = null));
    sounding = playing;
}

/** The notes a round sounds, lowest first. */
export const roundNotes = (round) => [...new Set([...round.clips[0].notes, ...(round.clips[0].voices ?? []).flat()].map((n) => round.base + n.step))].sort((a, b) => a - b);

// The hero: the question, then the answer, big, over the two notes as discs or a chord's keyboard.
const HERO = `
<div class="s-eq">
  <div class="s-eq-discs" aria-hidden="true" data-discs hidden><b></b><b></b></div>
  <p class="s-lat-title" data-ui="answer-hero" data-hero></p>
  <div class="s-eq-keys" data-ui="keyboard" data-keyboard hidden><div class="relative h-full select-none" aria-hidden="true" data-keys></div></div>
</div>
<p class="sr-only" aria-live="polite" data-live></p>`;

const READOUT = `
<div class="s-eq-level" data-ui="level-bar">
  <ol aria-hidden="true" data-segments></ol>
  <p><span data-level-caption></span><span data-share-wrap hidden> · <button type="button" class="s-mic-link" data-ui="quiz-share" data-share></button></span> <span class="text-good empty:hidden" aria-live="polite" data-share-said></span></p>
</div>
<div class="s-eq-after" data-after>
  <div data-compare hidden><button type="button" class="s-ts-pill" data-yours></button><button type="button" class="s-ts-pill" data-right-one></button></div>
  <p class="empty:hidden" data-song></p>
  <button type="button" class="btn-primary s-ts-action" data-level-up hidden></button>
</div>`;

const PANEL = '<div class="s-eq-answers" role="group" data-answers></div>';

const RESULTS = `<table class="s-eq-results"><thead><tr><th></th><th data-col-heard></th><th data-col-missed></th><th data-col-accuracy></th></tr></thead><tbody data-results-rows></tbody></table>`;

/** The keys open at `level` (0-based): every level's keys up to it. */
const keysAt = (levels, level) => [...new Set(levels.slice(0, level + 1).flatMap((l) => l.keys))];

export function mountQuiz(root, { words = {}, choices = [], levels = null, modes = [], mode = modes[0]?.key, low = 48, high = 72, toggles = [], round, describe = () => '', discs = null, size = null, steps = null, sublabel = () => '', reminder = () => '', keyboard = false, store = null, random = crypto01, play = playRound, onAnswer = null, onLesson = null, onShared = null, share = null } = {}) {
    let answeredHere = 0;
    const ui = toolLayout(root, { more: words.settings, done: words.done, title: words.settingsTitle ?? '', reset: words.reset ?? '' });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    ui.panel.innerHTML = PANEL;
    const card = ui.element;
    card.dataset.quiz = '';
    card.dataset.phase = 'idle';
    const $ = (selector) => root.querySelector(selector);
    const text = (selector, value) => ($(selector).textContent = value ?? '');
    const order = choices.map((c) => c.key);
    const ladder = levels?.length ? levels : [{ label: '', keys: order }];
    const labelOf = (key) => choices.find((c) => c.key === key)?.label ?? key;

    // Remembered on this device (js/public/tool-prefs.js, under the page's slug): the level, the way it's
    // played, your own set, the range and the toggles.
    const allToggles = [{ key: 'fixedRoot', label: words.fixedRoot }, ...toggles];
    const defaults = { level: 0, own: null, mode, low, high, toggles: Object.fromEntries(allToggles.map((t) => [t.key, !!t.on])) };
    const prefs = store ? toolPrefs(store, {
        defaults,
        valid: {
            level: (v) => Number.isInteger(v) && v >= 0 && v < ladder.length,
            own: (v) => v === null || (Array.isArray(v) && v.some((k) => order.includes(k))),
            mode: (v) => modes.length === 0 || modes.some((m) => m.key === v),
            low: (v) => Number.isInteger(v) && v >= LOWEST && v <= HIGHEST,
            high: (v) => Number.isInteger(v) && v >= LOWEST && v <= HIGHEST,
        },
        // Your own set holds only keys there are; the range stays at least an octave.
        clean: (k) => ({ ...k, own: k.own && order.filter((key) => k.own.includes(key)), ...(k.high - k.low >= 12 ? {} : { low: defaults.low, high: defaults.high }) }),
    }) : null;
    const kept = prefs?.value ?? structuredClone(defaults);
    const state = {
        level: kept.level, own: kept.own, mode: kept.mode, low: kept.low, high: kept.high, toggles: { ...kept.toggles },
        question: null, sound: null, answered: false, right: 0, total: 0, streak: 0, recent: [], stats: {}, picked: null, upcoming: null,
    };
    const save = () => {
        if (!prefs) return;
        Object.assign(prefs.value, { level: state.level, own: state.own, mode: state.mode, low: state.low, high: state.high, toggles: { ...state.toggles } });
        prefs.save();
    };
    const active = () => state.own ?? keysAt(ladder, state.level);

    text('[data-share]', words.share);
    for (const [selector, key] of [['[data-yours]', 'yours'], ['[data-right-one]', 'rightOne']]) {
        $(selector).innerHTML = iconSvg('sound', 18); // our own drawing
        $(selector).append(make('span', '', words[key] ?? ''));
    }
    $('[data-answers]').setAttribute('aria-label', words.answers ?? '');
    // The level bar's ten segments.
    for (let i = 0; i < UNLOCK.answers; i++) {
        const segment = make('li');
        segment.dataset.ui = 'level-segment';
        $('[data-segments]').append(segment);
    }
    // The keyboard (chords): two octaves in a piano's colours in every theme (piano.js), lit with the round's notes once answered.
    if (keyboard) {
        $('[data-keyboard]').hidden = false;
        for (let i = 0; i < 14; i++) {
            const key = make('span', `absolute inset-y-0 flex items-end justify-center rounded-b-md border ${PIANO.edge} ${PIANO.white} pb-1 text-xs font-bold ${PIANO.ink}`);
            Object.assign(key.style, { left: `${(i * 100) / 14}%`, width: `${100 / 14}%` });
            key.dataset.ui = 'key';
            key.dataset.pc = String(WHITE[i % 7] + 12 * Math.floor(i / 7));
            key.dataset.white = 'true';
            $('[data-keys]').append(key);
        }
        for (let o = 0; o < 2; o++) {
            for (const [pc, after] of BLACK) {
                const key = make('span', `absolute top-0 z-10 h-[60%] rounded-b-md ${PIANO.black}`);
                Object.assign(key.style, { left: `calc(${((o * 7 + after + 1) * 100) / 14}% - 2.2%)`, width: '4.4%' });
                key.dataset.ui = 'key';
                key.dataset.pc = String(pc + 12 * o);
                $('[data-keys]').append(key);
            }
        }
    }

    // The answers, a tile each; the ones not being practised are hidden.
    const buttons = new Map();
    for (const choice of choices) {
        const button = make('button');
        button.type = 'button';
        button.dataset.ui = 'answer';
        button.dataset.answer = choice.key;
        // Its size, drawn: an interval as wide as it is, a chord as the steps between its notes.
        const drawn = make('span', size ? 's-eq-size' : 's-eq-steps');
        drawn.setAttribute('aria-hidden', 'true');
        if (size) drawn.style.setProperty('--size', String(size(choice.key) / 12));
        for (const n of steps?.(choice.key) ?? []) {
            const part = make('i', '', String(n));
            part.style.flexGrow = String(n);
            drawn.append(part);
        }
        const mark = make('span', 's-eq-mark');
        mark.dataset.mark = '';
        mark.setAttribute('aria-hidden', 'true');
        const sub = make('small');
        sub.dataset.sub = '';
        button.append(mark, ...(size || steps ? [drawn] : []), make('b', '', choice.label), sub);
        button.addEventListener('click', () => answer(choice.key));
        buttons.set(choice.key, button);
        $('[data-answers]').append(button);
    }
    // How it's played: the modes. The level: the key control.
    const modeControl = modes.length > 1 ? segmented(ui.modes, modes, { current: state.mode, pick: setMode, label: words.playNotes }) : null;
    if (modeControl) for (const b of modeControl.element.children) b.dataset.mode = b.dataset.segment;
    const levelKey = ladder.length > 1 ? stepper(ui.key, { label: words.levelShort, name: words.levelShort, lower: words.levelDown, higher: words.levelUp, step: (by) => setLevel(state.own ? state.level : state.level + by) }) : null;
    // The sheet: your own set, the toggles, the range, the results, the keys.
    const picks = tilesRow(ui.sheet, {
        label: words.practise, attr: 'choose', picked: active(),
        items: choices.map(({ key, label }) => ({ key, label })),
        count: (n, total) => fill(words.picked, { n, total }),
        toggle(key, on) {
            const set = new Set(active());
            if (on) set.add(key);
            else set.delete(key);
            picks.say(set.size ? '' : words.needOne ?? '');
            if (!set.size) return false;
            state.own = order.filter((k) => set.has(k));
            save();
            dropAsked();
            shown();
            return true;
        },
    });
    const switches = allToggles.map((toggle) => [toggle.key, switchRow(ui.sheet, { label: toggle.label, hint: toggle.key === 'fixedRoot' ? words.fixedHint : toggle.hint, on: state.toggles[toggle.key], attr: `toggle${toggle.key[0].toUpperCase()}${toggle.key.slice(1)}`, flip: (on) => {
        state.toggles[toggle.key] = on;
        save();
        shown();
    } })]);
    // The range: on a keyboard, an octave at least.
    const range = sheetRow(ui.sheet, { label: words.range, hint: words.rangeHint });
    const drawnRange = rangeBar(range.body, { from: LOWEST, to: HIGHEST, name: midiName });
    const ends = make('div', 's-ts-ends-two');
    range.body.append(ends);
    const end = (label, hook, move) => stepper(ends, { label, name: label, lower: words.lower, higher: words.higher, hook, step: (by) => {
        move(by);
        save();
        showRange();
    } });
    const lowEnd = end(words.from, 'range-low', (by) => { state.low = Math.max(LOWEST, Math.min(state.high - 12, state.low + by)); });
    const highEnd = end(words.to, 'range-high', (by) => { state.high = Math.min(HIGHEST, Math.max(state.low + 12, state.high + by)); });
    function showRange() {
        lowEnd.set(midiName(state.low), { atLow: state.low <= LOWEST, atHigh: state.low >= state.high - 12 });
        highEnd.set(midiName(state.high), { atLow: state.high <= state.low + 12, atHigh: state.high >= HIGHEST });
        drawnRange.set(state.low, state.high);
    }
    showRange();
    const results = sheetRow(ui.sheet, { label: words.results });
    results.body.innerHTML = RESULTS;
    results.element.dataset.results = '';
    for (const [selector, key] of [['[data-col-heard]', 'heard'], ['[data-col-missed]', 'missed'], ['[data-col-accuracy]', 'accuracy']]) text(selector, words[key]);
    const computer = computerRow(ui.sheet, { label: words.computer });

    // Settings' Reset: the level, the way it's played, your own set, the range and the toggles back to their defaults.
    ui.onReset(() => {
        prefs?.reset();
        const fresh = prefs?.value ?? defaults;
        Object.assign(state, { level: fresh.level, own: fresh.own, mode: fresh.mode, low: fresh.low, high: fresh.high, toggles: { ...fresh.toggles }, recent: [] });
        modeControl?.set(state.mode);
        for (const [key, row] of switches) row.set(state.toggles[key]);
        picks.say('');
        showRange();
        $('[data-level-up]').hidden = true;
        if (state.answered) clear();
        else dropAsked();
        shown();
    });

    function setLevel(i) {
        state.level = Math.min(Math.max(0, i), ladder.length - 1);
        state.own = null;
        state.recent = [];
        save();
        $('[data-level-up]').hidden = true;
        if (state.answered) clear(); // the old answer belongs to the old set
        else dropAsked();
        shown();
    }

    /** Back to before the first round: no question, no marks. */
    function clear() {
        silence();
        card.dataset.phase = 'idle';
        state.question = null;
        state.answered = false;
        for (const button of buttons.values()) {
            delete button.dataset.result;
            button.removeAttribute('aria-disabled');
            button.querySelector('[data-mark]').textContent = '';
        }
        light([]);
        $('[data-compare]').hidden = true;
        $('[data-share-wrap]').hidden = true;
        text('[data-song]', '');
        ui.setStatus({ hint: words.readySub });
    }

    /** A question whose answer is no longer among the answers can't be answered: it's dropped. */
    function dropAsked() {
        if (state.question && !state.answered && !active().includes(state.question.key)) clear();
    }

    /** A new way to play it; asked and not answered yet, the same notes are played again that way. */
    function setMode(key) {
        state.mode = key;
        modeControl?.set(key);
        save();
        if (state.question && !state.answered) {
            state.question = round({ key: state.question.key, ...params({ base: state.question.base, inversion: state.question.inversion }) });
            state.sound = null;
            replay();
        }
        shown();
    }

    /** Everything that follows the state. */
    function shown() {
        const open = active();
        const phase = card.dataset.phase;
        const visible = [];
        for (const [key, button] of buttons) {
            button.hidden = !open.includes(key);
            const n = visible.length;
            if (!button.hidden && KEYS[n]) button.setAttribute('aria-keyshortcuts', KEYS[n]);
            // Its size in semitones: the number to see, the word with it to hear.
            const [, count = '', word = ''] = /^(\d*)(.*)$/.exec(state.toggles.sublabels === false ? '' : sublabel(key) || '');
            button.querySelector('[data-sub]').replaceChildren(count, ...(word ? [make('span', count ? 'sr-only' : '', word)] : []));
            button.disabled = phase === 'idle';
            if (!button.hidden) visible.push(button);
        }
        // The answers side by side while they fit, then in rows (css/input.css).
        const many = visible.length;
        $('[data-answers]').dataset.many = String(many);
        $('[data-answers]').style.setProperty('--cols', String(size ? (many <= 5 ? many : many === 9 || many === 10 ? 5 : 4) : many <= 4 ? 2 : 3));
        picks.set(open);
        // The level: the key control's number, and the panel's label with its stat.
        levelKey?.set(state.own ? '·' : String(state.level + 1), { atLow: !state.own && state.level === 0, atHigh: !state.own && state.level >= ladder.length - 1 });
        const accuracy = state.total ? `${Math.round((100 * state.right) / state.total)}%` : '';
        const stat = state.total ? fill(words.statRight, { accuracy }) : '';
        ui.setLabel(state.own ? words.ownSet : fill(words.level, { n: state.level + 1, name: ladder[state.level]?.label ?? '' }), stat);
        // The level bar: the last 10 answers here, right filled and a miss hollow; and how close the next level is.
        [...$('[data-segments]').children].forEach((segment, i) => {
            const answered = state.recent[i];
            segment.dataset.result = answered === true ? 'right' : answered === false ? 'wrong' : '';
        });
        const top = state.level >= ladder.length - 1;
        $('[data-ui=level-bar]').hidden = !!state.own;
        // Eight of the last ten right here (the bar that opens the next level, the top one too), just answered: a result worth
        // a card. Share it joins the caption, a link costing no height (the answers stay above the fold on a 320 x 568 phone).
        const right = state.recent.filter(Boolean).length;
        const earned = !!share && !state.own && phase === 'answered' && state.recent.length >= UNLOCK.answers && right >= UNLOCK.right;
        const caption = top ? words.topLevel : earned ? fill(words.lastTen, { right }) : fill(state.recent.length ? words.toNext : words.toOpen, { right, total: state.recent.length, need: UNLOCK.right, of: UNLOCK.answers, level: state.level + 2 });
        text('[data-level-caption]', caption);
        if (earned !== !$('[data-share-wrap]').hidden) text('[data-share-said]', '');
        $('[data-share-wrap]').hidden = !earned;
        const last = KEYS[Math.min(open.length, KEYS.length) - 1] ?? '';
        computer.set([[words.keySpace, words.keyPlay], [last === '1' ? '1' : fill(words.keysTo, { first: '1', last }), words.keyAnswer], ['A', words.keyAgain]]);
        ui.setPrimary({ label: phase === 'asking' ? words.again : phase === 'answered' ? words.next : words.play, icon: phase === 'asking' ? 'sound' : phase === 'answered' ? 'next' : 'play' });
        if (phase !== 'answered') hero();
        const rows = order.filter((key) => state.stats[key]).map((key) => {
            const { heard, missed } = state.stats[key];
            const row = make('tr');
            row.append(make('td', '', labelOf(key)), make('td', '', String(heard)), make('td', '', String(missed)), make('td', '', `${Math.round((100 * (heard - missed)) / heard)}%`));
            return row;
        });
        $('[data-results-rows]').replaceChildren(...rows);
        results.element.hidden = !rows.length;
    }

    const question = () => (!state.own && ladder[state.level]?.prompt) || words.prompt;

    /** The hero: the question, then the answer in the result's color (the pill says it in words too), its notes in the discs. */
    function hero(answerKey = null, tone = '') {
        text('[data-hero]', answerKey ? labelOf(answerKey) : question());
        $('[data-hero]').dataset.tone = tone;
        if (!discs) return;
        $('[data-discs]').hidden = false;
        $('[data-discs]').dataset.way = answerKey ? state.question.way : state.mode;
        const names = answerKey ? discs(state.question) : ['1', '?'];
        [...$('[data-discs]').children].forEach((disc, i) => { disc.textContent = names[i]; });
    }

    /** The keyboard's keys lit with `notes` (MIDI), named on the white ones; nothing lit for none. */
    function light(notes) {
        if (!keyboard) return;
        const from = notes.length ? 12 * Math.floor(notes[0] / 12) : 0;
        const lit = new Set(notes.map((n) => n - from));
        for (const key of $('[data-keys]').children) {
            const pc = Number(key.dataset.pc);
            const on = lit.has(pc);
            key.dataset.lit = on ? 'true' : '';
            key.style.background = on ? '#e3c48f' : ''; // the tools' tan, light enough for a dark name in either theme
            if (key.dataset.white) key.textContent = on ? NAMES[pc % 12] : '';
        }
    }

    function params(extra = {}) {
        const fixed = state.toggles.fixedRoot ? Math.min(Math.max(60, state.low), state.high - 12) : null;
        return { mode: state.mode, low: state.low, high: state.high, random, ...state.toggles, ...(fixed !== null ? { base: fixed } : {}), ...extra };
    }

    /**
     * The next round, made (and, for the real player, rendered) ahead: while the learner reads the last
     * answer, so Play or Next starts the sound at once, even on a slow phone. Made again if the set, the
     * way it's played or the range changed since.
     */
    const settingsNow = () => JSON.stringify([active(), state.mode, state.low, state.high, state.toggles]);
    function prepare() {
        const missed = Object.fromEntries(Object.entries(state.stats).map(([key, s]) => [key, s.missed]));
        const key = pickKey(active(), { missed, random });
        const made = round({ key, ...params() });
        state.upcoming = { round: made, samples: play === playRound ? renderRound(made) : null, for: settingsNow() };
    }

    function next() {
        if (!state.upcoming || state.upcoming.for !== settingsNow()) prepare();
        const { round: made, samples } = state.upcoming;
        state.upcoming = null;
        state.question = made;
        state.sound = samples; // kept for Play it again and Right
        state.answered = false;
        state.picked = null;
        for (const button of buttons.values()) {
            delete button.dataset.result;
            button.removeAttribute('aria-disabled');
            button.querySelector('[data-mark]').textContent = '';
        }
        text('[data-song]', '');
        $('[data-compare]').hidden = true;
        $('[data-level-up]').hidden = true;
        light([]);
        card.dataset.phase = 'asking';
        ui.setStatus({});
        shown();
        play(state.question, state.sound ?? undefined);
    }

    function answer(key) {
        if (!state.question || state.answered || buttons.get(key)?.hidden) return;
        state.answered = true;
        state.picked = key;
        state.total++;
        const right = key === state.question.key;
        if (right) state.right++;
        state.streak = right ? state.streak + 1 : 0;
        const stat = (state.stats[state.question.key] ??= { heard: 0, missed: 0 });
        stat.heard++;
        if (!right) stat.missed++;
        if (!state.own) state.recent = [...state.recent, right].slice(-UNLOCK.answers);
        // Shown by a mark and a word as well as colour (docs/design-rules.md): ✓ on the answer, ✗ on a wrong pick.
        const correct = buttons.get(state.question.key);
        correct.dataset.result = 'right';
        correct.querySelector('[data-mark]').textContent = '✓';
        if (!right) {
            buttons.get(key).dataset.result = 'wrong';
            buttons.get(key).querySelector('[data-mark]').textContent = '✗';
        }
        // Answered: the marks stay at full strength, the rest quieter; a tap does nothing.
        for (const button of buttons.values()) {
            button.setAttribute('aria-disabled', 'true');
        }
        const notes = roundNotes(state.question);
        const said = right ? words.right : fill(words.youSaid, { answer: labelOf(key) });
        hero(state.question.key, right ? 'right' : 'wrong');
        ui.setStatus({ tone: right ? 'good' : 'warn', text: said, hint: describe(state.question, notes) });
        text('[data-live]', `${said}. ${labelOf(state.question.key)}.`);
        light(notes);
        $('[data-compare]').hidden = right;
        const song = reminder(state.question);
        text('[data-song]', song ? fill(words.song, { song }) : '');
        card.dataset.phase = 'answered';
        // The next level, once 8 of the last 10 here were right: offered, never forced.
        const ready = !state.own && state.level < ladder.length - 1 && state.recent.length >= UNLOCK.answers && state.recent.filter(Boolean).length >= UNLOCK.right;
        $('[data-level-up]').hidden = !ready;
        if (ready) text('[data-level-up]', fill(words.goLevel, { n: state.level + 2, name: ladder[state.level + 1].label }));
        shown();
        onAnswer?.({ answer: state.question.key, picked: key, right });
        // Five answered this visit: the page's free lesson line (page.js), once.
        if (++answeredHere === 5) onLesson?.();
        ui.primary.focus({ preventScroll: true });
        prepare();
    }

    /** The learner's pick, sounded on the same notes as the question, to hear beside the right one. */
    const yours = () => state.picked && play(round({ key: state.picked, ...params({ base: state.question.base, inversion: state.question.inversion, mode: state.question.way }) }));
    const replay = () => state.question && play(state.question, state.sound ?? undefined);

    ui.onPrimary(() => (card.dataset.phase === 'asking' ? replay() : next()));
    $('[data-yours]').addEventListener('click', yours);
    $('[data-right-one]').addEventListener('click', replay);
    $('[data-level-up]').addEventListener('click', () => setLevel(state.level + 1));
    // Share it: the last ten here as a card (result-card.js drawScoreCard), each answer a gem, shared by share-card.js
    // with the tool's link (share.tag, ?ref=share-<tool>). The page counts a share (onShared).
    $('[data-share]').addEventListener('click', async () => {
        const button = $('[data-share]');
        const marks = [...state.recent];
        const right = marks.filter(Boolean).length;
        const level = fill(words.level, { n: state.level + 1, name: ladder[state.level]?.label ?? '' });
        button.disabled = true;
        const done = await shareCard({
            fileName: share.file,
            text: fill(words.shareText, { right, total: marks.length, level }),
            url: shareUrl(share.slug, share.tag),
            draw: ({ drawScoreCard }) => drawScoreCard({
                words: {
                    title: words.cardTitle, score: fill(words.cardScore, { right, total: marks.length }), line: words.cardLine, sub: level,
                    challenge: words.cardChallenge, tagline: words.cardTagline, site: words.cardSite,
                },
                marks,
                color: partInk(share.part),
            }),
        });
        if (done === 'saved') text('[data-share-said]', words.cardSaved);
        if (done) onShared?.();
        button.disabled = false;
    });
    // Keys (Tonedear's, which many learners know): 1 to 9, 0, - and = answer in the order shown; space plays
    // (again while asking); A hears it again. Not while the sheet is open.
    const onKey = (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target?.tagName) || !card.isConnected || root.querySelector('dialog[open]')) return;
        const index = KEYS.indexOf(event.key);
        if (index >= 0 && state.question && !state.answered) {
            const visible = [...buttons.values()].filter((b) => !b.hidden);
            if (visible[index]) answer(visible[index].dataset.answer);
            event.preventDefault();
        } else if (event.code === 'Space' && !['BUTTON', 'SUMMARY'].includes(event.target?.tagName)) {
            event.preventDefault();
            state.question && !state.answered ? replay() : next();
        } else if (event.code === 'KeyA') {
            replay();
        }
    };
    document.addEventListener('keydown', onKey);
    ui.setStatus({ hint: words.readySub });
    shown();
    return {
        next,
        replay,
        answer,
        yours,
        current: () => state.question,
        score: () => ({ right: state.right, total: state.total, streak: state.streak }),
        stats: () => structuredClone(state.stats),
        level: () => (state.own ? null : state.level),
        setLevel,
        stop() {
            silence();
            document.removeEventListener('keydown', onKey);
            levelKey?.destroy();
        },
        element: card,
    };
}
