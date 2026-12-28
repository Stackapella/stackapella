// A flight as a video file (docs/fly-replay-plan.md, step 3): flown once more on a canvas of its own, tall, with the words coming in along the staff, the song's name
// and ours drawn over it, and recorded with its sound by the browser's MediaRecorder. All on this device: nothing is sent, and nothing is
// heard while it's made. It takes as long as the song. Only MP4, the one file every app takes, and only where the browser has shown it can
// (filmWorks): some say so and never finish.
// The one that's offered first is short (`shortOf`): the last line, the rings going up, the landing and our card. The whole song is the other.

import { mp4Mark } from './ai-mark.js';
import { planesFor } from './flight-beside.js';
import { aviary } from './flight-birds.js';
import { filmPaper, PLACE, SHEET_GOES } from './flight-film-paper.js';
import { CLEAR_OF_BUTTONS } from './flight-frame.js';
import { landedIn } from './flight-key.js';
import { fly, LEAD, movesIn, RUN_UP } from './flight-line.js';
import { fadesFrom, soundtrack } from './flight-replay.js';
import { soundsOf } from './flight-moment-sounds.js';
import { bellsFor, FILMED, LIGHT, lightOf, playVictory, victoryOf } from './flight-victory.js';
import { flightFacesSoon, INK, paperOn, titleOn, UI } from './flight-paper.js';
import { flightWords, measuring } from './flight-words.js';
import { bestOf } from './flight-world/wonders/moments.js';
import { worldFor } from './flight-world/worlds.js';
import { everyNote, flight, lastBeat, result } from './kite-game.js';
import { local } from './storage.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const GOING = 1.6; // seconds in which the birds go out at the end
/** From the last note until the plane comes home into the picture, and until it's down and at rest, in seconds: 0.264 and 0.824 of the nine of dawn (`homeward`, flight-world/index.js), where nothing keeps the morning waiting (`lightOf`). A test flies it home by them. */
export const [HOME, DOWN] = [0.264, 0.824].map((dawn) => LIGHT + 9 * dawn);
const BREATH = 1; // and a second of quiet, the sun up
const LINGER = 1.5; // and on something that came with the sunrise, after its best
const STILL_SECONDS = 0.6; // the first picture held while the encoder wakes: it drops what moves then. It's also the cover phones and chat apps show
const WASH_SECONDS = 0.7; // for a rare moment held there to wash into the song's first picture
const SETTLE_SECONDS = 7; // flown at a frame's own pace before a moment's picture is taken: the camera, the tail and the light come to where they'd be
// Our name, on every frame: at the left, where the plane and its rings come least, in the staff's first free gap under what the apps lay along a
// video's top (a name, tabs, a search, a menu), never over the clef, a sign or a line; and inside what a chat cuts a tall picture to.
const NAME = { left: 40, top: 252, row: 46, air: 8 };
const TITLE_SECONDS = 2.6; // the song's name, from the start: gone as the first ring comes near
/**
 * The short one, in seconds. `into`: from the sound's first voice to the line's first word. `leaves`: after the last note, when the great fireworks have opened and are falling; then the picture
 * washes to the plane on its way down, `landing` before it's there, and `card`: down, with our card. The rings and the sky keep the game's own time; the night after them is what's left out.
 */
