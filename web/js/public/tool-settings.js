// The controls of a free tool's settings sheet (docs/design-rules.md, "A tool's settings: one control for each job"; Hillel's
// tool cards, 27 Dec 2026). One look for one job, whichever tool it's in:
// - barRow: pick one of a few, a bar (a row too narrow for its words stacks them, never cuts or wraps one);
// - switchRow: on or off, the whole row the button, with room under it for what only matters while it's on;
// - tilesRow: pick several, checkbox tiles in an even grid with a count ("5 of 12");
// - stepperRow: one more or one less; sliderRow and slider: a slider that fills to its knob and says its value;
// - actionsRow: things to do, with why one is off; selectRow: pick one of many; a4Row: the pitch of A4, the same in every tool that has it; noteRow: a plain line.
// Each is a row of tool-layout.js's sheet, returns what sets it, and never calls back while it's being set. The words are
// the tool's own, set as text. Framework-free; styles are css/input.css .s-ts-*; tested in tests/public-tool-settings.test.js.

import { iconSvg, segmented, sheetRow, stepper } from './tool-layout.js';
import { across, cNames, keyboard, spanBar } from './piano.js';

let ids = 0;
const id = () => `ts-${++ids}`;
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));

/** A quiet line under a row's control that says what the choice does; '' takes it away. */
function sayUnder(body) {
    let line = null;
    return (text) => {
        if (!line && !text) return;
        if (!line) {
            line = document.createElement('p');
            line.className = 's-ts-say';
            body.append(line);
        }
        line.textContent = text;
        line.hidden = !text;
    };
}

/** Keeps a bar's words whole: side by side while they fit, stacked (four in pairs, six in threes) when the row is too narrow. */
export function fitBar(group) {
    const fit = () => {
        delete group.dataset.stacked;
        if (group.clientWidth && group.scrollWidth > group.clientWidth + 1) group.dataset.stacked = group.children.length % 3 === 0 && group.children.length > 3 ? 'three' : group.children.length % 2 ? 'one' : 'two';
    };
    new ResizeObserver(fit).observe(group.parentElement);
    fit();
}

/** Pick one of a few. `items` is segmented()'s; `attr` also names each button's key as data-<attr>, for a tool's own handler. */
export function barRow(box, { label = '', hint = '', items, current, pick, attr = '', say = '' }) {
    const row = sheetRow(box, { label, hint });
    const slot = document.createElement('div');
    row.body.append(slot);
    const bar = segmented(slot, items, { current, label, pick: (key) => { bar.set(key); pick?.(key); } });
    if (attr) for (const b of bar.element.children) b.dataset[attr] = b.dataset.segment;
    fitBar(bar.element);
    const under = sayUnder(row.body);
    under(say);
    return { ...row, bar: bar.element, set: bar.set, say: under };
}

/**
 * On or off: the whole row is the switch. `flip(on)` hears a change. `body` (shown while it's on) holds what goes with it, and
 * `say(text)` changes the line under its name. `attr` names the button's data- attribute.
 */
export function switchRow(box, { label = '', hint = '', on = false, flip, attr = '', hook = '' }) {
    const element = document.createElement('section');
    element.dataset.ui = 'tool-setting';
    element.className = 's-ts-switchrow';
    const [name, line] = [id(), id()];
    element.innerHTML = `<button type="button" role="switch" class="s-ts-switch" aria-labelledby="${name}" aria-describedby="${line}"><span class="min-w-0"><span class="s-ts-name" id="${name}"></span><span class="s-ts-hint" id="${line}"></span></span><span class="switch-track" aria-hidden="true"><span class="switch-knob"></span></span></button><div class="s-ts-more" data-row-body hidden></div>`;
    const button = element.firstElementChild;
    const body = element.lastElementChild;
    const hintEl = element.querySelector('.s-ts-hint');
    element.querySelector('.s-ts-name').textContent = label;
    if (attr) button.dataset[attr] = '';
    if (hook) button.dataset.ui = hook;
    const state = {
        element,
        button,
        body,
        on: Boolean(on),
        set(value) {
            state.on = Boolean(value);
            button.setAttribute('aria-checked', String(state.on));
            body.hidden = !state.on || !body.childElementCount;
        },
        say(text) {
            hintEl.textContent = text;
            hintEl.hidden = !text;
        },
    };
    state.say(hint);
    state.set(on);
    button.addEventListener('click', () => {
        state.set(!state.on);
        flip?.(state.on);
    });
    box.append(element);
    return state;
}

