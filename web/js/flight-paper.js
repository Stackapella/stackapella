// The lettering and the paper of Fly the Song (docs/design-rules.md, "The game's lettering"; Hillel, 2026-12-22: "go with font A, the paper
// cards"): one place for the game's screens, a shared flight's page (its own copy in server/resources/views/public/flight.blade.php), the
// picture and the video. Colors are named here, once.
//
// Two faces, each at one weight: Alegreya 800 for a title, a song's name and a card's question (HEAD); Alegreya Sans 700 for the words
// being sung and the line under a title (SONG). Buttons, links, fields and anything long to read stay in the app's own (UI), and so does
// the name Stackapella. Both faces are self-hosted (css/input.css) and fetched only where one is drawn. Until they come, or if they never
// do, the app's own face stands in, and nothing waits for them.

export const UI = "'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, -apple-system, sans-serif"; // i18n-ignore: the face
export const HEAD = `'Alegreya', ${UI}`; // i18n-ignore: the face
export const SONG = `'Alegreya Sans', ${UI}`; // i18n-ignore: the face
export const HEAD_WEIGHT = 800;
export const SONG_WEIGHT = 700;

export const PAPER = '#f8f1e2';
export const INK = '#3b2c2a'; // 11.8 to 1 on the paper
export const RED = '#b4472e'; // the line under a title: 4.8 to 1
const EDGE = 'rgba(150, 110, 70, 0.28)';
const SHADE = 'rgba(50, 30, 40, 0.22)';

const FACES = [`${HEAD_WEIGHT} 28px Alegreya`, `${SONG_WEIGHT} 26px "Alegreya Sans"`]; // i18n-ignore: the faces
let faces = null;
/** Asks for the two faces. Answers whether both came, and never fails: a caller draws in the app's own face until then. */
export function flightFaces() {
    faces ??= Promise.all(FACES.map((face) => document.fonts.load(face))).then((come) => {
        const both = come.every((found) => found.length > 0);
        if (!both) faces = null; // the stylesheet that names them isn't in yet: asked again the next time
        return both;
    }).catch((error) => {
        console.info('The game\'s lettering did not load: the app\'s own face stands in', error?.message ?? error);
        faces = null; // asked again the next time
        return false;
    });
    return faces;
}
/** The same for a picture or a video about to be drawn, which can't change its lettering later: waits, but never long. */
export const flightFacesSoon = (seconds = 3) => Promise.race([flightFaces(), new Promise((resolve) => setTimeout(resolve, seconds * 1000, false))]); // for lettering, never audio

/** A card on a page: solid, its edge a little uneven (web/icons/fly/paper-edge.svg, by tool/paper_edge.py), drawn once by the browser. */
export const CARD = {
    background: PAPER, color: INK, fontFamily: UI, letterSpacing: '0', textTransform: 'none', textShadow: 'none',
    border: '1px solid transparent', borderRadius: '15px', borderImage: "url('/icons/fly/paper-edge.svg') 20 / 20px / 5px round", boxShadow: '0 4px 9px rgba(50, 30, 40, 0.22)',
};

/** The type's two sizes on a page, in the reader's own text size: a card's heading and the line under it. The words and their count: flight-words.js. */
export const HEADING = { fontFamily: HEAD, fontWeight: HEAD_WEIGHT, fontSize: 'min(1.75rem, 10vw)', lineHeight: 1.1, letterSpacing: '0', textTransform: 'none', textShadow: 'none', textWrap: 'balance', overflowWrap: 'anywhere' };
export const SECOND = { fontFamily: SONG, fontWeight: SONG_WEIGHT, fontSize: '1.1875rem', lineHeight: 1.25, letterSpacing: '0', textTransform: 'none', textShadow: 'none' };