const SHORT = { into: 0.3, leaves: 6.3, landing: 1.3, card: 1.4, title: 1.7 };
const SHORT_LASTS = { least: 12, most: 18, whole: 21 }; // a last line is kept whole up to `whole`: one cut in the middle of its words is worse than a little longer
const CARD_COMES = 0.45; // seconds our card takes to come: whole, and still, well before the last picture
const EVEN = { least: 20, stood: 0.7, soon: 4 }; // pictures a second, and seconds one may stand: under that a short one isn't offered here. Known after `soon` when it's far under
const SLOW = 'stackapella.flightShort'; // { browser, at, times }: this device couldn't make one well, kept on it only. Once may be a busy moment, twice in a row is the device
const WHERE = 'stackapella.com/fly-the-song'; // under the game's name, on a short one's last card
const CARD_AT = 1400; // px down, its middle: under the plane at rest and its house, and over what an app writes along the foot
const FOOT = 560; // kept under the lowest note, so the plane, its ring and its words are over what TikTok and Reels lay along the foot
/** Chrome gives a piece of an MP4 only at a picture whole in itself, and by itself makes one every 100: a phone that paints under 20 a second gave nothing for more than QUIET_SECONDS, and its good video was thrown away. */
export const BITS = { videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 160_000, videoKeyFrameIntervalDuration: 1000 };
/** A short one is for sending: under 15 MB however long its line is, as some chat apps refuse or crush a file over 16. As many bits a second as fit in that (`seconds` long, and the little an encoder goes over), never more than a whole song's. */
const SENT = { bytes: 14_300_000, over: 0.8 };
export const bitsFor = (seconds) => ({ ...BITS, videoBitsPerSecond: Math.min(BITS.videoBitsPerSecond, Math.floor((8 * SENT.bytes) / (seconds + SENT.over)) - BITS.audioBitsPerSecond) });
export const QUIET_SECONDS = 5; // a recorder that has given nothing for this long has stopped
const READY_SECONDS = 30; // for the country to be painted and the sound to be there
const TRIAL = { record: [0.6, 1.6], answer: 4 }; // seconds: a second, longer go when the first came out empty, as it does now and then behind a heavy picture
const TRIED = 'stackapella.flightFilm'; // what this browser's trial said, on this device only
const DAY = 24 * 60 * 60 * 1000;
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4'];

/**
 * How far down our name goes, px of the video: the first gap from its usual place down that holds a slip `tall` px, in what the staff has at the left
 * (`taken`, flight-notes.js). With none in the top third it may lie over a line's end, never over the clef or a sign.
 */
export function nameAt(taken, tall) {
    const gap = (bands) => [...bands].sort((a, b) => a.from - b.from).reduce((top, { from, to }) => (from < top + tall + NAME.air && to > top - NAME.air ? to + NAME.air : top), NAME.top);
    const clear = gap(taken);
    return Math.round(clear < HEIGHT / 3 ? clear : Math.min(clear, gap(taken.filter(({ line }) => !line))));
}

const filmType = () => TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
/** How long a flight's video is, in seconds: also how long it takes to make. */
export const filmSeconds = (course, country = null) => STILL_SECONDS + RUN_UP + course.beats * course.secondsPerBeat + endOf(course, country);

/** Seconds from the last note to the video's end: the plane home and a breath after it; longer only for something that comes with the sunrise and is at its best later. */
function endOf(course, country) {
    const dawn = bestOf(worldFor(course.song, country), course, country)?.seconds;
    const light = lightOf(course, country, { filmed: true });
    return Math.max(DOWN + light - LIGHT + BREATH, dawn ? light + dawn + LINGER : 0);
}

/**
 * The short video of a flight, `{ from, leaves, lands, end, seconds }`: where in the song it starts, in seconds; when after the last note the picture washes to the landing, and to where in the
 * ending's own time; its end, from the last note; and how long it is. It starts at the song's last line: with the one before it when that's too short, at a breath in it when it's too long.
 */
export function shortOf(course, country = null) {
    const spb = course.secondsPerBeat;
    const end = SHORT.leaves + SHORT.landing + SHORT.card;
    const lasts = (beat) => STILL_SECONDS + SHORT.into + (course.beats - beat) * spb + end;
    const fits = (beat) => lasts(beat) >= SHORT_LASTS.least && lasts(beat) <= SHORT_LASTS.most;
    const notes = everyNote(course.notes);
    const lines = course.phrases.map(([from]) => from).filter((from, i, all) => notes.some(({ beat }) => beat >= from - 0.01 && beat < (all[i + 1] ?? Infinity)));
    let start = lines.findLast((beat) => lasts(beat) >= SHORT_LASTS.least) ?? lines[0] ?? 0;
    if (!fits(start)) {
        const breath = course.gaps.map(([, to]) => to).find((beat) => beat > start && fits(beat));
        if (breath !== undefined) start = breath;
        else if (lasts(start) > SHORT_LASTS.whole) start = afterHeld(notes, (beat) => beat > start && fits(beat)) ?? start;
    }
    return { from: Math.max(-RUN_UP, start * spb - SHORT.into), leaves: SHORT.leaves, lands: DOWN + lightOf(course, country, { filmed: true }) - LIGHT - SHORT.landing, end, seconds: lasts(start) };
}
/** The word that follows the longest held note, of those that `can` be started on: the nearest to a breath there is. */
function afterHeld(notes, can) {
    let [best, held] = [null, 0];
    notes.forEach(({ beat, lyric }, i) => {
        const before = notes[i - 1];
        if (!before || !lyric || /-$/.test(before.lyric ?? '-') || !can(beat) || before.length <= held) return;
        [best, held] = [beat, before.length];
    });
    return best;
}
const tooSlow = () => Object.assign(new Error('This device is too slow for the short video'), { name: 'TooSlow' });
/** How often in a row this browser has made one badly, today. */
function slowTimes() {
    try {
        const slow = JSON.parse(local.get(SLOW) ?? 'null');
        return slow?.browser === navigator.userAgent && Date.now() - slow.at < DAY ? slow.times ?? 0 : 0;
    } catch {
        return 0; // not ours: tried
    }
}
/** Whether a short one may be tried here: not on a device that made two badly, for a day. */
export const shortWorks = () => slowTimes() < 2;

