// The end's one paper (js/flight-one-paper.js): the end card itself, small while its rings are counted and their gold fills its stars, then drawn down; and the
// same sheet in a saved video (js/flight-film-paper.js).
import { countSteps, readAt } from '/js/flight-count.js';
import { filmPaper } from '/js/flight-film-paper.js';
import { cupOf, drawnDown, fallen, FALLS, filledAt, goldOf, onePaper } from '/js/flight-one-paper.js';
import { starRow } from '/js/flight-star.js';
import { opensAt } from '/js/flight-victory.js';
import { assert, test } from './harness.js';

const MANY = [1, 2, 3, 5, 17, 24, 28, 60, 190];
const frames = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise((next) => requestAnimationFrame(next)); };

/** A card as the game's and the page's are, in a sky of its own. */
async function laid({ caught = 17, won = 2, title = 'Amazing Grace', width = 390, opened } = {}) {
    if (!document.querySelector('link[data-one-paper]')) {
        const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/css/flight.css' });
        css.dataset.onePaper = '';
        await new Promise((there) => { css.onload = css.onerror = there; document.head.append(css); });
    }
    const sky = document.body.appendChild(document.createElement('section'));
    sky.className = 'fs-page';
    Object.assign(sky.style, { position: 'fixed', left: 0, top: 0, width: `${width}px`, height: '700px', overflow: 'hidden' });
    sky.innerHTML = `<div class="fs-end" style="display: flex"><div class="fly-sheet" style="position: relative; box-sizing: border-box; width: 100%"><p class="fly-title" data-late></p>
        <p data-told="rings"><span class="fly-tally" data-most="${caught}"><span data-tally style="display: inline-block">${caught}</span></span> of ${caught} rings</p><button>On</button></div></div>`;
    sky.querySelector('.fly-title').textContent = title;
    const wrap = sky.firstChild;
    wrap.prepend(starRow(won, 60));
    let seconds = 0;
    const paper = onePaper({ wrap, caught, since: () => seconds, opened, foot: () => true });
    return { sky, wrap, card: wrap.querySelector('.fly-sheet'), tally: wrap.querySelector('[data-tally]'), late: wrap.querySelector('[data-late]'), paper, at: async (when) => { seconds = when; await frames(); } };
}

test('one paper: the gold is all of the rings caught, none of it down before its ring has opened, and the last star full with the last', () => {
    for (const caught of MANY) for (const won of [1, 2, 3]) {
        const gold = goldOf(caught);
        assert(Math.abs(gold.reduce((sum, { share }) => sum + share, 0) - 1) < 1e-9 && gold.length === countSteps(caught).length, `${caught}: all of it`);
        let was = Array(won).fill(0);
        for (let t = 0; t < 5; t += 1 / 60) {
            const now = filledAt(gold, t, won);
            assert(now.every((level, i) => level >= was[i] && level <= 1 && (!i || !level || now[i - 1] === 1)), `${caught}, ${won}: one after another, never back: ${now} after ${was}`);
            assert(t > opensAt(0, caught) + FALLS || now.every((level) => !level), `${caught}: gold before the first ring's is down`);
            was = now;
        }
        assert(was.every((level) => level === 1), `${caught}, ${won}: full, ${was}`);
        assert(gold.every((drop) => cupOf(drop, caught, won) < won), 'each into a star it won');
        assert(filledAt(gold, readAt(caught) + 0.3, won).at(-1) === 1, `${caught}: full as the sheet opens`);
    }
});

test('one paper: a ring\'s gold goes from where it opened to its star, and the sheet is drawn down once', () => {
    const [from, to] = [{ x: 200, y: 60 }, { x: 90, y: 600 }];
    const [out, down] = [fallen(0, from, to, 1), fallen(1, from, to, 1)];
    assert(out.x === 200 && out.y === 60 && !out.alpha && Math.abs(down.x - 90) < 1e-9 && Math.abs(down.y - 600) < 1e-9 && !down.alpha, JSON.stringify([out, down]));
    let was = drawnDown(-1);
    assert(!was.down && !was.glides && !was.words && !was.whole, 'closed');
    for (let t = 0; t < 1.3; t += 1 / 60) {
        const now = drawnDown(t);
        assert(['down', 'glides', 'words'].every((key) => now[key] >= was[key]), `back at ${t}`);
        was = now;
    }
    assert(was.down === 1 && was.glides === 1 && was.words === 1 && was.whole, 'and whole');
});

