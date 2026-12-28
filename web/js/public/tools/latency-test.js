// The latency test for /tools (docs/tools-plan.md, batch 2; docs/tools/competitors-pipe-forks-drone-latency-ear.md
// section 4): how late this device's sound reaches you, for people who sing or play along. Two ways:
// - Tap along (the first screen): a steady click on the audio clock (the engine's own click sound,
//   js/dsp.js), tap the pad or the space bar on each one; the median of 8 taps, uneven ones dropped,
//   with a plus-or-minus, and more taps asked for while it's wide.
// - Let the mic hear it (one tap away, more exact): the app's own timing check (js/timing-check.js,
//   the same measurement js/audio.js uses), with an earbud held to the mic.
// On the tools' one layout (js/public/tool-layout.js): what you listen on is the setup; the hero asks the question, counts
// the taps, then says the delay with its verdict pill; the readout draws the delay (the click, and when you hear it), then
// where the number falls, in four named zones; the panel is how it works, the tap pad, or what to do with the number
// (with the browser's own figure, this visit's results side by side, "Test another pair", and Copy). Settings holds the mic check in
// three steps. No framework; the mic opens only on its own tap and nothing is recorded, kept or sent. The words come from the
// page, set as text, never markup. Hooks: data-ui on the route, start, tap-pad, tap-count, mic-start, result, delay,
// delay-bar, verdict, what-now, headset-warning and this-visit.
//
//   import { mountLatencyTest } from '/js/public/tools/latency-test.js';
//   const test = mountLatencyTest(el, { words, onResult: ({ ms, spreadMs, route, method, verdict }) => ... });
//
// `test.stop()` stops the clicks and lets the mic go. `open` stands in for the engine (tests pass one
// that hands back a known delay); `tap(timeStamp)` and `clickTimes()` let a test tap in time.

import { Engine } from '../../../engine/engine.js';
import { outputDelay } from '../../../engine/clock.js';
import { click, median } from '../../dsp.js';
import { CLAP_CLICKS, CLAP_GAP_SECONDS, measureClaps, measureLatency } from '../../timing-check.js';
import { reasonOf } from '../live-mic.js';
import { onPicked, PICKER_ROW, savedMic, showPicker } from '../mic-pick.js';
import { iconSvg, segmented, sheetRow, steps, toolLayout } from '../tool-layout.js';
import { noteRow } from '../tool-settings.js';
import { toolPrefs } from '../tool-prefs.js';
import { sound } from '../tones.js';
import { audio } from '../voices.js';

/** The words a page passes (each a translated string; :ms, :n, :total, :route and :spread are filled in here). */
export const WORDS = ['routeQuestion', 'ask', 'askHint', 'clickPlays', 'delay', 'youHear', 'howToLabel', 'wired', 'bluetooth', 'speakers', 'wiredHint', 'bluetoothHint', 'speakersHint', 'wiredRoute', 'bluetoothRoute', 'speakersRoute', 'howTo',
    'start', 'stop', 'tapPad', 'tapHint', 'tapLabel', 'tapUneven', 'tapLost', 'tapsOf', 'exact', 'micIntro', 'micSteps', 'micStart', 'measuring',
    'ms', 'plusMinus', 'tight', 'fine', 'late', 'veryLate', 'zoneTight', 'zoneFine', 'zoneLate', 'zoneVeryLate',
    'whatNow', 'do1', 'do2', 'do3', 'headsetMic', 'browserSays', 'again', 'thisVisit', 'byTap', 'byMic',
    'roundTrip', 'tapEarly', 'copy', 'copied', 'copyText', 'copyTextMic', 'kept', 'failed', 'failedHint', 'denied', 'noMic', 'settings', 'settingsTitle', 'reset', 'done',
    'clapExact', 'clapIntro', 'clapTip', 'clapStart', 'clapping', 'clapUneven', 'clapFew', 'clapNote', 'byClap', 'micLabel'];