/** Whether this browser says it can make one. */
const canFilm = () => typeof MediaRecorder === 'function' && typeof HTMLCanvasElement.prototype.captureStream === 'function' && !!filmType();

let trying = null;
/**
 * Whether this browser has shown it can make one: the first time, a moment of a plain, silent picture is recorded, from a tap (its sound needs
 * one). Kept on this device: a yes for this version of the browser, a no for a day. No answer in time
 * is a no for now: the device may just have been busy, so it's asked again the next time, and a second one is a no for the day.
 */
export function filmWorks() {
    if (!canFilm()) return Promise.resolve(false);
    const kept = (() => {
        try {
            return JSON.parse(local.get(TRIED));
        } catch {
            return null; // not ours: tried again
        }
    })();
    if (kept?.browser === navigator.userAgent && (kept.works || (!kept.late && Date.now() - kept.at < DAY))) return Promise.resolve(kept.works);
    const wasLate = kept?.browser === navigator.userAgent && kept.late === true;
    trying ??= tryOne().then((answer) => {
        trying = null;
        const works = answer === true;
        const late = answer === null && !wasLate;
        // A page put away draws nothing: it says nothing of the browser.
        if (works || !document.hidden) local.set(TRIED, JSON.stringify({ browser: navigator.userAgent, works, at: Date.now(), ...(late ? { late } : {}) }));
        return works;
    });
    return trying;
}

/** True or false, or null when there was no answer in time, or an empty one twice. */
async function tryOne() {
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT }); // the size it will be asked for
    const g = canvas.getContext('2d', { alpha: false });
    const ctx = new AudioContext(); // here, inside the tap
    let film = null;
    let recorder = null;
    let over = false;
    const record = async () => {
        await ctx.resume();
        const out = ctx.createMediaStreamDestination();
        const hush = new ConstantSourceNode(ctx, { offset: 0 });
        hush.connect(out);
        hush.start();
        film = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]);
        const paint = (time) => {
            if (over) return;
            g.fillStyle = `hsl(${time % 360} 40% 50%)`;
            g.fillRect(0, 0, WIDTH, HEIGHT);
            requestAnimationFrame(paint);
        };
        requestAnimationFrame(paint);
        for (const seconds of TRIAL.record) {
            if (over) break;
            if ((await recorded(seconds)) > 0) return true;
        }
        return null; // nothing in it, and no error: too busy to say
    };
    /** The bytes that came of so many seconds. */
    const recorded = async (seconds) => {
        const one = (recorder = new MediaRecorder(film, { mimeType: filmType(), ...BITS }));
        let bytes = 0;
        one.ondataavailable = ({ data }) => (bytes += data.size);
        const stopped = new Promise((resolve, reject) => {
            one.onstop = resolve;
            one.onerror = ({ error }) => reject(error ?? new Error('The recording failed'));
        });
        one.start(200);
        await Promise.race([stopped, new Promise((resolve) => setTimeout(resolve, seconds * 1000))]);
        if (one.state !== 'inactive') one.stop();
        await stopped;
        return bytes;
    };
    const late = new Promise((resolve) => setTimeout(() => resolve(null), TRIAL.answer * 1000));
    try {
        return await Promise.race([record(), late]);
    } catch (error) {
        console.info('This browser does not make videos', error);
        return false;
    } finally {
        over = true;
        if (recorder && recorder.state !== 'inactive') recorder.stop();
        film?.getTracks().forEach((track) => track.stop());
        ctx.close().catch((error) => console.info('The trial\'s sound did not close', error));
    }
}

