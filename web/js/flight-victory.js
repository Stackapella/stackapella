// The sound of having made it (docs/kite-game-plan.md, "The end"). Each caught ring goes up as a firework, and chimes as it
// opens, following the tune's own shape across the sky while it climbs; then the song's last line comes back quick, in bells over its
// own last chords, and lands home as the great fireworks open. The farther you flew, the fuller it is; every ring caught has a rising call
// of its own on the last three fireworks. A song that asks for a quiet sky (farewell.js) is a music box: slower, lower, nothing struck hard.
//
// The scene (kite-watercolor.js) opens each ring's own by `arrives` and the great fireworks from FIRST_LIGHT, so ear and eye agree. `victory` and
// what it's made from are pure (tests/flight-victory.test.js). The bells, the bang, the crackle and the room are worked out here a piece a
// frame while the song is flown (`bellsFor`), so the end only plays them. Everything's on the audio clock.

import { barSteps, chimeSteps, hertz, noise, roomSteps } from './flight-bells.js';
import { programme, TOGETHER } from './flight-world/wonders/farewell.js';
import { everyChime } from './flight-chimes.js';
import { figureOf, SUNRISE } from './flight-moment-sounds.js';
import { waitsFor } from './flight-world/wonders/moments.js';
import { worldFor } from './flight-world/worlds.js';
import { chordAt, everyNote } from './kite-game.js';

export const RISE = 3.4; // seconds from the end of the song until the rings have all gone up
export const READ = 4.6; // then the tune is left to be read
export const LIGHT = RISE + READ - 1.2; // when the horizon first warms, the last spark still falling: the morning, its birds and its chord go by it
export const FIRST_LIGHT = 2.6; // when the first of the farewell opens: the melody nearly written
/** When ring `i` of `n` reaches its star, as a share of RISE: the first few apart, then quicker and quicker. */
export const arrives = (i, n) => 0.36 + 0.44 * (i / Math.max(1, n - 1)) ** 0.8;
/** And in seconds from the song's end: when it opens in the sky, its note sounds and it's counted (flight-count.js). */
export const opensAt = (i, n) => RISE * arrives(i, n);

const MOST = 30; // chimes: more than this in a second and a half is a buzz
const FEW = 14; // for a quiet song
const LINE = 9; // the most notes of the last line to come back
const QUICKEST = 0.07; // the least share of the line between two of its notes, or a tune is a blur
const AFTER_CALLS = [1.4, 1.75]; // seconds after home that a rare moment has its say; later when every ring was caught, with their calls to ring first
const SETTLED = 0.5; // seconds an end card takes to come, before its first star
const RAYS = [-0.7, -0.25, 0.42, 0.81, 1.3]; // when the northern lights glint, in seconds from their grandest
const HOME = 56; // midi: the lowest a home bell is. Counted from D4, C's and its neighbors' were nearly an octave over D's, and shrill
const QUIET_HOME = 5.1; // when a quiet song gets home, with no firework to meet

const mod = (a, b) => ((a % b) + b) % b;
const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
/** The first `pc` at or above `low`. */
const above = (pc, low) => low + mod(pc - low, 12);

/** The rings caught, in the order they were sung: `[{ midi, x }]`, `x` -1 to 1 across the sky (`placed`: the scene's fireworks, which know it). */
export function caughtOn(course, state, placed = []) {
    const through = (rings, states) => rings.filter((_, i) => states[i].state === 'through');
    return [...through(course.notes, state.rings), ...through(course.forks, state.forks)]
        .sort((a, b) => a.beat - b.beat)
        .map((ring, i) => ({ midi: ring.midi, x: placed[i]?.x ?? (2 * ring.beat) / course.beats - 1 }));
}

/**
 * The song's last line, up to where it comes home: `[{ midi, before, tones }]`, `before` 1 at its first note to 0 at home, `tones` the
 * chord it's sung over (chordAt). Home is where the last chord and the last pitch have both arrived.
 */
export function lastLine(course) {
    const notes = everyNote(course.notes);
    const end = notes.at(-1);
    const other = notes.findLastIndex((note) => note.midi !== end.midi);
    const lands = (other < 0 ? end : notes[other + 1]).beat;
    const home = Math.max(lands, Math.min(course.chords.at(-1)?.beat ?? 0, end.beat + end.length));
    const before = notes.filter((note) => note.beat < home - 0.01);
    const phrase = course.phrases.findLast(([from]) => from < home - 0.01)?.[0] ?? 0;
    let line = before.filter((note) => note.beat >= phrase - 0.01).slice(-LINE);
    if (line.length < 4) line = before.slice(-6);
    // Too quick to follow once it's hurried home, it starts later; still too quick, it leaves out its passing notes.
    const share = (note, i) => ((line[i + 1]?.beat ?? home) - note.beat) / (home - line[0].beat);
    while (line.length > 4 && line.some((note, i) => share(note, i) < QUICKEST)) line = line.slice(1);
    line = line.filter((note, i) => share(note, i) >= QUICKEST);
    return line.map((note) => ({ midi: note.midi, before: (home - note.beat) / (home - line[0].beat), tones: chordAt(course, note.beat) }));
}