/** Pick several: tiles in an even grid. `picked` is the keys chosen, `count(n, total)` the words at the right, `toggle(key, on)` the change; it may return false to refuse it. */
export function tilesRow(box, { label = '', hint = '', items, picked = [], count, toggle, attr = 'tile', columns = 3 }) {
    const row = sheetRow(box, { label, hint });
    const chosen = new Set(picked);
    const grid = document.createElement('div');
    grid.className = 's-ts-tiles';
    grid.style.setProperty('--cols', columns);
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', label);
    const show = () => {
        for (const b of grid.children) b.setAttribute('aria-checked', String(chosen.has(b.dataset[attr])));
        row.side.textContent = count ? count(chosen.size, items.length) : '';
    };
    grid.append(...items.map(({ key, label: text, note = '' }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's-ts-tile';
        b.setAttribute('role', 'checkbox');
        b.dataset[attr] = key;
        const words = document.createElement('span');
        words.textContent = text;
        b.append(Object.assign(document.createElement('span'), { className: 's-ts-tick' }), words);
        b.firstChild.setAttribute('aria-hidden', 'true');
        if (note) words.append(Object.assign(document.createElement('small'), { textContent: note }));
        b.addEventListener('click', () => {
            const on = !chosen.has(key);
            if (toggle?.(key, on) === false) return;
            if (on) chosen.add(key);
            else chosen.delete(key);
            show();
        });
        return b;
    }));
    row.side.setAttribute('aria-live', 'polite');
    row.body.append(grid);
    const under = sayUnder(row.body);
    show();
    return { ...row, grid, say: under, set(keys) { chosen.clear(); for (const k of keys) chosen.add(k); show(); } };
}

/** One more or one less, at the row's right (stepper()'s own options). */
export function stepperRow(box, { label = '', hint = '', caption = '', ...rest }) {
    const row = sheetRow(box, { label, hint });
    row.element.dataset.beside = '';
    const s = stepper(row.side, { name: label, ...rest, label: caption });
    return { ...row, set: s.set, stepper: s.element };
}

/**
 * A slider in `container`: its name, the range and its value in words (`say(value)`), filled to the knob. `line` puts all three
 * on one line (several under one heading); `low` and `high` name its ends. `input(value)` hears each move, `done(value)` the last.
 */
export function slider(container, { label = '', min = 0, max = 100, step = 1, value = min, say = String, low = '', high = '', input, done, line = false, attr = '', key = '', hook = '' }) {
    const el = document.createElement('div');
    el.className = line ? 's-ts-slider s-ts-slider-line' : 's-ts-slider';
    const name = id();
    el.innerHTML = `<span class="s-ts-sname" id="${name}"></span><input type="range" class="range" aria-labelledby="${name}"><output class="s-ts-value" aria-hidden="true"></output><span class="s-ts-ends" aria-hidden="true" hidden><span></span><span></span></span>`;
    const [words, range, out, ends] = el.children;
    words.textContent = label;
    Object.assign(range, { min, max, step });
    if (attr) range.dataset[attr] = key;
    if (hook) range.dataset.ui = hook;
    if (low || high) {
        ends.hidden = false;
        ends.firstElementChild.textContent = low;
        ends.lastElementChild.textContent = high;
    }
    const show = () => {
        const v = Number(range.value);
        range.style.setProperty('--p', `${((v - range.min) / (range.max - range.min)) * 100}%`);
        const text = say(v);
        out.textContent = text;
        range.setAttribute('aria-valuetext', text);
    };
    range.addEventListener('input', () => {
        show();
        input?.(Number(range.value));
    });
    range.addEventListener('change', () => done?.(Number(range.value)));
    const set = (v) => {
        range.value = String(v);
        show();
    };
    set(value);
    container.append(el);
    return { element: el, range, set };
}

/** A slider that is its own row. */
export function sliderRow(box, options) {
    const row = sheetRow(box, { hint: options.hint });
    const s = slider(row.body, options);
    return { ...row, range: s.range, set: s.set, say: sayUnder(row.body) };
}

/** Pick one of many: a native select at the row's right (under its name on a narrow phone). `options` is [[value, words]] or [{ group, options }]. */
export function selectRow(box, { label = '', hint = '', options = [], value, pick, attr = '', hook = '' }) {
    const row = sheetRow(box, { hint });
    const field = document.createElement('label');
    field.className = 's-ts-select';
    field.innerHTML = '<span class="s-ts-name"></span><select class="input"></select>';
    field.firstElementChild.textContent = label;
    const select = field.lastElementChild;
    if (attr) select.dataset[attr] = '';
    if (hook) select.dataset.ui = hook;
    const option = ([key, words]) => new Option(words, key);
    const refill = (list) => select.replaceChildren(...list.map((o) => {
        if (!o.group) return option(o);
        const group = Object.assign(document.createElement('optgroup'), { label: o.group });
        group.append(...o.options.map(option));
        return group;
    }));
    refill(options);
    if (value !== undefined) select.value = value;
    select.addEventListener('change', () => pick?.(select.value));
    row.body.append(field);
    return { ...row, select, refill, set(v) { select.value = v; }, say: sayUnder(row.body) };
}

