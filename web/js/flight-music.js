// The music of Fly the Song (docs/fly-replay-plan.md, "The music"): every song has an arrangement for piano and strings (flight-music-score.js), played on the app's
// own sampled instruments (js/instruments.js) under a flight that's heard again, sent or made a video of, in the singer's own time and tuning, and their voice as a good engineer
// would hand it back. The work is flight-music-play.js's, in a worker; this fetches the keys a song needs, asks for the music, and says what plays behind the singer.
//
// Where the instruments can't come (data saver, a 2G line, offline, a slow one), it's played on the game's own bells and strings (flight-bells.js): nothing
// is loaded for them, and nothing is said. Where even that fails, the singer is heard with the chords, as before.

import { chordsFor } from './flight-replay.js';
import { RUN_UP } from './flight-line.js';
import { arrange, lineOf, openingOf } from './flight-music-score.js';
import { ensemble } from './flight-beside.js';
import { harmonyFor, underFor } from './flight-harmony.js';
import { planeBehind, roundIn, wholeOf } from './flight-round.js';
import { flightData } from './flight-share.js';
import { keysOf } from './instruments.js';
import { guideKey, loadRecordedGuide } from './recorded-guides.js';

/** The way back: false, and a flight has the chords it had before 2026-12-23, its take as it was sung, and nothing is loaded for it. */
const PLAYS = true;
/** The music goes with the singer's own time when a flight is heard again. False: it keeps the song's. */
const FOLLOWS = true;
const TOUCH = 60; // how hard the keys were struck: one of a piano's layers, so a phone loads a third of it
const RATE = 32000; // all a sampled piano and strings have to say, for two thirds of the work and the memory
const RINGS = 3.5; // seconds after the last chord, for it to ring out under the bells
const LEAVES = 0.1; // of the run-up, before the first note
const PATIENCE = 8000; // ms for the keys to come, from when the flight is over: about as long as its fireworks
const ENOUGH = 45000; // ms for all of it: three times a long song on a slow phone. Past that its worker is gone (a phone short of memory ends one without a word), and the chords play
const READY = 2500; // ms a singer waits for it at most, their note just found; after that the chords play
const LONG = 200; // seconds: a song longer than this is more than a phone can make in that time
const UNDER = 6; // dB, a real singer under the same part of theirs: their own voice is the one that's heard, and hers what the chord hangs on
const FLAT = { piano: { 36: 12 } }; // cents: the lowest C was sampled that much under its neighbors (measured, 2026-12-23), and a song's last chord stands on it
/** Recorded keys that aren't played: their neighbors have their notes. Two of the piano's die away at once, so eight of its notes went "tock" among others that sing; two of the strings' are violas with almost no low sound of their own, and beside the cellos a chord goes thin on them. */
export const HOLLOW = { piano: [68, 76], strings: [48, 52] };

const thrifty = () => navigator.connection?.saveData === true || /(^|-)2g$/.test(String(navigator.connection?.effectiveType ?? ''));

// ---- Who plays: a worker, or this page where there's none

let hands = null;
let noWorker = false; // it couldn't start here: not asked for again
function handsOf() {
    hands ??= (!noWorker && workerHands()) || pageHands();
    return hands;
}
function workerHands() {
    let worker;
    try {
        worker = new Worker(new URL('./flight-music-worker.js', import.meta.url), { type: 'module' });
    } catch (error) {
        console.info('No worker for the music', error?.message ?? error);
        return null;
    }
    const asked = new Map();
    let ids = 0;
    const stop = (why) => {
        worker.terminate();
        for (const { reject } of asked.values()) reject(why);
        asked.clear();
    };
    worker.onmessage = ({ data }) => {
        const waits = asked.get(data.id);
        asked.delete(data.id);
        if (data.error) waits?.reject(new Error(data.error));
        else waits?.resolve(data.made);
    };
    worker.onerror = (event) => {
        event.preventDefault?.();
        noWorker = true;
        letGo(new Error(event.message || 'The music\'s worker stopped'));
    };
    return {
        keys: (keys) => worker.postMessage({ keys }, keys.keys.map((key) => key.samples.buffer)),
        make: (job) => new Promise((resolve, reject) => {
            asked.set(++ids, { resolve, reject });
            worker.postMessage({ id: ids, job });
        }),
        stop,
    };
}
function pageHands() {
    const playing = import('./flight-music-play.js').then(({ player }) => player());
    return { keys: async (keys) => (await playing).keys(keys), make: async (job) => (await playing).make(job), stop() {} };
}