export const ROUTES = ['wired', 'bluetooth', 'speakers'];
const RUNS = 3; // the mic check's runs
const TAPS = 8; // taps for a number
const MOST_TAPS = 16; // asked for while the spread is wide
const STEADY_MS = 25; // a spread at or under this is a number to trust
const BEAT = 0.6; // seconds between clicks (100 a minute)
const CLICKS = 30; // scheduled on the clock at the start: enough for MOST_TAPS with misses
const ZONE_ENDS = [10, 40, 200, 400]; // verdictOf's bounds, and the bar's far end

/**
 * How a delay feels to someone singing along: 'tight' (under 10 ms: most people won't notice it, though
 * hearing yourself live some singers still will; in-ear monitors aim for 5 to 10), 'fine' (under 40, fine
 * for recording, noticeably late to hear yourself), 'late' (under 200, Bluetooth's usual, fine for
 * recording in an app that lines takes up, too slow to hear yourself live) or 'veryLate'.
 */
export function verdictOf(ms) {
    if (ms < 10) return 'tight';
    if (ms < 40) return 'fine';
    if (ms < 200) return 'late';
    return 'veryLate';
}

/** Where a delay sits on the bar of four equal zones, 0 to 1. */
export function onBar(ms) {
    let from = 0;
    for (const [i, to] of ZONE_ENDS.entries()) {
        if (ms < to) return (i + Math.max(0, ms - from) / (to - from)) / ZONE_ENDS.length;
        from = to;
    }
    return 1;
}

/**
 * Taps (each one's ms after its click) to a number: the far-off ones dropped (beyond 3 robust spreads
 * or 40 ms of the middle, whichever is wider), then the median, and the spread as a robust standard
 * deviation (1.4826 x the median absolute deviation). `steady` when there are 6 kept and it's tight.
 */
export function summarizeTaps(offsets) {
    if (!offsets.length) return null;
    const middle = median(offsets);
    const mad = median(offsets.map((x) => Math.abs(x - middle)));
    const kept = offsets.filter((x) => Math.abs(x - middle) <= Math.max(3 * 1.4826 * mad, 40));
    const ms = median(kept);
    const spreadMs = 1.4826 * median(kept.map((x) => Math.abs(x - ms)));
    return { ms, spreadMs, kept: kept.length, steady: kept.length >= 6 && spreadMs <= STEADY_MS };
}

/**
 * A tap (performance ms) against the clicks (performance ms they were sent to the speakers): its ms
 * after the nearest click it could answer (from 150 ms early to 450 ms late, near `guess`), or null.
 */
export function tapOffset(at, clickTimes, guess = 100) {
    let best = null;
    for (const time of clickTimes) {
        const offset = at - time;
        if (offset < -150 || offset > 450) continue;
        if (best === null || Math.abs(offset - guess) < Math.abs(best - guess)) best = offset;
    }
    return best;
}

/** The engine and its mic, opened from the tap: what the mic check needs, and close(). */
export async function openEngine({ deviceId = '', loopback = false } = {}) {
    const engine = new Engine();
    await engine.unlock();
    await engine.openMic(deviceId);
    if (loopback) engine.setLoopback(true); // tests and demos without a speaker and a mic in the room
    return {
        sampleRate: engine.sampleRate,
        estimateMs: (engine.estimatedLatencyFrames() * 1000) / engine.sampleRate,
        measure: (signal, captureLength) => engine.measure(signal, { captureLength }),
        close() {
            engine.closeMic();
            engine.ctx?.close().catch(() => {});
        },
    };
}

/**
 * Clap along on `device` (openEngine's), for Bluetooth (earbuds stop playing out of the ear, so they can't be held to
 * the mic; docs/wireless-timing-plan.md): `{ ms, spreadMs, claps }`, or `{ ms: null, reason }` ('few' or 'uneven').
 */
export async function measureByClaps(device) {
    const found = await measureClaps({ measure: device.measure, sampleRate: device.sampleRate });
    return found.frames === null ? { ms: null, reason: found.reason } : found;
}

