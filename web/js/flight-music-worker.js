// A flight's music made off the main thread (js/flight-music.js asks; js/flight-music-play.js plays it): seconds of work on a slow phone, while the
// fireworks are out. It keeps the instruments' keys for the visit.
import { player } from './flight-music-play.js';

const hands = player();

self.onmessage = ({ data: { id, keys, job } }) => {
    if (keys) return hands.keys(keys);
    try {
        const made = hands.make(job);
        self.postMessage({ id, made }, [...(made.music?.samples ?? []), ...(made.voice ? [made.voice] : []), ...(made.her?.samples ?? [])].map((samples) => samples.buffer));
    } catch (error) {
        self.postMessage({ id, error: error?.message ?? String(error) });
    }
};
