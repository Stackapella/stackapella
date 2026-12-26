// The song's own watercolor as Fly the Song opens (js/fly-song-painting.js): it's over the paper while the files come, never once the start is there, and it
// goes by itself; each of the four songs offered first has one.
import { FOUR_SONGS } from '/js/flight-songs.js';
import { assert, test } from './harness.js';

const load = (src) => new Promise((resolve, reject) => document.head.append(Object.assign(document.createElement('script'), { src, onload: resolve, onerror: reject })));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const there = () => document.querySelectorAll('[data-fly-painting]').length;

async function paper() {
    if (!window.stackapellaPaper) await load('/js/fly-boot.js');
    if (!window.stackapellaPaper.paint) await load('/js/fly-paper.js');
    if (!window.stackapellaPaper.paintingOf) await load('/js/fly-song-painting.js');
    return window.stackapellaPaper;
}

test('song painting: the songs offered first have one, with its focus and name, and a song without one has none', async () => {
    const { paintingOf } = await paper();
    for (const id of FOUR_SONGS) {
        const its = paintingOf(id);
        assert(/^\d{1,2}% \d{1,2}%$/.test(its.focus) && its.name.length > 3, `${id}: ${its.focus} ${its.name}`);
        assert(new RegExp(`^/song-media/${id}/(\\d|place)-wc-480\\.webp\\?v=[0-9a-f]{8}$`).test(its.src(480)), its.src(480));
    }
    assert(paintingOf('amazing-grace').wide === '50% 20%' && paintingOf('amazing-grace-uk').name === 'Amazing Grace', 'the wide one, and a version\'s is its song\'s');
    assert(FOUR_SONGS.every((id) => paintingOf(id).credit === null) && /ECetc Church Photos, CC BY 4\.0$/.test(paintingOf('come-thou-fount').credit) && paintingOf('come-thou-fount').name === 'Come, Thou Fount of Every Blessing', 'a credit where the license asks for one');
    const rose = paintingOf('red-red-rose'); // its page keeps the rose: in the game it has a place, with a tall one for a phone
    assert(rose.tall && rose.src('tall-480').startsWith('/song-media/red-red-rose/place-wc-tall-480.webp?v=') && !paintingOf('amazing-grace').tall, 'a place painted for the game');
    assert(/\/row-row-row\/6-wc-480/.test(paintingOf('row-row-row').src(480)) && !paintingOf('happy-birthday').tall, 'every other song shows its own page\'s picture');
    assert(paintingOf('nobody-knows-this-one') === null && paintingOf('constructor') === null && paintingOf(null) === null, 'none');
});

test('song painting: over the paper with the song\'s name, washed away as the start comes, and never shown after it', async () => {
    const mine = await paper();
    const { paintingOf } = mine;
    mine.paintingOf = (id) => ({ ...paintingOf('amazing-grace'), name: id, src: () => '/icons/fly/songs/amazing-grace.webp' });
    const until = async (true_, what) => {
        for (let i = 0; !true_() && i < 60; i++) await wait(50);
        assert(true_(), what);
    };
    try {
        mine.lay();
        await until(() => there() === 1, 'it comes');
        const painting = document.querySelector('[data-fly-painting]');
        assert(painting.textContent === 'twinkle-twinkle-little-star' && painting.getAttribute('aria-hidden') === 'true', 'its name on it, and a screen reader has the page\'s own words');
        assert(painting.previousElementSibling === mine.sheet() && getComputedStyle(painting).pointerEvents === 'none', 'over the paper, in nobody\'s way');
        mine.hush();
        await wait(300);
        assert(there() === 1 && mine.covers(), 'the start stands on it until the land is there');
        mine.take();
        assert(mine.covered, 'and the land comes whole, under it');
        await until(() => there() === 0, 'then it is washed away');
        mine.again('twinkle-twinkle-little-star');
        await wait(500);
        assert(there() === 0, 'the same song over another land has no more of it');
        mine.done();
        mine.again('shenandoah');
        await until(() => there() === 1, 'another song chosen in the game has its own');
        mine.again('amazing-grace');
        await until(() => there() === 1 && document.querySelector('[data-fly-painting]').textContent === 'amazing-grace', 'and one chosen after it takes its place');
        mine.done();
        mine.lift();
        assert(there() === 0, 'nothing of it outside the game');
        mine.lay();
        mine.hush(); // the start is there before it has come
        await wait(600);
        assert(there() === 0, 'late: not shown');
    } finally {
        mine.paintingOf = paintingOf;
        mine.done();
        mine.lift();
    }
});

test('song painting: a friend\'s flight, or their own come back to, opens on its own song\'s when the link says it, and on none when it doesn\'t', async () => {
    const mine = await paper();
    const { paintingOf } = mine;
    const here = location.href;
    const asked = (search) => {
        history.replaceState(history.state, '', `${location.pathname}?${search}`);
        return mine.asked();
    };
    mine.paintingOf = (id) => id && { ...paintingOf('amazing-grace'), name: id, src: () => '/icons/fly/songs/amazing-grace.webp' };
    try {
        assert(asked('with=Ab12&song=amazing-grace&ref=h-Ab12') === 'amazing-grace', 'the shared flight\'s page says it');
        assert(asked('with=Ab12&ref=h-Ab12') === null && asked('flown=3&share=1') === null, 'not known yet');
        assert(asked('ref=reddit') === FOUR_SONGS[0] && asked('') === FOUR_SONGS[0], 'no flight and no song: the first song');
        asked('with=Ab12');
        mine.lay();
        await wait(700);
        assert(there() === 0 && mine.sheet() && mine.under, 'the light painting, and no song\'s name');
        mine.done();
        mine.lift();
        asked('with=Ab12&song=shenandoah');
        mine.lay();
        for (let i = 0; !there() && i < 60; i++) await wait(50);
        assert(document.querySelector('[data-fly-painting]')?.textContent === 'shenandoah', 'its own');
    } finally {
        history.replaceState(history.state, '', here);
        mine.paintingOf = paintingOf;
        mine.done();
        mine.lift();
    }
});
