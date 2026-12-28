// Where a pitch is in Fly the Song's picture (docs/kite-game-plan.md, "Reading the height"; Hillel, 2026-12-22, of the notes at the
// left: "i expect the notes to only move from left to right"). One frame for the whole song: its lowest note low in the picture, its
// highest high, every letter of its key one step of the staff between (flight-staff.js; Hillel: "more like music staff"). The camera never follows the tune; the plane does all the climbing. So a note's
// height on the screen is one number from the moment it's seen to the moment it's sung, level with where the plane has to be.
//
// The camera looks level, and the picture is moved up or down by shifting the lens (`shiftOf`), as a view camera's back is: however high
// the eye is and however wide the lens, a pitch at the plane's distance is drawn on the same line. Pure, no three.js: the land reads it too.
//
//   const at = heightsOf(course);                                 at(midi): any pitch's height, over the song's own floor
//   const unit = unitOf();                                        a semitone's, all round, in every song
//   const frame = frameOf(course);                                its lowest and highest, the foot of its lowest ring, and the staff's lines
//   const view = viewOf(frame, { width, height, lens, top, foot });     a screen's `{ pixels, center, size, sinks, distance }`; `foot`, px kept under the lowest note
//   heightIn(view, frame, y)                                      px from the top, for the height `y`
//   ceilingAt(view, x, corners, nose); leaning(view, frame, y, ceiling)     how high a plane may be drawn, and the height it's drawn at
//   abreast(view, sides, free); asideOfGroup(…)                   how far apart planes fly on an upright screen, and the lens moved so they have what's free of it
//   heldIn(off, room)                                             a streamer's point kept in the picture

import { homesOf, LINES, staffOf } from './flight-staff.js';
import { widestOf } from './flight-reach.js';
import { inThePicture, pathX } from './kite-game.js';

/**
 * World units a semitone, up, the same in every song and key: the picture is fitted to the staff's five lines whatever the tune, so a bigger step
 * for a narrow song only put the eye further back, and the plane was smallest on the song everyone meets first (2026-12-23).
 */
const SEMITONE = 0.7;
export const NEAREST = 11; // the plane's no nearer than this, so a song of three notes isn't flown in close-up
const TOP = 76; // px kept over the highest note: Back, and a dab's own half
const BOTTOM = 170; // and under the lowest: its ring, the streamer under the plane, and land enough to fly over
const SHORT = 64; // on a phone on its side, where every step of the staff is needed for the words (js/flight-words.js)
const SINKS = [138, 48]; // px from the foot, tall and on its side: a voice under the whole song sinks no further
const UNDER_RING = 8; // px at least under the lowest ring, as wide as it may open (flight-reach.js)

const [ROOMY, MOST_ASIDE, SWAY] = [3, 0.32, 0.3]; // ring's halves there should be between the picture's middle and the staff; the most it's moved, of the staff's own width; and how much of a pair's sway is left
/**
 * On a computer the plane, its rings and its tail are drawn this much larger (Hillel, 2026-12-24: "yes, go with a quarter larger"), and everything else as it was: the notes' heights, the staff, the
 * words and the land. Where the top ring would be cut, the picture is let down first, till the lowest note is LOWEST px from its foot, and then it's as much of a quarter as fits: one size for a song.
 */
export const LARGER = 1.25;
const LOWEST = 130;
const STROKE = 0.3; // a ring's brush, past its middle circle
const OVER_RING = 4; // px at least over the highest ring
const TALLEST = 1080; // px: in a window taller than this what's kept over the highest note grows with it

const [LINE_OVER, LINE_UNDER, LINE_SHORT] = [46, 52, 16]; // px nearer the picture's edges a line of the staff may be than a note: nothing is sung there

const sungIn = (course) => inThePicture(course).map((note) => note.midi); // the harmony's paths are in the picture too

const kept = new WeakMap();
/** A course's staff, its steps' size and its frame, made once for the key it's in: at lift-off the song moves to the singer's own. */
function hungOf(course) {
    const last = kept.get(course);
    if (last && last.open === course.open && last.notes === course.notes && last.forks === course.forks && last.octave === course.octave) return last;
    const staff = staffOf(course);
    const steps = sungIn(course).map(staff.stepOf);
    const [least, most] = [Math.min(...steps), Math.max(...steps)];
    const floor = staff.stepOf(course.low);
    const heightOf = (step) => (step - floor) * ((SEMITONE * 12) / 7);
    const [low, high] = [heightOf(least), heightOf(most)];
    const feet = course.notes.map(({ midi }, i) => heightOf(staff.stepOf(midi - widestOf(course, i).down)));
    const round = ({ midi }, i, all) => ({ at: heightOf(staff.stepOf(midi)), reach: all === course.notes ? widestOf(course, i) : { up: course.tolerance, down: course.tolerance }, midi });
    const rings = [...course.notes.map(round), ...course.forks.map(round)].map(({ at, reach: { up, down }, midi }) => {
        const far = Math.min(heightOf(staff.stepOf(midi + up)) - at, at - heightOf(staff.stepOf(midi - down)));
        return [at, radiusOf({ up: far, down: far }, course.tolerance * SEMITONE) + STROKE];
    });
    const frame = { low, high, foot: Math.min(...feet), middle: (low + high) / 2, reach: (high - low) / 2, lines: [heightOf(LINES[0]), heightOf(LINES.at(-1))], rings };
    const made = { open: course.open, notes: course.notes, forks: course.forks, octave: course.octave, staff, heightOf, frame };
    kept.set(course, made);
    return made;
}

