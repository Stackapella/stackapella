// A flight's video (js/flight-film.js): its cover, its length, and in the share sheet, Plus's and made on this device.
import { songCover } from '/js/flight-cover.js';
import { BITS, DOWN, filmSeconds, filmWorks, HOME, momentAt, nameAt, QUIET_SECONDS } from '/js/flight-film.js';
import { LIGHT, lightOf } from '/js/flight-victory.js';
import { birdsFor } from '/js/flight-birds.js';
import { numbered } from '/js/flight-world/books.js';
import { bestOf, FILMED, flightWith, lightsOf } from '/js/flight-world/wonders/moments.js';
import { worldFor } from '/js/flight-world/worlds.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { local } from '/js/storage.js';
import { ShareSheet } from '/js/components/share.js';
import { account } from '/js/stores/account.js';
import { assert, test } from './harness.js';

test('flight film: it asks for Plus when pressed, and makes nothing until then', async () => {
    let made = 0;
    const sheet = { access: 'locked', videoPlus: null, videoState: null, flight: { film: () => (made += 1) } };
    await ShareSheet.methods.makeFilm.call(sheet);
    assert(sheet.videoPlus === 'video_flight' && made === 0 && sheet.videoState === null, JSON.stringify(sheet));
});

test('flight film: Plus leads back to this flight, Share open, whatever the address says by then', () => {
    for (const reason of ['video_flight', 'flight_friends']) {
        const back = new URL(ShareSheet.methods.backWith.call({ flight: { back: '/fly-the-song?flown=abc' } }, reason), location.origin);
        assert(back.pathname === '/fly-the-song' && back.searchParams.get('flown') === 'abc' && back.searchParams.has('share') && back.searchParams.get('plus') === reason, back.href);
    }
    const nexts = [...ShareSheet.template.matchAll(/<FlightPlus [^]*?:next="([^"]+)"/g)].map((found) => found[1]);
    assert(nexts.length === 2 && nexts.every((next) => next.includes('backWith(')), nexts.join(' | '));
});

test('flight share: its title is as typed or the song\'s, and who sang it is as typed for this link, or as its page names the account', () => {
    const { shownName, sharerName, ownName, singer } = ShareSheet.computed;
    const named = (by, before = null) => { const vm = { by, before, get singer() { return singer.get.call(vm); }, get ownName() { return ownName(); } }; return [vm.singer, sharerName.call(vm)]; };
    assert(shownName.call({ name: '  For Nana ', songTitle: 'Twinkle' }) === 'For Nana' && shownName.call({ name: '   ', songTitle: 'Twinkle' }) === 'Twinkle', 'the title');
    const was = account.me;
    try {
        account.me = { name: 'Ana', hideProfile: false };
        assert(named(null).join() === 'Ana,Ana', 'their own name to begin with');
        assert(named(' Captain Kite ')[1] === 'Captain Kite' && named('  ')[1] === 'Ana', 'a nickname, and nothing typed');
        assert(named(null, { sungBy: 'Kite' }).join() === 'Kite,Kite' && named('Ana', { sungBy: 'Kite' })[1] === 'Ana', 'an earlier link\'s name, until another is typed');
        account.me = { name: 'Ana', hideProfile: true };
        const [field, shown] = named(null);
        assert(field === '' && shown !== 'Ana' && shown.length > 0 && named('Ana')[1] === shown, 'a hidden name was shown');
        assert(named('Kite')[1] === 'Kite', 'a nickname is theirs to show');
    } finally {
        account.me = was;
    }
});

test('flight film: made, it\'s a file to share; stopped, the choices are back; failed, it says so', async () => {
    const sheet = (done) => ({ ...ShareSheet.methods, access: 'free', harmony: { title: 'A song' }, video: null, words: true, $refs: {}, $nextTick: () => {}, t: (key) => key, flight: { film: () => ({ done, seen: Promise.resolve(), stop: () => {}, canvas: {} }) } });
    const good = sheet(Promise.resolve(new Blob(['x'], { type: 'video/mp4' })));
    await good.makeFilm();
    assert(good.videoState === 'ready' && good.video.url.startsWith('blob:') && good.filming === null, good.videoState);
    good.letVideoGo();
    const stopped = sheet(Promise.reject(new DOMException('stopped', 'AbortError')));
    await stopped.makeFilm();
    assert(stopped.videoState === null && stopped.filming === null, String(stopped.videoState));
});

test('flight film: said to take as long as it does', () => {
    const plain = filmSeconds({ beats: 48, secondsPerBeat: 0.75 });
    assert(Math.round(plain) === 53, String(plain));
    const time = (filmLength) => ShareSheet.computed.filmTime.call({ flight: { filmSeconds: filmLength } });
    assert(time(48.2).startsWith('48 ') && time(200).startsWith('3:20 '), `${time(48.2)}, ${time(200)}`);
});

