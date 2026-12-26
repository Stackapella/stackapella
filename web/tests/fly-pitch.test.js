// Fly the Song's card on the public pages (js/public/fly-pitch.js): the first line of Twinkle flown in the game's own view. Every word
// stands at its note's height with the plane level with it, nothing covers anything else at any width, and it moves only while it's looked
// at: it waits out of view and while a player sounds, rests at its end, on its pause and once the page's tool is used, and is one finished
// picture where motion or data is spared.
import { clear, draw, flight, flyPitch, height, IN, layout, LINE, STILL, wantsMotion, WHOLE, WORD } from '/js/public/fly-pitch.js';
import { assert, test } from './harness.js';

async function until(what, check, ms = 8000) {
    const end = performance.now() + ms;
    while (!check()) {
        if (performance.now() > end) throw new Error(`waited for ${what}`);
        await new Promise((go) => setTimeout(go, 40));
    }
}
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** The card as the page has it, as far as the script needs, in view. */
async function withCard(body, { family = 'tool' } = {}) {
    const box = document.createElement('div');
    // Beside it the page's words for its players, as every public page has them: words, not a player.
    box.innerHTML = `<template data-loading="Loading.."></template><p data-playing="Playing"></p><aside data-fly-pitch="${family}" style="position:fixed;inset:0 auto auto 0;width:390px">
        <div data-fly-pitch-pic style="position:relative;width:390px;height:372px"><canvas data-fly-pitch-canvas></canvas>
        ${['Twinkle,', 'twinkle,', 'little', 'star'].map((word) => `<span data-fly-pitch-word="${word}" style="position:absolute">${word}</span>`).join('')}
        <button type="button" data-fly-pitch-pause hidden></button></div>
        <div data-fly-pitch-slip><a href="#fly" data-fly-pitch-go>Fly</a></div></aside>`;
    document.body.append(box);
    Object.defineProperty(navigator, 'sendBeacon', { value: () => true, configurable: true }); // the test server has no /api/counts
    const card = box.querySelector('[data-fly-pitch]');
    try {
        await body({ card, pause: card.querySelector('[data-fly-pitch-pause]'), sung: () => [...card.querySelectorAll('[data-fly-pitch-word]')].map((word) => Number(word.style.getPropertyValue('--sung'))) });
    } finally {
        box.remove();
        delete navigator.sendBeacon;
    }
}

test('the card moves for nobody whose motion is reduced, whose data is saved or whose connection is slow', () => {
    assert(wantsMotion({ reduced: false, connection: undefined }), 'a browser that says nothing gets it');
    assert(wantsMotion({ reduced: false, connection: { effectiveType: '4g', saveData: false } }), 'a good connection gets it');
    assert(!wantsMotion({ reduced: true, connection: undefined }), 'never with reduced motion');
    assert(!wantsMotion({ reduced: false, connection: { effectiveType: '4g', saveData: true } }), 'never with Save data');
    assert(!wantsMotion({ reduced: false, connection: { effectiveType: 'slow-2g' } }), 'never on 2G');
});

test("each word stands at its note's height, and the plane is level with it when it's sung", () => {
    const l = layout(1425, 513, 548);
    const [first, second, third, fourth] = l.words.map(([, y]) => y);
    assert(first > second && second > third && second === fourth, 'low, high, highest, high');
    assert(Math.abs((first - second) / (first - third) - LINE[1] / LINE[2]) < 1e-9, 'as far apart as the notes are');
    l.words.forEach(([, y], i) => assert(Math.abs(height(IN + WORD * i, l) - y) < 0.5, `the plane is level with word ${i + 1}`));
});

