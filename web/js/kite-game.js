// Fly the Song (docs/kite-game-plan.md; first built as "Evening Kite", so the page, its files and its counts keep the kite
// name): a folded paper airplane flown by the singer's pitch through a song's melody. The rules, pure and unit-tested
// (tests/kite-game.test.js); the view (views/kite.js) feeds them the audio clock's beat and the mic's latest reading, and
// the scene (kite-watercolor.js) draws what they say. The game designer's review (coordinator-work/kite-fun-review-
// 2026-12-21.md) set most of the numbers here.
//
// - Height is pitch: the plane's height is a MIDI number, eased toward what's sung. Loudness changes nothing (voice care).
// - Silence lets it sink slowly inside a phrase; between phrases the wind holds it while you breathe.
// - A ring hangs at each melody note, at its pitch and on its beat, its size the wind's tolerance (Breezy on a first
//   flight). It's flown through when the plane is near the note, while singing, for a moment inside the note's own time.
// - Each ring caught adds a streamer (eight at most); a miss loses one, never all. A near miss keeps them.
// - Held steady on the note (its centre over the last 0.3 s, so a real vibrato counts), the streamers glow and steadiness
//   counts; held 0.6 s on a long note, the boost (the speed is faked: the rings keep the song's time). Held steady but
//   off, the plane says which way.
// - After a first finished flight, harmony forks: where the alto (or tenor) is three or more semitones from the tune, a
//   second ring offers it, and the plane follows whichever line you hold. Caught rings become stars at the end.

import { octaveFit } from './dsp.js';
import { lengthBeats } from './templates.js';

export const WINDS = { breezy: 1.1, steady: 0.8, still: 0.5 }; // a ring's reach either side of its note, in semitones
export const STEADY = 0.35; // semitones either side of the note that count as held steady
export const GLOW_SECONDS = 0.5; // held steady this long, the streamers glow
export const DRIFT = 2.5; // semitones a second the plane sinks in silence, inside a phrase
export const GLIDE_SECONDS = 0.08; // the plane's easing toward the sung pitch
export const GRACE_BEATS = 0.25; // a note can still be caught this long after it ends
export const STALE_SECONDS = 0.15; // a reading older than this is silence
export const RELOCK_SECONDS = 1.5; // this long far from the tune, the octave is found again
export const MAX_STREAMERS = 8;
export const OFF_SECONDS = 0.6; // held steady but off the note this long: "a little high" or "a little low"
export const FORK_SEMITONES = 3; // a harmony fork only where the part is at least this far from the tune
export const HARMONY_WORTH = 1.5; // a harmony ring counts this much
export const BOOST_SECONDS = 0.6; // the note's centre held steady this long: the boost
export const FULL_BOOST_SECONDS = 2.5; // a note this long (or the last) gets the full boost; one of 2 beats or more, the small
const RELOCK_SEMITONES = 8;
const MARGIN = 3; // semitones of sky kept under the lowest note and over the highest
const SHAKE_SECONDS = 0.3; // the plane wobbles with how much the pitch moved over this long

/** The way the course winds, in world units across, at `beat`: gently, like a valley. */
export const pathX = (beat) => Math.sin(beat * 0.16) * 2.4 + Math.sin(beat * 0.055 + 1) * 1.6;

const melodyOf = (template) => template.parts.find((part) => part.melody) ?? template.parts[0];

/**
 * The key from the singer's own note (`sung`, MIDI): their note about 40% up the melody's span, and never more than 8
 * semitones under its top. A high note with no range: the top at most 4 over it. With a saved range (`{ low, high }`)
 * as the guardrail: the nearest shift that fits it, unless that is more than 3 semitones from the note's, when the range
 * wins (a nervous note). Returns the semitones to move the song by.
 */
export function keyFromNote(template, sung, { range = null } = {}) {
    const { low, high } = melodyOf(template).range;
    const span = high - low;
    let shift = Math.round(sung - (low + 0.4 * span));
    shift = Math.min(shift, Math.round(sung) + 8 - high);
    if (!range && sung >= 70) shift = Math.min(shift, Math.round(sung) + 4 - high);
    if (!range) return shift;
    for (const d of [0, 1, -1, 2, -2, 3, -3]) {
        if (low + shift + d >= range.low && high + shift + d <= range.high) return shift + d;
    }
    const fit = octaveFit(range, { low, high });
    return fit ? fit.octave + fit.transpose : shift;
}

/** The key without a note: the saved range's fit, or the song's own. */
export function keyFromRange(template, range) {
    const fit = range ? octaveFit(range, melodyOf(template).range) : null;
    return fit ? fit.octave + fit.transpose : 0;
}