const LEFT = new Error('The game was left');
const OFF = new Error('The music is off');
/** The game left: its instruments and its worker let go. */
export function letGo(why = LEFT) {
    hands?.stop(why);
    hands = null;
    given.clear();
}

// ---- The instruments' keys, each asked for once in a visit

const given = new Map(); // "strings 43" → whether it came
/** The keys `notes` are played on, fetched and handed over. False when some couldn't be had. */
async function keysFor(notes) {
    const came = await Promise.all(['piano', 'strings'].map(async (inst) => {
        const pitches = [...new Set(notes.filter((note) => note.inst === inst).map((note) => note.pitch))];
        if (!pitches.length) return true;
        const keys = await keysOf(inst, { touch: TOUCH, skip: HOLLOW[inst] });
        if (!keys?.length) return false;
        const wanted = keys.filter((key) => pitches.some((pitch) => pitch >= key.lo && pitch <= key.hi));
        return (await Promise.all(wanted.map(({ load, ...key }) => {
            const name = `${inst} ${key.root}`;
            if (!given.has(name)) {
                const coming = load().then((sound) => {
                    if (given.get(name) !== coming) return false; // the game was left meanwhile
                    handsOf().keys({ inst, keys: [{ ...key, ...sound, tune: key.tune + (FLAT[inst]?.[key.root] ?? 0) }] });
                    return true;
                });
                given.set(name, coming);
                coming.catch(() => given.get(name) === coming && given.delete(name)); // asked again another time
            }
            return given.get(name);
        }))).every(Boolean);
    }));
    return came.every(Boolean);
}

// ---- A flight's music

/**
 * The song arranged for this flight: its key, the octave and the part it's sung in, and as long an opening as the run-up has room for (or `count` beats of it). `joined`: a friend may sing another
 * part with it. Then, and where the flight has harmony of its own or may take it, the piano agrees with the parts as they're written (flight-music-score.js).
 */
function scoreOf(template, { course, octave }, { count = null, joined = false } = {}) {
    const room = Math.floor((RUN_UP - LEAVES) / course.secondsPerBeat + 1e-6);
    return arrange(template, { shift: course.shift, octave, part: course.line, alone: !joined && !course.forks.length, count: count ?? Math.min(openingOf(template), room) });
}
/** What's the same in every job: `flown`'s `score`, and its line, to be played by `real` instruments or the game's own. */
const jobOf = (template, flown, score, real) => ({
    notes: score.notes.map((note) => ({ ...note })), secondsPerBeat: flown.course.secondsPerBeat, from: -score.count, to: score.close + RINGS / flown.course.secondsPerBeat, rate: RATE, own: !real,
    chords: score.chords.map(({ beat, tones }) => ({ beat, tones })), sung: sungLine(template, flown), perBar: score.meter.perBar, pickup: score.meter.pickup,
});
const played = (music, closes = false) => music && { samples: music.samples[0], right: music.samples[1], sampleRate: music.sampleRate, at: music.at, sounds: music.sounds, under: true, ready: true, closes }; // `closes`: arranged to end with the line sung
const late = (ms) => new Promise((resolve) => setTimeout(() => resolve(false), ms)); // a timer for giving up on waiting, never audio

/** Asked for as they look for their note and as a flight sets off, so its music is ready soon after it lands. Nothing on a line that's paid for, or slow. */
export function tuneUp(template, flown) {
    if (!PLAYS || thrifty()) return;
    keysFor(scoreOf(template, flown).notes).catch((error) => console.info('The piano and strings are not here yet', error?.message ?? error));
}

/** The line as they sang it: a harmony ring they flew through is the harmony's note there. */
function sungLine(template, { course, octave, forks = '' }) {
    const taken = course.forks.filter((fork, i) => forks?.[i] === 'c');
    return lineOf(template, course.line).guide.notes.filter((note) => Number.isFinite(note.pitch)).map((note) => {
        const fork = taken.find(({ beat, length }) => note.beat >= beat - 0.01 && note.beat < beat + length - 0.01);
        return { beat: note.beat, length: note.length, midi: (fork ? fork.midi : note.pitch + course.shift) + octave, br: !!note.br };
    });
}

