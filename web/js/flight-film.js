// A flight as a video file (docs/fly-replay-plan.md, step 3): flown once more on a canvas of its own, tall, with the words, the song's name
// and ours drawn over it, and recorded with its sound by the browser's MediaRecorder. All on this device: nothing is sent, and nothing is
// heard while it's made. It takes as long as the song. Only MP4, the one file every app takes, and only where the browser has shown it can
// (filmWorks): some say so and never finish.

import { mp4Mark } from './ai-mark.js';
import { fly, LEAD, RUN_UP } from './flight-line.js';
import { soundtrack } from './flight-replay.js';
import { bellsFor, playVictory, victoryOf } from './flight-victory.js';
import { flight, wordsAt } from './kite-game.js';
import { local } from './storage.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const FACE = "'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, sans-serif"; // i18n-ignore: the face
const PAPER = 'rgba(247, 240, 225, 0.95)';
const INK = '#3b2c2a';
const NOW = '#b4472e';
const END_SECONDS = 9; // the fireworks, and the bells
const STILL_SECONDS = 0.6; // the first picture held while the encoder wakes: it drops what moves then
const TITLE_SECONDS = 2.6; // the song's name, from the start: gone as the first ring comes near
const WORDS_AT = 1400; // the words' middle: over what TikTok and Reels lay along the foot
const BITS = { videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 160_000 };
const QUIET_SECONDS = 5; // a recorder that has given nothing for this long has stopped
const READY_SECONDS = 30; // for the country to be painted and the sound to be there
const TRIAL = { record: 0.6, answer: 3 }; // seconds
const TRIED = 'stackapella.flightFilm'; // what this browser's trial said, on this device only
const DAY = 24 * 60 * 60 * 1000;
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4'];

const filmType = () => TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
/** How long a flight's video is, in seconds: also how long it takes to make. */
export const filmSeconds = (course) => STILL_SECONDS + RUN_UP + course.beats * course.secondsPerBeat + END_SECONDS;

/** Whether this browser says it can make one. */
const canFilm = () => typeof MediaRecorder === 'function' && typeof HTMLCanvasElement.prototype.captureStream === 'function' && !!filmType();

let trying = null;
/**
 * Whether this browser has shown it can make one: the first time, a moment of a plain, silent picture is recorded, from a tap (its sound needs
 * one). Kept on this device: a yes for this version of the browser, a no for a day. No answer in time is a no.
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
    if (kept?.browser === navigator.userAgent && (kept.works || Date.now() - kept.at < DAY)) return Promise.resolve(kept.works);
    trying ??= tryOne().then((works) => {
        trying = null;
        if (works || !document.hidden) local.set(TRIED, JSON.stringify({ browser: navigator.userAgent, works, at: Date.now() })); // a page put away draws nothing: it says nothing of the browser
        return works;
    });
    return trying;
}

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
        recorder = new MediaRecorder(film, { mimeType: filmType(), ...BITS });
        let bytes = 0;
        recorder.ondataavailable = ({ data }) => (bytes += data.size);
        const stopped = new Promise((resolve, reject) => {
            recorder.onstop = resolve;
            recorder.onerror = ({ error }) => reject(error ?? new Error('The recording failed'));
        });
        const paint = (time) => {
            if (over) return;
            g.fillStyle = `hsl(${time % 360} 40% 50%)`;
            g.fillRect(0, 0, WIDTH, HEIGHT);
            requestAnimationFrame(paint);
        };
        requestAnimationFrame(paint);
        recorder.start(200);
        await new Promise((resolve) => setTimeout(resolve, TRIAL.record * 1000));
        recorder.stop();
        await stopped;
        return bytes > 0;
    };
    const late = new Promise((resolve) => setTimeout(() => resolve(false), TRIAL.answer * 1000));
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

/** `words` ([{ text, now }]) broken into lines no wider than `width`, by `measure(text)`. */
export function linesOf(words, width, measure) {
    const lines = [];
    let room = 0;
    for (const word of words) {
        const wide = measure(word.text);
        if (!lines.length || room + wide > width) {
            lines.push([]);
            room = 0;
        }
        lines.at(-1).push({ ...word, wide });
        room += wide + measure(' ');
    }
    return lines;
}

