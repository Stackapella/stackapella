// The singer's own vibrato, as it's sung, for the streamer's wave (js/flight-wave.js).
import { STEP } from '/js/flight-ears.js';
import { flightLine, fly, LEAD, loudnessOf, packLine, unpackLine, FINE } from '/js/flight-line.js';
import { flightWave, VIBRATO } from '/js/flight-wave.js';
import { flight, step, courseFrom, WINDS } from '/js/kite-game.js';
import { VIBRATO_RATE, VIBRATO_WIDTH } from '/js/vibrato.js';
import { assert, test } from './harness.js';

const TURN = 2 * Math.PI;
/** Made-up dice, the same every time. */
const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** `seconds` of a voice, `midi(t)` at each step (null for none), heard as the rules hear it: `[{ t, on, swing, wave }]`. */
function heard(seconds, midi) {
    const wave = flightWave();
    const out = [];
    for (let i = 0; i * STEP < seconds; i++) {
        wave.hear(midi(i * STEP));
        out.push({ t: i * STEP, on: wave.on, swing: wave.swing });
    }
    return Object.assign(out, { wave });
}
const vibrato = (rate, cents, from = 0) => (t) => 67 + (t < from ? 0 : (cents / 100) * Math.sin(TURN * rate * (t - from)));

test('flight wave: a vibrato of 5.5 a second and 50 cents goes into the tail as it is sung, in time with it', () => {
    const voice = vibrato(5.5, 50, 1);
    const out = heard(4, voice);
    assert(out.filter(({ t }) => t < 1).every(({ on }) => on === 0), 'straight until it starts');
    const settled = out.find(({ on }) => on >= 1).t;
    assert(settled < 1.85, `there in ${(settled - 1).toFixed(2)} s`);
    for (const { t, swing } of out.filter((one) => one.t > 2)) assert(Math.abs(swing - (voice(t) - 67)) < 0.06, `at ${t.toFixed(2)}: ${swing.toFixed(2)}, sung ${(voice(t) - 67).toFixed(2)}`);
    // What it says of a moment ago is what it said then: the tail carries it.
    for (const ago of [0.1, 0.33, 0.6]) assert(Math.abs(out.wave.at(ago) - (voice(4 - STEP - ago) - 67)) < 0.08, `${ago} s back along the tail`);
});

test('flight wave: its rate, its width and its unevenness are the singer\'s own', () => {
    for (const [rate, cents] of [[4.7, 30], [5.5, 80], [6.8, 40], [6.2, 110]]) {
        const out = heard(4, vibrato(rate, cents)).filter(({ t }) => t > 1.5);
        const widest = Math.max(...out.map(({ swing }) => swing)) * 100;
        assert(Math.abs(widest - cents) < cents * 0.15 + 3, `${rate} a second, ${cents} cents: ${widest.toFixed(0)}`);
        const ups = out.filter((one, i) => i && out[i - 1].swing < 0 && one.swing >= 0).length;
        assert(Math.abs(ups / 2.5 - rate) < 0.5, `${rate} a second: ${(ups / 2.5).toFixed(1)}`);
    }
});

test('flight wave: a straight tone, a slide, notes one after another, breaths and a tremble leave the tail smooth', () => {
    const roll = dice(7);
    const voices = {
        straight: () => 67 + 0.05 * (roll() - 0.5),
        'a tracker unsure of itself': () => 67 + 0.3 * (roll() - 0.5),
        'a slow drift': (t) => 67 + 0.3 * Math.sin(TURN * 0.7 * t),
        slides: (t) => 60 + 5 * (0.5 - 0.5 * Math.cos(TURN * 0.6 * t)),
        'a tune': (t) => [60, 62, 64, 65, 67, 65, 64, 62][Math.floor(t / 0.3) % 8] + 0.04 * (roll() - 0.5),
        'quick notes a semitone apart': (t) => 64 + (Math.floor(t / 0.17) % 2),
        breaths: (t) => (t % 0.5 < 0.35 ? 67 + 0.05 * (roll() - 0.5) : null),
        tremble: (t) => 67 + 0.25 * Math.sin(TURN * 9 * t),
        wobble: (t) => 67 + 0.9 * Math.sin(TURN * 3.2 * t),
        'an uneven wobble': (t) => 67 + 0.5 * Math.sin(TURN * 3.6 * t + 1.6 * Math.sin(TURN * 0.9 * t)) + 0.3 * Math.sin(TURN * 1.7 * t),
        octaves: (t) => 67 + (Math.floor(t * 9) % 3 ? 0 : 12),
    };
    for (const [name, voice] of Object.entries(voices)) {
        const most = Math.max(...heard(6, voice).map(({ swing }) => Math.abs(swing)));
        assert(most < 0.03, `${name}: ${(most * 100).toFixed(1)} cents in the tail`);
    }
});

