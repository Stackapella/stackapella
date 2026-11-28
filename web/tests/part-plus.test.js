// The part page's Plus line (js/public/part-plus.js; docs/plus-sales-plan.md, 3, part_page): shown once the part has
// played through, on a device that came on an earlier day, within the app's one-ask rules (ask-ledger.js, plus_high);
// it takes the offer's place under the button, and Not now puts it, and every ask, away, the offer back.
import { readLedger, withSeen } from '/js/ask-ledger.js';
import { ASK, cameBefore, watchPartPlus } from '/js/public/part-plus.js';
import { assert, test } from './harness.js';

const KEYS = ['stackapella.asks', 'stk-first-day'];

/** Runs `body` with this device's ledger and first day as given, put back after. */
async function kept(values, body) {
    const before = KEYS.map((key) => localStorage.getItem(key));
    // The counts it sends go nowhere here (the test server has no /api/counts).
    Object.defineProperty(navigator, 'sendBeacon', { value: () => true, configurable: true });
    try {
        KEYS.forEach((key) => localStorage.removeItem(key));
        for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
        await body();
    } finally {
        delete navigator.sendBeacon;
        KEYS.forEach((key, i) => (before[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, before[i])));
    }
}

/** A stand-in for the part player's lane: its events, sent by the test. */
function fakeLane() {
    const on = {};
    return { on: (name, fn) => ((on[name] ??= []).push(fn), () => {}), emit: (name, detail) => (on[name] ?? []).forEach((fn) => fn(detail)) };
}

/** The take box as the page has it: the button, its offer, and the line (hidden) that takes the offer's place. */
function line() {
    const box = document.createElement('div');
    box.dataset.ppTake = '';
    box.innerHTML = '<a href="#" data-pp-take-go>Take your part with you</a><p data-pp-take-offer>The offer</p><p data-pp-plus hidden>The line <button type="button" data-pp-plus-not>Not now</button></p>';
    return box.querySelector('[data-pp-plus]');
}
const offerOf = (el) => el.closest('[data-pp-take]').querySelector('[data-pp-take-offer]');

/** Plays `from` to `to` seconds of a `duration`-second part in quarter seconds, then ends it (the ledger read after). */
async function play(lane, { from = 0, to = 10, duration = 10 } = {}) {
    lane.emit('state', { playing: true });
    for (let s = from; s <= to; s += 0.25) lane.emit('time', { seconds: s, duration });
    lane.emit('ended');
    await settle();
}

/** The ledger is loaded when it's needed: a turn for that, and for what follows it. */
const settle = async () => {
    await import('/js/ask-ledger.js');
    for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
};

test('part page Plus line: the first day here is kept, and only a later day counts as came before', () => kept({}, async () => {
    assert(!cameBefore(), 'a first visit came before');
    assert(localStorage.getItem('stk-first-day'), 'the first day kept');
    localStorage.setItem('stk-first-day', '2020-01-01');
    assert(cameBefore(), 'an earlier day');
}));

test('part page Plus line: shown once the part has played through, and it takes the day as plus_high', () => kept({}, async () => {
    const lane = fakeLane();
    const el = line();
    watchPartPlus(lane, el, { before: true });
    await play(lane, { to: 5 });
    assert(el.hidden, 'shown after half the part');
    await play(lane);
    assert(!el.hidden, 'not shown after the whole part');
    assert(offerOf(el).hidden, 'the offer still shown beside the line: two rows saying it');
    const ledger = readLedger();
    assert(ledger.today === ASK, `the day's ask is ${ledger.today}`);
}));

test('part page Plus line: a seek to the end, a first visit, or another ask today shows nothing', () => kept({}, async () => {
    let lane = fakeLane();
    let el = line();
    watchPartPlus(lane, el, { before: true });
    await play(lane, { from: 9, to: 10 });
    assert(el.hidden, 'a seek to the end counted as played through');

    lane = fakeLane();
    el = line();
    watchPartPlus(lane, el, { before: false });
    await play(lane);
    assert(el.hidden, 'shown on the first day here');

    localStorage.setItem('stackapella.asks', JSON.stringify(withSeen('install', readLedger())));
    lane = fakeLane();
    el = line();
    watchPartPlus(lane, el, { before: true });
    await play(lane);
    assert(el.hidden, 'shown on a day another ask had');
}));

test('part page Plus line: Not now hides it and puts every ask away', () => kept({}, async () => {
    const lane = fakeLane();
    const el = line();
    watchPartPlus(lane, el, { before: true });
    await play(lane);
    el.querySelector('[data-pp-plus-not]').click();
    await settle();
    assert(el.hidden, 'still shown after Not now');
    assert(!offerOf(el).hidden, 'the offer not back after Not now');
    const ledger = readLedger();
    assert(ledger.nots === 1 && ledger.notAt > 0, 'Not now not kept');
}));
