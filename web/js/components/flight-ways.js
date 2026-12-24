// A flight's small pictures (views/kite.js; components/flight-share.js): which part of its canvas makes its still, and the picture of a song's land
// (icons/fly/lands/, by tool/fly_lands.py), or none on a line too slow for one.

import { WORLDS, worldFor } from '../flight-world/worlds.js';

const thrifty = () => navigator.connection?.saveData === true || /(^|-)2g$/.test(String(navigator.connection?.effectiveType ?? ''));

/**
 * Which part of a flight's canvas makes its still, 9 by 16: the plane just under the middle, clear of Share's play sign (flight-share.js), and well left of it, so
 * the word being sung, which comes in from the right, is whole beside it. `plane` is where it is, 0 to 1 across and down. Null when that leaves too little of the canvas,
 * or cuts a wing off: on a phone it flies near the left edge, which is fine. `roomy`: Share shows a strip of it, two fifths as high (flight-share.js), and the ring has
 * air all round there; a plane high or low in the sky leaves only a small box, which it fills.
 */
export function stillBox(plane, { width, height }) {
    const [across, down] = [((plane.left + plane.right) / 2) * width, ((plane.top + plane.bottom) / 2) * height];
    const tall = Math.min(height * 0.88, (width * 16) / 9, down / 0.55, (height - down) / 0.45);
    const wide = (tall * 9) / 16;
    if (!(tall >= height * 0.4)) return null;
    const x = Math.max(0, Math.min(width - wide, across - wide * 0.3, plane.left * width));
    const whole = plane.left * width >= x && plane.right * width <= x + wide;
    return whole ? { x, y: down - tall * 0.55, wide, tall, roomy: (plane.right - plane.left) * width <= wide * 0.55 } : null;
}

/** The picture of the land a song (`{ id, genre }`) is flown over, or null on a line it isn't worth. */
export function landOf(song) {
    const world = worldFor(song);
    return WORLDS[world] && !thrifty() ? `/icons/fly/lands/${world}.webp` : null;
}
