// The sound at the end of a flight (js/flight-victory.js): the rings chime the tune's shape as they go up, its last line comes back in bells
// over its own chords, and lands home on the great firework; fuller the more was caught, soft for a quiet song, nothing for no rings.
import { FIRST_LIGHT, LIGHT, READ, RISE, arrives, bellsFor, caughtOn, lastLine, playVictory, victory, victoryOf } from '/js/flight-victory.js';
import { programme } from '/js/flight-world/wonders/farewell.js';
import { chordAt, courseFrom } from '/js/kite-game.js';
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
            assert(of(score, 'chime', 'bell').every((n) => n.midi >= 60 && n.midi <= 105), 'where bells ring');
            const at = of(score, 'chime').map((n) => n.at).filter((t) => t < 2.73).sort((a, b) => a - b);
            assert(at.length <= 30 && at.slice(1).every((t, i) => t - at[i] > 0.035), 'never a buzz');
        }
    }
    const forked = { ...minor, forks: [{ beat: 2, length: 1, midi: 65 }] };
    const caught = caughtOn(forked, { rings: minor.notes.map((_, i) => ({ state: i === 2 ? 'missed' : 'through' })), forks: [{ state: 'through' }] }, [{ x: -0.9 }]);
    assert(caught.length === 7 && caught[2].midi === 65 && caught[0].x === -0.9 && Math.abs(caught[3].x - (6 / 7 - 1)) < 1e-9, JSON.stringify(caught));
    assert(victory({ caught, rings: 7, line: [], home: null }).length === 0, 'a song with no chords has no sound');
});

test('victory: made a piece at a time, played it never clips, home is the top of it, and it leaves the sunrise its quiet', async () => {
    const course = await song();
    const ctx = new OfflineAudioContext(2, 48000 * 9, 48000);
    const bells = bellsFor(ctx, course);
    let pieces = 1;
    while (bells.more()) pieces += 1;
    assert(pieces > 10 && pieces < 40, `${pieces} pieces`);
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
