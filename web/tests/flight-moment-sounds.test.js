// What a rare moment sounds like (js/flight-moment-sounds.js): a ring caught while it's there rings a few tones of the chord, never the note
// being sung or the next, and the end's bells say it once the tune is home, inside the end as it always was.
import { figureOf, ringTones, SOUNDS, soundsOf, SUNRISE } from '/js/flight-moment-sounds.js';
import { bellsFor, playVictory, READ, RISE, victoryOf } from '/js/flight-victory.js';
import { flightWith, MOMENTS, momentsFor } from '/js/flight-world/wonders/moments.js';
import { worldFor } from '/js/flight-world/worlds.js';
import { chimePitch, chordAt, courseFrom, everyNote } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = async (line) => courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()), { line });
const pitch = (midi) => ((midi % 12) + 12) % 12;
const all = () => true;
const flown = (course, caught = all) => ({ rings: course.notes.map((_, i) => ({ state: caught(i) ? 'through' : 'missed' })), forks: course.forks.map(() => ({ state: 'ahead' })) });
const ENDS = [...new Set(Object.values(SOUNDS).map(({ end }) => end).filter((end) => end && end !== SUNRISE))];

test('moment sounds: each is of a moment there is, rung only while it is there, and silent when its picture did not come', async () => {
    const course = await song();
    const world = worldFor(course.song);
    for (const [name, { ring = 0, end = null }] of Object.entries(SOUNDS)) {
        assert(MOMENTS[name], `${name} is a moment`);
        const flight = flightWith(name, course);
        if (flight === null) continue;
        const one = momentsFor(world, course, flight).find((m) => m.name === name);
        const sounds = soundsOf(course, flight, all);
        assert(sounds.ring((one.from + Math.min(one.to, course.beats)) / 2) === ring, `${name} goes ${ring}`);
        assert(one.tier === 'often' || sounds.end === end, `${name} at the end: ${sounds.end}`);
        assert(JSON.stringify(sounds) === JSON.stringify(soundsOf(course, flight, all)), 'the same every time');
        const missing = soundsOf(course, flight, (other) => other !== name);
        assert(missing.end === null && missing.ring(one.beat) === 0, `${name} without its picture`);
    }
    for (let flight = 0; flight < 300; flight++) if (!momentsFor(world, course, flight).some(({ name }) => SOUNDS[name])) {
        const sounds = soundsOf(course, flight, all);
        assert(sounds.end === null && sounds.ring(9) === 0, `flight ${flight} has none, and sounds as it did`);
    }
    assert(soundsOf(course, null, all).end === null, 'no flight, no moment');
});

test('moment sounds: a ring rings up to three tones of the chord, never the note sung nor the next, and the chime it had is among them', async () => {
    for (const course of [await song(), await song('bass')]) {
        const notes = everyNote(course.notes);
        let more = 0;
        for (const note of course.notes) for (const streamers of [0, 1, 2, 5, 12]) {
            const usual = chimePitch(course, note.beat, streamers);
            const plain = ringTones(course, note.beat, streamers);
            assert(usual === null ? !plain.length : plain.length === 1 && plain[0].midi === usual && plain[0].after === 0, 'as it was with nothing there');
            for (const way of [-1, 1]) {
                const tones = ringTones(course, note.beat, streamers, way);
                if (usual === null) { assert(!tones.length, 'silent where it was silent'); continue; }
                more += tones.length > 1;
                const at = notes.findIndex((n) => n.beat === note.beat);
                const near = [note, course.notes[course.notes.indexOf(note) + 1]].filter(Boolean).flatMap((n) => everyNote([n])).map((n) => pitch(n.midi));
                assert(at >= 0 && tones.every(({ midi }) => !near.includes(pitch(midi)) && chordAt(course, note.beat).includes(pitch(midi))), `${tones.map((t) => t.midi)} by ${near}`);
                assert(tones.some(({ midi }) => midi === usual) && tones.length <= 3 && tones.every(({ midi }) => midi <= 103), `${tones.map((t) => t.midi)} with ${usual}`);
                assert(tones.slice(1).every((tone, i) => (tone.midi - tones[i].midi) * way > 0 && tone.after > tones[i].after), 'one way');
                assert(tones.at(-1).after <= 0.2, 'over in a moment');
            }
        }
        assert(more > 0, 'more than one, mostly');
    }
});

