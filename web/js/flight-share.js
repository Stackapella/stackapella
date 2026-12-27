// A flight shared (docs/fly-replay-plan.md, step 2): the harmony it's sent as, whose mix is what's heard when it's watched, and `flight`,
// what its page flies the plane by (contract/api.md, harmonies.create). Made on the device, like every share's mix. The flight is
// also kept with its take on this device (never synced), so it can be opened again after signing in.

import { FINE, packLine, RUN_UP, unpackLine } from './flight-line.js';
import { GOES, SOON, soundtrack } from './flight-replay.js';
import { bestOf } from './flight-world/wonders/moments.js';
import { worldFor } from './flight-world/worlds.js';
import { trackContour, trackPart, trackPeaks } from './share.js';

const TAIL = 1.5; // seconds after the last sound, for the room to go quiet
const MOST_SECONDS = 600; // the account's longest mix
const TOP = 0.97;

/**
 * What's sent and kept of a flight: `flown` is the view's ({ course, octave, line, country, part, rings, forks, open }): `open` only when some ring reached further than the closest;
 * `v`, the rules it was flown by (kite-game.js, RULES); `moment` is the rare one it had, for the link's picture.
 */
export function flightData({ course, octave, line, country, part, rings, forks, open = null }) {
    return { v: course.rules, land: country, octave, shift: course.shift, ...(open === null ? {} : { open }), part, fork: forks ? course.part : null, ...packLine(line), rings, forks: forks || null, moment: bestOf(worldFor(course.song, country), course, country)?.name ?? null };
}

/** Another flight in the same mix (contract/api.md, `flight.with`), as it's kept with its take: what it alone has. */
export const flightBeside = ({ id, flight: { v, octave, open = null, part, fork, from, line, rings, forks } }) => ({ partId: id, v, octave, open, part: part ?? null, fork, from, line, rings, forks });

/** The other way: what the view flies by, of a flight kept or shared. The course is the caller's, from the song it was flown in. */
export const flownFrom = (data) => ({ octave: data.octave, line: unpackLine(data), country: data.land, rules: data.v ?? null, open: data.open ?? null, part: data.part, rings: data.rings, forks: data.forks ?? '' });

/** A flight's line as a pitch track (`{ rate, hz }`), for a share's own pitch line. */
export const lineTrack = (line) => ({ rate: 60, hz: line.heard.map((reading) => (reading ? 440 * 2 ** ((reading / FINE - 69) / 12) : 0)) });

/**
 * The mix: `voices` as soundtrack() plays them, from the run-up on, in mono, with the track the share's page and video draw. `part` is the
 * take's own ({ id, name, color }), `line` its flight's, `choirParts` the ids of the AI parts among the voices (stores/sharing.js: the page
 * credits them, and the file is marked), `guides` those of a real singer's recordings among them (credited by name). Answers what stores/session.js's shareMix does.
 */
export async function flightMix({ voices, part, line, sampleRate, choirParts = [], guides = [], fades = null }) {
    const rate = Math.min(48000, sampleRate);
    const lead = SOON + RUN_UP;
    const end = Math.max(...voices.map((voice) => Math.min((voice.at ?? 0) + voice.samples.length / voice.sampleRate, fades === null || voice.closes ? Infinity : fades + GOES)));
    const ctx = new OfflineAudioContext(1, Math.ceil(Math.min(MOST_SECONDS, lead + end + TAIL) * rate), rate);
    const { levels } = soundtrack(ctx, voices, { fades }).play(-RUN_UP);
    const samples = (await ctx.startRendering()).getChannelData(0);
    // A file can't go over full scale, as the browser's own output may for a moment.
    const loudest = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    const turn = loudest > TOP ? TOP / loudest : 1;
    if (turn < 1) samples.forEach((x, i) => (samples[i] = x * turn));
    const mixSeconds = samples.length / rate;
    const take = voices[0];
    const track = {
        name: (part.name || '').slice(0, 60) || '1',
        color: part.color.toLowerCase(),
        ...trackPart(part.id),
        peaks: trackPeaks(take.samples, take.sampleRate, { offsetSeconds: lead + (take.at ?? 0), volume: levels[0] * turn, mixSeconds }),
        contour: trackContour(lineTrack(line), { offsetSeconds: lead + line.from, mixSeconds }),
    };
    return { channels: [samples], sampleRate: rate, ai: choirParts.length > 0, tracks: [track], guides, choirParts, beatZeroSeconds: lead };
}
