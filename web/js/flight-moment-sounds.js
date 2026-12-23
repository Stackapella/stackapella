// What a flight's rare moment sounds like (docs/fly-worlds-plan.md, "Moments"): small and warm, in the song's own key, and set off by the
// singer. A ring caught while it's there rings two or three tones of the chord where it rings one, down for what falls and up for what
// rises, at the chime's own level and by its own rules (kite-game.js, chimePitch): never the note being sung or the next, never on a speaker
// while a mic is open, and a ring missed has none. Then, once the tune is home, the end's bells say it in a short figure of its own
// (flight-victory.js), on a speaker too. Only a few have a sound: most of what's seen is better quiet.
//
// Pure, unit-tested (tests/flight-moment-sounds.test.js), and all from the flight's number: the same sung, watched or saved as a video.

import { worldFor } from './flight-world/worlds.js';
import { drawingOf, MOMENTS, momentsFor } from './flight-world/wonders/moments.js';
import { chimePitch, chimeTones } from './kite-game.js';

/** The figure that waits for the sunrise (flight-victory.js). */
export const SUNRISE = 'sunrise';
/** `ring`: which way the tones of a ring go while it's there, -1 down or 1 up. `end`: its figure (FIGURES). One not here is better quiet. */
export const SOUNDS = {
    star: { ring: -1 },
    meteors: { ring: -1, end: 'shower' },
    starshower: { ring: -1, end: 'shower' },
    starstorm: { ring: -1, end: 'storm' },
    starsnow: { ring: -1, end: 'snow' },
    rainbow: { ring: 1, end: 'bow' },
    doublebow: { ring: 1, end: 'bows' },
    comet: { end: 'comet' }, // there for the rest of the night: at every ring it would be too much
    eclipse: { end: 'eclipse' }, // the light goes: nothing is added to that while it does
    starwhale: { end: 'whale' },
    mistwhale: { end: 'whale' },
    swans: { ring: 1, end: 'wings' },
    swanlake: { ring: 1, end: 'wings' },
    companion: { end: 'pair' },
    skyful: { ring: 1, end: 'planes' },
    balloon: { ring: 1, end: 'balloons' },
    dawnballoons: { end: SUNRISE }, // they go up with the sun, and so does it
};
const APART = 0.075; // seconds between a ring's tones
const TOP = 103; // midi: higher is a whistle

/**
 * What sounds on this flight: `{ ring(beat), end }`: which way a ring caught then goes (0: as always), and the figure for the end, or null.
 * One whose picture didn't come (`drawn`) isn't there, so it's silent. Of two, the rarer has the end.
 */
export function soundsOf(course, flight, drawn = (name) => !MOMENTS[name].draw || !!drawingOf(name)) {
    const here = momentsFor(worldFor(course.song, flight), course, flight).filter(({ name }) => SOUNDS[name] && drawn(name));
    const ends = here.filter(({ name }) => SOUNDS[name].end).sort((a, b) => (b.tier === 'legend') - (a.tier === 'legend'));
    return {
        ring: (beat) => SOUNDS[here.find(({ name, from, to }) => SOUNDS[name].ring && beat >= from && beat <= to)?.name]?.ring ?? 0,
        end: ends.length ? SOUNDS[ends[0].name].end : null,
    };
}

/** A caught ring's tones, `[{ midi, after }]`, `after` in seconds: the chime it always has, or with a moment there (`way`) up to three, that one among them. */
export function ringTones(course, beat, streamers, way = 0) {
    const usual = chimePitch(course, beat, streamers);
    if (usual === null) return [];
    if (!way) return [{ midi: usual, after: 0 }];
    const tones = chimeTones(course, beat);
    const lowest = course.high + 4; // over the tune, as the chime is
    const ladder = Array.from({ length: Math.max(usual, TOP) - lowest + 1 }, (_, i) => lowest + i).filter((midi) => tones.includes(midi % 12));
    const from = Math.max(0, Math.min(ladder.indexOf(usual), ladder.length - 3));
    const few = ladder.slice(from, from + 3);
    return (way < 0 ? few.reverse() : few).map((midi, i) => ({ midi, after: i * APART }));
}

