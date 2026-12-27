// A song in lanes (Hillel's drawings of 2026-12-24, "The painted pages"): each part a lane, each note a block as long as
// it's held and as high as it's sung, its word on it. A page of lanes is two whole bars (the first has the upbeat too),
// or one in a song whose bars are full of notes, or whose first two would leave a word out. Only the blocks and the pages are made here: the song page's card
// (js/public/score.js) and a part page's player (js/public/part-lanes.js) lay them out, turn them and light them.
// The card's first page is also written by the server (App\Support\Pages\SongLanes), the same blocks at the same places,
// so it's there before any script: change one and change the other (tests/lanes.test.js and SongLanesTest hold the same
// song to the same numbers).

import { bars } from '../bars.js';

const EPS = 1e-6;
/** More notes than this in one part's page of two bars, and the song shows a bar at a time. */
export const DENSE = 14;
/** A phone's lane, in pixels: where each word stands is worked out for it, unless a player says its own is wider. */
export const PHONE = 290;
/** How far to either side of its note a word may stand to clear the next one, in pixels (`ln-back`, `ln-on`: css/paper-kit.css). */
const ASIDE = 6;

const round = (n) => Math.round(n * 100) / 100;
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const notesOf = (part) => (part?.guide?.notes ?? []).filter((n) => Number.isFinite(n.pitch));

/** A syllable as its block says it: its joining hyphens left off ("maz-" is "maz"). */
export const syllable = (lyric) => String(lyric ?? '').replace(/^[-_\s]+|[-_\s]+$/g, '');

function group(all, per) {
    const pickup = all.length > 1 && all[0].upbeat ? 1 : 0;
    const pages = [];
    for (let i = 0; i < Math.max(1, all.length - pickup); i += per) {
        const shown = all.slice(i + (i ? pickup : 0), i + pickup + per);
        pages.push({ from: shown[0].start, to: shown.at(-1).start + shown.at(-1).beats, first: i + 1, last: Math.min(i + per, all.length - pickup) });
    }
    return pages;
}

/**
 * The song's pages: `[{ from, to, first, last }]`, `from` and `to` in beats, `first` and `last` its whole bars, counted
 * from 1. `per` is how many bars a page holds (default: two, or one for a song full of notes). `words` is a lane's
 * width in pixels: a page then holds a bar less where a word of the first one would have no room in it (besideNotes).
 */
export function lanePages(template, { per = null, words = 0 } = {}) {
    const end = Math.max(0, ...(template?.parts ?? []).flatMap((p) => notesOf(p).map((n) => n.beat + n.length)));
    if (!end) return [];
    const all = bars(template, end);
    if ((template.pickupBeats ?? 0) > EPS) all[0].upbeat = true;
    const wordless = ([page]) => words > 0 && template.parts.some((p) => besideNotes(laneBlocks(p, page), words).some((c) => c.startsWith('ln-off')));
    if (per) return per > 1 && wordless(group(all, per)) ? group(all, per - 1) : group(all, per);
    const two = group(all, 2);
    const full = template.parts.some((p) => two.some((page) => notesOf(p).filter((n) => n.beat >= page.from - EPS && n.beat < page.to - EPS).length > DENSE));
    return full || wordless(two) ? group(all, 1) : two;
}

/**
 * A part's blocks on one page: `[{ beat, length, x, w, y, word }]`: `x` and `w` in percent of the page's width, `y` from
 * 0 (the part's highest note) to 1 (its lowest). A note held over from the page before has its rest here, without its
 * word, and each piece keeps only the beats it's seen for.
 */
export function laneBlocks(part, page) {
    const notes = notesOf(part);
    const high = Math.max(...notes.map((n) => n.pitch));
    const span = Math.max(5, high - Math.min(...notes.map((n) => n.pitch)));
    const wide = page.to - page.from;
    return notes
        .filter((n) => n.beat < page.to - EPS && n.beat + n.length > page.from + EPS)
        .map((n) => {
            const from = Math.max(n.beat, page.from);
            const length = Math.min(n.beat + n.length, page.to) - from;
            return { beat: round(from), length: round(length), x: round(((from - page.from) / wide) * 100), w: round((length / wide) * 100), y: round((high - n.pitch) / span), word: n.beat < page.from - EPS ? '' : syllable(n.lyric) };
        });
}

