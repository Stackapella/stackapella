// A flight's music (js/flight-music-*.js): where each note was sung is found, the accompanist goes with the singer and never off with the band, their voice comes back
// kinder and never moved, and the two are at their levels, the singer in front.
import { flightLine, RUN_UP } from '/js/flight-line.js';
import { STEP } from '/js/flight-ears.js';
import { HOLLOW, musicFor, voicesOf, voicesToJoin } from '/js/flight-music.js';
import { follow, heardAt, tuningOf } from '/js/flight-music-follow.js';
import { player } from '/js/flight-music-play.js';
import { arrange, lineOf } from '/js/flight-music-score.js';
import { filter, kinder } from '/js/flight-music-voice.js';
import { courseFrom } from '/js/kite-game.js';
import { loudness } from '/js/polish.js';
import { account } from '/js/stores/account.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, close, test } from './harness.js';

const RATE = 16000;
const pitches = [67, 69, 71, 72, 71, 67, 64, 67];
const song = {
    id: 'two-lines', tempo: 100, timeSignature: '4/4', genre: ['folk'], chords: [{ beat: 0, root: 0, quality: 'maj' }, { beat: 8, root: 7, quality: 'maj' }, { beat: 12, root: 0, quality: 'maj' }], sections: [{ phrases: [[0, 8], [8, 16]] }],
    parts: [{ key: 'soprano', name: 'Soprano', melody: true, range: { low: 60, high: 72 }, guide: { notes: pitches.map((pitch, i) => ({ beat: i * 2, length: 2, pitch, lyric: 'la', ...(i === 4 ? { br: true } : {}) })) } }],
};
const spb = 0.6;
const notes = lineOf(song).guide.notes.map((note) => ({ beat: note.beat, length: note.length, midi: note.pitch, br: !!note.br }));

/** The song sung: each note `late(i)` seconds after its beat and `cents` off (a number, or each note's), a voice of five harmonics that breathes a moment between notes. */
function sing(late = () => 0, cents = 0, level = 0.1) {
    const off = (i) => (typeof cents === 'function' ? cents(i) : cents);
    const samples = new Float32Array(RATE * 11);
    const ear = flightLine();
    const starts = notes.map((note, i) => note.beat * spb + late(i));
    const at = (t) => starts.findLastIndex((start, i) => t >= start && t < (starts[i + 1] ?? start + 1.2) - 0.09);
    let phase = 0;
    for (let n = 0; n < samples.length; n++) {
        const i = at(n / RATE);
        if (i < 0) continue;
        phase += (2 * Math.PI * 440 * 2 ** ((notes[i].midi + off(i) / 100 - 69) / 12)) / RATE;
        const since = n / RATE - starts[i];
        for (let h = 1; h <= 5; h++) samples[n] += (level / h) * Math.sin(h * phase) * Math.min(1, since / 0.02);
    }
    for (let t = -RUN_UP; t < 11; t += STEP) ear.hear(t, at(t) < 0 ? null : notes[at(t)].midi + off(at(t)) / 100);
    return { recording: { samples, sampleRate: RATE, at: 0 }, line: ear.line, starts };
}
const lufs = (channels, rate) => loudness(channels, rate);

test('flight music: each note is found where it was sung, and how far off it was', () => {
    const late = (i) => [0.05, 0.12, 0.2, 0.25, 0.5, 0.4, 0.3, 0.2][i];
    const { recording, line, starts } = sing(late, 30);
    const heard = heardAt({ line, recording, notes, secondsPerBeat: spb });
    heard.forEach(({ at }, i) => close(at, starts[i], 0.07, `note ${i}`));
    close(tuningOf(heard, { secondsPerBeat: spb })(8), 0.3, 0.1, 'tuned to them');
});