/**
 * A flight's sound, for hearing it again: `{ singer, music, cents }`, both as `soundtrack` takes them (flight-replay.js), `music` null for a song with none. `flown` is the view's:
 * `{ course, octave, line, forks, take }`. The take itself is never changed.
 */
export async function musicFor(template, flown, { joined = false } = {}) {
    const { take, line } = flown;
    const score = scoreOf(template, flown, { joined });
    await late(0); // the page let in: this and handing the take over are two long pieces on a phone, and its fireworks are up
    const real = !thrifty() && (await Promise.race([late(PATIENCE), keysFor(score.notes).catch((error) => {
        console.info('The piano and strings did not come; the game\'s own play', error?.message ?? error);
        return false;
    })]));
    const recording = { samples: take.samples, sampleRate: take.sampleRate, at: take.at ?? 0 };
    const { music, voice, cents, sits } = await handsOf().make({ ...jobOf(template, flown, score, real), recording, line: { from: line.from, heard: [...line.heard] }, follows: FOLLOWS });
    return {
        singer: voice ? { samples: voice, sampleRate: take.sampleRate, at: take.at ?? 0, ready: true } : take,
        music: played(music, true),
        cents,
        sits, // whether a real singer's harmony could go with it
    };
}

/** A real singer's harmony there is for this flight (flight-harmony.js), of the song's `voices` (flight-take.js, everyVoice): `{ partKey, recording }`; null when nobody sang one in its key, or it wouldn't sound better for it. */
export async function harmonyOf(template, flown, voices) {
    if (flown.friend || flown.course.beats * flown.course.secondsPerBeat > LONG) return null;
    const found = harmonyFor(template, flown.part, flown.course.shift, voices);
    return found && (await soundOf(flown))?.sits ? found : null;
}

/** Her recording of a part, decoded, its breaths softened: of the whole song, however much of it was flown (flight-round.js, onceThrough). */
function herOwn(song, flown, { partKey, recording }) {
    const template = wholeOf(song);
    const decoder = new OfflineAudioContext(1, 1, RATE);
    return loadRecordedGuide(recording, {
        key: guideKey(template.id, template.version, partKey, recording.id), sampleRate: RATE, decode: (bytes) => decoder.decodeAudioData(bytes),
        notes: template.parts.find(({ key }) => key === partKey)?.guide?.notes ?? null, secondsPerBeat: flown.course.secondsPerBeat,
    });
}
const herNotes = (template, flown, partKey) => (template.parts.find(({ key }) => key === partKey)?.guide?.notes ?? []).map(({ beat, length, pitch }) => ({ beat, length, pitch: pitch + flown.course.shift }));

/**
 * A real singer under a harmony they sang over themselves (flight-harmony.js, underFor), as `harmonyOf` answers: heard only where they listen to it here, never in what's shared. She goes with that
 * voice of theirs, line by line (flight-music-play.js, under); nothing of theirs is moved or changed. Null where nobody sang that part in their key; `voice` is null where theirs can't be followed.
 */
export function underOwn(template, flown, voices) {
    const { friend, take, course } = flown;
    const found = friend?.own && take && underFor(template, [...friend.stack.map((part) => part.flight.part), flown.part], course.shift, voices);
    if (!found) return null;
    const { secondsPerBeat, phrases } = course;
    const notes = herNotes(template, flown, found.partKey).filter(({ pitch }) => Number.isFinite(pitch));
    const lines = phrases.map(([a, b]) => notes.filter(({ beat }) => beat >= a - 0.01 && beat < b - 0.01)).filter((line) => line.length)
        .map((line) => [line[0].beat, line.at(-1).beat + line.at(-1).length, line[0].beat + line[0].length, line.at(-1).beat].map((beat) => beat * secondsPerBeat));
    const voice = (async () => {
        const [{ samples, sampleRate, offsetSeconds }, own] = await Promise.all([herOwn(template, flown, { partKey: found.of, recording: found.recording }), found.partKey === flown.part ? take : friend.voiceOf(found.partKey)]);
        const { her, why } = await handsOf().make({
            under: { samples, sampleRate, at: offsetSeconds + found.after * secondsPerBeat }, own: { samples: own.samples, sampleRate: own.sampleRate, at: own.at ?? 0 }, phrases: lines, by: UNDER,
        });
        if (!her) console.info('No singer goes under this one', why);
        return her && {
            samples: her.samples[0], sampleRate: her.sampleRate, at: her.at, as: own,
            sounds: [{ chords: [], notes: notes.map(({ pitch, beat, length }) => ({ pitch, from: beat * secondsPerBeat, to: (beat + length) * secondsPerBeat })) }],
        };
    })();
    voice.catch(() => null); // told of by whoever waits for it
    return { ...found, voice };
}

