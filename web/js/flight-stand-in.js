// What's seen while a flight's picture is gone. A phone takes it away when it needs the memory, and the canvas is then empty, or black: the song's own
// painting stands in its place, or after the song the still kept of their own night, from that same moment until the picture is back and has come in over it.
// For the game (views/kite.js); a shared flight's page (public/flight-page.js) has its painting there already, under the picture.

import { sharpStill } from './flight-veil.js';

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

/** Puts it under `canvas`: `still`, a canvas, or `painting`. `{ go(seconds) }` takes it away once the picture has come in over it; `seen` resolves once it's there to be seen. */
export function standIn(canvas, { still = null, painting = null }) {
    const el = document.createElement('div');
    el.dataset.flightStandIn = still ? 'night' : painting ? 'painting' : '';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, WHOLE, { overflow: 'hidden' });
    if (still) {
        const copy = sharpStill(still); // it's under an app window, too (flight-veil.js)
        Object.assign(copy.style, WHOLE, { objectFit: 'cover' });
        el.append(copy);
    } else if (painting) el.append(painting);
    canvas.before(el);
    const seen = still || !painting || painting.complete ? Promise.resolve() : new Promise((resolve) => ['load', 'error'].forEach((come) => painting.addEventListener(come, resolve, { once: true })));
    return { seen, go: (seconds) => void setTimeout(() => el.remove(), seconds * 1000 + 60) }; // for the picture, never audio
}
