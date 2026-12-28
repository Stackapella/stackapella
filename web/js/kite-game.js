// Fly the Song (docs/kite-game-plan.md; first built as "Evening Kite", so the page, its files and its counts keep the kite
// name): a folded paper airplane flown by the singer's pitch through a song's tune, or one of its parts. The rules, pure and unit-tested
// (tests/kite-game.test.js); the view (views/kite.js) feeds them the audio clock's beat and the mic's latest reading, and
// the scene (kite-watercolor.js) draws what they say. The game designer's review (coordinator-work/kite-fun-review-
// 2026-12-21.md) set most of the numbers here.
//
// - Height is pitch: the plane's height is a MIDI number, eased toward what's sung. Loudness changes nothing (voice care).
// - Silence where a note is still to be caught lets it sink slowly; once it's caught, in a rest, or in a breath between phrases, the wind holds it.
// - A ring hangs at each melody note, at its pitch and on its beat: it reaches further for a new singer, and closes in as they catch
//   more (flight-reach.js). It's flown through when the plane is near the note, while singing, for a moment inside the note's own time.
// - A syllable that slides on through quick notes ("once" and "was" in Amazing Grace) is one ring, at its first note: the
//   notes after it are its `slide`, which its note on the staff shows and the plane is still judged by.
// - Syllables sung straight on at one pitch ("Twin-kle") are one ring too, and one bar as long as they are together, at the first of them and judged
//   over them all (Hillel, 2026-12-22, of Twinkle: "I think we need less rings, less notes"). They're its `sung`, for the words.
// - A quick note can be over before the plane, which is eased, has come to it. So a voice that was on it is heard for itself, and its ring is given as
//   the note ends (`sangQuick`): on the note as the closest ring has it, however open the rings are, so nothing is won by sliding past.
// - Before the first note is sung the plane waits a breath in its ring, then begins to sink (BREATH): only there, never at a later breath.
// - A flight kept or shared is flown again by the rules it was flown by (`course.rules`, RULES), so its rings and its path are what they were.
// - Each ring caught adds a streamer (eight at most); a miss loses one, never all. A near miss keeps them.
// - Held steady on the note (its centre over the last 0.3 s, so a real vibrato counts), the streamers glow, a gift and
//   never points; held 0.6 s on a long note, the boost (the speed is faked: the rings keep the song's time). A caught ring sung right
//   on its note for about half its length (RIGHT_ON) adds a little to the score on top of its catch. Held steady but
//   off, the plane says which way.
// - Asked for (`?paths`, never by itself), harmony forks: where the alto (or tenor) is three or more semitones from the tune, a
//   second ring offers it, and the plane follows whichever line you hold. Caught rings become stars at the end.

import { octaveFit } from './dsp.js';
import { nowNext } from './flight-next.js';
import { BY_KEY, follower } from './flight-key.js';
import { after, CLOSEST, outside, reachOf, worthOf } from './flight-reach.js';
import { flightWave } from './flight-wave.js';
import { transposeKey } from './staff-layout.js';
import { beatsPerBar, lengthBeats } from './bars.js';

export const WINDS = { breezy: CLOSEST, steady: 0.8, still: 0.5 }; // a ring's reach either side of its note, in semitones
export const STEADY = 0.35; // semitones either side of the note that count as held steady, and as right on it: where the plane is drawn in the middle of its ring (flight-middle.js)
export const HOLDS = 0.6; // seconds: a note shorter than this is only a ring caught (flight-hold.js), with nothing in it to hold
const RIGHT_ON = { arrives: 0.2, share: 0.5, quick: 0.8, some: 0.33, points: 50 }; // that near the note for half of what's left of it once the plane has had these seconds to come, or, under `quick` seconds and on a slide, for a third of it; and what its ring adds to the score then
const [ON_NOTE, NEARLY] = [0.5, 1.5]; // semitones from the note: in tune, and too far to count toward it; between them it counts by how near (as js/scoring.js does)
const TOLD = 2; // seconds sung, at the least, for that to be said
const ARRIVES = 0.2; // seconds into a note before the way to it stops being forgiven
export const GLOW_SECONDS = 0.5; // held steady this long, the streamers glow
export const DRIFT = 2.5; // semitones a second the plane sinks in silence, inside a phrase
export const GLIDE_SECONDS = 0.08; // the plane's easing toward the sung pitch
export const GRACE_BEATS = 0.25; // a note can still be caught this long after it ends
/**
 * The rules' version, a flight's `v` (flight-share.js). 1, to 2026-12-23: only the plane caught a ring, and it sank from the first beat. 2: a quick note sung is
 * caught, and the plane waits a breath before the first. 3: a ring sung right on its note adds to the score; the rings and the plane's way are 2's, and a flight is over
 * no sooner than RESTS after its last note was let go; and it ends with the line that's flown, where a round's other voices sing on. A change to what `step` does with the
 * same voice is a new version, and the old ones stay as they were for ever (tests/flight-rules.test.js). Beside them 4 (BY_KEY, flight-key.js): 3, and the key follows a singer who has lost it. Only a
 * flight that asks for it is flown by that.
 */
export const RULES = 3;
const SAME = 0.05; // beats: two parts that end this near one another end together
export const QUICK = 0.45; // seconds: a note shorter than this can be over before the plane is there
const HEARING = 0.04; // a voice is heard this long after it sang: half of what a reading is taken over (flight-ears.js), and the middle of three
export const BREATH = { waits: 0.35, comes: 0.25 }; // seconds the plane waits for the first note, and its sinking takes to come
export const STALE_SECONDS = 0.15; // a reading older than this is silence
export const RELOCK_SECONDS = 1.5; // this long far from the tune, the octave is found again
export const MAX_STREAMERS = 8;
export const OFF_SECONDS = 0.6; // held steady but off the note this long: "a little high" or "a little low"
const OFF_MOST = 0.75; // and counted no further, so a silence soon forgets it
export const WAY_SECONDS = 0.35; // off the note sounding this long: the way to it, by the plane (longer than a glide between notes)
export const GONE_SECONDS = 0.3; // a note gone by fades from the side view over this
export const FORK_SEMITONES = 3; // a harmony fork only where the part is at least this far from the tune
export const HARMONY_WORTH = 1.5; // a harmony ring counts this much
export const BOOST_SECONDS = 0.6; // the note's centre held steady this long: the boost
export const FULL_BOOST_SECONDS = 2.5; // a note this long (or the last) gets the full boost; one of 2 beats or more, the small
export const SLIDE_SECONDS = 0.5; // a note this quick, sung on the syllable before it, is part of that syllable's ring
export const SLIDE_NOTES = 4; // the most notes to one ring: a long run gets a ring every so often
export const JOIN = { beats: 2, seconds: 2 }; // the most of one pitch to a ring: more, and a line on one note would be one ring, and a slow song empty
const RELOCK_SEMITONES = 8;
const MARGIN = 3; // semitones of sky kept under the lowest note and over the highest
const SHAKE_SECONDS = 0.3; // the plane wobbles with how much the pitch moved over this long