test('flight wave: it eases out when the wave stops, and a new note begins again', () => {
    const out = heard(4, (t) => (t < 2 ? vibrato(5.5, 50)(t) : t < 3 ? 67 : 71 + 0.5 * Math.sin(TURN * 5.5 * t)));
    assert(out.find(({ t }) => t > 1.9).on === 1, 'waving');
    assert(out.filter(({ t }) => t > 2.45 && t < 3).every(({ swing }) => Math.abs(swing) < 0.03), 'smooth soon after');
    const jumps = out.slice(1).map((one, i) => Math.abs(one.swing - out[i].swing));
    assert(Math.max(...jumps) < 0.4, `never thrown: ${Math.max(...jumps).toFixed(2)}`);
    assert(out.at(-1).on === 1, 'and on the next note');
});

test('flight wave: a flight kept and sent plays the same tail back, with nothing more in it', () => {
    const { line, hear } = flightLine();
    const [live, again] = [flightWave(), flightWave()];
    const voice = vibrato(5.8, 45);
    const shown = [];
    for (let i = 0; i < 240; i++) {
        live.hear(hear(i * STEP, voice(i * STEP)));
        shown.push(live.swing);
    }
    const sent = unpackLine(packLine(line));
    sent.heard.forEach((reading, i) => {
        again.hear(reading ? reading / FINE : null);
        assert(again.swing === shown[i], `step ${i}`);
    });
    assert(Math.max(...shown) > 0.35, 'with its wave in it');
});

test('flight wave: its numbers are the voice teacher\'s, and the plane can hold still while the tail waves', async () => {
    assert(`${VIBRATO.rate}` === `${VIBRATO_RATE}` && `${VIBRATO.width}` === `${VIBRATO_WIDTH}`, 'js/vibrato.js has the same');
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()), { tolerance: WINDS.breezy });
    const state = flight(course);
    const heights = [];
    for (let i = 0; i < 240; i++) {
        step(state, course, { beat: -1, midi: vibrato(5.5, 80)(i * STEP), dt: STEP });
        if (i > 90) heights.push([state.y, state.y - state.wave.bob]);
    }
    const span = (k) => Math.max(...heights.map((h) => h[k])) - Math.min(...heights.map((h) => h[k]));
    assert(span(0) > 0.4 && span(1) < 0.08, `the rules' height swings ${span(0).toFixed(2)} semitones, the drawn one ${span(1).toFixed(2)}`);
});

test('flight wave: played back, the rules run ahead of the sound and the tail does not', () => {
    const line = { from: 0, heard: Array.from({ length: 300 }, (_, i) => Math.round(vibrato(5.5, 60)(i * STEP) * FINE)) };
    const live = { wave: flightWave() };
    const again = { wave: flightWave() };
    const hears = (state) => (at, midi) => state.wave.hear(midi);
    const flown = fly(again, null, line, hears(again));
    let most = 0;
    for (let i = 0; i < 270; i++) {
        live.wave.hear(line.heard[i] / FINE);
        flown.until(i * STEP + LEAD + 1e-6);
        if (i <= 60) continue;
        for (const ago of [0, 0.1, 0.4]) most = Math.max(most, Math.abs(again.wave.at(ago) - live.wave.at(ago)));
    }
    assert(most < 0.4, `the same tail at the same moment of the song, to within a step of the rules (${most})`);
    assert(again.wave.late === LEAD, 'by just as much as they run ahead');
});

