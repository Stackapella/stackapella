// The birds of Fly the Song (js/flight-birds.js): when one may sing, and that none is ever heard as a voice.
import { aviary, birdsAgain, birdsFor, birdsong, CLIPS, hatch, unsung, VOICELESS } from '/js/flight-birds.js';
import { LIGHT, lightOf } from '/js/flight-victory.js';
import { flightWith } from '/js/flight-world/wonders/moments.js';
import { worldFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { hear, listener } from '/js/listen.js';
import { trackFrame, trackTake, VOICED_CLARITY } from '/js/pitchtrack.js';
import { assert, test } from './harness.js';

/** 24 bars of 4 at 120: three bars sung and one of rest, `rest` beats of it. */
const song = (genre = [], { id = 'a-song', rest = 5 } = {}) => {
    const notes = Array.from({ length: 6 }, (_, i) => Array.from({ length: 4 }, (_, j) => ({ beat: i * 16 + j * ((16 - rest) / 4), length: (16 - rest) / 4, pitch: 60 + j, lyric: 'la' }))).flat();
    const phrases = Array.from({ length: 6 }, (_, i) => [i * 16, i * 16 + 16]);
    return { id, genre, tempo: 120, timeSignature: '4/4', chords: [], sections: [{ phrases }], parts: [{ key: 'tune', melody: true, guide: { notes } }] };
};
const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 3);
const SECONDS = (bird) => CLIPS[bird.clip].seconds;

test('flight birds: in the song only in a long rest, clear of the notes either side, and never one on another', () => {
    const course = courseFrom(song());
    let heard = 0;
    for (const country of seeds) {
        const birds = birdsFor(course, { country }).song.filter(({ at }) => at >= 0);
        heard += birds.length;
        birds.forEach((bird, i) => {
            const [from, to] = [bird.at, bird.at + SECONDS(bird)].map((s) => s / course.secondsPerBeat);
            assert(course.notes.every((note) => to <= note.beat - 0.8 || from >= note.beat + note.length + 0.99), `${country}: ${bird.clip} from ${from} to ${to} is at a note`);
            assert(!i || bird.at - birds[i - 1].at >= 9, `${country}: one after another`);
            assert(VOICELESS.includes(bird.clip), `${bird.clip} is heard as a voice, and a mic is open`);
        });
        assert(birds.length <= 5, `${country}: ${birds.length} is a crowd`);
    }
    assert(heard > seeds.length / 2, `and they do sing: ${heard} in ${seeds.length} flights`);
});

test('flight birds: a breath is no rest, and beside a friend the rests are left to the friend', () => {
    const breaths = courseFrom(song([], { rest: 3 })); // 1.5 s
    const course = courseFrom(song());
    for (const country of seeds) {
        assert(!birdsFor(breaths, { country }).song.some(({ at }) => at >= 0), `${country}: a bird in a breath`);
        assert(!birdsFor(course, { country, alone: false }).song.length, `${country}: a bird over a friend`);
    }
});

test('flight birds: silent by night and in the snow, few by the sea, and the same flight always has the same', () => {
    const genres = { valley: [], winter: ['christmas'], sea: ['sea shanty'], evening: ['lullaby'], mountains: ['classical'] };
    for (const [world, genre] of Object.entries(genres)) {
        const course = courseFrom(song(genre));
        assert(worldFor(course.song) === world, world);
        const from = WORLDS[world].from ?? 0;
        for (const country of seeds) {
            const birds = birdsFor(course, { country });
            assert(JSON.stringify(birds) === JSON.stringify(birdsFor(course, { country })), 'the same again');
            assert(birds.song.every(({ at }) => from + ((1 - from) * at) / (course.beats * course.secondsPerBeat) < 0.6), `${world} ${country}: a bird in the night`);
            assert(birds.grass.every(({ clip }) => VOICELESS.includes(clip)), 'and on the grass, none a voice');
            if (world === 'winter') assert(!birds.grass.length && !birds.song.length && birds.dawn.length === 1, 'snow: one, at sunrise');
            else assert(birds.dawn.length === (world === 'sea' ? 2 : 5) && birds.dawn.every(({ at }) => at >= LIGHT), `${world}: the dawn chorus with the light`);
        }
    }
    const tune = courseFrom(song());
    const lights = flightWith('northern', tune);
    assert(birdsFor(tune, { country: lights }).dawn.every(({ at }) => at >= lightOf(tune, lights)) && lightOf(tune, lights) > LIGHT, 'where the northern lights have the sky first, the birds wait for the morning too');
    const quiet = birdsFor(courseFrom(song()), { quiet: true }).dawn;
    assert(quiet.length === 3 && quiet.every(({ level }) => level < 0.25), 'a quiet song has a quiet morning');
});

