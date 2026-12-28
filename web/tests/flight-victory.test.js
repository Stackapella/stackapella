// The sound at the end of a flight (js/flight-victory.js): the rings chime the tune's shape as they go up, its last line comes back in bells
// over its own chords, and lands home on the great firework; fuller the more was caught, soft for a quiet song, nothing for no rings.
import { everyChime } from '/js/flight-chimes.js';
import { FILMED, FIRST_LIGHT, LANDING, LIGHT, READ, RISE, arrives, bellsFor, caughtOn, lastLine, playVictory, victory, victoryOf } from '/js/flight-victory.js';
import { programme } from '/js/flight-world/wonders/farewell.js';
import { chordAt, courseFrom } from '/js/kite-game.js';
import { fft } from '/js/dsp.js';
import { assert, test } from './harness.js';

const song = async (line) => courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()), { line });
const flown = (course, caught = () => true) => ({ rings: course.notes.map((_, i) => ({ state: caught(i) ? 'through' : 'missed' })), forks: course.forks.map(() => ({ state: 'ahead' })) });
const of = (score, ...kinds) => score.filter((note) => kinds.includes(note.kind));
const pitch = (midi) => ((midi % 12) + 12) % 12;
/** A song made up: `midis` a beat each, over `chords`. */
const made = (midis, chords, beats = midis.length) => ({ notes: midis.map((midi, beat) => ({ beat, length: 1, midi })), forks: [], chords, phrases: [[0, beats]], beats, shift: 0, song: {} });

test('victory: every ring chimes as its firework opens, quicker and quicker, climbing to the home note', async () => {
    const course = await song();
    const rings = course.notes.length;
    const score = victoryOf(course, flown(course));
    const climb = of(score, 'chime').filter((n) => n.at <= RISE * arrives(rings - 1, rings) + 1e-9);
    assert(climb.length === rings, `${climb.length} chimes`);
    climb.forEach((n, i) => assert(Math.abs(n.at - RISE * arrives(i, rings)) < 1e-9, `chime ${i} at ${n.at}`));
    assert(climb[1].at - climb[0].at > 2 * (climb.at(-1).at - climb.at(-2).at), 'the first are heard one by one');
    const mean = (list) => list.reduce((t, n) => t + n.midi, 0) / list.length;
    assert(mean(climb.slice(-5)) - mean(climb.slice(0, 5)) > 9, 'it climbs');
    const home = chordAt(course, course.beats);
    assert(pitch(climb.at(-1).midi) === home[0], 'and ends on the key\'s own note');
    assert(climb[0].pan < -0.5 && climb.at(-1).pan > 0.5, 'from one side of the sky to the other');
});

test('victory: the song\'s last line comes back in its own rhythm and chords, and lands home on the first great firework', async () => {
    const course = await song();
    const line = lastLine(course);
    const all = course.notes.flatMap((n) => n.slide ?? [n]);
    assert(line.length >= 4 && line[0].before === 1 && line.every((n, i) => !i || n.before < line[i - 1].before), JSON.stringify(line));
    const sung = all.map((n) => n.midi).join();
    assert(sung.includes(`${line.map((n) => n.midi).join()},${all.at(-1).midi}`), 'note for note as it was sung');
    const score = victoryOf(course, flown(course));
    const drums = of(score, 'drum').sort((a, b) => a.level - b.level);
    const lands = drums.at(-1).at;
    const opens = programme(1, RISE + READ - FIRST_LIGHT).map((shot) => FIRST_LIGHT + shot.at);
    assert(Math.abs(lands - opens.at(-4)) < 1e-9, `home at ${lands}, the fireworks at ${opens}`);
    assert(LIGHT > opens.at(-1) + 1 && LIGHT < opens.at(-1) + 2.7, `the first light at ${LIGHT}, the last firework, ${opens.at(-1)}, still falling`); // it lives 2.7 s (finale.js)
    const bells = of(score, 'bell').filter((n) => n.at < lands).sort((a, b) => a.at - b.at);
    assert(bells.map((n) => pitch(n.midi)).join() === line.map((n) => pitch(n.midi)).join(), 'the bells play it');
    const home = chordAt(course, course.beats);
    assert(of(score, 'bell').filter((n) => n.at >= lands).every((n) => home.includes(pitch(n.midi))), 'then everything is home');
    assert(of(score, 'strings')[0].steps.at(-1).midis.every((midi) => home.includes(pitch(midi))), 'the strings too');
});

