// The octave kept through a slip of the reading (js/flight-ears.js, octaveHold): what a phone's mic does to an ordinary voice, and what a voice does that must never be held.
import { HOLD, octaveHold, STEP } from '/js/flight-ears.js';
import { flightLine } from '/js/flight-line.js';
import { courseFrom, flight, result, step } from '/js/kite-game.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, test } from './harness.js';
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
