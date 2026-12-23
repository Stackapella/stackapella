// A shared flight's page (/h/<id> with a flight; server/resources/views/public/flight.blade.php, docs/fly-replay-plan.md, step 2): the
// singer's voice in the page's own <audio>, and their plane flown to it as they flew it. The rules and the scene are the game's, loaded
// once the page is idle (on Play with Save-Data), and joining a song already playing if they come late. Without them (no WebGL, a
// picture the phone took away, a slow line) it's the voice, the words and the painting; without this script, the browser's own player.
// The land's birds sing beside the voice, in a long rest and at the sunrise: from here, since the file is also sung with.
// Every word comes from the page.

import { fly, LEAD, unpackLine } from '../flight-line.js';
import { wordsCard, wordsRoom } from '../flight-words.js';
import { courseFlown, flight, result } from '../kite-game.js';
import { comes, endCard, goes, settles, STIRS } from '../flight-cards.js';
import { lifted, washed } from '../flight-wash.js';
import { asKept, follow } from './flight-follow.js';

const END_SECONDS = 18; // the fireworks, and the sun up with all that may come with it (moments.js, 'dawn'), before the drawing stops

const SLOW = 1800; // ms of making the picture again before a word is said about it: most never take that long

const root = document.querySelector('[data-flight]');
if (root) setUp(root);

