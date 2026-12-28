// What Fly the Song hears (docs/kite-game-plan.md, "On a phone"): a pitch reading for every 60th of a second of the song, whatever
// the picture is doing. The rules used to take one reading a frame, so on a phone that dropped some, a short note could go by
// with too few to catch its ring. The mic's last second and a third is kept on the audio graph itself (an AnalyserNode holds
// its latest samples whether the page is drawing or not), so a late frame reads what was sung in the time it missed, at the
// moments it was sung. Everything is on the audio clock, never a timer.
//
// A voice is sometimes read an octave or a twelfth out for a few readings, as a word begins or a breath comes into it, and that threw the plane up and back:
// `octaveHold()` keeps to the octave they were in until the new one has lasted. It's asked before the line is kept (flight-line.js), so a flight
// watched again is what was flown, and the rules are as they were.

import { hzToMidi, midiToHz } from './dsp.js';
import { QUIET_DB, trackFrame, VOICED_CLARITY } from './pitchtrack.js';

export const STEP = 1 / 60; // the rules' own pace, in seconds
const EARLY = 0.002; // a step due within this is taken now: the clocks of the screen and the sound never quite agree
export const HOLD = 6; // steps an octave's leap is held for, a tenth of a second: a slip of the reading is over by then, and one they sang goes on
const SLIPS = [12, -12, 19, -19, 24, -24]; // semitones a reading can be out by: twice, three times or four times the pitch, or that much of it
export const NEAR_SLIP = 1.5; // semitones from one of those that it's taken for one,
const SUDDEN = 5; // when it's this far from the reading before it: a voice that slides there is singing
const SETTLES = { steps: 5, within: 1.5 }; // readings in a row, each near the last, that make a steady one
const FORGETS = 0.5 / STEP; // steps of silence after which there's no octave to keep to
const LOST = 5; // a clock that jumps further than this (another song, a page asleep) starts again from where it is

/**
 * The steps due by `now` (seconds, on whichever clock the caller keeps): `due(now)` gives the times to step at, STEP apart, oldest
 * first: one on most frames at 60 a second, none on some of a faster screen's, several after a late one. `at`: the last step there was, to go on from.
 */
export function pacer(at = null) {
    return {
        due(now) {
            if (at === null || now < at - 1 || now - at > LOST) {
                at = now;
                return [now];
            }
            const times = [];
            while (at + STEP <= now + EARLY) {
                at += STEP;
                times.push(at);
            }
            return times;
        },
    };
}

/**
 * `hear(midi)` for each step's reading (MIDI, or null) gives the one to fly by: the same, but for a sudden octave or twelfth from the last steady note, which is
 * folded back until it has lasted HOLD steps. A voice that starts an octave away, or slides to one, is never held; nor is one that leaps where the song does
 * (`leaps(at, slip)` says so: `at` the step's time in it, `slip` how far).
 */
export function octaveHold(leaps = () => false) {
    let steady = null;
    let before = null; // the reading before this one, as it came
    let alike = 0; // readings in a row near each other
    let held = 0;
    let silent = 0;
    return {
        hear(midi, at) {
            if (midi === null) {
                silent += 1;
                if (silent > FORGETS) [steady, held] = [null, 0];
                before = null;
                return null;
            }
            silent = 0;
            const slip = steady === null ? undefined : SLIPS.find((by) => Math.abs(midi - steady - by) < NEAR_SLIP);
            const sudden = before === null || Math.abs(midi - before) > SUDDEN;
            alike = before !== null && Math.abs(midi - before) < SETTLES.within ? alike + 1 : 1;
            before = midi;
            if (slip !== undefined && (held || sudden) && held < HOLD && !leaps(at, slip)) {
                held += 1;
                return midi - slip;
            }
            held = 0;
            if (alike >= SETTLES.steps) steady = midi;
            return midi;
        },
    };
}

