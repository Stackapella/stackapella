// Where a pitch is in Fly the Song's picture (docs/kite-game-plan.md, "Reading the height"; Hillel, 2026-12-22, of the notes at the
// left: "i expect the notes to only move from left to right"). One frame for the whole song: its lowest note low in the picture, its
// highest high, every semitone the same step between. The camera never follows the tune; the plane does all the climbing. So a note's
// height on the screen is one number from the moment it's seen to the moment it's sung, level with where the plane has to be.
//
// The camera looks level, and the picture is moved up or down by shifting the lens (`shiftOf`), as a view camera's back is: however high
// the eye is and however wide the lens, a pitch at the plane's distance is drawn on the same line. Pure, no three.js: the land reads it too.
//
//   const unit = unitOf(course);                                  its step for a semitone
//   const frame = frameOf(course);                                heights, over the song's own floor (as the scene's yOf)
//   const view = viewOf(frame, { width, height, lens, top });     a screen's `{ pixels, center, sinks, distance }`
//   heightIn(view, frame, y)                                      px from the top, for the height `y`

import { everyNote } from './kite-game.js';

const [LEAST, MOST, SPAN] = [0.7, 1.2, 9.5]; // world units a semitone, up, and what a song's range comes to between them
export const NEAREST = 11; // the plane's no nearer than this, so a song of three notes isn't flown in close-up
const TOP = 76; // px kept over the highest note: Back, and a dab's own half
const BOTTOM = 150; // and under the lowest: two lines of words over a phone's own bar (100), half the plane, and air between
const SHORT = 84; // on a phone on its side: one line of them
const SINKS = [108, 64]; // px from the foot, tall and on its side: a voice under the whole song sinks no further, so the plane's off the words

const sungIn = (course) => everyNote([...course.notes, ...course.forks]).map((note) => note.midi); // the harmony's paths are in the picture too

/** World units a semitone, up: more for a narrow song, so its high notes are high over its low ones too. */
export function unitOf(course) {
    const pitches = sungIn(course);
    return Math.max(LEAST, Math.min(MOST, SPAN / Math.max(1, Math.max(...pitches) - Math.min(...pitches))));
}

/** The song's heights: its lowest and highest note, and the middle, where the picture is hung. */
export function frameOf(course) {
    const unit = unitOf(course);
    const heights = sungIn(course).map((midi) => (midi - course.low) * unit);
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    return { low, high, middle: (low + high) / 2, reach: (high - low) / 2 };
}

const halfOf = (lens) => Math.tan((lens * Math.PI) / 360);

/** How far back the eye is for the same picture of the plane through a `lens` of so many degrees. */
export const distanceOf = ({ height, pixels }, lens) => height / 2 / halfOf(lens) / pixels;

/** A screen's view of a frame: `pixels` to a unit of height, `center` the middle's own place, px from the top, and the plane's `distance`. */
export function viewOf(frame, { width, height, lens, top: kept = 0 }) {
    const top = Math.max(TOP, kept);
    const short = height < 500;
    const bottom = height - (short ? SHORT : BOTTOM);
    const pixels = Math.min((bottom - top) / Math.max(0.01, frame.high - frame.low), height / 2 / halfOf(lens) / NEAREST);
    return { width, height, pixels, center: (top + bottom) / 2, sinks: height - SINKS[Number(short)], distance: distanceOf({ height, pixels }, lens) };
}

export const heightIn = (view, frame, y) => view.center - (y - frame.middle) * view.pixels;

/** How far to shift the lens for an eye at the height `eye`, in half pictures: a level camera's picture, moved up by it, has every height where heightIn says. */
export const shiftOf = (view, frame, eye) => 1 - (2 * view.center) / view.height + ((eye - frame.middle) * 2 * view.pixels) / view.height;
