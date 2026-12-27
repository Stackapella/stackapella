// A few seconds of both voices before a harmony is sung (js/flight-both.js).
import { tasteOf } from '/js/flight-both.js';
import { roundIn } from '/js/flight-round.js';
import { courseFrom, tuneOf } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (id) => fetch(`/templates/${id}.json`).then((r) => r.json());
const notesOf = (template, key) => template.parts.find((part) => part.key === key).guide.notes;
const at = (notes, beat) => notes.find((note) => Number.isFinite(note.pitch) && beat >= note.beat && beat < note.beat + note.length);

function taste(template, part, more = {}) {
    const course = courseFrom(template, {});
    const [first, second] = [notesOf(template, tuneOf(template).key), notesOf(template, part)];
    return { course, first, second, place: tasteOf({ first, second, phrases: course.phrases, secondsPerBeat: course.secondsPerBeat, ...more }) };
}

test('taste: three to five seconds from a line\'s start, with both voices on notes of their own most of the time', async () => {
    for (const id of ['twinkle-twinkle-little-star', 'amazing-grace']) {
        const { course, first, second, place } = taste(await song(id), 'alto');
        const [from, until] = [place.from, place.until].map((seconds) => seconds / course.secondsPerBeat);
        assert(place.until - place.from > 3 && place.until - place.from < 5.3, `${id}: ${place.until - place.from} s`);
        assert(course.phrases.some(([a]) => Math.abs(first.find((note) => note.beat >= a - 0.01).beat - from) < 0.5), `${id}: from ${from}`);
        assert(first.some((note) => Math.abs(note.beat + note.length - until) < 0.01), `${id}: to a note's end, ${until}`);
        let [apart, all] = [0, 0];
        for (let beat = from + 0.3; beat < until; beat += 0.1) {
            all++;
            if ((at(first, beat)?.pitch - at(second, beat)?.pitch) % 12) apart++;
        }
        assert(apart / all > 0.6, `${id}: two notes at once ${Math.round((100 * apart) / all)}% of it`);
    }
});

test('taste: in a round, once the second voice has come in, and never past its end', async () => {
    const template = await song('row-row-row');
    const round = roundIn(template, null);
    const { course, place } = taste(template, round.part, { ends: round.ends });
    assert(place.from / course.secondsPerBeat > round.after - 1 && place.until / course.secondsPerBeat <= round.ends + 0.01, `${JSON.stringify(place)}, ${JSON.stringify(round)}`);
});

test('taste: where their own rings were caught, and none where nothing was', async () => {
    const template = await song('twinkle-twinkle-little-star');
    const usual = taste(template, 'alto');
    const beat = usual.place.until / usual.course.secondsPerBeat;
    const later = taste(template, 'alto', { caught: (at) => at >= beat }).place;
    assert(later.from >= usual.place.until - 0.5, `missed the first of it: ${JSON.stringify([usual.place, later])}`);
    assert(taste(template, 'alto', { caught: () => false }).place === null, 'nothing caught');
    assert(taste(template, 'soprano').place === null, 'the same voice twice is no harmony');
});
