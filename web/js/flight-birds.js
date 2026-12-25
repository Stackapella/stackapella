// Real birds in Fly the Song (docs/kite-game-plan.md, "Birds"; Hillel, 2026-12-22: "lets also use the birdsong as sound effects in the
// game"): part of the place, matched to what's seen. A few far off as the plane waits on the grass, one now and then in a long rest while
// it's day and the land has birds, none at night, and the dawn chorus as the sun comes up. Never a loop. All from one recording of an
// English morning (web/sounds/CREDITS.md).
//
// The singer comes first, and so does the microphone:
// - On a speaker nothing plays while a mic is open for the game, from Start to the last note (`speaker` is the view's to say).
// - On headphones only in a rest, half a second clear of the notes either side, and it stops the moment a voice is heard. Only VOICELESS
//   clips: the pitch reader hears no voice in them at any loudness (tests/flight-birds.test.js), so even someone who said headphones and
//   has none can't be lifted by a bird. The others are heard as a note for a third of a second, so they wait for the sunrise.
// - Never in the kept take: that's the mic's, and these go only to the ears.
//
// `birdsFor` is pure: the same flight has the same birds at the same moments, sung, watched, shared or filmed. `aviary` plays them, on the
// audio clock. Settings' own switch for sounds silences them (prefs.sounds, the view's to ask).

import { heardTime } from '../engine/clock.js';
import { LIGHT, lightOf } from './flight-victory.js';
import { fartherOf } from './flight-world/wander.js';
import { dice, journeyFor, seedOf, worldFor, worldsOf } from './flight-world/worlds.js';

/** The clips, and how long each is in seconds. */
export const CLIPS = {
    trill: { file: '/sounds/bird-trill.mp3', seconds: 0.98 }, // a wren, the end of its song
    reply: { file: '/sounds/bird-reply.mp3', seconds: 1 }, // another wren's, with a bird under it
    chatter: { file: '/sounds/bird-chatter.mp3', seconds: 1.74 }, // three calls, and others answering
    far: { file: '/sounds/bird-far.mp3', seconds: 4.75 }, // a blackbird, fields away
    call: { file: '/sounds/bird-call.mp3', seconds: 1.25 }, // two notes, up
    wren: { file: '/sounds/bird-wren.mp3', seconds: 4.9 }, // the whole of its song, near
};
/** What may sound while a mic is open. */
export const VOICELESS = ['trill', 'reply'];

const DAYLIGHT = 0.6; // the hour (light.js: 0 the afternoon, 1 the night) by which they've gone to roost, as the sun goes down
const AFTER = 0.5; // seconds a rest is left alone once a note ends: a singer holds on
const BEFORE = 0.45; // and before the next, for the breath
const APART = 9; // seconds from one in the song to the next, at least
const MOST = 5; // in a song
const SOFT = 0.13; // in a rest: well under the chords
const GRASS = 0.17;
const WAITING = 10; // seconds on the grass: it leaves by itself before then
const MORNING = 0.42;
const BIRDLESS = new Set(['coast', 'islands', 'sails', 'lighthouse', 'canyon', 'lake']); // no hedge or tree for one of these to sing from

// The dawn, in seconds from the song's last note: one as the light comes, when the bells have gone; the blackbird as it's seen; then the rest.
const CHORUS = [
    { clip: 'call', at: LIGHT, level: 0.5, pan: -0.45 },
    { clip: 'far', at: LIGHT + 1.1, level: 0.75, pan: 0.4 },
    { clip: 'chatter', at: LIGHT + 3.9, level: 0.5, pan: -0.6 },
    { clip: 'wren', at: LIGHT + 5.1, level: 0.8, pan: 0.15 },
    { clip: 'call', at: LIGHT + 8.4, level: 0.35, pan: 0.65 },
];

/**
 * A flight's birds: `{ grass, song, dawn }`, each a list of `{ clip, at, level, pan }`. `grass` is seconds since the plane began to wait; `song` seconds in the song, one in the run-up as it's watched; `dawn` seconds from the last note.
 * `country` is the flight's own number (null: the song's), `quiet` a song that asks for a quiet sky, `alone` false beside a friend's voice, or in one line practiced; `filmed`, for a saved video, whose morning comes sooner.
 */
