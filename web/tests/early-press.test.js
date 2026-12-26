// The home page's early press (js/public/early-press.js): a press before the player is up is kept for it, once, and never answered
// twice. The page itself, pressed at its first moment, is tests/flows/landing_page.py.
import { assert, test } from './harness.js';

/** A small page of its own with the script in its head, as the home has it, and its AudioContexts counted. */
async function page() {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:absolute;width:300px;height:200px;opacity:0;pointer-events:none';
    document.body.append(frame);
    const w = frame.contentWindow;
    w.contexts = [];
    w.AudioContext = class {
        constructor() {
            this.resumed = 0;
            w.contexts.push(this);
        }

        resume() {
            this.resumed += 1;
            return Promise.resolve();
        }
    };
    const doc = frame.contentDocument;
    await new Promise((ok, no) => {
        const script = Object.assign(doc.createElement('script'), { src: '/js/public/early-press.js', onload: ok, onerror: no });
        doc.head.append(script);
    });
    doc.body.innerHTML = '<div id="lnf" data-player><button data-lnf-play><span>Play</span></button><button data-play></button></div>';
    const root = doc.getElementById('lnf');
    const own = { big: 0, disc: 0 }; // what the two modules' handlers would hear
    return { w, root, own, big: root.querySelector('[data-lnf-play]'), disc: root.querySelector('[data-play]'), close: () => frame.remove(),
        player: () => (root.setAttribute('data-ready', ''), root.querySelector('[data-play]').addEventListener('click', () => (own.disc += 1)), w.stackapellaPress.take(root)),
        buttons: () => (root.setAttribute('data-lnf-ready', ''), root.querySelector('[data-lnf-play]').addEventListener('click', () => (own.big += 1))) };
}

test('early press: a press before the player is kept, says it is loading, lets the sound in, and is handed over once', async () => {
    const p = await page();
    try {
        p.big.querySelector('span').click();
        assert(p.root.hasAttribute('data-loading'), 'it says so at once');
        assert(p.w.contexts.length === 1 && p.w.contexts[0].resumed === 1, 'sound let in inside the press');
        const early = p.player();
        assert(early.pressed && early.context === p.w.contexts[0], 'the player takes the press and its sound');
        assert(!p.root.hasAttribute('data-loading'), 'what it shows from here on is the player\'s');
        assert(!p.w.stackapellaPress.take(p.root).pressed, 'once');
    } finally {
        p.close();
    }
});

test('early press: a second press takes it back, and a third is kept again with the same sound', async () => {
    const p = await page();
    try {
        p.big.click();
        p.disc.click();
        assert(!p.root.hasAttribute('data-loading'), 'taken back');
        p.big.click();
        assert(p.player().pressed && p.w.contexts.length === 1, 'kept again, one AudioContext');
    } finally {
        p.close();
    }
});

test('early press: every press is answered once, whichever of the two scripts is up', async () => {
    const p = await page();
    try {
        assert(!p.player().pressed, 'nothing was pressed');
        p.big.click();
        assert(p.own.disc === 1, 'the big button presses the player\'s own before its own script is up');
        p.disc.click();
        assert(p.own.disc === 2, 'the player\'s own is its own');
        p.buttons();
        p.big.click();
        assert(p.own.big === 1 && p.own.disc === 2, 'with both up it stays out of the way');
        assert(p.w.contexts.length === 0, 'and makes no sound of its own');
    } finally {
        p.close();
    }
});

test('early press: a player that never comes leaves nothing loading', async () => {
    const p = await page();
    try {
        p.big.click();
        p.w.dispatchEvent(new p.w.Event('load'));
        assert(!p.root.hasAttribute('data-loading'), 'the page is whole: it stops saying so');
        p.big.click();
        assert(!p.root.hasAttribute('data-loading') && !p.player().pressed, 'and keeps nothing more');
    } finally {
        p.close();
    }
});
