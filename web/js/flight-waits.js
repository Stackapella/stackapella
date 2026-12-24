// The song waits for the singer where a line begins (docs/fly-easy-plan.md, 6; a trial, flight-trials.js; Hillel, 2026-12-23: "without headphone listening to the
// music its hard for them to sing in sync with the words"). On a speaker nothing sounds while they sing, so nothing has to go on without them: at a line
// after a breath, and at the first, its clock stops until they come in, then goes on at its own tempo; and one who takes no
// breath and is in the next line already takes the song with them. Inside a line it keeps its time. Pure: no page, no clock.
//
//   const waits = waiter(course, { from });               from the line sung at `from`, seconds, in a flight gone on with (flight-pause.js); else the start
//   for each step   for (const { at, midi } of waits.hear(taken, midi)) the rules' step, `at` in the song (none while it waits, several as it goes on)
//   each frame      waits.show(position)      where in the song the picture is, seconds, for a position in the take
//   waits.cuts      [{ from, seconds }], the take's own seconds the song stood still for, or under 0 went ahead by; mend(samples, rate, cuts, from) undoes
//                   them, so the take is as long as the song, and all that's done with one (Watch, a share, the video, another voice over it) needs to know nothing of this

import { STEP } from './flight-ears.js';

const MOST = 6; // seconds it waits, then it goes on by itself, and doesn't wait again until something has been sung
const LATE = 0.15; // later than this is waited for; under it they came in on time
const GAP = 0.1; // seconds with no pitch that end a held note: a new one after it is a new word
const LATELY = 150; // steps, 2.5 s
const VOICE = 3; // steps with a clear pitch, 50 ms, that make a voice
const REST = 0.25; // beats of rest before a line that make a breath
const NEAR = 0.2; // seconds before the line's first ring where the plane stays, so the ring is still to be flown through
const SLOWS = 0.3; // and from this long before that it slows, when nobody's singing
const LEAD = 0.12; // a word begins with a consonant, before its pitch: kept in the take
const FADE = 0.02;

