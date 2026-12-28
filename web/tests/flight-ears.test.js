// The octave kept through a slip of the reading (js/flight-ears.js, octaveHold): what a phone's mic does to an ordinary voice, and what a voice does that must never be held.
import { HOLD, octaveHold, STEP, voiceIn } from '/js/flight-ears.js';
import { flightLine } from '/js/flight-line.js';
import { courseFrom, flight, result, step } from '/js/kite-game.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, close, test } from './harness.js';
import { dice, SINGERS, singing } from './made-singers.js';

const heard = (readings) => {
    const hold = octaveHold();
    return readings.map((midi) => hold.hear(midi));
};
const long = (midi, count = 30) => Array(count).fill(midi);

test('flight ears: a few readings an octave or a twelfth out are folded back, in a note and as the next word begins', () => {
    for (const slip of [12, -12, 19, -19, 24]) {
        const inside = heard([...long(55), 55.4 + slip, 55.2 + slip, 55.3 + slip, ...long(55)]);
        assert(inside.every((midi) => Math.abs(midi - 55) < 1), `${slip} in a note: ${inside.slice(28, 36)}`);
        const word = heard([...long(55), null, null, null, null, 54.8 + slip, 55 + slip, ...long(55)]);
        assert(word.every((midi) => midi === null || Math.abs(midi - 55) < 1), `${slip} as a word begins: ${word.slice(28, 40)}`);
    }
});

test('flight ears: an octave that lasts is theirs a tenth of a second later; one they start in, slide to or take after a silence is theirs at once', () => {
    const leapt = heard([...long(55), ...long(67)]);
    assert(leapt.slice(30).findIndex((midi) => midi === 67) === HOLD && Math.abs(HOLD * STEP - 0.1) < 1e-9, `after ${leapt.slice(30).findIndex((midi) => midi === 67)} steps`);
    assert(leapt.slice(30 + HOLD).every((midi) => midi === 67), 'and never held again');
    assert(heard(long(43)).every((midi) => midi === 43), 'the octave they start in');
    const slid = [...long(55), ...Array.from({ length: 24 }, (_, i) => 55 + (i + 1) / 2), ...long(67)];
    assert(heard(slid).every((midi, i) => midi === slid[i]), 'a slide');
    const later = [...long(55), ...long(null, 31), ...long(67)];
    assert(heard(later).every((midi, i) => midi === later[i]), 'after half a second of silence');
    const fifth = [...long(55), ...long(62), ...long(55), ...long(64)];
    assert(heard(fifth).every((midi, i) => midi === fifth[i]), 'and any other leap');
});

/** A flight as it's sung, its readings through the line or, `raw`, straight to the rules: how it ended, and the most the plane was from the voice. */
function sung(course, sing, { raw = false } = {}) {
    const state = flight(course);
    const ear = flightLine(course);
    let [far, found] = [0, null];
    for (let at = 0; !state.done; at += STEP) {
        const { said, was } = sing(at);
        step(state, course, { beat: at / course.secondsPerBeat, midi: raw ? (said === null ? null : Math.round(said * 20) / 20) : ear.hear(at, said), dt: STEP });
        if (was) far = Math.max(far, Math.abs(state.y - was));
        if (found === null && state.octave) found = at;
    }
    return { ...result(state), far, found };
}
const free = async (id) => (await fetch(`/templates/${id}.json`)).json();

test("flight ears: slips in a steady voice no longer throw the plane", async () => {
    const course = courseFrom(await free('twinkle-twinkle-little-star'));
    const slipping = () => {
        const sing = singing(course, SINGERS.good, 2);
        const roll = dice(5);
        let [left, since] = [0, 0];
        return (at) => {
            const midi = sing(at);
            since = midi === null ? 0 : since + 1;
            if (since > 12 && !left && roll() < 0.03) left = 4;
            const said = midi === null ? null : midi + (left ? 12 : 0);
            if (left) left -= 1;
            return { said, was: since > 20 ? midi : null };
        };
    };
    const [before, now] = [sung(course, slipping(), { raw: true }), sung(course, slipping())];
    assert(before.far > 5 && now.far < 2 && now.stars >= before.stars, `${before.far.toFixed(1)} semitones off, now ${now.far.toFixed(1)}`);
});

