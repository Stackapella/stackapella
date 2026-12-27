// A song page's card (server/resources/views/public/_song-score.blade.php; Hillel's design, 2026-11-16, in lanes since his
// drawings of 2026-12-24): the song two bars at a time (js/public/lanes.js), a part a lane, from the notes the page carries
// (SongScore::notes: nothing is read from the API, and a withheld song's page carries none). The server writes the first
// bars; this brings the rest to the same places, turns the card with the music, by its buttons or by a swipe, and tells
// the player (js/public/mixer.js) when new notes are on the page: they carry their beats, and it lights each as it sounds.
// Each lane's name is the player's own hear-alone button.
// "Full score" opens the whole song as a printed choral score under the hero (or, on /songs's song to try, is a link to
// the song's page, which opens it from the address's #song-full-score). The engraver (js/engrave.js) comes only for that,
// once the page is quiet (on a phone, at the first scroll or touch), so it's there to print too. No timers: nothing here keeps time.

import { PHONE, laneHtml, lanePages } from './lanes.js';
import { onSwipe } from '../score-pages.js';

const FULL_PAGE = 1150;

const card = document.querySelector('[data-score]');
if (card) setUp(card);

function setUp(card) {
    const root = card.closest('[data-player]');
    const view = card.querySelector('[data-score-view]');
    const song = JSON.parse(card.querySelector('[data-song]').textContent);
    const template = JSON.parse(card.querySelector('[data-score-song]')?.textContent ?? 'null');
    const voices = new Map([...view.querySelectorAll('[data-voice]')].map((el) => [el.dataset.voice, el]));
    const bars = card.querySelector('[data-score-bars]');
    const [prev, next] = [card.querySelector('[data-score-prev]'), card.querySelector('[data-score-next]')];
    const hearing = card.querySelector('[data-score-hearing]');
    const fullButton = card.querySelector('[data-score-full]');
    const fullView = document.querySelector('[data-score-full-view]');
    const fullHolder = fullView?.querySelector('[data-score-full-systems]');
    const whole = (key) => song.parts.find((p) => p.key === key)?.name ?? key;
    const pages = template ? lanePages(template, { words: PHONE }) : [];
    let shown = 0;
    let following = -1; // the page the music was last on: the card turns only when that changes
    let alone = null;

    function show(index) {
        shown = Math.max(0, Math.min(pages.length - 1, index));
        for (const page of view.querySelectorAll('[data-system]')) page.hidden = Number(page.dataset.system) !== shown;
        if (!bars || !pages.length) return;
        const { first, last } = pages[shown];
        bars.textContent = (first === last ? bars.dataset.one : bars.dataset.many).replace(':from', first).replace(':to', last).replace(':count', pages.at(-1).last);
        prev.disabled = shown === 0;
        next.disabled = shown >= pages.length - 1;
    }

    function draw() {
        for (const part of template.parts) {
            const notes = view.querySelector(`[data-staff="${CSS.escape(part.key)}"]`);
            if (notes) notes.innerHTML = pages.map((page, i) => laneHtml(part, page, i, i === shown)).join('');
        }
        view.setAttribute('data-drawn', '');
        show(shown);
        root.dispatchEvent(new CustomEvent('mixer-marks'));
    }

    prev?.addEventListener('click', () => show(shown - 1));
    next?.addEventListener('click', () => show(shown + 1));
    onSwipe(view, (step) => pages.length > 1 && show(shown + step));

    // The card follows the music: it turns as the first note of the next bars sounds. Back and on still work while it
    // plays; the next page the music reaches takes the card again. A stop returns to the start.
    new MutationObserver((changes) => {
        for (const { target } of changes) {
            const page = target.hasAttribute('data-lit') ? Number(target.closest('[data-system]')?.dataset.system ?? -1) : -1;
            if (page <= following) continue;
            following = page;
            show(page);
        }
    }).observe(view, { subtree: true, attributes: true, attributeFilter: ['data-lit'] });
    const play = root.querySelector('[data-play]');
    new MutationObserver(() => {
        if (play.getAttribute('aria-label') !== play.dataset.labelPlay) return;
        following = -1;
        if (pages.length > 1) show(0);
    }).observe(play, { attributes: true, attributeFilter: ['aria-label'] });

    /** The other lanes, and the printed score's other staves, quiet while a part is heard alone. */
    function quiet() {
        for (const [key, lane] of voices) lane.toggleAttribute('data-quiet', alone !== null && key !== alone);
        for (const staff of fullHolder?.querySelectorAll('[data-staff]') ?? []) staff.toggleAttribute('data-quiet', alone !== null && staff.dataset.staff !== alone);
    }

    root.addEventListener('mixer-solo', (event) => {
        alone = event.detail?.key ?? null;
        if (hearing) hearing.textContent = alone ? hearing.dataset.one.replace(':part', voices.get(alone)?.dataset.name ?? alone) : hearing.dataset.all;
        quiet();
    });

    // The part picked is the one "Parts" downloads.
    const partsFile = card.querySelector('[data-score-file="parts"]');
    const pickFile = (key) => {
        if (!partsFile || !key) return;
        const url = new URL(partsFile.href);
        url.searchParams.set('part', key);
        partsFile.href = url.href;
    };
    pickFile(song.you);
    root.addEventListener('mixer-pick', (event) => pickFile(event.detail?.key));

    // The whole song as it's printed, under the hero: opened and closed by its buttons, the reader taken to it and back.
    let engraver = null;
    const engraved = () => (engraver ??= import('../engrave.js').then(({ engrave, glyphDefs }) => {
        const colour = new Map(song.parts.map((p) => [p.key, p.color]));
        document.body.insertAdjacentHTML('beforeend', glyphDefs());
        fullHolder.innerHTML = engrave(template, { page: FULL_PAGE, perSystem: 6, nameOf: (key, first) => (first ? whole(key) : `${whole(key).slice(0, 1)}.`) }).systems.map((sys) => sys.svg).join('');
        for (const staff of fullHolder.querySelectorAll('[data-staff]')) staff.classList.add(`s-v${colour.get(staff.dataset.staff) ?? 1}`);
        quiet();
        root.dispatchEvent(new CustomEvent('mixer-marks'));
    }).catch((error) => {
        engraver = null; // asked for again the next time it's opened
        console.warn('The full score could not be drawn', error); // i18n-ignore
    }));
    const open = (on) => {
        fullView.hidden = !on;
        fullButton.setAttribute('aria-expanded', String(on));
    };

    fullButton?.addEventListener('click', async () => {
        const on = fullView.hidden;
        open(on);
        if (!on) return;
        await engraved();
        fullView.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        fullView.querySelector('[data-score-full-close]')?.focus({ preventScroll: true });
    });
    fullView?.querySelector('[data-score-full-close]')?.addEventListener('click', () => {
        open(false);
        fullButton.focus();
    });

    if (template) draw();

    if (fullView && template) {
        // On paper the song is its printed score, so its page prints that, whether it was open or not.
        const soon = () => (window.requestIdleCallback ?? window.setTimeout)(engraved);
        // A phone fetches the engraver at the visitor's first move, not with the page: about 100 KB, for a sheet one tap away.
        if (window.matchMedia('(max-width: 767px)').matches) {
            const moves = new AbortController();
            const moved = () => { moves.abort(); soon(); };
            for (const move of ['scroll', 'pointerdown', 'keydown']) window.addEventListener(move, moved, { passive: true, signal: moves.signal });
        } else if (document.readyState === 'complete') soon();
        else window.addEventListener('load', soon, { once: true });
        let was = null;
        window.addEventListener('beforeprint', () => {
            was = fullView.hidden;
            if (fullHolder.childElementCount) fullView.hidden = false;
        });
        window.addEventListener('afterprint', () => {
            if (was !== null) fullView.hidden = was;
            was = null;
        });
        // Arriving at the song page's full score (/songs's song to try links it): opened as its button opens it.
        if (location.hash === '#song-full-score' && fullView.hidden) fullButton?.click();
    }
}
