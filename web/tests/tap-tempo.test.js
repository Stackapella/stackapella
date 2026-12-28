// The tap tempo tool (js/public/tools/tap-tempo.js) on the metronome's own reading (metronome-beats.js
// tap() and tapReading()): taps half a second apart read 120, Allegro, steady; one fumbled tap doesn't
// move it; Half, Double, half a beat and a bar's beats; a 2-second pause starts again; the handoff to the metronome.
import { tap, tapReading, tapTempo } from '/js/public/metronome-beats.js';
import { mountTapTempo, WORDS } from '/js/public/tools/tap-tempo.js';
import { assert, test } from './harness.js';

const words = { ...Object.fromEntries(WORDS.map((k) => [k, `[${k}]`])), taps: ':n taps', aBarOf: 'a bar of :n', perBeat: ':beat ms a beat, :eighth an eighth' };

test('tap tempo: the reading is the median gap, so one fumbled tap doesn\'t move it, and says how steady', () => {
    const steady = tapReading([0, 0.5, 1, 1.5, 2, 2.5]);
    assert(Math.round(steady.bpm) === 120 && steady.steadiness === 'steady' && steady.count === 6, JSON.stringify(steady));
    const fumbled = tapReading([0, 0.5, 1, 1.38, 2, 2.5, 3]);
    assert(Math.round(fumbled.bpm) === 120, `one fumble: ${fumbled.bpm}`);
    const loose = tapReading([0, 0.42, 1, 1.58, 2, 2.45]);
    assert(loose.steadiness !== 'steady', loose.steadiness);
    assert(tapReading([0, 0.5]) === null, 'not under 3 taps');
    let state = tapTempo();
    for (let i = 0; i < 40; i++) state = tap(state, i * 0.5, { keep: 32 }).state;
    assert(state.taps.length === 32, 'keeps 32 for the tool');
    let quick = tapTempo();
    for (let i = 0; i < 40; i++) quick = tap(quick, i * 0.5).state;
    assert(quick.taps.length === 6, 'the metronome keeps its six');
});

test('tap tempo: the tool reads 120 Allegro, halves, doubles, counts bars, and hands the tempo to the metronome', () => {
    try {
        localStorage.removeItem('stackapella.tools.tap-tempo');
    } catch (error) {
        console.warn('storage', error);
    }
    const el = document.createElement('div');
    document.body.append(el);
    let went = null;
    const tool = mountTapTempo(el, { words, metronome: '/tools/metronome', go: (url) => (went = url) });
    const card = el.querySelector('[data-ui=tool]');
    const bpm = () => card.querySelector('[data-bpm]').textContent;
    const pill = () => card.querySelector('[data-ui=tool-status]').textContent;
    const time = (key) => card.querySelector(`[data-segment=${key}]`);
    const copy = card.querySelector('[data-copy]');
    assert(card.querySelector('[data-ui=tool-primary]').disabled && time('twice').disabled && copy.disabled, 'nothing to hand over yet');
    assert(copy.closest('[data-ui=tool-setting]').textContent.includes('[copyFirst]'), 'and Copy says why it is off');
    for (let i = 0; i < 8; i++) tool.tap(100 + i * 0.5);
    assert(bpm() === '120', bpm());
    assert(pill().includes('Allegro') && pill().includes('[steady]'), pill());
    assert(card.querySelector('[data-ui=tool-status]').dataset.tone === 'good', 'steady is good');
    assert(card.querySelector('[data-taps]').textContent === '8 taps' && card.querySelectorAll('[data-marks] [data-on]').length === 8, card.querySelector('[data-taps]').textContent);
    card.querySelector('[data-ui=tool-primary]').click();
    assert(went === '/tools/metronome?bpm=120', `the handoff: ${went}`);
    time('half').click();
    assert(bpm() === '60' && time('half').getAttribute('aria-pressed') === 'true', 'half');
    time('twice').click();
    assert(bpm() === '240', 'double');
    time('asTapped').click();
    const perTap = card.querySelector('[data-per-tap]');
    perTap.value = '4';
    perTap.dispatchEvent(new Event('change'));
    assert(bpm() === '480', bpm());
    perTap.value = '0.5';
    perTap.dispatchEvent(new Event('change'));
    assert(bpm() === '60', 'each tap half a beat');
    perTap.value = '1';
    perTap.dispatchEvent(new Event('change'));
    card.querySelector('[data-decimal]').click();
    assert(bpm() === '120.0', 'a decimal');
    assert(copy.closest('[data-ui=tool-setting]').textContent.includes('500 ms a beat, 250 an eighth'), copy.closest('[data-ui=tool-setting]').textContent);
    // A pause of more than 2 seconds: the next tap starts a new count, at the time as tapped.
    time('twice').click();
    tool.tap(110);
    assert(bpm() === '' && card.dataset.reading === 'false' && card.querySelector('[data-taps]').textContent === '1 taps', 'started again');
    assert(time('asTapped').getAttribute('aria-pressed') === 'true', 'back to as tapped');
    assert(JSON.parse(localStorage.getItem('stackapella.tools.tap-tempo')).settings.decimal === true, 'the decimal remembered');
    tool.stop();
    localStorage.removeItem('stackapella.tools.tap-tempo');
    el.remove();
});