export function birdsFor(course, { country = null, quiet = false, alone = true, filmed = false } = {}) {
    const world = worldFor(course.song, country);
    const kind = worldsOf(country)[world];
    const own = country !== null && country !== undefined;
    const seed = own ? country : seedOf(course.song?.id);
    const roll = dice(seed ^ 0xb12d);
    const snow = kind.land === 'snow';
    const sea = kind.land === 'isle';
    const from = kind.from ?? 0;
    const legs = journeyFor(world, course, seed, own ? fartherOf(world, country) : null);
    const sings = (beat) => {
        const { place } = legs.findLast((leg) => leg.start <= beat) ?? legs[0];
        return !snow && !BIRDLESS.has(place) && from + ((1 - from) * beat) / course.beats < DAYLIGHT;
    };
    const one = (at, level) => ({ clip: VOICELESS[roll() < 0.5 ? 0 : 1], at, level: level * (0.8 + 0.4 * roll()), pan: (roll() < 0.5 ? -1 : 1) * (0.3 + 0.5 * roll()) });

    const grass = [];
    if (sings(0)) for (let at = 0.8 + 0.6 * roll(); at < WAITING; at += 3.5 + 2 * roll()) grass.push(one(at, GRASS));
    const song = [];
    if (alone && sings(0)) song.push({ ...one(-1.45, GRASS), clip: 'trill' }); // over before the first note
    let next = 0;
    // Beside a friend's voice a rest of one is often a note of the other's, so it's left to them.
    for (const [start, stop] of alone ? course.gaps : []) {
        const end = stop * course.secondsPerBeat - BEFORE;
        let at = Math.max(start * course.secondsPerBeat + (start > 0 ? AFTER : 0.2), next);
        while (song.length < MOST) {
            const fits = VOICELESS.filter((clip) => at + CLIPS[clip].seconds <= end);
            if (!fits.length || !sings(at / course.secondsPerBeat)) break;
            const bird = one(0, SOFT);
            const clip = fits.includes(bird.clip) ? bird.clip : fits[0];
            const room = Math.min(3, end - at - CLIPS[clip].seconds);
            song.push({ ...bird, clip, at: at + room * roll() });
            next = song.at(-1).at + APART + 5 * roll();
            at = next;
        }
    }
    // By the sea and after a quiet song, a few; over snow, one.
    const chorus = snow ? [{ ...CHORUS[2], clip: 'trill', at: LIGHT + 2.5 }] : sea ? CHORUS.slice(0, 2) : quiet ? [CHORUS[0], CHORUS[1], { ...CHORUS[3], level: 0.5 }] : CHORUS;
    const flip = roll() < 0.5 ? -1 : 1;
    const later = lightOf(course, own ? country : null, { filmed }) - LIGHT;
    const dawn = chorus.map((bird) => ({ ...bird, at: bird.at + later, level: bird.level * MORNING * (quiet ? 0.75 : 1), pan: bird.pan * flip }));
    return { grass, song, dawn };
}

/** Those of `song` that nobody sang through: `line` is the flight's own (flight-line.js), a reading a 60th of a second, 0 for none. */
export function unsung(song, line) {
    return song.filter(({ clip, at }) => {
        const [first, last] = [at - 0.1, at + CLIPS[clip].seconds].map((s) => Math.max(0, Math.round((s - line.from) * 60)));
        return line.heard.slice(first, last).filter(Boolean).length <= 3;
    });
}

let clips = null;
/** The clips, ready to play: a Map of AudioBuffers, any context's. Asked for once Start is pressed, waited for by nobody singing; one that doesn't come is left out. */
export function hatch(ctx) {
    clips ??= Promise.all(Object.entries(CLIPS).map(async ([name, { file }]) => {
        const answer = await fetch(file);
        if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
        return [name, await ctx.decodeAudioData(await answer.arrayBuffer())];
    })).then((all) => new Map(all)).catch((error) => {
        console.info('The birds did not come', error);
        clips = null; // asked again next time
        return new Map();
    });
    return clips;
}