test('moment sounds: the end\'s figure is in the home chord, after the tune is home and every call has rung, and no longer than the end was', async () => {
    const course = await song();
    const home = chordAt(course, course.beats);
    for (const quiet of [false, true]) for (const caught of [all, (i) => i % 4 === 0]) {
        const before = victoryOf(course, flown(course, caught), { quiet });
        for (const moment of ENDS) {
            const score = victoryOf(course, flown(course, caught), { quiet, moment });
            const own = score.filter((note) => note.moment);
            assert(own.length === figureOf(moment, { at: 0, low: 62, minor: false }).length && own.length >= 3, moment);
            const rest = score.filter((note) => !note.moment);
            assert(rest.every((note) => before.some((was) => JSON.stringify(was) === JSON.stringify(note))), 'the rest as it was');
            const struck = rest.filter(({ kind }) => ['bell', 'chime', 'drum', 'bang'].includes(kind)).map(({ at }) => at);
            assert(own[0].at > Math.max(...struck), `${moment} from ${own[0].at}, the rest till ${Math.max(...struck)}`);
            assert(own.every(({ at }) => at < 7), `${moment} is over in the end's own time: ${own.at(-1).at}`);
            assert(own.every(({ midi }) => home.includes(pitch(midi)) && midi >= 60 && midi <= 103), `${moment}: ${own.map((n) => n.midi)}`);
        }
    }
    assert(victoryOf(course, flown(course, () => false), { moment: 'storm' }).length === 0, 'no ring caught, no sound');
});

test('moment sounds: played, the end is no louder than it was, and the figure is heard', async () => {
    const course = await song();
    const RATE = 44100;
    const play = async (quiet, moment) => {
        const ctx = new OfflineAudioContext(2, RATE * 10, RATE);
        playVictory(ctx, victoryOf(course, flown(course), { quiet, moment }), 0, bellsFor(ctx, course, { quiet, moment }));
        return (await ctx.startRendering()).getChannelData(0);
    };
    const peak = (data) => data.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    const power = (data, from, to) => Math.sqrt(data.slice(from * RATE, to * RATE).reduce((sum, v) => sum + v * v, 0) / ((to - from) * RATE));
    for (const quiet of [false, true]) {
        const before = await play(quiet, null);
        for (const moment of ENDS) {
            const after = await play(quiet, moment);
            assert(peak(after) <= peak(before) + 0.02, `${moment}: ${peak(after)}, before ${peak(before)}`);
            const [was, is] = [power(before, 5.8, 7.4), power(after, 5.8, 7.4)];
            assert(quiet || is > was * 1.15, `${moment} is heard: ${is}, before ${was}`);
            assert(power(after, 9, 10) < 0.01, `${moment} has gone by nine seconds`);
        }
    }
});

test('moment sounds: what goes up with the sun waits for it, and a longer video is carried into the dawn and fades with the picture', async () => {
    const course = await song();
    const home = chordAt(course, course.beats);
    const light = RISE + READ;
    for (const quiet of [false, true]) {
        const before = victoryOf(course, flown(course), { quiet });
        const dawn = victoryOf(course, flown(course), { quiet, moment: SUNRISE });
        assert(dawn.slice(0, before.length).every((note, i) => JSON.stringify(note) === JSON.stringify(before[i])), 'the end first, as it was');
        assert(dawn.length === before.length + 4 && dawn.slice(before.length).every((note) => note.at > light && home.includes(pitch(note.midi))), 'then, with the light, its own');
        assert(victoryOf(course, flown(course), { quiet, until: 9 }).length === before.length, 'a short video ends as it did');
        const ctx = new OfflineAudioContext(2, 44100 * 14, 44100);
        const score = victoryOf(course, flown(course), { quiet, until: 13 });
        playVictory(ctx, score, 0, bellsFor(ctx, course, { quiet, until: 13 }));
        const data = (await ctx.startRendering()).getChannelData(0);
        const power = (from, to) => Math.sqrt(data.slice(from * 44100, to * 44100).reduce((sum, v) => sum + v * v, 0) / ((to - from) * 44100));
        const parts = [8, 9, 10, 11].map((at) => power(at, at + 1));
        assert(parts.every((v) => v > 0.002), `never silent before the end: ${parts}`);
        assert(Math.max(...parts) < power(4, 6) * 0.6, `softer than home: ${parts}, ${power(4, 6)}`);
        assert(power(12.8, 13) < parts[3] * 0.25 && power(13.1, 14) < 0.002, `gone with the picture: ${power(12.8, 13)}, ${power(13.1, 14)}`);
    }
});
