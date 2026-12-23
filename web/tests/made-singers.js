// Singers made from numbers, for judging Fly the Song's rings by what people of every skill would catch (docs/fly-easy-plan.md): how late they
// come in, how they slide into a note, how far off it they hold it and whether the miss carries on into the next, and how often a breathy
// voice drops out. The same seed sings the same flight. Not recordings: how much harder a real first try is, only people can say.
import { everyNote, flight, result, step } from '/js/kite-game.js';

/** Seconds, semitones: `late`, `slide` (into a note), `bias` (flat is under 0), `wander` (from note to note), `squash` (how much of the tune's ups and downs), `breathy` (drops). */
export const SINGERS = {
    flat: { late: 0.2, slide: 0.15, bias: -1.5, wander: 0.35, jitter: 0.15, breathy: 0.03 }, // the tune's own shape, a tone and a half under it
    beginner: { late: 0.2, slide: 0.18, bias: -0.9, wander: 1.6, carry: 0.7, squash: 0.85, jitter: 0.25, breathy: 0.05 }, // 150 cents off, on average
    middling: { late: 0.1, slide: 0.08, bias: -0.3, wander: 0.75, jitter: 0.12, breathy: 0.01 }, // 65
    good: { late: 0.04, slide: 0.05, wander: 0.18, jitter: 0.06, vibrato: 0.3 }, // 25
};
/** One note, `midi`, all through. */
export const oneNote = (midi) => ({ midi, jitter: 0.05 });

export function dice(seed) {
    let n = seed | 0;
    return () => {
        n = (n + 0x6d2b79f5) | 0;
        let t = Math.imul(n ^ (n >>> 15), 1 | n);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** What a singer sings at each 60th of a second of the song, asked in order: `sing(seconds)`, a MIDI number, or null for no pitch. */
export function singing(course, { late = 0, slide = 0.04, bias = 0, wander = 0, carry = 0.45, squash = 1, jitter = 0.05, midi = null, breathy = 0, vibrato = 0 }, seed = 1) {
    const roll = dice(seed);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
    const notes = everyNote(course.notes.flatMap((ring) => ring.sung ?? [ring])); // each syllable its own, and its own miss
    const middle = notes.reduce((sum, note) => sum + note.midi, 0) / notes.length;
    let off = 0;
    const plan = notes.map((note) => {
        off = carry * off + Math.sqrt(1 - carry ** 2) * gauss() * wander;
        const lag = Math.max(0, late + gauss() * late * 0.3);
        return { at: note.beat * course.secondsPerBeat + lag, end: (note.beat + note.length) * course.secondsPerBeat + lag, midi: midi ?? middle + (note.midi - middle) * squash + bias + off };
    });
    let [i, y, shake, gone] = [-1, plan[0].midi - (midi === null ? Math.min(2, slide * 10) : 0), 0, 0];
    return (seconds) => {
        while (plan[i + 1] && seconds >= plan[i + 1].at) i += 1;
        if (i < 0 || seconds > plan[i].end) return null;
        y += (plan[i].midi - y) * (1 - Math.exp(-1 / 60 / slide));
        shake = 0.9 * shake + 0.436 * gauss() * jitter;
        if (seconds - plan[i].at < 0.05) return null; // a consonant
        if (gone > 0) gone -= 1;
        else if (breathy && roll() < breathy) gone = 4 + Math.floor(roll() * 10);
        return gone > 0 ? null : y + shake + vibrato * Math.sin(2 * Math.PI * 5.5 * seconds);
    };
}

/** A whole flight by the game's own rules: the flight, its result, and the share of the rings caught. */
export function flown(course, singer, seed = 1) {
    const state = flight(course);
    const sing = singing(course, singer, seed);
    for (let seconds = -course.countIn * course.secondsPerBeat; !state.done; seconds += 1 / 60) {
        step(state, course, { beat: seconds / course.secondsPerBeat, midi: seconds < 0 ? null : sing(seconds), dt: 1 / 60 });
    }
    const done = result(state);
    return { state, ...done, share: done.stars / done.rings };
}
