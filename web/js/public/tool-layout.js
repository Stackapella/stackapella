// The free tools' one layout (docs/design-rules.md, "Free tools share one layout"; Hillel's tuner v3,
// shots-review/designs/hillel/tuner-v3: "apply these style improvements to all tools so they have a
// similar look & feel"). No outer card: the tool fills a centred column under the page's brand row,
// then, after some breathing room under the row (Hillel: "a bit more vertical space at the top"), always in this order
// (Hillel's tool cards, 27 Dec 2026): the setup, the main thing, the action, the details.
// - the setup row: the modes, a segmented control (Voice | Instrument), and beside them the tool's one key control
//   (a stepper: the level, the root) when it has one people change often; a default that rarely changes, like
//   A4 = 440, lives in Settings. The two wrap onto two rows where one is too narrow.
// - the hero readout, big and centred, with one status pill under it ("● In tune · Hold it there");
// - a readout row (the tuner's meter and cents) when the tool has one;
// - a small label with its live stat at the right ("Last 8 seconds ... 27% in tune");
// - one main panel that grows to fill the height that's left (a trace, beat lights, a keyboard);
// On a wide screen (768 px and up) the reading, its readout and the bar sit together in one main card,
// the primary action right under what it controls, and the panel follows below at a modest height
// (Hillel's desktop tuner); on a phone the card dissolves and the bar is pinned at the foot.
// - the bottom bar, pinned on a phone: a row of the tool's own controls when it has some (the metronome's time
//   and subdivisions, Hillel's metronome design), then the primary action, big and full width, with a
//   Settings beside it, which opens the settings sheet (its controls are tool-settings.js).
//   Under them, empty until its moment, one quiet line the page may fill (page.js: the tool's free lesson, once it
//   has a result), so it's in view when it comes.
// A tool fills the slots and keeps its own logic; the look lives here once. Framework-free; tested in
// tests/public-tool-layout.test.js.
//
//   const ui = toolLayout(el, { more: words.settings, done: words.done });
//   ui.modes, ui.hero, ui.readout, ui.extra, ui.panel, ui.controls, ui.sheet   // elements to fill
//   ui.setStatus({ tone: 'good' | 'warn' | 'muted', text, hint }); ui.setLabel(label, stat);
//   ui.setPrimary({ label, active }); ui.onPrimary(fn); ui.openSheet(true); ui.onReset(fn)
//   sheetRow(ui.sheet, { label, hint }) -> { side, body }      // a settings row (label, hint, control)