/** A sheet's outline, `w` by `h` with corners of `r`, cut by hand: out and in by up to a pixel or two at `k` 1 (a video 1080 wide). */
function outline(w, h, r, k, seed) {
    const [across, down, turn] = [w - 2 * r, h - 2 * r, (Math.PI / 2) * r];
    const round = (x, y, angle) => [x + r * Math.cos(angle), y + r * Math.sin(angle), Math.cos(angle), Math.sin(angle)];
    const legs = [
        [across, (s) => [r + s, 0, 0, -1]],
        [turn, (s) => round(w - r, r, s / r - Math.PI / 2)],
        [down, (s) => [w, r + s, 1, 0]],
        [turn, (s) => round(w - r, h - r, s / r)],
        [across, (s) => [w - r - s, h, 0, 1]],
        [turn, (s) => round(r, h - r, s / r + Math.PI / 2)],
        [down, (s) => [0, h - r - s, -1, 0]],
        [turn, (s) => round(r, r, s / r + Math.PI)],
    ];
    const long = legs.reduce((sum, [length]) => sum + length, 0);
    const n = Math.max(48, Math.round(long / (6 * k)));
    const out = (s) => k * (0.75 * Math.sin(s / (31 * k) + seed + Math.sin(s / (83 * k))) + 0.6 * Math.sin(s / (11.3 * k) + seed * 2.3 + 1.7 * Math.sin(s / (67 * k) + seed)) + 0.45 * Math.sin(s / (6.1 * k) + 2 * Math.sin(s / (37 * k))) + 0.6 * Math.sin(s / (140 * k) + seed * 4.1));
    const path = new Path2D();
    for (let i = 0; i < n; i++) {
        const s = (long * i) / n;
        let at = s;
        let leg = 0;
        while (leg < legs.length - 1 && at >= legs[leg][0]) at -= legs[leg++][0];
        const [x, y, dx, dy] = legs[leg][1](at);
        const o = out(s) * Math.min(1, i / 8, (n - i) / 8); // its two ends meet
        path[i ? 'lineTo' : 'moveTo'](x + dx * o, y + dy * o);
    }
    path.closePath();
    return path;
}

const cut = new Map(); // the sheets drawn so far, by size: a video asks for the same few on every frame
const KEPT = 12;
/**
 * A sheet of the game's paper on a canvas, its middle at `x` and its top at `y`, `w` by `h` px; `k` how large the picture is beside a video
 * 1080 wide. Drawn once with its shadows, then only laid down.
 */
export function paperOn(g, { x, y, w, h, radius = 34, k = 1, seed = 1 }) {
    const [wide, tall] = [Math.round(w), Math.round(h)];
    const r = Math.min(radius * k, tall / 2, wide / 2);
    const room = Math.ceil(34 * k);
    const key = [wide, tall, r, k, seed].join(' ');
    let sheet = cut.get(key);
    if (!sheet) {
        sheet = Object.assign(document.createElement('canvas'), { width: wide + 2 * room, height: tall + 2 * room });
        const c = sheet.getContext('2d');
        c.translate(room, room);
        const path = outline(wide, tall, r, k, seed);
        c.fillStyle = PAPER;
        for (const [drop, blur] of [[9, 20], [3, 3]]) {
            Object.assign(c, { shadowColor: SHADE, shadowOffsetY: drop * k, shadowBlur: blur * k });
            c.fill(path);
        }
        c.shadowColor = 'transparent';
        Object.assign(c, { strokeStyle: EDGE, lineWidth: 2 * k });
        c.stroke(path);
        if (cut.size >= KEPT) cut.delete(cut.keys().next().value);
        cut.set(key, sheet);
    }
    g.drawImage(sheet, Math.round(x - wide / 2) - room, Math.round(y) - room);
}

/** `text` in lines no wider than `width` in the font set on `g`, as even as they come: broken between words, never inside one. */
function linesIn(g, text, width) {
    const words = text.split(/\s+/).filter(Boolean);
    const within = (room) => words.reduce((lines, word) => {
        const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
        if (lines.length && g.measureText(longer).width <= room) lines[lines.length - 1] = longer;
        else lines.push(word);
        return lines;
    }, []);
    const first = within(width);
    let [low, high] = [width / 2, width];
    while (high - low > 8) {
        const room = (low + high) / 2;
        const wide = Math.max(...within(room).map((line) => g.measureText(line).width));
        if (within(room).length > first.length || wide > room) low = room;
        else high = room;
    }
    return first.length > 1 ? within(high) : first;
}

