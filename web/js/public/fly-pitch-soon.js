// Fly the Song's card (site/_fly-pitch) stands far down a page, and most visits never reach it: what flies over its painting and counts it
// (fly-pitch.js, 24 KB) is fetched once the card is a screen or so away, after the page's own work. The painting and the words are the page's.

const AHEAD = '1400px 0px'; // the flight begins to draw at 600: it's here by then
const card = document.querySelector('[data-fly-pitch]');

if (card) {
    let used = false; // the page's tool, before the card was near: the card rests for good, as it does from then on
    const tool = document.querySelector('[data-tool]');
    const use = () => (used = true);
    for (const kind of ['pointerdown', 'keydown']) tool?.addEventListener(kind, use, { once: true, capture: true });
    const near = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        import('./fly-pitch.js').then(({ flyPitch }) => flyPitch(card, { used }), (error) => console.info('The flight over the card did not load', error?.message ?? error));
    }, { rootMargin: AHEAD });
    const watch = () => near.observe(card);
    if (document.readyState === 'complete') watch();
    else addEventListener('load', watch, { once: true });
}
