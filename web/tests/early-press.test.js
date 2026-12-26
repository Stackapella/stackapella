// The early press (js/public/early-press.js): a tap before the page's modules are up is kept for them, once, and never answered twice. The
// pages themselves, pressed at their first moment, are tests/flows/landing_page.py (the home) and tests/flows/courses_filters.py.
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

        close() {
            this.closed = true;
        }
    };
    const doc = frame.contentDocument;
    await new Promise((ok, no) => {
        const script = Object.assign(doc.createElement('script'), { src: '/js/public/early-press.js', onload: ok, onerror: no });
        doc.head.append(script);
    });
    doc.body.innerHTML = '<div id="lnf" data-lnf data-player><button data-lnf-play><span>Play</span></button><button data-play></button></div>';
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

/** A page still being read, as a visitor on a slow phone has it: `body` is drawn, and `ready(fn)` runs `fn` as the page's modules, then ends it. */
async function reading(body) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:absolute;width:300px;height:200px;opacity:0;pointer-events:none';
    document.body.append(frame);
    const doc = frame.contentDocument;
    doc.open();
    const w = frame.contentWindow;
    w.contexts = [];
    w.AudioContext = class {
        constructor() {
            w.contexts.push(this);
        }

        resume() {
            return Promise.resolve();
        }

        close() {
            this.closed = true;
        }
    };
    doc.write(`<!doctype html><head><script src="/js/public/early-press.js"></${'script'}></head><body>${body}`);
    while (!w.stackapellaPress || !doc.querySelector('[data-last]')) await new Promise((ok) => setTimeout(ok, 5));
    const got = [];
    const $ = (sel) => doc.querySelector(sel);
    return { w, doc, got, $, close: () => frame.remove(),
        hear: (sel, type = 'click') => $(sel).addEventListener(type, () => got.push(`${type} ${sel}`)),
        ready: async (modules) => {
            // The page is read before its modules run, and they run before its end: here, as the browser says "interactive".
            doc.addEventListener('readystatechange', () => doc.readyState === 'interactive' && modules?.());
            const whole = new Promise((ok) => w.addEventListener('load', () => setTimeout(ok, 0)));
            doc.close();
            await whole;
        } };
}

test('early tap: a chip tapped before its script is made again for it, once, and the last chip tapped comes last', async () => {
    const p = await reading('<button type="button" id="a"><b>A</b></button><button type="button" id="b">B</button><i data-last></i>');
    try {
        assert(p.doc.readyState === 'loading', 'the page is still being read');
        p.$('#a b').click();
        p.$('#b').click();
        p.$('#a').click();
        assert(p.$('#a').getAttribute('aria-busy') === 'true', 'it says it is busy');
        await p.ready(() => ['#a', '#b'].forEach((sel) => p.hear(sel)));
        assert(p.got.join() === 'click #b,click #a', `each once, the last one last: ${p.got}`);
        assert(!p.doc.querySelector('[aria-busy]'), 'nobody is busy any more');
        p.$('#a').click();
        assert(p.got.length === 3, 'a tap from here on is the script\'s alone');
        assert(p.w.contexts.length === 0, 'a chip makes no sound');
    } finally {
        p.close();
    }
});

test('early tap: a button that sounds has its sound let in at the tap and handed over once; only the last of them plays', async () => {
    const p = await reading('<button type="button" id="a" data-play="Play">A</button><button type="button" id="b" data-sounds>B</button><i data-last></i>');
    try {
        p.$('#a').click();
        p.$('#b').click();
        assert(p.w.contexts.length === 1, 'one AudioContext, made inside the tap');
        let mine = null;
        await p.ready(() => {
            p.hear('#a');
            p.hear('#b');
            p.$('#b').addEventListener('click', () => (mine = p.w.stackapellaPress.sound()));
        });
        assert(p.got.join() === 'click #b', `only the last: ${p.got}`);
        assert(mine === p.w.contexts[0] && !mine.closed, 'its sound is the tap\'s');
        assert(p.w.stackapellaPress.sound() === null, 'once');
    } finally {
        p.close();
    }
});

