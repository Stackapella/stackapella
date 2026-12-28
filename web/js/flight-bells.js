// What Fly the Song's own instruments are made of, worked out here with nothing to load: a small steel bar, bowed strings, and the valley they ring in.
// The end of a flight is played on them (flight-victory.js), and so is a flight's music when the real piano and strings can't be had
// (flight-music-play.js). No sound here: only samples.

export const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// A small steel bar over a wooden box, as in a celesta: nearly all its own note, a second one a hair away so it shimmers, and a free bar's
// overtones (2.76, 5.4 and 8.9 times), gone in a moment. [times the pitch, level, seconds to 1/e at 1 kHz: lower notes ring longer]
const BAR = [[1, 1, 0.62], [1.0012, 0.4, 0.8], [2, 0.08, 0.3], [2.756, 0.24, 0.2], [5.404, 0.09, 0.08], [8.933, 0.025, 0.035]];
const BAR_SECONDS = 2.6;

const AT_ONCE = 16384; // samples worked out in one go, well under a millisecond's work: what's made in steps (`barSteps`, `chimeSteps`, `roomSteps`) can stop between any two of these, and is the same samples
/** All the steps of it, one after another. */
function atOnce(steps) {
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
}

/** A bar struck once, `midi`'s own, at `rate`. `random` gives noise, -1 to 1. */
export const bar = (rate, midi, random) => atOnce(barSteps(rate, midi, random));
/** With `only`, that many of its first seconds as they are, and no more work than for those. */
export function* barSteps(rate, midi, random, only = null) {
    const f = hertz(midi);
    const slower = Math.sqrt(1000 / f);
    const out = new Float32Array(Math.round(rate * (only ?? BAR_SECONDS)));
    for (const [times, level, held] of BAR) {
        if (f * times > rate * 0.42) continue;
        const w = (2 * Math.PI * f * times) / rate;
        const decay = Math.exp(-1 / (rate * held * slower));
        const a = 2 * Math.cos(w) * decay;
        const b = -decay * decay;
        const end = Math.min(out.length, Math.round(rate * held * slower * 8));
        let one = (-Math.sin(w) / decay) * level;
        let two = (-Math.sin(2 * w) / decay ** 2) * level;
        for (let from = 0; from < end; from += AT_ONCE) {
            const to = Math.min(end, from + AT_ONCE);
            for (let i = from; i < to; i++) {
                const now = a * one + b * two;
                out[i] += now;
                two = one;
                one = now;
            }
            yield;
        }
    }
    const soft = Math.round(rate * 0.0016); // felt: no click
    for (let i = 0; i < soft; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / soft);
    // The mallet itself: a tap of paper.
    const g = 2 * Math.sin((Math.PI * 2800) / rate);
    let lowest = 0;
    let band = 0;
    for (let i = 0; i < rate * 0.03; i++) {
        lowest += g * band;
        band += g * (random() - lowest - band);
        out[i] += band * 0.11 * Math.min(1, i / 20) * Math.exp(-i / (rate * 0.004));
    }
    const fade = only === null ? Math.round(rate * 0.3) : 0;
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
    return out;
}

const CHIME_SECONDS = 0.28; // done before the next ring of a quick song

/** A ring caught, struck on that bar as `midi` (flight-chimes.js) and stopped by a soft hand; its loudest is 1. */
export const chimeBar = (rate, midi, random) => atOnce(chimeSteps(rate, midi, random));
export function* chimeSteps(rate, midi, random) {
    const out = yield* barSteps(rate, midi, random, CHIME_SECONDS);
    const rings = Math.round(rate * 0.05);
    let loudest = 0;
    for (let i = 0; i < out.length; i++) {
        if (i > rings) out[i] *= Math.cos((Math.PI / 2) * ((i - rings) / (out.length - rings))) ** 2;
        loudest = Math.max(loudest, Math.abs(out[i]));
    }
    return out.map((x) => x / loudest);
}

/** One side of the room: a wide valley at night, two seconds, its high notes the first to go. */
export const room = (rate, random) => atOnce(roomSteps(rate, random));
export function* roomSteps(rate, random) {
    const out = new Float32Array(rate * 2);
    const first = Math.round(rate * 0.016);
    const duller = Math.exp(-1.6 / rate);
    const quieter = Math.exp(-3.45 / rate);
    let bright = 0.62;
    let level = 1;
    let dark = 0;
    let slow = 0;
    let energy = 0;
    for (let i = first; i < out.length; i++) {
        if (i % AT_ONCE === 0) yield;
        dark += (bright + 0.05) * (random() - dark);
        slow += 0.02 * (dark - slow);
        const v = (dark - slow) * level * Math.min(1, (i - first) / (rate * 0.02), (out.length - i) / (rate * 0.2));
        out[i] = v;
        energy += v * v;
        bright *= duller;
        level *= quieter;
    }
    const even = 1 / Math.sqrt(energy);
    for (let i = first; i < out.length; i++) out[i] *= even;
    return out;
}

/** Noise, -1 to 1: the same every time for the same `seed`. */
export function noise(seed = 7) {
    let s = seed;
    return () => {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        return s / 2147483648;
    };
}

/** Six bows on one note for `seconds`: a saw with its edge taken off, each a hair apart, so it's a section and not one player. No vibrato: it must never seem a voice. */
export function bowed(rate, midi, seconds, random) {
    const f = hertz(midi);
    const out = new Float32Array(Math.round(rate * seconds));
    for (const cents of [-7, -4, -1.5, 2, 4.5, 7]) {
        const own = f * 2 ** (cents / 1200);
        for (let n = 1; n * own < Math.min(rate * 0.4, 5000); n++) {
            const level = 1 / n / (1 + ((n * own) / 1100) ** 2);
            if (level < 0.002) break;
            const w = (2 * Math.PI * n * own) / rate;
            const phase = Math.PI * random();
            const a = 2 * Math.cos(w);
            let one = Math.sin(phase - w) * level;
            let two = Math.sin(phase - 2 * w) * level;
            for (let i = 0; i < out.length; i++) {
                const now = a * one - two;
                out[i] += now;
                two = one;
                one = now;
            }
        }
    }
    return out;
}
