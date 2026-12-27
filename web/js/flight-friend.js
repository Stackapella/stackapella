// A flight someone shared, met in the game to sing with (docs/fly-replay-plan.md, "Singing freely"): their plane flown as they flew it, and
// their voice, which is heard on headphones while the friend sings and always at the end. It's only read: nothing is sent back.

import { api } from './api.js';
import { ensemble } from './flight-beside.js';
import { asFlown, inAll } from './flight-round.js';
import { sungBy } from './flight-together.js';
import { singsAs } from './group-songs.js';
import { trimDecoded } from './recorded-guides.js';
import { fetchFile } from './silence.js';

/** The shared flight `id`, or a refusal (api.js's ApiError): gone, or `shared_paused`, only to watch while its singer hasn't Plus, with whose and which song it is (`body.flight`). */
export async function meetFlight(id) {
    const { data } = await api.harmonies.flight(id);
    const [theirs] = data.flights;
    const song = asFlown(data.song, data.flights); // a round as long as they sang it
    const flights = inAll(song, data.shift, data.flights, data.round); // one sung over itself has more planes than one, and so has a round
    const met = ensemble(song, data.shift, flights);
    let bytes = null;
    let voice = null;
    const load = () => {
        bytes ??= fetchFile(data.audio.url, { mode: 'cors', credentials: 'omit' }).then((response) => {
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
        /** The song with the notes and chords it had when they flew it, which are in their voice's sound: `template` itself while it still has them. */
        songOf(template) {
            const flown = { ...template, version: data.template.version, chords: data.song.chords, parts: template.parts.map((part) => ({ ...part, guide: { ...part.guide, ...data.song.parts.find(({ key }) => key === part.key)?.guide } })) };
            return asFlown(singsAs(flown, template) ? template : flown, data.flights);
        },
        tempo: data.song.tempo,
        country: data.land,
        ...met,
        planes: flights.length,
        sungBy: sungBy(met.line),
        /** What's heard of them, as soundtrack() takes it (flight-replay.js): their voice over the song's chords, one sound. */
        async voices(ctx) {
            if (voice?.sampleRate === ctx.sampleRate) return [voice];
            const decoded = await ctx.decodeAudioData((await load()).slice(0));
            const { samples, sampleRate } = trimDecoded(decoded.getChannelData(0), { frames: data.audio.frames, sampleRate: data.audio.sampleRate, offsetFrames: 0 }, ctx.sampleRate);
            voice = { samples, sampleRate, at: -data.beatZeroSeconds, mixed: true };
            return [voice];
        },
    };
}