/**
 * How far the picture is moved left for the staff at its right, px, by shifting the lens as for its height, so nothing in it turns: on a phone the plane and
 * its ribbon need the room, on a wide screen there's enough. `ring`: a ring's own half; `start`: where the staff begins.
 */
export const asideFor = ({ width, ring, start }) => Math.max(0, Math.min(ROOMY * ring - (start - width / 2), MOST_ASIDE * (width - start)));

/**
 * The same in an upright picture with planes beside the singer's, which is at `x` before it's moved: their `middle` (px from it; `abreast`) is in the middle of what's
 * free, from the clef's end (`from`) to the staff (`start`), their wings over neither. There's hardly more room than that, so most of what the way's bends sway them is taken back.
 */
export const asideOfGroup = ({ x, width, start, from, middle }) => x + middle - (from + start) / 2 - SWAY * (x - width / 2);

/**
 * Where across the picture the plane flies at `beat`, px, once it's on its way: the camera's own place for it (kite-watercolor.js, cameraFollow), for what stands still beside it
 * (flight-words.js). `aside` and `group`: how far the lens is moved for the staff, or for planes beside it (`asideOfGroup`).
 */
export function acrossAt({ width, pixels, distance }, beat, { aside = 0, group = null } = {}) {
    const [x, off] = [pathX(beat) * 0.85 + pathX(beat + 3) * 0.15, pathX(beat)];
    const turn = Math.atan2((pathX(beat + 4) - x) * 0.5, distance + 14);
    const back = (distance - (off - x) * Math.sin(turn)) / Math.cos(turn);
    const at = width / 2 + ((off - x) * Math.cos(turn) - back * Math.sin(turn)) * pixels;
    return at - (group ? asideOfGroup({ ...group, x: at }) : aside);
}

/** How far in from the right the staff's notes stand in an upright video, a share of its width: TikTok's and Reels' own buttons lie over its outer 180 px of 1080. */
export const CLEAR_OF_BUTTONS = 0.172;

/**
 * The picture and its staff while the song comes to the singer's key (flight-key.js), and after: `was` and `now`, the course in the one key and the other (`inKey`), `u` from 0 to 1 of the way. The
 * rings' own heights are the same in every key; what's hung again for the new one is all of it on the screen, as at lift-off, and here it goes there bit by bit. `course` is the one flown, whose
 * notes the staff is asked for.
 */
export function between(course, was, now, u) {
    const mix = (a, b) => a + (b - a) * u;
    const [from, to] = [hungOf(was), hungOf(now)];
    const own = u < 0.5 ? from : to; // the signature is one key's or the other's
    const by = (u < 0.5 ? was : now).shift - course.shift;
    const as = (note) => ({ ...note, midi: note.midi + by });
    const staff = { ...own.staff, stepOf: (midi) => own.staff.stepOf(midi + by), signOf: (note) => own.staff.signOf(as(note)), ledgers: (midi) => own.staff.ledgers(midi + by), homes: homesOf(u < 0.5 ? was : now, own.staff), signed: Math.abs(2 * u - 1) }; // `signed`: the one signature goes before the other comes
    return {
        frame: { ...to.frame, ...Object.fromEntries(['low', 'high', 'foot', 'middle', 'reach'].map((name) => [name, mix(from.frame[name], to.frame[name])])), lines: from.frame.lines.map((line, i) => mix(line, to.frame.lines[i])) },
        staff,
        staffs: [from.staff, to.staff],
        heightOf: (step) => mix(from.heightOf(step), to.heightOf(step)),
        /** Both keys' views of the same screen, as one. */
        view(screen) {
            const [a, b] = [viewOf(from.frame, screen), viewOf(to.frame, screen)];
            const pixels = mix(a.pixels, b.pixels);
            return { ...b, pixels, ...Object.fromEntries(['center', 'size', 'sinks'].map((name) => [name, mix(a[name], b[name])])), distance: distanceOf({ height: screen.height, pixels }, screen.lens) };
        },
    };
}

