// A shared flight's page (/h/<id> with a flight; server/resources/views/public/flight.blade.php, docs/fly-replay-plan.md, step 2): the
// singer's voice in the page's own <audio>, and their plane flown to it as they flew it. The rules and the scene are the game's, loaded
// once the page is idle (on Play with Save-Data). Play pressed before they're there is answered at once, and the voice begins with the picture
// (flight-waits.js is what's seen until then). Without them (no WebGL) it's the voice, the words and the painting, and so on a slow line, or while the phone
// has taken the picture away for its memory: the picture joins the song when it comes; without this script, the browser's own player.
// The land's birds sing beside the voice, in a long rest and at the sunrise: from here, since the file is also sung with.
// Every word comes from the page.

import { fly, LEAD, unpackLine } from '../flight-line.js';
import { overNote, wordsInPicture } from '../flight-words.js';
import { ensemble, planesFor } from '../flight-beside.js';
import { asFlown, inAll } from '../flight-round.js';
import { courseFlown, flight, lastBeat, result } from '../kite-game.js';
import { comes, endCard, goes, settles, STILL_FIRST, STIRS } from '../flight-cards.js';
import { starRow, starsFor } from '../flight-star.js';
import { lifted, washed } from '../flight-wash.js';
import { asKept, follow } from './flight-follow.js';
import { flightWaits } from './flight-waits.js';
import { countAnon } from './count.js';

const END_SECONDS = 18; // the fireworks, and the sun up with all that may come with it (moments.js, 'dawn'), before the drawing stops
const FLIES_ON = 10; // and this much longer at the most, till its plane is down or away: none is left hanging in the air
const PATIENCE = 11000; // ms the voice waits for its picture, from the tap; then it begins without
const STUCK = 300; // ms with no frame asked for by the browser, though the page is seen and the sound goes on

const root = document.querySelector('[data-flight]');
if (root) setUp(root);