const CAP = 0.64; // a capital's height in either face, to the size
const digits = (most) => String(most).length;
export const wideOf = (g, said) => (typeof said === 'string' ? g.measureText(said).width : g.measureText(said.before).width + g.measureText(said.after).width + digits(said.most) * cellOf(g));
/** The widest digit in the font on `g`: a number that changes has a place of its own for each, so nothing round it moves. */
const cellOf = (g) => Math.max(...Array.from('0123456789', (one) => g.measureText(one).width));
/** Words with their middle at `x`; with a number's place left open in them (roundNumber, flight-count.js), that's answered, for `numberOn`. */
export function sayOn(g, said, x, y) {
    if (typeof said === 'string') return void g.fillText(said, x, y);
    const [from, cell] = [x - wideOf(g, said) / 2, cellOf(g)];
    const right = from + g.measureText(said.before).width + digits(said.most) * cell;
    g.textAlign = 'left';
    g.fillText(said.before, from, y);
    g.fillText(said.after, right, y);
    g.textAlign = 'center';
    return { right, y, cell, font: g.font, tall: CAP * parseFloat(g.font.match(/([\d.]+)px/)[1]) };
}
/** `n` in its place: each digit in its own, `size` times as large round the number's middle, `warm` of it still the red ink (0 to 1). */
export function numberOn(g, { right, y, cell, font, tall }, n, { size = 1, warm = 0, ink = INK } = {}) {
    const figures = [...String(n)].reverse();
    const seen = g.globalAlpha;
    g.save();
    Object.assign(g, { font, textAlign: 'center', textBaseline: 'alphabetic' });
    g.translate(right - (figures.length * cell) / 2, y - tall / 2);
    g.scale(size, size);
    for (const [color, much] of [[ink, 1], [RED, warm]]) {
        if (!much) continue;
        Object.assign(g, { fillStyle: color, globalAlpha: seen * much });
        figures.forEach((one, i) => g.fillText(one, ((figures.length - 1) / 2 - i) * cell, tall / 2));
    }
    g.restore();
}
/**
 * A title on its sheet of paper and one line under it in red (none: the title alone), from `top` down, its middle at `x`: the opening and the end of a video, and the
 * picture to send. The title is as large as fits in `width` px on two lines. `head`: px left free over it, for the stars that stand on its edge, and `least`, how wide the
 * sheet is at the least. `lay` and `say` put down the paper and the line, for who draws those apart (flight-film-paper.js). Answers its height, px.
 */
export function titleOn(g, { title, line, x, top, width, k = 1, seed = 2, head = 0, least = 0, lay = paperOn, say = sayOn }) {
    const inside = width - 130 * k;
    let [size, lines] = [0, []];
    for (const px of [122, 108, 94, 80, 66]) {
        size = px * k;
        g.font = `${HEAD_WEIGHT} ${size}px ${HEAD}`;
        lines = linesIn(g, title, inside);
        if (lines.length <= 2 && lines.every((text) => wideOf(g, text) <= inside)) break;
    }
    let widest = Math.max(...lines.map((text) => wideOf(g, text)));
    if (widest > inside) { // one word longer than the sheet: smaller still
        size *= inside / widest;
        g.font = `${HEAD_WEIGHT} ${size}px ${HEAD}`;
        widest = Math.max(...lines.map((text) => wideOf(g, text)));
    }
    let small = 53 * k;
    const second = () => (g.font = `${SONG_WEIGHT} ${small}px ${SONG}`);
    second();
    small *= line ? Math.min(1, inside / wideOf(g, line)) : 0;
    second();
    const under = line ? wideOf(g, line) : 0;
    const [edge, gap] = [58 * k, line ? 48 * k : 0];
    const height = head + 2 * edge + CAP * size + (lines.length - 1) * size * 1.04 + gap + CAP * small;
    g.save();
    Object.assign(g, { textAlign: 'center', textBaseline: 'alphabetic' });
    lay(g, { x, y: top, w: Math.max(widest + 130 * k, under + 130 * k, least), h: height, k, seed });
    g.fillStyle = INK;
    g.font = `${HEAD_WEIGHT} ${size}px ${HEAD}`;
    lines.forEach((text, i) => g.fillText(text, x, top + head + edge + CAP * size + i * size * 1.04));
    if (line) {
        g.fillStyle = RED;
        second();
        say(g, line, x, top + height - edge);
    }
    g.restore();
    return height;
}