const HUSH = 0.05; // seconds to fall silent: at once, with no click
const AHEAD = 0.7; // seconds before its moment that a bird is put on the clock: more than a headset's delay, so it's heard on its moment
const LATE = 0.1; // a bird this late is left out
const CALM = 0.2; // seconds since a voice was last heard before one may sing: with SOONEST and the reader's own delay, inside AFTER
const SOONEST = 0.1; // one due this soon is stopped with those that sound

/**
 * What they sing through: `sing(bird, at)` puts one on `ctx`'s clock; `follow(list, position, voiced)`, each frame, those of `list` that are
 * due, where `position` is what's heard now of the same count of seconds, and none while a voice is (`voiced`); `hush()` silences every one,
 * those to come too. `into` takes the sound in place of the speakers (a video): nothing is heard, so now is the context's own time.
 */
export function aviary(ctx, buffers, { into = null } = {}) {
    let singing = []; // { source, gain, start }
    const begun = new Set();
    let voice = -Infinity;
    const stop = (some) => {
        const now = ctx.currentTime;
        for (const { source, gain } of some) {
            gain.gain.setValueAtTime(gain.gain.value, now);
            gain.gain.linearRampToValueAtTime(0, now + HUSH);
            source.stop(now + HUSH);
        }
        singing = singing.filter((entry) => !some.includes(entry));
    };
    const sing = (bird, start) => {
        const buffer = buffers.get(bird.clip);
        if (!buffer) return;
        const source = new AudioBufferSourceNode(ctx, { buffer });
        const gain = new GainNode(ctx, { gain: bird.level });
        source.connect(gain).connect(new StereoPannerNode(ctx, { pan: bird.pan })).connect(into ?? ctx.destination);
        const entry = { source, gain, start };
        source.onended = () => (singing = singing.filter((other) => other !== entry));
        source.start(start);
        singing.push(entry);
    };
    return {
        sing,
        follow(list, position, voiced = false) {
            const now = ctx.currentTime;
            const zero = (into ? now : heardTime(ctx)) - position;
            for (const bird of list) {
                if (begun.has(bird) || position < bird.at - AHEAD) continue;
                begun.add(bird);
                if (zero + bird.at > now - LATE) sing(bird, Math.max(now, zero + bird.at));
            }
            if (voiced) voice = now;
            if (now - voice < CALM) stop(singing.filter(({ start }) => start < now + SOONEST));
        },
        hush: () => stop(singing),
    };
}

/** A flight's birds as it's heard again, away from the game (a video, a shared flight's page): `{ song, dawn, buffers }`; `line` the flight's, for the rests that were sung through. */
export async function birdsAgain(ctx, course, { line, ...flight }) {
    const { song, dawn } = birdsFor(course, flight);
    return { song: unsung(song, line), dawn, buffers: await hatch(ctx) };
}

/**
 * The game's own birds. `context()` its AudioContext, `allowed()` whether sounds are on (Settings), `speaker()` whether what plays reaches an
 * open mic. `plan` first, of the flight as birdsFor takes it; then, each frame, whichever it is: `waiting` on the grass, `flying`, `watching`.
 */
export function birdsong({ context, allowed, speaker }) {
    let birds = null;
    let nest = null;
    let since = null;
    const hush = () => nest?.hush();
    return {
        /** Asked for as soon as there's a sound to be had, and waited for by nobody. */
        async plan(course, { line = null, ...flight } = {}) {
            hush();
            nest = birds = since = null;
            if (!allowed()) return;
            const all = birdsFor(course, flight);
            const mine = (birds = { ...all, sung: all.song.filter(({ at }) => at >= 0), heard: line ? unsung(all.song, line) : all.song });
            const buffers = await hatch(context());
            if (birds === mine) nest = aviary(context(), buffers);
        },
        waiting(voiced) {
            if (!nest || speaker()) return;
            const now = heardTime(context());
            nest.follow(birds.grass, now - (since ??= now), voiced);
        },
        flying(position, voiced) {
            if (nest && !speaker()) nest.follow(birds.sung, position, voiced);
        },
        watching: (position) => nest?.follow(birds.heard, position),
        /** The song is over, and with it the listening: the sunrise, heard on a speaker too. */
        dawn() {
            if (!nest || !allowed()) return;
            const now = context().currentTime;
            birds.dawn.forEach((bird) => nest.sing(bird, now + bird.at));
        },
        /** Silence, at once: those to come too. */
        hush,
    };
}
