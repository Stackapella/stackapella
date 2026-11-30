// The free tuner's card (js/public/tools/tuner.js): the mic opened with the right reach for Voice or
// Instrument, "In tune" in words after half a second, a refused mic said in a word, transposition and
// strings, settings kept on the device; and the app's tracker reaching an instrument's low and high notes.
import { mountTuner, stringsOf, tuningsOf, UKULELE_TUNINGS, WARM, WORDS } from '/js/public/tools/tuner.js';
import { pitchName } from '/js/notes.js';
import { WARM as RANGE_WARM } from '/js/public/tools/vocal-range-test.js';
import { assert, test } from './harness.js';

const words = Object.fromEntries(WORDS.map((key) => [key, `[${key}]`]));
Object.assign(words, { cents: '[:cents c]', inKey: '[:key]', hz: '[:hz]', inTuneShare: '[:percent]' });
const STORE = 'stackapella.tools.tuner';

function fakeMic() {
    const mic = { onFrame: null, reach: null };
    mic.open = async ({ onFrame, ...reach }) => {
        mic.onFrame = onFrame;
        mic.reach = reach;
        return { stop: () => (mic.onFrame = null) };
    };
    return mic;
}
const play = (mic, hz, seconds, from) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) mic.onFrame?.({ at: from + i / 60, hz, loudness: -25, clarity: 0.95 });
};
const tick = () => new Promise((r) => setTimeout(r, 0));

function mount(options = {}) {
    const el = document.createElement('div');
    document.body.append(el);
    const mic = fakeMic();
    const tuner = mountTuner(el, { words, open: mic.open, ...options });
    return { el, mic, tuner, card: el.querySelector('[data-tool=tuner]'), text: (sel) => el.querySelector(sel).textContent };
}

test('tuner card: Voice listens to a voice\'s reach, and 8 cents sharp is in tune after half a second', async () => {
    localStorage.removeItem(STORE);
    const { el, mic, tuner, card, text } = mount();
    el.querySelector('[data-start]').click();
    await tick();
    assert(mic.reach.maxHz === 1100 && mic.reach.minHz === 60 && mic.reach.window === 2048, `a voice: ${JSON.stringify(mic.reach)}`);
    assert(text('[data-status-text]') === '[listening]', text('[data-status-text]'));
    play(mic, 440 * 2 ** (8 / 1200), 0.3, 0);
    assert(card.dataset.state === 'settling' && text('[data-name]') === 'A' && text('[data-octave]') === '4', `settling: ${card.dataset.state}`);
    play(mic, 440 * 2 ** (8 / 1200), 0.4, 0.3);
    assert(card.dataset.state === 'in-tune' && text('[data-status-text]') === '[inTune]', `in tune: ${card.dataset.state}`);
    assert(text('[data-cents]') === '[+8 c]', text('[data-cents]'));
    tuner.stop();
    assert(card.dataset.state === 'paused' && text('[data-status-text]') === '[paused]' && mic.onFrame === null, 'stopped: paused, the mic let go');
    el.remove();
});

test('tuner card: Instrument reaches a five-string bass\'s B0 and a flute\'s top, and a refused mic says why', async () => {
    localStorage.removeItem(STORE);
    const { el, mic } = mount();
    el.querySelector('[data-segment=instrument]').click();
    el.querySelector('[data-start]').click();
    await tick();
    assert(mic.reach.minHz < 31 && mic.reach.maxHz === 1500 && mic.reach.window === 4096, `an instrument: ${JSON.stringify(mic.reach)}`);
    el.remove();
    let reason = null;
    const refused = mount({ open: async () => { throw Object.assign(new Error('denied'), { reason: 'denied' }); }, onError: (r) => (reason = r) });
    refused.el.querySelector('[data-start]').click();
    await tick();
    assert(reason === 'denied' && refused.text('[data-status-text]') === '[noMic]', `refused: ${reason}`);
    refused.el.remove();
    localStorage.removeItem(STORE);
});

test('tuner card: a B♭ instrument reads concert A as B, a guitar\'s strings follow its tuning, and the settings stay', async () => {
    localStorage.removeItem(STORE);
    const first = mount();
    first.el.querySelector('[data-key="B♭"]').click();
    first.el.querySelector('[data-start]').click();
    await tick();
    play(first.mic, 440, 0.5, 0);
    assert(first.text('[data-name]') + first.text('[data-octave]') === 'B4', `B♭ trumpet: ${first.text('[data-name]')}`);
    assert(first.text('[data-ui=tuner-summary]').includes('[B♭]'), 'the summary says so');
    const select = first.el.querySelector('[data-instrument]');
    select.value = 'bass5';
    select.dispatchEvent(new Event('change'));
    assert(first.el.querySelectorAll('[data-string]').length === 5 && first.el.querySelector('[data-segment=instrument]').getAttribute('aria-pressed') === 'true', 'a bass picks Instrument and shows five strings');
    first.tuner.stop();
    first.el.remove();
    const again = mount();
    assert(again.tuner.settings.transposition === 'B♭' && again.tuner.settings.instrument === 'bass5', 'kept on this device');
    again.el.remove();
    localStorage.removeItem(STORE);
    assert(stringsOf('guitar', 'dropD')[0] === 38 && stringsOf('guitar', 'openG').join() === '38,43,50,55,59,62' && stringsOf('chromatic') === null, 'tunings');
});