test('victory: the farther you flew, the fuller; a quiet song is never struck hard; none caught, no sound', async () => {
    const course = await song();
    const [every, most, few, one] = [() => true, (i) => i > 3, (i) => i % 4 === 0, (i) => i === 9].map((caught) => victoryOf(course, flown(course, caught)));
    const after = (score) => of(score, 'bell').filter((n) => n.at > of(score, 'drum').at(-1).at + 0.3).length;
    assert(after(every) > after(most) && after(most) > after(few), 'every ring caught has a call of its own');
    assert(of(most, 'air').length === 1 && of(few, 'air').length === 0 && of(few, 'drum').at(-1).level < of(most, 'drum').sort((a, b) => a.level - b.level).at(-1).level, 'most of them is bigger than a few');
    assert(of(few, 'bell').length >= 6 && of(one, 'bell').length >= 6, 'a hard flight still comes home with its tune');
    const quiet = victoryOf(course, flown(course), { quiet: true });
    assert(of(quiet, 'bell', 'drum', 'bang', 'crackle', 'air').length === 0 && of(quiet, 'chime').every((n) => n.level <= 0.65), 'quiet');
    assert(of(victoryOf(course, flown(course), { still: true }), 'bang', 'crackle').length === 0, 'a sky that doesn\'t move has no bangs');
    assert(victoryOf(course, flown(course, () => false)).length === 0, 'none');
});

test('victory: a minor song stays minor, a part of one note still comes home, a long song is no buzz, and a harmony ring keeps its place', async () => {
    const minor = made([69, 71, 72, 74, 72, 71, 69], [{ beat: 0, root: 9, quality: 'min' }, { beat: 5, root: 4, quality: 'maj' }, { beat: 6, root: 9, quality: 'min' }]);
    const climb = of(victoryOf(minor, flown(minor)), 'chime').filter((n) => n.at < 2.8);
    assert(climb.every((n) => [9, 0, 2, 4, 7].includes(pitch(n.midi))), 'minor');
    const drone = made([60, 60, 60, 60, 60], [{ beat: 0, root: 0, quality: 'maj' }]);
    const long = made(Array.from({ length: 300 }, (_, i) => 60 + ((i * 7) % 12)), [{ beat: 0, root: 5, quality: 'dom7' }]);
    for (const course of [minor, drone, long, await song('bass')]) {
        for (const quiet of [false, true]) {
            const score = victoryOf(course, flown(course), { quiet });
            assert(score.every((n) => Object.values(n).every((v) => typeof v !== 'number' || Number.isFinite(v)) && n.at >= 1 && n.at < 7), 'numbers, in their time');
            assert(of(score, 'chime', 'bell').every((n) => n.midi >= 56 && n.midi <= 105), 'where bells ring');
            const at = of(score, 'chime').map((n) => n.at).filter((t) => t < 2.73).sort((a, b) => a - b);
            assert(at.length <= 30 && at.slice(1).every((t, i) => t - at[i] > 0.035), 'never a buzz');
        }
    }
    const forked = { ...minor, forks: [{ beat: 2, length: 1, midi: 65 }] };
    const caught = caughtOn(forked, { rings: minor.notes.map((_, i) => ({ state: i === 2 ? 'missed' : 'through' })), forks: [{ state: 'through' }] }, [{ x: -0.9 }]);
    assert(caught.length === 7 && caught[2].midi === 65 && caught[0].x === -0.9 && Math.abs(caught[3].x - (6 / 7 - 1)) < 1e-9, JSON.stringify(caught));
    assert(victory({ caught, rings: 7, line: [], home: null }).length === 0, 'a song with no chords has no sound');
});

test('victory: a card that lets the sky be seen first has its stars ring on it, and nothing else moves', async () => {
    const course = await song();
    for (const quiet of [false, true]) {
        const now = victoryOf(course, flown(course), { quiet, stars: 3 });
        const later = victoryOf(course, flown(course), { quiet, stars: 3, card: 5.5 });
        const rung = (score) => score.filter((n) => n.star !== undefined).map((n) => n.at);
        assert(rung(now).length === 3 && rung(now)[0] < 6, `${rung(now)}`);
        assert(Math.abs(rung(later)[0] - 6) < 1e-9, `the first rings as the card has come: ${rung(later)}`);
        rung(later).forEach((at, i) => assert(Math.abs(at - rung(later)[0] - (rung(now)[i] - rung(now)[0])) < 1e-9, 'as far apart as ever'));
        const before = (score) => JSON.stringify(score.filter((n) => n.at < rung(now)[0] - 1e-9));
        assert(before(now) === before(later) && now.length === later.length, 'all that comes before them is the same');
        assert(JSON.stringify(victoryOf(course, flown(course), { quiet, card: 5.5 })) === JSON.stringify(victoryOf(course, flown(course), { quiet })), 'no stars, nothing to wait for');
    }
});

