// A course clip, recorded on My parts (docs/plus-courses-build-plan.md, section 8: the clips a real
// singer records for the Plus courses' listening games; CourseClips on the server). Lighter than a
// song's part: three beats counted in, then the take runs until they stop it, or past the clip's length once they've gone
// quiet (a sung one), with a generous limit. One at a time, nothing else playing. Its check is the device's alone (not silent, not too quiet, not clipping, and sung
// for long enough): a clip has no song to match, so there's no pitch or timing bar. A spoken clip, or one
// that isn't all notes (a breath), checks only its level.

import { audio, engine, leadSeconds } from './audio.js';
import { clearParts, hearNotes, readyToSing } from './creator-audio.js';
import { decibels, trackFrame } from './pitchtrack.js';
import { levelChecks } from './quality.js';

export const COUNT_IN = 3; // beats at 60 a minute: three seconds to get ready
const NOTE_SECONDS = 1.6; // a sung clip's first note, heard before the count-in
const QUIET_SECONDS = 2.5; // a sung clip past its length ends itself once they've been quiet this long
const QUIET_UNDER_DB = 25; // quiet: this much under their loudest
const SUSTAIN_FRAMES = 6; // a pitch held this many frames (about 100 ms) is singing
/** The longest a take runs: stopping is theirs to do, and this is only for one left running. */
export const takeSeconds = (seconds) => seconds * 2 + 20;
const ENOUGH = 0.7; // sung for at least this much of the clip's seconds

/** Opens the mic from a tap (with the mic check the first time). False when it was closed. */
export function readyClipMic() {
    return readyToSing();
}

let recording = false; // one take at a time, whichever card began it

/**
 * Records one clip: its first `note` (MIDI) if it has one, COUNT_IN clicks, then until `stop()`, or it ends itself (the top of this file). `onFrame({ seconds,
 * singing })` runs each frame, `seconds` negative during the count-in. Resolves `{ stop, done }`, or null while another is
 * being recorded; `done` resolves `{ samples, sampleRate, sungSeconds, interrupted }` (`interrupted`: a call, a lock or a lost
 * mic cut it off), or null when there's nothing of it.
 */
export async function recordClip({ seconds, check = 'sung', note = null, onFrame = () => {} }) {
    if (recording) return null;
    recording = true;
    try {
        await engine.stop(); // a take being heard back, a note
        clearParts(); // a song from the studio would play under it
        engine.play({ fromSeconds: 0, bpm: 60, beatsPerBar: COUNT_IN, pickupBeats: 0, countInBeats: COUNT_IN, metronome: false, record: true, latencyFrames: audio.latencyFrames ?? 0, leadSeconds: Math.max(leadSeconds(), note === null ? 0 : NOTE_SECONDS) });
    } catch (error) {
        recording = false;
        throw error;
    }
    const mine = engine.playing;
    if (note !== null) hearNotes([{ beat: 0, length: NOTE_SECONDS - 0.3, pitch: note }], { tempo: 60 }).catch((error) => console.warn('The first note did not play', error));
    let run = 0;
    let sung = 0;
    let last = null;
    let loudest = -Infinity;
    let heardAt = 0;
    let ending = null;
    let frame = 0;
    let finish;
    const done = new Promise((resolve) => (finish = resolve));
    const finishUp = async (cut) => {
        cancelAnimationFrame(frame);
        if (engine.onInterrupt === interrupted) engine.onInterrupt = null;
        let take = null;
        try {
            // Something else has the engine now: that sound isn't this clip's, and isn't ours to stop.
            if (engine.playing === mine) {
                if (!cut && engine.positionSeconds() < 0) engine.cancelCapture(); // cancelled in the count-in: nothing to wait for
                take = await engine.stop();
            }
        } catch (error) {
            console.error('The take could not be finished', error);
        } finally {
            recording = false;
        }
        if (!take || take.samples.length < take.sampleRate * 0.3) return finish(null);
        finish({ samples: take.samples, sampleRate: take.sampleRate, sungSeconds: sung, interrupted: cut || !!take.interrupted });
    };
    const end = (cut = false) => (ending ??= finishUp(cut === true));
    const interrupted = () => end(true);
    engine.onInterrupt = interrupted;
    const tick = () => {
        if (ending) return;
        const at = engine.positionSeconds();
        if (at === null || engine.playing !== mine) return end(true); // stopped from elsewhere
        const input = engine.inputFrame();
        const reading = input ? trackFrame(input, engine.sampleRate) : null;
        run = reading?.hz > 0 ? run + 1 : 0;
        const singing = at >= 0 && run >= SUSTAIN_FRAMES;
        if (singing && last !== null) sung += Math.max(0, at - last);
        last = at >= 0 ? at : null;
        if (input && at >= 0) {
            const level = decibels(input);
            loudest = Math.max(loudest, level);
            if (level > loudest - QUIET_UNDER_DB) heardAt = at;
        }
        onFrame({ seconds: at, singing });
        const over = check !== 'level' && at >= seconds && sung >= seconds * ENOUGH && at - heardAt >= QUIET_SECONDS;
        if (over || at >= takeSeconds(seconds)) return end();
        frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return { stop: end, done };
}

/**
 * The device's verdict on a clip's take: `ready` when it isn't silent or too quiet, doesn't clip,
 * and was sung for long enough (not asked of one that checks only its level), and nothing cut it off; else which it missed.
 */
export function checkClip(take, seconds, check = 'sung') {
    const levels = levelChecks(take.samples, take.sampleRate);
    const interrupted = !!take.interrupted;
    const short = !interrupted && check !== 'level' && !levels.silent && take.sungSeconds < seconds * ENOUGH;
    return { ready: !interrupted && !levels.silent && !levels.quiet && !levels.clipping && !short, interrupted, silent: levels.silent, quiet: levels.quiet, clipping: levels.clipping, short };
}
