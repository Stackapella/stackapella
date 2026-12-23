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