test('victory: in a video whose morning is a little later for the lights, the strings come when they always did, so nothing falls silent', async () => {
    const course = await song();
    const strings = (light) => of(victoryOf(course, flown(course), { light, until: light + 8.7 }), 'strings').map(({ at }) => at).sort((a, b) => a - b).at(-1);
    assert(strings(LIGHT + 2) === strings(LIGHT) && strings(LIGHT) === LIGHT - 2, `${strings(LIGHT + 2)}, ${strings(LIGHT)}`);
    assert(of(victoryOf(course, flown(course), { light: LIGHT + 2, until: LIGHT + 10.7 }), 'glow').length === 0 && of(victoryOf(course, flown(course), { light: LIGHT + 6 }), 'glow').length > 0, 'the lights\' own strings only where they have the sky');
});

test('victory: made a piece at a time, played it never clips, home is the top of it, and it leaves the sunrise its quiet', async () => {
    const course = await song();
    const ctx = new OfflineAudioContext(2, 48000 * 9, 48000);
    const bells = bellsFor(ctx, course);
    let pieces = 1;
    while (bells.more()) pieces += 1;
    assert(pieces > 10, `${pieces} pieces`);
    let sources = 0;
    for (const make of ['createOscillator', 'createBufferSource']) {
        const real = ctx[make].bind(ctx);
        ctx[make] = () => ((sources += 1), real());
    }
    const score = victoryOf(course, flown(course));
    playVictory(ctx, score, 0, bells);
    assert(sources < 150, `${sources} sounding things`);
    const sound = await ctx.startRendering();
    const sides = [0, 1].map((side) => sound.getChannelData(side));
    const over = (from, to, how) => Math.max(...sides.map((data) => how(data.subarray(from * 48000, to * 48000))));
    const peak = (from, to) => over(from, to, (part) => part.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    const power = (from, to) => over(from, to, (part) => Math.sqrt(part.reduce((t, v) => t + v * v, 0) / part.length));
    assert(peak(0, 0.99) < 1e-6, 'nothing before the first star');
    assert(peak(0, 9) > 0.3 && peak(0, 9) < 0.85, `peak ${peak(0, 9)}`);
    assert(power(4.12, 4.6) > 1.5 * power(1.2, 2.8) && power(4.12, 4.6) > power(5.6, 6.2), 'home is the top of it');
    assert(power(LIGHT, LIGHT + 0.5) < 0.1 * power(4.12, 4.6), `as the light comes, and the first bird: ${power(LIGHT, LIGHT + 0.5)} after ${power(4.12, 4.6)}`);
    assert(peak(8, 9) < 0.01, `the sunrise: ${peak(8, 9)}`);
});

// The music judge, 2026-12-27: in C, Twinkle's own key and everybody's first, a fifth of what's heard as it lands was between 2 and 5 kHz, and in D a thirtieth.
test('victory: home is as warm in every key: under a tenth of what is heard as it lands is where a sound is shrill', async () => {
    const twinkle = await (await fetch('/templates/twinkle-twinkle-little-star.json')).json();
    const [RATE, N] = [24000, 8192];
    const heard = (f) => (12194 ** 2 * f ** 4) / ((f ** 2 + 20.6 ** 2) * Math.sqrt((f ** 2 + 107.7 ** 2) * (f ** 2 + 737.9 ** 2)) * (f ** 2 + 12194 ** 2)); // as the ear weighs it
    for (let shift = -6; shift < 6; shift++) {
        const course = courseFrom(twinkle, { shift });
        const score = victoryOf(course, { rings: course.notes.map(() => ({ state: 'through' })), forks: [] }, { stars: 3, card: 4 });
        const lands = Math.max(...score.filter(({ kind }) => kind === 'drum').map(({ at }) => at));
        const ctx = new OfflineAudioContext(1, Math.ceil(RATE * (lands + 1.4)), RATE);
        playVictory(ctx, score.filter(({ at }) => at < lands + 1.4), 0, bellsFor(ctx, course));
        const data = (await ctx.startRendering()).getChannelData(0);
        let [shrill, all] = [0, 0];
        for (let from = lands; from < lands + 1; from += 0.2) {
            const re = Float64Array.from({ length: N }, (_, i) => (data[Math.round(from * RATE) + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)));
            const im = new Float64Array(N);
            fft(re, im);
            for (let i = 8; i < N / 2; i++) {
                const f = (i * RATE) / N;
                const power = (re[i] ** 2 + im[i] ** 2) * heard(f) ** 2;
                all += power;
                if (f > 2000 && f < 5000) shrill += power;
            }
        }
        assert(shrill < all / 10, `${shift}: ${((100 * shrill) / all).toFixed(0)}% from 2 to 5 kHz`);
    }
});

test('victory: a slow phone makes a bell over several frames, never the whole of one in a frame it has no time for, and it is the same bell', async () => {
    const course = await song();
    const make = (each) => {
        const bells = bellsFor(new OfflineAudioContext(2, 48000, 48000), course, { rings: true });
        const clock = performance.now;
        let ms = 0;
        performance.now = () => (ms += each); // a clock on which any step takes that long
        let calls = 1;
        try {
            while (bells.more()) calls += 1;
        } finally {
            performance.now = clock;
        }
        return { bells, calls };
    };
    const [quick, slow] = [make(0), make(10)];
    assert(slow.calls > 3 * quick.calls && slow.calls < 600, `${quick.calls} frames, and ${slow.calls}`);
    const same = (a, b) => [0, 1].every((side) => side >= a.numberOfChannels || a.getChannelData(side).every((x, i) => x === b.getChannelData(side)[i]));
    const midi = course.notes[0].midi;
    const asked = bellsFor(new OfflineAudioContext(2, 48000, 48000)); // begun before its song is known
    asked.more(0); // one half made, and another asked for
    asked.goesWith(course, { rings: true });
    const first = everyChime(course)[0];
    for (const of of [slow.bells, asked]) assert(same(quick.bells.ring(first), of.ring(first)), 'a ring\'s chime');
    assert(same(quick.bells.get('hall').buffer, slow.bells.get('hall').buffer) && same(quick.bells.get('hall').buffer, asked.get('hall').buffer), 'the room');
    assert(asked.ring(midi) === asked.ring(midi) && asked.get('hall') === asked.get('hall'), 'and each is made once');
});

test('victory: made a few notes with each frame, it is the same sound, and each note is made before its time', async () => {
    const course = await song();
    const score = victoryOf(course, flown(course));
    const played = async (slowly) => {
        const ctx = new OfflineAudioContext(2, 48000 * 9, 48000);
        const bells = bellsFor(ctx, course);
        while (bells.more());
        let made = 0;
        for (const kind of ['createOscillator', 'createBufferSource']) {
            const real = ctx[kind].bind(ctx);
            ctx[kind] = () => ((made += 1), real());
        }
        // By a clock on which any note takes too long, so how fast this computer is says nothing: only what's due soon is made at once.
        const clock = performance.now;
        let ms = 0;
        performance.now = () => (ms += 10);
        let stop;
        try {
            stop = playVictory(ctx, score, 0, bells, { slowly });
        } finally {
            performance.now = clock;
        }
        const first = made;
        // A frame of the picture each half a second of the sound: as slow as it gets. No time to spare in any of them, so only what's due is made.
        for (let at = 0.5; slowly && at < 9; at += 0.5) ctx.suspend(at).then(() => (stop.more(0), ctx.resume()));
        const sound = await ctx.startRendering();
        return { first, made, sides: [0, 1].map((side) => sound.getChannelData(side)) };
    };
    const [whole, slow] = [await played(false), await played(true)];
    assert(slow.first < whole.made / 2 && slow.made === whole.made, `${slow.first} at once, ${slow.made} of ${whole.made} in all`);
    const apart = Math.max(...whole.sides.map((data, side) => data.reduce((most, v, i) => Math.max(most, Math.abs(v - slow.sides[side][i])), 0)));
    assert(apart < 2e-3, `${apart} apart`);
});

test('victory: stopped, it is silent in a fifth of a second', async () => {
    const course = await song();
    const ctx = new OfflineAudioContext(2, 48000 * 6, 48000);
    const bells = bellsFor(ctx, course);
    const stop = playVictory(ctx, victoryOf(course, flown(course)), 0, bells);
    ctx.suspend(4.5).then(() => {
        stop();
        ctx.resume();
    });
    const data = (await ctx.startRendering()).getChannelData(0);
    const peak = (from, to) => data.subarray(from * 48000, to * 48000).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert(peak(4.2, 4.5) > 0.05 && peak(4.7, 6) < 1e-6, `after: ${peak(4.7, 6)}`);
});

test('victory: under the northern lights the home chord is held, one voice at a time, with a few glints in it, until the morning; without them nothing is changed', async () => {
    const course = await song();
    const all = flown(course);
    const plain = JSON.stringify(victoryOf(course, all));
    assert(!of(JSON.parse(plain), 'glow').length && JSON.stringify(victoryOf(course, all, { light: LIGHT })) === plain, 'a morning that comes as always sounds as always');
    // Any key, major and minor, a quiet song too, in the game's wait and the film's.
    for (let root = 0; root < 12; root++) for (const third of [3, 4]) for (const quiet of [false, true]) for (const [light, fullest] of [[LIGHT + 4], [LIGHT + 6], [LIGHT + 3.6, LIGHT + 1.4]]) {
        const told = `root ${root}, third ${third}, ${quiet ? 'quiet, ' : ''}light at ${light}`;
        const flight = { caught: [60, 62, 64].map((midi, i) => ({ midi, x: i - 1 })), rings: 3, line: [], home: [root, root + third, root + 7].map(pitch), quiet };
        const score = victory({ ...flight, light, fullest });
        const lights = of(score, 'glow');
        assert(JSON.stringify(score.filter((n) => n.kind !== 'glow' && !n.lights)) === JSON.stringify(victory(flight)), `${told}: the rest is as it was`);
        assert(lights.length === 9 && lights.every((n) => n.midi >= 50 && n.midi <= 92), `${told}: never a rumble, never shrill: ${lights.map((n) => n.midi)}`);
            assert(lights.filter((n) => n.midi >= 56 && n.midi < 74).length >= 3, `${told}: a body a phone can play: ${lights.map((n) => n.midi)}`);
            const glints = score.filter((n) => n.lights);
            const rung = victory({ ...flight, caught: flight.caught }).filter((n) => n.kind !== 'strings').map((n) => n.midi);
            assert(glints.length > 3 && glints.every((n) => n.at > LIGHT + 0.5 && n.at < light && rung.includes(n.midi) && flight.home.includes(pitch(n.midi))), `${told}: glints of the chord, on bells there are already: ${glints.map((n) => n.midi)}`);
        const heard = (at) => lights.filter(({ level }) => at > level[0][0] && at < level.at(-1)[0]);
        for (const { midi, at, level } of lights) {
            assert(level.every(([when], i) => !i || when > level[i - 1][0]) && at === level[0][0] && level[0][1] === 0 && level.at(-1)[1] === 0, `${told}: from nothing to nothing: ${JSON.stringify(level)}`);
            if (!flight.home.includes(pitch(midi))) assert(level.at(-1)[0] < light - 0.5, `${told}: the one that leans has given way before the morning`);
        }
        assert(new Set(lights.map((n) => n.at)).size === 9, `${told}: one at a time`);
        // No two a half step apart.
        for (let at = LIGHT - 1; at < light; at += 0.25) heard(at).forEach((a) => heard(at).forEach((b) => assert(Math.abs(a.midi - b.midi) !== 1, `${told}: a clash at ${at}`)));
        assert(heard(light).length > 3 && !heard(light + 3.1).length, `${told}: it reaches the morning, and leaves it to itself`);
    }
    // A video: the strings of its morning come in under them, and it still ends on its own chimes.
    const [now, later] = [[LIGHT, 19.4], [LIGHT + 6, 25.4]].map(([light, until]) => victoryOf(course, all, { light, until }));
    const morning = (score) => of(score, 'strings')[1].level;
    assert(morning(now).every(([at, v], i) => Math.abs(at + 6 - morning(later)[i][0]) < 1e-9 && v === morning(later)[i][1]), `${JSON.stringify(morning(later))}`);
    assert(Math.abs(of(later, 'chime').at(-1).at - of(now, 'chime').at(-1).at - 6) < 1e-9, 'its last chimes with the end');
});

test('victory: tuned toward the singer, everything with a note goes with them, the strings under the northern lights too', async () => {
    const course = await song();
    const score = victoryOf(course, flown(course), { light: LIGHT + 4 });
    const tuningOf = (cents) => {
        const ctx = new OfflineAudioContext(2, 48000, 48000);
        const made = [];
        for (const kind of ['createOscillator', 'createBufferSource']) {
            const create = ctx[kind].bind(ctx);
            ctx[kind] = () => made[made.push(create()) - 1];
        }
        const bells = bellsFor(ctx, course);
        const before = made.length;
        playVictory(ctx, score, 0, bells, { cents });
        return made.slice(before).map((one) => (one.detune?.value ?? 0) + 1200 * Math.log2(one.playbackRate?.value ?? 1));
    };
    const [straight, tuned] = [tuningOf(0), tuningOf(30)];
    const went = tuned.map((cents, i) => Math.round(cents - straight[i]));
    const sounds = score.filter(({ kind }) => kind === 'glow').length;
    const left = went.filter((cents) => cents !== 30).length;
    const noteless = score.filter(({ kind }) => ['bang', 'crackle', 'air', 'glow'].includes(kind)).length; // a glow's own breath has no note
    assert(sounds && straight.length === tuned.length && left === noteless, `${left} left behind, ${noteless} of them without a note`);
});

test('victory: the northern lights are far softer than home, slow, without a click, and gone with the morning', async () => {
    const course = await song();
    const light = LIGHT + 4;
    const played = async (score) => {
        const ctx = new OfflineAudioContext(2, 48000 * 15, 48000);
        playVictory(ctx, score, 0, bellsFor(ctx, course));
        const sound = await ctx.startRendering();
        return [0, 1].map((side) => sound.getChannelData(side));
    };
    const score = victoryOf(course, flown(course), { light });
    const [whole, alone] = [await played(score), await played(of(score, 'glow'))];
    const power = (sides, from, to) => Math.max(...sides.map((data) => Math.sqrt(data.subarray(from * 48000, to * 48000).reduce((t, v) => t + v * v, 0) / ((to - from) * 48000))));
    const home = power(whole, 4.12, 4.6);
    const held = power(alone, LIGHT + 2, light);
    assert(held > 0.2 * home && held < 0.6 * home, `held at ${(held / home).toFixed(3)} of home`);
    for (let at = 5; at < 14; at += 0.1) assert(Math.abs(power(alone, at + 0.1, at + 0.2) - power(alone, at, at + 0.1)) < 0.3 * held, `nothing sudden at ${at}`);
    for (const data of alone) for (let i = 1; i < data.length; i++) if (Math.abs(data[i] - data[i - 1]) > 0.02) throw new Error(`a click at ${i / 48000}`);
    assert(power(alone, 14.5, 15) < 1e-3 * home, 'gone');
});

test('victory: as they land it is 3 to 4 dB softer; in the video only the rings going up are louder, by 1 to 3 dB, and still under home, with nothing near clipping', async () => {
    const course = await song();
    const score = victoryOf(course, flown(course));
    const played = async (how) => {
        const ctx = new OfflineAudioContext(2, 48000 * 8, 48000);
        playVictory(ctx, score, 0, bellsFor(ctx, course), how);
        return (await ctx.startRendering()).getChannelData(0);
    };
    const [before, landing, filmed] = [await played({}), await played({ loud: LANDING }), await played({ rising: FILMED })];
    const db = (samples, from = 0, to = 8) => 10 * Math.log10(samples.subarray(from * 48000, to * 48000).reduce((sum, v) => sum + v * v, 0) / ((to - from) * 48000));
    const down = db(landing) - db(before);
    const rings = db(filmed, 1.3, 2.5) - db(before, 1.3, 2.5);
    const home = db(filmed, 4.5, 6) - db(before, 4.5, 6);
    assert(down < -3 && down > -4 && rings > 1 && rings < 3 && Math.abs(home) < 0.3, `${down.toFixed(1)}, ${rings.toFixed(1)}, ${home.toFixed(1)} dB`);
    assert(db(filmed, 1.3, 2.5) < db(filmed, 4.1, 5) - 3, 'home is still the top of it');
    const top = filmed.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    assert(top < 10 ** (-1 / 20), `${top}`);
});