const SHELL = `
<div class="s-tl mx-auto flex min-h-[calc(100svh-var(--tool-top,3rem))] w-full max-w-[24.375rem] flex-col gap-5 pt-6 text-center md:min-h-0 md:gap-4 md:max-w-[32.5rem] [@media(max-height:640px)]:gap-3 [@media(max-height:640px)]:pt-3" data-ui="tool">
  <div class="s-tl-setup" data-ui="tool-setup"><div class="empty:hidden" data-ui="tool-modes"></div><div class="empty:hidden" data-own-key></div></div>
  <div class="contents md:flex md:flex-col md:gap-4 md:rounded-3xl md:border md:border-line md:bg-panel md:p-6" data-ui="tool-main">
  <section class="grid justify-items-center gap-3.5 [@media(max-height:640px)]:gap-2" data-ui="tool-hero-block">
    <div class="w-full" data-ui="tool-hero"></div>
    <p class="flex min-h-9 max-w-full flex-wrap items-center justify-center gap-x-2 rounded-full px-4 py-1 text-base" data-ui="tool-status" hidden>
      <span class="size-2 shrink-0 rounded-full bg-current" aria-hidden="true"></span><b class="font-bold" data-status-text></b><span class="font-medium opacity-75" data-status-hint></span>
    </p>
  </section>
  <section class="grid gap-3 empty:hidden" data-ui="tool-readout"></section>
  <div class="sticky bottom-0 z-10 order-last mt-auto grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-x-3 gap-y-3 bg-ink pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 md:static md:mt-0 md:bg-transparent md:p-0" data-ui="tool-bar">
    <div class="col-span-2 empty:hidden" data-ui="tool-controls"></div>
    <button type="button" class="btn-primary min-h-16 min-w-0 gap-3 rounded-full text-[1.1875rem] [@media(max-height:640px)]:min-h-14" data-ui="tool-primary"><span class="s-tl-icon" aria-hidden="true" data-primary-icon></span><span data-primary-label></span></button>
    <button type="button" class="btn-secondary min-h-14 rounded-full px-5 text-base font-bold whitespace-nowrap" aria-haspopup="dialog" aria-expanded="false" data-ui="tool-more"></button>
    <p class="col-span-2 text-sm text-muted empty:hidden" aria-live="polite" data-ui="tool-next"></p>
  </div>
  </div>
  <section class="grid gap-3 empty:hidden" data-ui="tool-extra"></section>
  <section class="flex min-h-0 flex-1 flex-col gap-2.5 text-start md:flex-none" data-ui="tool-panel-block" hidden>
    <div class="flex items-baseline justify-between gap-2">
      <h2 class="text-base font-bold text-cream" data-ui="tool-label"></h2>
      <span class="text-end text-sm font-medium tabular-nums text-muted" data-ui="tool-stat"></span>
    </div>
    <div class="relative min-h-[6.5rem] flex-1 overflow-hidden rounded-[20px] bg-raised md:h-36 md:flex-none [@media(max-height:640px)]:min-h-16" data-ui="tool-panel"></div>
  </section>
  <dialog class="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[88svh] w-full max-w-[30rem] overflow-y-auto rounded-t-[24px] bg-panel p-0 text-start text-cream shadow-2xl backdrop:bg-black/50 md:inset-0 md:m-auto md:h-fit md:max-h-[85svh] md:max-w-[40rem] md:rounded-[24px]" data-ui="tool-sheet">
    <div class="sticky top-0 z-10 rounded-t-[24px] border-b border-line bg-panel pt-2">
      <div class="mx-auto h-1 w-9 rounded-full bg-line md:hidden" aria-hidden="true"></div>
      <div class="grid grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] items-center gap-2 px-5 py-2.5">
        <button type="button" class="col-start-1 min-h-11 justify-self-start px-1 text-base font-semibold text-muted hover:text-cream" data-sheet-reset hidden></button>
        <h2 class="col-start-2 row-start-1 text-center text-[1.0625rem] leading-tight font-extrabold text-balance text-cream sm:text-xl" data-sheet-title></h2>
        <button type="button" class="btn-primary col-start-3 row-start-1 min-h-11 justify-self-end rounded-full px-5" data-sheet-done></button>
      </div>
    </div>
    <div class="s-ts" data-sheet-body></div>
  </dialog>
</div>`;

