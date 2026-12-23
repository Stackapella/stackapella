// Fly the Song once a part has played through (js/public/part-fly.js; docs/kite-game-plan.md, "The way in"): the painting takes
// the notes' place only after the part was really heard to its end, never over the Plus line, and the notes are a press away.
import { partFly } from '/js/public/part-fly.js';
import { assert, test } from './harness.js';

const FLY = { title: "That's the alto. Now fly it.", line: 'Sing it <b>', go: 'Fly the alto', back: 'Back to the notes', url: '/fly-the-song?song=amazing-grace&part=alto&ref=part-fly-end' };

/** A stand-in for the part player's lane: its events and its mode, sent by the test. */
function fakeLane(mode = 'part') {
    const on = {};
    return { set: (to) => { mode = to; }, mode: () => mode, playing: () => false, on: (name, fn) => ((on[name] ??= []).push(fn), () => {}), emit: (name, detail) => (on[name] ?? []).forEach((fn) => fn(detail)) };
}

/** The player as the page has it, as far as this needs: the modes, the view's two buttons and the notes in their box. */
async function withPlayer(body, mode) {
    const el = document.createElement('div');
    el.innerHTML = `<div data-ui="part-modes"><button type="button">Your part</button></div>
        <div data-ui="part-lane" style="position:relative;width:300px;height:200px"><button type="button" data-notes>The notes</button><div data-ui="part-view"><button type="button" aria-pressed="true">Sheet</button></div></div>`;
    document.body.append(el);
    // The counts it sends go nowhere here (the test server has no /api/counts).
    Object.defineProperty(navigator, 'sendBeacon', { value: () => true, configurable: true });
    const lane = fakeLane(mode);
    const offer = partFly(lane, el, FLY);
    const shot = () => el.querySelector('[data-ui="part-fly"]');
    try {
        await body({ el, lane, offer, shot, up: () => Boolean(shot() && !shot().hidden) });
    } finally {
        el.remove();
        delete navigator.sendBeacon;
    }
}

/** Plays `from` to `to` seconds of a 40-second part in quarter seconds, waits for the picture, and ends it. */
async function play({ lane, offer, shot }, { from = 0, to = 40, taken = false } = {}) {
    lane.emit('state', { playing: true });
    for (let s = from; s <= to; s += 0.25) lane.emit('time', { seconds: s, duration: 40 });
    await shot()?.querySelector('img').decode();
    lane.emit('state', { playing: false });
    offer(taken);
}

test('part page fly: the picture waits for the last seconds, and the painting for the end', () => withPlayer(async (page) => {
    page.lane.emit('state', { playing: true });
    for (let s = 0; s <= 20; s += 0.25) page.lane.emit('time', { seconds: s, duration: 40 });
    assert(!page.shot(), 'the picture was fetched halfway through');
    for (let s = 20.25; s <= 40; s += 0.25) page.lane.emit('time', { seconds: s, duration: 40 });
    assert(page.shot() && !page.up(), 'not fetched near the end, or shown before it');
    await page.shot().querySelector('img').decode();
    page.lane.emit('state', { playing: false });
    page.offer(false);
    assert(page.up(), 'not shown at the end');
    const link = page.shot().querySelector('[data-part-fly-end]');
    assert(link.getAttribute('href') === FLY.url && link.textContent === FLY.go, 'the button is not the way in');
    assert(!page.shot().querySelector('b'), 'a word was read as HTML');
    assert(page.el.querySelector('[data-notes]').inert, 'the covered notes can still be reached');
    assert(page.el.querySelector('[role="status"]').textContent.startsWith(FLY.title), 'nothing is said to a screen reader');
}));

test('part page fly: a seek, half the part, the Plus line or a sung run shows nothing', async () => {
    await withPlayer(async (page) => { await play(page, { from: 35 }); assert(!page.up(), 'shown after a seek to the end'); });
    await withPlayer(async (page) => { await play(page, { taken: true }); assert(!page.up(), 'shown over the Plus line'); });
    await withPlayer(async (page) => { await play(page); assert(!page.up() && !page.shot(), 'shown after Sing it'); }, 'sing');
});

test('part page fly: Back to the notes brings them and the focus back, and it is offered once', () => withPlayer(async (page) => {
    await play(page);
    assert(!page.shot().contains(document.activeElement), 'the focus was taken');
    page.shot().querySelector('[data-part-fly-back]').click();
    assert(!page.up() && !page.el.querySelector('[data-notes]').inert, 'the notes are not back');
    assert(document.activeElement === page.el.querySelector('[aria-pressed="true"]'), 'the focus was lost');
    await play(page);
    assert(!page.up(), 'offered twice on one page');
}));

test('part page fly: Play, and another way to play, bring the notes back', async () => {
    await withPlayer(async (page) => { await play(page); page.lane.emit('state', { playing: false, starting: true }); assert(!page.up(), 'still over the notes as they play'); });
    await withPlayer(async (page) => { await play(page); page.el.querySelector('[data-ui="part-modes"] button').click(); assert(!page.up(), 'still there after another mode'); });
});

test('part page fly: the focus inside the notes goes to the way on, not nowhere', () => withPlayer(async (page) => {
    page.el.querySelector('[data-notes]').focus();
    await play(page);
    assert(document.activeElement === page.shot().querySelector('[data-part-fly-end]'), 'the focus was lost under the painting');
}));
