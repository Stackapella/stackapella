// A line in which nobody was heard (js/flight-unheard.js): said once, and only of a whole one.
import { linesToTellBy, linesUnheard } from '/js/flight-unheard.js';
import { assert, test } from './harness.js';

const notes = (from, count) => Array.from({ length: count }, (_, i) => ({ beat: from + i, length: 1 }));
const course = { phrases: [[0, 8], [8, 12], [12, 20], [20, 28]], notes: [...notes(0, 6), ...notes(8, 2), ...notes(12, 5), ...notes(20, 6)] };
const fly = (lines, from, to, sung) => { const at = []; for (let beat = from; beat < to; beat += 0.05) if (lines.hear(beat, sung(beat)) !== null) at.push(Math.round(beat * 10) / 10); return at; };

test('flight unheard: said as the first whole line ends with no voice, once', () => {
    assert(JSON.stringify(linesToTellBy(course)) === '[[0,5.9],[12,16.9]]', 'a short line and the last tell nothing');
    const lines = linesUnheard(course);
    assert(fly(lines, -4, 6, () => false).join() === '5.9', 'as the line ends, while it is still that line');
    assert(fly(lines, -4, 28, () => false).length === 0, 'who only listens is asked once');
    const first = linesUnheard({ ...course, phrases: course.phrases.slice(2) });
    let from = null;
    for (let beat = 8; beat < 18; beat += 0.05) from ??= first.hear(beat, false);
    assert(from === 12, 'the line to begin again from');
});

test('flight unheard: a voice anywhere in the line is a voice, and half a line is no line', () => {
    assert(fly(linesUnheard(course), -4, 28, (beat) => Math.abs(beat % 12 - 3) < 0.1).length === 0, 'one note in each');
    assert(fly(linesUnheard(course), -4, 28, (beat) => beat < 8).join() === '16.9', 'the mic gone after the first line');
    assert(fly(linesUnheard(course), 3, 8, () => false).length === 0, 'come to in its middle');
    assert(fly(linesUnheard(course), -4, 7, (beat) => beat > -0.4 && beat < -0.1).length === 0, 'a voice a little early is one');
});