test('flight ears: an octave in a song counts as it did, in songs that have one, and a singer an octave away is found as fast', async () => {
    const library = (await (await fetch('/tests/templates.json')).json()).map((id) => `/tests/templates/${id}.json`);
    const songs = await Promise.all([...library, ...FREE_SONGS.map((id) => `/templates/${id}.json`)].map(async (path) => (await fetch(path)).json()));
    let leaping = 0;
    const flown = (song, course, singer, octave) => {
        const sing = () => {
            const one = singing(course, singer, 3);
            return (at) => {
                const midi = one(at);
                return { said: midi === null ? null : midi + octave, was: null };
            };
        };
        const [before, now] = [sung(course, sing(), { raw: true }), sung(course, sing())];
        assert(before.stars === now.stars, `${song.id}, ${octave}: ${now.stars} rings for ${before.stars}`);
        assert(before.found === now.found, `${song.id}: the octave found at ${now.found} for ${before.found}`);
    };
    for (const song of songs) {
        const course = courseFrom(song);
        if (course.beats * course.secondsPerBeat > 120) continue; // the long ones tell nothing more
        if (!course.notes.some((note, i) => i && [12, 19].some((far) => Math.abs(Math.abs(note.midi - course.notes[i - 1].midi) - far) < 1.6))) continue;
        leaping += 1;
        flown(song, course, SINGERS.middling, 0);
        if (song.id === 'happy-birthday') for (const octave of [-12, 12]) flown(song, course, SINGERS.good, octave);
    }
    assert(leaping > 12, `${leaping} songs with a leap`);
});

test('flight hold: the paint of a held note names no color twice, which would leave it undrawn', async () => {
    const source = (await (await fetch('/js/flight-held.js')).text()).replace(/\/\/.*/g, '').replace(/\$\{[^}]*\}/g, '1');
    const mains = [...source.matchAll(/void main\(\) \{/g)].map(({ index }) => source.slice(index, source.indexOf('gl_FragColor', index))).filter((body) => body.length > 1000);
    assert(mains.length > 0, 'its paint is found');
    for (const body of mains) {
        const names = [];
        let deep = 0;
        for (const [found, name] of body.matchAll(/[{}]|\b(?:float|vec[234]|int) (\w+)\s*[=;,]/g)) {
            if (found === '{') deep += 1;
            else if (found === '}') deep -= 1;
            else if (deep === 1) names.push(name);
        }
        const twice = names.filter((name, i) => names.indexOf(name) !== i);
        assert(names.length > 20 && !twice.length, `named twice: ${twice.join()}`);
    }
});

// What counts as a voice (voiceIn). Readings made by hand: `[hz, clarity, dBFS]`, one a step.
const A = 220;
const note = (loudness, clarity = 0.99, hz = A) => ({ hz, clarity, loudness });
const nothing = (loudness) => ({ hz: 0, clarity: 0, loudness });
/** A second of the room, `before`, then a hum that swells to `level` and dies away; then `hear(reading, near, learns)` for the song. */
function hummed(level, { room = -70, before = [] } = {}) {
    const voice = voiceIn();
    let at = 0;
    const next = (reading, known, near, learns) => voice.hear(reading, (at += STEP), known, near, learns);
    for (const reading of [...Array(60).fill(nothing(room)), ...before, ...Array(12).fill(nothing(room))]) next(reading);
    for (let i = 0; i < 60; i++) next(note(Math.max(room, level - Math.max(0, 14 - i))));
    return { hear: (reading, near, learns) => next(reading, level, near, learns), limit: voice.limit(level) };
}

