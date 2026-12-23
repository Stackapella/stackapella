// A flight's video (js/flight-film.js): its cover, its length, and in the share sheet, Plus's and made on this device.
import { filmSeconds, filmWorks, momentAt } from '/js/flight-film.js';
import { READ, RISE } from '/js/flight-victory.js';
import { bestOf, flightWith } from '/js/flight-world/wonders/moments.js';
import { worldFor } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { local } from '/js/storage.js';
import { ShareSheet } from '/js/components/share.js';
import { assert, test } from './harness.js';

test('flight film: Flight is first where the browser can make one, and asks for Plus when pressed', async () => {
    const layouts = ShareSheet.computed.layouts;
    assert(layouts.call({ flight: { film: () => {} } }).join() === 'flight,strip,grid', 'first in the row');
    assert(layouts.call({ flight: { film: null } }).join() === 'strip,grid' && layouts.call({ flight: null }).join() === 'strip,grid', 'not where it can\'t be made');
    let made = 0;
    const sheet = { plus: false, videoPlus: null, videoState: null, flight: { film: () => (made += 1) } };
    await ShareSheet.methods.makeFilm.call(sheet);
    assert(sheet.videoPlus === 'video_flight' && made === 0 && sheet.videoState === null, JSON.stringify(sheet));
});

test('flight film: made, it\'s a file to share; stopped, the choices are back; failed, it says so', async () => {
    const sheet = (done) => ({ ...ShareSheet.methods, plus: true, harmony: { title: 'A song' }, video: null, words: true, $refs: {}, $nextTick: () => {}, t: (key) => key, flight: { film: () => ({ done, stop: () => {}, canvas: {} }) } });
    const good = sheet(Promise.resolve(new Blob(['x'], { type: 'video/mp4' })));
    await good.makeFilm();
    assert(good.videoState === 'ready' && good.video.url.startsWith('blob:') && good.filming === null, good.videoState);
    good.letVideoGo();
    const stopped = sheet(Promise.reject(new DOMException('stopped', 'AbortError')));
    await stopped.makeFilm();
    assert(stopped.videoState === null && stopped.filming === null, String(stopped.videoState));
});

test('flight film: said to take as long as it does', () => {
    assert(Math.round(filmSeconds({ beats: 48, secondsPerBeat: 0.75 })) === 51, String(filmSeconds({ beats: 48, secondsPerBeat: 0.75 })));
    const time = (filmLength) => ShareSheet.computed.filmTime.call({ flight: { filmSeconds: filmLength } });
    assert(time(48.2).startsWith('48 ') && time(200).startsWith('3:20 '), `${time(48.2)}, ${time(200)}`);
});

test('flight film: a browser that says it can and never finishes is asked once more, then it\'s a no for a day; a yes is for that browser', async () => {
    const KEY = 'stackapella.flightFilm';
    const was = local.get(KEY);
    const Recorder = window.MediaRecorder;
    let made = 0;
    window.MediaRecorder = class {
        static isTypeSupported = () => true;
        state = 'inactive';
        constructor() {
            made += 1;
        }
        start() {
            this.state = 'recording';
        }
        stop() {
            this.state = 'inactive'; // and never says so
        }
    };
    try {
        local.remove(KEY);
        const [works, again] = await Promise.all([filmWorks(), filmWorks()]);
        assert(works === false && again === false && made <= 1, `${works} ${again}, ${made} made`);
        if (!document.hidden) {
            const first = made;
            assert((await filmWorks()) === false && made === first + 1, 'one late answer may only be a busy moment: asked once more');
            assert((await filmWorks()) === false && made === first + 1, 'a second is a no, not asked again the same day');
        }
        const before = made;
        local.set(KEY, JSON.stringify({ browser: navigator.userAgent, works: true, at: 0 }));
        assert((await filmWorks()) === true && made === before, 'a yes is kept');
        local.set(KEY, JSON.stringify({ browser: 'an older one', works: true, at: Date.now() }));
        assert((await filmWorks()) === false, 'another version is tried for itself');
    } finally {
        window.MediaRecorder = Recorder;
        if (was === null) local.remove(KEY);
        else local.set(KEY, was);
    }
});

test('flight film: it opens on the flight\'s rare moment at its best, and is never lost for it', async () => {
    const song = await (await fetch('/templates/amazing-grace.json')).json();
    const course = courseFrom(song);
    const world = worldFor(course.song);
    const country = flightWith('comet', course, { world });
    const seen = [];
    let gone = 0;
    const sky = Object.assign(document.createElement('canvas'), { width: 72, height: 128 });
    const scene = { rest() {}, update: (state, beat) => seen.push(beat), render() {}, finish() {}, dispose: () => gone++ };
    const from = (more = {}) => momentAt({ paint: async () => scene, sky, course, octave: 0, line: { from: 0, heard: [] }, country, signal: new AbortController().signal, ...more });

    const cover = await from();
    assert(cover?.width === 1080 && cover.height === 1920, `the size of the video: ${cover?.width} by ${cover?.height}`);
    assert(Math.abs(seen.at(-1) - bestOf(world, course, country).beat) < 0.01, `flown to ${seen.at(-1)}`);
    assert(gone === 1, 'its scene is let go');

    const plain = filmSeconds(course);
    assert(filmSeconds(course, country) === plain, 'one in the song makes the video no longer');
    for (const name of ['dawnballoons', 'dawnfire']) {
        const morning = flightWith(name, course, { world });
        const after = filmSeconds(course, morning) - (plain - 13); // from the last note to the video's end
        const best = RISE + READ + bestOf(world, course, morning).seconds;
        assert(after > best + 1 && after < best + 5, `${name} is in its own video: at its best ${best} s after the last note, over at ${after}`);
    }

    let painted = 0;
    assert((await from({ country: null, paint: async () => { painted++; return scene; } })) === null && painted === 0, 'no moment: no cover, and nothing painted for one');
    assert((await from({ paint: async () => { throw new Error('No room for it'); } })) === null, 'a scene that can\'t be made: no cover, and the video goes on');

    const stop = new AbortController();
    stop.abort(new Error('Stopped'));
    const said = await from({ signal: stop.signal, paint: async () => { throw new Error('No room for it'); } }).then(() => 'went on', (error) => error.message);
    assert(said === 'Stopped', `the singer\'s own stop is still a stop: ${said}`);
});
