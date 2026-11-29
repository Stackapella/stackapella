// Hold the notes (js/guided-capture.js): six notes from the singer's range, where a held voice starts, and the clip.
import { GAP_SECONDS, guidedBody, guidedClip, guidedNotes, NOTE_SECONDS, notePiece, voiceStart } from '/js/guided-capture.js';
import { assert, test } from './harness.js';

const rising = (notes) => notes.every((n, i) => !i || (n - notes[i - 1] >= 1 && n - notes[i - 1] <= 12));

test('guided capture: six rising notes across the middle 80% of the range, inside 36 to 84', () => {
    const alto = guidedNotes({ low: 53, high: 74 });
    assert(alto.length === 6 && rising(alto), JSON.stringify(alto));
    assert(alto[0] >= 55 && alto.at(-1) <= 72, `the middle 80%: ${alto}`);
    const narrow = guidedNotes({ low: 60, high: 63 });
    assert(narrow.length === 6 && rising(narrow), `a narrow range still rises a semitone a note: ${narrow}`);
    const low = guidedNotes({ low: 30, high: 45 });
    assert(low[0] >= 36 && rising(low), `moved inside 36: ${low}`);
    assert(guidedNotes(null) === null && guidedNotes({ low: 60, high: 60 }) === null, 'no range, no notes');
});

test('guided capture: a held voice starts where it holds, not at a click; a piece is exactly 3 s from there', () => {
    const rate = 8000;
    const take = new Float32Array(rate * 6);
    take[400] = 0.9; // a click
    for (let i = Math.round(0.7 * rate); i < take.length; i++) take[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / rate);
    const start = voiceStart(take, rate);
    assert(Math.abs(start / rate - 0.7) < 0.03, `starts at 0.7 s, not the click (${start / rate})`);
    const piece = notePiece(take, rate);
    assert(piece.length === Math.round((NOTE_SECONDS + GAP_SECONDS) * rate), `the note and its own gap after it: ${piece.length}`);
    assert(notePiece(new Float32Array(rate * 6), rate) === null, 'silence: no piece');
});

test('guided capture: the clip keeps each note\'s own gap, ends on the last note, fades only its edges: 21 s', () => {
    const rate = 8000;
    const piece = () => {
        const p = new Float32Array(Math.round((NOTE_SECONDS + GAP_SECONDS) * rate)).fill(0.2);
        p.fill(0.01, Math.round(NOTE_SECONDS * rate)); // the breath after the note, as recorded
        return p;
    };
    const clip = guidedClip(Array.from({ length: 6 }, piece), rate);
    assert(Math.abs(clip.length / rate - (6 * NOTE_SECONDS + 5 * GAP_SECONDS)) < 0.001, `${clip.length / rate} s`);
    assert(Math.abs(clip[NOTE_SECONDS * rate + 10] - 0.01) < 1e-6 && Math.abs(clip[Math.round((NOTE_SECONDS + GAP_SECONDS) * rate) + 10] - 0.2) < 1e-6, 'the recorded gap, then the next note');
    assert(clip[0] === 0 && Math.abs(clip[100] - 0.2) < 1e-6 && clip.at(-1) === 0, 'only the outer edges fade');
    const body = guidedBody([50, 52, 55, 57, 59, 62]);
    assert(JSON.stringify(body) === '{"version":1,"notes":[50,52,55,57,59,62]}', JSON.stringify(body));
});
