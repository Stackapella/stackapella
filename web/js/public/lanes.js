// A song in lanes (Hillel's drawings of 2026-12-24, "The painted pages"): each part a lane, each note a block as long as
// it's held and as high as it's sung, its word on it. A page of lanes is two whole bars (the first has the upbeat too),
// or one in a song whose bars are full of notes. Only the blocks and the pages are made here: the song page's card
// (js/public/score.js) and a part page's player (js/public/part-lanes.js) lay them out, turn them and light them.
// The card's first page is also written by the server (App\Support\Pages\SongLanes), the same blocks at the same places,
// so it's there before any script: change one and change the other (tests/lanes.test.js and SongLanesTest hold the same
// song to the same numbers).

import { bars } from '../theory.js';

const EPS = 1e-6;
/** More notes than this in one part's page of two bars, and the song shows a bar at a time. */
export const DENSE = 14;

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
 * from 1. `per` is how many bars a page holds (default: two, or one for a song full of notes).
 */
export function lanePages(template, { per = null } = {}) {
    const end = Math.max(0, ...(template?.parts ?? []).flatMap((p) => notesOf(p).map((n) => n.beat + n.length)));
    if (!end) return [];
    const all = bars(template, end);
    if ((template.pickupBeats ?? 0) > EPS) all[0].upbeat = true;
    if (per) return group(all, per);
    const two = group(all, 2);
    const full = template.parts.some((p) => two.some((page) => notesOf(p).filter((n) => n.beat >= page.from - EPS && n.beat < page.to - EPS).length > DENSE));
    return full ? group(all, 1) : two;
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

/** The same blocks as markup, for one page of one lane; the player lights each by its beat (js/public/mixer.js). */
export function laneHtml(part, page, index, shown = false) {
    const blocks = laneBlocks(part, page).map((b) => `<i data-beat="${b.beat}" data-length="${b.length}" style="--x:${b.x}%;--w:${b.w}%;--y:${b.y}">${escape(b.word)}</i>`);
    return `<span class="ln-page" data-system="${index}"${shown ? '' : ' hidden'}>${blocks.join(' ')}</span>`;
}
