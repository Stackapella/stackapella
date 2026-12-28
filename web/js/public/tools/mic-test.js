// The mic test, /tools/mic-test (docs/tools-plan.md, batch 3; the review in
// docs/tools/competitors-tap-tempo-mic-test-pitch-memory.md, section 2), on the tools' one layout
// (js/public/tool-layout.js). It answers a singer's three questions in order: is the mic allowed (and if
// not, the two steps for this browser on this system), is it the right mic at a good level, and how do I
// sound? The hero says it big (check your mic; then the level in a word, and what to do), over a level meter in three named
// zones with a peak that holds; the readout is the mic's name, a picker when there's more than one (js/public/mic-pick.js);
// the label says the note we hear (proof the pitch tools will work); the panel is the three steps, ticked off as they
// happen, then the take: play it back, heard as Stackapella hears it (no call cleanup). The bar is the next step: Test my
// mic, Record 5 s, Play my take. Settings: what the browser does to the sound (nothing: said by the mic itself once it's on),
// the details (sample rate, channels, the room's noise) and turning the mic off.
//
// A thin wrapper: the mic and the app's pitch tracker come from live-mic.js, the level maths from the
// app's own mic check (js/mic-level.js), what to say from mic-check-reading.js, playback from tones.js, the take's length on the audio clock from demo-player.js when().
// The mic opens only on a tap. The take is recorded only on Record, kept in this page's memory, replaced
// by the next, and never sent or saved. The words come from the page (:name, :n and :note are filled in
// here), set as text, never markup.
//
//   import { mountMicTest, WORDS } from '/js/public/tools/mic-test.js';
//   const test = mountMicTest(el, { words, next: [{ label, href }] });
//
// The handle: start(), record(), play(), stop() and element. `open` stands in for the mic in tests: a
// function like listen() that hands back onFrame and returns { stop, stream, deviceId, use }.

import { when } from '../demo-player.js';
import { listen, TRACKER_FILES } from '../live-mic.js';
import { onPicked, preferredMic, savedMic, showPicker } from '../mic-pick.js';
import { sound } from '../tones.js';
import { iconSvg, sheetRow, toolLayout } from '../tool-layout.js';
import { actionsRow, noteRow } from '../tool-settings.js';
import { audio } from '../voices.js';
import { meterLevel, stepVoice, voiceWatch, VOICE_DBFS } from '../../mic-level.js';
import { pitchName } from '../../notes.js';
import { browserOf, CLIP_PEAK, clipWord, fixesToShow, GOOD_DBFS, headsetLike, levelWord, LOUD_DBFS, problemOf, roomWord } from './mic-check-reading.js';

/** The files the tool loads only when the mic opens: its page keeps them, so it works offline before a first Start. */
export const WARM = TRACKER_FILES;

/** The words a page passes, each translated. The fix steps a page has for blocked mics are optional. */
export const WORDS = [
    'start', 'asking', 'record', 'recording', 'play', 'stopPlaying', 'recordAgain', 'settings', 'settingsTitle', 'done',
    'idleHint', 'howItWorks', 'whatToDo', 'step1', 'step2', 'step3', 'done1', 'done2', 'done3', 'zoneLow', 'zoneGood', 'zoneLoud', 'privacy',
    'listening', 'listeningHint', 'good', 'goodHint', 'soft', 'softHint', 'loud', 'loudHint', 'clip', 'clipHint', 'quiet', 'quietHint', 'flat', 'flatHint',
    'weHear', 'micLabel', 'yourTake', 'recordingHint', 'noRecorder', 'noPlayback', 'headset', 'nextLabel',
    'denied', 'deniedHint', 'busy', 'busyHint', 'noMic', 'noMicHint', 'unsupported', 'unsupportedHint', 'fixTitle',
    'details', 'sampleRate', 'hz', 'channels', 'raw', 'rawHint', 'echo', 'noise', 'gain', 'on', 'off', 'room', 'roomQuiet', 'roomSome', 'roomNoisy', 'micOff', 'micIsOff', 'kept',
];
/** The fix steps a page may pass for a blocked mic (mic-check-reading.js fixKeys picks among them). */
export const FIX_WORDS = ['fixIos', 'fixChromeAndroid', 'fixSamsungAndroid', 'fixFirefoxAndroid', 'fixChrome', 'fixEdge', 'fixFirefox', 'fixSafari', 'fixMac', 'fixWindows', 'fixOther'];

