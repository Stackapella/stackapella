// A flight's video (js/flight-film.js): its cover, its length, and in the share sheet, Plus's and made on this device.
import { songCover } from '/js/flight-cover.js';
import { BITS, bitsFor, DOWN, evenly, filmSeconds, filmWorks, HOME, momentAt, nameAt, QUIET_SECONDS, shortOf } from '/js/flight-film.js';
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

// 2026-12-28: with nowhere to land, over the sea or a river with no dry ground in the picture, the drawing stopped with the plane on its way, and it hung there.
test('flight: at the end the plane is down, or away into the light and gone: whoever draws it knows when, and none is left in the air', async () => {
    const course = courseFrom(await (await fetch('/templates/row-row-row.json')).json());
    const { putAway, watercolorSceneSoon } = await import('/js/kite-watercolor.js');
    for (const [world, lands] of [['sea', false], ['valley', true]]) {
        const sky = document.createElement('canvas');
        Object.assign(sky.style, { position: 'fixed', left: '-1000px', top: '0', width: '390px', height: '844px' });
        document.body.append(sky);
        let scene = null;
        try {
            scene = await watercolorSceneSoon(sky, course, { phone: true, sunrise: true, world, flight: 7 * 2 ** 32 + 2 }, { signal: new AbortController().signal });
            const state = flight(course, { octave: 0 });
            state.done = true;
            scene.finish(state);
            let ended = 0;
            for (; ended < 40 && !scene.rested(); ended += 0.05) scene.update(state, course.beats + 1, 0.05);
            const { left, right } = scene.inSight().plane;
            assert(lands ? ended < 15 + scene.waits && right > left : ended > 15 + scene.waits && ended < 24 + scene.waits, `${world}: ${ended.toFixed(1)} s`);
            assert(scene.drawn().plane === lands, `${world}: ${lands ? 'down, and there' : 'gone'}`);
        } finally {
            putAway(sky);
            scene?.dispose();
            sky.remove();
        }
    }
});

