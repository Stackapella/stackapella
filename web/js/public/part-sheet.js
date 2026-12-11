// A song part page's sheet music (Hillel, 2026-11-18: "there should be an option to change the view to sheet music";
// his choices: your part with the tune cued, and a small toggle on the lane). The part engraved on its own staff by the
// song page's engraver (js/engrave.js), the tune greyed above it when the part isn't the tune, on the song page's paper
// (.s-score-paper: white with dark ink in a light theme, a dark sheet in a dark one). It fills the lane's box, over the
// lane, and follows the lane's time: each note and its word light in the part's colour as they sound, and the sheet
// scrolls to the line being sung. On a phone it turns pages instead (Hillel, 2026-12-10; js/score-pages.js): as many whole
// lines as fit the box, ending where a phrase does, turning as the page's last note sounds, or by a swipe, with a quiet
// page count. Nothing keeps time here: the lane's 'time' events (the audio clock) drive it.
// Tested in tests/flows/part_player.py.

import { engrave, glyphDefs } from '../engrave.js';
import { onSwipe, pageForNote, pageOfSystem, pagesOf, phraseEnds, spansOf } from '../score-pages.js';

const WIDE = { page: 820, perSystem: 4 }; // a tablet or desktop: four bars a line
const NARROW = { page: 430, perSystem: 2, fullFirst: true }; // a phone: two bars a line, at a size to read, the first line too (a pickup's line would put every later line's end mid-phrase, and its pages with them)
const EPSILON = 1e-6;