test('flight birds: one that was sung through is left out when the flight is watched', () => {
    const birds = [{ clip: 'trill', at: 2 }, { clip: 'trill', at: 6 }];
    const heard = Array.from({ length: 600 }, (_, i) => (i / 60 > 6.3 && i / 60 < 6.6 ? 1200 : 0));
    assert(unsung(birds, { from: 0, heard }).join() === [birds[0]].join() && unsung(birds, { from: -1.6, heard: [] }).length === 2, 'only that one');
});

test('flight birds: the pitch reader never hears a voice in one that may sound while a mic is open, however loud', async () => {
    const ctx = new OfflineAudioContext(1, 1, 48000);
    const buffers = await hatch(ctx);
    assert(Object.keys(CLIPS).every((clip) => Math.abs(buffers.get(clip)?.duration - CLIPS[clip].seconds) < 0.08), [...buffers].map(([name, { duration }]) => `${name} ${duration}`).join());
    const voicedIn = (samples, rate) => {
        let voiced = 0;
        let held = 0;
        let ear = listener();
        for (let end = 2048; end <= samples.length; end += 200) {
            const reading = trackFrame(samples.subarray(end - 2048, end), rate, { minClarity: 0 });
            const clear = reading.hz > 0 && reading.clarity >= VOICED_CLARITY;
            if (clear) voiced += 1;
            ear = hear(ear, { hz: clear ? reading.hz : 0, loudness: reading.loudness }, 200 / rate);
            held = Math.max(held, ear.held);
        }
        return { voiced, held };
    };
    for (const rate of [44100, 48000]) {
        const at = new OfflineAudioContext(1, 1, rate);
        for (const clip of VOICELESS) {
            const whole = await at.decodeAudioData(await (await fetch(CLIPS[clip].file)).arrayBuffer());
            // From as soft as it plays to louder than the file: a phone's speaker beside its own mic.
            for (const loud of [0.1, 0.3, 1, 2]) {
                const samples = whole.getChannelData(0).map((x) => x * loud);
                const { voiced, held } = voicedIn(samples, rate);
                assert(voiced === 0 && held === 0, `${clip} at ${loud}, ${rate} Hz: ${voiced} readings of a voice, held ${held} s`);
                assert(!trackTake(samples, rate).hz.some(Boolean), `${clip} at ${loud}, ${rate} Hz: a note in the take`);
            }
        }
    }
    // The measure is a fair one: the blackbird, which waits for the sunrise, is heard as a voice.
    assert(voicedIn(buffers.get('far').getChannelData(0), buffers.get('far').sampleRate).voiced > 100, 'the reader hears what is there');
});

