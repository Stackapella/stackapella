// Fly the Song's card on a public page (server/resources/views/site/_fly-pitch.blade.php): its silent loop, its two counts
// and, on the home page, the whole film. The card works without this: a still and a link.
// - The loop is fetched only once the page has finished its own work and the card is nearly in view, and never where motion is
//   reduced, the browser asks to save data, or the connection is slow. It turns TURNS times and rests; its last frame is its
//   first. It stops out of view, and on a press of its pause.
// - It never disturbs what the visitor came for: while a player on the page sounds it holds still, and once a tool has been
//   used on this page it stays still for good, so nothing is drawn or fetched beside a tool that listens.
// - The film plays only on a press, in the picture's place, with the browser's own controls.
// Tested in tests/fly-pitch.test.js.
import { countAnon } from './count.js';

export const TURNS = 3;

// A player's own marks, which are empty: the page's words for them (data-loading="Loading..") aren't one.
const SOUNDING = '[data-playing=""], [data-loading=""], [data-state="playing"], [data-state="starting"]';

/** Whether this visitor's browser should get the loop at all. */
export function wantsLoop({ reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, connection = navigator.connection } = {}) {
    return !reduced && !connection?.saveData && !/2g/.test(connection?.effectiveType ?? '');
}

/** Runs `fn` once the page has loaded and has a moment. */
function afterPage(fn) {
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 600));
    if (document.readyState === 'complete') idle();
    else addEventListener('load', idle, { once: true });
}

/** The card's loop: `card`'s data-loop over its still. Returns { hold() }, for good. */
export function flyLoop(card, { turns = TURNS } = {}) {
    const pic = card.querySelector('[data-fly-pitch-pic]');
    const pause = card.querySelector('[data-fly-pitch-pause]');
    let video = null;
    let seen = false; // enough of it is in view
    let left = turns;
    let over = false;
    let last = 0;

    const watch = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) fetchLoop();
    }, { rootMargin: '240px 0px' });
    const view = new IntersectionObserver((entries) => {
        seen = entries.at(-1).intersectionRatio >= 0.6;
        turn();
    }, { threshold: [0, 0.6] });
    // A player that starts or stops anywhere on the page.
    const sound = new MutationObserver(() => turn());

    function fetchLoop() {
        watch.disconnect();
        if (video || over) return;
        video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, loop: true, preload: 'auto', disablePictureInPicture: true });
        video.setAttribute('aria-hidden', 'true');
        video.tabIndex = -1;
        video.dataset.loop = '';
        video.src = card.dataset.loop;
        video.addEventListener('canplaythrough', turn, { once: true });
        video.addEventListener('playing', () => (video?.setAttribute('data-on', '')));
        video.addEventListener('timeupdate', () => {
            if (!video) return;
            if (video.currentTime < last && (left -= 1) <= 1) video.loop = false; // the last turn ends on the frame it began with
            last = video.currentTime;
        });
        video.addEventListener('ended', rest);
        video.addEventListener('error', () => stop());
        pic.append(video);
        view.observe(pic);
        sound.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-playing', 'data-loading', 'data-state'] });
    }

    function turn() {
        if (!video || over) return;
        if (seen && video.readyState >= 4 && !document.querySelector(SOUNDING)) {
            if (video.paused) video.play().then(() => { if (pause && !over) pause.hidden = false; }, (error) => console.info('The loop did not play', error?.message ?? error)); // i18n-ignore
        } else if (!video.paused) video.pause();
    }

    /** Its turns done, or paused by hand: it stays on the frame it has. */
    function rest() {
        over = true;
        video?.pause();
        if (pause) pause.hidden = true;
        for (const observer of [watch, view, sound]) observer.disconnect();
    }

    /** Back to the still, for good. */
    function stop() {
        rest();
        video?.remove();
        video = null;
    }

    pause?.addEventListener('click', rest);
    afterPage(() => {
        if (!over) watch.observe(pic);
    });
    return { hold: stop };
}

/** The whole film, in the picture's place: a phone's tall one or the wide one. */
function film(card, link, loop) {
    const pic = card.querySelector('[data-fly-pitch-pic]');
    link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return; // a new tab, as asked
        event.preventDefault();
        loop?.hold();
        const tall = matchMedia('(max-width: 639px)').matches;
        const video = Object.assign(document.createElement('video'), { controls: true, playsInline: true, preload: 'auto', poster: `/icons/fly/film-${tall ? 'tall' : 'wide'}.webp`, src: tall ? link.dataset.tall : link.href });
        video.setAttribute('aria-label', link.dataset.label);
        video.addEventListener('error', () => location.assign(link.href));
        pic.dataset.film = '';
        pic.replaceChildren(video);
        link.hidden = true;
        video.play().catch((error) => console.info('The film waits for its own play button', error?.message ?? error)); // i18n-ignore
        video.focus({ preventScroll: true });
        pic.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        countAnon('fly_pitch_film');
    });
}

export function flyPitch(card) {
    const family = card.dataset.flyPitch;
    const seen = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        countAnon(`fly_pitch_shown:${family}`);
    }, { threshold: 0.5 });
    seen.observe(card.querySelector('[data-fly-pitch-pic]'));
    card.querySelector('[data-fly-pitch-go]').addEventListener('click', () => countAnon(`fly_pitch_tap:${family}`));

    const tool = document.querySelector('[data-tool]');
    const loop = card.dataset.loop && wantsLoop() ? flyLoop(card) : null;
    if (loop && tool) for (const kind of ['pointerdown', 'keydown']) tool.addEventListener(kind, () => loop.hold(), { once: true, capture: true });
    const link = card.querySelector('[data-fly-pitch-film]');
    if (link) film(card, link, loop);
}

const card = document.querySelector('[data-fly-pitch]');
if (card) flyPitch(card);
