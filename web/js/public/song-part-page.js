// A song part page's one script (server/resources/views/site/song-part.blade.php): it reads the part and the player's
// words from the page and mounts the frontend's part player (part-player.js), for a free song only. No inline script,
// so the page keeps the site's script policy.
import { mountPartPlayer } from './part-player.js';
import { whenHuman } from '../automated.js';
import { countAnon } from './count.js';
import { partBack } from './part-back.js';

// Welcome back (part_welcome_back): every visit is kept, and the line, rendered hidden only while the switch is on,
// shows once on a later day's return to this part.
const back = document.querySelector('[data-part-back]');
if (partBack() && back) {
    back.hidden = false;
    countAnon('part_back_shown');
}

// Fly the Song with this part (fly_song: rendered only while it's on for everyone): the card's tap is counted, nothing more.
document.querySelector('[data-part-fly-go]')?.addEventListener('click', () => countAnon('part_fly_tap'));

const el = document.querySelector('[data-part-player]');
const data = document.querySelector('[data-part-player-data]');

try {
    const boot = JSON.parse(data?.textContent ?? 'null');
    const lane = el && boot ? mountPartPlayer(el, boot) : null;
    // Is this part for me? answered: the page's Learn this part in the app counts as the fit's (ref=part-fit), so the line
    // never needs a second link to the same place.
    el?.addEventListener('part-fit', (event) => {
        if (!event.detail?.app) return;
        for (const link of document.querySelectorAll('[data-part-start]')) link.href = event.detail.app;
    });
    // A Sing it run sung to its end: the same button now counts as hearing yourself with the other parts (ref=part-sung).
    el?.addEventListener('part-sung', (event) => {
        if (!event.detail?.app) return;
        for (const link of document.querySelectorAll('[data-part-start]')) link.href = event.detail.app;
    });
    // Fly the Song once the part has played through (fly_song: its words are here only while it's on for everyone): loaded at the
    // first Play, and shown only where the Plus line below isn't.
    let flight = null;
    if (lane && boot.fly) {
        lane.on('state', ({ playing }) => {
            if (playing) flight ??= import('./part-fly.js').then(({ partFly }) => partFly(lane, el, boot.fly), (error) => console.warn('Fly the Song could not be offered', error)); // i18n-ignore
        });
    }
    const settled = (taken) => flight?.then((offer) => offer?.(taken));
    // Take your part with you and its play-through line (tracks_plus: rendered only while it's on, and only then loaded).
    const take = document.querySelector('[data-pp-take]');
    if (take) {
        import('./part-plus.js').then(({ watchPartPlus, watchTake }) => {
            watchTake(take);
            const plus = take.querySelector('[data-pp-plus]');
            if (lane && plus) watchPartPlus(lane, plus, { settled });
            else lane?.on('ended', () => settled(false));
        }, (error) => {
            console.warn('Take your part with you did not load', error); // i18n-ignore
            lane?.on('ended', () => settled(false));
        });
    } else lane?.on('ended', () => settled(false));
} catch (error) {
    console.error('The part player could not start', error);
    el?.remove();
}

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