test('flight music: the time goes with the singer, forward always, and stays the song\'s where nothing was sung', () => {
    const { recording, line } = sing((i) => i * 0.06);
    const time = follow(heardAt({ line, recording, notes, secondsPerBeat: spb }), { secondsPerBeat: spb, from: -3, to: 20, perBar: 4, pickup: 0 });
    close(time(12), 12 * spb + 0.36, 0.12, 'with them, late in the song');
    for (let beat = -2.9; beat < 20; beat += 0.1) assert(time(beat) > time(beat - 0.1), `forward at ${beat.toFixed(1)}`);
    const none = { samples: new Float32Array(RATE * 11), sampleRate: RATE, at: 0 };
    const still = follow(heardAt({ line: { from: -RUN_UP, heard: line.heard.map(() => 0) }, recording: none, notes, secondsPerBeat: spb }), { secondsPerBeat: spb, from: -3, to: 20, perBar: 4, pickup: 0 });
    close(still(8), 8 * spb, 0.05, 'nobody sang');
});

test('flight music: a voice comes back as long, never moved, a shy one brought up, and silence is silence', () => {
    const loud = sing(undefined, 0, 0.2).recording.samples;
    const shy = sing(undefined, 0, 0.004).recording.samples;
    const [a, b] = [kinder(loud, RATE), kinder(shy, RATE)];
    assert(a.length === loud.length, 'as long');
    close(lufs([a], RATE), lufs([b], RATE), 1.5, 'the shy one as loud as the other');
    const first = (samples, over) => samples.findIndex((v) => Math.abs(v) > over);
    const top = (samples) => samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    close(first(a, top(a) * 0.2) / RATE, first(loud, 0.2 * top(loud)) / RATE, 0.02, 'it begins when it did');
    assert(kinder(new Float32Array(RATE), RATE).every((v) => v === 0), 'silence');
});

test('flight music: the "s" a word begins with stays as far under the word as it was sung, nearly', () => {
    const rate = 32000;
    const noise = Float32Array.from({ length: rate * 8 }, (_, n) => Math.sin(n * n * 1.7) * 0.02);
    filter('highpass', 5000, { rate })(noise);
    // Eight words: a breath, an "s", a vowel.
    const said = noise.map((v, n) => {
        const t = (n / rate) % 1;
        if (t < 0.1 || t > 0.75) return 0;
        if (t < 0.25) return v;
        return [1, 2, 3, 4, 5].reduce((sum, h) => sum + (0.12 / h ** 1.5) * Math.sin(2 * Math.PI * 220 * h * t), 0) * Math.min(1, (t - 0.25) * 40, (0.75 - t) * 40);
    });
    const size = (samples, from, to) => 10 * Math.log10(samples.slice(from * rate, to * rate).reduce((sum, v) => sum + v * v, 0) / (to - from));
    const under = (samples) => size(samples, 3.45, 3.6) - size(samples, 3.13, 3.23);
    const [sung, heard] = [under(said), under(kinder(said, rate))];
    assert(heard > sung - 6, `${sung.toFixed(1)} dB under its vowel as sung, ${heard.toFixed(1)} as heard`);
});

test('flight music: played behind the singer, who is in front, in stereo, from its opening until it has rung out', () => {
    const { recording, line } = sing(() => 0.1);
    const score = arrange(song, { count: 2 });
    const made = player().make({ notes: score.notes, secondsPerBeat: spb, from: -score.count, to: score.close + 3.5 / spb, rate: 16000, own: true, sung: notes, perBar: 4, pickup: 0, recording, line, follows: true });
    const [left, right] = made.music.samples;
    assert(left.length === right.length && left.some((v, i) => v !== right[i]), 'stereo');
    assert(made.music.at > -RUN_UP - 0.3 && made.music.at < -1, `its opening is before they sing: ${made.music.at}`);
    assert([...left, ...right, ...made.voice].every(Number.isFinite), 'only numbers');
    const from = Math.round((0.2 - made.music.at) * 16000);
    const during = [left, right].map((side) => side.slice(from, from + 9 * 16000));
    const front = lufs([made.voice, made.voice], RATE) - lufs(during, 16000);
    assert(front > 5 && front < 12, `the singer in front by ${front.toFixed(1)} dB`);
    close(lufs([made.voice, made.voice], RATE), -15, 2, 'at the level the bells of the end expect');
    assert(made.voice.every((v) => Math.abs(v) <= 0.75), 'no louder than it may be');
    const tail = Math.sqrt(left.slice(-1600).reduce((sum, v) => sum + v * v, 0) / 1600);
    assert(tail < 0.003, `rung out: ${tail}`);
});