test('flight ears: a soft voice is heard where the room is quiet, and a clear one just as it was', () => {
    const soft = hummed(-44, { room: -80 });
    assert(soft.hear(note(-63)) !== null && soft.hear(note(-65)) === null, `20 dB under a soft hum: ${soft.limit}`);
    for (const [what, { limit }] of Object.entries({ 'a loud hum': hummed(-20), 'a room with a hum of its own': hummed(-44, { room: -57 }) })) assert(limit === -50, `${what}: ${limit}`);
    const unknown = voiceIn();
    for (let at = 0; at < 1; at += STEP) unknown.hear(nothing(-80), at, null);
    assert(unknown.hear(note(-51), 1, null) === null && unknown.hear(note(-49), 1.1, null) !== null, 'with no hum to go by, as it was');
    // Every reading of a clear voice, its few unclear moments among them, says what it always did.
    const roll = dice(4);
    const clear = hummed(-24);
    for (let i = 0; i < 3000; i++) {
        const reading = note(-56 + 36 * roll(), roll() < 0.03 ? 0.6 + 0.24 * roll() : 0.9 + 0.1 * roll(), roll() < 0.02 ? A / 2 : A);
        assert((clear.hear(reading, () => note(-20)) !== null) === (reading.clarity >= 0.85 && reading.loudness > -50), `reading ${i}: ${JSON.stringify(reading)}`);
    }
});

test('flight ears: somebody else heard before the song keeps the limit over them, and the hum itself, as it swells, is nobody else', () => {
    const talk = Array.from({ length: 30 }, (_, i) => note(-53 - (i % 5)));
    assert(hummed(-44, { before: talk }).limit === -50, 'a television under them');
    assert(hummed(-44).limit <= -60, 'their hum alone');
    assert(hummed(-44, { before: [note(-55), note(-54)] }).limit <= -60, 'a creak');
});

test('flight ears: a breathy note goes on through its unclear moments, near it and not much softer; beside somebody else it is only what is clear', () => {
    const breathy = (ears) => Array.from({ length: 300 }, (_, i) => ears.hear(note(-30, i % 3 ? 0.72 : 0.9)) !== null);
    const heardOf = (list) => list.slice(100).filter(Boolean).length;
    const alone = hummed(-30);
    assert(heardOf(breathy(alone)) === 200, 'all of it, once it is known for one');
    assert(alone.hear(note(-30, 0.72, A * 1.2)) === null && alone.hear(note(-45, 0.72)) === null && alone.hear(note(-30, 0.6)) === null, 'nor another pitch, a tail, or a noise');
    for (let i = 0; i < 7; i++) alone.hear(nothing(-60));
    assert(alone.hear(note(-30, 0.72)) === null, 'and nothing begins so');
    const beside = heardOf(breathy(hummed(-30, { before: Array(30).fill(note(-52)) })));
    assert(beside > 60 && beside < 70, `beside a television: ${beside} of 200`);
    const loud = heardOf(breathy(hummed(-30, { before: Array.from({ length: 30 }, (_, i) => note(-28, 0.95, 130 + 4 * i)) })));
    assert(loud === beside, `beside somebody talking as loud as they sing: ${loud} of 200`);
    assert(heardOf(breathy(hummed(-30, { before: Array(30).fill(note(-31, 0.95, A / 2)) }))) === 200, 'their own hum before, an octave down, is nobody else');
});

test('flight ears: the starting note out of a speaker teaches nothing of how breathy they are', () => {
    const moments = (ears, count) => Array.from({ length: count }, (_, i) => ears.hear(note(-30, i % 3 ? 0.72 : 0.9)) !== null).filter(Boolean).length;
    const after = (learns) => {
        const ears = hummed(-30);
        moments(ears, 100);
        for (let i = 0; i < 480; i++) ears.hear(note(-40, 0.99), null, learns);
        return moments(ears, 30);
    };
    assert(after(false) === 30 && after(true) < 26, `heard at once: ${after(false)}, and unlearned by the note ${after(true)} of 30`);
});

test('flight ears: a reading at half the pitch is looked at again near the note, in a noisy room; an octave they really drop is theirs', () => {
    const noisy = hummed(-30);
    for (let i = 0; i < 90; i++) noisy.hear(note(-30, 0.9));
    const still = noisy.hear(note(-30, 0.9, A / 2), (low, high) => (assert(low < 57 && high > 57, `${low} to ${high}`), note(-30, 0.8)));
    close(still, 57, 0.01);
    close(noisy.hear(note(-30, 0.9, A / 2), () => note(-30, 0.3)), 45, 0.01);
});