test('flight film: the plane comes home as the title goes, and is down and at rest a second before the end', async () => {
    const course = courseFrom(await (await fetch('/templates/amazing-grace.json')).json());
    const { putAway, watercolorSceneSoon } = await import('/js/kite-watercolor.js');
    const sky = document.createElement('canvas');
    Object.assign(sky.style, { position: 'fixed', left: '-1000px', top: '0', width: '72px', height: '128px' });
    document.body.append(sky);
    let scene = null;
    try {
        scene = await watercolorSceneSoon(sky, course, { sunrise: true, afar: true, flight: 26 }, { signal: new AbortController().signal });
        const state = flight(course, { octave: 0 });
        state.done = true;
        scene.finish(state);
        const dt = 1 / 20;
        const at = []; // where it is: its middle, 0 to 1 across and down the picture
        for (let ended = dt; ended < DOWN + 1; ended += dt) {
            scene.update(state, course.beats + 1, dt);
            const { left, right, top, bottom } = scene.inSight().plane;
            at.push({ ended, x: (left + right) / 2, y: (top + bottom) / 2 });
        }
        const last = at.at(-1);
        const off = ({ x, y }) => Math.hypot(x - last.x, y - last.y);
        const [home, nearly, down] = [HOME, DOWN - 1.5, DOWN + dt].map((time) => at.find(({ ended }) => ended >= time));
        assert(home.x < 0.1 || home.x > 0.9, `the title is gone before it's in the picture: ${home.x.toFixed(2)} across`);
        assert(off(nearly) > 0.005, `still coming down a second and a half before: ${off(nearly).toFixed(4)}`);
        assert(at.filter(({ ended }) => ended >= down.ended).every((spot) => off(spot) < 0.002), `and at rest from then on: ${off(down).toFixed(4)}`);
    } finally {
        putAway(sky);
        scene?.dispose();
        sky.remove();
    }
});

test('flight: opened again at its end, it has its ending, its last ring caught or not', async () => {
    const course = courseFrom(await (await fetch('/templates/amazing-grace.json')).json());
    const { putAway, watercolorSceneSoon } = await import('/js/kite-watercolor.js');
    for (const last of ['through', 'missed']) {
        const sky = document.createElement('canvas');
        Object.assign(sky.style, { position: 'fixed', left: '-1000px', top: '0', width: '72px', height: '128px' });
        document.body.append(sky);
        let scene = null;
        try {
            // As the game opens a kept flight and the shared page a voice already sung: painted at rest, joined, and finished, with no frame flown.
            scene = await watercolorSceneSoon(sky, course, { sunrise: true, flight: 26 }, { signal: new AbortController().signal });
            scene.rest(0, {});
            const state = flight(course, { octave: 0 });
            state.rings.forEach((ring) => (ring.state = 'through'));
            state.rings.at(-1).state = last;
            state.done = true;
            scene.join(state);
            const stars = scene.finish(state);
            assert(stars.length >= state.rings.filter((ring) => ring.state === 'through').length, `${last}: ${stars.length} stars`);
            for (let i = 0; i < 20; i++) scene.update(state, course.beats + 1, 1 / 20);
            scene.render();
            const { left, top } = scene.inSight().plane;
            assert(Number.isFinite(left) && Number.isFinite(top), `${last}: the plane is nowhere: ${left}, ${top}`);
        } finally {
            putAway(sky);
            scene?.dispose();
            sky.remove();
        }
    }
});