/** The harmony to fork into: the alto, or the tenor when the alto won't fit the singer's range. */
function harmonyPart(template, shift, range) {
    const alto = template.parts.find((part) => part.key === 'alto');
    const tenor = template.parts.find((part) => part.key === 'tenor');
    const fits = (part) => part && (!range || (part.range.low + shift >= range.low - 1 && part.range.high + shift <= range.high + 1));
    if (fits(alto)) return alto;
    return fits(tenor) ? tenor : alto ?? null;
}

/**
 * The flight for a song: its melody's notes moved by `shift` semitones, the sky's span, the song's length and tempo, its
 * phrases (and the breaths between them), `tolerance` (WINDS), and with `harmony` the forks.
 */
export function courseFrom(template, { shift = 0, tolerance = WINDS.breezy, harmony = false, range = null } = {}) {
    const notes = melodyOf(template).guide.notes
        .filter((note) => Number.isFinite(note.pitch))
        .map((note) => ({ beat: note.beat, length: note.length, midi: note.pitch + shift, lyric: note.lyric ?? null }));
    const pitches = notes.map((note) => note.midi);
    const beats = lengthBeats(template);
    const listed = (template.sections ?? []).flatMap((section) => section.phrases ?? []);
    const phrases = listed.length ? listed : [[0, beats]];
    // The breaths between phrases: from a phrase's last note's end to the next phrase's first note.
    const gaps = [];
    phrases.forEach(([start], k) => {
        if (!k) return;
        const before = notes.filter((n) => n.beat < start).at(-1);
        const after = notes.find((n) => n.beat >= start);
        if (before && after) gaps.push([before.beat + before.length, after.beat]);
    });
    // Harmony forks: the part's note at each tune note's start, where it's far enough from the tune; never on a phrase's
    // last note (the parts meet at its cadence, so nobody is lost).
    const forks = [];
    let part = null;
    if (harmony) {
        part = harmonyPart(template, shift, range);
        const last = new Set(phrases.map(([a, b]) => notes.findLastIndex((n) => n.beat >= a && n.beat < b)));
        if (part) notes.forEach((note, i) => {
            if (last.has(i)) return;
            const under = part.guide.notes.find((n) => Number.isFinite(n.pitch) && n.beat <= note.beat && note.beat < n.beat + n.length);
            if (under && Math.abs(under.pitch + shift - note.midi) >= FORK_SEMITONES) forks.push({ beat: note.beat, length: note.length, midi: under.pitch + shift, pair: i });
        });
    }
    // The boost's tiers, from the song: the full boost on its long held notes and its last, the small on notes of 2 beats.
    const secondsPerBeat = 60 / (template.tempo || 80);
    notes.forEach((note, i) => {
        const seconds = note.length * secondsPerBeat;
        note.boost = seconds >= FULL_BOOST_SECONDS || (i === notes.length - 1 && seconds >= 1.2) ? 'full' : note.length >= 2 ? 'small' : null;
    });
    // The song's high point: its highest note, the longest of them, where the vista opens.
    const peak = notes.reduce((a, b) => (b.midi > a.midi || (b.midi === a.midi && b.length > a.length) ? b : a), notes[0]);
    return {
        notes,
        peak: { beat: peak.beat, length: peak.length },
        forks,
        part: part?.key ?? null,
        shift,
        tolerance,
        low: Math.min(...pitches, ...forks.map((f) => f.midi)) - MARGIN,
        high: Math.max(...pitches, ...forks.map((f) => f.midi)) + MARGIN,
        beats,
        secondsPerBeat,
        beatsPerBar: Number.parseInt(String(template.timeSignature ?? '4/4').split('/')[0], 10) || 4,
        phrases,
        gaps,
        chords: template.chords ?? [],
    };
}

/** Where a ring hangs, in beats: inside its note, so the plane meets it while the note is sung. */
export const ringBeat = (note) => note.beat + Math.min(0.5, note.length / 2);

/** A new flight, the plane at the first note's height, the octave known (the key came from the singer's own note). */
export function flight(course) {
    return {
        y: course.notes[0]?.midi ?? (course.low + course.high) / 2,
        heard: null,
        octave: 0,
        farFor: 0,
        readings: [], // the last three, for their median
        recent: [], // { t, midi } over SHAKE_SECONDS
        elapsed: 0,
        shake: 0,
        steadyFor: 0,
        steadySeconds: 0,
        glow: false,
        boost: null, // 'small' or 'full' while boosting
        offFor: 0,
        hint: null,
        lane: 0, // 0 on the tune, 1 on the harmony
        rings: course.notes.map(() => ({ state: 'ahead', near: 0, closest: Infinity })),
        forks: course.forks.map(() => ({ state: 'ahead', near: 0, closest: Infinity })),
        streamers: 0,
        best: 0,
        score: 0,
        events: [],
        trail: [],
        done: false,
    };
}

