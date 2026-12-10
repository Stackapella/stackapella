// A song page's score (server/resources/views/public/_song-score.blade.php; docs/song-sheet-music-plan.md; Hillel's
// design, 2026-11-16): the song engraved as a choral score (js/engrave.js) inside the player's card, from the notes
// the page carries (SongScore::notes: nothing is read from the API, and a withheld song's page carries none). On a wide screen
// the card shows one system at a time and turns with the music; on a phone, as many whole systems as fit the screen, a
// page that ends where a phrase does and turns as its last note sounds, or by a swipe (js/score-pages.js). The
// player (js/public/mixer.js) lights each note and word as it sounds: they carry their beats, and this module only
// tells it when new ones are on the page. Each staff's letter is the player's own hear-alone button, placed at its
// staff here. "Full score" opens the whole score under the hero (or, on /songs's song to try, is a link to the song's
// page, which opens it from the address's #song-full-score). No timers: nothing here keeps time.

import { engrave, glyphDefs, roundOf } from '../engrave.js';
import { onSwipe, pageForNote, pageOfSystem, pagesOf, phraseBreaks, phraseEnds, spansOf } from '../score-pages.js';

const CARD_PAGE = 560; // the card's system, in the engraver's units: two or three bars at a size to read
const PHONE_PAGE = 430;
const FULL_PAGE = 1150;
const LETTERS = 54; // room left of the staves for the letters
const ROUND_LETTERS = 96; // a round's one staff: its letters two by two (on a phone, at its first system only)
const BUBBLE = 28; // a letter's size, in the page's pixels (the CSS's)

const card = document.querySelector('[data-score]');
if (card) setUp(card);