const FAINTEST = -65; // dBFS: under it nobody is heard, however softly they sing
const UNDER_THEM = 20; // dB softer than they hum that they may sing,
const OVER_ROOM = 10; // and louder than the room by itself that they have to be
const STILL = 0.25; // seconds the room is listened to at a time: a breath, or the moment before they hum
const OTHERS = { under: 6, steps: 6, over: 3 }; // before the song, a pitch so much softer than their hum for this long is somebody else, or a television: the limit is over it (dB)
const TALK = { hum: 30, away: 2, steps: 12 }; // and this many steps further than `away` (semitones, whatever the octave) from the pitch of the hum's last half second are somebody talking, however loud
const KEEPS = { clarity: 0.65, within: 1.5, for: 0.1, under: 12 }; // a note that was clear goes on through readings this clear, that near it (semitones), for so long after the last clear one, no more than this much softer (dB)
const AGAIN = 2; // semitones either side of the last clear note that are looked at once more, when a reading falls to a half or a third of it in between two steps,
const CLEAN = { clarity: 0.97, steps: 60 }; // but never where the readings of late are as clear as this: there it's taken as it's read, as it always was
const BREATHY = { share: 0.08, steps: 100 }; // but only for a voice that has this much of its singing so, over about so many steps: a clear one is heard as it always was

/**
 * What counts as a voice in the readings of a mic, one step after another: a soft one is heard where the room is quiet, and a breathy one through the moments its note isn't clear.
 * `hear({ hz, clarity, loudness }, at, voice, near)`, `at` in seconds: the pitch as MIDI, or null. `voice`: how loud they hum, dBFS; undefined before they have; null when that isn't known, and then the limit is as for a take.
 * `near(low, high)`: the same moment's reading between two pitches, MIDI. `learns`: false while the count and the starting note come out of a speaker: heard as ever, but so clear a note says nothing of how breathy they are.
 */
export function voiceIn() {
    let last = null; // the last clear reading, { midi, loudness, at }
    let window = { from: null, sum: 0, count: 0 };
    let room = null; // the quietest it has been, dBFS
    let before = []; // what had a pitch before the song, each sound's own list of `{ loudness, midi }`
    let sounded = -Infinity; // when the last of them was
    let clean = 1; // how clear the clear ones have been of late
    let breathy = 0; // the share of late that was nearly clear
    let known = { voice: undefined, others: -Infinity, talk: false };

    /** What was heard before the song beside their hum: `others`, the loudest that went on for a while among what's too soft to be them, and whether anybody was talking. */
    function beside(voice) {
        if (known.voice === voice) return known;
        const soft = before.filter((sound) => Math.max(...sound.map(({ loudness }) => loudness)) < voice - OTHERS.under).flat(); // a hum's own soft beginning is still the hum
        const all = before.flat().map(({ midi }) => midi);
        const hum = all.slice(-TALK.hum).sort((a, b) => a - b)[Math.floor(Math.min(all.length, TALK.hum) / 2)];
        const away = all.filter((midi) => Math.abs(midi - hum - 12 * Math.round((midi - hum) / 12)) > TALK.away).length;
        known = { voice, others: soft.map(({ loudness }) => loudness).sort((a, b) => b - a)[OTHERS.steps - 1] ?? -Infinity, talk: away >= TALK.steps };
        return known;
    }
    /** Whether anybody else is there: then what isn't clear may be two voices at once. */
    const alone = (voice) => typeof voice !== 'number' || (beside(voice).others === -Infinity && !beside(voice).talk);
    function limit(voice) {
        if (voice === null || room === null) return QUIET_DB;
        const least = Math.max(FAINTEST, room + OVER_ROOM, voice === undefined ? -Infinity : Math.max(voice - UNDER_THEM, beside(voice).others + OTHERS.over));
        return Math.min(QUIET_DB, least);
    }
    const since = (at) => (last && at >= last.at ? at - last.at : Infinity); // the last clear one
    return {
        limit,
        hear({ hz, clarity, loudness }, at, voice, near = null, learns = true) {
            if (window.from === null || at < window.from || at - window.from >= STILL) {
                if (window.count && at > window.from) room = Math.min(room ?? Infinity, window.sum / window.count);
                window = { from: at, sum: 0, count: 0 };
            }
            window.sum += Math.max(loudness, -100);
            window.count += 1;
            if (!(hz > 0)) return null;
            let midi = hzToMidi(hz);
            const clear = clarity >= VOICED_CLARITY;
            if (voice === undefined && clear) {
                if (at - sounded < KEEPS.for && at >= sounded) before.at(-1).push({ loudness, midi });
                else before.push([{ loudness, midi }]);
                sounded = at;
            }
            if (loudness <= limit(voice)) return null;
            // A small mic in a noisy room reads some moments of a note at a half or a third of its pitch: when the note they were on is there as well, it's still that one. (One they really drop from isn't.)
            if (clear && near && alone(voice) && clean < CLEAN.clarity && since(at) < KEEPS.for && SLIPS.some((by) => by < 0 && Math.abs(midi - last.midi - by) < NEAR_SLIP)) {
                const same = near(last.midi - AGAIN, last.midi + AGAIN);
                if (same.hz > 0 && same.clarity >= KEEPS.clarity) midi = hzToMidi(same.hz);
            }
            const nearly = !clear && clarity >= KEEPS.clarity && since(at) < KEEPS.for && Math.abs(midi - last.midi) < KEEPS.within && loudness > last.loudness - KEEPS.under;
            if (!clear && !nearly) return null;
            if (learns) breathy += (Number(nearly) - breathy) / BREATHY.steps;
            if (learns && clear) clean += (clarity - clean) / CLEAN.steps;
            if (clear) last = { midi, loudness, at };
            return clear || (breathy >= BREATHY.share && alone(voice)) ? midi : null;
        },
    };
}

