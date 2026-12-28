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
import { noise, room as valley } from './flight-bells.js';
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
const AWAY = 0.4; // a few seconds of it, gone gently
const SWAP = 0.4; // what's behind the singer, changed as it plays: one goes as the other comes
export const GOES = 2.5; // seconds for voices that sing on after the flight (a round's) to fade, under its fireworks
/** Where in the song, in seconds, the voices that sing on are to fade; null where all of them end with the flight (kite-game.js, `whole`). */
export const fadesFrom = (course) => (course.whole ? course.beats * course.secondsPerBeat : null);
const CHOIR = 10 ** (-3 / 20); // a choir's each voice, under the one that flew
const HALL = { singer: 0.2, music: 0.36 }; // how much of each rings in the valley the bells of the end ring in

/**
 * A recording and the chords under it, on `ctx`: `voices` is `[{ samples, sampleRate, at, under }]`, `at` where in the song its first
 * sample is, `under` for what's played under the singer, `by` a level of its own beside the others' (1), `choir` for a part sung behind the singer, `mixed` for a shared flight's own sound (its room is in it), `as` for one made to go with another, heard at whatever level that one is, `ready` for one already at its level
 * (flight-music.js, whose music is in stereo: `samples` its left, `right` its right). Each brought to its level (polish.js), the singing in a small room. `play(from, start)` (it answers each
 * voice's level; `start` on the context's clock, else at once), `behind(voices)` (all but the first voice changed, as it plays), `pause()`, `position()` for what's being heard now (seconds in the song), `stop()` for good. `into` takes the sound in
 * place of the speakers (a video being made): nothing is heard, so now is the context's own time. `fades`: from there in the song (`fadesFrom`) every voice goes, but for music that `closes`
 * with the line sung (flight-music.js): it rings out by itself.
 */