test('tuner: a ukulele\'s four tunings, each string the right note and Hz, picked under Tuning like a guitar\'s', async () => {
    // Checked against the usual reference (A4 = 440 Hz, equal temperament), strings in playing order.
    const REFERENCE = {
        standard: [['G4', 392.0], ['C4', 261.63], ['E4', 329.63], ['A4', 440.0]],
        lowG: [['G3', 196.0], ['C4', 261.63], ['E4', 329.63], ['A4', 440.0]],
        ukeD: [['A4', 440.0], ['D4', 293.66], ['F♯4', 369.99], ['B4', 493.88]],
        baritone: [['D3', 146.83], ['G3', 196.0], ['B3', 246.94], ['E4', 329.63]],
    };
    assert(Object.keys(UKULELE_TUNINGS).join() === Object.keys(REFERENCE).join(), 'standard, low G, D and baritone, in that order');
    for (const [key, strings] of Object.entries(REFERENCE)) {
        const got = stringsOf('ukulele', key).map((m) => {
            const { name, octave } = pitchName(m);
            return [`${name}${octave}`, Math.round(440 * 2 ** ((m - 69) / 12) * 100) / 100];
        });
        assert(JSON.stringify(got) === JSON.stringify(strings), `${key}: ${JSON.stringify(got)}`);
    }
    assert(stringsOf('ukulele', 'dropD').join() === UKULELE_TUNINGS.standard.join(), 'a guitar\'s tuning on a ukulele means its standard');
    assert(tuningsOf('violin') === null && tuningsOf('ukulele') === UKULELE_TUNINGS, 'only a guitar and a ukulele have a choice');

    localStorage.removeItem(STORE);
    const { el, tuner } = mount();
    const instrument = el.querySelector('[data-instrument]');
    instrument.value = 'ukulele';
    instrument.dispatchEvent(new Event('change'));
    const picker = el.querySelector('[data-tuning]');
    assert(!el.querySelector('[data-tuning-field]').hidden && [...picker.options].map((o) => o.value).join() === 'standard,lowG,ukeD,baritone', 'the ukulele\'s own tunings');
    assert(el.querySelector('[data-tuning-quick-name]').textContent === '[ukulele]', 'the first screen names the ukulele beside its tuning');
    picker.value = 'lowG';
    picker.dispatchEvent(new Event('change'));
    assert(el.querySelector('[data-string]').dataset.string === '55' && el.querySelector('[data-tuning-quick]').value === 'lowG', 'low G: the G string a G3, and the first screen follows');
    instrument.value = 'guitar';
    instrument.dispatchEvent(new Event('change'));
    assert([...picker.options].map((o) => o.value).includes('dropD') && el.querySelectorAll('[data-string]').length === 6, 'back on a guitar, its own tunings');
    instrument.value = 'violin';
    instrument.dispatchEvent(new Event('change'));
    assert(el.querySelector('[data-tuning-field]').hidden && el.querySelector('[data-tuning-quick-field]').hidden, 'a violin has no tuning picker');
    tuner.stop();
    el.remove();
    localStorage.removeItem(STORE);
});

test('tuner: the app\'s tracker reads an instrument\'s high note, a bass\'s E1 and B0 with the longer window', async () => {
    const { trackFrame } = await import('/js/pitchtrack.js');
    const rate = 48000;
    const tone = (hz, length = 2048) => Float32Array.from({ length }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / rate) + 0.15 * Math.sin((4 * Math.PI * hz * i) / rate) + 0.1 * Math.sin((6 * Math.PI * hz * i) / rate));
    const high = trackFrame(tone(1400), rate, { minClarity: 0.6, maxHz: 1500 });
    assert(Math.abs(high.hz - 1400) < 8, `1400 Hz with an instrument's reach: ${high.hz}`);
    const voiceOnly = trackFrame(tone(1400), rate, { minClarity: 0.6 });
    assert(Math.abs(voiceOnly.hz - 1400) > 8, `a voice's reach stops below it: ${voiceOnly.hz}`);
    const reach = { minClarity: 0.6, maxHz: 1500, minHz: 28, windowSeconds: 4096 / rate };
    const e1 = trackFrame(tone(41.2, 4096), rate, reach);
    assert(Math.abs(e1.hz - 41.2) < 0.5, `a bass's E1: ${e1.hz}`);
    const b0 = trackFrame(tone(30.87, 4096), rate, reach);
    assert(Math.abs(b0.hz - 30.87) < 0.5, `a five-string's B0: ${b0.hz}`);
    // A phone mic loses the fundamental: the harmonics alone still read E1, not E2.
    const thin = Float32Array.from({ length: 4096 }, (_, i) => 0.25 * Math.sin((4 * Math.PI * 41.2 * i) / rate) + 0.2 * Math.sin((6 * Math.PI * 41.2 * i) / rate) + 0.1 * Math.sin((8 * Math.PI * 41.2 * i) / rate));
    const missing = trackFrame(thin, rate, reach);
    assert(Math.abs(missing.hz - 41.2) < 0.5, `E1 without its fundamental: ${missing.hz}`);
});

test('tuner and range test: the pitch tracker\'s files are kept offline before a first Listen or Start (WARM)', () => {
    for (const list of [WARM, RANGE_WARM]) {
        assert(['/js/public/listen-worker.js', '/js/pitchtrack.js', '/js/listen.js', '/js/dsp.js'].every((path) => list.includes(path)), JSON.stringify(list));
    }
});
