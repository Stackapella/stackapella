// The end card's next step, a flight's small pictures and its Share (js/components/flight-look.js, flight-ways.js, flight-share.js; docs/design-rules.md, "Fly the Song's look" and "Share and Plus, from a flight").
import { createApp, h, nextTick } from 'vue';
import { FlightCard, FlightFilm, FlightGuest, FlightLink, FlightMaking, FlightSend } from '/js/components/flight-share.js';
import { FlightNext } from '/js/components/flight-look.js';
import { landOf, stillBox } from '/js/components/flight-ways.js';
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

test('flight look: what is next is one row with a button or a link, which says Plus where it takes it, and how far a thing being made has come', async () => {
    const pressed = [];
    const next = { name: 'Next: fly one line again', what: 'how I wonder', label: 'Fly that line', drawn: 'line', attrs: { 'data-kite-fly-line': '' }, onGo: () => pressed.push('line') };
    await shown(FlightNext, next, (host) => {
        const button = host.querySelector('button');
        assert(host.querySelectorAll('button, a').length === 1 && button.type === 'button' && button.hasAttribute('data-kite-fly-line') && host.querySelector('svg path'), host.innerHTML);
        assert(host.innerText.includes(next.name) && host.innerText.includes(next.what) && !host.querySelector('[data-kite-plus]'), host.innerText);
        button.click();
    });
    await shown(FlightNext, { ...next, off: true, plus: true, later: 'Not now', laterAttrs: { 'data-later': '' }, onLater: () => pressed.push('later') }, (host) => {
        assert(host.querySelector('[data-kite-fly-line]').disabled && host.querySelector('[data-kite-plus]').textContent === 'Plus', host.innerHTML);
        host.querySelector('[data-kite-fly-line]').click();
        host.querySelector('[data-later]').click();
    });
    await shown(FlightNext, { name: 'Next: learn the alto', label: 'Learn it', drawn: 'learn', href: '/songs/x/alto', attrs: { 'data-kite-song': '' }, onGo: (event) => (event.preventDefault(), pressed.push('learn')) }, (host) => {
        const link = host.querySelector('a[data-kite-song]');
        assert(link.getAttribute('href') === '/songs/x/alto' && !link.hasAttribute('disabled') && !link.hasAttribute('type'), link.outerHTML);
        link.click();
    });
    await shown(FlightNext, { name: 'Making your AI choir', what: '2 of 4', drawn: 'voices', done: 0.5 }, (host) => {
        assert(host.querySelector('[role=status]') && !host.querySelector('button, a') && host.innerHTML.includes('width: 50%'), host.innerHTML);
    });
    assert(pressed.join() === 'line,later,learn', pressed.join());
});

test('flight share: the link has its Copy, and the video its picture, its line and one button', async () => {
    const asked = [];
    for (const copied of [false, true]) {
        await shown(FlightLink, { url: 'https://stackapella.com/h/abc', copied, onCopy: () => asked.push('copy'), onStop: () => asked.push('stop') }, (host) => {
            assert(host.querySelector('input').value === 'stackapella.com/h/abc' && (host.querySelector('[role=status]').textContent !== '') === copied, host.innerHTML);
            host.querySelector(copied ? '[data-share-stop]' : '[data-share-copy]').click();
        });
    }
    await shown(FlightLink, { url: 'https://stackapella.com/h/abc', sheet: true, onSend: () => asked.push('send') }, (host) => {
        const [first, second] = host.querySelectorAll('button');
        assert(first.matches('[data-share-sheet]') && second.matches('[data-share-copy].is-line'), 'on a phone its own share sheet comes first, then Copy');
        first.click();
    });
    for (const canShare of [false, true]) {
        await shown(FlightSend, { sms: 'sms:?&body=x', mail: 'mailto:?x', x: 'https://x.test/', bluesky: 'https://b.test/', canShare }, (host) => {
            assert(host.querySelectorAll('a').length === 4 && !!host.querySelector('[data-share-more]') === canShare, host.innerHTML);
        });
    }
    await shown(FlightFilm, { seen: '/icons/fly/lands/sea.webp', time: '54 seconds', access: 'owned', onMake: () => asked.push('make') }, (host) => {
        assert(host.querySelectorAll('button, input, select').length === 1, 'one button, and nothing to choose');
        host.querySelector('[data-save-video]').click();
    });
    // Theirs, their first (said, with no Plus mark), or Plus's (marked, with nothing said).
    for (const [access, plus, free] of [['owned', false, false], ['free', false, true], ['locked', true, false]]) {
        await shown(FlightFilm, { time: '54 seconds', access }, (host) => {
            assert(host.querySelector('[data-save-video]').textContent.includes('Plus') === plus && !!host.querySelector('[data-film-free]') === free, `${access}: ${host.innerText}`);
        });
    }
    // The short one makes itself: no button until it's there, and the whole song under it, one quiet line. Not theirs to have, it's the one button with Plus's mark.
    await shown(FlightFilm, { time: '54 seconds', access: 'free', short: '16 seconds', percent: 40, onMake: () => asked.push('make'), onWhole: () => asked.push('whole') }, (host) => {
        assert(host.querySelectorAll('button').length === 1 && host.querySelector('[role=progressbar]').getAttribute('aria-valuenow') === '40' && host.querySelector('[data-film-free]') && host.innerText.includes('16'), host.innerText);
        host.querySelector('[data-save-whole]').click();
    });
    await shown(FlightFilm, { time: '54 seconds', access: 'locked', short: '16 seconds' }, (host) => {
        assert(!host.querySelector('[role=progressbar]') && host.querySelector('[data-save-video]').textContent.includes('Plus') && host.querySelector('[data-save-whole]'), host.innerText);
    });
    assert(asked.join() === 'copy,stop,send,make,whole', asked.join());
});