/** The app's timing check on `device` (openEngine's): `{ ms, spreadMs, runs }`, or null when nothing was heard. */
export async function measureDelay(device, { runs = RUNS, onProgress = () => {} } = {}) {
    return measureLatency({ measure: device.measure, sampleRate: device.sampleRate, runs, onProgress });
}

const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));
const number = (value) => Math.round(value).toLocaleString(document.documentElement.lang || undefined);
const TONES = { tight: 'good', fine: 'good', late: 'warn', veryLate: 'warn' };

// The hero: the question, before; the taps counted, while tapping; then the delay, big, its spread beside it ("182 ms ± 9").
const HERO = `
<div class="s-lat-ask" data-ask><p class="s-lat-title" data-ask-title></p><p class="s-lat-sub" data-ask-hint></p></div>
<div class="s-lat-taps" data-tapping hidden><p translate="no"><b class="s-lat-ms" data-tapped></b> <span data-tapped-of></span></p><div class="s-tap-marks" aria-hidden="true" data-marks>${'<i></i>'.repeat(TAPS)}</div></div>
<p class="s-lat-number" translate="no" data-number hidden><b class="s-lat-ms" data-ui="delay" data-ms></b><span data-unit></span></p>
<p class="sr-only" aria-live="polite" data-spoken></p>`;

// The readout: the delay drawn (each click, and the same click as you hear it), then the bar in four named zones.
const READOUT = `
<div class="s-lat-drawn" aria-hidden="true" data-drawn>
  <span data-click-plays></span>
  <div class="s-lat-lines">${[0, 1, 2, 3].map((i) => `<i style="--at:${13 + i * 24.6}%">${i === 0 ? '<em data-delay-word></em>' : ''}</i>`).join('')}</div>
  <span data-you-hear></span>
</div>
<div class="s-lat-bar" aria-hidden="true" data-ui="delay-bar" data-bar hidden>
  <div class="s-lat-zones"><i data-z="tight"></i><i data-z="fine"></i><i data-z="late"></i><i data-z="veryLate"></i><b data-marker></b></div>
  <div class="s-lat-names"><span data-zone-tight></span><span data-zone-fine></span><span data-zone-late></span><span data-zone-very-late></span></div>
</div>`;

// The panel: how it works before; the pad while tapping; what to do with the number after.
const PANEL = `
<div class="s-lat-panel" data-idle>
  <p data-how-to></p>
  <p class="text-muted" data-route-hint></p>
  <p class="s-lat-warn" data-ui="headset-warning" data-headset hidden></p>
  <div data-problem hidden><p class="font-bold" data-problem-words></p><p class="text-muted" data-problem-hint></p></div>
</div>
<button type="button" class="s-lat-pad" data-ui="tap-pad" data-pad hidden><b data-pad-word></b><span data-pad-hint></span></button>
<div class="s-lat-panel" tabindex="0" data-ui="what-now" data-after hidden>
  <div data-ui="this-visit" data-visit hidden><p class="font-bold" data-visit-title></p><ul class="tabular-nums" data-visit-list></ul></div>
  <ul class="s-lat-do" data-what-now-list></ul>
  <p class="s-lat-warn" data-headset-after hidden></p>
  <p class="text-muted" data-ui="latency-method" data-method-note></p>
  <p class="text-muted empty:hidden" data-browser></p>
  <button type="button" class="btn-secondary s-ts-action" data-copy>${iconSvg('copy', 18)}<span data-copy-word></span></button>
</div>`;

// Settings: the more exact way, on its own card (the mic hears the clicks; with Bluetooth it hears you clap), in three steps.
const MIC = `
<h3 class="s-ts-name" data-exact></h3>
<p class="s-ts-hint" data-mic-intro></p>
<div data-mic-steps></div>
<p class="s-ts-hint" data-clap-tip hidden></p>
<button type="button" class="btn-primary s-lat-listen" data-ui="mic-start" data-mic-start>${iconSvg('mic', 20)}<span data-mic-start-word></span></button>
<div class="s-lat-measuring" data-measuring hidden>
  <p data-measuring-words></p>
  <div role="progressbar" aria-valuemin="0" aria-valuemax="100" data-progress><i data-progress-fill></i></div>
</div>`;

