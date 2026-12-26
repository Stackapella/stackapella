// A page's score card (public/_song-score: a song page's, and /songs's song to try) loads what turns its lanes, and draws its
// full score (js/public/score.js), as soon as the page's fonts are in: never before them, since a font landing after the first
// paint reflowed the lead and moved what's under it (a layout shift of 0.12 on a phone), and never later, since
// waiting for the page's load and then for the browser to idle left the card still for a second or two (the coordinator,
// 2026-11-18). The first lanes are in the page already. Full score can be pressed from the start: a press before then waits for its script.

const card = document.querySelector('[data-score]');

if (card) {
    const full = card.querySelector('[data-score-full]');
    let asked = false;
    const ask = () => {
        asked = true;
        full.setAttribute('aria-busy', 'true');
    };
    const answered = () => {
        full?.removeEventListener('click', ask);
        full?.removeAttribute('aria-busy');
    };
    full?.addEventListener('click', ask);
    (document.fonts?.ready ?? Promise.resolve()).then(() => import('./score.js')).then(() => {
        answered();
        if (asked) full.click();
    }, (error) => {
        answered();
        console.warn('The score did not load', error); // i18n-ignore
    });
}