test('flight ways: a flight\'s still has the plane under the play sign and to the left of the words, on a phone, a computer and a phone on its side', () => {
    const plane = (x, y) => ({ left: x - 0.05, right: x + 0.05, top: y - 0.03, bottom: y + 0.03 });
    for (const [width, height, x] of [[585, 1266, 0.19], [585, 1266, 0.24], [1440, 900, 0.3], [1440, 900, 0.5], [1266, 585, 0.25]]) {
        for (const y of [0.3, 0.45, 0.6, 0.7]) {
            const box = stillBox(plane(x, y), { width, height });
            assert(box && box.x >= 0 && box.y >= -1e-6 && box.x + box.wide <= width + 1e-6 && box.y + box.tall <= height + 1e-6, `${width} by ${height}, ${y}: ${JSON.stringify(box)}`);
            const down = (y * height - box.y) / box.tall;
            assert(box.x <= (x - 0.05) * width && box.x + box.wide >= (x + 0.05) * width, `${width} by ${height}, ${y}: a wing cut off`);
            assert(Math.abs(down - 0.55) < 0.01 && Math.abs(box.wide / box.tall - 9 / 16) < 1e-9, `${down} down, ${box.wide} by ${box.tall}`);
        }
    }
    assert(stillBox(plane(0.3, 0.05), { width: 585, height: 1266 }) === null && stillBox(plane(0.02, 0.5), { width: 585, height: 1266 }) === null, 'by the edge: the next ring');
    // A computer's larger plane, by its own measure: air round its ring in Share's strip at the middle heights, and a high or low one kept only until a roomier comes.
    const large = (y) => stillBox({ left: 0.434, right: 0.566, top: y - 0.07, bottom: y + 0.07 }, { width: 1440, height: 900 }).roomy;
    assert([0.4, 0.5, 0.65].every(large) && ![0.25, 0.3, 0.75].some(large), 'room round the ring');
});

test('flight share: a guest sees their flight, what a link of it is and the account it takes; the video, which takes none, only where it can be made', async () => {
    const asked = [];
    for (const film of [false, true]) {
        await shown(FlightGuest, { seen: '/icons/fly/lands/sea.webp', film, onMake: () => asked.push('account'), onFilm: () => asked.push('film') }, (host) => {
            assert(host.querySelector('[data-share-seen] img') && host.querySelectorAll('button, a').length === (film ? 2 : 1), host.innerHTML);
            assert(!!host.querySelector('[data-share-just-video]') === film, `film ${film}: ${host.innerText}`);
            host.querySelector('[data-share-signup]').click();
            host.querySelector('[data-share-just-video]')?.click();
        });
    }
    assert(asked.join() === 'account,account,film', asked.join());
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
