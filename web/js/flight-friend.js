// A flight someone shared, met in the game to sing with (docs/fly-replay-plan.md, "Singing freely"): their plane flown as they flew it, and
// their voice, which is heard on headphones while the friend sings and always at the end. It's only read: nothing is sent back.

import { asKept } from './public/flight-follow.js';
import { api } from './api.js';
import { fly, unpackLine } from './flight-line.js';
import { sungBy } from './flight-together.js';
import { courseFrom, flight } from './kite-game.js';
import { trimDecoded } from './recorded-guides.js';

export const TINT = 0x5fc4bc; // their plane's edges and streamer: light enough to read by day, at sunset and at night

/** The shared flight `id`, or a refusal (api.js's ApiError) when it's gone. */
export async function meetFlight(id) {
    const { data } = await api.harmonies.flight(id);
    const [theirs] = data.flights;
    const line = unpackLine(theirs);
    const course = { ...courseFrom(data.song, { shift: data.shift, harmony: theirs.fork ?? false, line: theirs.part }), free: true };
    let bytes = null;
    let voice = null;
    const load = () => {
        bytes ??= fetch(data.audio.url, { mode: 'cors', credentials: 'omit' }).then((response) => {
            if (!response.ok) throw new Error(`The voice answered ${response.status}`);
            return response.arrayBuffer();
        });
        bytes.catch(() => (bytes = null)); // asked for again by the next try, which says so if it fails
        return bytes;
    };
    load();
    return {
        id: data.id,
        name: theirs.name,
        song: data.template.id,
        part: theirs.part,
        tempo: data.song.tempo,
        country: data.land,
        course,
        line,
        sungBy: sungBy(line),
        /** Their plane from the start of the song: `state`, and `until(seconds)` to fly it there. */
        setOut() {
            const state = flight(course, { octave: theirs.octave });
            const flown = fly(state, course, line);
            return {
                state,
                until(seconds) {
                    flown.until(seconds);
                    asKept(state, theirs);
                    state.events.length = 0;
                },
            };
        },
        /** Their voice, over the song's chords, as soundtrack() takes it (flight-replay.js). */
        async sound(ctx) {
            if (voice?.sampleRate === ctx.sampleRate) return voice;
            const decoded = await ctx.decodeAudioData((await load()).slice(0));
            const { samples, sampleRate } = trimDecoded(decoded.getChannelData(0), { frames: data.audio.frames, sampleRate: data.audio.sampleRate, offsetFrames: 0 }, ctx.sampleRate);
            return (voice = { samples, sampleRate, at: -data.beatZeroSeconds, mixed: true });
        },
    };
}
