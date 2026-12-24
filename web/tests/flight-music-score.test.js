// A flight's music as written (js/flight-music-score.js): every song of the library gets an opening that leads to its first note, each phrase's
// first note before it, nothing struck against what's being sung, and an ending; a song with no chords gets silence.
import { arrange, chordsOf, lineOf, mannerOf, meterOf, openingOf } from '/js/flight-music-score.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, test } from './harness.js';

/** Every song: the library's, and the free ones, which a first flight is of. */
const library = async () => Promise.all([...(await (await fetch('/tests/templates.json')).json()).map((id) => `/tests/templates/${id}.json`), ...FREE_SONGS.map((id) => `/templates/${id}.json`)].map(async (path) => (await fetch(path)).json()));
const same = (a, b) => (((a - b) % 12) + 12) % 12 === 0;

const notes = [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 72].map((pitch, i) => ({ beat: i + (i > 5 ? 2 : 0), length: 1, pitch, lyric: 'la', ...(i === 6 ? { br: true } : {}) }));
const song = (more = {}) => ({ id: 'scale', tempo: 80, timeSignature: '4/4', chords: [{ beat: 0, root: 0, quality: 'maj' }, { beat: 4, root: 7, quality: 'dom7' }, { beat: 8, root: 0, quality: 'maj' }], sections: [{ startBeat: 0, endBeat: 16 }], parts: [{ key: 'tune', melody: true, guide: { notes } }], ...more });

test('flight music: every song has an opening to its first note, its phrases called, nothing against the voice, and an end', async () => {
    const all = await library();
    assert(all.length > 100, `${all.length} songs`);
    const wrong = [];
    for (const template of all) {
        for (const octave of [0, -12]) {
            const say = (what) => wrong.push(`${template.id}${octave ? ' low' : ''}: ${what}`);
            const { notes, count, end, close } = arrange(template, { octave });
            if (!(template.chords ?? []).length) {
                if (notes.length) say('music with no chords');
                continue;
            }
            const sung = lineOf(template).guide.notes;
            const seconds = 60 / template.tempo;
            if (notes.some((note) => ![note.beat, note.length, note.pitch, note.velocity].every(Number.isFinite) || note.length <= 0 || note.velocity < 20 || note.velocity > 75)) say('a note that is none');
            if (notes.some((note) => note.pitch < 31 || note.pitch > 89)) say('off the keys');
            const piano = notes.filter((note) => note.inst === 'piano');
            if (piano[0].beat !== -count) say('no opening');
            if (!piano.some((note) => note.beat === -1 && same(note.pitch, sung[0].pitch))) say('its first note is not given');
            sung.forEach((note, i) => {
                const gap = note.beat - (sung[i - 1]?.beat + sung[i - 1]?.length);
                if (note.br && gap >= 0.45 && !piano.some((one) => one.role === 'cue' && one.beat >= note.beat - 1.01 && one.beat < note.beat && same(one.pitch, note.pitch))) say(`the phrase at ${note.beat} is not called`);
            });
            // Struck a half step from the voice, for as long as it's heard: a brush of it at most.
            let against = 0;
            for (const one of piano) for (const note of sung) if ([1, 11].includes((((one.pitch - note.pitch) % 12) + 12) % 12)) against += Math.max(0, Math.min(one.beat + 0.75, note.beat + note.length) - Math.max(one.beat, note.beat));
            if (against / piano.length > 0.04) say(`${(against / piano.length).toFixed(3)} against the voice`);
            const inside = piano.filter((note) => note.beat >= 0 && note.beat < end);
            if (inside.length / (end * seconds) > 8) say('a blur');
            const beats = [...new Set(inside.map((note) => note.beat))];
            const still = Math.max(...beats.map((beat, i) => (beat - (beats[i - 1] ?? 0)) * seconds));
            if (still > 2) say(`nothing for ${still.toFixed(1)} s`);
            if (close < end - 0.001 || (close - end) * seconds > 2 || !piano.some((note) => note.beat === close && note.pitch < 48)) say('no end');
        }
    }
    assert(!wrong.length, wrong.slice(0, 12).join('\n'));
});

const half = (a, b) => same(a, b + 1) || same(a, b - 1);
const free = async (id) => (await fetch(`/templates/${id}.json`)).json();