/** The tune's own shape on the home key's five notes, lifted as it goes, so it climbs; the last is always home. */
function climb(caught, scale, { most, from, lift, end }) {
    const n = caught.length;
    const count = Math.min(most, n);
    const ladder = Array.from({ length: 40 }, (_, i) => 67 + i).filter((midi) => midi <= end && scale.includes(midi % 12));
    const middle = mean(caught.map((ring) => ring.midi));
    const last = [-1, -1];
    return Array.from({ length: count }, (_, j) => {
        const i = count === n ? j : Math.round((j * (n - 1)) / (count - 1));
        const up = count === 1 ? 1 : j / (count - 1);
        const wanted = from + (caught[i].midi - middle) * 0.6 + lift * up;
        // The nearest that hasn't just rung: a tune that stays on a note or rocks between two would only pile up.
        const far = (k) => Math.abs(ladder[k] - wanted) + (last.includes(k) ? 99 : 0);
        const at = ladder.reduce((best, _, k) => (far(k) < far(best) ? k : best), 0);
        last.shift();
        last.push(at);
        return { at: opensAt(i, n), midi: j === count - 1 ? end : ladder[at], up, pan: caught[i].x * 0.75 };
    });
}

/** Four tones of a chord close together, moving as little as they can from `next`: how singers would. */
function voiced(tones, next) {
    const all = Array.from({ length: 30 }, (_, i) => 57 + i).filter((midi) => tones.includes(midi % 12));
    const choices = all.slice(0, tones.length).map((_, i) => all.slice(i, i + 4));
    const moved = (four) => four.reduce((sum, midi, i) => sum + Math.abs(midi - (next?.[i] ?? midi)), 0);
    return choices.reduce((best, four) => (moved(four) < moved(best) ? four : best));
}

/**
 * Under the northern lights: the home chord held by strings, from a thread under the last spark until the morning's `light`. High and thin at first, a voice at a time, as the curtains come
 * over; then, as they fill the sky, its body comes in below, an octave, a fifth and two octaves down, and it swells with their own brightening. One voice leans on the chord's
 * third and gives way to it. Small bells glint in it, as the rays do. All of it thins as the day comes in underneath. Every voice drifts, none slides.
 */
function curtains(root, { minor, quiet, light, fullest: whole }) {
    const high = above(root, 74);
    const from = whole - 2.2; // they rise
    const third = minor ? 3 : 4;
    const soft = quiet ? 0.55 : 1;
    // [half steps from `high`, across the sky from and to, how bright (times its own pitch), its level over time]
    const voices = [
        [0, -0.5, 0.1, 1.6, [from - 2.4, 0], [from - 0.4, 0.62], [from + 1.4, 0.8], [light - 0.6, 0.85], [light + 2.2, 0]],
        [-5, 0.5, -0.1, 1.8, [from - 0.8, 0], [whole - 0.4, 0.8], [light - 0.2, 0.8], [light + 2.8, 0]],
        [minor ? 5 : 2, 0.2, 0.6, 1.6, [from - 0.2, 0], [from + 1.3, 0.42], [whole + 0.5, 0]],
        [third, 0.6, 0.2, 1.6, [whole - 0.5, 0], [whole + 1.3, 0.7], [light + 0.2, 0.6], [light + 1.8, 0]],
        [7, -0.7, -0.3, 1.6, [whole - 0.4, 0], [whole + 1.6, 0.36], [light + 1, 0]],
        [-12, -0.4, -0.1, 2.4, [from + 0.2, 0], [whole, 0.8], [light - 0.7, 1.1], [light + 0.7, 0.55], [light + 2.8, 0]],
        [-17, 0.4, 0.2, 2.8, [from + 0.9, 0], [whole + 0.8, 0.8], [light - 0.8, 1.1], [light + 0.6, 0.55], [light + 2.6, 0]],
        [third - 12, 0.1, 0.5, 2.4, [whole - 0.1, 0], [Math.min(whole + 1.4, light - 0.9), 0.7], [light - 0.6, 0.8], [light + 0.5, 0.4], [light + 2, 0]],
        [-24, 0, 0, 3.4, [from + 1.6, 0], [Math.min(whole + 1.5, light - 0.9), 0.9], [light - 0.4, 1.1], [light + 0.9, 0.7], [light + 3, 0]],
    ];
    const held = voices.map(([step, pan, to, bright, ...level]) => ({ kind: 'glow', at: level[0][0], midi: high + step, pan, to, bright, level: level.map(([at, v]) => [at, v * soft]) }));
    // The glints: tones the end has already rung, so nothing more is made for them. A few with the rays, then four with the plane as it comes back small and crosses under them, from right to left.
    const low = above(root, HOME);
    const tones = (quiet ? [low + 12, low + 12 + third, low + 19] : [low + 24, low + 31, low + 24 + third]).map((midi) => (midi > 103 ? midi - 12 : midi));
    const rays = RAYS.map((after, i) => [whole + after, tones[(i * 2) % 3], 0.38 + 0.04 * (i % 3), 0.7 * Math.sin(2.4 * i + 1)]).filter(([at]) => at < light - 2.4);
    const plane = [[-2.1, 0, 0.5, 0.75], [-1.93, 1, 0.46, 0.6], [-1.2, 2, 0.4, 0.3], [-0.55, 1, 0.36, 0]].map(([before, tone, level, pan]) => [light + before, tones[tone], level, pan]);
    const glints = [...rays, ...plane].map(([at, midi, level, pan]) => ({ kind: 'chime', at, midi, level, pan, lights: true }));
    return [...held, ...glints];
}