function setUp(root) {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const audio = find('audio');
    const canvas = find('sky');
    const painting = root.querySelector('picture'); // under the live one, and in its place when there's none
    const underneath = (on) => painting && (painting.style.opacity = on ? '' : 0);
    const [cover, controls, words, note, end] = ['cover', 'controls', 'words', 'note', 'end'].map(find);
    const data = JSON.parse(find('flown').textContent);
    const course = courseFlown(data.song, { shift: data.shift, harmony: data.fork ?? false, line: data.part, octave: data.octave, rules: data.v ?? null, open: data.open ?? null }, data.rings);
    const line = unpackLine(data);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = (el, on) => (el.style.display = on ? el.dataset.shown : 'none');
    /** A card comes and goes as in the game (flight-cards.js); one asked back while it leaves stays. */
    const wanted = new Map();
    function card(el, on, come = comes) {
        const was = wanted.get(el) ?? el.style.display !== 'none';
        wanted.set(el, on);
        if (was === on) return;
        if (on) {
            show(el, true);
            come(el);
        } else goes(el, () => wanted.get(el) || show(el, false));
    }
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // for the picture, never audio
    const lyrics = wordsCard(words, course, { still, tall: () => root.clientHeight });

    const clock = follow();
    let state = null;
    let flown = null;
    let scene = null;
    let brushes = null;
    let counter = null; // flight-count.js, which comes with them
    let uncount = () => {};
    let making = null; // what stops the picture being made
    let lost = false; // the phone took the picture away: the painting stays
    let phase = 'ready'; // then 'opening', 'playing', 'paused' or 'done'
    let raf = 0;
    let last = 0;
    let endedAt = null;
    let air = null; // the birds' own AudioContext, made in a tap
    let birds = null; // { nest, song, dawn }
    let calls = 0; // the newest call's are the ones that sing
    let stirs = false; // the plane is on the grass as the song begins, and lifts its nose first
    // Never seen: a screen reader is told how it went at once, on a button that brings the end card (a click in the page does), and never waits for the sky.
    const told = Object.assign(document.createElement('button'), { type: 'button', className: 'sr-only', textContent: find('stars').textContent });
    const ending = endCard({
        waited: () => phase === 'done' && !wanted.get(end),
        show() {
            uncount();
            told.remove();
            card(end, true, settles);
            end.querySelector('[data-again]').focus({ preventScroll: true });
        },
    });

    /** The birds of the land it was flown over (flight-birds.js), in time for the first long rest: nobody waits for them. */
    async function callBirds() {
        birds?.nest.hush();
        birds = null;
        const call = ++calls;
        if (navigator.connection?.saveData) return;
        try {
            air ??= new AudioContext();
            const woken = air.resume();
            const [{ aviary, birdsAgain }, { farewellFor }] = await Promise.all([import('../flight-birds.js'), import('../flight-world/wonders/farewell.js'), woken]);
            const { song, dawn, buffers } = await birdsAgain(air, course, { line, country: data.land, quiet: farewellFor(course.song) === 'stars' });
            if (call === calls) birds = { nest: aviary(air, buffers), song, dawn };
        } catch (error) {
            console.info('The birds did not come', error); // the voice is what was asked for
        }
    }

    const restart = () => {
        state = flight(course, { octave: data.octave });
        flown = fly(state, course, line);
        clock.forget();
        endedAt = null;
    };
    const position = () => clock.at(performance.now() / 1000, audio.currentTime) - data.beatZeroSeconds;
    const flyTo = (seconds) => {
        flown.until(seconds + LEAD);
        asKept(state, data);
        state.events.length = 0;
    };

    /** The country it was flown over, made a slice at a time behind the painting. A song already playing is joined. */
    async function paint() {
        making?.abort();
        const stop = (making = new AbortController());
        if (scene) lifted(canvas, () => scene.render());
        scene?.dispose();
        scene = null;
        canvas.style.transition = 'none'; // the copy fades, and leaves the paper
        canvas.style.opacity = 0;
        try {
            if (!brushes) [brushes, counter] = await Promise.all([import('../kite-watercolor.js'), import('../flight-count.js'), import('../flight-world/index.js'), import('three')]);
            stop.signal.throwIfAborted();
            const phone = Math.min(innerWidth, innerHeight) < 700;
            const options = { phone, touch: phone || matchMedia('(pointer: coarse)').matches, still, sunrise: true, flight: data.land, way: null, room: () => ({ left: 0, top: 64, words: wordsRoom(root.clientHeight) }) };
            const made = await brushes.watercolorSceneSoon(canvas, course, options, { signal: stop.signal });
            if (stop.signal.aborted || lost) return made.dispose();
            scene = made;
            if (['playing', 'paused'].includes(phase)) {
                flyTo(position());
                scene.join(state);
                scene.update(state, Math.min(position() / course.secondsPerBeat, course.beats + 1), 0);
            } else if (phase === 'done') {
                // The voice had flown it alone: straight to its fireworks.
                scene.join(state);
                scene.finish(state);
                endedAt = performance.now();
                draw();
            } else scene.rest(0, {});
            scene.render();
            // On bare paper it washes in, as the game's own start; over the painting, or with less motion asked for, it fades in.
            const bare = phase === 'opening' || (phase === 'ready' && !painting);
            const washes = bare && !still && !document.hidden && scene.layFrom();
            canvas.style.transition = '';
            canvas.style.opacity = 1;
            root.dataset.drawn = '';
            // Play may be pressed meanwhile: it dries as they fly. Watched again, the flight waits till the plane is seen on its grass.
            const there = washes ? washed(made, () => scene === made, phase === 'opening' ? 1500 : undefined) : wait(still ? 0 : 700);
            if (phase === 'opening') await there;
        } catch (error) {
            if (error?.name === 'AbortError' || stop.signal.aborted) return;
            underneath(true);
            console.warn('The plane could not be drawn', error); // heard all the same, over the painting
        }
    }

    const say = (beat) => (phase === 'playing' || phase === 'paused' ? lyrics.show(beat) : lyrics.hide());

    function frame(time) {
        raf = requestAnimationFrame(frame);
        const gap = (time - last) / 1000;
        const dt = Math.min(0.1, gap);
        last = time;
        if (phase === 'playing') {
            const at = position();
            const lead = data.beatZeroSeconds;
            if (scene && stirs && at < Math.min(STIRS, lead / 3) - lead) { // off the grass as in the game, never in one frame
                scene.rest(dt, { voiced: true });
                return scene.render();
            }
            flyTo(at);
            birds?.nest.follow(birds.song, at);
            const beat = at / course.secondsPerBeat;
            say(beat);
            if (gap > 1) scene?.join(state); // back from another tab: the plane is where the song is
            scene?.update(state, Math.min(beat, course.beats + 1), dt);
            if (state.done) finish(time);
        } else if (phase === 'done') {
            scene?.update(state, course.beats + 1, dt);
            if (!scene || time - endedAt > (END_SECONDS + (scene.waits ?? 0)) * 1000) cancelAnimationFrame(raf);
        }
        scene?.render();
    }
    const draw = () => {
        last = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
    };

    /** The song's end: its fireworks, and the ways on. The sound's own last second plays out. */
    function finish(time) {
        phase = 'done';
        root.dataset.flight = phase;
        endedAt = time;
        flown.until(Infinity);
        asKept(state, data);
        scene?.finish(state);
        if (scene && birds && !document.hidden) birds.dawn.forEach((bird) => birds.nest.sing(bird, air.currentTime + bird.at));
        say(0);
        card(controls, false);
        if (!scene) return ending.now(); // no picture, no fireworks to see first
        ending.afterWin(countRings());
        if (wanted.get(end)) return;
        end.before(told);
        told.focus({ preventScroll: true });
    }

    /** The rings caught, counted as they go up, where the end card will stand (flight-count.js). Answers what's left of that, if any were. */
    function countRings() {
        const caught = result(state).stars;
        const { says } = find('stars').dataset;
        if (still || !caught || !says) return null;
        const since = () => scene?.since() ?? null;
        const host = Object.assign(document.createElement('div'), { className: 'fs-end' });
        host.setAttribute('aria-hidden', 'true');
        Object.assign(host.style, { display: 'flex', pointerEvents: 'none' });
        end.before(host);
        const off = counter.showCount(host, { said: (n) => says.replace('#', n), caught, since });
        uncount = () => {
            uncount = () => {};
            off(() => host.remove());
        };
        return () => counter.countLeft(caught, since());
    }

    /** The whole picture stops it and sets it going again, as in any video. */
    const toggle = () => (audio.paused ? audio.play().catch(failed) : audio.pause());
    function playing(on) {
        show(find('held'), !on && phase === 'playing' && !audio.ended);
        canvas.style.cursor = on ? 'pointer' : '';
        const button = find('toggle');
        button.setAttribute('aria-label', on ? button.dataset.saysPause : button.dataset.saysPlay);
        show(button.querySelector('[data-icon-play]'), !on);
        show(button.querySelector('[data-icon-pause]'), on);
    }
    const failed = (error) => {
        if (error?.name === 'AbortError') return; // paused before it had begun
        if (error) console.warn('The voice could not play', error);
        phase = 'ready';
        root.dataset.flight = phase;
        cancelAnimationFrame(raf);
        say(0);
        card(controls, false);
        card(cover, true);
        note.textContent = note.dataset.failed;
        card(note, error?.name !== 'NotAllowedError'); // the browser wants another tap: the button is there
    };
    /** Always from a tap: the element's sound begins inside it. */
    function start() {
        restart();
        uncount();
        told.remove();
        [cover, end, note].forEach((el) => card(el, false));
        card(controls, true);
        stirs = !!scene;
        phase = 'playing';
        root.dataset.flight = phase;
        if (audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) audio.load(); // it couldn't be fetched as the page came (a weak line): asked for again
        audio.currentTime = 0;
        audio.play().catch(failed);
        callBirds();
        find('toggle').focus({ preventScroll: true });
        draw();
    }
    async function again() {
        phase = 'opening'; // the scene only goes one way: the same country, made again
        root.dataset.flight = phase;
        cancelAnimationFrame(raf);
        say(0);
        restart();
        birds?.nest.hush();
        audio.pause();
        [end, controls].forEach((el) => card(el, false));
        if (!lost && brushes) {
            const slow = setTimeout(() => {
                note.textContent = note.dataset.painting;
                card(note, true);
            }, SLOW);
            underneath(false); // from paper, as every flight begins
            await paint();
            clearTimeout(slow);
        }
        if (phase === 'opening') start();
    }

    // The script is here: the sky and its button take over from the browser's own player.
    audio.controls = false;
    show(audio, false);
    show(find('play'), true);
    playing(false);
    restart();
    find('play').addEventListener('click', () => {
        start();
        if (!brushes && !making) paint();
    });
    root.addEventListener('click', (event) => {
        if (!['playing', 'paused'].includes(phase)) return ending.now(); // a tap on the picture; the one that ends in a new flight has no card to bring
        if (!event.target.closest('button, a')) toggle();
    });
    document.addEventListener('keydown', (event) => (event.target === document.body || root.contains(event.target)) && ending.keyed(event));
    root.querySelectorAll('[data-again]').forEach((button) => button.addEventListener('click', again));
    find('toggle').addEventListener('click', toggle);
    audio.addEventListener('error', () => failed(audio.error));
    // A voice that can't be fetched is told to its <source> alone, and play() then waits for ever: said here, once it's been asked for.
    audio.querySelector('source')?.addEventListener('error', () => phase === 'playing' && failed(new Error('The voice could not be fetched')));
    audio.addEventListener('play', () => {
        playing(true);
        if (phase !== 'paused') return;
        phase = 'playing';
        root.dataset.flight = phase;
        clock.forget();
        draw();
    });
    audio.addEventListener('pause', () => {
        playing(false);
        if (phase !== 'playing' || audio.ended) return;
        phase = 'paused';
        root.dataset.flight = phase;
        birds?.nest.hush();
        cancelAnimationFrame(raf);
    });
    document.addEventListener('visibilitychange', () => document.hidden && birds?.nest.hush());
    // A file that ends before the rules do: the fireworks all the same.
    audio.addEventListener('ended', () => {
        if (phase === 'playing') finish(performance.now());
    });
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        lost = true;
        making?.abort();
        scene?.dispose();
        scene = null;
        underneath(true);
        canvas.style.opacity = 0;
    });
    new ResizeObserver(() => {
        scene?.resize();
        if (phase !== 'playing') scene?.render();
    }).observe(canvas);

    if (!navigator.connection?.saveData) (window.requestIdleCallback ?? ((run) => setTimeout(run, 400)))(() => making || paint(), { timeout: 3000 }); // for the picture, never audio
    root.dataset.flight = phase;
}