test('flight birds: on the audio clock at their moment, and silent at once', async () => {
    const rate = 48000;
    const buffers = await hatch(new OfflineAudioContext(1, 1, rate));
    const render = async (then) => {
        const ctx = new OfflineAudioContext(1, 4 * rate, rate);
        const nest = aviary(ctx, buffers, { into: ctx.destination });
        nest.follow([{ clip: 'trill', at: 0.5, level: 1, pan: 0 }, { clip: 'chatter', at: 0.6, level: 1, pan: 0 }, { clip: 'trill', at: 3, level: 1, pan: 0 }], 0);
        const rendered = ctx.suspend(1).then(() => {
            then(nest);
            return ctx.resume();
        });
        const [sound] = await Promise.all([ctx.startRendering(), rendered]);
        const samples = sound.getChannelData(0);
        return (from, to) => samples.slice(from * rate, to * rate).reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    };
    const on = await render(() => {});
    assert(on(0, 0.499) === 0 && on(0.5, 1) > 0.05 && on(1.1, 2) > 0.05, 'from its moment, to its end');
    assert(on(2.6, 4) === 0, 'and one that is not due yet waits to be asked for again');
    const off = await render((nest) => nest.hush());
    assert(off(0.5, 1) > 0.05 && off(1.06, 4) === 0, 'hushed: nothing more, a twentieth of a second on');
    const sung = await render((nest) => nest.follow([], 1, true));
    assert(sung(1.06, 4) === 0, 'and at a voice as well');
});

test('flight birds: on a speaker none is put on the clock until the song is over; with sounds off, none at all', async () => {
    const started = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
        started.push(args[0]);
        return start.apply(this, args);
    };
    try {
        const course = courseFrom(song());
        const country = seeds.find((seed) => birdsFor(course, { country: seed }).song.filter(({ at }) => at >= 0).length > 1);
        const run = async (speaker, allowed = true) => {
            const ctx = new OfflineAudioContext(2, 48000, 48000);
            const birds = birdsong({ context: () => ctx, allowed: () => allowed, speaker: () => speaker });
            await birds.plan(course, { country });
            started.length = 0;
            for (let i = 0; i < 60; i++) birds.waiting(false);
            for (let at = -2; at < course.beats * course.secondsPerBeat; at += 1 / 30) birds.flying(at, false);
            const before = started.length;
            birds.dawn();
            return [before, started.length - before];
        };
        const [onSpeaker, headphones, off] = [await run(true), await run(false), await run(false, false)];
        assert(onSpeaker[0] === 0 && onSpeaker[1] === 5, `a speaker: ${onSpeaker}`);
        assert(headphones[0] > 1 && headphones[1] === 5, `headphones: ${headphones}`);
        // Every note held to its end, and a tenth of a second over: the birds in the rests still sing.
        const ctx = new OfflineAudioContext(2, 48000 * 60, 48000);
        const birds = birdsong({ context: () => ctx, allowed: () => true, speaker: () => false });
        await birds.plan(course, { country });
        started.length = 0;
        const stopped = [];
        const { stop } = AudioScheduledSourceNode.prototype;
        AudioScheduledSourceNode.prototype.stop = function (at) {
            stopped.push(at);
            return stop.call(this, at);
        };
        const seconds = course.beats * course.secondsPerBeat;
        for (let at = 0; at < Math.min(58, seconds); at += 0.1) {
            ctx.suspend(at).then(() => {
                const beat = ctx.currentTime / course.secondsPerBeat;
                birds.flying(ctx.currentTime, course.notes.some((note) => beat >= note.beat && beat < note.beat + note.length + 0.1 / course.secondsPerBeat));
                return ctx.resume();
            });
        }
        await ctx.startRendering().finally(() => (AudioScheduledSourceNode.prototype.stop = stop));
        assert(started.length === headphones[0] && !stopped.length, `sung to the end of every note: ${started.length} of ${headphones[0]} birds, ${stopped.length} cut short`);
        assert(off.join() === '0,0', `sounds off: ${off}`);
        const again = await birdsAgain(new OfflineAudioContext(1, 1, 48000), course, { country, line: { from: 0, heard: [] } });
        assert(again.song.length === birdsFor(course, { country }).song.length && again.buffers.size === 6, 'watched, the same');
    } finally {
        AudioBufferSourceNode.prototype.start = start;
    }
});