/**
 * Makes one, from a tap. `course`, `octave`, `line` and `country` are the flight's, `voices` what's heard (flight-replay.js; or a promise
 * of it), `title` the
 * song, `game` the line under it at the start, `credit` at the end (its rings), `label` what must be said all through ("AI choir"), `mark` what the file says of it (ai-mark.js). Answers `canvas`, to be shown
 * while it's made; `done`, the file, or an AbortError after `stop()`, or an error once the recorder has given nothing for QUIET_SECONDS, so nobody waits on
 * one that has stopped. `onProgress` hears 0 to 1. With the page hidden it waits.
 */
export function filmFlight({ course, octave, line, country, voices, title, game, credit, label = '', mark = null, words = true, quiet = false, onProgress = () => {} }) {
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
    const g = canvas.getContext('2d', { alpha: false });
    const stop = new AbortController();
    const ctx = new AudioContext({ latencyHint: 'playback' }); // here, inside the tap
    const sky = document.createElement('canvas');
    const lets = []; // what's let go at the end, however it ends
    const stopped = new Promise((resolve, reject) => stop.signal.addEventListener('abort', () => reject(stop.signal.reason), { once: true }));
    stopped.catch((error) => console.info('The video was stopped', error?.message));
    let given = performance.now(); // when the recorder, or before it the painting, last got anywhere
    let patience = READY_SECONDS;
    const watch = setInterval(() => {
        if (!document.hidden && performance.now() - given > patience * 1000) stop.abort(new Error('The recorder gave nothing'));
    }, 500);
    lets.push(() => clearInterval(watch));

    async function make() {
        const type = filmType();
        const woken = ctx.resume();
        lets.push(() => ctx.close());
        const [brushes] = await Promise.all([import('./kite-watercolor.js'), import('./flight-world/index.js'), import('three'), document.fonts?.load(`700 56px ${FACE}`)]);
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
        const scene = await brushes.watercolorSceneSoon(sky, course, { phone: touch, touch, still: false, sunrise: true, flight: country, room: () => ({ left: 0, top: 40 }) }, { signal: stop.signal });
        lets.push(() => scene.dispose());
        const heard = await voices;
        await woken;
        stop.signal.throwIfAborted();

        const out = ctx.createMediaStreamDestination();
        const sound = soundtrack(ctx, heard, { into: out });
        const bells = bellsFor(ctx, course, { quiet });
        const state = flight(course, { octave });
        const flown = fly(state, course, line);
        scene.rest(0, {});
        scene.render();
        const draw = painter({ g, sky, course, title, game, credit, label, words });
        draw({ beat: -RUN_UP / course.secondsPerBeat, since: 0 });

        const film = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]);
        lets.push(() => film.getTracks().forEach((track) => track.stop()));
        const recorder = new MediaRecorder(film, { mimeType: type, ...BITS });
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

        const total = filmSeconds(course);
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
        recorder.start(1000);
        given = performance.now();
        patience = QUIET_SECONDS;
        const flownAll = new Promise((resolve) => {
            const frame = (time) => {
                if (stop.signal.aborted || ended > END_SECONDS) return;
                requestAnimationFrame(frame);
                const dt = Math.min(0.1, (time - last) / 1000);
                last = time;
                if (recorder.state === 'paused') return;
                if (still < STILL_SECONDS) {
                    still += dt;
                    if (still >= STILL_SECONDS) sound.play(-RUN_UP);
                    return draw({ beat: -RUN_UP / course.secondsPerBeat, since: 0 });
                }
                const at = sound.position();
                const beat = at / course.secondsPerBeat;
                if (!hush) {
                    flown.until(at + LEAD);
                    state.events.length = 0;
                    bells.more();
                    scene.update(state, Math.min(beat, course.beats + 1), dt);
                    if (state.done) {
                        const score = victoryOf(course, state, { placed: scene.finish(state), quiet, still: false });
                        hush = score.length ? playVictory(ctx, score, ctx.currentTime + 0.02, bells, { into: out }) : () => {};
                    }
                } else {
                    ended += dt;
                    scene.update(state, course.beats + 1, dt);
                    if (ended > END_SECONDS) return resolve();
                }
                scene.render();
                draw({ beat, since: at + RUN_UP, ended });
                onProgress(Math.min(1, hush ? (total - END_SECONDS + ended) / total : (STILL_SECONDS + at + RUN_UP) / total));
            };
            requestAnimationFrame(frame);
        });
        await Promise.race([flownAll, stopped]);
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
    return { canvas, done: Promise.race([made, stopped]), stop: () => stop.abort() };
}

