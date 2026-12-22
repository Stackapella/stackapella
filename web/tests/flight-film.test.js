// A flight's video (js/flight-film.js): the words' lines, and in the share sheet, Plus's and made on this device.
import { filmSeconds, filmWorks, linesOf } from '/js/flight-film.js';
import { local } from '/js/storage.js';
import { ShareSheet } from '/js/components/share.js';
import { assert, test } from './harness.js';

const measure = (text) => text.length * 10;

test('flight film: the words break into lines that fit, each word kept whole and marked', () => {
    const lines = linesOf(['Amazing', 'grace', 'how', 'sweet'].map((text, i) => ({ text, now: i === 2 })), 160, measure);
    assert(lines.map((line) => line.map((w) => w.text).join(' ')).join('|') === 'Amazing grace|how sweet', JSON.stringify(lines));
    assert(lines[1][0].now && !lines[0][0].now, 'the sung word is still the sung word');
    assert(linesOf([{ text: 'incomprehensibilities' }], 100, measure).length === 1, 'one too long for a line has its own');
    assert(linesOf([], 100, measure).length === 0, 'no words, no lines');
});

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
    assert(Math.round(filmSeconds({ beats: 48, secondsPerBeat: 0.75 })) === 47, String(filmSeconds({ beats: 48, secondsPerBeat: 0.75 })));
    const time = (filmLength) => ShareSheet.computed.filmTime.call({ flight: { filmSeconds: filmLength } });
    assert(time(48.2).startsWith('48 ') && time(200).startsWith('3:20 '), `${time(48.2)}, ${time(200)}`);
});

test('flight film: a browser that says it can and never finishes is a no, remembered for a day; a yes is for that browser', async () => {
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
        if (!document.hidden) assert((await filmWorks()) === false && made <= 1, 'asked again the same day');
        local.set(KEY, JSON.stringify({ browser: navigator.userAgent, works: true, at: 0 }));
        assert((await filmWorks()) === true && made <= 1, 'a yes is kept');
        local.set(KEY, JSON.stringify({ browser: 'an older one', works: true, at: Date.now() }));
        assert((await filmWorks()) === false, 'another version is tried for itself');
    } finally {
        window.MediaRecorder = Recorder;
        if (was === null) local.remove(KEY);
        else local.set(KEY, was);
    }
});