// The action's icon, drawn (a dot said nothing): filled shapes on a 24 px square.
const ICONS = {
    play: '<path d="M7 4.2v15.6a1 1 0 0 0 1.5.9l13-7.8a1 1 0 0 0 0-1.8l-13-7.8a1 1 0 0 0-1.5.9z"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2.5"/>',
    mic: '<rect x="8.5" y="2" width="7" height="12.5" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8.5 22h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    sound: '<path d="M3 9.5v5a1 1 0 0 0 1 1h3.2l4.6 4a.7.7 0 0 0 1.2-.5V5a.7.7 0 0 0-1.2-.5l-4.6 4H4a1 1 0 0 0-1 1z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19.3 5.7a9 9 0 0 1 0 12.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    next: '<path d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    wait: '<path d="M6 3h12M6 21h12M7.5 3v3.6L12 12l4.5-5.4V3M7.5 21v-3.6L12 12l4.5 5.4V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    lock: '<rect x="4" y="10.5" width="16" height="11" rx="2.5"/><path d="M7.8 10.5V7a4.2 4.2 0 0 1 8.4 0v3.5" fill="none" stroke="currentColor" stroke-width="2"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12.5" rx="2.5"/><path d="M15.5 5.5v-.7A1.8 1.8 0 0 0 13.7 3H5.3a1.8 1.8 0 0 0-1.8 1.8v8.9a1.8 1.8 0 0 0 1.8 1.8h.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
/** One of ICONS as an svg's markup, in the text's color. */
export const iconSvg = (name, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true">${ICONS[name]}</svg>`;

const TONES = { good: 'bg-good/10 text-good', warn: 'bg-warn/15 text-warn', muted: 'bg-raised text-muted' };

/**
 * Lays a tool out in `root`. `more` and `done` name the Settings button and the
 * sheet's close button. Returns the slots and the setters.
 */
export function toolLayout(root, { more = '', done = '', title = '', reset = '' } = {}) {
    root.innerHTML = SHELL;
    const $ = (sel) => root.querySelector(sel);
    // Embedded in another site's iframe (tools/embed.js marks <html data-embed>): compact, no full-screen
    // height, a short top gap, the bar in the flow rather than pinned to a frame that's only as tall as the tool.
    if (document.documentElement.hasAttribute('data-embed')) {
        const tool = $('[data-ui=tool]');
        tool.classList.remove('min-h-[calc(100svh-var(--tool-top,3rem))]', 'pt-6', 'md:max-w-[32.5rem]');
        tool.classList.add('pt-2', 'gap-4');
        $('[data-ui=tool-bar]').classList.remove('sticky', 'bottom-0');
        $('[data-ui=tool-main]').className = 'contents';
    }
    const sheet = $('[data-ui=tool-sheet]');
    const moreButton = $('[data-ui=tool-more]');
    moreButton.textContent = more;
    $('[data-sheet-done]').textContent = done;
    // A narrow phone has room for "Settings" between Reset and Done, not for the tool's name too (the dialog's name says it).
    const named = (text, className) => $('[data-sheet-title]').append(Object.assign(document.createElement('span'), { className, textContent: text }));
    if (title) named(title, 'max-[379px]:hidden');
    named(more, title ? 'min-[380px]:hidden' : '');
    $('[data-sheet-reset]').textContent = reset;
    sheet.setAttribute('aria-label', title || more);

    function openSheet(open) {
        if (open && !sheet.open) {
            sheet.showModal();
            moreButton.setAttribute('aria-expanded', 'true');
        } else if (!open && sheet.open) sheet.close();
    }
    sheet.addEventListener('close', () => {
        moreButton.setAttribute('aria-expanded', 'false');
        moreButton.focus({ preventScroll: true });
    });
    // A tap on the dimmed page around the sheet closes it, as Done does.
    sheet.addEventListener('click', (event) => {
        if (event.target === sheet) {
            const r = sheet.getBoundingClientRect();
            const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
            if (!inside) openSheet(false);
        }
    });
    moreButton.addEventListener('click', () => openSheet(!sheet.open));
    $('[data-sheet-done]').addEventListener('click', () => openSheet(false));

    return {
        element: $('[data-ui=tool]'),
        setup: $('[data-ui=tool-setup]'),
        key: $('[data-own-key]'),
        modes: $('[data-ui=tool-modes]'),
        hero: $('[data-ui=tool-hero]'),
        readout: $('[data-ui=tool-readout]'),
        controls: $('[data-ui=tool-controls]'),
        extra: $('[data-ui=tool-extra]'), // under the main card on a wide screen (an instrument's strings)
        panel: $('[data-ui=tool-panel]'),
        sheet: $('[data-sheet-body]'),
        primary: $('[data-ui=tool-primary]'),
        more: moreButton,
        /** The pill under the hero: a dot and the state in words, with the hint inline, in the state's colour. */
        setStatus({ tone = 'muted', text = '', hint = '' } = {}) {
            const pill = $('[data-ui=tool-status]');
            pill.hidden = !text && !hint;
            pill.dataset.tone = tone;
            // A hint alone (before the tool starts) is plain words, no dot and no tint.
            pill.className = `flex min-h-9 max-w-full flex-wrap items-center justify-center gap-x-2 rounded-full px-4 py-1 text-base ${text ? TONES[tone] ?? TONES.muted : 'text-muted'}`;
            pill.firstElementChild.hidden = !text;
            $('[data-status-text]').textContent = text;
            $('[data-status-hint]').textContent = text && hint ? `· ${hint}` : hint;
        },
        /** The panel's small label and its live stat (a node, for a coloured number, or text). */
        setLabel(label, stat = '') {
            $('[data-ui=tool-panel-block]').hidden = false;
            $('[data-ui=tool-label]').textContent = label;
            $('[data-ui=tool-stat]').replaceChildren(stat);
        },
        /**
         * The primary action (`quiet` when the tool's own big button is the main one): idle it's the primary colour with its icon (ICONS: play, mic, sound, next, copy; '' for none);
         * active (playing, listening) a quiet one with a square.
         */
        setPrimary({ label = '', active = false, icon = 'play', quiet = false } = {}) {
            const b = $('[data-ui=tool-primary]');
            b.className = `${active || quiet ? 'btn-secondary' : 'btn-primary'} min-h-16 min-w-0 gap-3 rounded-full text-[1.1875rem] [@media(max-height:640px)]:min-h-14`;
            b.setAttribute('aria-pressed', String(active));
            const shape = active ? 'stop' : icon;
            const holder = $('[data-primary-icon]');
            holder.hidden = !shape;
            if (holder.dataset.icon !== shape) {
                holder.dataset.icon = shape;
                holder.innerHTML = shape ? iconSvg(shape) : '';
            }
            $('[data-primary-label]').textContent = label;
        },
        onPrimary(fn) {
            $('[data-ui=tool-primary]').addEventListener('click', fn);
        },
        openSheet,
        /** The sheet's name, when the tool becomes another (the drone, a tanpura). */
        setTitle(text) {
            $('[data-sheet-title]').firstElementChild.textContent = text;
            sheet.setAttribute('aria-label', text);
        },
        /** Reset in the sheet's header: shown once a tool says what it does (back to its defaults). */
        onReset(fn) {
            const b = $('[data-sheet-reset]');
            b.hidden = false;
            b.addEventListener('click', fn);
        },
    };
}

/**
 * One row of the settings sheet (Hillel's tuner settings): a label with a one-line hint at the left,
 * a value or a control at the right (`side`), and anything wider under them (`body`); the sheet draws a
 * hairline between rows. A row with no label is just its body (two settings side by side).
 */
export function sheetRow(container, { label = '', hint = '' } = {}) {
    const row = document.createElement('section');
    row.className = 's-ts-row';
    row.dataset.ui = 'tool-setting';
    row.innerHTML = `<div class="s-ts-head" data-row-head>
      <div class="min-w-0"><h3 class="s-ts-name empty:hidden" data-row-label></h3><p class="s-ts-hint empty:hidden" data-row-hint></p></div>
      <div class="s-ts-side empty:hidden" data-row-side></div>
    </div>
    <div class="empty:hidden" data-row-body></div>`;
    row.querySelector('[data-row-label]').textContent = label;
    row.querySelector('[data-row-hint]').textContent = hint;
    row.querySelector('[data-row-head]').hidden = !label && !hint;
    container.append(row);
    return { element: row, side: row.querySelector('[data-row-side]'), body: row.querySelector('[data-row-body]') };
}

/** Short numbered steps, side by side where they fit: `items` are the page's words, set again with the returned `set`. */
export function steps(container, items = []) {
    const list = document.createElement('ol');
    list.className = 's-tl-steps';
    list.dataset.ui = 'tool-steps';
    const set = (words) => {
        list.replaceChildren(...(words ?? []).map((text) => Object.assign(document.createElement('li'), { textContent: text })));
        list.style.setProperty('--cols', String(Math.max(1, list.children.length)));
    };
    set(items);
    container.append(list);
    return { element: list, set };
}

/**
 * The modes: a full-width segmented control, the picked one in the primary colour. `items` is
 * [{ key, label, name, caption, icon }] (`name` read out when the label is a symbol; `caption` a small word under it, `icon` our own svg over it); `pick(key)` hears a change. Returns { set(key) } to show another as picked.
 */
export function segmented(container, items, { current, pick, label = '' } = {}) {
    const group = document.createElement('div');
    // Each segment at least as wide as its words, so a label never wraps (Hillel: "Concert (C)" spilled
    // over B♭); the room left is shared out evenly, and a row too long for a narrow phone scrolls.
    group.className = 'grid gap-1 overflow-x-auto rounded-full bg-raised p-1 [scrollbar-width:none]';
    group.style.gridTemplateColumns = `repeat(${items.length}, minmax(max-content, 1fr))`;
    group.setAttribute('role', 'group');
    if (label) group.setAttribute('aria-label', label);
    group.append(...items.map(({ key, label: text, name = '', caption = '', short = '', icon: drawn = '' }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.segment = key;
        if (name) b.setAttribute('aria-label', name); // a symbol's words (♫: Eighths)
        else if (short) b.setAttribute('aria-label', text); // the full words, whichever shows
        b.className = `min-h-11 whitespace-nowrap text-[0.9375rem] font-bold text-muted transition-colors hover:text-cream aria-pressed:bg-[var(--primary)] aria-pressed:text-[var(--primary-ink)] ${caption ? 'grid place-items-center gap-1 rounded-2xl px-2 py-1.5 leading-none' : 'rounded-full px-3'}`;
        if (caption) {
            // An icon with its word under it (Hillel's metronome: ♩ over Quarter).
            const icon = document.createElement('span');
            icon.className = 'text-[1.0625rem]';
            if (drawn) icon.innerHTML = drawn; // our own markup, never a visitor's words
            else icon.textContent = text;
            const under = document.createElement('span');
            under.className = 'text-[0.8125rem] font-semibold [@media(max-height:640px)]:hidden'; // a small phone keeps the icons (the words stay their names)
            under.textContent = caption;
            b.append(icon, under);
        } else if (short) {
            // A shorter word on a narrow phone (under 400 px), where the full row would not fit unwrapped
            // (the song part player's "With the others" in the game skin's wider type).
            const full = document.createElement('span');
            full.className = 'max-[399px]:hidden';
            full.textContent = text;
            const brief = document.createElement('span');
            brief.className = 'hidden max-[399px]:inline';
            brief.textContent = short;
            b.append(full, brief);
        } else b.textContent = text;
        b.addEventListener('click', () => key !== current && pick?.(key));
        return b;
    }));
    container.replaceChildren(group);
    const set = (key) => {
        current = key;
        for (const b of group.children) b.setAttribute('aria-pressed', String(b.dataset.segment === key));
    };
    set(current);
    return { set, element: group };
}

/**
 * The key control: a round stepper with a small label over its value ("A4 HZ / 440", "BEATS / 4/4").
 * `step(by)` hears − (-1) and + (+1). Returns { set(value, { atLow, atHigh }) }.
 */
export function stepper(container, { label = '', lower = '', higher = '', name = '', step, hook = 'tool-key' } = {}) {
    const box = document.createElement('div');
    box.className = 's-tl-step';
    box.setAttribute('role', 'group');
    if (name) box.setAttribute('aria-label', name);
    box.dataset.ui = hook;
    box.innerHTML = `<button type="button" data-step="-1">−</button>
      <span class="s-tl-step-mid" translate="no" aria-live="polite"><span data-step-label></span><b data-step-value></b></span>
      <button type="button" data-step="1">+</button>`;
    box.querySelector('[data-step-label]').textContent = label;
    // No caption when the row already says what it is (Hillel: say a thing once in a row).
    box.querySelector('[data-step-label]').hidden = !label;
    box.querySelector('[data-step="-1"]').setAttribute('aria-label', lower);
    box.querySelector('[data-step="1"]').setAttribute('aria-label', higher);
    for (const b of box.querySelectorAll('[data-step]')) {
        // A press steps once; held, it goes on stepping until it's let go or can go no further.
        const by = Number(b.dataset.step);
        let again = 0;
        let held = false;
        const letGo = () => clearTimeout(again);
        b.addEventListener('pointerdown', (event) => {
            held = false;
            if (event.button !== 0) return;
            const next = (delay) => {
                again = setTimeout(() => {
                    if (b.disabled || !b.isConnected) return;
                    held = true;
                    step?.(by);
                    next(90);
                }, delay);
            };
            next(450);
        });
        for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(type, letGo);
        b.addEventListener('click', () => {
            if (held) held = false;
            else step?.(by);
        });
    }
    container.append(box);
    return {
        element: box,
        set(value, { atLow = false, atHigh = false } = {}) {
            box.querySelector('[data-step-value]').textContent = String(value);
            box.querySelector('[data-step="-1"]').disabled = atLow;
            box.querySelector('[data-step="1"]').disabled = atHigh;
        },
        destroy() {
            box.remove();
        },
    };
}