/**
 * Things to do (copy, start over): buttons on one line, with a line under them that says why one is off, or what it did. `buttons` is
 * [{ label, icon, hook, press }] (icon from tool-layout.js ICONS); returns them as `buttons`, in order.
 */
export function actionsRow(box, { label = '', hint = '', buttons }) {
    const row = sheetRow(box, { label, hint });
    const line = document.createElement('div');
    line.className = 's-ts-actions';
    line.append(...buttons.map(({ label: text, icon = '', hook = '', press }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-secondary s-ts-action';
        if (hook) b.dataset[hook] = '';
        if (icon) b.innerHTML = iconSvg(icon, 18); // our own drawing, never a visitor's words
        b.append(Object.assign(document.createElement('span'), { textContent: text }));
        b.addEventListener('click', () => press?.(b));
        return b;
    }));
    row.body.append(line);
    const under = sayUnder(row.body);
    return { ...row, buttons: [...line.children], say(text) { under(text); row.body.querySelector('.s-ts-say')?.setAttribute('aria-live', 'polite'); } };
}

/** A stretch of notes on a small piano from `from` to `to` (MIDI, both a C), a violet bar under its keys, each C named. */
export function rangeBar(container, { from = 36, to = 84, name = String } = {}) {
    const box = document.createElement('div');
    box.className = 's-ts-range';
    box.setAttribute('aria-hidden', 'true');
    const keys = document.createElement('div');
    keyboard(keys, { low: from, high: to });
    const where = across(from, to);
    const cs = document.createElement('div');
    cNames(cs, where, from, to, name);
    box.append(keys, cs);
    const bar = spanBar(box, where);
    container.append(box);
    return { element: box, set: (low, high) => bar.set(low, high) };
}

/** The keys a computer has for a tool (a phone has none: css/input.css hides the row there): `keys` is [[cap, what it does]]. */
export function computerRow(box, { label = '', keys = [] }) {
    const row = sheetRow(box, { label });
    row.element.classList.add('s-ts-computer');
    row.body.className = 's-ts-keys';
    const set = (list) => row.body.replaceChildren(...list.map(([cap, does]) => {
        const line = document.createElement('span');
        line.append(Object.assign(document.createElement('kbd'), { textContent: cap }), ` ${does}`);
        return line;
    }));
    set(keys);
    return { ...row, set };
}

/** A plain line (what a tool keeps, what it doesn't do), with a small lock when it's about what stays private. */
export function noteRow(box, text, { lock = false } = {}) {
    const row = sheetRow(box);
    const p = Object.assign(document.createElement('p'), { className: 's-ts-note', textContent: text });
    if (lock) {
        row.body.className = 's-ts-locked';
        row.body.innerHTML = iconSvg('lock', 18); // our own drawing
    }
    row.body.append(p);
    return { ...row, set(words) { p.textContent = words; } };
}

/**
 * The pitch of A4, the same in every tool: what it's called at the left, a stepper a hertz at a time at the right, the seven
 * usual pitches under them. `reference` is tuner-reading.js REFERENCE (its reach and the seven); `words` is the page's own `a4`
 * (lang site.tools.shared): label, hz, lower, higher, own, names.
 */
export function a4Row(box, { words = {}, reference, value = reference.standard, pick, attr = 'ref', hook = 'tool-reference' }) {
    let now = value;
    const change = (hz) => {
        const next = Math.max(reference.low, Math.min(reference.high, hz));
        if (next === now) return;
        set(next);
        pick?.(next);
    };
    const row = stepperRow(box, { label: words.label, hint: ' ', lower: words.lower, higher: words.higher, hook, step: (by) => change(now + by) });
    row.element.dataset.a4 = '';
    const grid = document.createElement('div');
    grid.className = 's-ts-seven';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', words.label ?? '');
    grid.append(...reference.presets.map((hz) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's-ts-pill';
        b.dataset[attr] = hz;
        b.textContent = String(hz);
        b.setAttribute('aria-label', fill(words.hz, { hz }));
        b.addEventListener('click', () => change(hz));
        return b;
    }));
    row.body.append(grid);
    const line = row.element.querySelector('[data-row-hint]');
    line.setAttribute('aria-live', 'polite');
    function set(hz) {
        now = hz;
        row.set(fill(words.hz, { hz }), { atLow: hz <= reference.low, atHigh: hz >= reference.high });
        line.textContent = words.names?.[hz] ?? words.own ?? '';
        for (const b of grid.children) b.setAttribute('aria-pressed', String(Number(b.dataset[attr]) === hz));
    }
    set(value);
    return { ...row, set };
}
