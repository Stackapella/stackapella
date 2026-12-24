// A flight heard as a round (js/flight-round.js, docs/fly-replay-plan.md "As a round"): which songs and parts go as one, that their own voice comes in behind itself in its own
// time, holding nothing but the voice, that the two finish together, and that the second plane flies what's heard. A made-up voice.
import { comesIn, inAll, planeBehind, roundIn } from '/js/flight-round.js';
import { packLine } from '/js/flight-line.js';
import { player } from '/js/flight-music-play.js';
import { RULES } from '/js/kite-game.js';
import { assert, close, test } from './harness.js';

const RATE = 24000;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const songOf = async (id) => (await fetch(`/templates/${id}.json`)).json();
const spbOf = (song) => 60 / song.tempo;

/** The tune as someone sang it at `time(beat)`, `off` semitones from it, with the count-in's clicks and its first note caught by the mic before they begin, as on a speaker. */
function sungBy(song, time, off = 0) {
    const notes = song.parts.find((part) => part.melody).guide.notes.map(({ beat, length, pitch }) => ({ beat, length, midi: pitch }));
    const [at, last] = [-3, notes.at(-1)];
    const samples = new Float32Array(Math.ceil((time(last.beat + last.length) + 1 - at) * RATE));
    const heard = Array(Math.ceil((time(last.beat + last.length) + 1.6) * 60)).fill(0);
    let turn = 0;
    for (const { beat, length, midi } of notes) {
        const [from, to] = [time(beat), time(beat + length) - 0.04];
        for (let k = Math.round((from - at) * RATE); k < (to - at) * RATE; k++) {
            turn += hz(midi + off) / RATE;
            const t = k / RATE + at;
            samples[k] = 0.12 * Math.max(0, Math.min(1, (t - from) / 0.03, (to - t) / 0.05)) * (Math.sin(2 * Math.PI * turn) + 0.5 * Math.sin(4 * Math.PI * turn) + 0.25 * Math.sin(6 * Math.PI * turn));
        }
        for (let n = Math.round((from + 0.02 + 1.6) * 60); n < (to - 0.01 + 1.6) * 60; n++) heard[n] = Math.round((midi + off) * 20);
    }
    for (const second of [-2, -1.5, -1, -0.5]) for (let i = 0; i < 0.2 * RATE; i++) samples[Math.round((second - at) * RATE) + i] += 0.3 * Math.exp(-i / 400) * Math.sin((2 * Math.PI * 1500 * i) / RATE);
    return { notes, recording: { samples, sampleRate: RATE, at }, line: { from: -1.6, heard } };
}
/** Its voice again, as the game asks for it. */
function twice(song, sung, round) {
    const job = { notes: [], secondsPerBeat: spbOf(song), from: -2, to: round.ends + 2, rate: 32000, sung: sung.notes.map((note) => ({ ...note, midi: note.midi, br: note.beat % 4 === 0 })), perBar: 2, pickup: 0, follows: true };
    const { recording, line } = sung;
    return player().make({ ...job, recording, line, again: recording, round });
}
const level = ({ samples: [left], sampleRate, at }, from, to) => {
    const piece = left.subarray(Math.max(0, Math.round((from - at) * sampleRate)), Math.max(0, Math.round((to - at) * sampleRate)));
    return Math.sqrt(piece.reduce((sum, x) => sum + x * x, 0) / Math.max(1, piece.length));
};
function pitchAt({ samples: [left], sampleRate, at }, second, near) {
    const from = Math.round((second - at) * sampleRate);
    let [best, period] = [0, 1];
    for (let p = Math.floor(sampleRate / hz(near + 1.5)); p <= sampleRate / hz(near - 1.5); p++) {
        let [xy, xx, yy] = [0, 1e-9, 1e-9];
        for (let i = 0; i < 1200; i++) [xy, xx, yy] = [xy + left[from + i] * left[from + i + p], xx + left[from + i] ** 2, yy + left[from + i + p] ** 2];
        const alike = xy / Math.sqrt(xx * yy);
        if (alike > best) [best, period] = [alike, p];
    }
    return { midi: 69 + 12 * Math.log2(sampleRate / period / 440), clean: best };
}