test('flight music: under a song still to be sung it keeps the song\'s own beats exactly', () => {
    const score = arrange(song, { count: 4 });
    const one = [{ inst: 'piano', beat: 0, length: 1, pitch: 60, velocity: 60 }, { inst: 'piano', beat: 8, length: 1, pitch: 60, velocity: 60 }];
    const { music, voice, cents } = player().make({ notes: one, secondsPerBeat: spb, from: -4, to: score.close, rate: 16000, own: true, sung: notes, perBar: 4, pickup: 0 });
    assert(voice === null && cents === 0, 'no voice to go by');
    const starts = [0, 8].map((beat) => {
        const about = Math.round((beat * spb - music.at - 0.2) * 16000);
        const piece = music.samples[0].slice(about, about + 8000);
        const top = piece.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
        return (about + piece.findIndex((v) => Math.abs(v) > top * 0.1)) / 16000 + music.at - beat * spb;
    });
    starts.forEach((off, i) => close(off, 0, 0.012, `strike ${i}`));
});

test('flight music: two keys side by side are as loud, though one was recorded dying away sooner', () => {
    // As the piano's own samples are: a few keys each, struck by hand, some louder and some dry.
    const struck = (level, dies) => Float32Array.from({ length: RATE * 4 }, (_, i) => level * Math.exp(-i / RATE / dies) * Math.sin((2 * Math.PI * 440 * i) / RATE));
    const band = player();
    band.keys({ inst: 'piano', keys: [{ lo: 0, hi: 69, root: 69, tune: 0, onset: 0, rate: RATE, samples: struck(0.1, 2) }, { lo: 70, hi: 127, root: 70, tune: 0, onset: 0, rate: RATE, samples: struck(0.4, 0.25) }] });
    const { samples: [left, right], at } = band.make({ notes: [69, 70].map((pitch, i) => ({ inst: 'piano', beat: 1 + 5 * i, length: 3, pitch, velocity: 60 })), secondsPerBeat: spb, from: 0, to: 16, rate: 16000, own: false, sung: notes, perBar: 4, pickup: 0 }).music;
    const [rings, dry] = [1, 6].map((beat) => {
        const from = Math.round((beat * spb - at) * 16000);
        let sum = 0;
        for (let i = from; i < from + 16000; i++) sum += left[i] ** 2 + right[i] ** 2;
        return 10 * Math.log10(sum);
    });
    close(dry, rings, 1.5, 'dB, the first second of each');
});

