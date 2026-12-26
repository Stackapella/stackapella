// What's seen while a flight's picture is gone. A phone takes it away when it needs the memory, and the canvas is then empty, or black: the song's own
// painting stands in its place, or after the song the still kept of their own night, from that same moment until the picture is back and has come in over it.
// A song painted by night (Twinkle's) is flown from the morning on: by day it's the light painting of its land instead, the one the game opened on (js/fly-paper.js).
// For the game (views/kite.js); a shared flight's page (public/flight-page.js) has its painting there already, under the picture.

import { sharpStill } from './flight-veil.js';

const SHARP = { 'twinkle-twinkle-little-star': '/icons/fly/twinkle-day.webp' }; // by day, of its own first land (tool/fly_paper.py sharp); the light one is soft on a big screen
const NIGHT = 0.45; // a painting with less light in it than this, 0 to 1
const WHOLE = { position: 'absolute', inset: 0, width: '100%', height: '100%', maxWidth: 'none', pointerEvents: 'none' };

/** The song's painting (`paintingOf`, js/fly-song-painting.js), sent for while all is well, so it's here when it's needed; null when there's none. */
export function paintingToStand(painting) {
    if (!painting) return null;
    const upright = innerHeight > innerWidth;
    const whole = upright && painting.tall;
    const wide = !upright && painting.wide;
    const image = Object.assign(new Image(), { alt: '', decoding: 'sync', fetchPriority: 'low', src: painting.src(whole ? 'tall-480' : wide ? 'wide-960' : 480) }); // the files the game opened on
    Object.assign(image.style, WHOLE, { objectFit: 'cover', objectPosition: whole ? '50% 50%' : wide || painting.focus });
    return image;
}

/** The light painting of the land the song named `id` is flown in, always by day. Its own paper's edge is left outside the screen. */
export function lightToStand(id) {
    const world = globalThis.stackapellaPaper?.worldOf?.(id) ?? 'valley';
    const image = Object.assign(new Image(), { alt: '', decoding: 'sync', fetchPriority: 'low', src: `/icons/fly/under/${world}-${innerHeight > innerWidth ? 'tall' : 'wide'}.webp` });
    Object.assign(image.style, WHOLE, { inset: '-14%', width: '128%', height: '128%' });
    image.dataset.light = String(id).replace(/-uk$/, '');
    return image;
}

const seenDark = new WeakMap();
/** Whether a painting is a night's: by its own paint, looked at once, small. One that hasn't come is taken for a day's. */
function isNight(painting) {
    if (!painting.naturalWidth) return false;
    if (!seenDark.has(painting)) {
        const small = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
        small.imageSmoothingQuality = 'high';
        small.drawImage(painting, 0, 0, 8, 8);
        const paint = small.getImageData(0, 0, 8, 8).data;
        let light = 0;
        for (let i = 0; i < paint.length; i += 4) light += (0.3 * paint[i] + 0.59 * paint[i + 1] + 0.11 * paint[i + 2]) / 255 / 64;
        seenDark.set(painting, light < NIGHT);
    }
    return seenDark.get(painting);
}
/** Of the song's `painting` and the `light` one, the nearer to what was just there: `night`, how much of it the flight's hour is, 0 to 1. */
export const nearest = (painting, light, night) => (painting && (night > 0.5 || !isNight(painting)) ? painting : light);

/** The sharp one over the light one in `el`, once it's here: only now sent for, so nobody whose picture stays pays for it. Without it the light one does. */
function sharpen(el, src) {
    const image = Object.assign(new Image(), { alt: '', decoding: 'async', src });
    Object.assign(image.style, WHOLE, { objectFit: 'cover', objectPosition: '58% 50%', opacity: 0, transition: 'opacity 0.3s ease' });
    image.dataset.sharp = '';
    el.append(image);
    image.decode().then(() => (image.style.opacity = 1), (error) => console.info('The sharper painting did not come: the light one stays', error?.message ?? error));
}

/** Puts it under `canvas`: `still`, a canvas, or `painting`. `{ go(seconds) }` takes it away once the picture has come in over it; `seen` resolves once it's there to be seen. */
export function standIn(canvas, { still = null, painting = null }) {
    const el = document.createElement('div');
    el.dataset.flightStandIn = still ? 'night' : !painting ? '' : 'light' in painting.dataset ? 'light' : 'painting';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, WHOLE, { overflow: 'hidden' });
    if (still) {
        const copy = sharpStill(still); // it's under an app window, too (flight-veil.js)
        Object.assign(copy.style, WHOLE, { objectFit: 'cover' });
        el.append(copy);
    } else if (painting) el.append(painting);
    if (!still && SHARP[painting?.dataset.light]) sharpen(el, SHARP[painting.dataset.light]);
    canvas.before(el);
    const seen = still || !painting || painting.complete ? Promise.resolve() : new Promise((resolve) => ['load', 'error'].forEach((come) => painting.addEventListener(come, resolve, { once: true })));
    return { seen, go: (seconds) => void setTimeout(() => el.remove(), seconds * 1000 + 60) }; // for the picture, never audio
}
