// The first picture of a flight's video (js/flight-film.js), which phones and chat apps show for it: the song's own watercolor, the game's plane in the free part of
// it with a ring it has caught, and the song's name on a sheet of paper at the foot, with the stars won on its top edge. Null for a song with no painting, for
// one whose license asks for a credit (a picture on its own can't carry it), or when it doesn't come soon: the video then opens as it always did.

import { fly, LEAD } from './flight-line.js';
import { titleOn } from './flight-paper.js';
import { paperStar, starPaint, starsFor } from './flight-star.js';
import { flight, result } from './kite-game.js';

const SOON = 4; // seconds for its two pictures, no more: the video is waiting
const SHEET = 0.77; // how far down the paper's top is
/** For so many won: which of the end card's three, how far from the middle of the paper's top, across, and its degrees, laid down by hand. One not won isn't drawn: nothing's missing. */
const STARS = [[], [[2, 0, -14, 118, 0]], [[1, -72, -6, 110, -10], [3, 72, -6, 110, 9]], [[1, -132, 4, 100, -10], [2, 0, -14, 118, 0], [3, 132, 4, 100, 9]]];

/** The stars this flight won: flown once more with nothing drawn, all at once. */
function wonBy({ course, octave, line }) {
    const state = flight(course, { octave });
    fly(state, course, line).until(course.beats * course.secondsPerBeat + LEAD + 5);
    return starsFor(result(state));
}

async function pictured(src, signal) {
    const picture = new Image();
    picture.src = src;
    let late = null;
    const over = new Promise((resolve, reject) => (late = setTimeout(() => reject(new Error('It did not come in time')), SOON * 1000))); // for a file, never audio
    try {
        await Promise.race([picture.decode(), over]);
    } finally {
        clearTimeout(late);
    }
    signal?.throwIfAborted();
    return picture;
}

/** A canvas `width` by `height`, or null. */
export async function songCover({ course, octave, line, title, game, width, height, signal = null }) {
    const its = globalThis.stackapellaPaper?.paintingOf?.(course.song?.id);
    if (!its || its.credit) return null;
    try {
        const [painting, plane] = await Promise.all([pictured(its.src(1440), signal), pictured('/icons/fly/cover-plane.webp', signal)]);
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const g = canvas.getContext('2d', { alpha: false });
        const [across, down] = its.focus.split(' ').map((spot) => parseFloat(spot) / 100);
        const k = Math.max(width / painting.naturalWidth, height / painting.naturalHeight);
        const [wide, tall] = [painting.naturalWidth * k, painting.naturalHeight * k];
        const kept = (value, most) => Math.min(Math.max(value, 0), most);
        g.imageSmoothingQuality = 'high';
        g.drawImage(painting, -kept(across * wide - width / 2, wide - width), -kept(down * tall - height * 0.42, tall - height), wide, tall);
        const size = width * 0.44;
        g.drawImage(plane, width * 0.09, height * 0.13, size, (size * plane.naturalHeight) / plane.naturalWidth);
        const top = Math.round(height * SHEET);
        titleOn(g, { title, line: game, x: width / 2, top, width: width * 0.86, k: width / 1080 });
        STARS[wonBy({ course, octave, line })].forEach(([which, x, y, size, turn]) => {
            const px = Math.round((size * width) / 1080);
            g.save();
            g.translate(width / 2 + (x * width) / 1080, top + (y * width) / 1080);
            g.rotate((turn * Math.PI) / 180);
            for (const star of [paperStar(px, which), starPaint(px, which)]) g.drawImage(star, -px / 2, -px / 2);
            g.restore();
        });
        return canvas;
    } catch (error) {
        signal?.throwIfAborted();
        console.info('The video opens without the song\'s painting', error?.message ?? error);
        return null;
    }
}