/** The settings, remembered on this device (js/public/tool-prefs.js): where you listen. */
const DEFAULTS = { route: 'wired' };

export function mountLatencyTest(root, { words = {}, route = null, onResult = null, onError = null, deviceId = '', open = openEngine } = {}) {
    const ui = toolLayout(root, { more: words.settings, done: words.done, title: words.settingsTitle ?? '', reset: words.reset ?? '' });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    ui.panel.innerHTML = PANEL;
    const mic = sheetRow(ui.sheet);
    mic.element.classList.add('s-ts-panel');
    mic.element.dataset.mic = '';
    mic.body.innerHTML = MIC;
    const picker = sheetRow(ui.sheet);
    picker.body.innerHTML = PICKER_ROW;
    picker.element.classList.add('s-lat-picker');
    noteRow(ui.sheet, words.kept ?? '', { lock: true });
    const card = ui.element;
    card.dataset.latency = '';
    card.dataset.tool = 'audio-latency-test';
    const $ = (selector) => root.querySelector(selector);
    const text = (selector, value) => ($(selector).textContent = value ?? '');
    const say = (value) => text('[data-spoken]', value);
    const prefs = toolPrefs('audio-latency-test', { defaults: DEFAULTS, valid: { route: (v) => ROUTES.includes(v) } });
    if (route) prefs.visit({ route }); // a route the page passes wins for the visit
    let chosen = prefs.value.route;
    let device = null;
    let busy = false;
    let taps = null; // while tapping: { clicks: [ctx seconds], sources, offsets }
    const visit = []; // this visit's results, side by side
    let last = null;

    for (const [selector, key] of [['[data-ask-title]', 'ask'], ['[data-ask-hint]', 'askHint'], ['[data-click-plays]', 'clickPlays'], ['[data-delay-word]', 'delay'], ['[data-you-hear]', 'youHear'], ['[data-pad-word]', 'tapPad'], ['[data-pad-hint]', 'tapHint'], ['[data-how-to]', 'howTo'],
        ['[data-zone-tight]', 'zoneTight'],
        ['[data-zone-fine]', 'zoneFine'], ['[data-zone-late]', 'zoneLate'], ['[data-zone-very-late]', 'zoneVeryLate'], ['[data-copy-word]', 'copy'],
        ['[data-headset]', 'headsetMic'], ['[data-headset-after]', 'headsetMic'], ['[data-visit-title]', 'thisVisit']]) text(selector, words[key]);
    $('[data-what-now-list]').replaceChildren(...['do1', 'do2', 'do3'].filter((k) => words[k]).map((k) => Object.assign(document.createElement('li'), { textContent: words[k] })));
    // Where you listen: the modes.
    const routes = segmented(ui.modes, ROUTES.map((key) => ({ key, label: words[key] ?? key })), { current: chosen, label: words.routeQuestion, pick: (key) => {
        chosen = key;
        prefs.value.route = key;
        prefs.save();
        routes.set(key);
        routed();
    } });
    const micSteps = steps($('[data-mic-steps]'));
    // Settings' Reset: back to wired.
    ui.onReset(() => {
        prefs.reset();
        chosen = prefs.value.route;
        routes.set(chosen);
        routed();
    });
    for (const b of routes.element.children) b.dataset.route = b.dataset.segment;
    routes.element.dataset.ui = 'route';

    function routed() {
        text('[data-route-hint]', words[`${chosen}Hint`]);
        // Bluetooth's more exact check is clap along (docs/wireless-timing-plan.md): its words in Settings.
        const claps = chosen === 'bluetooth';
        text('[data-exact]', claps ? words.clapExact : words.exact);
        text('[data-mic-intro]', claps ? words.clapIntro : words.micIntro);
        micSteps.set(words.micSteps?.[chosen]);
        text('[data-mic-start-word]', claps ? words.clapStart : words.micStart);
        text('[data-measuring-words]', claps ? words.clapping : words.measuring);
        text('[data-clap-tip]', words.clapTip);
        $('[data-clap-tip]').hidden = !claps;
        // A Bluetooth headset's own mic switches it to call quality and another delay: sing into the phone or laptop.
        $('[data-headset]').hidden = chosen !== 'bluetooth';
        $('[data-headset-after]').hidden = chosen !== 'bluetooth' || last?.route !== 'bluetooth';
    }

    /** Which part shows: 'idle' (how it works), 'tapping' (the pad), 'done' (what to do), 'failed'. */
    function show(phase) {
        card.dataset.phase = phase;
        $('[data-idle]').hidden = !['idle', 'failed'].includes(phase);
        $('[data-pad]').hidden = phase !== 'tapping';
        $('[data-after]').hidden = phase !== 'done';
        $('[data-problem]').hidden = phase !== 'failed';
        $('[data-bar]').hidden = phase !== 'done';
        $('[data-drawn]').hidden = !['idle', 'failed'].includes(phase);
        $('[data-ask]').hidden = !['idle', 'failed'].includes(phase);
        $('[data-tapping]').hidden = phase !== 'tapping';
        $('[data-number]').hidden = phase !== 'done';
        if (phase === 'idle') ui.setStatus({});
        for (const b of routes.element.children) b.disabled = phase === 'tapping' || busy;
        ui.setPrimary({ icon: 'play', label: phase === 'tapping' ? words.stop : phase === 'done' ? words.again : words.start, active: phase === 'tapping' });
        if (phase === 'idle' || phase === 'failed') ui.setLabel(words.howToLabel, '');
    }

    function problem(title, hint) {
        text('[data-problem-words]', title);
        text('[data-problem-hint]', hint);
        ui.setStatus({ tone: 'warn', text: title });
        say(title ?? '');
        show('failed');
    }

    function result({ ms, spreadMs }, method, browserMs = null) {
        const verdict = verdictOf(ms);
        last = { ms, spreadMs, method, route: chosen, verdict };
        text('[data-ms]', number(ms));
        text('[data-unit]', `${fill(words.ms, { ms: '' }).trim()} ${fill(words.plusMinus, { ms: number(Math.max(1, spreadMs)) })}`);
        $('[data-marker]').style.insetInlineStart = `${100 * onBar(ms)}%`;
        const zone = { tight: 'zoneTight', fine: 'zoneFine', late: 'zoneLate', veryLate: 'zoneVeryLate' }[verdict];
        ui.setStatus({ tone: TONES[verdict], text: words[zone], hint: words[verdict] });
        text('[data-browser]', Number.isFinite(browserMs) && browserMs > 0 ? fill(words.browserSays, { ms: number(browserMs) }) : '');
        // What the number is: the mic's is the round trip (out to the :route, the route's own phrase mid-sentence, such as
        // "wired headphones", never the button's label lowercased; courses, 2026-11-11), and back in through the mic, what the
        // app lines takes up by; never halved, as Bluetooth's delay is nearly all on the way out); taps run a little early.
        text('[data-method-note]', method === 'clap' ? words.clapNote : method === 'mic' ? fill(words.roundTrip, { route: words[`${chosen}Route`] ?? chosen }) : words.tapEarly);
        card.dataset.verdict = verdict;
        visit.push(last);
        const items = visit.map((r) => Object.assign(document.createElement('li'), { textContent: `${words[r.route] ?? r.route}: ${fill(words.ms, { ms: number(r.ms) })} ${fill(words.plusMinus, { ms: number(Math.max(1, r.spreadMs)) })}, ${r.method === 'tap' ? words.byTap ?? '' : r.method === 'clap' ? words.byClap ?? '' : words.byMic ?? ''}` }));
        $('[data-visit-list]').replaceChildren(...items);
        $('[data-visit]').hidden = visit.length < 2;
        text('[data-copy-word]', words.copy);
        ui.setLabel(words.whatNow, '');
        routed();
        show('done');
        say(`${number(ms)} ${$('[data-unit]').textContent}. ${words[verdict] ?? ''}`);
        onResult?.(last);
    }

    // ---- Tap along -----------------------------------------------------------------------------

    const browserMs = (c) => outputDelay(c) * 1000;

    /**
     * The scheduled clicks' times on the performance clock (what a tap's timeStamp is on), as the
     * moments they're sent out: from the output timestamp's pair where the browser gives one (steadier
     * than currentTime, which moves in whole render buffers), less the delay it already reports, so a
     * tap measures all of it; else from currentTime.
     */
    function clickTimes() {
        if (!taps) return [];
        const c = audio();
        const stamp = c.getOutputTimestamp?.();
        if (stamp?.performanceTime > 0) {
            const known = outputDelay(c) * 1000;
            return taps.clicks.map((t) => stamp.performanceTime + (t - stamp.contextTime) * 1000 - known);
        }
        const now = performance.now();
        return taps.clicks.map((t) => now - (c.currentTime - t) * 1000);
    }

    function startTapping() {
        if (busy) return;
        stopTapping();
        const c = audio(); // made and resumed from this tap
        const samples = click(c.sampleRate);
        const first = c.currentTime + 0.5;
        const clicks = Array.from({ length: CLICKS }, (_, i) => first + i * BEAT);
        const sources = clicks.map((at) => sound(samples, { at })); // the free tools' shared player (tones.js)
        // The last click's end, on the audio clock: out of clicks before enough steady taps.
        sources.at(-1).ended.then(() => taps?.sources === sources && finishTapping());
        taps = { clicks, sources, offsets: [] };
        ui.setStatus({});
        ui.setLabel(words.tapLabel, '');
        counted(0);
        show('tapping');
        $('[data-pad]').focus({ preventScroll: true });
        say(words.tapHint ?? '');
    }

    /** The taps so far, counted: a number, and a mark for each up to TAPS; `uneven` asks for a few more. */
    function counted(n, uneven = false) {
        text('[data-tapped]', number(n));
        text('[data-tapped-of]', uneven ? words.tapUneven : fill(words.tapsOf, { total: number(TAPS) }));
        [...$('[data-marks]').children].forEach((mark, i) => mark.toggleAttribute('data-on', i < n));
    }

    function tap(at) {
        if (!taps) return;
        const summary = summarizeTaps(taps.offsets);
        const offset = tapOffset(at, clickTimes(), summary?.ms ?? 100);
        if (offset === null) return;
        taps.offsets.push(offset);
        const now = summarizeTaps(taps.offsets);
        const n = taps.offsets.length;
        counted(n, n >= TAPS && !now.steady);
        if ((n >= TAPS && now.steady) || n >= MOST_TAPS) finishTapping();
    }

    /** Enough taps (or the clicks ran out): a number from the kept taps, or a plain "try again" under 4. */
    function finishTapping() {
        if (!taps) return;
        const summary = summarizeTaps(taps.offsets);
        stopTapping();
        if (!summary || summary.kept < 4) return problem(words.tapLost);
        result(summary, 'tap', browserMs(audio()));
    }

    function stopTapping() {
        if (!taps) return;
        const { sources } = taps;
        taps = null; // first, so the stopped clicks' `ended` finds nothing to finish
        for (const source of sources) source.stop();
    }

    const onKey = (event) => {
        if (card.dataset.phase !== 'tapping' || event.repeat || !['Space', 'Enter'].includes(event.code)) return;
        event.preventDefault();
        tap(event.timeStamp);
    };
    document.addEventListener('keydown', onKey);
    $('[data-pad]').addEventListener('pointerdown', (event) => tap(event.timeStamp));
    $('[data-pad]').addEventListener('keydown', (event) => event.code === 'Space' && event.preventDefault()); // the document's handler taps

    // ---- Let the mic hear it (in the sheet) ---------------------------------------------------

    function progress(share) {
        const percent = Math.round(share * 100);
        $('[data-progress-fill]').style.width = `${percent}%`;
        $('[data-progress]').setAttribute('aria-valuenow', String(percent));
    }

    async function measureByMic() {
        if (busy) return;
        busy = true;
        stopTapping();
        progress(0);
        $('[data-measuring]').hidden = false;
        $('[data-mic-start]').hidden = true;
        say(words.measuring ?? '');
        const claps = chosen === 'bluetooth';
        // Clap along has no runs to count: the bar follows its clicks (a picture, never a timer for sound).
        const started = performance.now();
        let frame = 0;
        const tick = () => {
            progress(Math.min(1, (performance.now() - started) / 1000 / ((CLAP_CLICKS + 1) * CLAP_GAP_SECONDS)));
            frame = requestAnimationFrame(tick);
        };
        if (claps) frame = requestAnimationFrame(tick);
        try {
            if (!device) {
                device = await open({ deviceId: deviceId || savedMic() });
                // The mics have names once allowed: the chooser shows when there's more than one.
                await showPicker(root.querySelector('[data-picker]'), deviceId || savedMic() || 'default').catch((error) => console.warn('The mic picker could not be filled', error));
            }
            if (claps) {
                const found = await measureByClaps(device);
                ui.openSheet(false);
                if (found.ms === null) {
                    problem(found.reason === 'uneven' ? words.clapUneven : words.clapFew, '');
                    return;
                }
                result(found, 'clap', device.estimateMs);
                return;
            }
            const found = await measureDelay(device, { onProgress: progress });
            ui.openSheet(false);
            if (!found) {
                problem(words.failed, words.failedHint);
                return;
            }
            result(found, 'mic', device.estimateMs);
        } catch (error) {
            const reason = error?.reason ?? reasonOf(error);
            ui.openSheet(false);
            problem(reason === 'denied' ? words.denied : words.noMic, reason === 'denied' ? '' : words.failedHint);
            onError?.(reason);
            letMicGo();
        } finally {
            cancelAnimationFrame(frame);
            busy = false;
            $('[data-measuring]').hidden = true;
            $('[data-mic-start]').hidden = false;
            for (const b of routes.element.children) b.disabled = false; // another pair can be picked now
        }
    }

    /** Lets the mic go (the next check asks again). */
    function letMicGo() {
        device?.close?.();
        device = null;
    }

    ui.onPrimary(() => (card.dataset.phase === 'tapping' ? finishTapping() : ['mic', 'clap'].includes(last?.method) && card.dataset.phase === 'done' ? measureByMic() : startTapping()));
    $('[data-mic-start]').addEventListener('click', measureByMic);
    // A mic chosen in the sheet: remembered (here and for the app, by name); the next check opens it.
    const micWord = root.querySelector('[data-picker-label] [data-w="micLabel"]');
    if (micWord) micWord.textContent = words.micLabel ?? '';
    onPicked(root.querySelector('[data-picker]'), (id) => {
        letMicGo();
        deviceId = id;
    });
    $('[data-copy]').addEventListener('click', async () => {
        if (!last) return;
        const line = fill(last.method === 'tap' ? words.copyText : words.copyTextMic, { route: words[last.route] ?? last.route, ms: number(last.ms), spread: number(Math.max(1, last.spreadMs)) });
        try {
            await navigator.clipboard.writeText(line);
            text('[data-copy-word]', words.copied);
            say(words.copied ?? '');
        } catch (error) {
            console.warn('The result was not copied', error);
        }
    });
    // Leaving the page (or hiding it) stops the clicks and lets the mic go.
    const hidden = () => {
        if (!document.hidden) return;
        if (taps) {
            stopTapping();
            show('idle');
        }
        if (!busy) letMicGo();
    };
    document.addEventListener('visibilitychange', hidden);
    routed();
    show('idle');
    return {
        start: startTapping,
        measureByMic,
        tap,
        clickTimes,
        stop() {
            document.removeEventListener('visibilitychange', hidden);
            document.removeEventListener('keydown', onKey);
            stopTapping();
            letMicGo();
        },
        element: card,
    };
}