test('early tap: a second tap on a button that sounds takes it back, and a third is kept again', async () => {
    const p = await reading('<button type="button" id="a" data-play="Play">A</button><button type="button" id="b" data-play="Play">B</button><i data-last></i>');
    try {
        for (const sel of ['#a', '#a', '#b', '#b', '#b']) p.$(sel).click();
        assert(!p.$('#a').hasAttribute('aria-busy') && p.$('#b').getAttribute('aria-busy') === 'true', 'one taken back, one waiting');
        await p.ready(() => ['#a', '#b'].forEach((sel) => p.hear(sel)));
        assert(p.got.join() === 'click #b', `only the one still asked for: ${p.got}`);
    } finally {
        p.close();
    }
});

test('early tap: a sound that nobody takes is closed', async () => {
    const p = await reading('<button type="button" id="a" data-play="Play">A</button><i data-last></i>');
    try {
        p.$('#a').click();
        await p.ready();
        assert(p.w.contexts[0].closed, 'closed when the page is whole');
    } finally {
        p.close();
    }
});

test('early tap: words typed and a choice picked are told again to the script that reads them', async () => {
    const p = await reading('<input id="q"><select id="s"><option>1</option><option>2</option></select><i data-last></i>');
    try {
        p.$('#q').value = 'silent';
        p.$('#q').dispatchEvent(new p.w.Event('input', { bubbles: true }));
        p.$('#s').value = '2';
        for (const type of ['input', 'change']) p.$('#s').dispatchEvent(new p.w.Event(type, { bubbles: true }));
        await p.ready(() => {
            p.hear('#q', 'input');
            p.hear('#q', 'change');
            p.hear('#s', 'change');
        });
        assert(p.got.join() === 'input #q,change #s', `what happened to each, once: ${p.got}`);
        assert(p.$('#q').value === 'silent' && p.$('#s').value === '2', 'as they were left');
    } finally {
        p.close();
    }
});

test('early tap: a form with no address waits for its script, and one with an address goes by itself', async () => {
    const p = await reading('<form id="a"><button>Make</button></form><form id="b" action="/songs"><button>Find</button></form><i data-last></i>');
    try {
        const b = [];
        p.w.addEventListener('submit', (event) => {
            if (event.target.id === 'b') b.push(event.defaultPrevented);
            event.preventDefault(); // the test's page stays
        });
        p.$('#b button').click();
        assert(b.join() === 'false', 'the search with an address is the browser\'s');
        p.$('#a button').click();
        await p.ready(() => p.hear('#a', 'submit'));
        assert(p.got.join() === 'submit #a', `sent again, once: ${p.got}`);
    } finally {
        p.close();
    }
});

test('early tap: a button that a script drew, and one tapped once the modules have run, are left alone', async () => {
    const p = await reading('<button type="button" id="a">A</button><i data-last></i>');
    try {
        let late = null;
        await p.ready(() => {
            late = p.doc.createElement('button');
            late.type = 'button';
            late.id = 'late';
            p.doc.body.append(late);
            p.hear('#late');
            late.click();
            assert(p.got.join() === 'click #late' && !late.hasAttribute('aria-busy'), 'answered at once');
            p.hear('#a');
        });
        assert(p.got.length === 1, 'and not again');
        p.$('#a').click();
        assert(p.got.at(-1) === 'click #a', 'the server\'s own, now that its script is up');
    } finally {
        p.close();
    }
});

test('early tap: another page\'s player is never held as the home\'s is', async () => {
    const p = await reading('<div data-player><button type="button" id="a" data-play>A</button></div><i data-last></i>');
    try {
        await p.ready(() => p.hear('#a'));
        p.$('#a').click();
        assert(p.got.join() === 'click #a', 'a shared harmony\'s player says nothing of being ready, and still plays');
    } finally {
        p.close();
    }
});