test('one paper: small it holds the stars and the number alone, stays where it is while it counts, and opens into the very same card', async () => {
    const { sky, wrap, card, tally, late, paper, at } = await laid();
    try {
        const whole = () => { const r = card.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(); };
        await at(opensAt(0, 17) - 0.3);
        assert(wrap.style.opacity === '0' && tally.textContent === '1', 'nothing before the first ring, and never a 0');
        await at(1.8);
        const small = whole();
        const early = Number(tally.textContent);
        assert(late.style.opacity === '0' && wrap.style.opacity === '1', 'the song\'s name waits');
        assert(sky.querySelectorAll('.fs-end ~ div > div').length === countSteps(17).length, 'a drop for each number');
        await at(2.6);
        assert(Number(tally.textContent) > early && whole() === small, `counts and never moves: ${tally.textContent}, ${whole()} was ${small}`);
        await at(readAt(17));
        assert(tally.textContent === '17' && [...wrap.querySelectorAll('[data-paint]')].every((paint) => paint.style.clipPath), 'the last ring');
        await at(readAt(17) + 1.2);
        await new Promise((done) => paper.open(done));
        assert([wrap, card, tally, late, wrap.querySelector('[data-told]')].every((el) => !el.style.transform && !el.style.clipPath && !el.style.opacity), 'nothing of it is left on the card');
        await frames();
        assert(wrap.childElementCount === 2 && sky.childElementCount === 1, 'nor beside it');
    } finally {
        paper.off();
        sky.remove();
    }
});

test('one paper: a number of one digit is in the middle of the small sheet too, with its words', async () => {
    const { sky, card, tally, paper, at } = await laid({ caught: 24, won: 3 });
    try {
        const says = tally.closest('p');
        // The number's own place, as the app's sheet has it (input.css, `.fly-tally`): the page's own has none.
        card.append(Object.assign(document.createElement('style'), { textContent: '.fly-tally { display: inline-grid; justify-items: end; font-variant-numeric: tabular-nums; } .fly-tally::before { content: attr(data-most); visibility: hidden; } .fly-tally::before, .fly-tally > span { grid-area: 1 / 1; }' }));
        says.style.textAlign = 'center';
        card.style.paddingBottom = '40px'; // laid out again, so it's measured with that place
        await frames(4);
        const off = () => {
            const words = document.createRange();
            words.selectNodeContents(says);
            const sheet = card.getBoundingClientRect();
            return (tally.getBoundingClientRect().left + words.getBoundingClientRect().right) / 2 - sheet.left - sheet.width / 2;
        };
        const ten = countSteps(24).find(({ n }) => n > 9).at;
        for (const when of [ten - 0.02, readAt(24) + 1]) {
            await at(when);
            assert(Math.abs(off()) < 1.5, `${tally.textContent}: ${off()} px from the middle`);
        }
        assert(tally.textContent === '24');
    } finally {
        paper.off();
        sky.remove();
    }
});

test('one paper: a tap brings the card whole at once, whatever it was doing', async () => {
    for (const opening of [false, true]) {
        const { sky, wrap, card, tally, paper, at } = await laid({ caught: 24, won: 3, title: 'Joshua Fit the Battle of Jericho and the Walls Came Tumbling Down' });
        try {
            await at(1.6);
            if (opening) {
                paper.open(() => assert(false, 'hurried, and told as if it had opened by itself'));
                await frames(8);
            }
            paper.off();
            paper.off();
            assert(tally.textContent === '24' && !card.style.clipPath && !wrap.style.transform && wrap.childElementCount === 2 && sky.childElementCount === 1, `opening ${opening}: ${tally.textContent}`);
        } finally {
            sky.remove();
        }
    }
});

