// What Fly the Song hears (docs/kite-game-plan.md, "On a phone"): a pitch reading for every 60th of a second of the song, whatever
// the picture is doing. The rules used to take one reading a frame, so on a phone that dropped some, a short note could go by
// with too few to catch its ring. The mic's last second and a third is kept on the audio graph itself (an AnalyserNode holds
// its latest samples whether the page is drawing or not), so a late frame reads what was sung in the time it missed, at the
// moments it was sung. Everything is on the audio clock, never a timer.
//
// A voice is sometimes read an octave or a twelfth out for a few readings, as a word begins or a breath comes into it, and that threw the plane up and back:
// `octaveHold()` keeps to the octave they were in until the new one has lasted. It's asked before the line is kept (flight-line.js), so a flight
// watched again is what was flown, and the rules are as they were.

import { hzToMidi } from './dsp.js';
import { trackFrame, VOICED_CLARITY } from './pitchtrack.js';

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

/** What `samples` (the latest 43 ms or so) say: `{ midi, hz, loudness }`, `midi` null when there's no clear pitch. */
function readingOf(samples, rate) {
    const reading = trackFrame(samples, rate, { minClarity: 0 });
    const clear = reading.hz > 0 && reading.clarity >= VOICED_CLARITY;
    return { midi: clear ? hzToMidi(reading.hz) : null, hz: clear ? reading.hz : 0, loudness: reading.loudness };
}

/**
 * The mic's recent past, on `engine`'s input: `listen()` once a frame, then `reading(age)` for the pitch `age` seconds ago (null
 * with no mic, or further back than it keeps). `close()` when the game is left.
 */
export function ears(engine) {
    const LONG = 32768; // the most an analyser keeps
    let context = null;
    let input = null;
    let taps = []; // from the newest: { node, size, back, samples, read }, `back` how many samples ago its newest is
    let delay = null;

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
        reading(age = 0) {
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
            return readingOf(tap.samples.subarray(end - size, end), context.sampleRate);
        },
        /** How far back it can hear, in seconds. */
        reach: () => (taps.length ? Math.max(...taps.map((t) => t.back + t.size)) / context.sampleRate : 0),
        close,
    };
}