// Hillel, 2026-12-23, of Twinkle's second line: "the piano part by 'how i wonder what you are' sounds off to me". The tune came home and the piano didn't.
test('flight music: Twinkle has the chords everyone knows, and comes home when its tune does', async () => {
    const twinkle = await free('twinkle-twinkle-little-star');
    for (const shift of [-6, -3, 0, 3, 6]) {
        const { notes, chords } = arrange(twinkle, { shift });
        for (const beat of [14, 46]) assert(same(notes.filter((note) => note.inst === 'piano' && note.beat === beat).sort((a, b) => a.pitch - b.pitch)[0].pitch, shift), `C in the left hand under "are", at ${beat}`);
        const rootAt = (beat) => (((chords.findLast((chord) => chord.beat <= beat).root - shift) % 12) + 12) % 12;
        assert([0, 4, 6, 8, 10, 12, 14, 26, 40, 42, 44, 46].map(rootAt).join() === '0,5,0,5,0,7,0,5,5,0,7,0', `C F C, F C G C: ${[0, 4, 6, 8, 10, 12, 14, 26, 40, 42, 44, 46].map(rootAt)}`);
        assert(chords.every((chord) => [0, 5, 7].includes((((chord.root - shift) % 12) + 12) % 12)), 'and no others');
    }
    // With another part, or where one may join, the chords that part was written on, and off its notes.
    const beside = arrange(twinkle, { alone: false });
    assert(JSON.stringify(beside.chords) === JSON.stringify(chordsOf(twinkle)) && JSON.stringify(arrange(twinkle, { part: 'alto' }).chords) === JSON.stringify(chordsOf(twinkle)), 'the parts\' own chords');
});

test('flight music: a note given is clear of what still rings, nothing is struck outside its chord or rings on into one it isn\'t in, and with every part sounding the hands stay off them all', async () => {
    const wrong = [];
    for (const template of (await library()).filter((one) => one.chords?.length)) {
        const seconds = 60 / template.tempo;
        for (const alone of [true, false]) {
            const say = (what) => wrong.push(`${template.id}${alone ? '' : ' with its parts'}: ${what}`);
            const { notes, chords, end } = arrange(template, { alone });
            const inside = notes.filter((note) => note.beat >= 0 && note.role !== 'end');
            const starts = lineOf(template).guide.notes.filter((note) => note.br);
            for (const cue of inside.filter((note) => note.role === 'cue' && starts.some((start) => start.beat > note.beat && start.beat - note.beat <= 1.01 && same(start.pitch, note.pitch)))) {
                const ringing = inside.find((note) => note.role !== 'cue' && note.beat < cue.beat - 0.01 && (note.beat + note.length - cue.beat) * seconds > 0.1 && half(note.pitch, cue.pitch));
                if (ringing) say(`${ringing.pitch} rings against the ${cue.pitch} given at ${cue.beat}`);
            }
            for (const note of inside.filter((one) => one.role !== 'cue')) {
                const now = chords.findLast((chord) => chord.beat <= note.beat + 0.01) ?? chords[0];
                if (note.inst === 'piano' && !note.role && ![...now.tones, now.bass].includes(note.pitch % 12)) say(`${note.pitch} struck at ${note.beat} isn't in its chord`);
                const next = chords.find((chord) => chord.beat > note.beat + 0.01 && !chord.tones.includes(note.pitch % 12));
                if (next && next.beat < end - 6 && note.beat + note.length > next.beat + 0.01) say(`${note.pitch} from ${note.beat} rings into the chord at ${next.beat}`);
            }
            if (alone) continue;
            const parts = template.parts.flatMap((part) => part.guide?.notes ?? []);
            for (const note of inside.filter((one) => one.inst === 'piano' && !one.role && one.pitch > 52)) {
                const long = Math.min(note.length, 0.3);
                const rub = parts.find((one) => half(one.pitch, note.pitch) && Math.min(one.beat + one.length, note.beat + long) - Math.max(one.beat, note.beat) > 0.11);
                if (rub) say(`${note.pitch} struck at ${note.beat} against a part's ${rub.pitch}`);
            }
        }
    }
    assert(!wrong.length, `${wrong.length}: ${wrong.slice(0, 12).join('\n')}`);
});

test('flight music: a waltz has its bass on one and its chords on two and three, whatever beat a chord comes on', async () => {
    for (const alone of [true, false]) {
        const { notes } = arrange(await free('happy-birthday'), { alone });
        const at = (beat) => notes.filter((note) => note.inst === 'piano' && !note.role && note.beat === beat).map((note) => note.pitch).sort((a, b) => a - b);
        assert(at(1).length === 1 && at(1)[0] < 50 && at(2).length > 1 && at(2)[0] > 50 && at(3)[0] > 50, `one, two, three: ${[1, 2, 3].map((beat) => at(beat).join('+'))}`);
    }
});