/** That harmony, loaded and made to go with the flight, as `soundtrack` takes it; the flier stays in front. Null when it can't. Asked for once a flight. */
export function harmonyBehind(template, flown) {
    const { partKey, recording } = flown.hers;
    flown.hers.voice ??= (async () => {
        const { samples, sampleRate, offsetSeconds } = await herOwn(template, flown, { partKey, recording });
        const { take, line } = flown;
        const about = jobOf(template, flown, scoreOf(template, flown), false);
        const { her, why } = await handsOf().make({
            ...about, notes: [], recording: { samples: take.samples, sampleRate: take.sampleRate, at: take.at ?? 0 }, line: { from: line.from, heard: [...line.heard] }, follows: FOLLOWS,
            her: { samples, sampleRate, at: offsetSeconds, notes: herNotes(template, flown, partKey) },
        });
        if (!her) console.info('Their harmony does not go with this flight', why);
        // The piano goes over to the chords her part was written on: on one voice's plain ones it would grind with her.
        return her && (await joinedMusic(template, flown)) ? played(her) : null;
    })();
    flown.hers.voice.catch(() => flown.hers && (flown.hers.voice = null)); // asked for again another time
    return flown.hers.voice;
}

/**
 * How this flight goes as a round (flight-round.js), its second plane with it: `{ part, after, ends, met }`, `met` as a friend's flight has its planes. Null where it can't be one, or
 * wouldn't sound better for it. Its voice is `roundBehind`'s, made when it's first asked for.
 */
export async function roundOf(template, flown) {
    const round = !flown.friend && roundIn(template, flown.part);
    if (!round || !flown.course || !(await soundOf(flown))?.singer?.ready) return null;
    const data = flightData(flown);
    const met = ensemble(template, data.shift, [data, planeBehind(template, data, round)]);
    return { ...round, met: { planes: 1, order: [0], lifts: met.lifts, setOut: () => met.setOut(met.lifts, 1) } };
}
/** Their own voice coming in again behind itself, as `soundtrack` takes it; null when it can't. Asked for once a flight. */
export function roundBehind(template, flown) {
    const { round } = flown;
    round.voice ??= (async () => {
        const { take, line } = flown;
        const { singer } = await soundOf(flown);
        const { her, why } = await handsOf().make({
            ...jobOf(template, flown, scoreOf(template, flown), false), notes: [], recording: { samples: take.samples, sampleRate: take.sampleRate, at: take.at ?? 0 },
            line: { from: line.from, heard: [...line.heard] }, follows: FOLLOWS, again: { samples: singer.samples, sampleRate: singer.sampleRate, at: singer.at ?? 0 }, round: { after: round.after, ends: round.ends },
        });
        if (!her) console.info('This flight does not go as a round', why);
        // The piano goes over to the one chord a round is written on: its second voice is on another line where the first comes home.
        return her && (await joinedMusic(template, flown)) ? played(her) : null;
    })();
    round.voice.catch(() => (round.voice = null)); // asked for again another time
    return round.voice;
}

/**
 * The music under a flight still to be sung, on headphones: on the song's own beats exactly, its opening as long as the count-in, all of it made before the flight begins. Null when it isn't
 * ready soon enough (a slow phone, a long song, a slow line), and the chords play as before.
 */
export async function musicUnder(template, flown) {
    const { course } = flown;
    if (!PLAYS || course.beats * course.secondsPerBeat > LONG) return null;
    const asked = performance.now();
    const score = scoreOf(template, flown, { count: course.countIn });
    const making = (async () => {
        const real = !thrifty() && (await Promise.race([late(READY / 2), keysFor(score.notes).catch(() => false)]));
        return played((await handsOf().make(jobOf(template, flown, score, real))).music, true);
    })();
    making.catch((error) => console.warn('The music under the flight could not be made', error));
    const music = await Promise.race([late(READY), making]).catch(() => null);
    if (!music) console.info(`The music was not ready in ${Math.round(performance.now() - asked)} ms; the chords play`);
    return music || null;
}