/** What's drawn on each frame: the sky, filling it, then the words on the game's paper, the song's name and ours. */
function painter({ g, sky, course, title, game, credit, label, words }) {
    const font = (weight, size) => (g.font = `${weight} ${size}px ${FACE}`);
    const measure = (text) => g.measureText(text).width;
    /** The game's paper card, its middle at `x`, `y`. */
    const paper = (width, height, y, radius) => {
        Object.assign(g, { fillStyle: PAPER, shadowColor: 'rgba(60, 40, 50, 0.28)', shadowBlur: 30 });
        g.beginPath();
        g.roundRect((WIDTH - width) / 2, y - height / 2, width, height, radius);
        g.fill();
        g.shadowBlur = 0;
    };
    const say = (text, y, color) => {
        g.fillStyle = color;
        g.fillText(text, WIDTH / 2, y);
    };
    /** The song's name on its card, dark on cream, and one small line under it in the sung word's red, from `top` down (docs/design-rules.md: titles on paper). */
    const titled = (line, top, alpha) => {
        g.globalAlpha = alpha;
        g.textAlign = 'center';
        font(600, 50);
        const under = measure(line);
        font(700, 92);
        const lines = linesOf(title.split(/\s+/).map((text) => ({ text })), WIDTH - 260, measure).map((words) => words.map(({ text }) => text).join(' '));
        const height = lines.length * 104 + 138;
        paper(Math.min(WIDTH - 60, Math.max(under, ...lines.map(measure)) + 120), height, top + height / 2, 40);
        lines.forEach((text, i) => say(text, top + 92 + i * 104, INK));
        font(600, 50);
        say(line, top + height - 60, NOW);
        g.globalAlpha = 1;
    };
    return ({ beat, since, ended = 0 }) => {
        g.drawImage(sky, 0, 0, WIDTH, HEIGHT);
        g.textBaseline = 'middle';
        if (since < TITLE_SECONDS) titled(game, 215, Math.min(1, TITLE_SECONDS - since));
        const said = words && !ended ? wordsAt(course, beat) : [];
        if (said.length) {
            font(600, 60);
            const lines = linesOf(said, WIDTH - 260, measure);
            const space = measure(' ');
            const widths = lines.map((line) => line.reduce((sum, { wide }) => sum + wide, 0) + space * (line.length - 1));
            const height = lines.length * 76 + 48;
            paper(Math.max(...widths) + 90, height, WORDS_AT, 36);
            g.textAlign = 'left';
            lines.forEach((line, i) => {
                let x = (WIDTH - widths[i]) / 2;
                for (const { text, now, wide } of line) {
                    g.fillStyle = now ? NOW : INK;
                    g.fillText(text, x, WORDS_AT - height / 2 + 24 + 76 * (i + 0.5));
                    x += wide + space;
                }
            });
        }
        if (ended > 1.5) titled(credit, 1240, Math.min(1, (ended - 1.5) * 1.5));
        // Ours, and what must be said all through, on a slip of the same paper.
        font(700, 38);
        const ours = ['Stackapella', label].filter(Boolean).join(' · ');
        g.textAlign = 'center';
        paper(measure(ours) + 56, 66, 150, 33);
        say(ours, 152, INK);
    };
}