// Measured by a music judge on 2026-12-27: half a second after it's struck F5 was 13 dB under the F sharp beside it, and a pianist hears some notes sing and others go "tock".
test('flight music: half a second after it is struck, no key of the piano is more than 6 dB from the one beside it', async () => {
    const { every, keys } = await (await fetch('/tests/fixtures/piano-rings.json')).json();
    /** The largest step between neighbors, without the recorded keys in `skip`, played as the game plays them; each stands in for its recording, a tone that rings on as it did. */
    const largest = (skip) => {
        const roots = Object.keys(keys).map(Number).filter((root) => !skip.includes(root)).sort((a, b) => a - b);
        const between = (a, b) => Math.ceil((a + b) / 2);
        const band = player();
        band.keys({ inst: 'piano', keys: roots.map((root, i) => {
            const level = (t) => {
                const at = Math.max(0, Math.min(keys[root].length - 1.001, t / every - 0.5)); // each is the middle of its own
                return keys[root][Math.floor(at)] * (1 - (at % 1)) + keys[root][Math.floor(at) + 1] * (at % 1);
            };
            const samples = Float32Array.from({ length: RATE * 1.2 }, (_, n) => 0.2 * 10 ** (level(n / RATE) / 20) * Math.sin((2 * Math.PI * 440 * 2 ** ((root - 69) / 12) * n) / RATE));
            return { lo: i ? between(roots[i - 1], root) : 0, hi: i < roots.length - 1 ? between(root, roots[i + 1]) - 1 : 127, root, tune: 0, onset: 0, rate: RATE, samples };
        }) });
        const pitches = Array.from({ length: 31 }, (_, i) => 54 + i); // where the right hand plays
        const { samples: [left, right], at } = band.make({ notes: pitches.map((pitch, i) => ({ inst: 'piano', beat: 2 * i, length: 1.5, pitch, velocity: 50, role: 'cue' })), secondsPerBeat: 0.6, from: 0, to: 64, rate: RATE, own: false, sung: [{ beat: 0, length: 62, midi: 60 }], perBar: 4, pickup: 0 }).music;
        const body = pitches.map((_, i) => {
            let sum = 0;
            for (let n = Math.round((1.2 * i + 0.3 - at) * RATE); n < Math.round((1.2 * i + 0.6 - at) * RATE); n++) sum += left[n] ** 2 + right[n] ** 2;
            return 10 * Math.log10(sum);
        });
        return Math.max(...body.slice(1).map((level, i) => Math.abs(level - body[i])));
    };
    assert(largest([]) > 9, 'with every key played, what the judge heard');
    assert(largest(HOLLOW.piano) <= 6, `${largest(HOLLOW.piano).toFixed(1)} dB`);
});

// The music judge, 2026-12-27: it fell 7 to 9 dB as they came in, and the first line was the thinnest of the song, where somebody new most needs something to hold on to.
test('flight music: the first line of every song is no more than 5 dB under its opening', async () => {
    const paths = [...(await (await fetch('/tests/templates.json')).json()).map((id) => `/tests/templates/${id}.json`), ...FREE_SONGS.map((id) => `/templates/${id}.json`)];
    const band = player();
    const wrong = [];
    let most = 0;
    for (const path of paths) {
        const template = await (await fetch(path)).json();
        const course = courseFrom(template);
        const { notes: written, count, meter } = arrange(template, { part: course.line, count: course.countIn });
        if (!written.length) continue;
        const { secondsPerBeat } = course;
        const line = lineOf(template, course.line).guide.notes.filter((note) => Number.isFinite(note.pitch)).map((note) => ({ beat: note.beat, length: note.length, midi: note.pitch, br: !!note.br }));
        const goes = Math.min(line.find((note, i) => i && note.br)?.beat ?? Infinity, line[0].beat + 6 / secondsPerBeat);
        const { samples, at, sampleRate } = band.make({
            notes: written.filter((note) => note.beat < goes), secondsPerBeat, from: -count, to: goes, rate: 8000, own: true, sung: line, perBar: meter.perBar, pickup: meter.pickup,
        }).music;
        const loud = (from, to) => loudness(samples.map((side) => side.subarray(Math.max(0, Math.round((from - at) * sampleRate)), Math.round((to - at) * sampleRate))), sampleRate);
        const comes = line[0].beat * secondsPerBeat;
        const drops = loud(at, comes) - loud(comes, goes * secondsPerBeat - 0.5); // the last of it goes with what was played here
        most = Math.max(most, drops);
        if (drops > 5) wrong.push(`${template.id} ${drops.toFixed(1)} dB`);
    }
    assert(!wrong.length, wrong.join(', '));
    assert(most > 3, `${most}: it does come down for them`);
});