/**
 * The mic's recent past, on `engine`'s input: `awaits()` as they're asked for a note to hum and `hums(loudness)` once they have, so a soft voice is heard too (voiceIn); `listen()` once a frame, then `reading(age)` for the pitch `age` seconds ago (null
 * with no mic, or further back than it keeps). `close()` when the game is left.
 */
export function ears(engine) {
    const LONG = 32768; // the most an analyser keeps
    let context = null;
    let input = null;
    let taps = []; // from the newest: { node, size, back, samples, read }, `back` how many samples ago its newest is
    let delay = null;
    let voice = voiceIn();
    let level = null; // how loud they hum

    function close() {
        for (const node of [...taps.map((tap) => tap.node), delay]) {
            if (!node) continue;
            try {
                input.disconnect(node);
            } catch (error) {
                console.debug('Already apart', error?.message ?? error); // the later one hangs from the delay
            }
            node.disconnect();
        }
        taps = [];
        delay = null;
        context = null;
        input = null;
    }

    /** The taps on the engine's own input, made again when it moved to another context (iOS changes its rate as the mic opens). */
    function attach() {
        if (context === engine.ctx && input === engine.inputBus) return;
        if (context) close();
        context = engine.ctx;
        input = engine.inputBus;
        const tap = (from, size, back) => {
            const node = context.createAnalyser();
            node.fftSize = size;
            from.connect(node);
            taps.push({ node, size, back, samples: new Float32Array(size), read: false });
        };
        tap(input, Math.min(LONG, engine.mic.analyser.fftSize * 2), 0); // most frames: the newest, and a frame's worth before it
        tap(input, LONG, 0);
        delay = context.createDelay(2);
        const back = LONG - engine.mic.analyser.fftSize; // overlapping the one before it by a window, so any window lies whole in one of them
        delay.delayTime.value = back / context.sampleRate;
        input.connect(delay);
        tap(delay, LONG, back);
    }

    return {
        /** A new frame: the past is read again when it's next asked for. */
        listen() {
            if (!engine.ctx || !engine.mic) return;
            attach();
            for (const tap of taps) tap.read = false;
        },
        /** `learns` as for voiceIn. */
        reading(age = 0, learns = true) {
            if (!engine.mic || !taps.length) return null;
            const size = engine.mic.analyser.fftSize;
            const ago = Math.max(0, Math.round(age * context.sampleRate));
            const tap = taps.find((t) => ago >= t.back && ago - t.back + size <= t.size);
            if (!tap) return null;
            if (!tap.read) {
                tap.node.getFloatTimeDomainData(tap.samples);
                tap.read = true;
            }
            const end = tap.size - (ago - tap.back);
            const samples = tap.samples.subarray(end - size, end); // the latest 43 ms or so by then
            const read = (more) => trackFrame(samples, context.sampleRate, { minClarity: 0, quietDb: FAINTEST, ...more });
            const one = read();
            const midi = voice.hear(one, context.currentTime - age, level, (low, high) => read({ minHz: midiToHz(low), maxHz: midiToHz(high) }), learns);
            return { midi, hz: midi === null ? 0 : midiToHz(midi), loudness: one.loudness };
        },
        awaits() {
            voice = voiceIn();
            level = undefined;
        },
        hums(loudness) {
            level = loudness;
        },
        /** How far back it can hear, in seconds. */
        reach: () => (taps.length ? Math.max(...taps.map((t) => t.back + t.size)) / context.sampleRate : 0),
        close,
    };
}