/** The staff it's flown on (flight-staff.js). */
export const staffIn = (course) => hungOf(course).staff;

/** World units a semitone, up, taken all round (seven steps to twelve). */
export const unitOf = () => SEMITONE;

/** The height of a place on the staff, 0 its bottom line, over the song's own floor, in world units. */
export const heightOfStep = (course) => (step) => hungOf(course).heightOf(step);

/** Every pitch's height: `heightsOf(course)(midi)`. Asked for again when the song changes key, it needn't be: it always answers for the key it's in. */
export const heightsOf = (course) => (midi) => {
    const { staff, heightOf } = hungOf(course);
    return heightOf(staff.stepOf(midi));
};

/** And back: the pitch at a height. */
export function midiAtHeight(course, height) {
    const at = heightsOf(course);
    let [low, high] = [0, 127];
    for (let i = 0; i < 24; i++) {
        const middle = (low + high) / 2;
        if (at(middle) < height) low = middle;
        else high = middle;
    }
    return (low + high) / 2;
}

/**
 * How far up and down of `midi` its ring counts, in the picture: as far as a voice counts as in it (`reach`, `{ up, down }` in semitones; flight-reach.js).
 * That's a longer way on the side where the next note is only half a tone off, since there it's a whole step of the staff.
 */
export function reachOfRing(course, midi, { up, down } = { up: course.tolerance, down: course.tolerance }) {
    const at = heightsOf(course);
    return { up: at(midi + up) - at(midi), down: at(midi) - at(midi - down) };
}

const GROWS = 0.45; // of what a ring's open to shows as a bigger circle: more, and it would run off a phone's sides and over the ring behind it

/**
 * The radius a ring is drawn with: a true circle on its note, whatever its reach (Hillel, 2026-12-23: "can we make the rings more circular"). A
 * little bigger while it's open, never past what counts on either side, so all that's seen through it counts; `closest` when it's closed. What
 * counts outside it is forgiven, and never drawn.
 */
export const radiusOf = ({ up, down }, closest) => closest + Math.max(0, Math.min(up, down) - closest) * GROWS;

/** The song's heights: its lowest and highest note, the middle, where the picture is hung, and the staff's bottom and top lines. */
export const frameOf = (course) => hungOf(course).frame;

const halfOf = (lens) => Math.tan((lens * Math.PI) / 360);

/** How far back the eye is for the same picture of the plane through a `lens` of so many degrees. */
export const distanceOf = ({ height, pixels }, lens) => height / 2 / halfOf(lens) / pixels;

/** How much larger the plane and its `rings` (`[height, half]` each, brush and all) are drawn on a wide screen, and how far the picture is let down for it, px: `{ size, down }`. */
function largerIn({ middle, rings }, { height, pixels, center, room }) {
    const over = (size) => Math.max(0, ...rings.map(([at, half]) => OVER_RING - center + (at - middle + half * size) * pixels)); // px the picture has to come down for that size
    const under = (size) => Math.min(room, ...rings.map(([at, half]) => height - UNDER_RING - center + (at - middle - half * size) * pixels)); // and may
    let [least, most] = [1, LARGER];
    if (over(most) <= under(most)) least = most;
    for (let i = 0; least < most && i < 12; i++) {
        const size = (least + most) / 2;
        if (over(size) <= under(size)) least = size;
        else most = size;
    }
    return { size: least, down: Math.max(0, Math.min(over(least), under(least))) };
}

/**
 * A screen's view of a frame: `pixels` to a unit of height, `center` the middle's own place, px from the top, and the plane's `distance`; `size`, how much larger than on a phone the plane, its
 * rings and its tail are drawn.
 */
export function viewOf(frame, { width, height, lens, top: kept = 0, foot = 0 }) {
    const short = height < 500;
    const wide = !short && width >= 700 && width >= height;
    const top = Math.max(TOP, kept) * (wide ? Math.max(1, height / TALLEST) : 1); // on a very large window, room in proportion: the rings there are larger too
    const under = Math.max(short ? SHORT : BOTTOM, foot);
    const bottom = height - under;
    // The staff's five lines are all in the picture too, whatever the tune: they may come a little nearer its edges than a note does.
    const [least, most] = frame.lines ?? [frame.low, frame.high];
    const clear = height - UNDER_RING;
    const [over, below] = frame.lines ? [top - LINE_OVER, bottom + (short ? LINE_SHORT : LINE_UNDER)] : [top, bottom];
    const pixels = Math.min(
        (bottom - top) / Math.max(0.01, frame.high - frame.low), (below - over) / Math.max(0.01, most - least),
        (bottom - over) / Math.max(0.01, most - frame.low), (below - top) / Math.max(0.01, frame.high - least), height / 2 / halfOf(lens) / NEAREST,
        (clear - top) / Math.max(0.01, frame.high - frame.foot),
    );
    const highest = Math.max(top + (frame.high - frame.middle) * pixels, over + (most - frame.middle) * pixels);
    const lowest = Math.min(bottom + (frame.low - frame.middle) * pixels, below + (least - frame.middle) * pixels);
    const center = Math.min((highest + lowest) / 2, clear + (frame.foot - frame.middle) * pixels);
    const room = height - Math.max(LOWEST, foot) - (center + (frame.middle - frame.low) * pixels);
    const { size, down } = !frame.rings || !wide ? { size: 1, down: 0 } : largerIn(frame, { height, pixels, center, room });
    return { width, height, pixels, center: center + down, size, sinks: height - Math.max(SINKS[Number(short)], foot - BOTTOM + SINKS[0]) + down, distance: distanceOf({ height, pixels }, lens) };
}