function setUp(card) {
    const root = card.closest('[data-player]');
    const view = card.querySelector('[data-score-view]');
    const holder = card.querySelector('[data-score-systems]');
    const song = JSON.parse(card.querySelector('[data-song]').textContent);
    const voices = new Map([...view.querySelectorAll('[data-voice]')].map((el) => [el.dataset.voice, el]));
    const bars = card.querySelector('[data-score-bars]');
    const [prev, next] = [card.querySelector('[data-score-prev]'), card.querySelector('[data-score-next]')];
    const hearing = card.querySelector('[data-score-hearing]');
    const fullButton = card.querySelector('[data-score-full]');
    const fullView = document.querySelector('[data-score-full-view]');
    const fullHolder = fullView?.querySelector('[data-score-full-systems]');
    const wide = window.matchMedia('(min-width: 900px)');
    // A card that turns at every width (data-score-paged: /songs's song to try, where a phone's column of every system
    // would run to many screens); otherwise only a wide one does.
    const paged = () => card.hasAttribute('data-score-paged') || wide.matches;
    const colour = new Map(song.parts.map((p) => [p.key, p.color]));
    const short = (key) => `${(song.parts.find((p) => p.key === key)?.name ?? key).slice(0, 1)}.`;
    const whole = (key) => song.parts.find((p) => p.key === key)?.name ?? key;
    const template = JSON.parse(card.querySelector('[data-score-song]')?.textContent ?? 'null');
    let systems = [];
    let pages = []; // [[first, last], ...] systems each page shows
    let spans = []; // each system's beats
    let shown = 0; // the page shown
    let following = -1; // the page the music was last on: the card turns only when that changes
    let alone = null;
    let you = song.you ?? null;
    // A round is on one staff (js/engrave.js): every letter at it, and the card turns with one voice, the one heard alone or
    // else the one you sing.
    const round = template ? roundOf(template) : null;
    // Systems a wide card shows at once: a round's one staff is short, so two, one over the other.
    const per = () => (wide.matches && round ? 2 : 1);

    /** Each staff in its part's colour (for its lit notes), and quiet while another part is heard alone. */
    function dress(within) {
        for (const staff of within.querySelectorAll('[data-staff]')) {
            staff.classList.add(`s-v${colour.get(staff.dataset.staff) ?? 1}`);
            staff.toggleAttribute('data-quiet', alone !== null && staff.dataset.staff !== alone);
        }
    }

    /** The letters at their staves: by the page's first system. */
    function place() {
        const first = pages[shown]?.[0] ?? 0;
        const sys = systems[first];
        const svg = holder.children[first];
        if (!sys || !svg) return;
        const box = svg.getBoundingClientRect();
        const frame = view.getBoundingClientRect();
        // The drawing sits whole inside its box (an SVG's own "meet"): its scale, and where it starts.
        const scale = Math.min(box.width / sys.width, box.height / sys.height);
        const [left, top] = [box.left - frame.left + (box.width - sys.width * scale) / 2, box.top - frame.top + (box.height - sys.height * scale) / 2];
        const at = (el, staff, x, dy) => {
            const pad = 13 * scale;
            el.style.top = `${top + staff.top * scale - pad}px`;
            el.style.height = `${(staff.bottom - staff.top) * scale + pad * 2}px`;
            el.style.setProperty('--at', `${left + 4 * scale + x}px`);
            el.style.setProperty('--dy', `${dy}px`);
        };
        if (round) {
            // Two by two beside the one staff (side by side when there are only two).
            const two = round.voices.length > 2;
            round.voices.forEach((v, i) => voices.get(v.key) && at(voices.get(v.key), sys.staves[0], (i % 2) * (BUBBLE + 3), two ? (i < 2 ? -1 : 1) * (BUBBLE / 2 + 1) : 0));
            return;
        }
        for (const staff of sys.staves) if (voices.get(staff.key)) at(voices.get(staff.key), staff, 0, 0);
    }

    /** Which bars the card shows, in words, and whether there are more either way. */
    function say() {
        if (!bars) return;
        const [a, b] = pages[shown] ?? [0, systems.length - 1];
        const pickup = (template?.pickupBeats ?? 0) > 0 ? 0 : 1;
        const count = systems.at(-1).bars[1] + pickup;
        const [from, to] = [Math.max(1, systems[a].bars[0] + pickup), systems[b].bars[1] + pickup];
        bars.textContent = (from === to ? bars.dataset.one : bars.dataset.many).replace(':from', from).replace(':to', to).replace(':count', count);
        prev.disabled = shown === 0;
        next.disabled = shown >= pages.length - 1;
    }

    /** A phone's quiet page count under the sheet (a wide card says its bars in the pager instead), when there are pages. */
    function count() {
        let line = card.querySelector('[data-page-count]');
        if (paged() || pages.length < 2) return line?.remove();
        if (!line) {
            view.insertAdjacentHTML('afterend', '<p data-page-count aria-live="polite" style="margin:4px 0 0;text-align:end;font-size:12px;opacity:.6;font-variant-numeric:tabular-nums"></p>');
            line = card.querySelector('[data-page-count]');
        }
        line.textContent = `${shown + 1} / ${pages.length}`; // i18n-ignore: numbers only
    }

    function show(index) {
        shown = Math.max(0, Math.min(pages.length - 1, index));
        const [a, b] = pages[shown] ?? [0, systems.length - 1];
        [...holder.children].forEach((svg, i) => svg.toggleAttribute('hidden', i < a || i > b)); // an SVG has no .hidden of its own
        count();
        say();
        place();
    }

    function draw() {
        if (!template) return;
        const turns = paged();
        const engraved = (perSystem) => engrave(template, { page: wide.matches ? CARD_PAGE : PHONE_PAGE, perSystem, ...(turns ? {} : { fullFirst: true }), names: round ? ROUND_LETTERS : LETTERS, ...(round && !turns ? { namesAfter: 12 } : {}), nameOf: () => '' }); // each staff's letter, at the page's first system, names it (a wide card's one system, or a phone's page)
        let made = engraved(3);
        // A phone's pages turn where phrases end, so its systems should end there too: two bars a system when that puts more
        // system ends on a phrase's end than three do (a hymn's four-bar phrases), else three.
        if (!turns) {
            const ends = phraseEnds(template);
            const breaks = (m) => {
                const scratch = document.createElement('div');
                scratch.innerHTML = m.systems.map((sys) => sys.svg).join('');
                return phraseBreaks(spansOf([...scratch.children]), ends);
            };
            const two = engraved(2);
            if (ends.length && breaks(two) > breaks(made)) made = two;
        }
        systems = made.systems;
        holder.innerHTML = systems.map((sys) => sys.svg).join('');
        dress(holder);
        view.toggleAttribute('data-paged', turns);
        view.toggleAttribute('data-round', !!round);
        view.setAttribute('data-engraved', '');
        spans = spansOf([...holder.children]);
        paginate();
        show(turns ? Math.min(shown, pages.length - 1) : 0);
        root.dispatchEvent(new CustomEvent('mixer-marks'));
    }

    /**
     * The pages: on a turning card, its systems a page (a round's two); on a phone, as many as fit the screen below the
     * card's head, ending where a phrase ends. One page when the whole song fits.
     */
    function paginate() {
        if (paged()) {
            pages = systems.map((_, i) => i).filter((i) => i % per() === 0).map((i) => [i, Math.min(systems.length, i + per()) - 1]);
        } else {
            [...holder.children].forEach((svg) => svg.removeAttribute('hidden'));
            const heights = [...holder.children].map((svg) => svg.getBoundingClientRect().height);
            const room = Math.max(240, window.innerHeight - 190); // the card's play row stays in view with a page (its downloads may fall below)
            pages = pagesOf({ heights, room, spans, ends: phraseEnds(template) });
            // The sheet as tall as its tallest page, so a short last page doesn't pull up what's below it.
            const tallest = Math.max(0, ...pages.map(([a, b]) => heights.slice(a, b + 1).reduce((sum, h) => sum + h, 0)));
            holder.style.minHeight = pages.length > 1 ? `${Math.ceil(tallest)}px` : '';
        }
        view.toggleAttribute('data-pages', pages.length > 1);
        count();
    }

    function drawFull() {
        if (!template || !fullHolder || fullHolder.childElementCount) return;
        fullHolder.innerHTML = engrave(template, { page: FULL_PAGE, perSystem: 6, nameOf: (key, first) => (first ? whole(key) : short(key)) }).systems.map((sys) => sys.svg).join('');
        dress(fullHolder);
        root.dispatchEvent(new CustomEvent('mixer-marks'));
    }

    prev?.addEventListener('click', () => show(shown - 1));
    next?.addEventListener('click', () => show(shown + 1));
    onSwipe(view, (step) => pages.length > 1 && show(shown + step));

    // The card follows the music: as the last note before the next page sounds, it turns there. Back and on still work
    // while it plays; the next page the music reaches takes the card again. A stop returns to the start.
    new MutationObserver((changes) => {
        if (pages.length < 2) return;
        for (const change of changes) {
            if (!change.target.hasAttribute('data-lit')) continue;
            // A round's note lit by other voices than the one followed doesn't turn the card.
            if (round && !change.target.getAttribute('data-lit').split(' ').includes(alone ?? you ?? round.voices[0].key)) continue;
            const index = Number(change.target.closest('[data-system]')?.dataset.system ?? -1);
            if (index < 0) return;
            // A wide card's one system turns as the music enters the next (its sounding note stays in view); a phone's page of
            // several, as its last note sounds.
            const page = paged() ? pageOfSystem(pages, index) : pageForNote(pages, spans, index, { beat: Number(change.target.dataset.beat), length: Number(change.target.dataset.length ?? 0) });
            if (page !== following) {
                following = page;
                show(page);
            }
            return;
        }
    }).observe(holder, { subtree: true, attributes: true, attributeFilter: ['data-lit'] });
    const play = root.querySelector('[data-play]');
    new MutationObserver(() => {
        if (play.getAttribute('aria-label') !== play.dataset.labelPlay) return;
        following = -1;
        if (pages.length > 1) show(0);
    }).observe(play, { attributes: true, attributeFilter: ['aria-label'] });

    // A part heard alone: the card says which, and the other staves go quiet.
    root.addEventListener('mixer-solo', (event) => {
        alone = event.detail?.key ?? null;
        if (hearing) hearing.textContent = alone ? hearing.dataset.one.replace(':part', voices.get(alone)?.dataset.name ?? alone) : hearing.dataset.all;
        dress(holder);
        if (fullHolder) dress(fullHolder);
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
    root.addEventListener('mixer-pick', (event) => {
        you = event.detail?.key ?? you;
        pickFile(event.detail?.key);
    });

    // The whole score, under the hero: opened and closed by its buttons, the reader taken to it and back.
    fullButton?.addEventListener('click', () => {
        const open = fullView.hidden;
        fullView.hidden = !open;
        fullButton.setAttribute('aria-expanded', String(open));
        if (!open) return;
        drawFull();
        fullView.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        fullView.querySelector('[data-score-full-close]')?.focus({ preventScroll: true });
    });
    fullView?.querySelector('[data-score-full-close]')?.addEventListener('click', () => {
        fullView.hidden = true;
        fullButton.setAttribute('aria-expanded', 'false');
        fullButton.focus();
    });

    wide.addEventListener('change', draw);
    new ResizeObserver(place).observe(view);
    // A phone turned, or its window resized: the pages again (on a turning card they're the systems, and stay).
    let height = window.innerHeight;
    window.addEventListener('resize', () => {
        if (paged() || !systems.length || Math.abs(window.innerHeight - height) < 80) return;
        height = window.innerHeight;
        paginate();
        show(Math.min(shown, pages.length - 1));
    });

    // Straight away, the signs once and then the score: waiting for the browser to idle left the card's staves empty for
    // a second or two on a busy page (the coordinator, 2026-11-18). The card's room is kept before it, so nothing moves.
    if (template) {
        document.body.insertAdjacentHTML('beforeend', glyphDefs());
        draw();
    }

    // Arriving at the song page's full score (/songs's song to try links it): opened as its button opens it.
    if (location.hash === '#song-full-score' && fullButton && fullView?.hidden) fullButton.click();
}