let lastOver = Promise.resolve(); // once the last one's picture and sound are let go: two pictures at once are more than some phones have room for

/**
 * Makes one, from a tap. `course`, `octave`, `line` and `country` are the flight's, `voices` what's heard (flight-replay.js; or a promise
 * of it), `title` the
 * song, `birds` the land's (flight-birds.js, birdsAgain; a promise of them, or null), `cents` how far the bells go toward the singer's tuning (or a promise of it), `game` the line under it at the start, `credit(n)` at the end (its rings, counted as they go up; null for one with none), `won` its stars, `beside` the planes flown with it (flight-beside.js; `{ planes, setOut }`, or a promise of them), `label` what must be said all through ("AI choir"), `mark` what the file says of it (ai-mark.js). Answers `canvas`, to be shown
 * while it's made, from when `seen` resolves: its first picture is on it (before that it's black); `done`, the file, or an AbortError after `stop()`, or an error once the recorder has given nothing for QUIET_SECONDS, so nobody waits on
 * one that has stopped. `short`: the last line and the landing (`shortOf`), from its own place in the song; one that can't be made well here ends in a `TooSlow` error, twice in a row, and it isn't tried again that day (`shortWorks`). `over`: all it held is let go, however it ended. `onProgress` hears 0 to 1. With the page hidden it waits.
 */
