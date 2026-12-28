// The controls of a free tool's settings sheet (js/public/tool-settings.js): one look for one job. Each hears a change, sets
// itself without calling back, and says its state to a screen reader.
import { a4Row, actionsRow, barRow, computerRow, noteRow, rangeBar, selectRow, slider, stepperRow, switchRow, tilesRow } from '/js/public/tool-settings.js';
import { REFERENCE } from '/js/public/tuner-reading.js';
import { assert, test } from './harness.js';

const box = (width = 340) => {
    const el = document.createElement('div');
    el.className = 's-ts';
    el.style.width = `${width}px`;
    document.body.append(el);
    return el;
};

test('tool settings: a bar picks one, and stacks its words when the row is too narrow for them', async () => {
    const el = box();
    const heard = [];
    const row = barRow(el, { label: 'Sound', attr: 'timbre', items: [{ key: 'a', label: 'Pipe' }, { key: 'b', label: 'Soft' }], current: 'a', pick: (k) => heard.push(k), say: 'Bright' });
    el.querySelector('[data-timbre=b]').click();
    assert(heard.join() === 'b' && el.querySelector('[data-timbre=b]').getAttribute('aria-pressed') === 'true', 'a pick');
    row.set('a');
    assert(heard.length === 1 && el.querySelector('[data-timbre=a]').getAttribute('aria-pressed') === 'true', 'set without a call');
    assert(el.querySelector('.s-ts-say').textContent === 'Bright' && row.bar.getAttribute('aria-label') === 'Sound', 'its line and its name');
    row.say('');
    assert(el.querySelector('.s-ts-say').hidden, 'no line, no gap');
    assert(!row.bar.dataset.stacked, 'two short words share a row');
    const long = barRow(el, { label: 'Style', items: ['The first of the long names', 'The second of the long names', 'The third of the long names'].map((label, i) => ({ key: String(i), label })), current: '0' });
    // (This page has no stylesheet, so the bar is laid out by hand; the row then narrows.)
    long.bar.style.cssText += '; display: grid; overflow-x: auto; white-space: nowrap;';
    el.style.width = '300px';
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    assert(long.bar.dataset.stacked === 'one', `three long ones are stacked: ${long.bar.dataset.stacked}`);
    el.remove();
});

test('tool settings: a switch is the whole row, with what goes with it shown only while it is on', () => {
    const el = box();
    const heard = [];
    const row = switchRow(el, { label: 'Speed trainer', hint: 'Off', attr: 'trainer', flip: (on) => heard.push(on) });
    row.body.append(document.createElement('i'));
    row.set(false);
    const button = el.querySelector('[data-trainer]');
    const named = (attr) => document.getElementById(button.getAttribute(attr)).textContent;
    assert(button.getAttribute('role') === 'switch' && button.getAttribute('aria-checked') === 'false' && row.body.hidden, 'off, its body away');
    assert(named('aria-labelledby') === 'Speed trainer' && named('aria-describedby') === 'Off', 'its name and its line');
    button.click();
    assert(heard.join() === 'true' && button.getAttribute('aria-checked') === 'true' && !row.body.hidden, 'on, its body there');
    row.set(false);
    row.say('Adds 5');
    assert(heard.length === 1 && named('aria-describedby') === 'Adds 5', 'set and said without a call');
    el.remove();
});

test('tool settings: tiles pick several, count them, and may refuse the last one', () => {
    const el = box();
    const row = tilesRow(el, { label: 'Intervals', items: [{ key: '3', label: 'Minor 3rd' }, { key: '4', label: 'Major 3rd' }], picked: ['3'], attr: 'interval', count: (n, all) => `${n} of ${all}`, toggle: (key, on) => on || row.grid.querySelectorAll('[aria-checked=true]').length > 1 });
    const tile = (k) => el.querySelector(`[data-interval="${k}"]`);
    assert(row.side.textContent === '1 of 2' && tile(3).getAttribute('role') === 'checkbox', 'counted');
    tile(3).click();
    assert(tile(3).getAttribute('aria-checked') === 'true', 'the last one stays');
    tile(4).click();
    tile(3).click();
    assert(row.side.textContent === '1 of 2' && tile(4).getAttribute('aria-checked') === 'true' && tile(3).getAttribute('aria-checked') === 'false', 'one for another');
    row.set(['3', '4']);
    assert(row.side.textContent === '2 of 2', 'set');
    el.remove();
});