test('flight music: a long note of the tune is never held against a chord the song itself changes for it', async () => {
    for (const id of ['see-amid-the-winters-snow', 'now-thank-we-all-our-god', 'jesu-joy-of-mans-desiring', 'o-come-o-come-emmanuel']) {
        const template = await (await fetch(`/tests/templates/${id}.json`)).json();
        const { chords } = arrange(template);
        const wrong = lineOf(template).guide.notes.filter(({ beat, length, pitch }) => {
            const at = Math.max(0, chords.findLastIndex((chord) => chord.beat <= beat + 0.01));
            const { tones } = chords[at];
            return (Math.min(beat + length, chords[at + 1]?.beat ?? Infinity) - beat) * (60 / template.tempo) > 0.7 && !tones.includes(pitch % 12) && tones.some((tone) => [1, 11].includes((((tone - pitch) % 12) + 12) % 12));
        });
        assert(!wrong.length, `${id}: ${wrong.length} long notes a half step off their chord, the first at beat ${wrong[0]?.beat}`);
    }
});

test('flight music: the bass is a bass line: a seventh in it goes down a step or gives way to the root, and a round\'s voices don\'t steer it', async () => {
    const { notes: round, chords } = arrange(await free('are-you-sleeping'));
    for (const chord of chords.filter((one) => one.beat < 56)) {
        const bass = round.filter((note) => note.inst === 'piano' && !note.role && Math.abs(note.beat - chord.beat) < 0.01 && note.pitch < 50).sort((a, b) => a.pitch - b.pitch)[0];
        assert(!bass || bass.pitch % 12 === chord.root, `the bass at ${chord.beat} is ${bass?.pitch}, under a chord on ${chord.root}`);
    }
    const quiet = Array.from({ length: 20 }, (_, beat) => ({ beat, length: 1, pitch: 72, lyric: 'la' }));
    const { notes: line } = arrange(song({ sections: [{ startBeat: 0, endBeat: 20 }], parts: [{ key: 'tune', melody: true, guide: { notes: quiet } }], chords: [
        { beat: 0, root: 5, quality: 'maj' }, { beat: 4, root: 0, quality: 'dom7', bass: 10 }, { beat: 8, root: 0, quality: 'maj' }, { beat: 12, root: 0, quality: 'dom7', bass: 10 }, { beat: 16, root: 5, quality: 'maj', bass: 9 },
    ] }));
    const under = (beat) => Math.min(...line.filter((note) => note.inst === 'piano' && note.role !== 'cue' && Math.abs(note.beat - beat) < 0.01).map((note) => note.pitch)) % 12;
    assert(under(4) === 0 && under(12) === 10, `a seventh with nowhere to go, and one that goes down: ${[4, 12].map(under)}`);
});

test('flight music: a song with no chords, or no notes, is silence and no error', () => {
    for (const none of [song({ chords: [] }), song({ chords: undefined }), song({ parts: [{ key: 'tune', melody: true, guide: { notes: [] } }] }), song({ parts: [{ key: 'tune', melody: true }] })]) {
        assert(arrange(none).notes.length === 0, 'nothing to play');
    }
});

test('flight music: moved to the flight\'s key, sung low, and the same every time', () => {
    const plain = arrange(song());
    assert(JSON.stringify(plain) === JSON.stringify(arrange(song())), 'the same twice');
    const up = arrange(song(), { shift: 3 });
    const cue = (made) => made.notes.find((note) => note.beat === -1 && note.role === 'cue');
    assert(same(cue(up).pitch, 63) && same(cue(plain).pitch, 60), 'its first note in the key flown');
    assert(chordsOf(song(), 3)[0].tones.join() === '3,7,10', 'and its chords');
    const hand = (made) => made.notes.filter((note) => note.inst === 'piano' && !note.role && note.beat >= 0 && note.beat < 12 && note.pitch > 52);
    const mean = (list) => list.reduce((sum, note) => sum + note.pitch, 0) / list.length;
    assert(mean(hand(arrange(song(), { octave: -12 }))) > mean(hand(plain)) + 3, 'over a low voice, under a high one');
});

test('flight music: how a song is counted and played', () => {
    assert(meterOf({ timeSignature: '6/8' }).perBar === 2 && meterOf({ timeSignature: '6/8' }).sub === 3 && meterOf({ timeSignature: '3/4' }).perBar === 3, 'its bars');
    assert(openingOf(song()) === 4 && openingOf(song({ timeSignature: '3/4' })) === 3 && openingOf(song({ timeSignature: '6/8', tempo: 36 })) === 2, 'the count, and two beats of a very slow one');
    assert(arrange(song({ timeSignature: '6/8', tempo: 36 }), { count: 4 }).notes[0].beat === -4, 'or as many as the game counts');
    assert(mannerOf({ genre: ['hymn'], tempo: 80 }) === 'chorale' && mannerOf({ genre: ['sea shanty'], tempo: 90 }) === 'lilting' && mannerOf({ genre: ['sea shanty'], tempo: 60 }) === 'flowing' && mannerOf({ tempo: 80 }) === 'flowing', 'its manner');
});