test('flight music: a string held while the singer sinks goes with them', () => {
    const tone = Float32Array.from({ length: RATE * 8 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 261.63 * i) / RATE));
    const { recording, line } = sing(() => 0.1, (i) => -12 * i);
    const make = (inst, note) => {
        const band = player();
        band.keys({ inst, keys: [{ lo: 0, hi: 127, root: 60, tune: 0, onset: 0, rate: RATE, samples: tone }] });
        return band.make({ notes: [{ inst, velocity: 90, ...note }], secondsPerBeat: spb, from: 0, to: notes.at(-1).beat + 2, rate: 16000, own: false, sung: notes, perBar: 4, pickup: 0, recording, line, follows: true }).music;
    };
    const last = notes.at(-1);
    const { samples: [side], at } = make('strings', { beat: 0, length: last.beat, pitch: 60 });
    const hz = (beat) => {
        const from = Math.round((beat * spb - at) * 16000);
        const ups = [];
        for (let i = from; i < from + 8000; i++) if (side[i - 1] <= 0 && side[i] > 0) ups.push(i - side[i] / (side[i] - side[i - 1]));
        return (16000 * (ups.length - 1)) / (ups.at(-1) - ups[0]);
    };
    const tuned = tuningOf(heardAt({ line, recording, notes, secondsPerBeat: spb }), { secondsPerBeat: spb });
    const [early, late] = [1, last.beat - 1.5];
    const wanted = 100 * (tuned(late) - tuned(early));
    assert(wanted < -6, `they sank: ${wanted.toFixed(1)}`);
    close(1200 * Math.log2(hz(late - 0.4) / hz(early - 0.4)), wanted, 2.5, 'cents the string went');
});

test('flight music: a flight\'s own, with no instruments to be had, is the game\'s own; the take is never changed', async () => {
    const { recording, line } = sing(() => 0.1);
    const kept = recording.samples.slice();
    const flown = { course: courseFrom(song), octave: 0, line, forks: '', take: recording };
    const before = account.config;
    account.config = { ...(before ?? {}), instrumentsIndexUrl: null };
    flown.heard = musicFor(song, flown).finally(() => (account.config = before));
    const [singer, music, ...more] = await voicesOf(flown);
    assert(singer.ready && !singer.under && singer.samples.length === kept.length, 'the singer');
    assert(music.ready && music.under && music.right.length === music.samples.length && !more.length, 'and the music');
    assert(recording.samples.every((v, i) => v === kept[i]), 'the take as it was');
    flown.choir = { voices: [{ choir: true }, { choir: true }] };
    assert((await voicesOf(flown)).length === 3 && (await voicesOf(flown, 'music')).length === 2, 'a choir takes its place');
});

test('flight music: a nursery song is heard with its plain chords, and shared with the ones its parts were written on', async () => {
    const { recording, line } = sing(() => 0.1);
    const flownIn = (template) => ({ course: courseFrom(template), octave: 0, line, forks: '', take: recording });
    const color = (genre) => ({ ...song, key: 'C', genre: [genre], chords: [{ beat: 0, root: 0, quality: 'maj' }, { beat: 8, root: 10, quality: 'maj7' }, { beat: 12, root: 0, quality: 'maj' }], parts: [...song.parts, { ...song.parts[0], key: 'alto', name: 'Alto', melody: false, guide: { notes: notes.map(({ beat, length }) => ({ beat, length, pitch: 60, lyric: 'la' })) } }] });
    const before = account.config;
    account.config = { ...(before ?? {}), instrumentsIndexUrl: null };
    try {
        for (const [genre, again] of [["children's", true], ['folk', false]]) {
            const flown = flownIn(color(genre));
            flown.heard = musicFor(color(genre), flown);
            const heard = await voicesOf(flown);
            const shared = await voicesToJoin(color(genre), flown);
            assert(shared.length === 2 && shared[1].under && (shared[1] !== heard[1]) === again, `${genre}: ${again ? 'played again for a friend' : 'sent as it was heard'}`);
            assert((await voicesOf(flown))[1] === heard[1], 'and still heard as it was');
        }
    } finally {
        account.config = before;
    }
});
