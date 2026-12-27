// A song part page's lanes (Hillel's drawings, 2026-12-24): the tune's lane, faint, over your part's, taller, each note a
// block with its word on it (js/public/lanes.js), a few bars at a time, a red line where the music is through both. They follow the lane's time (js/embed/lane.js, the audio
// clock): each note of your part lights as it sounds, the tune's too while the others are heard, and the page turns with the
// music, or by a swipe; at rest the line stands where Play starts and your next note is ringed. A part that is the tune has its own lane alone. Under them, which bars these are and the tempo.
// Nothing keeps time here. Tested in tests/flows/part_player.py.

import { PHONE, laneHtml, lanePages } from './lanes.js';
import { onSwipe } from '../score-pages.js';

const EPSILON = 1e-6;
const attr = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const fill = (text, values) => String(text ?? '').replace(/:(\w+)/g, (match, k) => (k in values ? String(values[k]) : match));

/** What a computer's lane gives its part's name and its edges, in pixels (css/paper-songs.css). */
const NAMES = 186;

/** Mounts the lanes in `holder` for `part`, following `lane`; `bars` is the line that names them. 
 * `names` are the parts' names in the page's language; `seen` is a promise that the player is on the screen: the song isn't read for its lanes before then. Returns { show(on), mode(key) }. */
export function mountPartLanes(holder, { lane, part, names = {}, words = {}, bars = null, seen = Promise.resolve() }) {
    const wide = window.matchMedia('(min-width: 640px)');
    let template = null;
    let pages = [];
    let room = PHONE; // the lane's width, where each word stands is worked out for it
    let marks = []; // { el, from, to, page, mine } in the song's beats
    let page = 0; // the page shown
    let current = -1; // the page the music is in
    let heard = 'part'; // what's played: 'part', 'all' or 'sing'

    const color = (key) => Math.min(4, Math.max(0, template.parts.filter((p) => p.kind !== 'instrument').findIndex((p) => p.key === key)) + 1);

    function row(p, mine) {
        const own = mine ? words.hear : '';
        const name = names[p.key] ?? p.name;
        return `<div class="pl-lane s-v${color(p.key)}" data-lane="${mine ? 'mine' : 'tune'}">
            <span class="ln-name"><span class="ln-disc" aria-hidden="true">${attr(name.slice(0, 1))}</span><span class="ln-who"><b>${attr(name)}</b><small data-lane-note>${attr(own)}</small></span></span>
            <span class="ln-notes" aria-hidden="true">${pages.map((shown, i) => laneHtml(p, shown, i, i === page, room)).join('')}<span class="pl-line"></span></span>
        </div>`;
    }

    function draw() {
        if (!template) return;
        // Three bars across a computer, two on a phone; one where the bars are full of notes, a bar less where their words have no room (js/public/lanes.js).
        const usual = lanePages(template);
        const full = usual.length > 0 && usual[0].first === usual[0].last;
        room = wide.matches ? Math.max(PHONE, holder.clientWidth - NAMES) : PHONE;
        pages = lanePages(template, wide.matches ? { per: full ? 2 : 3, words: room } : { words: PHONE });
        page = 0;
        const mine = template.parts.find((p) => p.key === part);
        const tune = mine.melody ? null : template.parts.find((p) => p.melody);
        holder.innerHTML = (tune ? row(tune, false) : '') + row(mine, true);
        marks = [...holder.querySelectorAll('[data-beat]')].map((el) => {
            const from = Number(el.dataset.beat);
            return { el, from, to: from + Number(el.dataset.length), page: Number(el.closest('[data-system]').dataset.system), mine: el.closest('[data-lane]').dataset.lane === 'mine' };
        });
        current = -1;
        say();
        light(lane.time());
    }

    /** The tune says whether it's heard. */
    function say() {
        const note = holder.querySelector('[data-lane="tune"] [data-lane-note]');
        if (!note) return;
        note.textContent = (heard === 'part' ? words.tuneMuted : words.tune) ?? '';
        note.closest('[data-lane]').toggleAttribute('data-heard', heard !== 'part');
    }

    function turnTo(index) {
        if (!pages.length) return;
        page = Math.max(0, Math.min(pages.length - 1, index));
        for (const el of holder.querySelectorAll('[data-system]')) el.hidden = Number(el.dataset.system) !== page;
        holder.toggleAttribute('data-away', page !== current); // swiped to other bars: the line isn't on them
        if (!bars) return;
        const { first, last } = pages[page];
        bars.textContent = `${fill(first === last ? words.bar : words.bars, { from: first, to: last, count: pages.at(-1).last })} · ${fill(words.tempo, { bpm: Math.round(template.tempo) })}`;
    }

    function light(seconds) {
        if (!template || !pages.length) return;
        const beat = seconds / (60 / template.tempo);
        const playing = lane.playing();
        const next = playing ? null : marks.find((mark) => mark.mine && mark.to > beat + EPSILON);
        for (const mark of marks) {
            mark.el.toggleAttribute('data-next', mark === next);
            const sounding = playing && (mark.mine || heard !== 'part') && beat >= mark.from - EPSILON && beat < mark.to - EPSILON;
            if (sounding !== mark.el.hasAttribute('data-lit')) mark.el.toggleAttribute('data-lit', sounding);
        }
        const at = Math.max(0, pages.findLastIndex((p) => p.from <= beat + EPSILON));
        const { from, to } = pages[at];
        holder.style.setProperty('--at', Math.round(Math.min(1, Math.max(0, (beat - from) / (to - from))) * 1e4) / 1e4);
        if (at === current) return;
        current = at;
        turnTo(at);
    }

    let drawing = null;
    const ready = () => (drawing ??= seen.then(() => lane.template()).then((t) => {
        template = t;
        draw();
    }));

    onSwipe(holder, (step) => pages.length > 1 && turnTo(page + step));
    lane.on('time', ({ seconds }) => light(seconds));
    lane.on('state', () => light(lane.time()));
    wide.addEventListener('change', draw);

    return {
        show(on) {
            holder.hidden = !on;
            return on ? ready() : Promise.resolve();
        },
        mode(key) {
            heard = key;
            if (template) say();
        },
    };
}