// The figures: `[seconds, step, level, pan]`, `step` in semitones over the home bell, 'third' being the chord's own.
const BOW = (third) => [[0, 0, 0.55, -0.6], [0.1, third, 0.55, -0.35], [0.2, 7, 0.56, 0], [0.3, 12, 0.57, 0.3], [0.4, third + 12, 0.6, 0.6]];
const FIGURES = {
    // Three fall.
    shower: (third) => [[0, third + 24, 0.62, 0.5], [0.17, 19, 0.58, 0], [0.34, 12, 0.6, -0.5]],
    // One, then more than you could count, from one side of the sky to the other, and the last lands home.
    storm: (third) => [[0, 36, 0.5, 0.7], [0.2, 31, 0.5, -0.6], [0.34, third + 24, 0.52, 0.5], [0.45, 24, 0.52, -0.4], [0.54, 19, 0.54, 0.3], [0.62, third + 12, 0.54, -0.2], [0.7, 12, 0.56, 0.1], [0.78, 7, 0.58, 0], [0.9, 0, 0.72, 0]],
    // As slowly as snow.
    snow: (third) => [[0, 31, 0.5, -0.5], [0.3, third + 24, 0.48, 0.4], [0.6, 24, 0.46, -0.3], [0.9, 19, 0.46, 0.2]],
    bow: BOW,
    // One bow goes up, and the other, an octave over it and its colors the other way round, comes down.
    bows: (third) => [...BOW(third), [0.56, third + 24, 0.36, 0.6], [0.65, 24, 0.34, 0.3], [0.74, 19, 0.33, 0], [0.83, third + 12, 0.32, -0.35], [0.92, 12, 0.31, -0.6]],
    // From both sides to the middle, as the moon to the sun.
    eclipse: () => [[0, 0, 0.55, -0.7], [0.01, 24, 0.42, 0.7], [0.35, 7, 0.55, -0.35], [0.36, 19, 0.42, 0.35], [0.78, 12, 0.7, 0]],
    // Low, slow, and left as a question.
    whale: (third) => [[0, 0, 0.68, -0.3], [0.4, 7, 0.58, 0.1], [0.85, third, 0.58, 0.4]],
    // Two by two off the water, a little quicker each time.
    wings: (third) => [[0, 0, 0.5, -0.5], [0.02, 7, 0.42, -0.4], [0.26, 7, 0.5, -0.1], [0.28, 12, 0.42, 0], [0.49, 12, 0.5, 0.2], [0.51, third + 12, 0.42, 0.3], [0.69, third + 12, 0.5, 0.5], [0.71, 19, 0.42, 0.6]],
    // One, and another beside it.
    pair: (third) => [[0, 12, 0.52, -0.5], [0.15, third + 12, 0.52, -0.4], [0.42, 19, 0.44, 0.4], [0.57, 24, 0.44, 0.5]],
    // As light as paper, and never quite straight.
    planes: (third) => [[0, third + 12, 0.42, -0.7], [0.11, 24, 0.44, -0.3], [0.22, 19, 0.42, 0.1], [0.35, third + 24, 0.44, 0.4], [0.5, 24, 0.42, 0.7], [0.68, third + 24, 0.36, 0.1]],
    // Up, in no hurry.
    balloons: (third) => [[0, 0, 0.6, -0.3], [0.3, 7, 0.54, 0], [0.6, 12, 0.5, 0.2], [0.9, third + 12, 0.46, 0.4]],
    [SUNRISE]: (third) => [[0, 0, 0.5, -0.4], [0.5, 7, 0.44, -0.1], [1, 12, 0.4, 0.2], [1.5, third + 12, 0.36, 0.4]],
    // One low bell, and its fifth far off.
    comet: () => [[0, 0, 0.6, -0.2], [0.03, 12, 0.35, 0.2], [0.75, 19, 0.3, 0.5]],
};
/** A moment's figure over the home bell `low`, `minor` or not, from `at` seconds: chimes, for the end's score. In a high key it's without its highest. */
export function figureOf(name, { at, low, minor }) {
    const notes = (FIGURES[name]?.(minor ? 3 : 4) ?? []).filter(([, step]) => low + step <= TOP);
    return notes.map(([after, step, level, pan]) => ({ kind: 'chime', at: at + after - notes[0][0], midi: low + step, level, pan, long: 0.8, moment: true }));
}