export function waiter(course, { from: begins = 0 } = {}) {
    const { secondsPerBeat: spb, free = false } = course; // `free`: sung with no line to follow, so no pitch says which one they're in
    const notes = course.notes.flatMap((ring) => ring.sung ?? [ring]);
    const lines = course.phrases.flatMap(([from]) => {
        const first = notes.findIndex((note) => note.beat >= from - 0.01);
        const [note, last] = [notes[first], notes[first - 1]];
        if (!note || note.beat * spb < begins - 0.01 || (last && note.beat - last.beat - last.length < REST)) return [];
        return [{ at: note.beat * spb, midi: note.midi, last: last && { at: last.beat * spb, end: (last.beat + last.length) * spb, midi: last.midi } }];
    });
    const cuts = [];
    let [next, held, since] = [0, 0, null]; // the line to come, the seconds waited so far, and the take's time it began to wait
    let [quiet, fresh, sang] = [GAP, true, true]; // seconds with no pitch, a voice begun since the last line's end, anything sung since the last wait
    let off = []; // how far from the notes they've sung lately, so a flat voice's new note isn't taken for the old one
    let voice = []; // the line to come, as far as they're in it
    let inside = 0; // its steps with a pitch
    let kept = []; // heard while it waits

    /** This pitch is the line to come's first note, rather than the last one's: null when the two are the same. */
    function moved(midi) {
        const { midi: to, last } = lines[next];
        if (free) return null;
        if (!last || !off.length) return true;
        if (Math.abs(to - last.midi) < 1) return null;
        const sung = midi - [...off].sort((a, b) => a - b)[off.length >> 1];
        return Math.abs(sung - to) < Math.abs(sung - last.midi);
    }
    function listen(at, midi) {
        const line = lines[next];
        const now = at - held;
        if (midi === null) quiet += STEP;
        else [quiet, sang] = [0, true];
        if (quiet >= GAP) fresh = true;
        if (!line) return;
        if (line.last && now < line.last.at + GAP) fresh = false; // the last note itself
        if (midi !== null && since === null && now >= 0 && now < (line.last?.end ?? 0)) {
            const note = notes.findLast(({ beat }) => beat * spb <= now);
            off = [...off.slice(-LATELY), midi - note.midi];
        }
        if (midi !== null && (fresh || moved(midi) !== false) && (!line.last || now >= line.last.at + GAP)) inside += 1;
        else if (midi !== null || quiet > STEP * 2) [inside, voice] = [0, []]; // a reading lost isn't a breath
        if (inside) voice.push({ at, midi });
    }
    /** Into the line, `waited` seconds later than the song had it, or earlier (under 0). */
    function goOn(heard, waited) {
        if (waited) cuts.push({ from: waited > 0 ? since : heard[0].at, seconds: waited });
        held += waited;
        next += 1;
        since = null;
        [inside, voice, kept] = [0, [], []];
        return heard.map((one) => ({ at: one.at - held, midi: one.midi }));
    }

    let shown = null;
    let was = null;
    let speed = 1;
    return {
        cuts,
        get waiting() {
            return since !== null;
        },
        hear(at, midi) {
            listen(at, midi);
            const line = lines[next];
            const now = at - held;
            if (!line) return [{ at: now, midi }];
            const here = inside >= VOICE;
            if (since === null && now < line.at - STEP / 2) {
                // Already in the next line, in the rest before it: the song goes there with them.
                const early = here && line.last && now >= line.last.end ? line.at - (voice[0].at - held) : 0;
                if (early < LATE || moved(midi ?? voice.findLast((one) => one.midi !== null).midi) !== true) return [{ at: now, midi }];
                const rest = Array.from({ length: Math.round((line.at - now) / STEP) }, (_, i) => ({ at: now + i * STEP, midi: null }));
                return [...rest, ...goOn(voice, -early)];
            }
            if (since === null && (!sang || here)) return goOn([{ at, midi }], 0);
            since ??= at;
            kept.push({ at, midi });
            if (at - since >= MOST) {
                sang = false;
                return goOn(kept.slice(-1), at - since);
            }
            if (!here) return [];
            const waited = voice[0].at - since;
            return waited < LATE ? goOn(kept, 0) : goOn(voice, waited); // from where the voice began, so the rules hear the word whole
        },
        /** The picture slows to a stop just before the ring when nobody's singing, and catches up as they do: never a jump, never backward. */
        show(position) {
            const there = position - held;
            const gone = was === null ? 0 : Math.max(0, position - was);
            was = position;
            if (shown === null) return (shown = there);
            const stop = lines[next] && sang ? lines[next].at - NEAR : Infinity;
            const slows = since !== null || (quiet >= GAP && there > stop - SLOWS);
            if (!slows && speed === 1 && Math.abs(there - shown) < 0.004) return (shown = there);
            const wanted = slows ? Math.max(0, Math.min(1, (stop - shown) / SLOWS)) : Math.max(0, Math.min(3, 1 + 5 * (there - shown)));
            speed += (wanted - speed) * (1 - Math.exp(-gone / 0.06));
            shown += speed * gone;
            if (!slows && Math.abs(there - shown) < 0.004 && Math.abs(speed - 1) < 0.05) speed = 1;
            return shown;
        },
        /** The words': the one waited for has its place washed in, and no paint. */
        words(position) {
            const there = position - held;
            return since === null ? there : Math.min(there, lines[next].at - 0.01);
        },
    };
}

/** The take with the song's stops taken out, and a rest put back where they went straight on: a short fade either side of each join. `begins`: the take's time at its first sample. */
export function mend(samples, rate, cuts, begins = 0) {
    const frames = (seconds) => Math.max(0, Math.min(samples.length, Math.round(seconds * rate)));
    const pieces = []; // [from, to, silence after it]
    let read = 0;
    for (const { from, seconds } of cuts) {
        const at = Math.max(read / rate, from - begins - LEAD);
        pieces.push([read, frames(at), Math.round(Math.max(0, -seconds) * rate)]);
        read = frames(at + Math.max(0, seconds));
    }
    if (!pieces.length) return samples;
    pieces.push([read, samples.length, 0]);
    const out = new Float32Array(pieces.reduce((sum, [a, b, rest]) => sum + b - a + rest, 0));
    const fade = Math.round(FADE * rate);
    let to = 0;
    pieces.forEach(([a, b, rest], n) => {
        out.set(samples.subarray(a, b), to);
        for (let i = 0; i < Math.min(fade, (b - a) / 2); i++) {
            if (n) out[to + i] *= i / fade;
            if (n < pieces.length - 1) out[to + b - a - 1 - i] *= i / fade;
        }
        to += b - a + rest;
    });
    return out;
}
