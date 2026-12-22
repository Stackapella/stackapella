// A flight watched again (docs/fly-replay-plan.md): the plane flown exactly as it was sung, with the singer's own recording and the song's
// chords. The rules (kite-game.js) are pure, so a flight is only what they were fed: flight-line.js keeps the pitch heard at each of
// their steps as the song is sung, and feeds them the same again. The line is rounded before the rules first see it, so what's
// kept is what they got, and a flight watched again always catches the rings it caught.
//
// `soundtrack` plays the recording and the chords as one, on the audio clock, and says where in the song is being heard. It needs an
// AudioContext and samples, never the app's session or a mic, so a shared flight's page can play one too.

import { heardTime } from '../engine/clock.js';
import { droneNotes } from './drone.js';
import { renderDroneNotes } from './guides.js';
import { DEFAULT_ROOM, impulseResponse, levelGains, ROOMS } from './polish.js';

/** The song's chords as a flight hears them, for `course`'s key and tempo. */
export function chordsFor(template, course, sampleRate) {
    const lowest = Math.min(...template.parts.flatMap((part) => (part.guide?.notes ?? []).map((note) => note.pitch)));
    const notes = droneNotes(template, 'chord', { around: Number.isFinite(lowest) ? lowest : 55 });
    return notes.length ? renderDroneNotes(notes, { bpm: 60 / course.secondsPerBeat, sampleRate, transpose: course.shift, speed: 1 }) : null;
}

const LIFT = 10 ** (5 / 20); // two sounds, not a whole choir's: the parts' level leaves room for more than there are
const PEAK = 0.9;
export const SOON = 0.06; // seconds from asking for the sound to its start
const FADE = 0.03; // a pause is no click

/**
 * A recording and the chords under it, on `ctx`: `voices` is `[{ samples, sampleRate, at, under }]`, `at` where in the song its first
 * sample is, `under` for the chords, `mixed` for a shared flight's own sound (its room is in it). Each brought to its level (polish.js), the singing in a small room. `play(from, start)` (it answers each
 * voice's level; `start` on the context's clock, else at once), `pause()`, `position()` for what's being heard now (seconds in the song), `stop()` for good. `into` takes the sound in
 * place of the speakers (a video being made): nothing is heard, so now is the context's own time.
 */
export function soundtrack(ctx, voices, { into = null } = {}) {
    const out = ctx.createGain();
    const send = ctx.createGain();
    const room = ctx.createConvolver();
    const echo = impulseResponse(DEFAULT_ROOM, ctx.sampleRate);
    room.normalize = false;
    room.buffer = bufferOf(echo, ctx.sampleRate);
    send.gain.value = ROOMS[DEFAULT_ROOM].wet;
    send.connect(room).connect(out);
    out.connect(into ?? ctx.destination);
    const gains = levelGains(voices.map((voice) => ({ ...voice, melody: !voice.under })));
    const tracks = voices.map((voice, i) => {
        const gain = ctx.createGain();
        const loudest = voice.samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
        gain.gain.value = Math.min(gains[i] * LIFT, loudest ? PEAK / loudest : 1);
        gain.connect(out);
        if (!voice.under && !voice.mixed) gain.connect(send);
        return { gain, at: voice.at ?? 0, buffer: bufferOf([voice.samples], voice.sampleRate) };
    });
    let playing = null; // { sources, zero, from }, `zero` the context's time of the song's start
    let held = 0;

    function quiet(at) {
        for (const source of playing?.sources ?? []) source.stop(at);
        playing = null;
    }
    const position = () => (playing ? Math.max(playing.from, (into ? ctx.currentTime : heardTime(ctx)) - playing.zero) : held);
    return {
        position,
        play(from = held, start = ctx.currentTime + SOON) {
            quiet(0);
            const zero = start - from;
            out.gain.cancelScheduledValues(0);
            out.gain.setValueAtTime(0, ctx.currentTime);
            out.gain.setValueAtTime(0, start);
            out.gain.linearRampToValueAtTime(1, start + FADE);
            const sources = tracks.flatMap(({ gain, at, buffer }) => {
                const skip = Math.max(0, from - at);
                if (skip >= buffer.duration) return [];
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(gain);
                source.start(Math.max(start, zero + at), skip);
                return [source];
            });
            playing = { sources, zero, from };
            return { levels: tracks.map(({ gain }) => gain.gain.value) };
        },
        /** Held where it's heard now; `play()` goes on from there. */
        pause() {
            if (!playing) return;
            held = position();
            const now = ctx.currentTime;
            out.gain.cancelScheduledValues(0);
            out.gain.setValueAtTime(1, now);
            out.gain.linearRampToValueAtTime(0, now + FADE);
            quiet(now + FADE);
        },
        stop() {
            this.pause(); // with nothing sounding or holding it, the browser lets it go
        },
    };
}

function bufferOf(channels, sampleRate) {
    const buffer = new AudioBuffer({ length: Math.max(1, channels[0].length), numberOfChannels: channels.length, sampleRate });
    channels.forEach((samples, i) => buffer.copyToChannel(samples, i));
    return buffer;
}