test('round: Row goes as one for whoever flew the tune, two bars later, and no other song or part does', async () => {
    const [row, grace] = await Promise.all(['row-row-row', 'amazing-grace'].map(songOf));
    const { part, after, ends } = roundIn(row, null);
    assert(part === 'alto' && after === 4 && ends === 48, JSON.stringify({ part, after, ends }));
    assert(roundIn(row, 'soprano')?.part === 'alto' && roundIn(row, 'alto') === null && roundIn(row, 'bass') === null && roundIn(grace, null) === null, 'the tune of a round, and nothing else');
});

test('round: sung over their own voice, the part that comes in next is the one to sing, whoever sings it', async () => {
    const [row, grace] = await Promise.all(['row-row-row', 'amazing-grace'].map(songOf));
    assert(comesIn(row, ['soprano']) === 'alto' && comesIn(row, ['soprano', 'alto']) === 'tenor' && comesIn(row, ['soprano', 'alto', 'tenor']) === 'bass', 'one after another');
    assert(comesIn(row, ['soprano', 'alto', 'tenor', 'bass']) === null && comesIn(row, ['alto']) === null && comesIn(grace, ['soprano']) === null, 'nothing after the last, nor before the tune, nor in a song that is no round');
});

test('round: their voice comes in behind itself where they are by then, with no count-in in it, and stops as they finish', async () => {
    const row = await songOf('row-row-row');
    const round = roundIn(row, null);
    const time = (beat) => beat * spbOf(row) + 0.1 + 0.08 * Math.sin(beat / 7); // behind, and never steady
    const sung = sungBy(row, time, -0.3);
    const { her, why } = twice(row, sung, round);
    assert(her, `not made: ${why}`);
    close(her.at, time(4), 0.3, 'in at the second line');
    const loud = level(her, time(4), time(8));
    assert(loud > 0.02, `heard: ${loud}`);
    assert(level(her, -3, time(4) - 0.05) < loud / 50, 'nothing before it: no click, no first note');
    for (const note of sung.notes.filter(({ beat, length }) => length > 0.6 && beat + 4 < round.ends)) {
        const found = pitchAt(her, time(note.beat + 4 + note.length * 0.4), note.midi - 0.3);
        close(found.midi, note.midi - 0.3, 0.15, `beat ${note.beat}, four later`);
        assert(found.clean > 0.95, `beat ${note.beat} is whole: ${found.clean}`);
    }
    assert(her.at + her.samples[0].length / her.sampleRate <= time(round.ends) + 0.02, 'home together');
});

test('round: a voice that would only make it worse has none', async () => {
    const row = await songOf('row-row-row');
    const silent = sungBy(row, (beat) => beat);
    silent.line.heard.fill(0);
    assert(twice(row, silent, roundIn(row, null)).her === null, 'nothing sung');
});

test('round: the second plane flies the first one\'s line later, by its own part\'s rings, on the page as in the game', async () => {
    const row = await songOf('row-row-row');
    const round = roundIn(row, null);
    const spb = spbOf(row);
    const { line } = sungBy(row, (beat) => beat * spb);
    const data = { v: RULES, octave: 0, shift: 0, open: null, part: 'soprano', fork: null, ...packLine(line), rings: '', forks: null };
    const behind = planeBehind(row, data, round);
    close(behind.from, line.from + 4 * spb, 1e-6, 'two bars later');
    assert(behind.part === 'alto' && /^c{40,}m{3,8}$/.test(behind.rings), `every ring until they finish, and none of its last line: ${behind.rings}`);
    assert(behind.from + atob(behind.line).length / 120 <= 48 * spb + 0.05, 'and lands with it');
    const all = inAll(row, 0, [data], 'alto');
    assert(all.length === 2 && JSON.stringify(all[1]) === JSON.stringify(behind), 'the page draws the very same');
    for (const no of [null, undefined, 'kazoo', 'soprano', 'tenor']) assert(inAll(row, 0, [data], no).length === 1, `one plane for ${no}`);
});