export function filmFlight({ course, octave, line, country, voices, title, game, credit, won = 0, label = '', mark = null, words = true, quiet = false, birds = null, cents = 0, beside: flownWith = null, short = false, onProgress = () => {} }) {
    const cut = short ? shortOf(course, country) : null;
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
    const g = canvas.getContext('2d', { alpha: false });
    const stop = new AbortController();
    const ctx = new AudioContext({ latencyHint: 'playback' }); // here, inside the tap
    const sky = document.createElement('canvas');
    const lets = []; // what's let go at the end, however it ends
    let painted;
    const seen = new Promise((resolve) => (painted = resolve));
    const stopped = new Promise((resolve, reject) => stop.signal.addEventListener('abort', () => reject(stop.signal.reason), { once: true }));
    stopped.catch((error) => console.info('The video was stopped', error?.message));
    let given = performance.now(); // when the recorder, or before it the painting, last got anywhere
    let patience = READY_SECONDS;
    const watch = setInterval(() => {
        // Begun by itself, not in the tap, its sound may have to wait for the next one (an iPhone): that's no fault of the recorder's.
        if (cut && !recording && ctx.state !== 'running') given = performance.now();
        if (!document.hidden && performance.now() - given > patience * 1000) stop.abort(new Error('The recorder gave nothing'));
    }, 500);
    lets.push(() => clearInterval(watch));
    let recording = false;
    const wake = () => ctx.state === 'suspended' && !document.hidden && ctx.resume();
    addEventListener('pointerup', wake, true);
    lets.push(() => removeEventListener('pointerup', wake, true));
    const before = lastOver;
    /** What's waited for from outside: a video stopped meanwhile lets all of its own go at once. */
    const come = (promise) => Promise.race([promise, stopped]);

    async function make() {
        const type = filmType();
        const woken = ctx.resume();
        lets.push(() => ctx.close());
        const [brushes] = await come(Promise.all([import('./kite-watercolor.js'), import('./flight-world/index.js'), import('three'), document.fonts?.load(`700 38px ${UI}`), flightFacesSoon()]));
        const beside = await come(flownWith);
        await come(before);
        // On the page, out of sight, so it has a size: the file's own on a computer, two thirds of it on a phone.
        const touch = matchMedia('(pointer: coarse)').matches;
        const ratio = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2);
        const wide = (touch ? 720 : WIDTH) / ratio;
        sky.setAttribute('aria-hidden', 'true');
        Object.assign(sky.style, { position: 'fixed', left: '-10000px', top: '0', width: `${wide}px`, height: `${(wide * HEIGHT) / WIDTH}px`, pointerEvents: 'none' });
        document.body.append(sky);
        lets.push(() => {
            brushes.putAway(sky);
            sky.remove();
        });
        const lost = new Promise((resolve, reject) => sky.addEventListener('webglcontextlost', () => reject(new Error('The picture was lost'))));
        lost.catch(() => stop.abort(new Error('The picture was lost')));
        const paint = () => brushes.watercolorSceneSoon(sky, course, { phone: touch, touch, still: false, sunrise: true, filmed: true, afar: true, flight: country, friends: planesFor(beside?.planes ?? 0, beside?.order), room: () => ({ left: 0, right: wide * CLEAR_OF_BUTTONS, top: 40, foot: (FOOT * wide) / WIDTH }) }, { signal: stop.signal });
        const cover = cut ? null : (await momentAt({ paint, sky, course, octave, line, country, beside, signal: stop.signal })) ?? (await paintedCover({ course, octave, line, title, game, width: WIDTH, height: HEIGHT, signal: stop.signal }));
        given = performance.now(); // the country is painted once more for the song
        const scene = await paint();
        lets.push(() => scene.dispose());
        const heard = await come(voices);
        const flock = await come(birds);
        const tuned = await come(cents);
        await come(woken);
        stop.signal.throwIfAborted();

        const out = ctx.createMediaStreamDestination();
        const all = new GainNode(ctx); // a short one comes up under its first picture, and goes out with its last
        all.connect(out);
        const sound = soundtrack(ctx, heard, { into: all, fades: fadesFrom(course) });
        const landed = landedIn(course, movesIn(course, line, octave)); // its bells are in the key it came to
        const { end: moment } = soundsOf(landed, country);
        const end = cut?.end ?? endOf(course, country);
        const bells = bellsFor(ctx, landed, { quiet, moment, until: end });
        const air = new GainNode(ctx); // the birds', to go out with the picture
        air.connect(all);
        const nest = flock && aviary(ctx, flock.buffers, { into: air });
        const state = flight(course, { octave });
        const flown = fly(state, course, line);
        const others = beside?.setOut() ?? null;
        flown.hears(heard[0]);
        scene.rest(0, {});
        if (cut) await flyTo(stepper({ scene, course, state, flown, others, signal: stop.signal }), cut.from, course.secondsPerBeat);
        scene.render();
        const scale = WIDTH / wide;
        const sung = words && flightWords(course, { wide: measuring(), dpr: scale });
        const view = { width: wide, height: HEIGHT / scale, ...scene.framed() };
        sung?.ready(view); // all of them painted before the first frame
        /** The words at `beat`, as in the game, and never the count: nobody is about to sing. */
        const say = sung && ((beat) => {
            g.save();
            g.scale(scale, scale);
            sung.paint(g, sung.look(beat, view, { counts: false }));
            g.restore();
        });
        const draw = painter({ g, sky, cover, title, titleFor: cut ? SHORT.title : TITLE_SECONDS, game, credit, won, opened: scene.opened, label, say, taken: scene.framed().taken().map(({ from, to, line }) => ({ from: (from * WIDTH) / wide, to: (to * WIDTH) / wide, line })) });
        const first = { beat: (cut?.from ?? -RUN_UP) / course.secondsPerBeat, since: 0 };
        draw(first);
        painted();

        const film = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]);
        lets.push(() => film.getTracks().forEach((track) => track.stop()));
        const recorder = new MediaRecorder(film, { mimeType: type, ...(cut ? bitsFor(cut.seconds) : BITS) });
        const pieces = [];
        recorder.ondataavailable = ({ data }) => {
            if (!data.size) return;
            pieces.push(data);
            given = performance.now();
        };
        const filed = new Promise((resolve, reject) => {
            recorder.onstop = resolve;
            recorder.onerror = ({ error }) => reject(error ?? new Error('The recording failed'));
        });
        filed.catch((error) => stop.abort(error));
        lets.push(() => recorder.state !== 'inactive' && recorder.stop());

        const total = cut?.seconds ?? filmSeconds(course, country);
        let hush = null;
        let ended = 0; // seconds since the last note
        let last = performance.now();
        const hidden = () => {
            given = performance.now();
            if (document.hidden) {
                if (recorder.state === 'recording') recorder.pause();
                ctx.suspend(); // the sound's clock, and the picture's with it
            } else if (recorder.state === 'paused') {
                ctx.resume();
                recorder.resume();
                last = performance.now();
            }
        };
        document.addEventListener('visibilitychange', hidden);
        lets.push(() => document.removeEventListener('visibilitychange', hidden));
        let still = 0; // seconds of the first picture so far
        const even = { seconds: 0, drawn: 0, stood: 0, last: null }; // how evenly a short one is drawn
        const wash = { from: null, there: null }; // the picture a short one leaves, and when the landing is there under it
        recorder.start(1000);
        recording = true;
        given = performance.now();
        patience = QUIET_SECONDS;
        if (cut) {
            // Heard from the first picture: what's sung just before the line comes up under it.
            all.gain.setValueAtTime(0, ctx.currentTime);
            all.gain.linearRampToValueAtTime(1, ctx.currentTime + STILL_SECONDS);
            sound.play(cut.from - STILL_SECONDS);
        }
        const flownAll = new Promise((resolve) => {
            const frame = (time) => {
                if (stop.signal.aborted || ended > end) return;
                requestAnimationFrame(frame);
                const dt = Math.min(0.1, (time - last) / 1000);
                last = time;
                if (recorder.state === 'paused') return void (even.last = null);
                if (cut ? sound.position() < cut.from : still < STILL_SECONDS) {
                    still += dt;
                    if (!cut && still >= STILL_SECONDS) sound.play(-RUN_UP);
                    return draw(first);
                }
                if (cut && !evenly(even, time)) return stop.abort(tooSlow());
                const at = sound.position();
                const beat = at / course.secondsPerBeat;
                if (!hush) {
                    flown.until(at + LEAD);
                    others?.until(at + LEAD);
                    state.events.length = 0;
                    bells.more();
                    nest?.follow(flock.song, at);
                    scene.update(state, Math.min(beat, lastBeat(course, state)), dt, others?.seen());
                    if (state.done) {
                        const score = victoryOf(landed, state, { placed: scene.finish(state), quiet, still: false, moment, until: end, light: cut ? cut.leaves - 0.5 : lightOf(course, country, { filmed: true }) });
                        hush = score.length ? playVictory(ctx, score, ctx.currentTime + 0.02, bells, { into: all, cents: tuned, rising: FILMED }) : () => {};
                        // The dawn's birds, those with time to be heard; whoever is still singing at the end fades with it.
                        const over = ctx.currentTime + end;
                        air.gain.setValueAtTime(1, over - GOING);
                        air.gain.linearRampToValueAtTime(0, over - 0.2);
                        if (!cut) for (const bird of flock?.dawn ?? []) if (bird.at < end - 2 * GOING) nest.sing(bird, ctx.currentTime + bird.at);
                        if (cut) {
                            all.gain.setValueAtTime(1, over - 0.8);
                            all.gain.linearRampToValueAtTime(0, over);
                        }
                    }
                } else {
                    ended += dt;
                    if (cut && ended >= cut.leaves) toLanding();
                    else scene.update(state, course.beats + 1, dt, others?.seen());
                    if (ended > end) return resolve();
                }
                scene.render();
                draw({ beat, since: at - (cut?.from ?? -RUN_UP), ended, rings: hush && { caught: result(state).stars, since: scene.since() }, ...(cut && ended ? closing() : {}) });
                onProgress(Math.min(1, hush ? (total - end + ended) / total : (STILL_SECONDS + at - (cut?.from ?? -RUN_UP)) / total));
            };
            /** From the falling sparks to the plane on its way down: flown there in long strides, a few in each frame, under the picture it left. */
            function toLanding() {
                if (!wash.from) {
                    wash.from = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
                    wash.from.getContext('2d', { alpha: false }).drawImage(canvas, 0, 0);
                }
                const due = cut.lands + ended - cut.leaves;
                const turn = performance.now();
                do scene.update(state, course.beats + 1, Math.max(0, Math.min(0.1, due - scene.since())), others?.seen());
                while (due - scene.since() > 0.001 && performance.now() - turn < 14);
                if (due - scene.since() <= 0.001) wash.there ??= ended;
            }
            const closing = () => ({
                left: wash.from && { picture: wash.from, much: wash.there === null ? 1 : Math.max(0, 1 - (ended - wash.there) / WASH_SECONDS) },
                card: Math.min(1, Math.max(0, (ended - cut.leaves - SHORT.landing) / CARD_COMES)),
            });
            requestAnimationFrame(frame);
        });
        await Promise.race([flownAll, stopped]);
        if (cut && !evenly(even)) throw tooSlow();
        recorder.stop();
        await Promise.race([filed, stopped]);
        return new Blob([...pieces, ...(mark ? [mp4Mark(mark)] : [])], { type: 'video/mp4' });
    }

    const made = make().finally(() => {
        for (const letGo of lets.reverse()) {
            try {
                letGo();
            } catch (error) {
                console.warn('Something of the video was not let go', error);
            }
        }
    });
    // Said by the making itself, whichever of the two hears of it first.
    const slow = (error) => error?.name === 'TooSlow' && local.set(SLOW, JSON.stringify({ browser: navigator.userAgent, at: Date.now(), times: slowTimes() + 1 }));
    const over = made.then(() => cut && local.remove(SLOW), slow).then(() => {}); // `done` says what came of it
    lastOver = over;
    return { canvas, seen, done: Promise.race([made, stopped]), over, stop: () => stop.abort() };
}

