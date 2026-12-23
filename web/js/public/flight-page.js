// A shared flight's page (/h/<id> with a flight; server/resources/views/public/flight.blade.php, docs/fly-replay-plan.md, step 2): the
// singer's voice in the page's own <audio>, and their plane flown to it as they flew it. The rules and the scene are the game's, loaded
// once the page is idle (on Play with Save-Data), and joining a song already playing if they come late. Without them (no WebGL, a
// picture the phone took away, a slow line) it's the voice, the words and the painting; without this script, the browser's own player.
// The land's birds sing beside the voice, in a long rest and at the sunrise: from here, since the file is also sung with.
// Every word comes from the page.

import { fly, LEAD, unpackLine } from '../flight-line.js';
import { wordsCard, wordsRoom } from '../flight-words.js';
import { courseFlown, flight } from '../kite-game.js';
import { washed } from '../flight-wash.js';
import { asKept, follow } from './flight-follow.js';

const END_SECONDS = 18; // the fireworks, and the sun up with all that may come with it (moments.js, 'dawn'), before the drawing stops

const root = document.querySelector('[data-flight]');
if (root) setUp(root);

function setUp(root) {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const audio = find('audio');
    const canvas = find('sky');
    const [cover, controls, words, note, end] = ['cover', 'controls', 'words', 'note', 'end'].map(find);
    const data = JSON.parse(find('flown').textContent);
    const course = courseFlown(data.song, { shift: data.shift, harmony: data.fork ?? false, line: data.part, octave: data.octave, open: data.open ?? null }, data.rings);
    const line = unpackLine(data);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = (el, on) => (el.style.display = on ? el.dataset.shown : 'none');
    const lyrics = wordsCard(words, course, { still, tall: () => root.clientHeight });

    const clock = follow();
    let state = null;
    let flown = null;
    let scene = null;
    let brushes = null;
    let making = null; // what stops the picture being made
    let lost = false; // the phone took the picture away: the painting stays
    let phase = 'ready'; // then 'opening', 'playing', 'paused' or 'done'
    let raf = 0;
    let last = 0;
    let endedAt = null;
    let air = null; // the birds' own AudioContext, made in a tap
    let birds = null; // { nest, song, dawn }
    let calls = 0; // the newest call's are the ones that sing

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
        scene?.dispose();
        scene = null;
        canvas.style.opacity = 0;
        try {
            brushes ??= (await Promise.all([import('../kite-watercolor.js'), import('../flight-world/index.js'), import('three')]))[0];
            stop.signal.throwIfAborted();
            const phone = Math.min(innerWidth, innerHeight) < 700;
            const options = { phone, touch: phone || matchMedia('(pointer: coarse)').matches, still, sunrise: true, flight: data.land, room: () => ({ left: 0, top: 64, words: wordsRoom(root.clientHeight) }) };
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
            // On the bare page it washes in, as the game's own start; over a painting, or with less motion asked for, it fades in.
            const washes = phase === 'ready' && !still && !document.hidden && !root.querySelector('picture') && scene.layFrom();
            canvas.style.opacity = 1;
            root.dataset.drawn = '';
            if (washes) washed(made, () => scene === made); // Play may be pressed meanwhile: it dries as they fly
        } catch (error) {
            if (error?.name === 'AbortError' || stop.signal.aborted) return;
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
            flyTo(at);
            birds?.nest.follow(birds.song, at);
            const beat = at / course.secondsPerBeat;
            say(beat);
            if (gap > 1) scene?.join(state); // back from another tab: the plane is where the song is
            scene?.update(state, Math.min(beat, course.beats + 1), dt);
            if (state.done) finish(time);
        } else if (phase === 'done') {
            scene?.update(state, course.beats + 1, dt);
            if (!scene || time - endedAt > END_SECONDS * 1000) cancelAnimationFrame(raf);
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
        show(controls, false);
        show(end, true);
        end.querySelector('[data-again]').focus({ preventScroll: true });
    }

    function playing(on) {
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
        show(controls, false);
        show(cover, true);
        show(note, error?.name !== 'NotAllowedError'); // the browser wants another tap: the button is there
        note.textContent = note.dataset.failed;
    };
    /** Always from a tap: the element's sound begins inside it. */
    function start() {
        restart();
        show(cover, false);
        show(end, false);
        show(note, false);
        show(controls, true);
        phase = 'playing';
        root.dataset.flight = phase;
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
        show(end, false);
        if (!lost && brushes) {
            show(note, true);
            note.textContent = note.dataset.painting;
            await paint();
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
    root.querySelectorAll('[data-again]').forEach((button) => button.addEventListener('click', again));
    find('toggle').addEventListener('click', () => (audio.paused ? audio.play().catch(failed) : audio.pause()));
    audio.addEventListener('error', () => failed(audio.error));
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
        canvas.style.opacity = 0;
    });
    new ResizeObserver(() => {
        scene?.resize();
        if (phase !== 'playing') scene?.render();
    }).observe(canvas);

    if (!navigator.connection?.saveData) (window.requestIdleCallback ?? ((run) => setTimeout(run, 400)))(() => making || paint(), { timeout: 3000 }); // for the picture, never audio
    root.dataset.flight = phase;
}