export function soundtrack(ctx, voices, { into = null, fades = null } = {}) {
    const out = ctx.createGain();
    const send = ctx.createGain();
    const room = ctx.createConvolver();
    const echo = impulseResponse(DEFAULT_ROOM, ctx.sampleRate);
    room.normalize = false;
    room.buffer = bufferOf(echo, ctx.sampleRate);
    send.gain.value = ROOMS[DEFAULT_ROOM].wet;
    send.connect(room).connect(out);
    out.connect(into ?? ctx.destination);
    // The wide room of what's `ready`: only its middle, so the words stay clear and nothing booms. Made when something wants it.
    let hall = null;
    const hallOf = () => {
        if (hall) return hall;
        const random = noise();
        hall = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 170 });
        const ring = new ConvolverNode(ctx, { disableNormalization: true, buffer: bufferOf([valley(ctx.sampleRate, random), valley(ctx.sampleRate, random)], ctx.sampleRate) });
        hall.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 6000 })).connect(ring).connect(out);
        return hall;
    };
    const goers = []; // the voices that fade, a gain each, before the rooms: those ring on
    const goer = (voice) => {
        if (fades === null || voice.closes) return [];
        goers.push(ctx.createGain());
        return goers.slice(-1);
    };
    const goAt = (zero, from) => {
        const [now, at] = [ctx.currentTime, zero + fades];
        const first = Math.max(now, zero + from);
        for (const { gain } of goers) {
            gain.cancelScheduledValues(0);
            gain.setValueAtTime(Math.min(1, Math.max(0, 1 - (first - at) / GOES)), now);
            gain.setValueAtTime(Math.min(1, Math.max(0, 1 - (first - at) / GOES)), Math.max(first, at));
            if (first < at + GOES) gain.linearRampToValueAtTime(0, at + GOES);
        }
    };
    const volumeOf = (voice) => {
        if (voice.as) return volumeOf(voice.as);
        const loudest = voice.samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
        const most = loudest ? PEAK / loudest : 1;
        return Math.min(levelGains([{ ...voice, melody: !voice.under && !voice.choir }])[0] * LIFT * (voice.choir ? CHOIR : 1) * (voice.by ?? 1), most);
    };
    const track = (voice) => {
        if (voice.ready) {
            const gain = ctx.createGain();
            const from = goer(voice).reduce((node, next) => node.connect(next), gain);
            from.connect(out);
            from.connect(new GainNode(ctx, { gain: voice.under ? HALL.music : HALL.singer })).connect(hallOf());
            return { gain, volume: 1, at: voice.at ?? 0, buffer: bufferOf(voice.right ? [voice.samples, voice.right] : [voice.samples], voice.sampleRate) };
        }
        const gain = ctx.createGain();
        const volume = volumeOf(voice);
        gain.gain.value = volume;
        const from = goer(voice).reduce((node, next) => node.connect(next), gain);
        from.connect(out);
        if (!voice.under && !voice.mixed) from.connect(send);
        return { gain, volume, at: voice.at ?? 0, buffer: bufferOf([voice.samples], voice.sampleRate) };
    };
    const sourceOf = ({ gain, at, buffer }, zero, from, start) => {
        const skip = Math.max(0, from - at);
        if (skip >= buffer.duration) return [];
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.start(Math.max(start, zero + at), skip);
        return [source];
    };
    let tracks = voices.map(track);
    let playing = null; // { sources, zero, from }, `zero` the context's time of the song's start
    let held = 0;
    let turns = 0; // how often what's behind the singer was changed
    let heard = voices;

    function quiet(at) {
        for (const source of playing?.sources ?? []) source.stop(at);
        playing = null;
    }
    const position = () => (playing ? Math.max(playing.from, (into ? ctx.currentTime : heardTime(ctx)) - playing.zero) : held);
    return {
        position,
        /** What's played in it note by note, of the voices that know (flight-music.js, `sounds`), for a ring's chime to go with. */
        sounds: () => heard.flatMap((voice) => voice.sounds ?? []),
        /** `until` a place in the song: it fades out there, on the clock, and `ended` answers when it has (or was stopped). */
        play(from = held, start = ctx.currentTime + SOON, until = null) {
            quiet(0);
            const zero = start - from;
            out.gain.cancelScheduledValues(0);
            out.gain.setValueAtTime(0, ctx.currentTime);
            out.gain.setValueAtTime(0, start);
            out.gain.linearRampToValueAtTime(1, start + FADE);
            playing = { sources: tracks.flatMap((track) => sourceOf(track, zero, from, start)), zero, from };
            goAt(zero, from);
            const levels = tracks.map(({ volume }) => volume);
            if (until === null) return { levels };
            out.gain.setValueAtTime(1, Math.max(start + FADE, zero + until - AWAY));
            out.gain.linearRampToValueAtTime(0, zero + until);
            const over = playing.sources.map((source) => new Promise((resolve) => (source.onended = resolve)));
            playing.sources.forEach((source) => source.stop(zero + until));
            return { levels, ended: Promise.all(over) };
        },
        /** What's behind the singer from now on: the chords, or their choir. The singer's own voice never stops. */
        async behind(next) {
            const turn = ++turns;
            // Each made ready first, a frame apart (its level is measured over the whole song), and the clock read only then: they come in on the beat.
            const come = [];
            for (const voice of next) {
                come.push(track(voice));
                await new Promise(requestAnimationFrame);
            }
            if (turn !== turns) return; // changed again meanwhile
            const [singer, ...was] = tracks;
            const now = ctx.currentTime;
            const start = now + SOON;
            for (const { gain, volume } of was) {
                gain.gain.setValueAtTime(volume, now);
                gain.gain.setValueAtTime(volume, start);
                gain.gain.linearRampToValueAtTime(0, start + SWAP);
            }
            for (const { gain, volume } of come) {
                gain.gain.setValueAtTime(0, now);
                gain.gain.setValueAtTime(0, start);
                gain.gain.linearRampToValueAtTime(volume, start + SWAP);
            }
            tracks = [singer, ...come];
            heard = [heard[0], ...next];
            if (playing) goAt(playing.zero, start - playing.zero);
            if (playing) playing.sources.push(...come.flatMap((track) => sourceOf(track, playing.zero, start - playing.zero, start)));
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