test('nothing covers anything else at any width: the words, the plane and its ring opened wide, the mic and the edges', () => {
    const phone = [73, 73, 48, 41];
    const wide = [108, 108, 71, 62];
    for (const [w, h, left, words] of [[320, 372, 0, phone.map((x) => x * 0.89)], [344, 372, 0, phone.map((x) => x * 0.89)], [360, 372, 0, phone], [390, 372, 0, phone], [430, 372, 0, phone], [600, 372, 0, phone],
        [768, 400, 0, [80, 80, 54, 46]], [1023, 400, 0, [80, 80, 54, 46]], [1024, 430, 440, [80, 80, 54, 46]], [1440, 518, 552, wide], [1920, 560, 792, wide], [2560, 560, 1112, wide]]) {
        const l = layout(w, h, left, words);
        const open = l.ring * 1.5;
        const [x, y] = l.words[3];
        assert(l.x - open > x + words[3] / 2, `${w}: the ring is clear of "star"`);
        assert(l.x + open <= w, `${w}: and of the edge`);
        assert(Math.min(...l.heights) - open > 0, `${w}: and of the top`);
        assert(l.words[2][0] + words[2] / 2 <= x + words[3] / 2 && y > l.words[2][1], `${w}: the words read from left to right`);
        assert(l.mic[0] - l.disc >= left && l.mic[1] + l.disc < h, `${w}: the mic is on the picture`);
    }
});

test('on a ticket the flight is a postcard, and in a band turned round the mic keeps off the houses where they stand now', () => {
    // The postcard at a computer's width, a tablet's and a phone's (css/fly-pitch.css): each word on it, the ring inside its edges.
    for (const [w, h, tall, words] of [[596, 344, false, [76, 76, 50, 44]], [440, 254, false, [76, 76, 50, 44]], [556, 324, true, [76, 76, 50, 44]], [334, 264, true, [62, 62, 42, 36]], [252, 202, true, [48, 48, 31, 27]]]) {
        const l = layout(w, h, 0, words, { tall });
        const open = l.ring * 1.5;
        assert(l.ring >= 12 && l.x + open <= w && Math.min(...l.heights) - open > 0, `${w}: the ring is on the postcard`);
        assert(l.x - open > l.words[3][0] + words[3] / 2, `${w}: and clear of "star"`);
        assert(l.mic[0] - l.disc >= 0 && l.mic[1] + l.disc < h, `${w}: so is the mic`);
    }
    const painting = { size: [1000, 400], hold: 0.5, things: [[0, 0, 200, 400]] };
    const [plain] = clear(100, 340, 26, 1000, 400, painting);
    const [turned] = clear(100, 340, 26, 1000, 400, painting, 0, true);
    assert(plain > 200 && turned === 100, 'a house at the left is at the right once the painting is turned');
});

test('where the words leave the plane no room there is no flight, never a ring turned inside out', () => {
    for (const [height, words] of [[372, [67, 65, 43, 37]], [372, [82, 80, 52, 46]], [518, [124, 120, 78, 68]], [0, [67, 65, 43, 37]]]) {
        for (let w = 1; w <= 1023; w++) {
            const l = layout(w, height, 0, words);
            assert(l === null || l.ring >= 12, `${w} by ${height}: ${l?.ring}`);
        }
    }
    assert(layout(1, 372, 0, [68, 66, 45, 39]) === null, 'the 1 px a browser shrinks the window to while it takes a picture of the whole page');
    assert(layout(1, 372, 41, [68, 66, 45, 39]) === null, 'nor beside the slip');
    assert(layout(205, 372, 0, [67, 65, 43, 37]) === null, 'a 1024 px window zoomed to 500%');
    assert(layout(320, 372, 0, [67, 65, 43, 37]) !== null, 'the smallest phone has its flight');
});

