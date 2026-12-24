// The end card's tiles and a flight's Share (js/components/flight-ways.js, flight-share.js; docs/design-rules.md, "The end card's tiles" and "Share, for a flight").
import { createApp, h, nextTick } from 'vue';
import { FlightCard, FlightFilm, FlightGuest, FlightLink, FlightMaking } from '/js/components/flight-share.js';
import { FlightWays, landOf, stillBox } from '/js/components/flight-ways.js';
import { WORLDS } from '/js/flight-world/worlds.js';
import { assert, test } from './harness.js';

/** Mounts one, runs `look` with its root's parent, and takes it away again. */
async function shown(component, props, look) {
    const host = document.body.appendChild(document.createElement('div'));
    const app = createApp({ render: () => h(component, props) });
    app.mount(host);
    try {
        await nextTick();
        await look(host);
    } finally {
        app.unmount();
        host.remove();
    }
}

test('flight ways: every land has its small picture, no more than 8 KB of it', async () => {
    for (const world of Object.keys(WORLDS)) {
        const picture = await fetch(`/icons/fly/lands/${world}.webp`);
        assert(picture.ok, `no picture of ${world}`);
        const { size } = await picture.blob();
        assert(size > 1000 && size <= 8192, `${world}: ${size} bytes`);
    }
    assert(/^\/icons\/fly\/lands\/\w+\.webp$/.test(landOf({ id: 'amazing-grace' })), String(landOf({ id: 'amazing-grace' })));
});

test('flight ways: a tile is a button or a link, says more to a screen reader where its words are cut, and does what it says', async () => {
    const pressed = [];
    const ways = [
        { key: 'again', name: 'Fly again', picture: '/icons/fly/lands/none-such.webp', attrs: { 'data-kite-again': '' }, go: () => pressed.push('again') },
        { key: 'line', name: 'Fly one line again', said: 'Fly one line again: how I wonder', drawn: 'line', off: true, attrs: {}, go: () => pressed.push('line') },
        { key: 'learn', name: 'Learn the alto', drawn: 'learn', href: '/songs/x/alto', attrs: { 'data-kite-song': '' }, go: (event) => (event.preventDefault(), pressed.push('learn')) },
    ];
    await shown(FlightWays, { ways, dress: { font: 'serif' }, wide: true }, async (host) => {
        const [again, line, learn] = host.querySelectorAll('button, a');
        assert(again.hasAttribute('data-kite-again') && again.type === 'button' && !again.hasAttribute('aria-label'), again.outerHTML);
        assert(line.disabled && line.getAttribute('aria-label').startsWith(line.textContent.trim()), 'its name begins with the words seen');
        assert(learn.tagName === 'A' && learn.getAttribute('href') === '/songs/x/alto' && !learn.hasAttribute('disabled'), learn.outerHTML);
        [again, line, learn].forEach((tile) => tile.click());
        assert(pressed.join() === 'again,learn', pressed.join());
        const image = again.querySelector('img');
        image.dispatchEvent(new Event('error'));
        await nextTick();
        assert(!again.querySelector('img') && again.querySelector('svg'), 'a picture that did not come leaves the drawn one');
    });
});

test('flight share: the link has its Copy, and the video its picture, its line and one button', async () => {
    const asked = [];
    await shown(FlightLink, { url: 'https://stackapella.com/h/abc', sms: 'sms:?&body=x', mail: 'mailto:?x', x: 'https://x.test/', bluesky: 'https://b.test/', canShare: false, onCopy: () => asked.push('copy') }, (host) => {
        assert(host.querySelector('input').value === 'stackapella.com/h/abc' && host.querySelectorAll('a').length === 4 && !host.querySelector('[data-share-more]'), host.innerHTML);
        host.querySelector('[data-share-copy]').click();
    });
    await shown(FlightFilm, { seen: '/icons/fly/lands/sea.webp', line: 'Twinkle, twinkle', time: '54 seconds', access: 'owned', onMake: () => asked.push('make') }, (host) => {
        assert(host.querySelectorAll('button, input, select').length === 1, 'one button, and nothing to choose');
        host.querySelector('[data-save-video]').click();
    });
    // Theirs, their first (said, with no Plus mark), or Plus's (marked, with nothing said).
    for (const [access, plus, free] of [['owned', false, false], ['free', false, true], ['locked', true, false]]) {
        await shown(FlightFilm, { line: '', time: '54 seconds', access }, (host) => {
            assert(host.querySelector('[data-save-video]').textContent.includes('Plus') === plus && !!host.querySelector('[data-film-free]') === free, `${access}: ${host.innerText}`);
        });
    }
    assert(asked.join() === 'copy,make', asked.join());
});

test('flight ways: a flight\'s still has the plane between the play sign and the words, on a phone, a computer and a phone on its side', () => {
    const plane = (x, y) => ({ left: x - 0.05, right: x + 0.05, top: y - 0.03, bottom: y + 0.03 });
    for (const [width, height, x] of [[585, 1266, 0.3], [1440, 900, 0.3], [1266, 585, 0.25]]) {
        for (const y of [0.3, 0.45, 0.6, 0.7]) {
            const box = stillBox(plane(x, y), { width, height });
            assert(box && box.x >= 0 && box.y >= -1e-6 && box.x + box.wide <= width + 1e-6 && box.y + box.tall <= height + 1e-6, `${width} by ${height}, ${y}: ${JSON.stringify(box)}`);
            const down = (y * height - box.y) / box.tall;
            assert(Math.abs(down - 0.55) < 0.01 && Math.abs(box.wide / box.tall - 9 / 16) < 1e-9, `${down} down, ${box.wide} by ${box.tall}`);
        }
    }
    assert(stillBox(plane(0.3, 0.05), { width: 585, height: 1266 }) === null && stillBox(plane(0.02, 0.5), { width: 585, height: 1266 }) === null, 'by the edge: the next ring');
});

test('flight share: a guest sees their flight, what a link of it is and one button; the video is named only where it can be made', async () => {
    const asked = [];
    for (const film of [false, true]) {
        await shown(FlightGuest, { seen: '/icons/fly/lands/sea.webp', line: 'Twinkle, twinkle', film, onMake: () => asked.push('account') }, (host) => {
            assert(host.querySelector('[data-share-seen] img') && host.querySelectorAll('button, a').length === 1, host.innerHTML);
            assert(!!host.querySelector('[data-share-guest-film]') === film, `film ${film}: ${host.innerText}`);
            host.querySelector('[data-share-signup]').click();
        });
    }
    assert(asked.join() === 'account,account', asked.join());
});

test('flight share: what friends will see has the title, who sang it, the badge only for whom it is, and how it went', async () => {
    for (const badge of [true, false]) {
        await shown(FlightCard, { seen: '/icons/fly/lands/sea.webp', title: 'For Nana', name: 'Ana', badge, facts: '6 of 25 rings, 0:36', choir: !badge }, (host) => {
            const words = host.innerText;
            assert(words.includes('For Nana') && words.includes('Ana') && words.includes('6 of 25 rings, 0:36') && host.querySelector('img').getAttribute('alt') === '', words);
            assert(!!host.querySelector('[data-share-card-plus]') === badge && !host.querySelector('button, a, input'), words);
        });
    }
    await shown(FlightMaking, { words: 'Mixing...', at: 1, of: 4 }, (host) => {
        assert(host.querySelector('[role=status]').textContent === 'Mixing...' && host.querySelectorAll('circle').length === 4, host.innerHTML);
    });
});