/** The index of the note sung at `beat`, else of the next to come; -1 after the last. */
export function noteAt(course, beat) {
    return course.notes.findIndex((note) => beat < note.beat + note.length);
}

const median3 = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** In a breath between phrases (the wind holds the plane there). */
export const inBreath = (course, beat) => course.gaps.some(([a, b]) => beat >= a && beat < b);

/** One ring judged: caught (true), or missed once its time is over (near or not). */
function judge(state, course, ring, note, beat, dt, { fork = false, index }) {
    const end = note.beat + note.length + GRACE_BEATS;
    const tolerance = course.tolerance;
    const inside = beat >= note.beat && beat < end;
    if (inside && state.heard !== null) ring.closest = Math.min(ring.closest, Math.abs(state.y - note.midi));
    if (inside && state.heard !== null && Math.abs(state.y - note.midi) <= tolerance) {
        ring.near += dt;
        if (ring.near >= Math.min(0.15, 0.35 * note.length * course.secondsPerBeat)) {
            ring.state = 'through';
            state.streamers = Math.min(MAX_STREAMERS, state.streamers + 1);
            state.best = Math.max(state.best, state.streamers);
            state.score += Math.round((fork ? 100 * HARMONY_WORTH : 100) + 25 * state.streamers);
            state.events.push({ type: 'catch', index, fork });
            return true;
        }
    } else if (beat >= end) {
        ring.state = 'missed';
        if (!fork) {
            const near = ring.closest <= tolerance * 2;
            if (!near) state.streamers = Math.max(0, state.streamers - 1);
            state.events.push({ type: near ? 'near' : 'miss', index, fork });
        }
    }
    return false;
}

/**
 * One step of the flight: `beat` on the audio clock, `midi` the latest reading (fractional, null when unvoiced), `dt`
 * seconds since the last step. Changes and returns `state`; `state.events` gathers catches, near misses and misses for the
 * view to sound and draw (it empties them).
 */
export function step(state, course, { beat, midi, dt }) {
    if (state.done) return state;
    state.elapsed += dt;
    const at = noteAt(course, beat);
    const index = at === -1 ? course.notes.length - 1 : at;
    const tune = course.notes[index];
    const forkIndex = course.forks.findIndex((f) => f.pair === index);
    const expected = state.lane > 0.5 && forkIndex >= 0 ? course.forks[forkIndex].midi : tune.midi;
    state.heard = null;
    if (midi !== null && midi !== undefined) {
        // The median of the last three readings: one frame's octave jump never moves the plane.
        state.readings = [...state.readings.slice(-2), midi];
        let heard = median3(state.readings) + state.octave;
        state.farFor = Math.abs(heard - expected) > RELOCK_SEMITONES ? state.farFor + dt : 0;
        if (state.farFor >= RELOCK_SECONDS) {
            state.octave = Math.round((expected - median3(state.readings)) / 12) * 12;
            heard = median3(state.readings) + state.octave;
            state.farFor = 0;
        }
        state.heard = heard;
        state.y += (heard - state.y) * (1 - Math.exp(-dt / GLIDE_SECONDS));
        state.recent = [...state.recent.filter((r) => state.elapsed - r.t <= SHAKE_SECONDS), { t: state.elapsed, midi: heard }];
    } else {
        state.readings = [];
        state.recent = [];
        if (beat >= 0 && !inBreath(course, beat)) state.y = Math.max(course.low, state.y - DRIFT * dt);
    }
    if (state.recent.length > 2) {
        const mean = state.recent.reduce((t, r) => t + r.midi, 0) / state.recent.length;
        const sd = Math.sqrt(state.recent.reduce((t, r) => t + (r.midi - mean) ** 2, 0) / state.recent.length);
        state.shake = Math.min(1, sd / 0.6);
    } else state.shake = 0;
    if (beat < 0) return state; // the count-in: the plane answers, nothing is judged yet

    // The lane: toward the harmony while its ring is the nearer, back to the tune where the lines meet.
    let lane = 0;
    if (forkIndex >= 0 && state.heard !== null) lane = Math.abs(state.y - course.forks[forkIndex].midi) + 0.5 < Math.abs(state.y - tune.midi) ? 1 : 0;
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
        }
    });

    const now = at === -1 ? null : course.notes[index];
    const target = now ? (state.lane > 0.5 && forkIndex >= 0 ? course.forks[forkIndex].midi : now.midi) : null;
    const sounding = now && beat >= now.beat;
    // Steady is the note's centre: the mean of the last 0.3 s, so a singer's real vibrato is steady too.
    const centre = state.recent.length ? state.recent.reduce((t, r) => t + r.midi, 0) / state.recent.length : null;
    const steadyVoice = state.heard !== null && centre !== null;
    const steady = sounding && steadyVoice && Math.abs(centre - target) <= STEADY;
    state.steadyFor = steady ? state.steadyFor + dt : 0;
    state.glow = state.steadyFor >= GLOW_SECONDS;
    state.boost = state.steadyFor >= BOOST_SECONDS ? now.boost : null;
    if (state.glow) {
        state.steadySeconds += dt;
        state.score += 25 * dt;
    }
    // Held steady but off the note: which way, kindly, never in a rest.
    const off = sounding && steadyVoice ? centre - target : 0;
    state.offFor = Math.abs(off) > course.tolerance ? state.offFor + dt : 0;
    state.hint = state.offFor >= OFF_SECONDS ? (off > 0 ? 'high' : 'low') : null;

    if (!state.trail.length || beat - state.trail[state.trail.length - 1].beat >= 0.05) state.trail.push({ beat, y: state.y });
    if (beat >= course.beats + 1) state.done = true;
    return state;
}