export const TAKE_SECONDS = 5;
const SEGMENTS = 24; // the meter's bars
const PEAK_HOLD = 1.5; // seconds the peak bar stays lit
const VERDICT_WINDOW = 0.4; // the level said in words is the loudest of this last stretch, so it doesn't flicker
const NOTE_FRESH = 0.5; // a note heard this recently is still shown
const TONES = { good: 'good', soft: 'muted', listening: 'muted', loud: 'warn', clip: 'warn', quiet: 'warn', flat: 'warn' };
const PROBLEM_WORDS = { denied: 'denied', busy: 'busy', 'no-mic': 'noMic', unsupported: 'unsupported' };
const CEIL = 0; // the meter reads to full scale, so too loud has room at the top
const LOUD_LINE = meterLevel(LOUD_DBFS, CEIL);
const VOICE_LINE = meterLevel(VOICE_DBFS, CEIL);
const GOOD_LINE = meterLevel(GOOD_DBFS, CEIL);
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));

const HERO = `
<div class="s-mic">
  <div class="s-mic-says" role="status" data-says><p class="s-lat-title" data-says-title></p><p class="s-lat-sub empty:hidden" data-says-hint></p></div>
  <div class="s-mic-meter" aria-hidden="true" data-ui="mic-meter">
    <div class="s-mic-bars" data-segments></div>
    <div class="s-mic-zones" style="grid-template-columns:${GOOD_LINE}fr ${LOUD_LINE - GOOD_LINE}fr ${1 - LOUD_LINE}fr"><span data-w="zoneLow"></span><span data-w="zoneGood"></span><span data-w="zoneLoud"></span></div>
  </div>
</div>`;

const READOUT = `
<div class="s-mic-name" data-ui="mic-name" data-mic-row hidden>
  <span data-w="micLabel"></span>
  <b class="min-w-0 truncate" data-mic-name></b>
  <label class="min-w-0" hidden data-picker-label><span class="sr-only" data-w="micLabel"></span><select class="s-tl-pick" data-ui="mic-picker" data-picker></select></label>
</div>`;

const PANEL = `
<div class="s-mic-panel">
  <div data-intro>
    <ol class="s-mic-steps" data-steps><li><span></span></li><li><span></span></li><li><span></span></li></ol>
    <p class="text-warn" data-headset hidden data-w="headset"></p>
    <p class="s-ts-locked text-muted" data-privacy>${iconSvg('lock', 18)}<span data-w="privacy"></span></p>
  </div>
  <div data-ui="mic-fix" data-problem hidden>
    <p data-problem-hint></p>
    <div data-fixes hidden><p class="font-bold" data-w="fixTitle"></p><ul data-fix-list></ul></div>
  </div>
  <div class="s-mic-take" data-take hidden>
    <p class="text-muted" data-take-hint></p>
    <div class="s-mic-progress" data-progress hidden><i data-progress-fill></i></div>
    <div class="s-mic-wave" data-wave-box hidden><canvas data-ui="take-wave" data-wave></canvas></div>
    <div data-take-actions hidden><button type="button" class="btn-secondary s-ts-action" data-ui="record-again" data-record-again>${iconSvg('mic', 18)}<span data-w="recordAgain"></span></button></div>
  </div>
  <p class="text-muted" data-next hidden><span data-w="nextLabel"></span> <span data-next-links></span></p>
</div>`;

/** What a browser may do to a voice before we hear it: the track's own setting, and its word. */
const CLEANUPS = [['echoCancellation', 'echo'], ['noiseSuppression', 'noise'], ['autoGainControl', 'gain']];