/** The way the course winds, in world units across, at `beat`: gently, like a valley. */
export const pathX = (beat) => Math.sin(beat * 0.16) * 2.4 + Math.sin(beat * 0.055 + 1) * 1.6;

/** The song's tune: its melody part (a barbershop song's lead, Deep River's alto), else its first. */
export const tuneOf = (template) => template.parts.find((part) => part.melody) ?? template.parts[0];

/** How `part` has `tune`'s own notes some beats later, as a voice of a round has them: `{ after, octave }`, `octave` semitones up or down; null when it's another line, or no later. */
export function laterThan(tune, part) {
    const [mine, theirs] = [tune, part].map((one) => (one?.guide?.notes ?? []).filter(({ pitch }) => Number.isFinite(pitch)));
    if (part === tune || !mine.length || theirs.length !== mine.length) return null;
    const [after, octave] = [theirs[0].beat - mine[0].beat, theirs[0].pitch - mine[0].pitch];
    return after > 0 && octave % 12 === 0 && theirs.every((note, i) => note.pitch - mine[i].pitch === octave && Math.abs(note.beat - mine[i].beat - after) < 0.01) ? { after, octave } : null;
}

/** The line a flight follows: the part named by `key`, else the tune. */
const lineOf = (template, key) => (key && template.parts.find((part) => part.key === key)) || tuneOf(template);

const LEAST = 41; // F2: a hum under it is a growl or a creak, whoever made it
/**
 * What a voice that hums `sung` as its low, easy starting note can be asked for: from a fourth under it to a top that depends on how high it hums, since that's all
 * there is to tell a voice by. A man's easy low note (C3) gets to E4, a woman's (A3) to B flat 4, a child's (C4 and over) to C5, and nobody is asked for more than that untried.
 */
export const reachFrom = (sung) => ({ low: Math.min(55, Math.max(LEAST, Math.round(sung) - 5)), high: Math.min(72, Math.max(64, Math.round(65 + ((sung - 50) * 2) / 3))) });

/** How far from the note they hummed a start is felt to be: each half step counts, and an octave is the same note again, so it's nearer than a fifth. */
const surprise = (d) => Math.min(...[-24, -12, 0, 12, 24].map((octave) => Math.abs(octave) / 2 + Math.abs(d - octave)));

/** The move of a line `{ first, low, high }` that starts nearest `sung` and stays in `reach`, of those `can` allows; when none does, the one that goes least past it. */
function startNear(sung, { first, low, high }, reach, can = () => true) {
    let best = null;
    for (let d = -30; d <= 30; d++) {
        const shift = Math.round(sung) - first + d;
        if (!can(shift)) continue;
        const past = Math.max(0, reach.low - (low + shift)) + Math.max(0, high + shift - reach.high);
        const cost = [past, surprise(d), d];
        const at = best ? cost.findIndex((value, i) => value !== best.cost[i]) : 0;
        if (at >= 0 && (!best || cost[at] < best.cost[at])) best = { shift, cost };
    }
    return best;
}

const spanOf = (template, part) => {
    const line = lineOf(template, part);
    return { ...line.range, first: line.guide.notes.find((note) => Number.isFinite(note.pitch)).pitch };
};

/**
 * The key from the note they hummed (`sung`, MIDI): the line (`part`, else the tune) starts on it (Hillel, 2026-12-23: "they should hum the starting note"). When that
 * would take it higher or lower than a voice like theirs goes (`reachFrom`), or out of the range the app has for them (`{ low, high }`, the stronger rule), it
 * starts as near as it can, or an octave away when that's nearer the same thing. Returns the semitones to move the song by.
 */
export function keyFromNote(template, sung, { range = null, part = null } = {}) {
    const near = startNear(sung, spanOf(template, part), range ?? reachFrom(sung));
    const fit = range && near.cost[0] > 0 ? octaveFit(range, lineOf(template, part).range) : null;
    return fit ? fit.octave + fit.transpose : near.shift;
}

/** The key without a note: the saved range's fit, or the song's own. */
export function keyFromRange(template, range, part = null) {
    const fit = range ? octaveFit(range, lineOf(template, part).range) : null;
    return fit ? fit.octave + fit.transpose : 0;
}

/** The harmony to fly or fork into: the alto, or the tenor when the alto won't fit the singer's range; never the tune itself. */
export function harmonyPart(template, shift, range) {
    const tune = tuneOf(template);
    const alto = template.parts.find((part) => part.key === 'alto' && part !== tune);
    const tenor = template.parts.find((part) => part.key === 'tenor' && part !== tune);
    const fits = (part) => part && (!range || (part.range.low + shift >= range.low - 1 && part.range.high + shift <= range.high + 1));
    if (fits(alto)) return alto;
    return fits(tenor) ? tenor : alto ?? tenor ?? null;
}

/** Every note sung in a list of rings, in order: a slide's own notes, a plain ring's one. For whatever needs each height the voice goes to. */
export const everyNote = (rings) => rings.flatMap((ring) => ring.slide ?? [ring]);

/** Everything the picture of a course has to have room for: its rings, the harmony's, and the line of whoever flies beside it (flight-parts.js). */
export const inThePicture = (course) => everyNote([...course.notes, ...course.forks, ...(course.beside ?? [])]);

