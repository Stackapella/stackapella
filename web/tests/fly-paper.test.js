// Fly the Song's opening (js/fly-boot.js, js/fly-paper.js): one paper color everywhere it's named, the sheet laid and lifted with the
// browser bar's color, and what the painter's script had to copy (a classic script can't import) still what the game says.
import { worldFor, WORLDS } from '/js/flight-world/worlds.js';
import { PAGE } from '/js/flight-world/paper.js';
import { FIFTH_SONGS, FIRST_SONG, FOUR_SONGS, NEXT_SONG } from '/js/flight-songs.js';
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
    assert(script.includes(`return '${FIRST_SONG}'`), 'what a visit with no song opens on');
    for (const [lang, words1] of Object.entries(words)) assert((await (await fetch(`/locales/${lang}.json`)).json()).kite.painting === words1, lang);
    for (const world of Object.keys(WORLDS)) for (const shape of ['tall', 'wide']) assert((await fetch(`/icons/fly/under/${world}-${shape}.webp`)).ok, `${world}, ${shape}`);
    for (const id of [...FOUR_SONGS, ...Object.values(FIFTH_SONGS)]) assert((await fetch(`/icons/fly/songs/${id}.webp`)).ok, `${id} has its small picture (tool/fly_paper.py four)`);
});

test('fly paper: it fills in by the files that have really come and the picture that is really made, never back, and says so to a screen reader', async () => {
    if (!window.stackapellaPaper) await load('/js/fly-boot.js');
    const paper = window.stackapellaPaper;
    const files = ['/js/never-asked-for-1.js', '/js/never-asked-for-2.js'];
    const was = paper.files;
    const said = () => Number(document.querySelector('[data-fly-progress]')?.getAttribute('aria-valuenow'));
    const until = async (true_, what) => {
        for (let i = 0; !true_() && i < 60; i++) await new Promise((resolve) => setTimeout(resolve, 50));
        assert(true_(), `${what}: ${said()}`);
    };
    const washes = () => [...paper.sheet().querySelectorAll(':scope > div > div')].map((wash) => Number(wash.style.opacity));
    try {
        paper.files = files;
        delete paper.paint; // its script afresh, as on a page just opened
        document.querySelectorAll('script[data-fly-painter]').forEach((script) => script.remove());
        paper.lay();
        await until(() => paper.paint && paper.under, 'the light painting');
        const bar = document.querySelector('[data-fly-progress]');
        assert(bar.getAttribute('role') === 'progressbar' && bar.getAttribute('aria-label') && !paper.sheet().contains(bar), 'said beside the sheet, which is hidden from a screen reader');
        const before = said();
        await (await fetch('/js/fly-boot.js?another')).text();
        await new Promise((resolve) => setTimeout(resolve, 200));
        assert(said() === before, 'a file the game does not wait for lays nothing');
        paper.making(0.5);
        await until(() => said() > 70 && said() < 100, 'half made: its files are all here');
        const half = washes();
        assert(half[0] === 1 && half.at(-1) < 1 && half.every((k, i) => !i || k <= half[i - 1]), `from the sky down: ${half}`);
        paper.making(0.2);
        assert(washes().join() === half.join(), 'never back');
        paper.making(1);
        assert(washes().every((k) => k === 1) && said() === 100, 'made: all of it is there');
        paper.take();
        assert(!document.querySelector('[data-fly-progress]'), 'and nothing is said over the picture');
    } finally {
        paper.done();
        paper.lift();
        paper.files = was;
    }
});