export const heightIn = (view, frame, y) => view.center - (y - frame.middle) * view.pixels;

const AIR = 8; // px between a plane and whatever is over it
export const WINGS = 0.8; // world units: half a plane across its wings, at a size of 1,
const TIPS = 0.35; // and how far over its middle their tips come

/**
 * How high a plane's middle may be, px from the top, at `x` px across, its nose `nose` world units over it (at a size of 1): all of it under the `corners`,
 * `{ left, right, bottom }` in px, which are the picture's own edge and the buttons that stand on it. It's eased in before a wing is under one.
 */
export function ceilingAt({ pixels, size = 1 }, x, corners, nose) {
    const unit = pixels * size;
    let ceiling = 0;
    for (const { left, right, bottom } of corners) {
        const off = Math.max(left - x, x - right) / (WINGS * unit); // 1 with a wing tip at its side, 0 with its middle there
        const near = Math.max(0, Math.min(1, (1.4 - off) / 0.4));
        const over = nose + (Math.min(nose, TIPS) - nose) * Math.max(0, Math.min(1, off));
        ceiling = Math.max(ceiling, (bottom + AIR + over * unit) * near);
    }
    return ceiling;
}

/**
 * The height a plane is drawn at: its own, `y`, and for a voice gone over or under the whole song, leaning on the picture's edge. `rings`: it has the
 * song's highest note to reach, whatever is over that.
 */
export function leaning(view, frame, y, ceiling, rings = false) {
    const past = (y - frame.middle) * view.pixels;
    const reach = frame.reach * view.pixels;
    const most = past > 0 ? Math.max(view.center - ceiling, rings ? reach + 20 : 0) : view.sinks - view.center; // px from the middle it may go
    const free = Math.max(0, Math.min(most - 12, reach + 8));
    const over = Math.abs(past) - free;
    return over <= 0 ? y : frame.middle + (Math.sign(past) * (free + (most - free) * (1 - Math.exp(-over / (most - free))))) / view.pixels;
}

const [TALL, WIDE, ROW] = [1.3, 2.4, 1.6]; // world units from one plane to the next, on a tall screen and a wide one; and from the first to the last on a tall one, so the words have room to come

/**
 * Planes beside the one that leads, at `sides` (in planes, 1 and -1 the nearest): how far `apart` they fly, in world units, and how far their own
 * `middle` is from the lead, and the row's `left` and `right` ends, wings and all. On an upright screen they share what's free between the clef's end (`from`, px) and the staff (`start`), so three or
 * four are closer than two, their wings before one another's.
 */
export function abreast({ width, height, pixels, size = 1 }, sides, { from = 0, start = width } = {}) {
    const wings = WINGS * size;
    const [first, last] = [Math.min(0, ...sides), Math.max(0, ...sides)];
    const apart = width >= height ? WIDE * size : Math.min(TALL, ROW / Math.max(1, last - first), ((start - from) / pixels - 2 * wings) / Math.max(1, last - first));
    return { apart, middle: ((first + last) / 2) * apart, left: first * apart - wings, right: last * apart + wings };
}

const LAST = 0.7; // world units from an edge where a streamer begins to bend along it

/** How far `off` its plane a streamer's point is drawn with only so much `room` that way: as far as it is, till it comes near the edge, and never over it. */
export function heldIn(off, room) {
    const all = Math.max(0.02, room);
    const free = Math.max(all * 0.6, all - LAST);
    const over = Math.abs(off) - free;
    return over <= 0 ? off : Math.sign(off) * (free + (all - free) * (1 - Math.exp(-over / (all - free))));
}

/** How far to shift the lens for an eye at the height `eye`, in half pictures: a level camera's picture, moved up by it, has every height where heightIn says. */
export const shiftOf = (view, frame, eye) => 1 - (2 * view.center) / view.height + ((eye - frame.middle) * 2 * view.pixels) / view.height;