// 2026-12-28: a flight begun with the phone on its side had its grass far to the right, and held upright there was no plane in the picture.
test('flight: a phone turned on the way or at the end, either way round, still has the plane down in the picture', async () => {
    const course = courseFrom(await (await fetch('/templates/michael-row.json')).json());
    const { putAway, watercolorSceneSoon } = await import('/js/kite-watercolor.js');
    const [SIDE, UP] = [['844px', '390px'], ['390px', '844px']];
    // The first has a point of grass, the second a bank of its own.
    for (const chance of [1, 39]) for (const [begun, sung, then] of [[SIDE, UP, SIDE], [UP, SIDE, UP], [SIDE, SIDE, UP]]) {
        const sky = document.createElement('canvas');
        const hold = ([width, height]) => Object.assign(sky.style, { width, height });
        Object.assign(sky.style, { position: 'fixed', left: '-1000px', top: '0' });
        hold(begun);
        document.body.append(sky);
        let scene = null;
        try {
            scene = await watercolorSceneSoon(sky, course, { phone: true, sunrise: true, flight: 8 * 2 ** 32 + chance }, { signal: new AbortController().signal });
            const state = flight(course, { octave: 0 });
            for (let beat = course.beats - 1; beat < course.beats; beat += 0.1) scene.update(state, beat, 0.05);
            hold(sung);
            scene.resize();
            state.done = true;
            scene.finish(state);
            for (let ended = 0; ended < 40 && !scene.rested(); ended += 0.05) scene.update(state, course.beats + 1, 0.05);
            for (const now of [sung, then, sung]) {
                hold(now);
                scene.resize();
                for (let i = 0; i < 3; i++) scene.update(state, course.beats + 1, 0.05);
                const { left, right } = scene.inSight().plane;
                assert(scene.drawn().plane && scene.rested() && left + right > 0 && left + right < 2, `${chance}, begun ${begun}, held ${now}: ${((left + right) / 2).toFixed(2)} across`);
            }
        } finally {
            putAway(sky);
            scene?.dispose();
            sky.remove();
        }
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

// Michael's first new flight on an upright phone: a wide river, and its bank just out of the picture.
test('flight: from the ninth book the plane comes down on a point of grass where there was no ground to land on, and a flight from before flies away as it did', async () => {
    const course = courseFrom(await (await fetch('/templates/michael-row.json')).json());
    const { putAway, watercolorSceneSoon } = await import('/js/kite-watercolor.js');
    for (const [book, lands] of [[8, false], [9, true]]) {
        const sky = document.createElement('canvas');
        Object.assign(sky.style, { position: 'fixed', left: '-1000px', top: '0', width: '390px', height: '844px' });
        document.body.append(sky);
        let scene = null;
        try {
            scene = await watercolorSceneSoon(sky, course, { phone: true, sunrise: true, flight: (book - 1) * 2 ** 32 + 1 }, { signal: new AbortController().signal });
            const state = flight(course, { octave: 0 });
            state.done = true;
            for (let beat = course.beats - 1; beat < course.beats + 1; beat += 0.1) scene.update(state, beat, 0.05); // the eye goes to where the song ends: it looks for its place from there
            scene.finish(state);
            let ended = 0;
            for (; ended < 40 && !scene.rested(); ended += 0.05) scene.update(state, course.beats + 1, 0.05);
            const { left, right, top, bottom } = scene.inSight().plane;
            const [x, y] = [(left + right) / 2, (top + bottom) / 2];
            assert(scene.drawn().plane === lands && scene.rested(), `book ${book}: ${lands ? 'down, and there' : 'gone'}: ${ended.toFixed(1)} s`);
            assert(!lands || (x > 0.6 && x < 0.85 && y > 0.5 && y < 0.8), `book ${book}: on the grass, right of the middle: ${x.toFixed(2)} across, ${y.toFixed(2)} down`);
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

test('flight film: a trial that comes out empty goes again, longer, and is never by itself a no for the day', async () => {
    const KEY = 'stackapella.flightFilm';
    const was = local.get(KEY);
    const Recorder = window.MediaRecorder;
    const gives = [];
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
            this.state = 'inactive';
            this.ondataavailable({ data: new Blob([new Uint8Array(gives.shift() ?? 0)]) });
            this.onstop();
        }
    };
    try {
        local.remove(KEY);
        gives.push(0, 900);
        assert((await filmWorks()) === true && made === 2, `the second go had a picture in it, ${made} made`);
        local.remove(KEY);
        made = 0;
        assert((await filmWorks()) === false && made === 2, `empty twice, ${made} made`);
        if (!document.hidden) assert(JSON.parse(local.get(KEY)).late === true, 'a busy moment: asked again the next time');
        gives.push(900);
        assert((await filmWorks()) === true, 'and it can, once there is room');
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

test('flight film: the short one is a last line whole and the landing, 12 to 18 seconds', () => {
    const song = (phrases, gaps = []) => ({ beats: phrases.at(-1)[1], secondsPerBeat: 1, phrases, gaps, notes: Array.from({ length: phrases.at(-1)[1] }, (_, beat) => ({ beat, length: 1, midi: 60, lyric: 'la' })) });
    const lines = (...ends) => ends.map((end, i) => [ends[i - 1] ?? 0, end]);
    const starts = (course) => Math.round(shortOf(course).from + 0.3);
    assert(starts(song(lines(6, 12, 18))) === 12, 'the last line');
    assert(starts(song(lines(6, 12, 13))) === 6, 'too short alone: with the one before it');
    assert(starts(song(lines(10, 20))) === 10, 'a little long: whole, never cut');
    assert(starts(song(lines(10, 20), [[13, 14]])) === 14, 'at a breath in it, where there is one');
    assert(starts(song(lines(10, 40))) > 30, 'very long: from a word near its end');
    assert(shortOf(song(lines(4))).from === -0.3, 'a song of one short line is all of it');
    for (const course of [song(lines(6, 12, 18)), song(lines(6, 12, 13)), song(lines(10, 40))]) {
        const { seconds } = shortOf(course);
        assert(seconds >= 12 && seconds <= 18, String(seconds));
    }
    const { leaves, lands, end } = shortOf(song(lines(6, 12)));
    assert(lands > leaves && lands + end - leaves > DOWN && lands < DOWN, 'it washes to the way down, and the plane is down before the end');
});

test('flight film: a short one is under 15 MB however long it is, and never made with more than a whole one', () => {
    for (const seconds of [12, 15, 18, 21, 24]) {
        const { videoBitsPerSecond, audioBitsPerSecond } = bitsFor(seconds);
        const bytes = ((videoBitsPerSecond + audioBitsPerSecond) * (seconds + 0.8)) / 8;
        assert(bytes < 14_500_000 && videoBitsPerSecond > 4_000_000 && videoBitsPerSecond <= BITS.videoBitsPerSecond, `${seconds} s: ${bytes} bytes at ${videoBitsPerSecond}`);
    }
});

test('flight film: a short one that stumbles is thrown away, and one that waited for the page is not', () => {
    const film = (gaps) => {
        const even = { seconds: 0, drawn: 0, stood: 0, last: null };
        let at = 0;
        const going = gaps.every((gap) => evenly(even, (at += gap)));
        return going && evenly(even);
    };
    const each = (ms, count) => Array(count).fill(ms);
    assert(film(each(33, 300)) && film([...each(33, 100), 400, ...each(33, 100)]), 'even, or one slow picture');
    assert(!film(each(90, 100)), 'eleven pictures a second');
    assert(!film([...each(33, 100), 900, ...each(33, 100)]), 'it stood still for most of a second');
    const away = { seconds: 3, drawn: 90, stood: 0.05, last: null };
    assert(evenly(away, 100000) && away.stood === 0.05, 'the page was hidden: that counts for nothing');
});

test('flight film: the short one makes itself once it may, holds nothing, and is let go for the whole one', async () => {
    const wanted = (more) => ShareSheet.computed.shortWanted({ shortTime: '16 seconds', access: 'free', shortVideo: null, videoState: null, quiet: null, ...more });
    assert(wanted() && !wanted({ shortTime: null }) && !wanted({ access: 'locked' }) && !wanted({ shortVideo: {} }) && !wanted({ videoState: 'filming' }) && !wanted({ quiet: {} }), 'when it is made');
    const sheet = (done) => ({ ...ShareSheet.methods, title: 'A song', quiet: null, shortVideo: null, videoState: null, flight: { short: 16, made: { blob: null }, film: () => ({ done, stop: () => {} }) } });
    const good = sheet(Promise.resolve(new Blob(['x'], { type: 'video/mp4' })));
    await good.makeShort();
    assert(good.shortVideo.url.startsWith('blob:') && good.flight.made.blob && good.quiet === null && good.videoState === null, 'made, kept with the flight, and nothing held');
    URL.revokeObjectURL(good.shortVideo.url);
    const slow = sheet(Promise.reject(Object.assign(new Error('slow'), { name: 'TooSlow' })));
    await slow.makeShort();
    assert(slow.flight.short === null && slow.videoState === null, 'too slow: not offered, with nothing said');
    const stopped = sheet(Promise.reject(new DOMException('stopped', 'AbortError')));
    await stopped.makeShort();
    assert(stopped.flight.short === 16, 'stopped: still to be had');
});