test('flight film: a phone that paints ten pictures a second is still heard from in time, so its video isn\'t taken for one that stopped', async () => {
    const type = 'video/mp4';
    if (!MediaRecorder.isTypeSupported(type)) return;
    const canvas = Object.assign(document.createElement('canvas'), { width: 270, height: 480 });
    const g = canvas.getContext('2d', { alpha: false });
    const film = canvas.captureStream(30);
    const recorder = new MediaRecorder(film, { mimeType: type, ...BITS });
    let n = 0;
    const paint = setInterval(() => {
        g.fillStyle = `hsl(${(n += 7) % 360} 60% 50%)`;
        g.fillRect((n * 3) % 200, (n * 5) % 400, 90, 90);
    }, 100);
    try {
        const pieces = await new Promise((resolve) => {
            let got = 0;
            recorder.ondataavailable = ({ data }) => data.size && (got += 1) === 2 && resolve(got); // the first is only the file's head
            setTimeout(() => resolve(got), QUIET_SECONDS * 1000);
            recorder.start(1000);
        });
        assert(pieces === 2, `${pieces} pieces in ${QUIET_SECONDS} seconds`);
    } finally {
        clearInterval(paint);
        recorder.ondataavailable = null;
        recorder.stop();
        film.getTracks().forEach((track) => track.stop());
    }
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
    assert(Math.abs(filmSeconds(course, country) - plain - FILMED) < 1e-9, 'one in the song makes the video no longer');
    for (const name of ['dawnballoons', 'dawnfire']) {
        const morning = flightWith(name, course, { world });
        const after = filmSeconds(course, morning) - (plain - DOWN - 1); // from the last note to the video's end
        const best = lightOf(course, morning, { filmed: true }) + bestOf(world, course, morning).seconds;
        assert(after > best + 1 && after < best + 5, `${name} is in its own video: at its best ${best} s after the last note, over at ${after}`);
    }

    const lights = flightWith('northern', course, { world, from: 2 * 2 ** 32 });
    assert(lightOf(course, lights) === LIGHT + 4 && lightOf(course, 7) === LIGHT && Math.abs(filmSeconds(course, lights) - plain - 4) < 1e-9, 'the northern lights have their four seconds in the video, and the plane still comes home');

    // Where every flight has them the game takes its time, and the video doesn't (Hillel, 2026-12-25).
    const now = numbered(7);
    assert(FILMED <= 2 && Math.abs(filmSeconds(course, now) - filmSeconds(course, 7) - FILMED) < 1e-9, `a new flight's video is at most two seconds longer: ${filmSeconds(course, now) - filmSeconds(course, 7)}`);
    assert(lightOf(course, now) === LIGHT + lightsOf(now).waits && lightOf(course, now, { filmed: true }) === LIGHT + FILMED && lightOf(course, lights, { filmed: true }) === LIGHT + 4, 'only its own morning is sooner');
    const early = birdsFor(course, { country: now, filmed: true }).dawn[0].at - birdsFor(course, { country: now }).dawn[0].at;
    assert(Math.abs(early - FILMED + lightsOf(now).waits) < 1e-9, 'and its birds with it');

    let painted = 0;
    assert((await from({ country: null, paint: async () => { painted++; return scene; } })) === null && painted === 0, 'no moment: no cover, and nothing painted for one');
    assert((await from({ paint: async () => { throw new Error('No room for it'); } })) === null, 'a scene that can\'t be made: no cover, and the video goes on');

    const stop = new AbortController();
    stop.abort(new Error('Stopped'));
    const said = await from({ signal: stop.signal, paint: async () => { throw new Error('No room for it'); } }).then(() => 'went on', (error) => error.message);
    assert(said === 'Stopped', `the singer\'s own stop is still a stop: ${said}`);
});

test('flight film: our name stands in the first free gap of the staff at the left, never on the clef or a sign', () => {
    const line = (y) => ({ from: y - 9, to: y + 9, line: true });
    const sign = (from, to) => ({ from, to, line: false });
    assert(nameAt([], 66) === 252, 'nothing there: its usual place');
    assert(nameAt([sign(100, 200), line(410)], 66) === 252, 'room above the line');
    const taken = [line(321), line(56), line(586), sign(240, 300), line(851)];
    for (const tall of [66, 112]) {
        const top = nameAt(taken, tall);
        assert(top > 330 && top < 360 && taken.every(({ from, to }) => to < top || from > top + tall), `clear of every one: ${top}`);
    }
    const close = [300, 400, 500, 600, 700, 800].map(line);
    assert(nameAt([...close, sign(240, 300)], 112) === 308, 'the lines too close for it: over a line, still not over a sign');
});

test('flight film: its first picture is the song\'s painting, its name on paper and the stars won on that, and there\'s none for a painting that asks for a credit', async () => {
    const was = window.stackapellaPaper;
    const course = courseFrom(await (await fetch('/templates/amazing-grace.json')).json());
    const cover = (more = {}) => {
        window.stackapellaPaper = { ...was, paintingOf: () => ({ credit: null, focus: '50% 50%', src: () => '/icons/fly/songs/amazing-grace.webp', ...more }) };
        return songCover({ course, octave: 0, line: { from: 0, heard: [] }, title: 'A song', game: 'Fly the Song', width: 270, height: 480 });
    };
    try {
        const canvas = await cover();
        assert(canvas?.width === 270 && canvas.height === 480, 'no picture');
        const [r, g, b] = canvas.getContext('2d').getImageData(135, Math.round(480 * 0.77) - 3, 1, 1).data; // the star it won for flying, on the paper's edge
        assert(r > 200 && g > 110 && g < 225 && b < 130, `its star isn't gold: ${[r, g, b]}`);
        assert((await cover({ credit: 'Somebody, CC BY 4.0' })) === null, 'a picture on its own can\'t carry a credit');
    } finally {
        window.stackapellaPaper = was;
    }
});
