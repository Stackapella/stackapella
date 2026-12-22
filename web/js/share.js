// Sharing a harmony (docs/more-features-plan.md features 4 and 12; contract/api.md "Sharing"):
// what the account needs besides the mix itself. Pure, unit-tested in tests/share.test.js.

const PEAK_SECONDS = 0.05; // tracks' peaks: one byte per 50 ms of the mix

/**
 * A part's loudness as heard in the mix, one byte (0 to 255) per 50 ms from the mix's start, as
 * base64: the video's waveforms and the card's. `samples` at `sampleRate` start `offsetSeconds`
 * into the mix; `volume` is the part's level in the mix.
 */
export function trackPeaks(samples, sampleRate, { offsetSeconds = 0, volume = 1, mixSeconds }) {
    const count = Math.ceil(mixSeconds / PEAK_SECONDS);
    const bytes = new Uint8Array(count);
    const per = Math.round(PEAK_SECONDS * sampleRate);
    const lead = Math.round(offsetSeconds * sampleRate);
    for (let k = 0; k < count; k++) {
        let peak = 0;
        const from = k * per - lead;
        for (let i = Math.max(0, from); i < Math.min(samples.length, from + per); i++) peak = Math.max(peak, Math.abs(samples[i]));
        bytes[k] = Math.min(255, Math.round(peak * volume * 255));
    }
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    return btoa(text);
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** A part's id for its track (`partId`), only when it's one the server takes: a share is never refused for it. */
export const trackPart = (id) => (UUID.test(String(id)) ? { partId: String(id) } : {});

/**
 * A part's pitch for the grid video, as its peaks are: one byte per 50 ms from the mix's start, as base64. 0 is no pitch;
 * 1 to 255 climb from C1 (MIDI 24) by a third of a semitone (the server's Contour). `track` is a pitch track ({ rate, hz },
 * hz 0 when unvoiced) of a stretch that starts `offsetSeconds` into the mix. Each byte is the middle of the pitches heard
 * in its 50 ms, when at least half of it had one.
 */
export function trackContour(track, { offsetSeconds = 0, mixSeconds }) {
    let text = '';
    const per = PEAK_SECONDS * track.rate;
    for (let k = 0; k < Math.ceil(mixSeconds / PEAK_SECONDS); k++) {
        const from = Math.round((k * PEAK_SECONDS - offsetSeconds) * track.rate);
        const heard = [];
        for (let i = Math.max(0, from); i < Math.min(track.hz.length, from + per); i++) if (track.hz[i] > 0) heard.push(track.hz[i]);
        heard.sort((a, b) => a - b);
        const midi = heard.length >= per / 2 ? 69 + 12 * Math.log2(heard[heard.length >> 1] / 440) : null;
        text += String.fromCharCode(midi === null ? 0 : Math.max(1, Math.min(255, 1 + Math.round((midi - 24) * 3))));
    }
    return btoa(text);
}

/** How many tiles each row of a grid video has (the server's VideoGrid::rows): up to three stacked, then two or three across. */
export function gridRows(count) {
    const tiles = Math.max(1, Math.min(9, count));
    const across = tiles <= 3 ? 1 : tiles <= 6 ? 2 : 3;
    const rows = Array(Math.floor(tiles / across)).fill(across);
    return tiles % across ? [...rows, tiles % across] : rows;
}

/** "Post to X": X's intent page, with the post pre-filled (the person posts it from there). */
export function xIntent(text) {
    return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}

/** "Post to Bluesky": Bluesky's compose page, pre-filled. */
export function blueskyIntent(text) {
    return `https://bsky.app/intent/compose?text=${encodeURIComponent(text)}`;
}

/**
 * The video's section: the chorus when the song has one (a section named so), else the start, at
 * most 60 seconds and at least 3, inside the mix.
 */
export function videoSection({ mixSeconds, sections = [], beatSeconds = 0 }) {
    const chorus = sections.find((s) => /chorus|refrain/i.test(s.name ?? ''));
    let start = chorus && beatSeconds ? chorus.startBeat * beatSeconds : 0;
    let end = chorus && beatSeconds ? chorus.endBeat * beatSeconds : mixSeconds;
    end = Math.min(end, start + 60, mixSeconds);
    if (end - start < 3) {
        start = 0;
        end = Math.min(mixSeconds, 60);
    }
    return { startSeconds: Math.round(start * 10) / 10, endSeconds: Math.round(end * 10) / 10 };
}