/**
 * What sounds, in seconds from the song's end: `[{ kind, at, ... }]`. `caught` from caughtOn, `rings` the song's, `line` from lastLine,
 * `home` its last chord as pitch classes, the root first (chordAt), `share` of all there was to catch, `quiet` for a song with falling
 * stars, `still` for a picture that doesn't move, `moment` a rare one's figure (flight-moment-sounds.js) or null, `card` when an end card that lets the sky be seen first is there, for its `stars` to ring on it (0: it's there before them), `until` how many seconds a video runs on (null: the game, where nothing has to end), `light` when the morning comes: later when the northern lights have the sky first (flight-world/northern.js), and then they're heard (`curtains`), `fullest` when they have the whole sky (lightsAt, flight-world/northern.js). The kinds: `chime` and `bell` (`midi`, `level`, `pan`, `long` till it's damped),
 * `strings` (one for it all), `drum` (`midi`), `bang` and `crackle` (a firework's), `air` and `glow` (one voice of the strings under the northern lights, `to` where it drifts, `bright` how open it is).
 */
export function victory({ caught, rings, line, home, share = caught.length / rings, quiet = false, still = false, moment = null, until = null, light = LIGHT, fullest = LIGHT + 2.2, stars = 0, card = 0 }) {
    if (!caught.length || !home?.length) return [];
    const root = home[0];
    const minor = home.includes(mod(root + 3, 12));
    const scale = (minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map((step) => mod(root + step, 12));
    const won = !quiet && caught.length >= rings / 2;
    const every = !quiet && caught.length >= rings;
    const score = [];

    const top = above(root, quiet ? 79 : 86);
    const chimes = climb(caught, scale, { most: quiet ? FEW : MOST, end: top, from: quiet ? 76 : 75, lift: quiet ? 5 : top - 77 });
    const crowd = Math.max(1, chimes.length / 12) ** -0.35; // many together are no louder than a few
    const lit = chimes.at(-1).at;
    for (const { at, midi, up, pan } of chimes) score.push({ kind: 'chime', rises: true, at, midi, pan, level: (quiet ? 0.52 + 0.1 * up : 0.5 + 0.4 * up) * crowd, long: quiet ? 0.9 : Math.max(0.12, Math.min(0.45, lit + 0.12 - at)) }); // damped as the line begins
    // The last one has a body, an octave under it: the count of the rings comes to its number there.
    score.push({ kind: 'chime', rises: true, at: lit + 0.012, midi: chimes.at(-1).midi - 12, pan: chimes.at(-1).pan * 0.5, level: quiet ? 0.36 : 1.2, long: quiet ? 0.9 : 0.4 });

    // Home meets the first of the great fireworks, which come together at the end of the farewell.
    const shots = programme(share, RISE + READ - FIRST_LIGHT).map((shot) => ({ ...shot, at: FIRST_LIGHT + shot.at }));
    let great = shots.length - 1;
    while (great > 0 && Math.abs(shots[great].at - shots[great - 1].at - TOGETHER) < 0.001) great -= 1;
    const lands = quiet ? QUIET_HOME : shots[great].at;

    // The last line again, easing as it comes home; its chords under it, the bells an octave or two over the voice.
    const from = lit + (quiet ? 0.4 : 0.17);
    /** How much later the stars and what follows them ring, the first of them `at`. */
    const waits = (at) => (stars && card ? Math.max(0, card + SETTLED - at) : 0);
    const played = line.map((note) => ({ ...note, at: lands - (lands - from) * note.before ** 0.93 }));
    const chords = played.filter((note, i) => !i || note.tones.join() !== played[i - 1].tones.join());
    const lift = played.length ? 12 * Math.round(((quiet ? 81 : 87) - mean(played.map((note) => note.midi))) / 12) : 0;
    played.forEach(({ at, midi, tones }, i) => {
        const along = i / played.length;
        const level = quiet ? 0.62 : (won ? 0.6 : 0.55) + 0.15 * along;
        const pan = 0.5 * along - 0.25;
        const long = quiet ? 0.7 : 0.3;
        score.push({ kind: quiet ? 'chime' : 'bell', at, midi: midi + lift, level, pan, long });
        if (!won) return;
        score.push({ kind: 'chime', at: at + 0.004, midi: midi + lift - 12, level: level * 0.65, pan, long });
        const under = [3, 4, 5, 6, 7, 8, 9].map((down) => midi + lift - down).find((m) => tones.includes(m % 12));
        if (under) score.push({ kind: 'chime', at: at + 0.008, midi: under, level: level * 0.55, pan: -pan, long });
    });

    // Strings: the home chord comes up under them, then moves as the song's own chords do.
    const homeVoices = voiced(home, null);
    let next = homeVoices;
    const steps = [{ at: lands, tones: home, voices: homeVoices }];
    for (const { at, tones } of [...chords].reverse()) steps.unshift({ at, tones, voices: (next = voiced(tones, next)) });
    steps.unshift({ at: 1, tones: home, voices: voiced(home, next) });
    const loud = quiet ? 0.6 : won ? 1 : 0.6;
    score.push({
        kind: 'strings', at: 1, bass: won ? from : lands,
        steps: steps.map(({ at, tones, voices }) => ({ at, midis: [above(tones[0], 36), above(tones[0], 36) + 12, ...voices] })),
        level: [[1, 0], [lit, 0.6 * loud], [lands - 0.06, 0.75 * loud], [lands + (quiet ? 0.3 : 0.05), loud], [lands + 1.3, 0.8 * loud]],
        bright: [[1, 350], [lit, quiet ? 700 : 1300], [lands - 0.06, quiet ? 750 : won ? 1900 : 1500], [lands + 0.06, quiet ? 750 : won ? 3200 : 1600], [lands + 1.3, 700]],
        fade: 0.42,
    });

    const low = above(root, HOME); // the home bells
    const third = low + (minor ? 3 : 4);
    // With the light: what goes up with the sun, and in a video, which ends there, the home chord again, soft and low, till it fades with the picture.
    const sunrise = moment === SUNRISE ? figureOf(moment, { at: light + 0.6, low, minor }) : [];
    const alone = light - LIGHT > 3; // the lights have the sky long enough for strings of their own
    if (alone) sunrise.push(...curtains(root, { minor, quiet, light, fullest }));
    if (until > light + 3) {
        const soft = quiet ? 0.22 : 0.3;
        const from = (alone ? light : LIGHT) - 2; // where the morning is only a little later they come when they always did, and no silence before it
        sunrise.push({
            kind: 'strings', at: from, bass: from, steps: [{ at: from, midis: [above(root, 36), above(root, 36) + 12, ...homeVoices] }],
            level: [[from, 0], [from + 2.8, soft], [until - 2.4, soft], [until - 0.3, 0]], bright: [[from, 400], [light + 0.8, 1200], [until - 0.3, 600]], fade: 0.05,
        });
        [low, low + 7, third + 12].forEach((midi, i) => sunrise.push({ kind: 'chime', at: until - 2.9 + 0.12 * i, midi, level: 0.42 - 0.05 * i, pan: 0.3 * (i - 1), long: 1 }));
    }
    if (quiet) {
        [low, low + 7, third + 12].forEach((midi, i) => score.push({ kind: 'chime', at: lands + 0.08 * i, midi, level: 0.62, pan: 0.3 * (i - 1) }));
        const later = waits(lands + 0.6);
        for (let i = 0; i < stars; i++) score.push({ kind: 'chime', at: lands + 0.6 + later + 0.5 * i, midi: [low + 7, low + 12, third + 12][i], level: 0.5, pan: 0.3 * (i - 1), star: i });
        if (moment && moment !== SUNRISE) score.push(...figureOf(moment, { at: lands + (stars ? 0.9 + later + 0.5 * stars : 0.75), low, minor }));
        else if (stars) return [...score, ...sunrise];
        else [low + 19, third + 12, low + 12].forEach((midi, i) => score.push({ kind: 'chime', at: lands + 0.8 + 0.45 * i, midi, level: 0.48 - 0.07 * i, pan: 0.4 - 0.4 * i }));
        return [...score, ...sunrise];
    }
    const struck = [low, low + 7, low + 12, third + 12, ...(won ? [low + 19, low + 24, third + 24] : [])];
    struck.forEach((midi, i) => score.push({ kind: 'bell', at: lands + 0.022 * i, midi, level: (won ? 1.35 : 0.8) - 0.06 * i, pan: 0.8 * (i / (struck.length - 1)) - 0.4 }));
    score.push({ kind: 'drum', at: lands, midi: above(root, 36), level: won ? 1 : 0.5 });
    if (won) {
        chords.forEach((note, i) => i && score.push({ kind: 'drum', at: note.at, midi: above(note.tones[0], 36), level: 0.4 }));
        score.push({ kind: 'air', at: lit, until: lands, level: 1 });
    }
    if (!still) {
        shots.forEach(({ at, big }, i) => {
            const pan = i % 2 ? 0.5 : -0.5;
            const level = (big ? 0.8 : 0.4) * (won ? 1 : 0.6);
            score.push({ kind: 'bang', at: at + 0.05, level, pan }, { kind: 'crackle', at: at + 0.3, level, pan });
        });
    }
    const later = waits(lands + TOGETHER);
    // The flight's rare moment, last of all, when the calls below have rung.
    if (moment && moment !== SUNRISE) score.push(...figureOf(moment, { at: lands + later + AFTER_CALLS[Number(every || stars > 0)], low, minor }));
    // After: every ring caught has its own call, up the chord on the last three fireworks; else a bell or two to say goodnight.
    // Before the end card the calls are its stars', one for each painted (components/flight-stars.js): `star`.
    if (every || stars) {
        [third + 12, low + 19, low + 24].slice(0, stars || 3).forEach((midi, i) => {
            const at = lands + later + TOGETHER * (i + 1);
            const pan = 0.35 * (i % 2 ? 1 : -1);
            score.push({ kind: 'bell', at, midi, level: 0.85 + 0.07 * i, pan, ...(stars ? { star: i } : {}) }, { kind: 'bell', at: at + 0.006, midi: midi - 12, level: 0.6, pan: -pan });
        });
        if (every) [third + 24, low + 31, low + 36].forEach((midi, i) => score.push({ kind: 'chime', at: lands + later + 1.17 + 0.09 * i, midi: midi > 103 ? midi - 12 : midi, level: 0.6 - 0.1 * i, pan: 0.5 - 0.4 * i }));
    } else (won ? [low + 19, third + 24] : [low + 19]).forEach((midi, i) => score.push({ kind: 'bell', at: lands + 0.55 + 0.4 * i, midi, level: 0.55 - 0.1 * i, pan: 0.35 - 0.7 * i }));
    return [...score, ...sunrise];
}

/** When this flight's morning comes, in seconds from the last note: LIGHT, but for one whose night has something to show first (moments.js, `waits`). */
export const lightOf = (course, flight = null, { filmed = false } = {}) => LIGHT + (flight === null ? 0 : waitsFor(worldFor(course.song, flight), course, flight, { filmed }));

/** The end of this flight. `placed`: the rings' fireworks as the scene placed them. */
export function victoryOf(course, state, { placed, quiet, still, moment, until, light, fullest, stars, card } = {}) {
    const caught = caughtOn(course, state, placed);
    const share = caught.length / Math.max(1, course.notes.length + course.forks.length); // as the scene counts it, for the fireworks
    return victory({ caught, rings: course.notes.length, line: lastLine(course), home: chordAt(course, course.beats), share, quiet, still, moment, until, light, fullest, stars, card });
}

/** A firework come down: drops of light on paper, thick at first. */
function crackle(rate, random) {
    const out = new Float32Array(Math.round(rate * 1.6));
    for (let drop = 0; drop < 70; drop++) {
        const at = Math.floor(out.length * 0.93 * Math.abs(random()) ** 1.6);
        const long = rate * (0.0006 + 0.0025 * Math.abs(random()));
        const level = (0.2 + 0.8 * random() ** 2) * (1 - at / out.length);
        for (let i = 0; i < long * 5 && at + i < out.length; i++) out[at + i] += level * random() * Math.exp(-i / long);
    }
    return out;
}

const SLICE = 3; // ms of a frame for what the end is played on, and for its notes

/**
 * What the end is played on, for `course` on `ctx`, and with `rings` each ring's own chime while it's flown (`ring(midi)`, a buffer; chimeBar). `more()` goes on making them, one a call at most and `ms` of work, so a slow
 * phone makes one over several frames, and says whether there's more to make: call it once a frame while the song is flown. Whatever isn't made by the end is made then.
 * With no `course` yet it's what every song's are played in, the room first, whose node is the one thing that can't be made in steps: begun before the singing, and `goesWith(course, how)` says the rest.
 */
export function bellsFor(ctx, course = null, how = {}) {
    const rate = ctx.sampleRate;
    const random = noise(); // the same every time
    const made = new Map();
    const buffer = (...sides) => {
        const kept = ctx.createBuffer(sides.length, sides[0].length, rate);
        sides.forEach((side, i) => kept.copyToChannel(side, i));
        return kept;
    };
    const make = {
        left: () => roomSteps(rate, random),
        right: () => roomSteps(rate, random),
        /** The room itself, ready to stand in: its own node, since taking the impulse in is work too. */
        *hall() {
            return Object.assign(ctx.createConvolver(), { normalize: false, buffer: buffer(get('left'), get('right')) });
        },
        *noise() {
            return buffer(new Float32Array(rate).map(random));
        },
        *crackle() {
            return buffer(crackle(rate, random));
        },
    };
    function* kept(steps) {
        return buffer(yield* steps);
    }
    const rung = new Map();
    const strike = noise(); // its own, so the end is what it is with it or without
    /** What's being made: `into[key]`, by `steps`. */
    const making = (into, key, steps) => ({ into, key, steps });
    const thing = (what) => making(made, what, make[what]?.() ?? kept(barSteps(rate, what, random)));
    const chime = (midi) => making(rung, midi, kept(chimeSteps(rate, midi, strike)));
    let now = null;
    /** A step more of it; null once it's made. */
    function step(it) {
        const { done, value } = it.steps.next();
        if (done) it.into.set(it.key, value);
        return done ? null : it;
    }
    /** One that's asked for: what's half made is finished first, so each has the noise it would have had. */
    function whole(into, key, begun) {
        while (now && !into.has(key)) now = step(now);
        if (!into.has(key)) for (let it = begun(key); it; it = step(it));
        return into.get(key);
    }
    const get = (what) => whole(made, what, thing);
    const ring = (midi) => whole(rung, midi, chime);
    const unless = (into, begun) => (key) => () => (into.has(key) ? null : begun(key));
    /** The end's bells of `course`: which they are is work of its own. */
    function its(course, { quiet = false, moment = null, until = null }) {
        // Every ring caught, and half of them, ring nearly every bell another flight would.
        const all = { rings: course.notes.map(() => ({ state: 'through' })), forks: course.forks.map(() => ({ state: 'ahead' })) };
        const half = { ...all, rings: all.rings.map((ring, i) => (i % 3 ? { state: 'missed' } : ring)) };
        const midis = [all, half].flatMap((state) => victoryOf(course, state, { quiet, moment, until })).filter((note) => ['chime', 'bell'].includes(note.kind)).map((note) => note.midi);
        wanted.push(...[...new Set(midis)].map(unless(made, thing)));
        return null;
    }
    const wanted = Object.keys(make).map(unless(made, thing));
    /** What it's for, once that's known: the rings' chimes come first, since the first ring is seconds away. */
    function goesWith(course, how = {}) {
        wanted.push(() => its(course, how));
        if (how.rings) wanted.unshift(...everyChime(course).map(unless(rung, chime)));
    }
    if (course) goesWith(course, how);
    return {
        ctx,
        goesWith,
        get,
        ring,
        more(ms = SLICE) {
            const from = performance.now();
            now ??= wanted.shift()?.() ?? null;
            while (now && (now = step(now)) && performance.now() - from < ms);
            return now !== null || wanted.length > 0;
        },
    };
}

const LOUD = 0.93; // the whole of it: home a little over the singing
const LEVELS = { chime: 0.075, bell: 0.085, strings: 0.06, drum: 0.14, bang: 0.42, crackle: 0.06, air: 0.05, glow: 0.058 };
/**
 * Where it plays, against that: on headphones as they land there's no recorded voice for it to sit with, only the piano they sang over, and after that it jumped at them. In a video, heard
 * with the voice just before it, home is as it's written, and only the rings going up are louder (`rising`), or they're a hole between the two.
 */
export const LANDING = 10 ** (-3.5 / 20);
export const FILMED = 10 ** (2.5 / 20);
const KNEE = 0.6;
const GUARD = Float32Array.from({ length: 2001 }, (_, i) => {
    const v = i / 1000 - 1;
    return Math.abs(v) <= KNEE ? v : Math.sign(v) * (KNEE + 0.25 * Math.tanh((Math.abs(v) - KNEE) / 0.25));
});
const SEATS = 9; // places from left to right
const DRUM = [[1, 1, 0.42], [1.5, 0.45, 0.28], [1.98, 0.35, 0.2], [2.44, 0.18, 0.12]]; // a kettledrum's: [times the pitch, level, seconds to 1/e]

const SOON = 1; // seconds ahead a note is always made by

/**
 * Plays `score` on `ctx` from `start` (its clock) with `bells`, `into` a node in place of the speakers, `loud` times as loud as it's written, the rings going up `rising` times more. Returns `stop()`, for leaving early or flying again.
 * `slowly`: the notes of the next moment are made now and the rest as `stop.more(ms)` is called, a few with each of the picture's frames, so the frame of the last note
 * isn't a long one. Every note keeps its own time on the audio clock, however it was made.
 */
export function playVictory(ctx, score, start, bells, { into = ctx.destination, cents = 0, slowly = false, loud = 1, rising = 1 } = {}) {
    const out = ctx.createGain();
    const all = LOUD * loud;
    out.gain.value = all;
    // As it is up to KNEE; above that, where a song's bells, strings and drum happen to peak together, bent to stay under 0.85.
    const guard = ctx.createWaveShaper();
    guard.curve = GUARD;
    out.connect(guard).connect(into);
    const hall = bells.get('hall');
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    wet.connect(hall).connect(out);
    const seats = Array.from({ length: SEATS }, (_, i) => {
        const seat = ctx.createStereoPanner();
        seat.pan.value = (2 * i) / (SEATS - 1) - 1;
        seat.connect(out);
        seat.connect(wet);
        return seat;
    });
    const seat = (pan = 0) => seats[Math.round(((pan + 1) / 2) * (SEATS - 1))];
    const sources = [];
    const run = (source, from, until, offset) => {
        source.start(from, ...(offset === undefined ? [] : [offset]));
        if (until) source.stop(until);
        sources.push(source);
    };
    const sample = (what, loop = false) => Object.assign(ctx.createBufferSource(), { buffer: bells.get(what), loop });
    const follow = (param, points) => points.forEach(([at, value], i) => (i ? param.linearRampToValueAtTime(value, start + at) : param.setValueAtTime(value, start + at)));

    const play = {
        chime: (note, at) => struck(note, at, 1.5 + 5 * note.level ** 2),
        bell: (note, at) => struck(note, at, 3 + 9 * note.level ** 2),
        strings({ at: from, bass, steps, level, bright, fade }, at) {
            const end = start + level.at(-1)[0];
            const open = filter('lowpass', bright[0][1], 0.4);
            follow(open.frequency, bright);
            const gain = ctx.createGain();
            follow(gain.gain, level.map(([when, v]) => [when, v * LEVELS.strings]));
            gain.gain.setTargetAtTime(0, end, fade);
            open.connect(gain).connect(seat());
            // Six players, two bows each, a little apart: the lower two come in with the bass.
            steps[0].midis.forEach((midi, player) => {
                const own = ctx.createGain();
                own.gain.value = player < 2 ? 0 : 1;
                if (player < 2) own.gain.setTargetAtTime(1, start + bass - 0.03, 0.02);
                own.connect(open);
                for (const side of [-1, 1]) {
                    const bow = Object.assign(ctx.createOscillator(), { type: 'sawtooth' });
                    bow.detune.value = side * (3 + player) + cents;
                    bow.frequency.setValueAtTime(hertz(midi), at);
                    steps.slice(1).forEach((step) => bow.frequency.setTargetAtTime(hertz(step.midis[player]), start + step.at - 0.02, 0.008));
                    const place = ctx.createStereoPanner();
                    place.pan.value = player < 2 ? 0 : side * 0.5;
                    bow.connect(place).connect(own);
                    run(bow, start + from, end + fade * 7);
                }
            });
        },
        /** One player of the strings under the northern lights: two bows on a note, with little over it but its octave (more for a low one), swelling and thinning as slowly as breath. It comes from nothing and goes to nothing. */
        glow({ midi, pan, to, bright, level }, at) {
            const end = level.at(-1)[0];
            const place = ctx.createStereoPanner();
            follow(place.pan, [[level[0][0], pan], [end, to]]);
            const gain = ctx.createGain();
            // Bent at both ends, as a bow is laid on and lifted.
            const bent = level.flatMap(([when, v], i) => (i && !(v && level[i - 1][1]) ? [[(when + level[i - 1][0]) / 2, Math.max(v, level[i - 1][1]) * 0.3], [when, v]] : [[when, v]]));
            follow(gain.gain, bent.map(([when, v]) => [when, v * LEVELS.glow]));
            const open = filter('lowpass', hertz(midi) * bright, 0.4);
            const breath = ctx.createGain();
            const slow = ctx.createOscillator();
            const deep = ctx.createGain();
            slow.frequency.value = 0.13 + 0.017 * (midi % 7);
            deep.gain.value = 0.12;
            slow.connect(deep).connect(breath.gain);
            run(slow, at, start + end + 0.05);
            open.connect(breath).connect(gain).connect(place);
            place.connect(out);
            place.connect(wet);
            // The second a little softer: two alike so close together would come and go.
            for (const [side, share] of [[-1, 1], [1, 0.45]]) {
                const bow = Object.assign(ctx.createOscillator(), { type: 'sawtooth' });
                bow.frequency.value = hertz(midi);
                bow.detune.value = side * 1.5 + cents;
                const arm = ctx.createGain();
                arm.gain.value = share;
                bow.connect(arm).connect(open);
                run(bow, at, start + end + 0.05);
            }
        },
        drum({ midi, level }, at) {
            for (const [times, share, held] of DRUM) {
                const skin = ctx.createOscillator();
                skin.detune.value = cents;
                skin.frequency.setValueAtTime(hertz(midi) * times * 1.06, at);
                skin.frequency.setTargetAtTime(hertz(midi) * times, at, 0.03);
                const gain = shaped(at, 0.006, level * share * LEVELS.drum, held);
                skin.connect(gain).connect(seat());
                run(skin, at, at + held * 7);
            }
        },
        bang({ level, pan }, at) {
            const low = filter('lowpass', 420);
            low.frequency.setValueAtTime(420, at);
            low.frequency.exponentialRampToValueAtTime(90, at + 0.5);
            const source = sample('noise', true);
            source.connect(low).connect(shaped(at, 0.012, level * LEVELS.bang, 0.17)).connect(seat(pan));
            run(source, at, at + 1.3, (at * 7.3) % 1);
        },
        crackle({ level, pan }, at) {
            const source = sample('crackle');
            const gain = ctx.createGain();
            gain.gain.value = level * LEVELS.crackle;
            source.connect(filter('bandpass', 3600, 0.7)).connect(gain).connect(seat(pan));
            run(source, at);
        },
        /** A breath of wind that rises into home. */
        air({ until, level }, at) {
            const home = start + until;
            const band = filter('bandpass', 900, 0.8);
            band.frequency.setValueAtTime(900, at);
            band.frequency.exponentialRampToValueAtTime(4800, home);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.0004, at);
            gain.gain.exponentialRampToValueAtTime(level * LEVELS.air, home);
            gain.gain.setTargetAtTime(0, home, 0.1);
            const source = sample('noise', true);
            source.connect(band).connect(gain).connect(seat());
            run(source, at, home + 0.8);
        },
    };
    function filter(type, frequency, Q = 0.5) {
        const node = Object.assign(ctx.createBiquadFilter(), { type });
        node.frequency.value = Math.min(ctx.sampleRate * 0.45, frequency);
        node.Q.value = Q;
        return node;
    }
    function shaped(at, attack, level, held) {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(level, at + attack);
        gain.gain.setTargetAtTime(0, at + attack, held);
        return gain;
    }
    /** A bar struck: the softer, the darker. */
    function struck({ kind, midi, level, pan, long, rises }, at, bright) {
        const source = sample(midi);
        source.playbackRate.value = 2 ** (cents / 1200);
        const gain = ctx.createGain();
        gain.gain.value = LEVELS[kind] * level * (rises ? rising : 1);
        if (long) gain.gain.setTargetAtTime(0, at + long, 0.2);
        source.connect(filter('lowpass', hertz(midi) * bright)).connect(gain).connect(seat(pan));
        run(source, at, long && at + long + 1.4);
    }
    const due = [...score].sort((a, b) => a.at - b.at);
    const next = () => {
        const note = due.shift();
        play[note.kind](note, start + note.at);
    };
    function more(ms = SLICE) {
        const from = performance.now();
        while (due.length && (start + due[0].at < ctx.currentTime + SOON || performance.now() - from < ms)) next();
    }
    if (slowly) more();
    else while (due.length) next();
    const stop = () => {
        due.length = 0;
        const now = ctx.currentTime;
        out.gain.setValueAtTime(all, now);
        out.gain.linearRampToValueAtTime(0, now + 0.15);
        sources.forEach((source) => source.stop(now + 0.2));
    };
    return Object.assign(stop, { more });
}
