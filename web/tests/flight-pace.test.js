// Fly the Song on a phone (js/flight-pace.js, js/flight-ears.js): the picture steps down when frames keep coming late and never flaps, a
// phone held at 30 a second keeps its whole picture, and the rules get the same reading at the same time however the frames fall.
import { ears, pacer, STEP } from '/js/flight-ears.js';
import { pace, startingTier, TIERS } from '/js/flight-pace.js';
import { courseFrom, flight, result, step } from '/js/kite-game.js';
import { assert, close, test } from './harness.js';

/** Runs `seconds` of frames, each `cost(tier)` long, and returns the tiers it went through. */
function play(p, seconds, cost) {
    const went = [p.tier];
    for (let t = 0; t < seconds; ) {
        const each = cost(p.tier, t);
        t += each;
        const to = p.frame(each);
        if (to !== null) went.push(to);
    }
    return went.join(' ');
}
const vsync = (cost, screen = 1 / 60) => Math.max(1, Math.ceil(cost / screen - 1e-6)) * screen;

test('flight pace: a phone that keeps up is left alone, and one slow moment is no slow phone', () => {
    assert(play(pace(), 60, () => 1 / 60) === '0', 'a steady 60');
    assert(play(pace(), 60, () => 1 / 120) === '0', 'a steady 120');
    let n = 0;
    assert(play(pace(), 60, () => (++n % 150 < 4 ? 0.12 : 1 / 60)) === '0', 'four slow frames every few seconds');
    assert(play(pace(), 30, (tier, t) => (t > 5 && t < 5.9 ? 0.05 : 1 / 60)) === '0', 'one bad second');
});

test('flight pace: a slow phone steps down until it keeps up, and stays there', () => {
    assert(play(pace(), 60, (tier) => vsync([0.03, 0.015, 0.01, 0.008][tier])) === '0 1', 'one step was enough');
    assert(play(pace(), 60, (tier) => vsync([0.06, 0.045, 0.03, 0.015][tier])) === '0 2 3', 'as far as it goes');
    assert(play(pace(), 120, () => 0.1).endsWith(String(TIERS - 1)), 'and no further');
    // Hot after two minutes: it steps down then, and once.
    assert(play(pace(), 240, (tier, t) => vsync(t < 120 ? 0.012 : [0.024, 0.014][tier] ?? 0.01)) === '0 1', 'a phone that heats up');
    // On the edge, a frame in two late: it never goes up and down.
    let n = 0;
    const edge = play(pace(), 120, (tier) => (tier ? 1 / 60 : ++n % 2 ? 1 / 60 : 1 / 30));
    assert(edge === '0 1', `on the edge: ${edge}`);
});

test('flight pace: a phone plainly too slow is smooth again in about two seconds, whenever it is, and one bad second is still let go', () => {
    for (const from of [0, 30]) {
        const p = pace();
        let late = 0;
        let last = null;
        play(p, from + 20, (tier, t) => {
            const each = vsync(t < from ? 0.01 : [0.048, 0.034, 0.014, 0.01][tier]);
            if (each > 0.02) [late, last] = [late + each, t];
            return each;
        });
        assert(p.tier === 2 && last < from + (from ? 2.4 : 1.6), `slow from ${from} s: tier ${p.tier}, ${late.toFixed(2)} s of late frames, the last at ${last?.toFixed(2)}`);
    }
    // Whenever it falls in a look.
    for (const each of [0.034, 0.05, 0.1, 0.2]) for (const long of [0.5, 1]) for (let at = 9; at < 9.8; at += 0.05) assert(play(pace(), 14, (tier, t) => (t > at && t < at + long ? each : 1 / 60)) === '0', `${long} s of ${each} from ${at.toFixed(2)}`);
});

test('flight pace: a screen held at 30 a second keeps its whole picture', () => {
    assert(play(pace({ screen: 1 / 30 }), 60, () => 1 / 30) === '0', 'known from the start: nothing is tried');
    assert(play(pace(), 120, (tier, t) => (t < 20 ? 1 / 60 : 1 / 30)) === '0 1 0', 'switched on in the song: tried once, given back, and left');
    assert(play(pace({ screen: 1 / 30 }), 60, (tier) => [0.05, 1 / 30][tier]) === '0 1', 'and one too slow even for that steps down');
});

test('flight pace: the tier to start on, from what the first view costs', () => {
    assert(startingTier(0.004) === 0 && startingTier(0.016) === 1 && startingTier(0.03) === 2 && startingTier(0.05) === 3, 'dearer, lower');
    assert(startingTier(0.02, 1 / 30) === 0 && startingTier(NaN) === 0, 'more room at 30 a second; unmeasured, everything');
});