test('each word is sung once and the last one stays; at most two rings are ahead', () => {
    const l = layout(390, 372, 0, [73, 73, 48, 41]);
    const g = new Proxy({}, { get: (_, key) => (key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
    const at = (t) => { const now = []; draw(g, l, t, [], (i, k) => { now[i] = k; }); return now; };
    assert(at(0).every((k) => k === 0), 'nothing is sung before it begins');
    LINE.forEach((_, i) => assert(at(IN + WORD * i + 0.4).join() === LINE.map((__, n) => (n === i ? 1 : 0)).join(), `word ${i + 1} alone`));
    assert(at(STILL)[3] === 1, 'the frame it rests on sings "star"');
});

test('the flight moves by itself, and its pause stops it for good', () => withCard(async ({ card, pause }) => {
    const flown = flight(card, { moves: true });
    await until('it to move', () => flown.time > 0.1 && !pause.hidden);
    pause.click();
    const at = flown.time;
    await wait(250);
    assert(flown.time === at && !flown.moving && pause.hidden, 'stopped, and nothing left to pause');
}));

test('it goes round the times it is given and rests on its last frame', () => withCard(async ({ card, pause, sung }) => {
    const flown = flight(card, { moves: true, turns: 1 });
    await until('it to move', () => flown.time > 0);
    await until('its rest', () => !flown.moving && flown.time >= STILL, 12000);
    assert(pause.hidden && flown.time < WHOLE, 'on the last word, with nothing left to pause');
    assert(sung().join() === '0,0,0,1', 'every word done and "star" still lit');
}));

test('it holds still while a player on the page sounds', () => withCard(async ({ card }) => {
    const flown = flight(card, { moves: true });
    await until('it to move', () => flown.time > 0.1);
    const player = document.createElement('div');
    document.body.append(player);
    try {
        player.setAttribute('data-playing', '');
        await until('it to hold', () => !flown.moving);
        const at = flown.time;
        await wait(200);
        assert(flown.time === at, 'held');
        player.removeAttribute('data-playing');
        await until('it to go on', () => flown.time > at);
    } finally {
        player.remove();
    }
}));

test('it draws nothing while it is out of view', () => withCard(async ({ card }) => {
    const flown = flight(card, { moves: true });
    await until('it to move', () => flown.time > 0.1);
    card.style.top = '-3000px';
    await until('it to stop', () => !flown.moving);
    const at = flown.time;
    await wait(200);
    assert(flown.time === at, 'nothing drawn');
}));

test('a window too narrow for it shows the painting alone, and the flight goes on once there is room again', () => withCard(async ({ card }) => {
    const errors = [];
    const note = (event) => { errors.push(event.message); event.preventDefault(); };
    const pic = card.querySelector('[data-fly-pitch-pic]');
    addEventListener('error', note);
    try {
        const flown = flight(card, { moves: true });
        await until('it to move', () => flown.time > 0.1 && 'drawn' in card.dataset);
        pic.style.width = '1px';
        await until('it to stop', () => !('drawn' in card.dataset) && !flown.moving);
        const at = flown.time;
        await wait(200);
        assert(flown.time === at, 'nothing drawn meanwhile');
        pic.style.width = '390px';
        await until('it to go on', () => flown.time > at && 'drawn' in card.dataset);
        assert(errors.length === 0, `an error: ${errors[0]}`);
    } finally {
        removeEventListener('error', note);
    }
}));

test('with less motion there is one finished picture and nothing to pause', () => withCard(async ({ card, pause, sung }) => {
    const flown = flight(card, { moves: false });
    await until('its picture', () => 'drawn' in card.dataset);
    await wait(150);
    assert(!flown.moving && pause.hidden, 'nothing moves');
    assert(sung().join() === '0,0,0,1', 'the whole line, its last word lit');
}));

test('once the tool on its page is used, the card rests on its finished picture', () => withCard(async ({ card, pause, sung }) => {
    const tool = document.createElement('div');
    tool.dataset.tool = '';
    document.body.append(tool);
    try {
        const flown = flyPitch(card);
        if (wantsMotion()) await until('it to move', () => !pause.hidden);
        tool.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        assert(!flown.moving && pause.hidden && sung()[3] === 1, 'nothing drawn beside a tool in use');
    } finally {
        tool.remove();
    }
}));

test('a tool used before the card was near leaves it at rest from the start', () => withCard(async ({ card, pause, sung }) => {
    const flown = flyPitch(card, { used: true });
    await until('its picture', () => card.dataset.drawn === '');
    await wait(120);
    assert(!flown.moving && pause.hidden && sung()[3] === 1, 'nothing moves beside a tool in use');
}));
