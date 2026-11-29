// A song part page's one script (server/resources/views/site/song-part.blade.php): it reads the part and the player's
// words from the page and mounts the frontend's part player (part-player.js), for a free song only. No inline script,
// so the page keeps the site's script policy.
import { mountPartPlayer } from './part-player.js';
import { whenHuman } from '../automated.js';

const el = document.querySelector('[data-part-player]');
const data = document.querySelector('[data-part-player-data]');

try {
    const boot = JSON.parse(data?.textContent ?? 'null');
    const lane = el && boot ? mountPartPlayer(el, boot) : null;
    // Take your part with you and its play-through line (tracks_plus: rendered only while it's on, and only then loaded).
    const take = document.querySelector('[data-pp-take]');
    if (take) {
        import('./part-plus.js').then(({ watchPartPlus, watchTake }) => {
            watchTake(take);
            const plus = take.querySelector('[data-pp-plus]');
            if (lane && plus) watchPartPlus(lane, plus);
        }, (error) => console.warn('Take your part with you did not load', error)); // i18n-ignore
    }
} catch (error) {
    console.error('The part player could not start', error);
    el?.remove();
}

// The card's three steps follow the player's way to play (Hillel's form redesign, 2026-11-28): the one playing now is the
// step shown as current. The player sets its choice on the button first; this reads it as the click bubbles.
const steps = document.querySelector('[data-spart-steps]');
el?.addEventListener('click', (event) => {
    if (!steps || !(event.target instanceof Element) || !event.target.closest('[data-ui="part-modes"] [data-segment]')) return;
    const key = el.querySelector('[data-ui="part-modes"] [aria-pressed="true"]')?.dataset.segment;
    if (key) for (const step of steps.children) step.toggleAttribute('data-current', step.dataset.step === key);
});

// One count when the part is first played on this page load (part_play), beside the page's own (sv_part): the kind
// only, no song, part or path, as site.js sends its count, and only where the footer says counts are on. A press
// of Play is the button's own click while it shows Play, caught here before the player handles it.
let played = false;
el?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-ui="part-play"]') : null;
    if (played || !button || button.dataset.state !== 'paused' || !document.querySelector('[data-site-visit]')) return;
    played = true;
    whenHuman(() => navigator.sendBeacon?.('/api/counts', new Blob([JSON.stringify({ events: [{ kind: 'part_play' }], signedIn: false })], { type: 'application/json' }))); // a person only: js/automated.js
}, true);