/** Mounts the sheet in `holder` (inside the lane's box) for `part`, following `lane`. Returns { show(on), shown() }. */
export function mountPartSheet(holder, { lane, part }) {
    const wide = window.matchMedia('(min-width: 640px)');
    const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let template = null;
    let marks = []; // { el, from, to, system } in the song's beats
    let current = -1; // the system the music is in
    let on = false;
    let drawing = null;
    let pages = []; // on a phone: [[first, last], ...] lines a page
    let spans = [];
    let page = -1; // the page shown

    function draw() {
        if (!template) return;
        const size = wide.matches ? WIDE : NARROW;
        const made = engrave(template, { partKeys: [part], cue: true, names: false, nameOf: () => '', page: size.page, perSystem: size.perSystem, fullFirst: !!size.fullFirst });
        holder.innerHTML = made.systems.map((sys, i) => `<div data-system="${i}">${sys.svg}</div>`).join('');
        for (const svg of holder.querySelectorAll('svg')) {
            svg.style.display = 'block';
            svg.style.width = '100%';
            svg.style.height = 'auto';
        }
        marks = [...holder.querySelectorAll('[data-beat]')].map((el) => {
            const from = Number(el.dataset.beat);
            return { el, from, to: from + Number(el.dataset.length ?? 0), system: Number(el.closest('[data-system]')?.dataset.system ?? 0) };
        });
        paginate();
        current = -1;
        light(lane.time());
    }

    /** A phone's pages, once the sheet is in its box (one page, and the box scrolls as before, on a wider screen). */
    function paginate() {
        fit(null); // the box at its own height while it's measured
        const lines = [...holder.querySelectorAll(':scope > [data-system]')];
        lines.forEach((el) => (el.hidden = false)); // measured whole, as a page may have hidden them
        spans = spansOf(lines);
        pages = wide.matches || !holder.clientHeight ? [] : pagesOf({ heights: lines.map((el) => el.getBoundingClientRect().height), room: holder.clientHeight - 60, spans, ends: phraseEnds(template) });
        if (pages.length < 2) pages = [];
        holder.toggleAttribute('data-pages', pages.length > 1);
        holder.querySelector('[data-page-count]')?.remove();
        if (pages.length) holder.insertAdjacentHTML('beforeend', '<p data-page-count style="margin:6px 0 0;text-align:end;font-size:12px;opacity:.6;font-variant-numeric:tabular-nums" aria-live="polite"></p>');
        if (pages.length) {
            // The box no taller than its tallest page (the coordinator, 2026-12-11: a page of two short lines left the card
            // half empty): each page laid out as it shows, its count included, and the tallest kept, so a turn never moves it.
            const count = holder.querySelector('[data-page-count]');
            count.textContent = `${pages.length} / ${pages.length}`; // i18n-ignore: numbers only (said by turnTo)
            const pad = parseFloat(getComputedStyle(holder).paddingBottom);
            let inside = 0;
            for (const [a, b] of pages) {
                lines.forEach((el, i) => (el.hidden = i < a || i > b));
                inside = Math.max(inside, count.getBoundingClientRect().bottom - holder.getBoundingClientRect().top + holder.scrollTop + pad);
            }
            lines.forEach((el) => (el.hidden = false));
            fit(Math.ceil(inside) + 2);
        }
        page = -1;
    }

    /** The sheet's box (the lane's) sized to `inside` px of sheet, when that's less than its own height; null for its own. */
    function fit(inside) {
        const box = holder.parentElement;
        box.style.height = '';
        if (inside === null) return;
        const own = box.clientHeight;
        const want = own - holder.clientHeight + inside; // the sheet's room, and the view toggle's row under it
        if (want < own) box.style.height = `${want}px`;
    }

    /** Page `index` shown, its lines only, and its count. */
    function turnTo(index) {
        if (!pages.length) return;
        page = Math.max(0, Math.min(pages.length - 1, index));
        const [a, b] = pages[page];
        holder.querySelectorAll(':scope > [data-system]').forEach((el, i) => {
            el.hidden = i < a || i > b;
        });
        const count = holder.querySelector('[data-page-count]');
        if (count) count.textContent = `${page + 1} / ${pages.length}`; // i18n-ignore: numbers only
        holder.scrollTop = 0;
    }

    /** The notes sounding at `seconds` lit (while it plays), and the line the song is at in view (paused too). */
    function light(seconds) {
        if (!template || !marks.length) return;
        const beat = seconds / (60 / template.tempo);
        let system = 0;
        let latest = null; // the last note begun
        for (const mark of marks) {
            const sounding = lane.playing() && beat >= mark.from - EPSILON && beat < mark.to - EPSILON;
            if (sounding !== mark.el.hasAttribute('data-lit')) mark.el.toggleAttribute('data-lit', sounding);
            if (mark.from <= beat + EPSILON) {
                system = Math.max(system, mark.system);
                if (!latest || mark.from >= latest.from) latest = mark;
            }
        }
        if (pages.length) {
            const want = latest ? pageForNote(pages, spans, latest.system, { beat: latest.from, length: latest.to - latest.from }) : pageOfSystem(pages, system);
            if (want !== current) {
                current = want;
                if (on) turnTo(want);
            }
            return;
        }
        if (system !== current) {
            current = system;
            const line = holder.querySelector(`[data-system="${system}"]`);
            if (on && line) holder.scrollTo({ top: Math.max(0, line.offsetTop - 12), behavior: still() ? 'auto' : 'smooth' });
        }
    }

    async function ready() {
        drawing ??= lane.template().then((t) => {
            template = t;
            if (!document.getElementById('eg-gClef')) document.body.insertAdjacentHTML('beforeend', glyphDefs());
            // The part's own colour for its lit notes, as the lane colours it (its place in the song, top to bottom).
            const voices = t.parts.filter((p) => p.kind !== 'instrument').map((p) => p.key);
            holder.classList.add(`s-v${Math.min(4, Math.max(0, voices.indexOf(part)) + 1)}`);
            draw();
        });
        return drawing;
    }

    onSwipe(holder, (step) => pages.length && turnTo(page + step));
    lane.on('time', ({ seconds }) => light(seconds));
    lane.on('state', () => light(lane.time()));
    wide.addEventListener('change', draw);

    return {
        show(next) {
            on = Boolean(next);
            holder.hidden = !on;
            if (!on) {
                fit(null); // the notes have the lane's own height
                return Promise.resolve();
            }
            return ready().then(() => {
                if (!wide.matches) paginate(); // drawn while hidden, or the box changed: its pages again, now it has a size
                current = -1;
                light(lane.time());
            });
        },
        shown: () => on,
    };
}