/** `voice(t)` gives `[midi, dB]`; answers each step's slow wave as it leaves the plane, and how full it is. */
const flowOf = (voice, seconds) => {
    const wave = flightWave();
    return Array.from({ length: Math.round(seconds / STEP) }, (_, i) => {
        const [midi, level = null] = voice(i * STEP);
        wave.level = level;
        wave.hear(midi);
        return { t: i * STEP, flow: wave.flow(0), full: wave.full, swing: wave.swing };
    });
};
const span = (seen, from, to, key = 'flow') => {
    const some = seen.filter(({ t }) => t >= from && t < to).map((now) => now[key]);
    return Math.max(...some) - Math.min(...some);
};

test('flight wave: singing brings the tail to life at once, a straight tone too, and a breath leaves it calm', () => {
    const seen = flowOf((t) => [t >= 1 && t < 4 ? 60 : null], 5);
    assert(span(seen, 0, 1) === 0, 'nothing before the first note');
    assert(seen.find(({ full }) => full > 0.4).t - 1 < 0.09, 'alive within a few frames');
    assert(span(seen, 1.5, 4) > 1.2, 'a straight tone flows');
    assert(seen.every(({ swing }) => swing === 0), 'and never as a vibrato');
    assert(span(seen, 4.7, 5) < 0.1, 'calm soon after it stops');
});

test('flight wave: the flow is slower than any vibrato, a held note even, and no step of it a twitch', () => {
    const words = (t) => (t % 0.75 < 0.06 || (t > 5 && t < 5.6) ? null : 60 + 2 * Math.floor((t / 0.75) % 3)); // a word every 0.75 s, a consonant before each
    for (const voice of [() => [62], (t) => [words(t), -30 + 6 * Math.sin(t * 9)]]) {
        const seen = flowOf(voice, 9);
        const turns = seen.filter((now, i) => i > 1 && (now.flow - seen[i - 1].flow) * (seen[i - 1].flow - seen[i - 2].flow) < 0).length;
        assert(turns / 2 / 9 < 2.6, `${turns / 2 / 9} waves a second`);
        const jump = Math.max(...seen.slice(1).map((now, i) => Math.abs(now.flow - seen[i].flow)));
        assert(jump < 0.28, `never a jump: ${jump}`);
    }
    const sung = flowOf((t) => [words(t)], 4.9).filter(({ t }) => t > 0.4);
    assert(sung.every(({ full }) => full > 0.7), 'a consonant is no breath');
});

test("flight wave: a fuller voice makes a fuller wave against the singer's own level, and louder all through gains nothing", () => {
    const at = (level) => flowOf((t) => [60, level + (t > 5 ? 7 : 0)], 6);
    const [quiet, loud] = [at(-48), at(-14)];
    assert(quiet.every((now, i) => Math.abs(now.full - loud[i].full) < 1e-6), 'a quiet singer has the same tail');
    assert(quiet.at(-30).full > quiet[280].full + 0.08, 'and a swell shows');
    assert(loud.every(({ full }) => full <= 1), 'never past its ceiling');
    const unknown = flowOf(() => [60], 3);
    assert(Math.abs(unknown.at(-1).full - quiet[170].full) < 0.02, 'with no level known, it flows as for an ordinary voice');
});

test("flight wave: played back, how full it is comes from the recording that's heard, where in the song it was sung", () => {
    const sampleRate = 8000;
    const samples = Float32Array.from({ length: sampleRate * 3 }, (_, i) => (i < sampleRate * 2 ? 0.05 : 0.4) * Math.sin(i * 0.2));
    const loud = loudnessOf({ samples, sampleRate, at: -1 });
    assert(loud(-1.5) === null && loud(2.5) === null, 'nothing outside it');
    assert(Math.abs(loud(1.5) - loud(0.5) - 18) < 0.5, 'eight times the size is 18 dB');
    const fed = [];
    const state = { done: false, wave: { level: null, late: 0 } };
    const line = { from: 0, heard: new Array(120).fill(60 * FINE) };
    const again = fly(state, {}, line, () => fed.push(state.wave.level));
    again.hears({ samples, sampleRate, at: -1 });
    again.until(1.9);
    assert(fed.at(-1) - fed[20] > 17, 'each step has its own');
    again.hears({ samples, sampleRate, at: -1, mixed: true });
    again.until(1.99);
    assert(fed.at(-1) === null, 'the chords in a sound are not the voice');
});