/**
 * Where each word of a page's blocks stands, a class for each: '' on its note; else beside it where the lane is narrow, under it or
 * (`ln-over`) over it, a little back or on where that clears the next (`ln-back`, `ln-on`), or `ln-off`, left off, where it would run into the notes or words next to it. `ln-r1` to `ln-r5` say how wide a lane
 * gives it its room on the note after all (css/paper-kit.css). Worked out for a phone's lane, 60 pixels tall, or one `lane` pixels wide; a word is never cut. The server says the
 * same (SongLanes::beside).
 */
export function besideNotes(blocks, lane = PHONE) {
    const left = (b) => (b.x / 100) * lane;
    const top = (b) => 5 + b.y * 20;
    const placed = [];
    return blocks.map((b, i) => {
        const letters = [...b.word].length;
        const need = letters && b.w > 0 ? (letters * 8 + 5) / (b.w / 100) : 0;
        if (need <= (270 * lane) / PHONE) return '';
        const room = need <= 330 ? 'ln-r1' : need <= 440 ? 'ln-r2' : need <= 560 ? 'ln-r3' : need <= 700 ? 'ln-r4' : need <= 900 ? 'ln-r5' : 'ln-r0';
        const middle = left(b) + ((b.w / 100) * lane - 3) / 2;
        const sides = b.y >= 0.5 ? [true, false] : [false, true];
        for (const [over, aside] of sides.flatMap((side) => [[side, 0], [side, -ASIDE], [side, ASIDE]])) {
            const [from, to] = [middle + aside - letters * 3.5, middle + aside + letters * 3.5];
            const at = top(b) + (over ? -15 : 31);
            if (at < 0 || at + 14 > 60 || from < -6 || to > lane + 6) continue;
            const hits = blocks.some((o, j) => j !== i && Math.min(to, left(o) + (o.w / 100) * lane - 3) - Math.max(from, left(o)) > 3 && Math.min(at + 14, top(o) + 30) - Math.max(at, top(o)) > 3)
                || placed.some((p) => Math.min(to, p.to) - Math.max(from, p.from) > -3 && Math.min(at + 14, p.at + 14) - Math.max(at, p.at) > 2);
            if (hits) continue;
            placed.push({ from, to, at });
            return `${over ? 'ln-over ' : ''}${aside ? (aside < 0 ? 'ln-back ' : 'ln-on ') : ''}${room}`;
        }
        return `ln-off ${room}`;
    });
}

/** The same blocks as markup, for one page of one lane; the player lights each by its beat (js/public/mixer.js). */
export function laneHtml(part, page, index, shown = false, lane = PHONE) {
    const all = laneBlocks(part, page);
    const beside = besideNotes(all, lane);
    const blocks = all.map((b, i) => `<i data-beat="${b.beat}" data-length="${b.length}" style="--x:${b.x}%;--w:${b.w}%;--y:${b.y}">${beside[i] ? `<b class="${beside[i]}">${escape(b.word)}</b>` : escape(b.word)}</i>`);
    return `<span class="ln-page" data-system="${index}"${shown ? '' : ' hidden'}>${blocks.join(' ')}</span>`;
}

/**
 * A part's whole song as the blocks of a lane that moves under its red line, `beats` long: the same markup the server writes for the
 * opening line (components/site/mixer, LineLanes::fits). `wide` is a beat's width in pixels at its narrowest: a word longer than its
 * note stands under it, or over it on the lane's lower half.
 */
export function stripHtml(part, beats, wide = 38) {
    if (!part) return '';
    return laneBlocks({ guide: part.guide ?? { notes: part.notes ?? [] } }, { from: 0, to: beats }).map((b) => {
        const word = [...b.word].length * 8 + 4 <= b.length * wide ? escape(b.word) : `<b${b.y >= 0.5 ? ' class="ln-over"' : ''}>${escape(b.word)}</b>`;
        return `<i data-beat="${b.beat}" data-length="${b.length}" style="--x:${b.x}%;--w:${b.w}%;--y:${b.y}">${word}</i>`;
    }).join('');
}
