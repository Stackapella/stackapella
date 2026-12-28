// The song waits for the singer where a line begins (docs/fly-easy-plan.md, 6; on a speaker, for a new singer, the fly_waits switch; Hillel, 2026-12-23: "without headphone listening to the
// music its hard for them to sing in sync with the words"). On a speaker nothing sounds while they sing, so nothing has to go on without them: at a line
// after a breath, and at the first, its clock stops until they come in, then goes on at its own tempo; and one who takes no
// breath and is in the next line already takes the song with them. Inside a line it keeps its time. Pure: no page, no clock.
//
//   const waits = waiter(course, { from, level });        from the line sung at `from`, seconds, in a flight gone on with (flight-pause.js); else the start
//   for each step   for (const { at, midi } of waits.hear(taken, midi, loudness)) the rules' step, `at` in the song (none while it waits, several as it goes on)
//   each frame      waits.show(position)      where in the song the picture is, seconds, for a position in the take
//   waits.cuts      [{ from, seconds }], the take's own seconds the song stood still for, or under 0 went ahead by; mend(samples, rate, cuts, from) undoes
//                   them, so the take is as long as the song, and all that's done with one (Watch, a share, the video, another voice over it) needs to know nothing of this
//
// What starts a line is somebody singing it, not a sound: a note held steady, near the one the line begins on (or on any other, for a little longer), about as loud as they've been
// singing. After a noise with a pitch it takes longer to be sure; and where somebody else is heard for much of the time nobody sings, the song doesn't wait at all, and flies as it does for
// everyone. The picture doesn't wait to be sure: it goes on into the ring as a voice begins.

import { STEP } from './flight-ears.js';

const MOST = 6; // seconds it waits, then it goes on by itself, and doesn't wait again until something has been sung
const LATE = 0.15; // later than this is waited for; under it they came in on time
const GAP = 0.1; // seconds with no pitch that end a held note: a new one after it is a new word
const LATELY = 150; // steps, 2.5 s
const VOICE = 3; // steps with a clear pitch, 50 ms, that may be a voice: the picture goes with it,
const SURE = [8, 18]; // and that are one: in a quiet room, and where something else has been heard
const CLIPPED = 3; // steps of a word sung short, and how many of them, each on its own note of the line and about in its time, are somebody singing it
const WORDS = [2, 3];
const ANY = 10; // more of them on a note that isn't the line's own
const TRAILS = 1; // seconds after a line that its last word may still be sounding
const GLIDES = 0.3; // semitones a step, 18 a second: faster is a word spoken
const FADES = 12; // dB a second a sound falls by that was struck, a dish or a bell: a voice holds
const CLOSE = 4; // dB under how they've been singing, at the most, for the song to go ahead with them
const STEADY = 1; // semitones a held note wanders at the most: talking glides further than that
const NEARLY = 2; // semitones from the line's own note
const UNDER = 12; // dB under how they've been singing: that isn't them
const STRANGE = 12; // steps of a pitch where nobody sings that make it no quiet room,
const LASTS = 6; // steps in a row that are more than a click of the count
const CROWDED = 0.15; // and the share of that time that makes it one with somebody else in it: the song doesn't wait there, as it never used to
const MUDDLED = 30; // steps, half a second, of a pitch that's no note of theirs while it waits: it can't tell them from the room there, and flies on
const BLURRED = 8; // and at a line with no rest before it, in a room that isn't quiet
const BACK = 1.5; // seconds of a wait that can be made good, the song going on as if it had never stopped
const ALREADY = 8; // steps on the tune, a third of all that's heard from there, that are them already though a noise broke in on it
const BREAKS = 0.25; // seconds without a pitch that a noise may hide a word for
const LAGS = [0.2, 0.3, 0.6]; // seconds: a pitch the tune had this long ago is somebody behind it, not out of tune
const HELD = 1.2; // seconds: after a note this long, in the middle of a line, the song waits as it does at a line
const HEARD = 0.5; // seconds the first pitch of that next word lasts at the least: a quick one sung short can't be told from one not sung
const SOON = 0.5; // beats: but not where the line has only begun
const DRIFTS = 0.3; // before that, how much the picture still goes on in all the time it may wait: the world never stands still
const NEAR = 0.2; // seconds before the line's first ring where the plane stays, so the ring is still to be flown through;
const SLOWS = 0.3; // and from this long before that it slows, when nobody's singing
const PROMPT = 0.45; // seconds late into the last line, at the most, for it not to slow before this one: it and they would only wait for each other
const LEAD = 0.12; // a word begins with a consonant, before its pitch: kept in the take
const FADE = 0.02;

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const spread = (list) => {
    const [low, high] = [0.1, 0.9].map((share) => [...list].sort((a, b) => a - b)[Math.round((list.length - 1) * share)]);
    return high - low;
};
const octaveless = (by) => by - 12 * Math.round(by / 12);

