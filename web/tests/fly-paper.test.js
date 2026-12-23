// Fly the Song's opening (js/fly-boot.js, js/fly-paper.js): one paper color everywhere it's named, the sheet laid and lifted with the
// browser bar's color, and what the painter's script had to copy (a classic script can't import) still what the game says.
import { worldFor, WORLDS } from '/js/flight-world/worlds.js';
import { PAGE } from '/js/flight-world/paper.js';
import { FIRST_SONG, NEXT_SONG } from '/js/flight-songs.js';
import { assert, test } from './harness.js';

const load = (src) => new Promise((resolve, reject) => document.head.append(Object.assign(document.createElement('script'), { src, onload: resolve, onerror: reject })));
const text = async (path) => (await fetch(path)).text();

test('fly paper: the page, the live picture and the shader have one color of paper', async () => {
    const color = (await text('/js/fly-boot.js')).match(/PAPER = '(#[0-9a-f]{6})'/)[1];
    assert(color === `#${PAGE.map((n) => n.toString(16).padStart(2, '0')).join('')}`, `${color} and ${PAGE}`);
});

test('fly paper: laid once over everything, and lifted as if it had never been there', async () => {
    const meta = Object.assign(document.createElement('meta'), { name: 'theme-color', content: '#123456' });
    document.head.append(meta);
    try {
        await load('/js/fly-boot.js');
        const paper = window.stackapellaPaper;
        assert(!paper.on() && !document.querySelector('[data-fly-paper]'), 'no other address has it');
        paper.lay();
        paper.lay();
        assert(document.querySelectorAll('[data-fly-paper]').length === 1, 'one sheet');
        assert(meta.content === paper.color && meta.dataset.dark === paper.color, 'the browser bar is the paper too');
        paper.done();
        assert(!document.querySelector('[data-fly-paper]') && meta.content === paper.color, 'the live picture is there, and the page is still its');
        paper.again('shenandoah');
        paper.again('shenandoah');
        assert(document.querySelectorAll('[data-fly-paper]').length === 1 && paper.song === 'shenandoah' && !paper.taken, 'a bare sheet again, for a new land');
        paper.take();
        for (const id of ['abide-with-me', 'skye-boat-song', 'shenandoah']) paper.again(id);
        assert(paper.song === 'shenandoah' && !paper.taken && !paper.under, 'songs chosen quickly: the last one\'s, with nothing laid on it yet');
        await new Promise((resolve) => setTimeout(resolve, 600));
        assert(document.querySelectorAll('[data-fly-paper]').length === 1 && paper.sheet().isConnected, 'and the sheets of those before it are gone');
        paper.done();
        paper.lift();
        paper.again('shenandoah');
        assert(!document.querySelector('[data-fly-paper]'), 'never outside the game');
        assert(meta.content === '#123456' && !('dark' in meta.dataset) && !document.documentElement.style.background, 'the app\'s own again');
    } finally {
        meta.remove();
    }
});

test('fly paper: each song\'s light painting is of its own world, and its words are the app\'s', async () => {
    if (!window.stackapellaPaper) await load('/js/fly-boot.js');
    await load('/js/fly-paper.js');
    const { worldOf, words } = window.stackapellaPaper;
    for (const id of [FIRST_SONG, NEXT_SONG, 'shenandoah', 'abide-with-me', 'nobody-knows-this-one']) assert(worldOf(id) === worldFor({ id }), `${id}: ${worldOf(id)}`);
    const script = await text('/js/fly-paper.js');
    assert(script.includes(`'${FIRST_SONG}'`) && script.includes(`'${NEXT_SONG}'`), 'what a visit with no song opens on');
    for (const [lang, words1] of Object.entries(words)) assert((await (await fetch(`/locales/${lang}.json`)).json()).kite.painting === words1, lang);
    for (const world of Object.keys(WORLDS)) for (const shape of ['tall', 'wide']) assert((await fetch(`/icons/fly/under/${world}-${shape}.webp`)).ok, `${world}, ${shape}`);
});