/** Flies a scene with nothing drawn or heard, a step at a time, and lets the page have its turns: `step(beat, dt)`. */
function stepper({ scene, course, state, flown, others, signal }) {
    const spb = course.secondsPerBeat;
    let turn = performance.now();
    return async (beat, dt) => {
        flown.until(beat * spb + LEAD);
        others?.until(beat * spb + LEAD);
        state.events.length = 0;
        scene.update(state, Math.min(beat, lastBeat(course, state)), dt, others?.seen());
        if (performance.now() - turn < 12) return;
        await new Promise((resolve) => setTimeout(resolve, 0)); // a timer for drawing, never audio
        signal.throwIfAborted();
        turn = performance.now();
    };
}
/** From the grass to `to` seconds in the song: in long strides, till what moves has to be where it would be. */
async function flyTo(step, to, spb) {
    for (let at = -RUN_UP; at < to; ) {
        const dt = Math.min(to - at, to - at > SETTLE_SECONDS ? 0.1 : 1 / 30);
        at += dt;
        await step(at / spb, dt);
    }
}
/** Whether a short one has been drawn evenly so far, `time` one more picture (ms); with none, at its end: a film that stumbles isn't one to send. */
export function evenly(even, time = null) {
    if (time !== null) {
        const since = even.last === null ? 0 : (time - even.last) / 1000; // null: the first, or the page was away
        even.last = time;
        even.drawn += since > 0;
        even.seconds += since;
        even.stood = Math.max(even.stood, since);
    }
    const least = time === null ? EVEN.least : even.seconds < EVEN.soon ? 0 : EVEN.least * 0.75;
    return even.stood <= EVEN.stood && even.drawn >= least * even.seconds;
}