/**
 * The notes the song waits before, as places in `notes`: each line's first, with a rest written before it or none, and in a long line the first word that begins after a long held note
 * (never in the middle of one).
 */
export function placesToWait(phrases, notes, spb) {
    const begins = (i) => notes[i].lyric !== null && !/-$/.test(notes[i - 1]?.lyric ?? '') && (notes[i].slide?.[0] ?? notes[i]).length * spb >= HEARD;
    return phrases.flatMap(([from, to]) => {
        const line = notes.flatMap(({ beat }, i) => (beat >= from - 0.01 && beat < to - 0.01 ? [i] : []));
        let [begun, held] = [from, false];
        return line.filter((i, n) => {
            const before = notes[i - 1];
            held ||= !!n && before.length * spb >= HELD - 0.01 && (begun !== from || before.beat > from + SOON);
            if (n && !(held && begins(i))) return false;
            [begun, held] = [notes[i].beat, false];
            return true;
        });
    });
}

/** `level`: how loud the note they hummed was, dBFS, when that's known. `patient`: false where it has just been waited for in vain, so it waits only once something is sung. */
export function waiter(course, { from: begins = 0, level = null, patient = true } = {}) {
    const { secondsPerBeat: spb, free = false } = course; // `free`: sung with no line to follow, so no pitch says which one they're in
    const notes = course.notes.flatMap((ring) => ring.sung ?? [ring]);
    // Gone on with in the middle of a line, it waits there too.
    const places = [...new Set([...placesToWait(course.phrases, notes, spb), ...(begins ? notes.flatMap(({ beat }, i) => (Math.abs(beat * spb - begins) < 0.01 ? [i] : [])) : [])])].sort((a, b) => a - b);
    const lines = places.flatMap((first) => {
        const [note, last] = [notes[first], notes[first - 1]];
        if (note.beat * spb < begins - 0.01) return [];
        return [{ at: note.beat * spb, midi: note.midi, first, last: last && { at: last.beat * spb, end: (last.beat + last.length) * spb, midi: last.midi } }];
    });
    const cuts = [];
    let [next, held, since] = [0, 0, null]; // the line to come, the seconds waited so far, and the take's time it began to wait
    let [quiet, fresh, sang] = [GAP, true, patient]; // seconds with no pitch, a voice begun since the last line's end, anything sung since it last waited in vain
    let off = []; // how far from the notes they've sung lately, so a flat voice's new note isn't taken for the old one,
    let flat = 0; // the middle of it
    let voice = []; // the line to come, as far as they're in it
    let inside = 0; // its steps with a pitch
    let short = []; // words that were over before they were long enough to be sure of, `{ at, midi }`
    let kept = []; // heard while it waits,
    let others = 0; // its steps with a pitch that's no note of theirs,
    let sounds = 0; // and with any at all, however far off
    let unheard = null; // the newest line a whole wait passed at without a sound
    let loud = level === null ? [] : [level]; // how they've been singing, dBFS,
    let least = level === null ? -Infinity : level - UNDER; // and under what it isn't them
    let strange = 0; // steps of a pitch that was nobody's singing,
    let nobody = 0; // and all the steps there were for one
    let passing = 0; // those of them in a row
    let doubted = 0; // of a voice that has begun, those on no note of theirs
    let before = null; // the reading before this one
    let prompt = true; // they came into the last line about as it began, or haven't had one
    let recent = []; // the last while of a line, for whether they're singing it

    const tuneAt = (seconds) => (notes.findLast(({ beat }) => beat * spb <= seconds + 1e-6) ?? notes[0]).midi;
    const theirs = (one) => one.midi !== null && (one.loudness === null || one.loudness >= least);
    /** Whether these readings die away from the first, as something struck does. */
    function struck(said) {
        if (said.some(({ loudness }) => loudness === null)) return false;
        const third = Math.floor(said.length / 3);
        const mean = (list) => list.reduce((sum, { loudness }) => sum + loudness, 0) / list.length;
        return mean(said.slice(0, third)) - mean(said.slice(-third)) > FADES * STEP * (said.length - third);
    }
    /** Whether `heard` is somebody singing the tune from `from` in it, `since` when it began: steady against the tune (or on one note), for long enough. */
    function singing(heard, from, since, strict = strange >= STRANGE) {
        const said = heard.filter(theirs);
        const need = SURE[Number(strict)];
        const steady = (count, pitch) => said.length >= count && spread(said.slice(-count).map(pitch)) <= STEADY;
        const against = (one) => one.midi - tuneAt(from + one.at - since) - flat;
        if (free) return steady(need, (one) => one.midi);
        if (strict && struck(said.slice(-need))) return false;
        if (steady(need, against) && Math.abs(octaveless(middle(said.slice(-need).map(against)))) <= NEARLY) return true;
        return steady(need + ANY, against) || steady(need + ANY, (one) => one.midi);
    }

    /** A word held steady, however short, once it has slid to its note; null for anything else. */
    function word(heard) {
        const said = heard.filter(theirs);
        const held = said.slice(-Math.max(CLIPPED, said.length >> 1)).map(({ midi }) => midi);
        return held.length >= CLIPPED && spread(held) <= STEADY ? { at: said[0].at, midi: middle(held) } : null;
    }
    /** When a line was begun whose first words are sung short, one after another: by those heard, though the very first may have been too short to hear. Null when they aren't its words. */
    function clipped({ first }) {
        const many = WORDS[Number(strange >= STRANGE)];
        const said = [...short, word(voice)].filter(Boolean).slice(-many);
        if (free || said.length < many || !inside) return null;
        for (let from = first; from <= first + 2; from++) {
            // Each on its own note, in its own time after the first of them; one between may have been too short to hear.
            let to = from - 1;
            const fits = said.every(({ at, midi }, i) => {
                const after = at - said[0].at;
                to = notes.findIndex((note, n) => n > to && n <= from + i + 2 && Math.abs(octaveless(midi - note.midi - flat)) <= STEADY && Math.abs((note.beat - notes[from].beat) * spb - after) <= Math.max(LATE, after * 0.35));
                return to >= 0 && (i > 0 || to === from);
            });
            if (fits) return said[0].at - (notes[from].beat - notes[first].beat) * spb;
        }
        return null;
    }

    const asLoud = (heard) => heard.every(({ loudness }) => loudness === null) || middle(heard.filter(({ midi }) => midi !== null).map(({ loudness }) => loudness)) >= least + UNDER - CLOSE;
    const crowded = () => strange >= STRANGE && strange > CROWDED * nobody;

    /** This pitch is the line to come's first note, rather than the last one's: null when the two are the same. */
    function moved(midi) {
        const { midi: to, last } = lines[next];
        if (free) return null;
        if (!last || !off.length) return true;
        if (Math.abs(to - last.midi) < 1) return null;
        const sung = midi - flat;
        return Math.abs(sung - to) < Math.abs(sung - last.midi);
    }
    function listen(at, midi, loudness) {
        const line = lines[next];
        const now = at - held;
        const one = { at, midi, loudness };
        if (midi !== null && since !== null) sounds += 1;
        if (midi !== null && !theirs(one)) midi = one.midi = null; // somebody further away
        quiet = midi === null ? quiet + STEP : 0;
        if (quiet >= GAP) fresh = true;
        if (!line) return;
        if (line.last && now < line.last.at + GAP) fresh = false; // the last note itself
        if (midi !== null && since === null && now >= 0 && now < (line.last?.end ?? 0)) {
            const on = (seconds) => Math.abs(octaveless(midi - tuneAt(seconds) - flat)) <= STEADY;
            recent = [...recent.slice(-LATELY / 5), one];
            if (singing(recent, 0, held)) {
                sang = true;
                if (on(now) || !LAGS.some((lag) => on(now - lag))) off = [...off.slice(-LATELY), midi - tuneAt(now)];
                flat = off.length ? middle(off) : 0;
                if (loudness !== null) {
                    loud = [...loud.slice(-LATELY), loudness];
                    least = middle(loud) - UNDER;
                }
            }
        }
        // Where nobody sings (before the first word, well into a breath, or while it waits), what has a pitch and is no note of theirs is somebody else.
        const like = (to) => Math.abs(octaveless(midi - to - flat)) <= NEARLY; // the last note held on, or the next one tried
        const own = midi !== null && Math.abs(midi - (before ?? midi)) < GLIDES && (like(line.midi) || (line.last && like(line.last.midi)));
        if (since !== null || (!free && now > (line.last ? line.last.end + TRAILS : -Infinity) && now < line.at - 0.3)) {
            nobody += 1;
            if (midi !== null && !own && since !== null) others += 1;
            passing = midi !== null && !own ? passing + 1 : 0;
            // In the count the clicks out of the speaker have a pitch as well, a few steps each: there only what goes on for longer is somebody.
            const odd = line.last || since !== null || passing > LASTS ? Number(passing > 0) : passing === LASTS ? LASTS : 0;
            if (inside) doubted += odd;
            else strange += odd;
        }
        before = midi;
        if (midi !== null && (fresh || moved(midi) !== false) && (!line.last || now >= line.last.at + GAP)) inside += 1;
        else if (midi !== null || quiet > STEP * 2) {
            if (since !== null && word(voice)) short.push(word(voice));
            strange += doubted; // begun and gone: it wasn't them
            [inside, doubted, voice] = [0, 0, []]; // a reading lost isn't a breath
        }
        if (inside) voice.push(one);
    }
    /** Into the line, `waited` seconds later than the song had it, or earlier (under 0). */
    function goOn(heard, waited) {
        if (waited) cuts.push({ from: waited > 0 ? since : heard[0].at, seconds: waited });
        held += waited;
        next += 1;
        since = null;
        prompt = sang && Math.abs(waited) < PROMPT;
        [inside, doubted, voice, kept, short, recent, others, sounds] = [0, 0, [], [], [], [], 0, 0];
        return heard.map((one) => ({ at: one.at - held, midi: one.midi }));
    }

    /** When they began, in a wait that ends with `voice`: with it, or already before some noise broke in on them. Earlier is the safe mistake: it's what no wait would have done. */
    function began(line) {
        const before = free ? [] : kept.filter((one) => theirs(one) && one.fresh && one.at < voice[0].at);
        const all = [...before, voice[0]];
        const over = before.findLastIndex((one, i) => all[i + 1].at - one.at > BREAKS); // silence after it: whatever that was, it ended
        const first = before.findIndex((one, i) => {
            if (i <= over) return false;
            const rest = before.slice(i);
            const sung = rest.filter(({ at, midi }) => Math.abs(octaveless(midi - tuneAt(line.at + at - one.at) - flat)) <= STEADY);
            return sung[0] === one && sung.length >= ALREADY && sung.length * 3 >= rest.length;
        });
        return (before[first] ?? voice[0]).at;
    }

    let shown = null;
    let was = null;
    let speed = 1;
    return {
        cuts,
        get waiting() {
            return since !== null;
        },
        /** The time in the song it stands still at; null when it doesn't. */
        get at() {
            return since === null ? null : lines[next].at;
        },
        /** The time in the song of the newest line waited for in vain, not a sound in all of it: never the last line, where the end says it. */
        get unheard() {
            return unheard;
        },
        hear(at, midi, loudness = null) {
            listen(at, midi, loudness);
            const line = lines[next];
            const now = at - held;
            if (!line) return [{ at: now, midi }];
            const here = inside >= VOICE && singing(voice, line.at, voice[0].at);
            if (since === null && now < line.at - STEP / 2) {
                // Already in the next line, in the rest before it: the song goes there with them.
                // (A voice that began before the last word was over is that word, sung late.)
                const early = here && line.last && voice[0].at - held >= line.last.end - GAP && singing(voice, line.at, voice[0].at, true) && asLoud(voice) ? Math.round((line.at - (voice[0].at - held)) / STEP) * STEP : 0; // whole steps: what's kept is one to a step, and flown again the same
                if (early < LATE || crowded() || moved(midi ?? voice.findLast((one) => one.midi !== null).midi) !== true) return [{ at: now, midi }];
                const rest = Array.from({ length: Math.round((line.at - now) / STEP) }, (_, i) => ({ at: now + i * STEP, midi: null }));
                return [...rest, ...goOn(voice, -early)];
            }
            if (here) sang = true;
            if (since === null && (!sang || here || crowded())) return goOn([{ at, midi }], 0);
            since ??= at;
            kept.push({ at, midi, loudness, fresh });
            if (at - since >= MOST) {
                if (!sounds && lines[next + 1]) unheard = line.at;
                [sang, loud, least] = [false, [], -Infinity]; // or they were there, and softer than they had been
                return goOn(kept.slice(-1), at - since);
            }
            const words = clipped(line);
            const begun = here ? Math.min(began(line), words ?? Infinity) : words;
            if (begun !== null) {
                sang = true;
                const waited = Math.round((begun - since) / STEP) * STEP;
                return waited < LATE ? goOn(kept, 0) : goOn(kept.filter((one) => one.at >= since + waited - STEP / 2), waited); // from where the voice began, so the rules hear the word whole
            }
            // Singing right up to the line and on, in a room with somebody else in it, they may be there already, only blurred.
            const blurred = line.last && line.last.end > line.at - LATE && strange >= STRANGE;
            if (others < (blurred ? BLURRED : MUDDLED) && !crowded()) return [];
            return at - since <= BACK ? goOn(kept, 0) : goOn(kept.slice(-1), at - since);
        },
        /** The picture slows to a stop just before the ring when nobody's singing, and catches up as they do: never a jump, never backward. */
        show(position) {
            const there = position - held;
            const gone = was === null ? 0 : Math.max(0, position - was);
            was = position;
            if (shown === null) return (shown = there);
            const stop = lines[next] && sang && !crowded() ? lines[next].at + (prompt ? NEAR / 2 : -NEAR) : Infinity;
            const comes = since !== null && inside >= VOICE; // somebody begins: into the ring with them, sure of it or not
            const slows = since !== null || (!prompt && quiet >= (lines[next]?.last?.end > lines[next]?.at - LATE ? LATE + GAP : GAP) && there > stop - DRIFTS - SLOWS);
            if (!slows && speed === 1 && Math.abs(there - shown) < 0.004) return (shown = there);
            const near = Math.max((stop - DRIFTS - shown) / SLOWS, shown < stop ? DRIFTS / MOST : 0);
            const wanted = comes ? Number(shown < lines[next].at + (prompt ? NEAR : 0)) : slows ? Math.max(0, Math.min(1, near)) : Math.max(0, Math.min(3, 1 + 5 * (there - shown)));
            speed += (wanted - speed) * (1 - Math.exp(-gone / 0.06));
            const to = shown + speed * gone;
            shown = since === null ? Math.max(shown, Math.min(to, there)) : to;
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