function setUp(root) {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const audio = find('audio');
    const canvas = find('sky');
    const painting = root.querySelector('picture'); // under the live one, and in its place when there's none
    const [cover, controls, words, note, end] = ['cover', 'controls', 'words', 'note', 'end'].map(find);
    const data = JSON.parse(find('flown').textContent);
    const line = unpackLine(data);
    // Their own voices over one another (`with`): the plane whose rings count, and the others beside it.
    const song = asFlown(data.song, [data, ...(data.with ?? [])]); // a round as long as they sang it
    const all = inAll(song, data.shift, [data, ...(data.with ?? [])], data.round); // one heard as a round has its own second plane
    const sungWith = all.length > 1 ? ensemble(song, data.shift, all) : null;
    const course = sungWith ? { ...sungWith.course, free: false } : courseFlown(song, { shift: data.shift, harmony: data.fork ?? false, line: data.part, octave: data.octave, rules: data.v ?? null, open: data.open ?? null }, data.rings);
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
    const waits = flightWaits({ picture: painting, canvas, says: note.dataset.painting, still });
    const lyrics = wordsInPicture(words, course, { still });

    const clock = follow();
    let state = null;
    let flown = null;
    let beside = null;
    let scene = null;
    let brushes = null;
    let papers = null; // flight-one-paper.js and flight-count.js, which come with them
    let sheet = null; // the end card while it's small and the rings are counted on it
    let making = null; // what stops the picture being made, while it is
    let picture = null; // resolves once it's there and seen, or can't be
    let opened = 0; // the newest wait for it is the one that begins the song
    let lost = false; // the phone took the picture away, or never had one: the painting is there instead
    let losses = 0;
    let tier; // how much it draws, less each time it was taken away
    let lit = false; // its fireworks have been seen
    let phase = 'ready'; // then 'opening', 'playing', 'paused' or 'done'
    let raf = 0;
    let last = 0;
    let called = 0; // when the browser last asked for a frame
    let endedAt = null;
    let air = null; // the birds' own AudioContext, made in a tap
    let birds = null; // { nest, song, dawn }
    let calls = 0; // the newest call's are the ones that sing
    let stirs = false; // the plane is on the grass as the song begins, and lifts its nose first
    // Never seen: a screen reader is told how it went at once, on a button that brings the end card (a click in the page does), and never waits for the sky.
    const told = Object.assign(document.createElement('button'), { type: 'button', className: 'sr-only', textContent: find('stars').textContent });
    const ending = endCard({
        waited: () => phase === 'done' && !wanted.get(end),
        show(hurried) {
            if (sheet && !hurried) return sheet.open(endThere);
            endThere();
        },
    });
    function endThere() {
        told.remove();
        const small = letSheetGo();
        if (small) wanted.set(end, true);
        else card(end, true, settles);
        end.querySelector('[data-again]').focus({ preventScroll: true });
    }

    /** In a tap: the birds' sound may only begin from one, and they're called later. */
    function wake() {
        if (navigator.connection?.saveData) return;
        try {
            air ??= new AudioContext();
            air.resume();
        } catch (error) {
            console.info('No sound for the birds', error);
        }
    }
    /** The birds of the land it was flown over (flight-birds.js), in time for the first long rest: nobody waits for them. */
    async function callBirds() {
        birds?.nest.hush();
        birds = null;
        const call = ++calls;
        if (!air) return;
        try {
            const [{ aviary, birdsAgain }, { farewellFor }] = await Promise.all([import('../flight-birds.js'), import('../flight-world/wonders/farewell.js'), air.resume()]);
            const { song, dawn, buffers } = await birdsAgain(air, course, { line, country: data.land, quiet: farewellFor(course.song) === 'stars' });
            if (call === calls) birds = { nest: aviary(air, buffers), song, dawn };
        } catch (error) {
            console.info('The birds did not come', error); // the voice is what was asked for
        }
    }

    const restart = () => {
        state = flight(course, { octave: data.octave });
        flown = fly(state, course, line);
        beside = sungWith?.setOut(undefined, 1) ?? null;
        clock.forget();
        endedAt = null;
        lit = false;
        losses = 0;
    };
    const position = () => clock.at(performance.now() / 1000, audio.currentTime) - data.beatZeroSeconds;
    const flyTo = (seconds) => {
        flown.until(seconds + LEAD);
        beside?.until(seconds + LEAD);
        asKept(state, data);
        state.events.length = 0;
    };

    /** What the notes and the planes keep clear of: the bar's name at the left, and Again and Pause at the right (`.fly-bar`, css/input.css; css/flight.css). */
    const room = () => {
        const wide = root.clientWidth;
        const small = innerWidth < 720 || innerHeight < 500; // its smaller size, as the sheet has it
        const bottom = small ? 56 : 66;
        return { left: 0, top: bottom + overNote({ width: wide, height: root.clientHeight }), corners: [{ left: 0, right: Math.min(330, wide - 130), bottom }, { left: wide - 124, right: wide, bottom }] };
    };

    /** Whether this browser can draw it at all, asked before anything is fetched for it. */
    function draws() {
        const gl = document.createElement('canvas').getContext('webgl2');
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        return !!gl;
    }
    /** The country it was flown over, made a slice at a time behind the painting. A song already playing is joined. Never rejects. */
    async function paint() {
        const stop = (making = new AbortController());
        if (scene && !scene.lost()) lifted(canvas, () => scene.render());
        scene?.dispose();
        scene = null;
        canvas.style.transition = 'none'; // the copy fades, and leaves the paper
        canvas.style.opacity = 0;
        try {
            if (!brushes && !draws()) {
                lost = true;
                throw new Error('No WebGL here');
            }
            waits.fresh(!brushes);
            if (!brushes) [brushes, ...papers] = await Promise.all([import('../kite-watercolor.js'), import('../flight-one-paper.js'), import('../flight-count.js'), import('../flight-world/index.js'), import('three')]);
            waits.here();
            stop.signal.throwIfAborted();
            const phone = Math.min(innerWidth, innerHeight) < 700;
            const options = { phone, touch: phone || matchMedia('(pointer: coarse)').matches, still, tier, sunrise: true, flight: data.land, friends: planesFor(all.length - 1), room };
            const made = await brushes.watercolorSceneSoon(canvas, course, options, { signal: stop.signal, told: (k) => making === stop && waits.making(k) });
            if (stop.signal.aborted || lost) return made.dispose();
            scene = made;
            if (['playing', 'paused'].includes(phase)) {
                flyTo(position());
                scene.join(state);
                scene.update(state, Math.min(position() / course.secondsPerBeat, lastBeat(course, state)), 0, beside?.seen());
            } else if (phase === 'done') {
                // The voice had flown it alone: straight to its fireworks.
                scene.join(state);
                scene.update(state, lastBeat(course, state), 0, beside?.seen()); // over the song's last place: a new picture stands at the first, and there's no land there by the end
                scene.finish(state);
                if (lit) await catchUp(made, stop.signal); // lost under them: they aren't flown twice
                else endedAt = performance.now();
                if (stop.signal.aborted) return;
                lit = true;
                draw();
            } else scene.rest(0, {});
            scene.render();
            // On paper, or on the washes laid while it was waited for, it washes in, as the game's own start; over the painting, or with less motion asked for, it fades in.
            const waited = phase === 'opening';
            const under = waited ? waits.under() : null;
            const washes = (waited || (phase === 'ready' && !painting)) && !still && !document.hidden && scene.layFrom(under);
            canvas.style.transition = washes && !under ? 'none' : `opacity ${washes ? 0.3 : 0.7}s ease`;
            canvas.style.opacity = 1;
            root.dataset.drawn = '';
            const seen = wait(washes && !under ? 0 : washes ? 360 : 700);
            // Play may be pressed meanwhile: it dries as they fly. Waited for, the flight begins once the plane is seen on its grass.
            const lay = (k) => (phase === 'playing' ? made.laid(k) : made.lay(k));
            const there = washes ? seen.then(() => washed({ lay }, () => scene === made, waited ? 1100 : undefined)) : seen;
            if (waited) await there;
        } catch (error) {
            if (error?.name === 'AbortError' || stop.signal.aborted) return;
            console.warn('The plane could not be drawn', error); // heard all the same, over the painting
        } finally {
            if (making === stop) making = null;
        }
    }

    /** Its end as far on as it would be by now. */
    async function catchUp(made, signal) {
        const lasts = END_SECONDS + (made.waits ?? 0);
        let turn = performance.now();
        for (let at = 0, dt; (dt = Math.min(0.1, Math.min(lasts + FLIES_ON, (performance.now() - endedAt) / 1000) - at)) > 0.001 && (at < lasts || !made.rested()); at += dt) {
            made.update(state, course.beats + 1, dt, beside?.seen());
            if (document.hidden || performance.now() - turn < 10) continue;
            await wait(0);
            if (signal.aborted) return;
            turn = performance.now();
        }
    }

    const far = find('far');
    const say = (beat) => (phase === 'playing' || phase === 'paused' ? lyrics.show(beat, { scene }) : lyrics.hide());

    function frame(time) {
        raf = requestAnimationFrame(asked);
        const gap = (time - last) / 1000;
        const dt = Math.max(0, Math.min(0.1, gap));
        last = time;
        if (phase === 'playing') {
            const at = position();
            const lead = data.beatZeroSeconds;
            if (scene && stirs && at < Math.min(STIRS, lead / 3) - lead) { // off the grass as in the game, never in one frame
                scene.rest(dt, { voiced: true });
                lyrics.ready(3, scene);
                return scene.render();
            }
            flyTo(at);
            birds?.nest.follow(birds.song, at);
            const beat = at / course.secondsPerBeat;
            say(beat);
            far.style.transform = `scaleX(${Math.max(0, Math.min(1, beat / course.beats)).toFixed(3)})`;
            if (gap > 1) scene?.join(state); // back from another tab: the plane is where the song is
            scene?.update(state, Math.min(beat, lastBeat(course, state)), dt, beside?.seen());
            if (state.done) finish(time);
        } else if (phase === 'done') {
            scene?.update(state, course.beats + 1, dt, beside?.seen());
            if (!scene || (time - endedAt) / 1000 - END_SECONDS - (scene.waits ?? 0) > (scene.rested() ? 0 : FLIES_ON)) cancelAnimationFrame(raf);
        }
        scene?.render();
    }
    function asked(time) {
        called = time;
        frame(time);
    }
    const draw = () => {
        last = called = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(asked);
    };
    /** A browser may leave a page it shows without a frame while its sound goes on: the sound's own word of where it is draws one then, a few times a second. */
    function unstick() {
        const now = performance.now();
        if (phase !== 'playing' || document.hidden || now - called < STUCK) return;
        cancelAnimationFrame(raf);
        frame(now);
    }

    /** The song's end: its fireworks, and the ways on. The sound's own last second plays out. */
    function finish(time) {
        phase = 'done';
        root.dataset.flight = phase;
        endedAt = time;
        lit = !!scene;
        flown.until(Infinity);
        beside?.until(Infinity);
        asKept(state, data);
        scene?.finish(state);
        if (scene && birds && !document.hidden) birds.dawn.forEach((bird) => birds.nest.sing(bird, air.currentTime + bird.at));
        say(0);
        card(controls, false);
        const caught = starsUp();
        if (!scene || !caught) return ending.now(); // no picture or nothing caught: no fireworks to see first
        ending.afterWin(countRings(caught));
        if (wanted.get(end)) return;
        end.before(told);
        told.focus({ preventScroll: true });
    }

    /** The stars it won, standing on the end card, as the singer's own card has them. Answers how many rings were caught. */
    function starsUp() {
        const went = result(state);
        end.querySelector('[data-flight-stars]')?.remove();
        end.prepend(starRow(starsFor(went)));
        return went.stars;
    }
    /** The end card is there from the song's end, small, and the rings are counted on it as they go up (flight-one-paper.js). Answers what's left of that; with less motion asked for nothing is counted. */
    function countRings(caught) {
        const since = () => (making ? null : scene?.since()) ?? (lit ? (performance.now() - endedAt) / 1000 : null); // by the page's own clock while the picture is away
        if (still) return innerHeight > innerWidth ? () => Math.max(0, STILL_FIRST - (since() ?? 0)) : null; // the card covers a phone's sky: its painted fireworks are seen first
        const [{ onePaper }, { countLeft, roundNumber }] = papers;
        const line = find('stars');
        const round = roundNumber((n) => line.dataset.says.replace('#', n), caught);
        const number = Object.assign(document.createElement('span'), { className: 'fly-tally' });
        number.dataset.most = caught;
        number.append(Object.assign(document.createElement('span'), { textContent: caught }));
        number.firstChild.dataset.tally = '';
        line.replaceChildren(round.before, number, round.after);
        end.inert = true;
        end.setAttribute('aria-hidden', 'true');
        show(end, true);
        sheet = onePaper({ wrap: end, caught, since, opened: (i) => scene?.opened(i) ?? null, foot: () => innerHeight > 500 });
        return () => countLeft(caught, since());
    }
    /** The small sheet is a whole card from here on, or nothing. Answers whether there was one. */
    function letSheetGo() {
        if (!sheet) return false;
        sheet.off();
        sheet = null;
        end.inert = false;
        end.removeAttribute('aria-hidden');
        return true;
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
        waits.end(!!scene);
        phase = 'ready';
        root.dataset.flight = phase;
        cancelAnimationFrame(raf);
        say(0);
        card(controls, false);
        card(cover, true);
        note.textContent = note.dataset.failed;
        const wrong = error?.name !== 'NotAllowedError'; // the browser wants another tap: the button is there
        card(note, wrong);
        if (wrong) find('play').setAttribute('aria-describedby', note.id);
        find('play').focus({ preventScroll: true }); // what had it is gone: a screen reader hears Play, and what went wrong
    };
    /** From a tap, or after one that let the sound begin later (`open`). */
    function start() {
        restart();
        if (letSheetGo()) show(end, false);
        told.remove();
        [cover, end, note].forEach((el) => card(el, false));
        find('play').removeAttribute('aria-describedby');
        card(controls, true);
        stirs = !!scene;
        phase = 'playing';
        root.dataset.flight = phase;
        if (audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) audio.load(); // it couldn't be fetched as the page came (a weak line): asked for again
        audio.currentTime = 0;
        audio.play().catch(failed);
        callBirds(); // `wake` was in the tap
        find('toggle').focus({ preventScroll: true });
        draw();
    }
    /**
     * In a tap, with the picture still to come: the voice waits for it, but not for ever. A browser lets a sound begin only from a tap, and iPhone's Safari
     * asks that of each element: played and stopped here, before anything is heard, it may begin by itself later.
     */
    async function open(bare = false) {
        phase = 'opening';
        root.dataset.flight = phase;
        const mine = ++opened;
        audio.preload = 'auto';
        if (audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) audio.load();
        audio.play().catch((error) => error?.name !== 'AbortError' && console.info('The voice could not be let in ahead', error?.message)); // stopped by the next line, always
        audio.pause();
        if (!making) picture = paint();
        waits.begin(bare);
        await Promise.race([picture, wait(PATIENCE)]);
        // Gone to another tab meanwhile: it begins when they're back (Safari would neither begin nor say so).
        if (document.hidden) await new Promise((resolve) => document.addEventListener('visibilitychange', resolve, { once: true }));
        if (mine !== opened || phase !== 'opening') return;
        waits.end(!!scene);
        start();
    }
    function again() {
        cancelAnimationFrame(raf);
        say(0);
        birds?.nest.hush();
        audio.pause();
        [end, controls].forEach((el) => card(el, false));
        wake();
        if (lost) start();
        else open(true); // the scene only goes one way: the same country, made again, from paper, as every flight begins
    }

    // The script is here: the sky and its button take over from the browser's own player.
    audio.controls = false;
    show(audio, false);
    show(find('play'), true);
    playing(false);
    restart();
    find('play').addEventListener('click', () => {
        wake();
        if (scene || lost) return start();
        [cover, note].forEach((el) => card(el, false));
        open();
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
    audio.querySelector('source')?.addEventListener('error', () => ['opening', 'playing'].includes(phase) && failed(new Error('The voice could not be fetched')));
    audio.addEventListener('play', () => {
        playing(true);
        if (phase !== 'paused') return;
        phase = 'playing';
        root.dataset.flight = phase;
        clock.forget();
        draw();
    });
    audio.addEventListener('playing', () => countAnon('flight_watched'), { once: true }); // a number for the day: never whose flight, or who watched
    audio.addEventListener('timeupdate', unstick);
    audio.addEventListener('pause', () => {
        if (!audio.paused) return; // begun again before this was told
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
        losses += 1;
        stirs = false;
        making?.abort();
        tier = Math.min(2, (scene?.drawn().tier ?? tier ?? 0) + 1);
        scene?.dispose();
        scene = null;
        waits.end(false);
        if (painting) Object.assign(painting.style, { transition: 'none', opacity: 1 }); // at once
        canvas.style.transition = 'none'; // it's empty, or black: never seen going
        canvas.style.opacity = 0;
    });
    // Given back: painted again, for where the song is by now. A phone that keeps it leaves the painting there.
    canvas.addEventListener('webglcontextrestored', () => setTimeout(() => { // after three.js has heard it too
        if (losses > 4) return; // it hasn't the room: the painting stays
        lost = false;
        if (!scene && (!making || making.signal.aborted)) picture = paint();
    }, 0));
    new ResizeObserver(() => {
        scene?.resize();
        if (phase === 'paused') { // no frame is coming to put the words and the plane at their new places
            const beat = (audio.currentTime - data.beatZeroSeconds) / course.secondsPerBeat;
            say(beat);
            scene?.update(state, Math.min(beat, lastBeat(course, state)), 0, beside?.seen());
        }
        scene?.render(); // at once, while it plays too: a canvas made another size is black until it's drawn on
    }).observe(canvas);

    if (!navigator.connection?.saveData) (window.requestIdleCallback ?? ((run) => setTimeout(run, 400)))(() => making || scene || lost || phase !== 'ready' || (picture = paint()), { timeout: 3000 }); // for the picture, never audio
    root.dataset.flight = phase;
}