/** The pitch a ring asks for at `beat`: its own, or the note of its slide then being sung. */
export const midiAt = (ring, beat) => (ring.slide ? (ring.slide.findLast((note) => beat >= note.beat) ?? ring).midi : ring.midi);

const STOPS = /[.;:!?\u2026][\u201d\u2019"')]*$/; // a word that ends like this is breathed after

/**
 * A line's rings. One to a syllable that slides: a quick note with no syllable of its own, straight on from the one before and at another pitch, joins its
 * ring. And, unless `each`, one to syllables sung straight on at one pitch, up to JOIN; never over a rest, a stop, or into a new line of words or phrase (`starts`, beats).
 */
function ringsOf(notes, secondsPerBeat, { each, starts }) {
    const rings = [];
    for (const { starts: opens, ...note } of notes) {
        const ring = rings.at(-1);
        const most = Math.min(JOIN.beats, JOIN.seconds / secondsPerBeat) + 0.01;
        const same = !each && ring && !ring.slide && note.midi === ring.midi && Math.abs(ring.beat + ring.length - note.beat) < 0.01 && note.beat + note.length - ring.beat <= most
            && !opens && !starts.some((beat) => Math.abs(beat - note.beat) < 0.01) && !STOPS.test(ring.sung?.at(-1).lyric ?? ring.lyric ?? '');
        if (same) {
            ring.sung = [...(ring.sung ?? [{ ...ring }]), { ...note }];
            ring.length = note.beat + note.length - ring.beat;
            continue;
        }
        const sung = ring?.slide ?? [ring];
        const last = sung.at(-1);
        const slides = last && !note.lyric && note.length * secondsPerBeat <= SLIDE_SECONDS && note.midi !== last.midi
            && Math.abs(last.beat + last.length - note.beat) < 0.01 && sung.length < SLIDE_NOTES;
        if (!slides) {
            rings.push(note);
            continue;
        }
        const bare = ({ beat, length, midi }) => ({ beat, length, midi });
        const word = ring.sung?.at(-1);
        if (word) ring.sung[ring.sung.length - 1] = { ...word, length: note.beat + note.length - word.beat, slide: [...(word.slide ?? [bare(word)]), bare(note)] }; // the last of them is the one that slides
        ring.slide = [...sung.map(bare), bare(note)];
        ring.length = note.beat + note.length - ring.beat;
    }
    return rings;
}

/** The words of a part's notes, each its syllables, `{ beat, lyric }`. */
function sungWords(part) {
    const words = [];
    let open = false;
    for (const { beat, lyric } of part.guide.notes) {
        if (!lyric) continue;
        if (!open) words.push([]);
        words.at(-1).push({ beat, lyric });
        open = lyric.endsWith('-');
    }
    return words;
}

const spelled = (syllables) => syllables.map(({ lyric }) => lyric.replace(/-$/, '')).join('');
const bareWord = (syllables) => spelled(syllables).toLowerCase().replace(/[^\p{L}\p{N}]+$/u, '');

/**
 * The beginnings of words `line` comes in on the middle of, by the beat it comes in: { 1: 'A' } where the tune sings "A-" of "Amazing" and it rests till
 * "maz-". Only where another part has the same rest of a word from that very beat, and this one was silent for all of the word before it.
 */
function wordsBegun(template, line) {
    const begun = {};
    const others = template.parts.filter((part) => part !== line).flatMap(sungWords).filter((word) => word.length > 1);
    for (const word of sungWords(line)) {
        const [{ beat }] = word;
        const whole = others.find((other) => {
            const at = other.findIndex((syllable) => Math.abs(syllable.beat - beat) < 0.01);
            return at > 0 && bareWord(other.slice(at)) === bareWord(word)
                && !line.guide.notes.some((note) => Number.isFinite(note.pitch) && note.beat < beat - 0.01 && note.beat + note.length > other[0].beat + 0.01);
        });
        if (whole) begun[beat] = spelled(whole.filter((syllable) => syllable.beat < beat - 0.01));
    }
    return begun;
}

/** What in a song may call something in the country it's flown over (flight-world/wonders/moments.js), in beats: the tune's own highest note, its long held ones and its last, so they're the same whichever part is flown. */
function callsOf(tune, secondsPerBeat) {
    const sung = tune.guide.notes.filter((note) => Number.isFinite(note.pitch));
    const peak = sung.reduce((a, b) => (b.pitch > a.pitch || (b.pitch === a.pitch && b.length > a.length) ? b : a), sung[0]);
    return { peak: peak.beat, held: sung.filter((note) => note.length * secondsPerBeat >= FULL_BOOST_SECONDS).map((note) => note.beat), last: sung.at(-1).beat };
}

/**
 * The part of the song its chimes play as rings are caught (flight-chimes.js), in the flight's key: the alto under the tune, or the first other part there is; the tune over any other part.
 * Never one that's sung `beside` it: that would be its echo.
 */
function secondLine(template, flown, shift, beside) {
    const tune = tuneOf(template);
    const notesOf = (part) => (part.guide?.notes ?? []).filter((note) => Number.isFinite(note.pitch)).map((note) => ({ beat: note.beat, length: note.length, midi: note.pitch + shift }));
    const parts = [...(flown === tune ? [] : [tune]), ...template.parts.filter(({ key }) => key === 'alto'), ...template.parts].filter((part, i, all) => part !== flown && all.indexOf(part) === i);
    const sung = (notes) => notes.filter((note) => beside.some((other) => Math.abs(other.beat - note.beat) < 0.01 && (other.midi - note.midi) % 12 === 0)).length > notes.length / 2;
    return parts.map(notesOf).find((notes) => notes.length && !sung(notes)) ?? [];
}

/**
 * The flight for a song: its tune's notes (or `line`'s, the part a flight is of) moved by `shift` semitones, the sky's
 * span, the song's length and tempo, its phrases and rests, `tolerance` (WINDS), and with `harmony` the forks (true, or the part
 * they led to when it was flown before). Only the
 * tune forks: a flight of a harmony part is that part all the way, so it always counts on the part's board. `beside`: another singer's notes,
 * `[{ beat, length, midi }]`, which only take their room in the picture. `octave`: what's added to what's sung (`flight`), for the staff it's
 * read on. `beats` is where the flight ends, and the one place that's worked out: with the last note flown, of this line and those `beside` it. Where the song sings on without them (a
 * round's later voices), `whole` is the song's own length; else there's none. `rules`: the version it's flown by (RULES). `each`: a ring to every note, as flights were before syllables on one pitch shared one. `open`: how open its rings start (flight-reach.js), else every one reaches `tolerance`.
 */
export function courseFrom(template, { shift = 0, tolerance = WINDS.breezy, harmony = false, range = null, line = null, beside = [], octave = 0, open = null, each = false, rules = RULES } = {}) {
    const flown = lineOf(template, line);
    const secondsPerBeat = 60 / (template.tempo || 80);
    const begun = wordsBegun(template, flown);
    const sung = flown.guide.notes
        .filter((note) => Number.isFinite(note.pitch))
        .map((note) => ({ beat: note.beat, length: note.length, midi: note.pitch + shift, lyric: note.lyric ?? null, ...(begun[note.beat] ? { begun: begun[note.beat] } : {}), starts: !!note.br }));
    const listed = (template.sections ?? []).flatMap((section) => section.phrases ?? []);
    const notes = ringsOf(sung, secondsPerBeat, { each, starts: listed.map(([from]) => from) });
    const pitches = [...sung, ...beside].map((note) => note.midi);
    const whole = lengthBeats(template);
    const flownTo = Math.max(...[...sung, ...beside].map((note) => note.beat + note.length));
    const short = rules >= 3 && flownTo < whole - SAME;
    const beats = short ? flownTo : whole;
    const before = ([from]) => !short || from < beats - SAME; // what's after the flight isn't in it
    const phrases = listed.length ? listed.filter(before).map(([from, to]) => [from, short ? Math.min(to, beats) : to]) : [[0, beats]];
    // The rests, where the wind holds the plane: before the line's first note (a round's later voice, a bass that waits),
    // and wherever a note ends before the next begins (a breath between phrases, a rest inside one).
    const gaps = notes[0]?.beat > 0 ? [[0, notes[0].beat]] : [];
    notes.forEach((note, i) => {
        const end = note.beat + note.length;
        if (notes[i + 1] && notes[i + 1].beat > end + 0.01) gaps.push([end, notes[i + 1].beat]);
    });
    // Harmony forks: the part's note at each tune note's start, where it's far enough from the tune; never on a phrase's
    // last note (the parts meet at its cadence, so nobody is lost).
    const forks = [];
    let part = null;
    if (harmony && flown === tuneOf(template)) {
        part = typeof harmony === 'string' ? template.parts.find((p) => p.key === harmony) ?? null : harmonyPart(template, shift, range);
        const last = new Set(phrases.map(([a, b]) => notes.findLastIndex((n) => n.beat >= a && n.beat < b)));
        if (part) notes.forEach((note, i) => {
            if (last.has(i)) return;
            const end = note.beat + note.length;
            const under = part.guide.notes.filter((n) => Number.isFinite(n.pitch) && n.beat < end - 0.01 && note.beat < n.beat + n.length)
                .map((n) => ({ beat: Math.max(n.beat, note.beat), length: Math.min(n.beat + n.length, end) - Math.max(n.beat, note.beat), midi: n.pitch + shift }))
                .reduce((line, n) => (line.at(-1)?.midi === n.midi ? [...line.slice(0, -1), { ...line.at(-1), length: n.beat + n.length - line.at(-1).beat }] : [...line, n]), []);
            if (!(under[0]?.beat === note.beat && Math.abs(under[0].midi - note.midi) >= FORK_SEMITONES)) return;
            forks.push({ beat: note.beat, length: note.length, midi: under[0].midi, pair: i, ...((note.slide || note.sung) && under.length > 1 ? { slide: under } : {}) });
        });
    }
    // The boost's tiers, from the song: the full boost on its long held notes and its last, the small on notes of 2 beats.
    notes.forEach((note, i) => {
        const held = Math.max(...(note.sung ?? [note]).map((one) => one.slide?.[0].length ?? one.length)); // one syllable's, never two's
        const seconds = held * secondsPerBeat;
        note.boost = seconds >= FULL_BOOST_SECONDS || (i === notes.length - 1 && seconds >= 1.2) ? 'full' : held >= 2 ? 'small' : null;
    });
    // The song's high point: its highest note, the longest of them, where the vista opens.
    const peak = sung.reduce((a, b) => (b.midi > a.midi || (b.midi === a.midi && b.length > a.length) ? b : a), sung[0]);
    return {
        song: { id: template.id ?? null, genre: template.genre ?? [] }, // for the world it flies through (flight-world/worlds.js)
        notes,
        peak: { beat: peak.beat, length: peak.length },
        calls: callsOf(tuneOf(template), secondsPerBeat),
        forks,
        ...(beside.length ? { beside } : {}),
        second: secondLine(template, flown, shift, beside),
        part: part?.key ?? null,
        line: flown.key, // the part flown, and the key it's sung in: the staff's (flight-staff.js)
        key: transposeKey(template.key, shift),
        shift,
        octave,
        tolerance,
        open,
        rules,
        low: Math.min(...pitches, ...everyNote(forks).map((f) => f.midi)) - MARGIN,
        high: Math.max(...pitches, ...everyNote(forks).map((f) => f.midi)) + MARGIN,
        beats,
        whole: short ? whole : null,
        secondsPerBeat,
        countIn: countInBeats(template.timeSignature),
        phrases,
        gaps,
        chords: (template.chords ?? []).filter(({ beat }) => before([beat])),
    };
}

/**
 * The course of a flight kept or shared, by its `rings`, a letter for each: one flown before syllables on a pitch shared a ring has its own, a ring to every note.
 * `rules`: its version, 1 when it says none; one from a newer app is flown by the newest here.
 */
export function courseFlown(template, { rules = null, ...options }, rings) {
    const known = { ...options, rules: (rules ?? 1) > BY_KEY ? RULES : rules ?? 1 };
    const course = courseFrom(template, known);
    return !rings || rings.length === course.notes.length ? course : courseFrom(template, { ...known, each: true });
}

/** The count-in's beats, as startRecording counts them: a bar of the song's meter (6/8 is two beats; two bars of those). */
export function countInBeats(timeSignature) {
    const bar = beatsPerBar(timeSignature);
    return bar === 2 ? 4 : bar;
}

/** The beat the singing starts on: the song's first, or a line's own when it's flown alone (flight-again.js). */
export const startOf = (course) => course.starts ?? 0;

/** The beat the first note to sing is on. */
const firstOf = (course) => Math.max(startOf(course), course.notes[course.only?.[0] ?? 0]?.beat ?? 0);

/**
 * The count-in's number at `beat`, counting up with its clicks as Sing's does ("1 2 3", "1 2 3 4": a musician's count, never a
 * countdown): 1 to the bar's last beat, null before the first click and once the song has begun. `from`: the beat it leads to, when that's another line's (flight-pause.js).
 */
export function countNow(course, beat, from = startOf(course)) {
    const before = beat - from;
    if (before >= 0 || before < -course.countIn) return null;
    return Math.min(course.countIn, Math.floor(before + course.countIn + 1e-6) + 1);
}

/** Where a ring hangs, in beats: inside its note, so the plane meets it while the note is sung. */
export const ringBeat = (note) => note.beat + Math.min(0.5, note.length / 2);

/**
 * The octave a singer is judged in when the song is already in its project's key: `wanted` is the shift their own note
 * asked for, `shift` the project's. Added to what's sung, so a low voice flies a high line from the first ring.
 */
export const octaveFor = (wanted, shift) => 12 * Math.round((shift - wanted) / 12) || 0;

/** That octave for a song kept in its key (`shift`), from the note they hummed: the one they'd start nearest it in, and still reach the top. */
export function octaveFrom(template, sung, shift, { range = null, part = null } = {}) {
    return shift - startNear(sung, spanOf(template, part), range ?? reachFrom(sung), (move) => (move - shift) % 12 === 0).shift || 0;
}
/** Where a flight starts beside the note they hummed: 'lower' or 'higher' when it's more than a whole step from it, else null. */
export function startsAway(course, octave, sung) {
    const off = Math.round(course.notes[0].midi - octave - sung);
    return Math.abs(off) <= 2 ? null : off < 0 ? 'lower' : 'higher';
}

/** Whether the plane is as high as ring `i` reaches at `beat` (of its slide, the note then sung). */
export const level = (state, course, i, beat) => !outside(state.rings[i].reach, state.y - midiAt(course.notes[i], beat));

/** Whether ring `i` is one to sing: every one, but in a line flown alone. */
const isIn = ({ only }, i) => !only || (i >= only[0] && i < only[1]);

/** A new flight, the plane at the first note's height, the octave known (from the singer's own note: octaveFor). */
export function flight(course, { octave = 0 } = {}) {
    return {
        y: course.notes[course.only?.[0] ?? 0]?.midi ?? (course.low + course.high) / 2,
        heard: null,
        voiced: null, // the beat a voice was last heard at
        ends: null, // and the one the flight is over at, once it's known (lastBeat)
        begun: false, // whether a note has been sung since the first was due
        octave,
        key: 0, // semitones added to the voice since the song came to its key (flight-key.js), and when that was
        moves: [],
        follows: course.moves || (course.rules >= BY_KEY && !course.free && !course.only) ? follower(course, everyNote(course.notes.flatMap((ring) => ring.sung ?? [ring]))) : null,
        farFor: 0,
        readings: [], // the last three, for their median
        recent: [], // { t, midi } over SHAKE_SECONDS
        wave: flightWave(), // a vibrato in it, for the picture alone: nothing here reads it
        elapsed: 0,
        shake: 0,
        steadyFor: 0,
        steadySeconds: 0,
        sung: 0, // seconds a voice was heard while a note was due, and how much of them was on it (flight-praise.js)
        onNote: 0,
        heldFor: 0, // seconds on this note without leaving it, and the longest of the flight
        longest: 0,
        glow: false,
        boost: null, // 'small' or 'full' while boosting
        offFor: 0,
        offSide: 0, // over the note (1) or under it (-1)
        hint: null,
        lane: 0, // 0 on the tune, 1 on the harmony
        rings: course.notes.map((_, i) => ({ state: isIn(course, i) ? 'ahead' : 'other', told: false, near: 0, sang: 0, closest: Infinity, centered: 0, right: false, sung: 0, onNote: 0, reach: reachOf(course, i, course.open ?? null) })),
        forks: course.forks.map(() => ({ state: 'ahead', told: false, near: 0, sang: 0, closest: Infinity, centered: 0, right: false, sung: 0, onNote: 0, reach: reachOf(course, 0, null) })),
        open: course.open ?? null, // how open the next ring to come into the picture is
        shown: 0, // how many have
        streamers: 0,
        best: 0,
        score: 0,
        extra: 0, // and over it, for the rings sung right on their notes: apart, so it changes nothing else
        events: [],
        trail: [],
        done: false,
    };
}

/** The index of the note sung at `beat`, else of the next to come; -1 after the last. */
export function noteAt(course, beat) {
    return course.notes.findIndex((note, i) => isIn(course, i) && beat < note.beat + note.length);
}

const median3 = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** In a rest: a breath between phrases, or before the line begins (the wind holds the plane there). */
export const inBreath = (course, beat) => course.gaps.some(([a, b]) => beat >= a && beat < b);

/** Seconds a last note is held to be a finale of its own, the least and wholly so: by its length alone, in every song (flight-world/line-lights.js). */
export const HOLD = [1.2, 3];
const RESTS = 0.75; // seconds from the voice's end, after the last note, to the flight's: its gold is seen by itself before the first ring goes up

/** The beat the flight is over at: a beat after the song, and where its last note was caught, however short, never sooner than RESTS after the voice let it go. Nobody waits for one that was missed, nor in a flight by the rules before this (version 3). */
function endsAt(course, state) {
    const [note, ring] = [course.notes.at(-1), state.rings.at(-1)];
    const held = course.rules >= 3 && !course.free && ring?.state === 'through';
    const left = held ? Math.min(note.beat + note.length, Math.max(note.beat, state.voiced ?? 0)) : 0;
    return held ? Math.max(course.beats + 1, left + RESTS / course.secondsPerBeat) : course.beats + 1;
}
/** How far on in the song the picture may be: to the beat its flight is over at. */
export const lastBeat = (course, state) => course.ends ?? state.ends ?? course.beats + 1;

/** Whether a note is over before the plane may be there, and so heard for itself (`sangQuick`). */
const isQuick = (course, note) => course.rules !== 1 && note.length * course.secondsPerBeat < QUICK;

/** The beat a note's ring may begin to dry at, uncaught: its end, and for a quick one the moment after, when the voice on it has been heard out. */
export const driesAt = (course, note) => note.beat + note.length + (isQuick(course, note) ? 1.5 * HEARING : 0) / course.secondsPerBeat;

/** How long a voice has to be in a note's ring, in seconds. */
const enough = (note, course) => Math.min(0.15, 0.35 * note.length * course.secondsPerBeat);

/**
 * Whether a quick note was sung, now that it has ended: the voice by itself, as it's heard, was on it as long as the plane would have to be. The closest
 * ring's reach, never a wide one's: a voice on its way past is in a wide ring too. Until it ends the plane may still catch it, in its own time.
 */
function sangQuick(state, course, ring, note, beat, dt) {
    if (!isQuick(course, note)) return false;
    const seconds = note.length * course.secondsPerBeat;
    const sung = (beat - note.beat) * course.secondsPerBeat - HEARING; // since it began
    if (sung >= seconds) return ring.sang >= enough(note, course);
    const on = state.heard !== null && Math.abs(state.heard - midiAt(note, beat - HEARING / course.secondsPerBeat)) <= course.tolerance;
    if (sung >= 0 && on) ring.sang += dt;
    return false;
}

/** Whether what the rules said is a ring to show and sound now: one just told, or just caught and not told before it. */
export const isNews = ({ type, told }) => type === 'told' || (type === 'catch' && !told);

/** Whether a ring is caught, for whatever shows or tells it: a quick one's as soon as that's certain (`told`), a moment before the rules count it. The count itself, the score and the streamers go by its `state` alone. */
export const isCaught = (ring) => ring.state === 'through' || ring.told;

/** Tells a quick note's ring the moment enough of it has been sung: nothing can lose it from there, but in a fork, where the other way may still be the one caught. */
function tellSoon(state, course, ring, note, index) {
    if (ring.told || !isQuick(course, note) || ring.sang < enough(note, course) || course.forks.some(({ pair }) => pair === index)) return;
    ring.told = true;
    state.events.push({ type: 'told', index, fork: false });
}

/** One ring judged: caught (true), or missed once its time is over (near or not). */
function judge(state, course, ring, note, beat, dt, { fork = false, index }) {
    const end = note.beat + note.length + GRACE_BEATS;
    const inside = beat >= note.beat && beat < end;
    const off = outside(ring.reach, state.y - midiAt(note, beat));
    if (inside && state.heard !== null) ring.closest = Math.min(ring.closest, off);
    const there = inside && state.heard !== null && !off;
    if (there) ring.near += dt;
    if ((there && ring.near >= enough(note, course)) || sangQuick(state, course, ring, note, beat, dt)) {
        ring.state = 'through';
        ring.at = beat;
        state.streamers = Math.min(MAX_STREAMERS, state.streamers + 1);
        state.best = Math.max(state.best, state.streamers);
        state.score += Math.round(((fork ? 100 * HARMONY_WORTH : 100) + 25 * state.streamers) * worthOf(ring.reach, course.tolerance));
        if (state.open !== null) state.open = after(state.open, true);
        state.events.push({ type: 'catch', index, fork, told: ring.told });
        return true;
    }
    if (beat >= end) {
        ring.state = 'missed';
        if (!fork) {
            const near = ring.closest <= course.tolerance;
            if (state.open !== null && ring.closest < Infinity) state.open = after(state.open, false); // a ring nobody sang at says nothing of the voice
            if (!near) state.streamers = Math.max(0, state.streamers - 1);
            state.events.push({ type: near ? 'near' : 'miss', index, fork });
        }
    }
    return false;
}

/**
 * How long a ring's note has been sung right on it: by the plane that near its height, which is where it's drawn in the ring's middle, so the eye and the score
 * agree. A quick note is over before the plane has settled, and on a slide it's always on its way, so on those the voice by itself counts too, as it does for catching
 * a quick one (sangQuick). So every ring of every song can be sung right on (tests/kite-game.test.js).
 */
const passing = (course, note) => !!note.slide || note.length * course.secondsPerBeat < RIGHT_ON.quick;
function centering(state, course, ring, note, beat, dt) {
    if (course.rules < 3 || state.heard === null) return;
    const near = (height, at) => Math.abs(height - midiAt(note, at)) <= STEADY;
    if (near(state.y, beat) || (passing(course, note) && near(state.heard, beat - HEARING / course.secondsPerBeat))) ring.centered += dt;
}
/** Whether a caught ring has now been sung right on for long enough. Said once, as soon as it's so, and nothing is taken for one that isn't. */
function rightOn(state, course, ring, note, { fork = false, index }) {
    if (course.rules < 3 || ring.right || ring.state !== 'through') return;
    const seconds = note.length * course.secondsPerBeat;
    if (ring.centered < (passing(course, note) ? RIGHT_ON.some * seconds : RIGHT_ON.share * (seconds - RIGHT_ON.arrives))) return;
    ring.right = true;
    state.extra += RIGHT_ON.points;
    state.events.push({ type: 'right', index, fork });
}

/**
 * One step of the flight: `beat` on the audio clock, `midi` the latest reading (fractional, null when unvoiced), `dt`
 * seconds since the last step. Changes and returns `state`; `state.events` gathers catches, near misses and misses for the
 * view to sound and draw (it empties them).
 */
export function step(state, course, { beat, midi, dt }) {
    if (state.done) return state;
    state.elapsed += dt;
    state.follows?.glides(state, beat);
    // A ring keeps the reach it comes into the picture with.
    const { shownFrom } = nowNext(course);
    for (; state.shown < course.notes.length && beat >= shownFrom[state.shown]; state.shown += 1) {
        if (state.open !== null) state.rings[state.shown].reach = reachOf(course, state.shown, state.open);
    }
    const at = noteAt(course, beat);
    const index = at === -1 ? (course.only?.[1] ?? course.notes.length) - 1 : at;
    const tune = course.notes[index];
    const forkIndex = course.forks.findIndex((f) => f.pair === index);
    const expected = state.lane > 0.5 && forkIndex >= 0 ? midiAt(course.forks[forkIndex], beat) : midiAt(tune, beat);
    state.heard = null;
    if (midi !== null && midi !== undefined) {
        // The median of the last three readings: one frame's octave jump never moves the plane.
        state.readings = [...state.readings.slice(-2), midi];
        let heard = median3(state.readings) + state.octave + state.key;
        state.farFor = Math.abs(heard - expected) > RELOCK_SEMITONES ? state.farFor + dt : 0;
        if (state.farFor >= RELOCK_SECONDS) {
            state.octave = Math.round((expected - state.key - median3(state.readings)) / 12) * 12;
            heard = median3(state.readings) + state.octave + state.key;
            state.farFor = 0;
        }
        state.heard = heard;
        state.begun ||= beat >= firstOf(course);
        state.y += (heard - state.y) * (1 - Math.exp(-dt / GLIDE_SECONDS));
        state.recent = [...state.recent.filter((r) => state.elapsed - r.t <= SHAKE_SECONDS), { t: state.elapsed, midi: heard }];
    } else {
        state.readings = [];
        state.recent = [];
        // How long a note is held is the singer's own choice (docs/design-rules.md, "The plane says sharp or flat, and nothing else does"): once its ring is caught the plane glides on.
        const sung = [state.rings[index], state.forks[forkIndex]].some((ring) => ring?.state === 'through');
        const waited = state.begun || course.rules === 1 ? 1 : Math.min(1, Math.max(0, ((beat - firstOf(course)) * course.secondsPerBeat - BREATH.waits) / BREATH.comes));
        if (beat >= startOf(course) && !sung && !inBreath(course, beat)) state.y = Math.max(course.low, state.y - DRIFT * waited * dt);
    }
    state.wave.hear(state.heard, state.y);
    if (state.recent.length > 2) {
        const mean = state.recent.reduce((t, r) => t + r.midi, 0) / state.recent.length;
        const sd = Math.sqrt(state.recent.reduce((t, r) => t + (r.midi - mean) ** 2, 0) / state.recent.length);
        state.shake = Math.min(1, sd / 0.6);
    } else state.shake = 0;
    if (beat < startOf(course)) return state; // the count-in: the plane answers, nothing is judged yet

    state.follows?.hears(state, beat);

    // The lane: toward the harmony while its ring is the nearer, back to the tune where the lines meet.
    let lane = 0;
    if (forkIndex >= 0 && state.heard !== null) lane = Math.abs(state.y - midiAt(course.forks[forkIndex], beat)) + 0.5 < Math.abs(state.y - midiAt(tune, beat)) ? 1 : 0;
    else if (forkIndex >= 0) lane = state.lane > 0.5 ? 1 : 0;
    state.lane += (lane - state.lane) * (1 - Math.exp(-dt / course.secondsPerBeat));

    course.forks.forEach((fork, i) => {
        const ring = state.forks[i];
        if (ring.state !== 'ahead') return;
        if (state.rings[fork.pair].state === 'through') ring.state = 'other';
        else if (judge(state, course, ring, fork, beat, dt, { index: i, fork: true })) state.rings[fork.pair].state = 'other'; // you sang the harmony there
        else if (ring.state === 'missed') ring.state = 'other';
    });
    course.notes.forEach((note, i) => {
        const ring = state.rings[i];
        if (ring.state !== 'ahead') return;
        if (judge(state, course, ring, note, beat, dt, { index: i })) {
            const f = course.forks.findIndex((x) => x.pair === i);
            if (f >= 0 && state.forks[f].state === 'ahead') state.forks[f].state = 'other';
        } else tellSoon(state, course, ring, note, i);
    });

    const now = at === -1 ? null : course.notes[index];
    const target = now ? (state.lane > 0.5 && forkIndex >= 0 ? midiAt(course.forks[forkIndex], beat) : midiAt(now, beat)) : null;
    const sounding = now && beat >= now.beat;
    if (sounding) {
        centering(state, course, state.rings[index], now, beat, dt);
        if (forkIndex >= 0) centering(state, course, state.forks[forkIndex], course.forks[forkIndex], beat, dt);
    }
    course.notes.forEach((note, i) => rightOn(state, course, state.rings[i], note, { index: i })); // each of them: a quick one is caught a moment after it's over
    course.forks.forEach((note, i) => rightOn(state, course, state.forks[i], note, { index: i, fork: true }));
    // Steady is the note's centre: the mean of the last 0.3 s, so a singer's real vibrato is steady too.
    const centre = state.recent.length ? state.recent.reduce((t, r) => t + r.midi, 0) / state.recent.length : null;
    const steadyVoice = state.heard !== null && centre !== null;
    const steady = sounding && steadyVoice && Math.abs(centre - target) <= STEADY;
    state.steadyFor = steady ? state.steadyFor + dt : 0;
    state.glow = state.steadyFor >= GLOW_SECONDS;
    state.boost = state.steadyFor >= BOOST_SECONDS ? now.boost : null;
    if (state.glow) {
        state.steadySeconds += dt;
    }
    // How it went, for the end alone: only what was sung is counted, so a note let go early takes nothing away.
    const away = sounding && steadyVoice ? Math.abs(centre - target) : null;
    if (away !== null && (beat - now.beat) * course.secondsPerBeat >= Math.min(ARRIVES, 0.35 * now.length * course.secondsPerBeat)) {
        state.sung += dt;
        const on = dt * Math.min(1, Math.max(0, 1 - (away - ON_NOTE) / (NEARLY - ON_NOTE)));
        state.onNote += on;
        state.rings[index].sung += dt; // and note by note, for the line that was furthest off (flight-again.js, astrayLine)
        state.rings[index].onNote += on;
    }
    state.heldFor = away !== null && away <= ON_NOTE ? state.heldFor + dt : 0;
    state.longest = Math.max(state.longest, state.heldFor);
    // Held steady but off the note: which way, kindly, never in a rest.
    const off = sounding && steadyVoice ? centre - target : 0;
    const { reach } = state.lane > 0.5 && forkIndex >= 0 ? state.forks[forkIndex] : state.rings[index];
    // Off the other way than a moment ago (the next note is over the plane, the last was under it): counted from here, so a glide says nothing.
    const side = outside(reach, off) ? Math.sign(off) : 0;
    // A breathy voice that drops out for a moment only runs it down, so it needn't be told all over again.
    if (sounding && !steadyVoice) state.offFor = Math.max(0, state.offFor - dt);
    else {
        state.offFor = !side ? 0 : side === state.offSide ? Math.min(OFF_MOST, state.offFor + dt) : dt;
        state.offSide = side;
    }
    state.hint = steadyVoice && state.offFor >= OFF_SECONDS ? (off > 0 ? 'high' : 'low') : null;

    if (!state.trail.length || beat - state.trail[state.trail.length - 1].beat >= 0.05) state.trail.push({ beat, y: state.y });
    if (state.heard !== null) state.voiced = beat;
    if (beat >= course.beats) state.ends ??= endsAt(course, state);
    if (beat >= lastBeat(course, state)) state.done = true;
    return state;
}

/**
 * The flight's result: stars (rings caught, the harmony's among them), the score (`plain` without what the `right` rings, sung right on their notes, added), the most streamers, seconds held steady, how much of what was sung was in
 * tune (0 to 1, null when too little was heard to say) and the longest a note was held on its pitch, in seconds.
 */
export function result(state) {
    const tune = state.rings.filter((ring) => ring.state === 'through').length;
    const harmony = state.forks.filter((ring) => ring.state === 'through').length;
    const right = [...state.rings, ...state.forks].filter((ring) => ring.right).length;
    return { stars: tune + harmony, harmony, rings: state.rings.length, score: Math.round(state.score + state.extra), plain: Math.round(state.score), right, best: state.best, steadySeconds: Math.round(state.steadySeconds), tune: state.sung >= TOLD ? state.onNote / state.sung : null, longest: state.longest };
}

/** The note to fly to at `beat`: the one sounding, else the next to come (the harmony's on its path); null after the last. */
function noteToFly(state, course, beat) {
    const i = noteAt(course, beat);
    if (i < 0) return null;
    return (state.lane > 0.5 && course.forks.find((fork) => fork.pair === i)) || course.notes[i];
}

/**
 * Which way to the note, for the sign (flight-sign.js): `{ note, semitones, out, way, caught, sung, left }`. `way` is 'higher' or 'lower' once a voice has been off the note sounding for WAY_SECONDS (a glide between notes
 * says nothing), and never in silence, a rest, or once its ring is caught; `sung` and `left` are the seconds the note has sounded and still has. Null after the last note.
 */
export function wayTo(state, course, beat) {
    const note = course.free ? null : noteToFly(state, course, beat); // singing freely (flight-together.js), no note is the one to sing
    if (!note) return null;
    const ring = state.rings[course.notes.indexOf(note)] ?? state.forks[course.forks.indexOf(note)];
    const caught = isCaught(ring);
    const semitones = midiAt(note, beat) - state.y;
    const out = outside(ring.reach, -semitones); // of its ring
    const off = !caught && state.heard !== null && state.offFor >= WAY_SECONDS && beat >= note.beat && out > 0;
    return { note, semitones, out, way: off ? (semitones > 0 ? 'higher' : 'lower') : null, caught, sung: (beat - note.beat) * course.secondsPerBeat, left: (note.beat + note.length - beat) * course.secondsPerBeat };
}

/**
 * The course seen from the side at `beat`, as `[{ note, kind, fork, alpha, reach }]`: the 'next' note to catch, the 'later' ones
 * the picture shows too (flight-next.js, three to sing at most), one 'caught' and still held, and those 'gone' by, which fade over GONE_SECONDS. A note stays 'next' to its end if it isn't
 * caught, though its ring may already be behind the plane; the grace after its end is still judged, but the eye moves on.
 */
export function marksAt(state, course, beat) {
    const end = (note) => note.beat + note.length;
    const next = course.notes.findIndex((note, i) => state.rings[i].state === 'ahead' && !state.rings[i].told && beat < end(note));
    const shown = new Set(nowNext(course).at(beat).map(({ index }) => index));
    const marks = [];
    const add = (note, ring, fork, isNext, index) => {
        const alpha = Math.min(1, 1 - ((beat - end(note)) * course.secondsPerBeat) / GONE_SECONDS);
        if (alpha <= 0) return;
        const kind = isNext ? 'next' : isCaught(ring) ? 'caught' : ring.state === 'ahead' && beat < end(note) ? 'later' : 'gone';
        if (kind === 'later' && !shown.has(index)) return;
        marks.push({ note, kind, fork, alpha, reach: ring.reach });
    };
    course.forks.forEach((note, i) => add(note, state.forks[i], true, false, note.pair));
    course.notes.forEach((note, i) => add(note, state.rings[i], false, i === next, i));
    return marks;
}

/** The latest reading's pitch, or null when it's unvoiced or too old to trust (`at` and `now` on the audio clock). */
export function freshMidi(reading, now) {
    if (!reading || reading.midi === null || reading.midi === undefined) return null;
    return now - reading.at <= STALE_SECONDS ? reading.midi : null;
}

// Each kind of chord's tones, in half steps over its root: every kind the songs have.
const STEPS = {
    min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], dom7: [0, 4, 7, 10], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10],
    maj6: [0, 4, 7, 9], min6: [0, 3, 7, 9], add9: [0, 4, 7, 2], dim7: [0, 3, 6, 9], hdim7: [0, 3, 6, 10],
};
/** The chord sounding at `beat` as pitch classes, in the course's key. */
export function chordAt(course, beat) {
    const chord = [...course.chords].reverse().find((c) => c.beat <= beat) ?? course.chords[0];
    if (!chord) return null;
    const steps = STEPS[chord.quality] ?? [0, 4, 7];
    return steps.map((s) => (((chord.root + s + course.shift) % 12) + 12) % 12);
}