/** `flown`'s sound made now, while its fireworks are out, and kept with it: gone when the flight is. */
export function hearLater(template, flown, sampleRate) {
    if (flown.friend) return; // their sound has its chords
    const worked = !noWorker;
    const gone = setTimeout(() => letGo(new Error('The music took too long')), ENOUGH); // a timer for giving up, never audio
    flown.heard = (PLAYS ? musicFor(template, flown) : Promise.reject(OFF)).catch((error) => {
        if (worked && noWorker) return musicFor(template, flown); // here on the page, then
        throw error;
    }).finally(() => clearTimeout(gone)).catch(async (error) => {
        if (error === LEFT) return null;
        if (error !== OFF) console.warn('The music could not be made; the chords play', error);
        const chords = await Promise.resolve(chordsFor(template, flown.course, sampleRate));
        return { singer: flown.take, music: chords && { samples: chords, sampleRate, under: true }, cents: 0 };
    });
    flown.heard.catch((failed) => console.warn('Nor could the chords', failed));
}

const soundOf = (flown) => flown.heard?.catch(() => null) ?? null;

/**
 * What plays behind the singer, as `soundtrack`, its `behind` and `flightMix` take it: 'music', with a real singer's harmony while `flown.harmony` (the piano then on the chords her part
 * was written on) or their own voice again while `flown.inRound`, or 'choir', the AI choir's voices in its place. A flight sung with others has theirs, and what was under them, with a real singer
 * under their own (`underOwn`) while `flown.harmony`.
 */
export async function behind(flown, which = flown.choir ? 'choir' : 'music', ctx = null) {
    if (flown.friend) return [...(await flown.friend.voices(ctx)), ...(flown.harmony && flown.friend.own ? [await flown.hers?.voice].filter(Boolean) : [])];
    if (which === 'choir' && flown.choir) return flown.choir.voices;
    const hers = await (flown.inRound ? flown.round?.voice : flown.harmony ? flown.hers?.voice : null);
    const music = ((hers && (await flown.joined)) || (await soundOf(flown)))?.music;
    return [music, hers].filter(Boolean);
}

/** The music on the chords the parts were written on, for a flight whose piano played one voice's plain ones: with its singer, as `soundOf`. That very sound when they're the same; null when it can't be made. */
async function joinedMusic(template, flown) {
    const heard = await soundOf(flown);
    if (!PLAYS || !flown.take || !heard?.music?.ready) return heard;
    const [alone, joined] = [false, true].map((one) => JSON.stringify(scoreOf(template, flown, { joined: one }).chords));
    if (alone === joined) return heard;
    flown.joined ??= Promise.race([late(PATIENCE * 2), musicFor(template, flown, { joined: true })]).catch((error) => {
        console.warn('The music on the written chords could not be made', error);
        return null;
    });
    const made = await flown.joined;
    if (!made?.music) flown.joined = null; // tried again the next time it's asked for
    return made?.music ? made : null;
}

/**
 * `voicesOf`, for a flight that's shared: the link asks a friend to sing another part over it, so where the piano played one voice's plain chords it's played again on the ones the parts
 * were written on. As it was heard, if that can't be made.
 */
export async function voicesToJoin(template, flown, ctx = null) {
    const heard = await voicesOf(flown, undefined, ctx);
    if (flown.friend || flown.choir || flown.harmony || flown.inRound) return heard; // with her behind them it's on those chords already, and a round's are its own
    const made = await joinedMusic(template, flown);
    return made?.music ? [made.singer, made.music] : heard;
}

/** How far a flight's bells go toward its singer's own tuning, in cents: none beside a choir, which keeps the song's. */
export const centsOf = async (flown) => (flown.choir ? 0 : (await soundOf(flown))?.cents ?? 0);

/** All that's heard of a flight, watched or shared: the singer, and what's behind them. */
export async function voicesOf(flown, which = undefined, ctx = null) {
    return [(await soundOf(flown))?.singer ?? flown.take, ...(await behind(flown, which, ctx))];
}