/**
 * A flight's rare moment at its best (moments.js, bestOf), as a canvas the video's size: its scene flown silently to there and let go. Null when the flight had
 * none, or when it can't be had: the video is never lost for its cover.
 */
export async function momentAt({ paint, sky, course, octave, line, country, beside = null, signal }) {
    const best = bestOf(worldFor(course.song, country), course, country);
    if (!best) return null;
    let scene = null;
    try {
        scene = await paint();
        const state = flight(course, { octave });
        const flown = fly(state, course, line);
        const others = beside?.setOut() ?? null;
        const spb = course.secondsPerBeat;
        const step = stepper({ scene, course, state, flown, others, signal });
        scene.rest(0, {});
        const to = best.beat * spb;
        await flyTo(step, to, spb);
        if (best.seconds) {
            // At the sunrise: past the last ring, through the fireworks, and as long after first light as it takes.
            for (let at = to; !state.done && at < to + 6; at += 1 / 30) await step(at / spb, 1 / 30);
            scene.finish(state);
            for (let at = 0; at < lightOf(course, country, { filmed: true }) + best.seconds; at += 1 / 30) await step(course.beats + 1, 1 / 30);
        }
        scene.render();
        const picture = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
        picture.getContext('2d', { alpha: false }).drawImage(sky, 0, 0, WIDTH, HEIGHT);
        return picture;
    } catch (error) {
        signal.throwIfAborted();
        console.info('The video opens as it always did, without its moment', error?.message ?? error);
        return null;
    } finally {
        scene?.dispose();
    }
}