export function mountMicTest(root, { words = {}, next = [], open = listen, env = browserOf() } = {}) {
    const w = (key) => words[key] ?? '';
    const ui = toolLayout(root, { more: w('settings'), done: w('done'), title: w('settingsTitle') });
    ui.hero.innerHTML = HERO;
    ui.readout.innerHTML = READOUT;
    ui.panel.innerHTML = PANEL;
    // Settings. The mic chosen is kept by mic-pick.js, one choice for every listening tool and course page on this device, so there's
    // nothing to Reset.
    const raw = sheetRow(ui.sheet, { label: w('raw'), hint: w('rawHint') });
    raw.body.innerHTML = '<dl class="s-mic-facts" data-cleanups></dl>';
    const details = sheetRow(ui.sheet, { label: w('details') });
    details.body.innerHTML = '<dl class="s-mic-details" translate="no" data-details></dl>';
    const off = actionsRow(ui.sheet, { buttons: [{ label: w('micOff'), icon: 'mic', hook: 'micOff', press: () => {
        stop();
        ui.openSheet(false);
    } }] });
    noteRow(ui.sheet, w('kept'), { lock: true });
    const card = ui.element;
    card.dataset.tool = 'mic-test';
    const $ = (selector) => card.querySelector(selector);
    const text = (selector, value) => ($(selector).textContent = value ?? '');
    for (const el of card.querySelectorAll('[data-w]')) el.textContent = w(el.dataset.w);
    const segments = Array.from({ length: SEGMENTS }, (_, i) => {
        const bar = document.createElement('span');
        bar.dataset.ui = 'mic-segment';
        bar.dataset.zone = zoneOf((i + 0.5) / SEGMENTS);
        // The bars rise toward the loud end, like a meter's.
        bar.style.height = `${32 + (68 * i) / (SEGMENTS - 1)}%`;
        return bar;
    });
    $('[data-segments]').append(...segments);
    $('[data-next-links]').append(...next.flatMap(({ label, href }, i) => {
        const a = Object.assign(document.createElement('a'), { href, textContent: label, className: 's-mic-link' });
        return i ? [document.createTextNode(' · '), a] : [a];
    }));

    let phase = 'idle'; // idle, asking, listening, recording, recorded, playing, problem
    let mic = null;
    let watch = voiceWatch();
    let lastAt = null;
    let recent = []; // { at, db } over the verdict window
    let peak = { level: 0, at: -Infinity };
    let lit = '';
    let note = null; // { name, at }
    let noise = []; // the room's level between phrases
    let clipAt = -Infinity; // the last moment a sample hit full scale
    let verdict = 'listening';
    let recorder = null;
    let take = null; // Float32Array, the last take
    let unplayable = false; // the last take couldn't be read back
    let wasGood = false; // a good level heard since the mic opened
    let playing = null;
    let permission = null; // the permission status watched while blocked
    let playhead = 0;

    function zoneOf(position) {
        // The zones say what the word says: quiet under the voice line, a little quiet to GOOD_DBFS, good, too loud.
        return position >= LOUD_LINE ? 'loud' : position >= GOOD_LINE ? 'good' : position >= VOICE_LINE ? 'soft' : 'low';
    }

    function drawMeter(level, at) {
        const count = Math.round(level * SEGMENTS);
        if (level >= peak.level || at - peak.at > PEAK_HOLD) peak = { level, at };
        const held = Math.round(peak.level * SEGMENTS) - 1;
        const key = `${count}:${held}`;
        if (key === lit) return;
        lit = key;
        segments.forEach((bar, i) => {
            bar.toggleAttribute('data-on', i < count);
            bar.toggleAttribute('data-held', i === held && i >= count);
        });
    }

    function noteText() {
        return note && lastAt !== null && lastAt - note.at <= NOTE_FRESH ? note.name : '–';
    }

    /** What the hero, label and primary say, from the phase and the level. */
    function render() {
        card.dataset.phase = phase;
        card.dataset.level = mic ? verdict : '';
        const live = ['listening', 'recording', 'recorded', 'playing'].includes(phase);
        const steps = phase === 'idle' || phase === 'asking' || phase === 'listening';
        $('[data-intro]').hidden = !steps;
        $('[data-privacy]').hidden = phase === 'listening' && watch.voiced >= 0.4 && next.length > 0;
        // The three steps, ticked off as they happen.
        const ticked = [Boolean(mic), Boolean(mic) && wasGood, false];
        [...$('[data-steps]').children].forEach((step, i) => {
            step.firstElementChild.textContent = w(`${mic ? 'done' : 'step'}${i + 1}`);
            step.toggleAttribute('data-ticked', ticked[i]);
            step.toggleAttribute('data-now', Boolean(mic) && !ticked[i] && ticked.slice(0, i).every(Boolean));
        });
        $('[data-problem]').hidden = phase !== 'problem';
        $('[data-take]').hidden = !live || steps;
        $('[data-mic-row]').hidden = !live;
        $('[data-progress]').hidden = phase !== 'recording';
        $('[data-wave-box]').hidden = !take || phase === 'recording';
        $('[data-take-actions]').hidden = !take || phase === 'recording';
        $('[data-next]').hidden = !next.length || !live || watch.voiced < 0.4;
        text('[data-take-hint]', phase === 'recording' ? w('recordingHint') : unplayable ? w('noPlayback') : w('yourTake'));
        off.buttons[0].disabled = !mic;
        off.say(mic ? '' : w('micIsOff'));
        details.element.hidden = !mic;
        if (!mic) cleanups({});
        const noTake = typeof MediaRecorder === 'undefined';
        if (phase === 'idle') says(w('idleHint'), '');
        else if (phase === 'asking') says(w('asking'), '');
        else if (live) says(w(verdict), noTake ? w('noRecorder') : w(`${verdict}Hint`), TONES[verdict]);
        ui.setLabel(live ? w('weHear') : phase === 'problem' ? w('whatToDo') : w('howItWorks'), live ? noteText() : '');
        const left = recorder ? Math.max(1, Math.ceil(TAKE_SECONDS - (audio().currentTime - recorder.began))) : TAKE_SECONDS;
        const primary = {
            idle: { label: w('start'), icon: 'mic' }, problem: { label: w('start'), icon: 'mic' }, asking: { label: w('asking'), active: true },
            listening: { label: w('record'), icon: 'mic' }, recording: { label: fill(w('recording'), { n: left }), active: true },
            recorded: take ? { label: w('play') } : { label: w('record'), icon: 'mic' }, playing: { label: w('stopPlaying'), active: true },
        }[phase];
        ui.setPrimary(primary);
        ui.primary.disabled = phase === 'asking' || (phase === 'listening' && typeof MediaRecorder === 'undefined');
    }

    /** The hero's words: big, with what to do under them. */
    function says(title, hint, tone = 'muted') {
        if ($('[data-says-title]').textContent !== title) text('[data-says-title]', title);
        if ($('[data-says-hint]').textContent !== hint) text('[data-says-hint]', hint);
        $('[data-says]').dataset.tone = tone;
    }

    /** What the browser does to the sound, from the open mic's own settings (we ask for none of it). */
    function cleanups(settings) {
        $('[data-cleanups]').replaceChildren(...CLEANUPS.map(([key, word]) => {
            const fact = document.createElement('div');
            fact.append(Object.assign(document.createElement('dt'), { textContent: w(word) }), Object.assign(document.createElement('dd'), { textContent: settings[key] ? w('on') : w('off') }));
            return fact;
        }));
    }

    function feed(frame) {
        if (!mic) return;
        const db = frame.loudness;
        const dt = lastAt === null ? 0 : Math.max(0, Math.min(0.25, frame.at - lastAt));
        lastAt = frame.at;
        watch = stepVoice(watch, db, dt);
        recent.push({ at: frame.at, db });
        while (recent.length && frame.at - recent[0].at > VERDICT_WINDOW) recent.shift();
        const loudest = Math.max(...recent.map((r) => (Number.isFinite(r.db) ? r.db : -Infinity)));
        verdict = levelWord(watch, loudest);
        if (frame.peak >= CLIP_PEAK) clipAt = frame.at;
        verdict = clipWord(verdict, frame.at, clipAt);
        if (verdict === 'good') wasGood = true;
        if (frame.clear && frame.midi !== null) {
            const { name, octave } = pitchName(frame.midi);
            note = { name: `${name}${octave}`, at: frame.at };
        }
        if (Number.isFinite(db) && db < VOICE_DBFS) {
            noise.push(db);
            if (noise.length > 600) noise.shift();
        }
        drawMeter(meterLevel(db, CEIL), frame.at);
        if (recorder) $('[data-progress-fill]').style.transform = `scaleX(${Math.min(1, (audio().currentTime - recorder.began) / TAKE_SECONDS)})`;
        render();
    }

    async function start() {
        if (mic || phase === 'asking') return;
        phase = 'asking';
        render();
        try {
            const opened = await open({ onFrame: feed, deviceId: savedMic() });
            if (phase !== 'asking') {
                opened.stop(); // turned off while the mic was being asked for
                return;
            }
            mic = opened;
            // Nothing chosen on this site yet: the mic chosen last here or in the app, by name.
            const named = await preferredMic(mic.deviceId()).catch((error) => { console.warn('The mics could not be listed', error); return null; });
            if (named) await mic.use(named).catch((error) => console.warn('The remembered mic could not be opened', error));
            watchPermission(false);
            watch = voiceWatch();
            noise = [];
            clipAt = -Infinity;
            wasGood = false;
            phase = 'listening';
            await showMic();
        } catch (error) {
            mic = null;
            problem(problemOf(error));
        }
        render();
    }

    /** The mic's name, and the picker when there's more than one; the details in Settings. */
    async function showMic() {
        const track = mic?.stream?.()?.getAudioTracks?.()[0];
        const label = track?.label ?? '';
        text('[data-mic-name]', label);
        await showPicker($('[data-picker]'), mic.deviceId()).catch((error) => console.warn('The mic picker could not be filled', error));
        $('[data-mic-name]').hidden = !$('[data-picker-label]').hidden;
        $('[data-headset]').hidden = !headsetLike(label);
        const settings = track?.getSettings?.() ?? {};
        cleanups(settings);
        const rows = [
            [w('micLabel'), label || '–'],
            [w('sampleRate'), fill(w('hz'), { n: settings.sampleRate ?? audio().sampleRate })],
            [w('channels'), String(settings.channelCount ?? 1)],
        ];
        $('[data-details]').replaceChildren(...rows.flatMap(([k, v]) => [Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })]));
        showRoom();
    }

    function showRoom() {
        const sorted = [...noise].sort((a, b) => a - b);
        const median = sorted.length > 30 ? sorted[sorted.length >> 1] : null;
        const room = roomWord(median);
        const list = $('[data-details]');
        list.querySelector('[data-room]')?.remove();
        list.querySelector('[data-room-value]')?.remove();
        if (!room) return;
        list.append(
            Object.assign(document.createElement('dt'), { textContent: w('room') }),
            Object.assign(document.createElement('dd'), { textContent: `${w({ quiet: 'roomQuiet', some: 'roomSome', noisy: 'roomNoisy' }[room])} (${Math.round(median)} dBFS)` }),
        );
        list.lastElementChild.dataset.roomValue = '';
        list.lastElementChild.previousElementSibling.dataset.room = '';
    }

    function problem(reason) {
        phase = 'problem';
        const key = PROBLEM_WORDS[reason] ?? 'unsupported';
        card.dataset.problem = reason;
        text('[data-problem-hint]', w(`${key}Hint`));
        const fixes = reason === 'denied' ? fixesToShow(env, (k) => !!words[k]) : [];
        $('[data-fix-list]').replaceChildren(...fixes.map((k) => Object.assign(document.createElement('li'), { textContent: words[k] })));
        $('[data-fixes]').hidden = !fixes.length;
        says(w(key), '', 'warn');
        if (reason === 'denied') watchPermission(true);
    }

    // Blocked: when the visitor allows the mic (in the address bar or the system's settings) and comes
    // back, the test starts again by itself.
    function watchPermission(on) {
        if (permission) permission.onchange = null;
        permission = null;
        if (!on || !navigator.permissions?.query) return;
        navigator.permissions.query({ name: 'microphone' }).then((status) => {
            if (phase !== 'problem') return;
            permission = status;
            status.onchange = () => status.state === 'granted' && phase === 'problem' && start();
        }).catch((error) => console.warn('The mic permission cannot be watched here', error));
    }

    /** Record 5 seconds of the open mic, as Stackapella hears it, into this page's memory only. */
    async function record() {
        if (!mic || recorder || typeof MediaRecorder === 'undefined') return;
        stopPlaying();
        const c = audio();
        const rec = new MediaRecorder(mic.stream());
        const chunks = [];
        rec.ondataavailable = (event) => event.data.size && chunks.push(event.data);
        const stopped = new Promise((resolve) => { rec.onstop = resolve; });
        rec.start();
        recorder = { rec, began: c.currentTime };
        // The take ends on the audio clock, 5 seconds on (or sooner, on a tap).
        when(c.currentTime + TAKE_SECONDS).then(() => recorder?.rec === rec && rec.state !== 'inactive' && rec.stop());
        phase = 'recording';
        render();
        await stopped;
        recorder = null;
        try {
            const blob = new Blob(chunks, { type: rec.mimeType });
            const decoded = await c.decodeAudioData(await blob.arrayBuffer());
            take = decoded.getChannelData(0).slice();
            unplayable = false;
            phase = mic ? 'recorded' : 'idle';
        } catch (error) {
            console.warn('The take could not be played back', error);
            take = null;
            unplayable = true;
            phase = mic ? 'recorded' : 'idle';
        }
        render();
        drawWave(0); // once its box shows
    }

    function stopRecording() {
        if (recorder?.rec.state === 'recording') recorder.rec.stop();
    }

    function token(name, fallback) {
        return getComputedStyle(card).getPropertyValue(name).trim() || fallback;
    }

    /** The take's waveform, played up to `at` (0 to 1) in the primary colour. */
    function drawWave(at) {
        const canvas = $('[data-wave]');
        if (!take || canvas.closest('[hidden]')) return;
        const ratio = window.devicePixelRatio || 1;
        const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
        const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
        const g = canvas.getContext('2d');
        g.clearRect(0, 0, width, height);
        const bar = 3 * ratio;
        const columns = Math.floor(width / bar);
        const per = Math.max(1, Math.floor(take.length / columns));
        let top = 0.001;
        const peaks = Array.from({ length: columns }, (_, i) => {
            let p = 0;
            for (let j = i * per; j < Math.min(take.length, (i + 1) * per); j++) p = Math.max(p, Math.abs(take[j]));
            top = Math.max(top, p);
            return p;
        });
        const played = token('--tl-ring', '#3a2b28');
        const rest = token('--color-muted', '#888');
        peaks.forEach((p, i) => {
            const h = Math.max(ratio * 2, (p / top) * height * 0.9);
            g.fillStyle = i / columns <= at ? played : rest;
            g.fillRect(i * bar, (height - h) / 2, bar - ratio, h);
        });
    }

    function play() {
        if (!take) return;
        stopPlaying();
        const c = audio();
        const began = c.currentTime;
        playing = sound(take);
        phase = 'playing';
        render();
        const tick = () => {
            if (!playing) return;
            drawWave((c.currentTime - began) / (take.length / c.sampleRate));
            playhead = requestAnimationFrame(tick);
        };
        tick();
        const mine = playing;
        mine.ended.then(() => {
            if (playing !== mine) return;
            playing = null;
            cancelAnimationFrame(playhead);
            drawWave(0);
            if (phase === 'playing') phase = 'recorded';
            render();
        });
    }

    function stopPlaying() {
        if (!playing) return;
        const was = playing;
        playing = null;
        cancelAnimationFrame(playhead);
        was.stop();
        drawWave(0);
        if (phase === 'playing') phase = 'recorded';
    }

    /** Lets the mic go (the take stays until the page closes, to play again). */
    function stop() {
        stopRecording();
        stopPlaying();
        watchPermission(false);
        mic?.stop();
        mic = null;
        lastAt = null;
        peak = { level: 0, at: -Infinity };
        lit = '';
        drawMeter(0, 0);
        phase = 'idle';
        render();
    }

    ui.onPrimary(() => {
        if (phase === 'idle' || phase === 'problem') start();
        else if (phase === 'listening') record();
        else if (phase === 'recording') stopRecording();
        else if (phase === 'recorded') take ? play() : record();
        else if (phase === 'playing') {
            stopPlaying();
            render();
        }
    });
    $('[data-record-again]').addEventListener('click', () => record());
    ui.more.addEventListener('click', showRoom);
    onPicked($('[data-picker]'), (id) => {
        stopRecording();
        mic?.use(id).then(() => {
            watch = voiceWatch();
            noise = [];
            clipAt = -Infinity;
            return showMic();
        }).catch((error) => console.warn('That mic could not be opened', error));
    });
    drawMeter(0, 0);
    render();
    return { start, record, play, stop, element: card };
}
