// Fly the Song once the part has played through (docs/kite-game-plan.md, "The way in"; fly_song): the notes are done, so for a
// moment the game's painting takes their place in the player's own box, which keeps its size, with one line and one button.
// - Only after most of the part was really heard, to its end, in Your part or With the others: Sing it has its own next step
//   (Now hear yourself with the other parts), and the Plus line (part-plus.js) goes first. One thing asked at a time.
// - Back to the notes, Play, another way to play and another view all bring the notes back, and it's offered once a page load.
// - Its picture is fetched in the part's last seconds, never with the page. Not there in time, nothing shows.
// The page loads this at the first Play, and only while the switch is on (song-part-page.js). Tested in tests/part-fly.test.js.
import { countAnon } from './count.js';

const HEARD = 0.8; // of the part, moving forward: as the Plus line counts it
const AHEAD = 12; // seconds before the end, the picture is fetched

const attr = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Watches `lane` (the part player's, in `el`). `fly`: the link and the words (SongPartPage::player's `fly`). Returns
 * `offer(taken)`, called once a play-through is over: `taken` says something else was already asked there.
 */
export function partFly(lane, el, fly) {
    const box = el.querySelector('[data-ui="part-lane"]');
    const view = el.querySelector('[data-ui="part-view"]');
    if (!box || !fly) return () => {};
    let shot = null; // the painting, once fetched for
    let said = null; // its words for a screen reader, in a live region that's there before them
    let heard = 0;
    let last = null;
    let through = false;
    let over = false; // offered on this page already
    let busy = lane.playing(); // playing, or about to

    function fetchPicture() {
        if (shot || over) return;
        shot = document.createElement('div');
        shot.className = 's-spart-end';
        shot.dataset.ui = 'part-fly';
        shot.hidden = true;
        // Loaded though it's hidden: a phone's or the wide one, as the page's own card picks.
        shot.innerHTML = `
            <picture>
                <source media="(max-width: 639px)" type="image/avif" srcset="/icons/fly/part-end-phone.avif">
                <source media="(max-width: 639px)" type="image/webp" srcset="/icons/fly/part-end-phone.webp">
                <source type="image/avif" srcset="/icons/fly/part-end.avif">
                <img src="/icons/fly/part-end.webp" alt="" decoding="async">
            </picture>
            <div class="s-spart-end-card">
                <p class="s-spart-end-title">${attr(fly.title)}</p>
                <p class="s-spart-end-line">${attr(fly.line)}</p>
                <div><a href="${attr(fly.url)}" class="btn-secondary" data-part-fly-end>${attr(fly.go)}</a><button type="button" data-part-fly-back>${attr(fly.back)}</button></div>
            </div>`;
        said = document.createElement('p');
        said.className = 'sr-only';
        said.setAttribute('role', 'status');
        box.append(shot);
        el.append(said);
        shot.querySelector('[data-part-fly-end]').addEventListener('click', () => countAnon('part_fly_end_tap'));
        shot.querySelector('[data-part-fly-back]').addEventListener('click', () => {
            close();
            view?.querySelector('[aria-pressed="true"]')?.focus(); // beside the notes again, never lost to the page's top
        });
    }

    const shown = () => Boolean(shot && !shot.hidden);

    function open() {
        const within = box.contains(document.activeElement);
        over = true;
        for (const other of box.children) if (other !== shot) other.inert = true; // the notes under it are out of reach, as they're out of sight
        shot.hidden = false;
        said.textContent = `${fly.title} ${fly.line}`;
        if (within) shot.querySelector('[data-part-fly-end]').focus({ preventScroll: true });
        countAnon('part_fly_end_shown');
    }

    function close() {
        if (!shown()) return;
        shot.hidden = true;
        said.textContent = '';
        for (const other of box.children) other.inert = false;
    }

    lane.on('time', ({ seconds, duration, ends = duration }) => {
        if (last !== null && seconds > last && seconds - last < 1) {
            heard += seconds - last;
            if (lane.mode() !== 'sing' && ends - seconds < AHEAD) fetchPicture();
        }
        last = seconds;
        through = ends > 0 && heard >= ends * HEARD;
    });
    lane.on('state', ({ playing, starting }) => {
        busy = Boolean(playing || starting);
        if (busy) close();
        else last = null;
    });
    el.addEventListener('click', (event) => {
        if (event.target instanceof Element && event.target.closest('[data-ui="part-modes"]')) close();
    });
    document.addEventListener('stackapella:theme', close); // game mode picks its own view of the notes

    return (taken) => {
        const whole = through;
        heard = 0;
        through = false;
        const picture = shot?.querySelector('img');
        if (taken || over || !whole || lane.mode() === 'sing' || busy || !picture?.complete || !picture.naturalWidth) return;
        open();
    };
}
