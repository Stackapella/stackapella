// The Red Canyon's ledges (docs/fly-other-worlds-plan.md, step 3): a note long enough to be held has a ledge as long as it is, at its own height along both walls: a shelf of
// plain stone (violet is the ring's and the staff's). While it's sung in tune gold runs along it, only as far as it's been sung. Like the rings (flight-next.js) there's the note's own and the next one's, and no more: a ledge
// comes as the note before it begins, and goes when its own is over. passages.js builds them, build.js paints them, and this says which are there: pure, but for its own memory.

import { QUICK } from '../flight-hold.js';
import { heightsOf } from '../flight-frame.js';

export const SHOWN = 3; // the one just over, the note's and the next
const [COMES, GOES] = [0.5, 0.9]; // beats
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** A canyon's ledges: `[{ index, beat, to, y, from }]`, `from` the beat it comes on. */
export function ledgesOf({ pass, course }) {
    if (course.free || course.forks.length) return [];
    const y = heightsOf(course);
    return course.notes.map((note, index) => ({ index, beat: note.beat, to: note.beat + note.length, y: y(note.midi), from: course.notes[index - 1]?.beat ?? note.beat - 2 }))
        .filter(({ beat, to }) => (to - beat) * course.secondsPerBeat >= QUICK && beat > pass.from + 1 && to < pass.to - 0.5);
}

/** `update({ beat, dt, hold }, out)` fills `out`, SHOWN of `{ index, sung, on }`: which ledges are there, the beat each has been sung to, and how much of it there is. */
export function ledgesShown(ledges, secondsPerBeat) {
    const sung = new Map();
    return {
        update({ beat, dt = 0, hold = null }, out) {
            for (const one of ledges) if (beat < one.beat) sung.delete(one.index); // gone back to before it, it's there to be sung again
            const held = hold?.note && ledges.find((one) => one.beat === hold.note.beat);
            if (held && beat >= held.beat) sung.set(held.index, Math.min(held.to, sung.has(held.index) ? sung.get(held.index) + (hold.good * dt) / secondsPerBeat : beat));
            const through = hold?.through && ledges.find((one) => one.beat === hold.through.beat); // let go for a breath near its end: sung to it
            if (through) sung.set(through.index, Math.min(through.to, Math.max(sung.get(through.index) ?? 0, beat)));
            const there = ledges.filter((one) => beat > one.from && beat < one.to + GOES).slice(-SHOWN);
            for (let i = 0; i < SHOWN; i++) {
                const one = there[i];
                out[i].index = one ? one.index : -1;
                out[i].sung = one ? sung.get(one.index) ?? one.beat : 0;
                out[i].on = one ? smooth((beat - one.from) / COMES) * (1 - smooth((beat - one.to) / GOES)) : 0;
            }
            return out;
        },
    };
}
