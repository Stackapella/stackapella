// The lettering and the paper of Fly the Song (js/flight-paper.js; docs/design-rules.md, "The game's lettering").
import { CARD, flightFaces, HEAD, HEAD_WEIGHT, INK, PAPER, paperOn, RED, SONG, SONG_WEIGHT, titleOn } from '/js/flight-paper.js';
import { assert, test } from './harness.js';

const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
const alphaAt = (g, x, y) => g.getImageData(x, y, 1, 1).data[3];
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

test('flight paper: the two faces come from our own address, with lining figures and every letter of English, Spanish and German', async () => {
    // The app's stylesheet names them; this page has none of its own, so it's given just those rules.
    const rules = (await (await fetch('/css/app.css')).text()).match(/@font-face\{[^}]*Alegreya[^}]*\}/g) ?? [];
    assert(rules.length === 2, `the stylesheet names both: ${rules.length}`);
    document.head.append(Object.assign(document.createElement('style'), { textContent: rules.join('') }));
    assert((await flightFaces()) === true, 'both came');
    const g = canvas(10, 10);
    const missing = (font, text) => [...text].filter((letter) => !document.fonts.check(font, letter));
    for (const font of [`${HEAD_WEIGHT} 40px Alegreya`, `${SONG_WEIGHT} 40px "Alegreya Sans"`]) {
        assert(!missing(font, 'áéíóúüñÁÉÍÓÚÜÑ¿¡äöüÄÖÜßẞ“”‘’„‚–…€·').length, `${font}: ${missing(font, 'áéíóúüñÁÉÍÓÚÜÑ¿¡äöüÄÖÜßẞ“”‘’„‚–…€·')}`);
        g.font = font;
        const tops = [...'0123456789'].map((figure) => g.measureText(figure).actualBoundingBoxAscent);
        assert(Math.max(...tops) - Math.min(...tops) < 2, `${font}: the figures stand level, ${tops.map(Math.round)}`);
    }
    assert(HEAD.includes('Figtree') && SONG.includes('Figtree'), 'the app\'s own face stands in');
});

test('flight paper: its colors read, 4.5 to 1 or better, and the paper is solid', () => {
    for (const color of [INK, RED, '#5c4a46', '#6f5c54']) assert(contrast(color, PAPER) >= 4.5, `${color}: ${contrast(color, PAPER).toFixed(2)}`);
    assert(CARD.background === PAPER && /^#[\da-f]{6}$/.test(PAPER), 'nothing of the sky through it');
});

test('flight paper: the card\'s edge is the same paper, and a sheet on a canvas is drawn once', async () => {
    for (const name of ['paper-edge', 'paper-torn']) {
        const edge = await (await fetch(`/icons/fly/${name}.svg`)).text();
        assert(edge.includes(`fill="${PAPER}"`), `${name}: one paper`);
    }
    const g = canvas(400, 200);
    const before = Path2D.prototype.closePath;
    let drawn = 0;
    Path2D.prototype.closePath = function closePath() {
        drawn += 1;
        return before.call(this);
    };
    try {
        for (let i = 0; i < 5; i++) paperOn(g, { x: 200, y: 50, w: 251, h: 93, k: 0.5, seed: 9 });
    } finally {
        Path2D.prototype.closePath = before;
    }
    assert(drawn === 1, `${drawn} times`);
    assert(alphaAt(g, 200, 90) === 255 && alphaAt(g, 200, 195) === 0 && alphaAt(g, 20, 90) === 0, 'where it is asked for');
    assert([...g.getImageData(200, 90, 1, 1).data].slice(0, 3).join() === '248,241,226', 'its color');
});

test('flight paper: a title fits its sheet, however long, and is as large as it can be', () => {
    const height = (title, width = 1020) => {
        const g = canvas(1080, 1400);
        const tall = titleOn(g, { title, line: '28 of 28 rings', x: 540, top: 40, width });
        assert(alphaAt(g, 540, 60) === 255 && alphaAt(g, 540, Math.round(tall) + 30) === 255, `${title}: on paper`);
        // Its shadow may reach a little further, the paper never.
        for (const y of [60, 160, 260]) assert(alphaAt(g, 4, y) < 26 && alphaAt(g, 1076, y) < 26, `${title}: inside the picture`);
        return tall;
    };
    const [short, long, longest] = ['Amazing Grace', 'Joshua Fit the Battle of Jericho', 'Bist du bei mir, geh ich mit Freuden zum Sterben und zu meiner Ruh'].map((title) => height(title));
    assert(short < 300 && long > short && longest < 480, `${short} ${long} ${longest}`);
    height('Donaudampfschifffahrtsgesellschaftskapitänslied');
});