/** The flight's result: stars (rings caught, the harmony's among them), the score, the most streamers and seconds held steady. */
export function result(state) {
    const tune = state.rings.filter((ring) => ring.state === 'through').length;
    const harmony = state.forks.filter((ring) => ring.state === 'through').length;
    return { stars: tune + harmony, harmony, rings: state.rings.length, score: Math.round(state.score), best: state.best, steadySeconds: Math.round(state.steadySeconds) };
}

/** The phrase's words at `beat`, as `[{ text, now }]` (syllables joined as the score writes them), or [] between phrases. */
export function wordsAt(course, beat) {
    const phrase = course.phrases.find(([from, to]) => beat >= from - 1 && beat < to) ?? (beat < 0 ? course.phrases[0] : null);
    if (!phrase) return [];
    const [from, to] = phrase;
    const index = noteAt(course, beat);
    const words = [];
    course.notes.forEach((note, i) => {
        if (note.beat < from || note.beat >= to || !note.lyric) return;
        const joined = words.length && words[words.length - 1].open;
        const text = note.lyric.replace(/-$/, '');
        if (joined) {
            const last = words[words.length - 1];
            last.text += text;
            last.now ||= i === index;
            last.open = note.lyric.endsWith('-');
        } else {
            words.push({ text, now: i === index, open: note.lyric.endsWith('-') });
        }
    });
    return words.map(({ text, now }) => ({ text, now }));
}

/** The latest reading's pitch, or null when it's unvoiced or too old to trust (`at` and `now` on the audio clock). */
export function freshMidi(reading, now) {
    if (!reading || reading.midi === null || reading.midi === undefined) return null;
    return now - reading.at <= STALE_SECONDS ? reading.midi : null;
}

/** The chord sounding at `beat` as pitch classes, in the course's key. */
export function chordAt(course, beat) {
    const chord = [...course.chords].reverse().find((c) => c.beat <= beat) ?? course.chords[0];
    if (!chord) return null;
    const steps = { min: [0, 3, 7], dim: [0, 3, 6], dom7: [0, 4, 7, 10], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10] }[chord.quality] ?? [0, 4, 7];
    return steps.map((s) => (((chord.root + s + course.shift) % 12) + 12) % 12);
}

/**
 * The catch chime's pitch: a tone of the chord now, stepping up with the streamers, high over the tune, never the pitch
 * class of the note being sung or the next (so the mic can't take it for the singer). Null when the chord has none left.
 */
export function chimePitch(course, beat, streamers) {
    const tones = chordAt(course, beat);
    if (!tones) return null;
    const at = noteAt(course, beat);
    const avoid = new Set([at, at + 1].filter((i) => i >= 0 && i < course.notes.length).map((i) => ((course.notes[i].midi % 12) + 12) % 12));
    const allowed = tones.filter((pc) => !avoid.has(pc));
    if (!allowed.length) return null;
    const pc = allowed[streamers % allowed.length];
    const base = course.high + 4;
    return base + ((pc - (base % 12) + 12) % 12) + 12 * Math.floor(streamers / allowed.length / 2);
}
