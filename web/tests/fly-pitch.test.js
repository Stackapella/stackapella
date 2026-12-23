// Fly the Song's card on the public pages (js/public/fly-pitch.js): its loop turns a few times and rests, waits out of view and
// while a player sounds, never starts beside a tool that's been used, and isn't fetched at all where motion or data is spared.
import { flyLoop, flyPitch, wantsLoop } from '/js/public/fly-pitch.js';
import { assert, test } from './harness.js';

const CLIP = '/icons/fly/page/clip-wide.mp4'; // any silent film the site serves: the loop itself is never in git

async function until(what, check, ms = 8000) {
    const end = performance.now() + ms;
    while (!check()) {
        if (performance.now() > end) throw new Error(`waited for ${what}`);
        await new Promise((go) => setTimeout(go, 40));
    }
}

/** The card as the page has it, as far as the script needs, in view. */
async function withCard(body, { family = 'tool' } = {}) {
    const box = document.createElement('div');
    // Beside it the page's words for its players, as every public page has them: words, not a player.
    box.innerHTML = `<template data-loading="Loading.."></template><p data-playing="Playing"></p><aside data-fly-pitch="${family}" data-loop="${CLIP}" style="position:fixed;inset:0 auto auto 0;width:200px">
        <div data-fly-pitch-pic style="width:200px;height:150px"><img alt=""><button type="button" data-fly-pitch-pause hidden></button></div>
        <a href="#fly" data-fly-pitch-go>Fly</a></aside>`;
    document.body.append(box);
    Object.defineProperty(navigator, 'sendBeacon', { value: () => true, configurable: true }); // the test server has no /api/counts
    const card = box.querySelector('[data-fly-pitch]');
    try {
        await body({ card, video: () => card.querySelector('video'), pause: card.querySelector('[data-fly-pitch-pause]') });
    } finally {
        box.remove();
        delete navigator.sendBeacon;
    }
}

test('the card asks for no loop where motion is reduced, data is saved or the connection is slow', () => {
    assert(wantsLoop({ reduced: false, connection: undefined }), 'a browser that says nothing gets it');
    assert(wantsLoop({ reduced: false, connection: { effectiveType: '4g', saveData: false } }), 'a good connection gets it');
    assert(!wantsLoop({ reduced: true, connection: undefined }), 'never with reduced motion');
    assert(!wantsLoop({ reduced: false, connection: { effectiveType: '4g', saveData: true } }), 'never with Save data');
    assert(!wantsLoop({ reduced: false, connection: { effectiveType: 'slow-2g' } }), 'never on 2G');
});

test("the card's loop plays silently over the still, and its pause stops it for good", () => withCard(async ({ card, video, pause }) => {
    flyLoop(card);
    await until('the loop to play', () => video()?.hasAttribute('data-on') && !pause.hidden);
    assert(video().muted && video().playsInline && !video().controls, 'silent, in place, no controls');
    assert(video().getAttribute('aria-hidden') === 'true' && video().tabIndex === -1, 'the still speaks for it');
    pause.click();
    assert(video().paused && pause.hidden, 'paused, and nothing left to pause');
    await new Promise((go) => setTimeout(go, 300));
    assert(video().paused, 'it stays so');
}));

test("the card's loop turns the times it's given and rests", () => withCard(async ({ card, video, pause }) => {
    flyLoop(card, { turns: 2 });
    await until('the loop to play', () => !pause.hidden);
    video().currentTime = video().duration - 0.4;
    await until('the second turn', () => video().currentTime < 5);
    await until('the last turn to be the last', () => !video().loop);
    video().currentTime = video().duration - 0.4;
    await until('its rest', () => video().ended && pause.hidden);
}));

test("the card's loop holds still while a player on the page sounds", () => withCard(async ({ card, video, pause }) => {
    flyLoop(card);
    await until('the loop to play', () => !pause.hidden);
    const player = document.createElement('div');
    document.body.append(player);
    player.setAttribute('data-playing', '');
    await until('it to hold', () => video().paused);
    player.removeAttribute('data-playing');
    await until('it to go on', () => !video().paused);
    player.remove();
}));

test('once the tool on its page is used, the card goes back to its still for good', () => withCard(async ({ card, video, pause }) => {
    const tool = document.createElement('div');
    tool.dataset.tool = '';
    document.body.append(tool);
    try {
        flyPitch(card);
        await until('the loop to play', () => !pause.hidden);
        tool.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        assert(!video() && pause.hidden, 'no film beside a tool in use');
    } finally {
        tool.remove();
    }
}));