test('one paper: a card that grows while it counts, and a picture that is lost, leave it whole', async () => {
    const { sky, wrap, card, tally, paper, at } = await laid({ caught: 12, won: 1 });
    try {
        await at(2);
        card.append(Object.assign(document.createElement('p'), { textContent: 'New badge' })); // it comes while the rings are counted
        await frames(4);
        assert(wrap.querySelectorAll('[aria-hidden] > div').length >= 4 && card.style.clipPath.startsWith('inset'), 'measured again');
        await at(null);
        assert(tally.textContent === '12', 'with no picture all of them are told');
        await new Promise((done) => paper.open(done));
        assert(!card.style.clipPath, 'and it opens');
    } finally {
        paper.off();
        sky.remove();
    }
});

test('one paper: a saved video draws it small, then whole, inside the picture, with any title', () => {
    const seen = (g, y0, y1) => {
        const { data, width } = g.getImageData(0, y0, 1080, y1 - y0);
        let [left, right, low] = [width, 0, 0];
        for (let i = 3; i < data.length; i += 4) if (data[i] > 200) {
            const at = (i - 3) / 4;
            [left, right, low] = [Math.min(left, at % width), Math.max(right, at % width), Math.max(low, Math.floor(at / width))];
        }
        return { left, right, low };
    };
    for (const title of ['Row', 'Bist du bei mir, geh ich mit Freuden zum Sterben und zu meiner Ruh']) for (const won of [1, 3]) {
        const paper = filmPaper({ said: (n) => `${n} de 28 aros`, caught: 28, won, title, width: 1020 });
        const g = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }).getContext('2d', { willReadFrequently: true });
        const look = (seconds) => {
            g.clearRect(0, 0, 1080, 1920);
            paper.draw(g, { x: 540, top: 1230, seconds, sees: { width: 1080, height: 1920 }, opened: () => ({ x: 0.5, y: 0.2 }) });
            return seen(g, 1000, 1920);
        };
        assert(look(opensAt(0, 28) - 0.4).right === 0, `${title}: nothing before the first ring`);
        const [small, whole] = [look(2.4), look(6)];
        assert(small.right - small.left < whole.right - whole.left && small.low < whole.low, `${title}: ${JSON.stringify([small, whole])}`);
        assert(whole.left >= 20 && whole.right <= 1060 && whole.low < 740, `${title}: inside: ${JSON.stringify(whole)}`);
    }
    { // words far wider than any we have, as a face that hasn't come may draw them: still inside the small sheet
        const g = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }).getContext('2d', { willReadFrequently: true });
        const wide = (said) => {
            g.clearRect(0, 0, 1080, 1920);
            filmPaper({ said, caught: 28, won: 3, title: 'Row', width: 1020 }).draw(g, { x: 540, top: 1230, seconds: 2.4, sees: { width: 1080, height: 1920 }, opened: () => ({ x: 0.5, y: 0.2 }) });
            return [seen(g, 1230, 1290), seen(g, 1230, 1800)].map(({ left, right }) => right - left); // its top edge, where no words are, and all of it
        };
        for (const said of [(n) => `${n} of 28 rings`, (n) => `${n} von 28 wunderbaren goldenen Ringen eingesammelt`]) {
            const [paper, all] = wide(said);
            assert(paper > 300 && all <= paper + 12, `${said(28)}: the paper ${paper} px, all of it ${all}`);
        }
    }
    const none = filmPaper({ said: (n) => `${n} of 28 rings`, caught: 0, won: 1, title: 'Row', width: 1020 });
    const g = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }).getContext('2d');
    none.draw(g, { x: 540, top: 1230, seconds: 4, sees: { width: 1080, height: 1920 } });
    assert(seen(g, 1000, 1920).low > none.small * 0.74 + 230, 'nothing caught: the whole sheet, and no show');
});
