// A flight heard as a round (docs/fly-replay-plan.md, "As a round"; the coordinator, 2026-12-24, with Hillel asleep): one singer's own voice comes in again behind itself, as many
// beats later as the song's next part does, and a second plane follows the first. It's the one recording twice, never anybody else's, and needs no second flight. They finish
// together: the second has just sung a line to its end as the first comes home. Pure; the game, a shared flight's page and its video draw the same second plane by it.
//
//   roundIn(template, sung)          how a flight of that part goes as a round, in beats: `{ part, after, ends }`; null for a song or a part that doesn't
//   comesIn(template, taken)         the next part to come in when it's sung as a round over the parts `taken`: its key, or null
//   planeBehind(song, data, round)   the second plane, as another flight beside the first (flight-beside.js, `ensemble`): the first's own line, later
//   inAll(song, shift, flights, part)  every plane of a shared flight, that one too when it's heard as a round
//
// A round is one short tune several times over, so that its voices can come in one after another. Alone that's the same four lines three times, so a first flight goes once through it:
//
//   opensOnce(template, best)        whether it opens so: until a flight of it, once through, has won two stars
//   onceThrough(template)            the song with each part going once through the tune; itself when it isn't a round
//   asFlown(template, flights)       the song as long as those kept or shared flights were sung to it, told by how many rings they had
//   wholeOf(template)                and all of it again: what a take is recorded in, and what the server and the library know

import { fly, packLine, ringLetters, unpackLine } from './flight-line.js';
import { starsFor } from './flight-star.js';
import { courseFlown, flight, tuneOf } from './kite-game.js';

/** The rounds it's offered in: each to be listened to first. (The server takes any song that is one, App\Support\Sharing\Flight.) */
export const ROUNDS = ['row-row-row'];

const sungIn = (part) => (part?.guide?.notes ?? []).filter(({ pitch }) => Number.isFinite(pitch));

/** The next part to come in with the tune, note for note, when they flew the tune. */
export function roundIn(template, sung) {
    const tune = tuneOf(template);
    return ROUNDS.includes(template.id) && (sung ?? tune.key) === tune.key ? nextIn(template, tune) : null;
}
const nextIn = (template, tune) => allIn(template, tune).find(({ octave }) => octave === 0) ?? null; // their own voice, where it is
/** Every part that has the tune's notes some beats later, in its octave or another, the first to come in first. */
function allIn(template, tune) {
    const mine = sungIn(tune);
    return template.parts.filter((part) => part !== tune).map((part) => {
        const theirs = sungIn(part);
        const [after, octave] = theirs.length === mine.length && mine.length ? [theirs[0].beat - mine[0].beat, theirs[0].pitch - mine[0].pitch] : [0, 0];
        const same = after > 0 && octave % 12 === 0 && theirs.every((note, i) => note.pitch - mine[i].pitch === octave && Math.abs(note.beat - mine[i].beat - after) < 0.01);
        return same ? { part: part.key, after, octave, ends: mine.at(-1).beat + mine.at(-1).length } : null;
    }).filter(Boolean).sort((a, b) => a.after - b.after);
}

/** Sung over their own voice, in whichever octave is theirs. */
export function comesIn(template, taken) {
    const tune = tuneOf(template);
    return ROUNDS.includes(template.id) && taken.includes(tune.key) ? allIn(template, tune).find(({ part }) => !taken.includes(part))?.part ?? null : null;
}

/** `data` is a flight as it's kept or shared (flight-share.js). */
export function planeBehind(song, data, { part, after, ends }) {
    const options = { shift: data.shift, line: part, octave: data.octave, rules: data.v ?? null, open: data.open ?? null };
    const course = courseFlown(song, options, null);
    const { from, heard } = unpackLine(data);
    const starts = from + after * course.secondsPerBeat;
    const line = { from: starts, heard: heard.slice(0, Math.max(0, Math.ceil((ends * course.secondsPerBeat - starts) * 60))) };
    const state = flight(course, { octave: data.octave });
    fly(state, course, line).until(Infinity);
    return { v: data.v, octave: data.octave, open: data.open ?? null, part, fork: null, ...packLine(line), rings: ringLetters(state.rings), forks: null };
}

/** A shared flight's `flights`, and `round` as the share says it (contract/api.md): with the second plane when there is one. */
export function inAll(song, shift, flights, round = null) {
    const [first] = flights;
    const part = round && song.parts.find(({ key }) => key === (first.part ?? tuneOf(song).key));
    const goes = part && nextIn({ ...song, parts: [part, ...song.parts.filter(({ key }) => key === round)] }, part);
    return goes ? [first, planeBehind(song, { ...first, shift }, goes)] : flights;
}

const NEAR = 0.01; // beats: thirds of one are written rounded
const wholes = new WeakMap(); // by the song cut to once through

/** How many notes one time through has, in every part alike; null when they don't all go round and round. */
function onceOf(template) {
    if (!ROUNDS.includes(template?.id)) return null;
    const parts = template.parts.map((part) => part.guide?.notes ?? []);
    const again = (notes, count) => notes.length % count === 0 && notes.every((note, i) => {
        const next = notes[i + count];
        return !next || (next.pitch === note.pitch && Math.abs(next.beat - note.beat - (notes[count].beat - notes[0].beat)) < NEAR);
    });
    const [tune] = parts;
    const count = tune.findIndex((note, i) => i && again(tune, i));
    return count > 0 && parts.every((notes) => notes.length === tune.length && again(notes, count)) ? count : null;
}

export function onceThrough(template) {
    const count = wholes.has(template) ? null : onceOf(template);
    if (!count) return template;
    // The last note is as long as the song's own last one: the time through that ends it rings out.
    const parts = template.parts.map((part) => {
        const { notes } = part.guide;
        return { ...part, guide: { ...part.guide, notes: notes.slice(0, count).map((note, i) => (i === count - 1 ? { ...note, length: notes.at(-1).length } : note)) } };
    });
    const end = Math.max(...parts.map(({ guide }) => guide.notes.at(-1).beat + guide.notes.at(-1).length));
    const before = (list) => list?.filter(({ beat }) => beat < end - NEAR);
    const once = {
        ...template,
        parts,
        chords: before(template.chords),
        ...(template.playChords ? { playChords: before(template.playChords) } : {}),
        sections: (template.sections ?? []).map((section) => ({
            ...section, ...(section.endBeat === undefined ? {} : { endBeat: Math.min(end, section.endBeat) }), phrases: (section.phrases ?? []).filter(([from]) => from < end - NEAR),
        })).filter(({ phrases }) => phrases.length),
    };
    wholes.set(once, template);
    return once;
}

export const wholeOf = (template) => wholes.get(template) ?? template;

export function asFlown(template, flights) {
    const whole = wholeOf(template);
    const count = onceOf(whole);
    const most = Math.max(0, ...flights.map((one) => one?.rings?.length ?? 0));
    return count && most && most <= count ? onceThrough(whole) : whole; // there's never more than a ring a note
}

/** `best` is what's kept of the tune (flight-better.js): one with no `of` is from when it was always sung whole. */
export function opensOnce(template, best = null) {
    const count = onceOf(wholeOf(template));
    return !!count && (!best || (best.of <= count && starsFor({ stars: best.stars, rings: best.of }) < 2));
}