test('flight ears: a 60th of a second at a time, whatever the frames do', () => {
    const p = pacer();
    let now = 0;
    const times = p.due(now);
    const gaps = [1 / 60, 1 / 120, 1 / 120, 1 / 30, 0.4, 1 / 60, 0.021, 0.012, 1 / 90, 1 / 90];
    for (let i = 0; i < 400; i++) times.push(...p.due((now += gaps[i % gaps.length])));
    assert(times.every((t, i) => !i || Math.abs(t - times[i - 1] - STEP) < 1e-9), 'every step the same');
    assert(times.at(-1) <= now + 0.0021 && now - times.at(-1) < STEP, 'and never behind');
    assert(p.due(now + 60).length === 1, 'after a long sleep it goes on from where it is');
    assert(p.due(1).length === 1, 'and for another song');
});

test('flight ears: a song flown at 60 frames a second, at 20, and with half-second pauses scores the same', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    const sung = (beat) => {
        const note = [...course.notes].reverse().find((n) => beat - 0.08 >= n.beat);
        return note && beat < 48 ? note.midi + 0.3 * Math.sin(beat * 9) : null;
    };
    const fly = (gap) => {
        const p = pacer();
        const state = flight(course);
        const start = -course.countIn * course.secondsPerBeat;
        for (let now = start, i = 0; !state.done; now += gap(i++)) {
            for (const at of p.due(now)) step(state, course, { beat: at / course.secondsPerBeat, midi: sung(at / course.secondsPerBeat), dt: STEP });
        }
        return result(state);
    };
    const steady = fly(() => 1 / 60);
    assert(steady.stars === 28, `at 60: ${JSON.stringify(steady)}`);
    for (const [name, gap] of [['20 a second', () => 1 / 20], ['120', () => 1 / 120], ['half-second pauses', (i) => (i % 40 === 39 ? 0.5 : 1 / 60)]]) {
        const other = fly(gap);
        assert(other.stars === steady.stars && Math.abs(other.score - steady.score) <= 3, `${name}: ${JSON.stringify(other)} for ${JSON.stringify(steady)}`);
    }
});

test('flight ears: what was sung a moment ago is still there to read, on the audio clock', async () => {
    const context = new OfflineAudioContext(1, 48000 * 2, 48000);
    // A tone that climbs a semitone every tenth of a second: what was sung when is known.
    const osc = context.createOscillator();
    const midi = (t) => 57 + Math.floor(t * 10 + 1e-6);
    for (let i = 0; i < 20; i++) osc.frequency.setValueAtTime(440 * 2 ** ((midi(i / 10) - 69) / 12), i / 10);
    const inputBus = context.createGain();
    osc.connect(inputBus);
    osc.start();
    const engine = { ctx: context, inputBus, mic: { analyser: { fftSize: 2048 } } };
    const heard = ears(engine);
    heard.listen();
    let read = null;
    context.suspend(1.96).then(() => {
        heard.listen();
        read = [0.02, 0.1, 0.4, 0.63, 0.66, 0.9, 1.2].map((age) => [age, context.currentTime - age - 0.021, heard.reading(age)?.midi]);
        read.push([9, 0, heard.reading(9)]);
        return context.resume();
    });
    await context.startRendering();
    const gone = read.pop();
    for (const [age, at, got] of read) {
        const middle = at * 10 - Math.floor(at * 10);
        if (middle > 0.25 && middle < 0.75) close(got, midi(at), 0.35, `${age} s ago`);
        else assert(got === null || Math.abs(got - midi(at)) < 1.6, `${age} s ago, between two notes: ${got}`);
    }
    assert(gone[2] === null && heard.reach() > 1.3, `further back than it keeps: ${heard.reach()}`);
    heard.close();
    assert(heard.reading(0) === null, 'closed');
});

test('flight ears: a voice at -57 dB is read once a soft hum has said how softly they sing, and not before one is asked for', async () => {
    const context = new OfflineAudioContext(1, 48000 * 3, 48000);
    const osc = context.createOscillator();
    osc.frequency.value = 220;
    const inputBus = context.createGain();
    // A second of nothing, a hum at -43 dB, and the song at -57.
    const at = (dB) => Math.SQRT2 * 10 ** (dB / 20);
    inputBus.gain.setValueAtTime(0, 0);
    inputBus.gain.setValueAtTime(at(-43), 1);
    inputBus.gain.setValueAtTime(at(-57), 2);
    osc.connect(inputBus);
    osc.start();
    const engine = { ctx: context, inputBus, mic: { analyser: { fftSize: 2048 } } };
    const heard = ears(engine);
    const read = {};
    const from = (seconds, does) => context.suspend(seconds).then(() => {
        heard.listen();
        does();
        return context.resume();
    });
    from(0.2, () => heard.awaits());
    for (let i = 3; i < 10; i++) from(i / 10, () => heard.reading(0));
    from(1.6, () => (read.hum = heard.reading(0)));
    from(1.8, () => heard.hums(read.hum.loudness));
    from(2.5, () => (read.song = heard.reading(0)));
    from(2.7, () => {
        heard.hums(null);
        read.unknown = heard.reading(0);
    });
    await context.startRendering();
    close(read.hum.loudness, -43, 0.5);
    close(read.song.midi ?? 0, 57, 0.1);
    close(read.song.loudness, -57, 0.5);
    assert(read.unknown.midi === null && read.unknown.hz === 0, "with no hum to go by, the limit is a take's");
    heard.close();
});