test('tool settings: a slider fills to its knob and says its value in words', () => {
    const el = box();
    const heard = [];
    const s = slider(el, { label: 'Volume', min: 0, max: 200, value: 50, say: (v) => `${v / 2}%`, input: (v) => heard.push(v), done: (v) => heard.push(`done ${v}`) });
    assert(s.range.style.getPropertyValue('--p') === '25%' && s.range.getAttribute('aria-valuetext') === '25%' && el.querySelector('output').textContent === '25%', 'a quarter, filled and said');
    s.range.value = '100';
    s.range.dispatchEvent(new Event('input'));
    s.range.dispatchEvent(new Event('change'));
    assert(heard.join() === '100,done 100' && s.range.style.getPropertyValue('--p') === '50%', 'a move');
    s.set(200);
    assert(heard.length === 2 && s.range.style.getPropertyValue('--p') === '100%', 'set without a call');
    el.remove();
});

test('tool settings: a select, a stepper and a plain line', () => {
    const el = box();
    const heard = [];
    const pick = selectRow(el, { label: 'Instrument', attr: 'instrument', options: [['chromatic', 'Chromatic'], { group: 'Fretted', options: [['guitar', 'Guitar']] }], value: 'guitar', pick: (v) => heard.push(v) });
    assert(pick.select.value === 'guitar' && pick.select.labels[0].textContent.includes('Instrument') && pick.select.querySelector('optgroup').label === 'Fretted', 'named, in groups');
    pick.select.value = 'chromatic';
    pick.select.dispatchEvent(new Event('change'));
    const step = stepperRow(el, { label: 'Every', lower: 'Less', higher: 'More', step: (by) => heard.push(by) });
    step.set('4 bars', { atHigh: true });
    step.stepper.querySelector('[data-step="-1"]').click();
    assert(heard.join() === 'chromatic,-1' && step.stepper.querySelector('[data-step="1"]').disabled && step.stepper.getAttribute('aria-label') === 'Every', 'stepped');
    const note = noteRow(el, 'Kept on this device');
    note.set('<b>Not markup</b>');
    assert(el.lastElementChild.textContent.includes('<b>Not markup</b>'), 'words are words');
    el.remove();
});

test('tool settings: the pitch of A4 is one row in every tool: its name, a hertz at a time, the seven usual pitches', () => {
    const el = box();
    const heard = [];
    const words = { label: 'Tuning of A4', hz: ':hz Hz', lower: 'Lower', higher: 'Higher', own: 'Your own', names: { 440: 'Standard concert pitch', 442: 'Orchestra pitch' } };
    const row = a4Row(el, { words, reference: REFERENCE, pick: (hz) => heard.push(hz) });
    const says = () => el.querySelector('[data-row-hint]').textContent;
    assert(says() === 'Standard concert pitch' && el.querySelectorAll('[data-ref]').length === REFERENCE.presets.length, 'at 440, named');
    el.querySelector('[data-step="1"]').click();
    assert(says() === 'Your own' && el.querySelector('[data-step-value]').textContent === '441 Hz', 'one of your own');
    el.querySelector('[data-ref="442"]').click();
    el.querySelector('[data-ref="442"]').click();
    assert(heard.join() === '441,442' && says() === 'Orchestra pitch' && el.querySelector('[data-ref="442"]').getAttribute('aria-pressed') === 'true', 'a preset, heard once');
    row.set(REFERENCE.low);
    assert(heard.length === 2 && el.querySelector('[data-step="-1"]').disabled, 'the lowest it goes');
    el.remove();
});

test('tool settings: buttons that do something say it was done, a computer\'s keys, and a range on a piano', () => {
    const el = box();
    let pressed = 0;
    const row = actionsRow(el, { buttons: [{ label: 'Copy', icon: 'copy', hook: 'copy', press: () => (pressed += 1) }] });
    el.querySelector('[data-copy]').click();
    row.say('Copied');
    assert(pressed === 1 && row.element.querySelector('[aria-live=polite]').textContent === 'Copied', 'pressed, and said');
    const keys = computerRow(el, { label: 'On a computer', keys: [['Space', 'play'], ['A', 'hear it again']] });
    assert(keys.element.querySelectorAll('kbd').length === 2 && keys.body.textContent.includes('hear it again'), 'two keys');
    const range = rangeBar(el, { from: 36, to: 84 });
    range.set(48, 72);
    const bar = range.element.querySelector('.s-tl-span');
    const [start, width] = ['--start', '--width'].map((n) => parseFloat(bar.style.getPropertyValue(n)));
    // C2 to C6 is 29 white keys: C3 is the eighth, and C5 the twenty-second, its whole key inside the bar.
    assert(Math.abs(start - 700 / 29) < 0.01 && Math.abs(width - 1500 / 29) < 0.01, `C3 to C5: ${start} ${width}`);
    range.set(24, 96);
    assert(bar.style.getPropertyValue('--start') === '0%' && bar.style.getPropertyValue('--width') === '100%', 'past the ends stops at them');
    el.remove();
});