/** The song's own watercolor as the first picture (js/flight-cover.js, only sent for here), or null: the video is never lost for it. */
async function paintedCover(flown) {
    try {
        return await (await import('./flight-cover.js')).songCover(flown);
    } catch (error) {
        flown.signal.throwIfAborted();
        console.info('The video opens as it always did', error?.message ?? error);
        return null;
    }
}

/** What's drawn on each frame: the sky, filling it (at the very start `cover`, if there is one, washing into it), then the words (`say`), the song's name and ours. */
function painter({ g, sky, cover = null, title, titleFor = TITLE_SECONDS, game, credit, won, opened, label, say, taken = [] }) {
    const cards = new Map(); // the title's, by the line under it: written once, then only laid down
    const ours = ['Stackapella', label].filter(Boolean); // a line each: side by side they'd reach the rings
    const slip = 66 + NAME.row * (ours.length - 1); // how tall
    const top = nameAt(taken, slip);
    /** The song's name on its card, dark on cream, and one line under it in the sung word's red, from `top` down (docs/design-rules.md: titles on paper). */
    const titled = (line, top, alpha) => {
        if (!cards.has(line)) {
            const card = Object.assign(document.createElement('canvas'), { width: WIDTH, height: 900 });
            titleOn(card.getContext('2d'), { title, line, x: WIDTH / 2, top: 40, width: WIDTH - 60 });
            cards.set(line, card);
        }
        g.globalAlpha = alpha;
        g.drawImage(cards.get(line), 0, top - 40);
        g.globalAlpha = 1;
    };
    let paper = null; // the end's (flight-film-paper.js)
    let ourCard = null; // a short one's last picture: the game, and where it is
    const closed = (much) => {
        ourCard ??= (() => {
            const card = Object.assign(document.createElement('canvas'), { width: WIDTH, height: 700 });
            const height = titleOn(card.getContext('2d'), { title: game, line: WHERE, x: WIDTH / 2, top: 40, width: WIDTH - 60 });
            return { card, height };
        })();
        const eased = much * much * (3 - 2 * much);
        g.globalAlpha = eased;
        g.drawImage(ourCard.card, 0, CARD_AT - ourCard.height / 2 - 40 + 26 * (1 - eased));
        g.globalAlpha = 1;
    };
    return ({ beat, since, ended = 0, rings = null, left = null, card = 0 }) => {
        g.drawImage(sky, 0, 0, WIDTH, HEIGHT);
        if (cover && since < WASH_SECONDS) {
            g.globalAlpha = 1 - since / WASH_SECONDS;
            g.drawImage(cover, 0, 0, WIDTH, HEIGHT);
            g.globalAlpha = 1;
        }
        // A moment on the cover has the picture to itself: the name and the words come as it washes away.
        const said = cover ? Math.min(1, since / WASH_SECONDS) : 1;
        if (say && !ended && (said === 1 || since > WASH_SECONDS / 2)) say(beat); // under the title while that is up
        if (said && since < titleFor) titled(game, top + slip + 34, Math.min(said, titleFor - since));
        // Under the fireworks and the tune in the stars; gone long before the plane comes home, so the end of the night is seen whole.
        if (rings && rings.since < SHEET_GOES) {
            paper ??= filmPaper({ said: credit, caught: rings.caught, won, title, width: PLACE.tall.width });
            paper.placed(g, { seconds: rings.since, opened, sees: { width: WIDTH, height: HEIGHT } });
        }
        if (left?.much > 0) {
            g.globalAlpha = left.much;
            g.drawImage(left.picture, 0, 0);
            g.globalAlpha = 1;
        }
        if (card > 0) closed(card);
        // Ours, and what must be said all through, on a slip of the same paper.
        Object.assign(g, { font: `700 38px ${UI}`, textAlign: 'center', textBaseline: 'middle' });
        const w = Math.max(...ours.map((line) => g.measureText(line).width)) + 56;
        const x = NAME.left + w / 2;
        paperOn(g, { x, y: top, w, h: slip, radius: 26, seed: 5 });
        g.fillStyle = INK;
        ours.forEach((line, i) => g.fillText(line, x, top + 35 + NAME.row * i));
    };
}
