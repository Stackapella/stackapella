// The music of a flight (docs/fly-replay-plan.md, "The music"): a song's own chords, arranged for one singer on a piano, with strings
// joining as the song grows. Pure: what comes out is notes on the song's beats, played by flight-music-play.js.
//
// What it holds to: the voice leads. The piano moves while the singer holds a note and keeps still while they move; nothing struck is a
// half step from what they're singing; before each phrase its first note is played, so it can be found. The song starts alone and gathers, a
// verse at a time, and it has a real opening (over the count) and a real ending. A nursery song sung alone has the plain chords everyone knows it by, and comes
// home when its tune does (a round on one chord too: Row's "life is but a" leans away to the G7); where another part sounds, or may, the piano plays the chords that part was written on.

import { parseKey } from './notes.js';
import { barAt } from './bars.js';

const TONES = {
    maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10], min7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], maj6: [0, 4, 7, 9], min6: [0, 3, 7, 9], sus4: [0, 5, 7],
    sus2: [0, 2, 7], add9: [0, 4, 7, 2], dim: [0, 3, 6], dim7: [0, 3, 6, 9], hdim7: [0, 3, 6, 10], aug: [0, 4, 8],
    open: [0, 7], // a whole song over one minor chord has a scale of its own, and a third would argue with it
};
const PLAIN = ["children's", 'celebration']; // everyone knows how these go: the arrangement's colors would sound like wrong chords under one voice
const NEAR = 1e-3;
const LEANS = 0.45; // seconds: a note sung this long a half step from one that's played is heard as wrong
const RINGS = 4.5; // seconds a note is held under the pedal at most
const LIVELY = ['sea shanty', 'waltz', 'comic opera', 'musical theater', 'habanera', 'blues', 'villancico', 'birthday', 'celebration', 'early popular song'];
const SOLEMN = ['hymn', 'classical', 'choral', 'sacred', 'carol'];

const mod = (a, b) => ((a % b) + b) % b;
const pc = (pitch) => mod(pitch, 12);
const half = (a, b) => [1, 11].includes(pc(a - b)); // a half step apart, in any octave
const fine = (beat) => Math.round(beat * 1e5) / 1e5; // sums of thirds, tidied
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

/** The bar in the beats the app counts (a dotted quarter in 6/8), and how each is divided. */
export function meterOf({ timeSignature, pickupBeats = 0 }) {
    const [count, unit] = timeSignature.split('/').map(Number);
    const compound = unit === 8 && count % 3 === 0;
    return { perBar: compound ? count / 3 : unit === 8 ? count / 2 : unit === 2 ? count * 2 : count, sub: compound ? 3 : 2, compound, pickup: pickupBeats || 0 };
}

/** How it's played: `flowing` (broken chords under the pedal), `chorale` (a hymn's: chords in motion) or `lilting` (a bass and light chords after it). */
export function mannerOf({ genre, tempo }) {
    const is = (names) => names.some((name) => (genre ?? []).includes(name));
    if (is(['lullaby'])) return 'flowing';
    if (is(LIVELY) && !is(['sacred'])) return tempo < 68 ? 'flowing' : 'lilting';
    if (is(["children's"])) return 'flowing';
    return is(SOLEMN) ? 'chorale' : 'flowing';
}

/** The song's own chords, each where it comes: the ones its parts were written on. A strumming hand's easier ones (`playChords`) only where it has no others. `[{ beat, root, bass, tones }]`, roots and tones as pitch classes. */
export function writtenOf(template, shift = 0) {
    const all = [...(template.chords?.length ? template.chords : template.playChords ?? [])].sort((a, b) => a.beat - b.beat);
    const alone = new Set(all.map((c) => `${c.root} ${c.quality}`)).size === 1;
    return all.map((chord) => {
        const tones = (TONES[alone && chord.quality === 'min' ? 'open' : chord.quality] ?? TONES.maj).map((step) => pc(chord.root + shift + step));
        return { beat: chord.beat, root: tones[0], bass: pc((chord.bass ?? chord.root) + shift), tones };
    });
}
/** Those, one a beat at most: the one that sounds longest in it. */
export function chordsOf(template, shift = 0) {
    const all = writtenOf(template, shift);
    if (!all.length) return [];
    const end = songEnd(template);
    const { pickup } = meterOf(template);
    const out = [];
    for (let beat = pickup % 1 ? (pickup % 1) - 1 : 0; beat < end; beat++) {
        let best = null;
        let most = NEAR;
        all.forEach((chord, i) => {
            const from = i ? chord.beat : Math.min(0, chord.beat); // the first is there from the start
            const long = Math.min(beat + 1, all[i + 1]?.beat ?? Infinity) - Math.max(beat, from);
            if (long > most) [best, most] = [chord, long];
        });
        if (!best || best === out.at(-1)?.from) continue;
        const chord = { ...best, from: best, beat: Math.max(0, beat) };
        const was = out.at(-1);
        if (was && was.bass === chord.bass && was.tones.join() === chord.tones.join()) was.from = best;
        else out.push(chord);
    }
    return out;
}

/**
 * The plain chords of a song, from `chords` (chordsOf's): its key's own three, C, F and G7 in C. One of those stays as it is, bass and all; another becomes the one of
 * the three that shares most with it and with what's sung over it (`sung`, in the key played, `tonic` that key's). Where a phrase of the tune comes home from the G, so does the
 * piano; and a chord that only leans away over a held bass is left out. A G7 standing on its F and going on to the F chord, under a tune that comes to rest in that one, is the F
 * chord: Happy Birthday's at "dear friend", as everyone knows it.
 */
export function plainly(chords, sung, tonic, end) {
    const three = [[0, 'maj'], [5, 'maj'], [7, 'dom7']].map(([step, quality]) => ({ root: pc(tonic + step), bass: pc(tonic + step), tones: TONES[quality].map((tone) => pc(tonic + step + tone)) }));
    const [home, under, away] = three;
    const out = [];
    chords.forEach((chord, i) => {
        const to = chords[i + 1]?.beat ?? end;
        const over = sung.filter((note) => note.beat < to - NEAR && note.end > chord.beat + NEAR).map((note) => ({ ...note, long: Math.min(note.end, to) - Math.max(note.beat, chord.beat) }));
        const [was, next] = [out.at(-1), chords[i + 1]];
        if (was && next && to - chord.beat <= 1 + NEAR && was.root === next.root && [was, next].every(({ bass }) => bass === chord.bass) && !over.some((note) => was.tones.some((tone) => half(tone, note.pitch)))) return;
        const last = over.at(-1);
        const after = last && sung[sung.findIndex((note) => note.beat === last.beat) + 1];
        const landing = last && (!after || after.br) && pc(last.pitch) === home.root && was?.root === away.root;
        const own = three.find(({ root, tones }) => root === chord.root && chord.tones.every((tone) => tones.includes(tone)));
        let as = own ? chord : null;
        if (landing && chord.root !== home.root) as = home;
        if (own === away && chord.bass === under.root && next?.root === under.root && last && under.tones.includes(pc(last.pitch))) as = under;
        if (!as) {
            const fits = ({ tones }) => chord.tones.filter((tone) => tones.includes(tone)).length + 2 * over.reduce((sum, note) => sum + (tones.includes(pc(note.pitch)) ? note.long : 0), 0) / Math.max(NEAR, to - chord.beat);
            as = three.reduce((best, one) => (fits(one) > fits(best) + NEAR ? one : best));
        }
        if (was && was.root === as.root && was.bass === as.bass && was.tones.join() === as.tones.join()) return;
        out.push({ ...chord, root: as.root, bass: as.bass, tones: as.tones });
    });
    return out;
}

/**
 * A nursery round written on one chord, as everyone plays it for one voice: where the tune walks home a step at a time (`sung`, in the key played) to a held note on a bar, the
 * bar before is the G7 of C. As a round it can't be: the other voices are on other lines there.
 */
export function leaning(chords, sung, perBar) {
    if (chords.length !== 1) return chords;
    const [home] = chords;
    const away = { root: pc(home.root + 7), bass: pc(home.root + 7), tones: TONES.dom7.map((tone) => pc(home.root + 7 + tone)) };
    const lands = sung.filter((note, i) => i && note.end - note.beat >= 1 - NEAR && pc(note.pitch) === home.root && [1, 2].includes(Math.abs(note.pitch - sung[i - 1].pitch)) && mod(note.beat + NEAR, perBar) < 2 * NEAR).filter(({ beat }) => {
        const over = sung.filter((note) => note.beat < beat - NEAR && note.end > beat - perBar + NEAR);
        const long = (notes) => notes.reduce((sum, note) => sum + Math.min(beat, note.end) - Math.max(beat - perBar, note.beat), 0);
        return long(over.filter((note) => away.tones.includes(pc(note.pitch)))) > long(over) / 2;
    });
    return [home, ...lands.flatMap(({ beat }) => [{ ...home, ...away, beat: beat - perBar }, { ...home, beat }])];
}

const songEnd = (template) => Math.max(...template.sections.map((section) => section.endBeat ?? 0), ...template.parts.flatMap((part) => (part.guide?.notes ?? []).slice(-1).map((note) => note.beat + note.length)));
/** The part the flight is flown by: `part`'s, else the tune. */
export const lineOf = (template, part = null) => template.parts.find(({ key }) => key === part) ?? template.parts.find(({ melody }) => melody) ?? template.parts[0];

const OPENING = 4.2; // seconds: longer than this, two beats say it
/** The opening's beats: a bar's count, as the game counts a song in (stores/session.js); fewer in a slow song, where nobody counts. */
export function openingOf(template) {
    const { perBar } = meterOf(template);
    const count = perBar === 2 ? 4 : perBar;
    return count > 3 && (count * 60) / template.tempo > OPENING ? 2 : count;
}

/**
 * The arrangement: `{ notes, count, end, close, meter }`. `shift` moves it to the flight's key, `octave` is where the singer sings the line (-12
 * for a low voice), `part` the one they fly. `alone`: no other part of the song sounds with it, or will; with one, the piano keeps to the chords the parts were written on, and off
 * their notes too. A note is `{ inst, beat, length, pitch, velocity, pan?, role? }`, `inst` 'piano' or 'strings', in beats of
 * the song (before 0: the opening, over `count` beats: the game's own count where there is one). `end` is where the song ends and `close` the last thing struck. A song
 * with no chords has no notes: there's nothing to play behind it.
 */
export function arrange(template, { shift = 0, octave = 0, part = null, alone = true, count = openingOf(template) } = {}) {
    const meter = meterOf(template);
    const { perBar, sub, compound, pickup } = meter;
    const line = lineOf(template, part);
    const heard = (one) => (one?.guide?.notes ?? []).map((note) => ({ beat: note.beat, end: note.beat + note.length, br: !!note.br, pitch: note.pitch + shift + octave }));
    const sung = heard(line);
    const others = alone && (line === lineOf(template)) ? [] : template.parts.filter((one) => one !== line).flatMap(heard);
    const { tonic, minor } = parseKey(template.key);
    const round = !!template.genre?.includes('round'); // its chords are what its own voices make
    const end = sung.at(-1)?.end ?? 0;
    const thinned = chordsOf(template, shift);
    const nursery = !others.length && !minor && PLAIN.some((genre) => template.genre?.includes(genre)) && sung.length;
    const plain = nursery && !round;
    const ringing = nursery && round && !pickup;
    const chords = plain ? plainly(thinned, sung, pc(tonic + shift), end) : ringing ? leaning(thinned, sung, perBar) : thinned;
    const exact = plain || ringing ? chords : writtenOf(template, shift); // what may sound at a moment: the harmony itself, however few of its chords are played
    if (!chords.length || !sung.length) return { notes: [], count, end, close: end, meter, chords };

    const manner = mannerOf(template);
    const spb = 60 / template.tempo;
    const notes = [];
    const add = (inst, beat, length, pitch, velocity, more = {}) => length > 0 && notes.push({ inst, beat: fine(beat), length, pitch, velocity: Math.round(velocity), ...more });
    const piano = (...note) => add('piano', ...note);
    const chordAt = (beat) => chords.findLast((chord) => chord.beat <= beat + NEAR) ?? chords[0];
    const singing = (beat) => sung.findLast((note) => note.beat <= beat + NEAR && note.end > beat + NEAR) ?? null;
    /** Against what's sung from `beat` for a little: a half step, in any octave. */
    const rubs = (pitch, beat, long, voices = sung) => voices.some((note) => Math.min(note.end, beat + long) - Math.max(note.beat, beat) > 0.1 && half(note.pitch, pitch));
    // Where in the bar, and how long that bar is: a song may change its meter on the way (`meters`).
    const slot = template.meters?.length ? (beat) => beat - barAt(template, beat + NEAR).start : (beat) => mod(beat - pickup + NEAR, perBar) - NEAR;
    const barOf = template.meters?.length ? (beat) => barAt(template, beat + NEAR).beats : () => perBar;
    const final = chordAt(end - NEAR);
    let stop = Math.max(sung.at(-1).beat, final.beat); // from the last note on, once its last chord has come, the ending
    while ((end - stop) * spb > 6) stop += perBar;

    // ---- How far the song has come: 0 alone, to 3 with everything. It gathers phrase by phrase, and a new verse steps back a little.
    let phrases = sung.filter((note, i) => !i || note.br).map((note) => note.beat);
    if (phrases.length < 3) phrases = Array.from({ length: Math.max(1, Math.ceil((end - pickup) / (4 * perBar))) }, (_, i) => (i ? pickup + i * 4 * perBar : 0)); // none marked: every four bars
    const verses = template.sections.map((section) => section.startBeat).filter((beat) => beat > 0);
    const stages = phrases.map((beat, i) => {
        if (i === 0) return 0;
        if (i === phrases.length - 1) return 3;
        const along = phrases.length < 5 ? i : 0.6 + (2.4 * i) / (phrases.length - 1);
        return clamp(along - (verses.some((verse) => Math.abs(verse - beat) < 1.01) ? 1 : 0), 0.75, 2.6);
    });
    const phraseAt = (beat) => Math.max(0, phrases.findLastIndex((from) => from <= beat + 1.01));
    const stageAt = (beat) => stages[phraseAt(beat)];
    /** A phrase leans to its middle. */
    const lean = (beat) => {
        const i = phraseAt(beat);
        return 4 * Math.sin(Math.PI * clamp((beat - phrases[i]) / ((phrases[i + 1] ?? end) - phrases[i]), 0, 1)) - 2;
    };

    // ---- The hands. The left keeps the song's own bass line where it has one; the right a few notes that move as little as they can.
    const deep = octave < 0;
    const middle = deep ? 65 : 59; // under a high voice, over a low one: out of the singer's way
    // In a round the lowest voice sings the tune, which is no bass line.
    const basses = (!round && template.parts.filter((one) => !one.melody && one.guide?.notes?.length).at(-1)?.guide.notes) || [];
    const lowest = (chord, beat) => {
        const own = basses.findLast((note) => note.beat <= beat + NEAR && note.beat + note.length > beat + NEAR);
        return own && chord.tones.includes(pc(own.pitch + shift)) ? pc(own.pitch + shift) : chord.bass;
    };
    let lastBass = null;
    function bassOf(chord, beat, after = null) {
        let wanted = lowest(chord, beat);
        // A seventh in the bass has to go down a step, or wait there: one that wouldn't is the chord's root.
        if (wanted === chord.tones[3] && wanted !== chord.root && after && ![0, 1, 2].includes(pc(wanted - lowest(after.chord, after.from)))) wanted = chord.root;
        const reach = (tone) => [24, 36, 48].map((low) => low + pc(tone - low)).filter((pitch) => pitch >= 34 && pitch <= (deep ? 47 : 52));
        // Near the last one, and not where the next would have to leap.
        const then = after ? reach(lowest(after.chord, after.from)) : [];
        const far = (pitch) => Math.abs(pitch - (lastBass ?? 43)) + Math.max(0, pitch - 47) + (pitch < 36 ? 4 : 0) + (then.length ? 1.5 * Math.max(0, Math.min(...then.map((next) => Math.abs(next - pitch))) - 4) : 0);
        lastBass = reach(wanted).reduce((best, pitch) => (far(pitch) < far(best) ? pitch : best));
        return lastBass;
    }
    let lastHand = null;
    function handOf(chord, up = 0) {
        let best = null;
        let least = Infinity;
        for (let from = middle - 9; from <= middle + 6; from++) {
            if (!chord.tones.includes(pc(from))) continue;
            const four = [from];
            for (let pitch = from + 1; four.length < 4; pitch++) if (chord.tones.includes(pc(pitch))) four.push(pitch);
            const moved = lastHand ? lastHand.reduce((sum, pitch, i) => sum + Math.abs(pitch - four[i]), 0) : 0;
            const off = 1.2 * Math.abs((four[0] + four[2]) / 2 - middle - up) + 0.8 * moved;
            if (off < least) [best, least] = [four, off];
        }
        lastHand = best;
        return best;
    }
    /** The nearest tone of the chord to `pitch`, going `way`, at least `far` from it. */
    const tone = (chord, pitch, way = 1, far = 1) => {
        let at = pitch + way * far;
        while (!chord.tones.includes(pc(at))) at += way;
        return at;
    };
    const intoReach = (pitch) => pitch + (pitch < 57 ? 12 : pitch > 76 ? -12 : 0); // a note to be found by, where a small speaker has it

    const now = (beat) => exact.findLast((chord) => chord.beat <= beat + NEAR) ?? exact[0];
    const holds = (chord, pitch) => chord.tones.includes(pc(pitch)) || chord.bass === pc(pitch);

    // ---- Before each phrase, its first note, in the breath before it.
    const cues = phrases.filter((beat) => beat > 0 && beat <= stop).map((beat) => {
        const note = sung.find((one) => one.beat >= beat - NEAR);
        const before = sung.findLast((one) => one.beat < note.beat - NEAR);
        const gap = note.beat - (before?.end ?? 0);
        const long = gap >= 0.95 ? 1 : gap >= 0.45 ? 0.5 : 0;
        return { beat: note.beat, at: note.beat - long, long, gap, pitch: intoReach(note.pitch) };
    }).filter(({ long }) => long);
    const cued = (beat) => cues.some((cue) => beat >= cue.at - NEAR && beat < cue.beat - NEAR);
    for (const { at, long, gap, pitch } of cues) {
        const chord = now(at);
        const loud = 46 + 2 * stageAt(at);
        const over = tone(now(at - 0.5), pitch, 1, 3);
        if (gap >= 1.95 && over - pitch <= 9) piano(at - 0.5, 0.55, over, loud, { role: 'cue' });
        piano(at, long * 0.95, pitch, loud + 8, { role: 'cue' });
        const under = tone(chord, pitch, -1, 3);
        const then = at + (compound ? 2 / 3 : 0.5);
        const lower = tone(now(then), under, -1); // by then the song may have a new chord
        if (!rubs(under, at, 0.75, others)) piano(at, long * 1.1, under, loud - 4);
        if (long === 1 && !rubs(lower, then, 0.75, others)) piano(then, 0.9, lower, loud - 8);
    }

    // ---- The way in: the first chord opened over the count, and a line that comes to the first note on the count's last beat.
    const first = chords[0];
    const start = intoReach(sung[0].pitch);
    {
        const way = start > 69 ? -1 : 1; // down to a low first note, up to a high one
        const near = tone(first, start, way);
        const far = tone(first, near, way);
        const bass = bassOf(first, 0);
        const hand = handOf(first);
        piano(-count, count, bass, 50);
        piano(-count, count, tone(first, bass, 1, 7), 38);
        for (let i = 0; i < count; i++) {
            const last = i === count - 1;
            const pitch = last ? start : (count - i) % 2 ? far : near;
            piano(i - count, last ? 0.95 : count - i, pitch, last ? 60 : 50 - i, { role: 'cue' });
            if (!last) piano(i - count + (compound ? 2 / 3 : 0.5), count - i - 0.5, hand.filter((h) => Math.abs(h - pitch) > 2)[i % 2], 36);
        }
    }

    // ---- The song: each chord, bar by bar.
    const spans = [];
    chords.forEach((chord, i) => {
        const to = Math.min(stop, chords[i + 1]?.beat ?? stop);
        for (let from = chord.beat; from < to - NEAR; ) {
            const next = Math.min(to, from + barOf(from) - slot(from));
            spans.push({ chord, from, to: next });
            from = next;
        }
    });
    // How fine the piano moves: a note every half second or so at first, quicker as the song gathers, never a blur.
    const bare = chords[0].tones.length < 3; // one open fifth all through: plucked, no more than a note a beat
    const steps = bare ? [1] : [1 / sub, 1, perBar % 2 ? perBar : 2];
    const stepFor = (stage) => steps.find((step) => step * spb >= (stage < 0.7 ? 0.4 : 0.27)) ?? steps.at(-1);
    /** They sing a note of their own between this beat and the next. */
    const busy = (beat) => sung.some((note) => note.beat > beat + NEAR && note.beat < beat + 1 - NEAR);
    let turn = 0;
    let struckLast = null;
    let before = pc(chords[0].bass); // the bass, as a pitch class: the opening's still sounds
    let held = 0; // how many bars this chord has held

    for (const [at, { chord, from, to }] of spans.entries()) {
        const begun = notes.length;
        const stage = stageAt(from);
        const loud = [50, 50, 52, 55][Math.round(stage)] + lean(from);
        // One chord through a whole song: root and fifth by turns, as a left hand does, and the root under each phrase's start.
        held = at && spans[at - 1].chord === chord ? held + 1 : 0;
        const root = bassOf(chord, from, spans.find((span) => span.from >= to - NEAR && span.chord !== chord));
        const bass = chords.length === 1 && held % 2 && !phrases.some((beat) => Math.abs(beat - from) < 1.01) ? tone(chord, root, root > 43 ? -1 : 1, 5) : root;
        const hand = handOf(chord, stage > 2.4 ? 2 : 0);
        const ring = (beat) => Math.min(to - beat, RINGS / spb);
        /** Struck where it doesn't rub: another of the hand's own notes if it would, or none. */
        const strike = (beat, wanted, velocity, long = ring(beat)) => {
            if (cued(beat)) return;
            const heardFor = Math.min(long, 0.75);
            const could = [wanted, ...[...hand].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))].filter((pitch) => !rubs(pitch, beat, heardFor));
            const free = could.find((pitch) => !rubs(pitch, beat, heardFor, others)) ?? (others.length ? undefined : could[0]);
            if (free === undefined || (free !== wanted && free === struckLast)) return;
            struckLast = free;
            piano(beat, long, free, velocity);
        };
        const step = stepFor(stage);
        const long = to - from;

        if (manner === 'lilting') {
            const quick = spb < 0.72;
            // One, and then two, three: a chord that comes on two or three has no bass of its own, unless it moves the bass.
            const downbeat = barOf(from) !== 3 || compound || slot(from) < NEAR || pc(bass) !== before;
            before = pc(bass);
            if (downbeat) piano(from, Math.min(long, 0.95), bass, loud + 7);
            if (downbeat && stage > 1.8) piano(from, Math.min(long, 0.95), bass + (bass < 45 ? 12 : -12), loud - 6);
            const other = tone(chord, bass, bass > 43 ? -1 : 1, 5);
            const after = stage < 0.7 ? hand.slice(1, 3) : hand.slice(0, 3);
            const chop = (beat, short, soft = 0) => !cued(beat) && after.filter((pitch) => !rubs(pitch, beat, 0.3) && !rubs(pitch, beat, 0.3, others)).forEach((pitch, i) => piano(beat, short, pitch, loud - 8 - 2 * i - soft));
            for (let beat = from + (barOf(from) === 3 || compound ? 0 : 0.5); beat < to - NEAR; beat += 1) {
                const k = barOf(from) === 3 && !compound ? Math.round(slot(beat)) : Math.round(beat - from);
                if (compound) {
                    if (stage > 1.4) chop(beat + 1 / 3, 0.25, 4);
                    chop(beat + 2 / 3, 0.25);
                    if (k % 2 && !cued(beat)) piano(beat, 0.6, other, loud + 1);
                } else if (barOf(from) === 3) {
                    if (k) chop(beat, 0.6, k === 2 ? 3 : 0);
                } else {
                    chop(beat, quick ? 0.4 : 0.3);
                    const on = beat + 0.5; // the bass, one and three
                    if (Math.round(slot(on)) % 2 === 0 && on < to - NEAR && !cued(on)) piano(on, 0.9, (on - from) % 4 ? other : bass, loud + 3);
                }
            }
        } else if (manner === 'chorale' && long < perBar - NEAR && long <= 2 + NEAR) {
            // The harmony moves: it's the chords that sing. The bass and two notes on the beat, the others in between.
            piano(from, ring(from), bass, loud + 5);
            for (let beat = from, k = 0; beat < to - NEAR; beat += 1, k++) {
                const flip = Math.round(slot(beat)) % 2;
                strike(beat, hand[k || flip ? 1 : 0], loud - 4);
                if (!k) strike(beat, hand[stage > 2.4 ? 3 : 2], loud - 3);
                if (step >= 1 || (stage < 1.2 && spb < 0.9 && busy(beat))) continue;
                if (compound && step * spb > 0.4) strike(beat + 1 / 3, hand[2 - flip], loud - 10);
                strike(beat + (compound ? 2 / 3 : 0.5), hand[flip ? 2 : 1] === hand[k || flip ? 1 : 0] ? hand[0] : hand[flip ? 2 : 1], loud - 9);
            }
        } else {
            // Broken chords under the pedal: up from the bass and over, the top of the wave where the bar is widest.
            const fifth = tone(chord, bass, 1, hand[0] - bass > 14 ? 7 : 5);
            const wave = [bass, ...(!deep && fifth < hand[0] - 2 ? [fifth] : []), ...hand.slice(0, 3)];
            const slots = Math.max(1, Math.round(long / step));
            const top = Math.min(wave.length - 1, Math.max(2, Math.floor(slots / 2)));
            piano(from, ring(from), bass, loud + 5);
            if (slots === 1) strike(from, hand[1], loud - 6), strike(from, hand[2], loud - 4);
            for (let k = 1; k < slots; k++) {
                const beat = from + k * step;
                const onBeat = Math.abs(beat - Math.round(beat - (pickup % 1)) - (pickup % 1)) < NEAR;
                // While they move between the beats, only the beats; where they hold or breathe, all of it.
                if (!onBeat && stage < 1.2 && spb < 0.9 && busy(Math.floor(beat - (pickup % 1) + NEAR) + (pickup % 1))) continue;
                const up = slots <= wave.length ? k : k <= top ? k : top - mod(k - top, Math.max(1, 2 * (top - 1)));
                const i = up >= 1 ? up : 2 - up;
                strike(beat, wave[clamp(i, 1, wave.length - 1)], loud - 7 + (i >= top ? 3 : 0) - (onBeat ? 0 : 3));
            }
            if (stage > 1.9 && long >= 2) strike(from, hand[3], loud - 2);
        }
        // A chord with no third in it, from the hands or the voice, is hollow: the last thing struck in it takes the third.
        const third = chord.tones[1];
        const mine = notes.slice(begun).filter((note) => note.pitch > bass + 2 && note.pitch >= hand[0] - 5);
        if (chord.tones.length > 2 && long * spb >= 0.7 && mine.length && !notes.slice(begun).some((note) => pc(note.pitch) === third) && !sung.some((note) => pc(note.pitch) === third && note.beat < to - NEAR && note.end > from + NEAR)) {
            const last = mine.at(-1);
            const near = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map((step) => last.pitch + step).find((pitch) => pc(pitch) === third && pitch >= 50);
            if (near !== undefined && !rubs(near, last.beat, 0.75, [...sung, ...others])) last.pitch = near;
        }
    }

    // ---- An answer over a long note, or in a rest with no phrase to call: two or three notes, up one time and down the next.
    sung.forEach((note, i) => {
        const next = sung[i + 1];
        if (!next || stageAt(note.beat) < 0.7) return;
        const at = Math.ceil(note.beat - (pickup % 1) + 0.9 - NEAR) + (pickup % 1);
        const until = (next.beat - (cues.find((cue) => Math.abs(cue.beat - next.beat) < NEAR)?.gap >= 1.95 ? 1.5 : cues.some((cue) => Math.abs(cue.beat - next.beat) < NEAR) ? 1 : 0.4));
        if ((until - at) * spb < 0.7 || (next.beat - note.beat) * spb < 1.5) return;
        const chord = chordAt(at);
        const base = Math.max(note.pitch + 3, 67);
        const one = tone(chord, base, 1, 1);
        const two = tone(chord, one, 1, 2);
        if (two > 84) return;
        const figure = turn++ % 2 ? [two, one] : [one, two];
        const apart = spb > 0.9 ? 1 / sub : 1;
        if (manner !== 'lilting' && (until - at) / apart >= 3 && stageAt(at) > 1.4) figure.push(turn % 2 ? tone(chord, two, 1, 2) : tone(chord, one, -1, 2));
        figure.forEach((pitch, k) => {
            const beat = at + k * apart;
            const here = chordAt(beat);
            if (beat < until - NEAR && pitch < 87 && here.tones.includes(pc(pitch)) && !rubs(pitch, beat, 0.75, [...sung, ...others])) piano(beat, 2, pitch, 42 + 2 * stageAt(at) - 2 * k, { role: 'answer', pan: 0.35 });
        });
    });

    // ---- Strings: held chords, each player staying on their note while the harmony lets them. Two at first, then three, a high one for the last line.
    const seats = [{ at: deep ? 60 : 52, from: 1, pan: -0.3 }, { at: deep ? 67 : 59, from: 1, pan: 0.3 }, { at: 64, from: 1.7, pan: 0 }, { at: 76, from: 2.5, pan: 0.15 }];
    const bows = seats.map(() => null);
    const wide = spans.reduce((list, span) => { // a chord too short to bow is passed over
        if ((span.to - span.from) * spb < 0.45 && list.length) list.at(-1).to = span.to;
        else list.push({ ...span });
        return list;
    }, []);
    for (const { chord, from, to } of wide) {
        const taken = new Set();
        seats.forEach((seat, i) => {
            const was = bows[i];
            if (stageAt(from) < seat.from || (i === 3 && (to - from) * spb < 1.2)) {
                bows[i] = null;
                return;
            }
            const around = was?.pitch ?? seat.at;
            const free = Array.from({ length: 15 }, (_, k) => around + (k % 2 ? 1 : -1) * Math.ceil(k / 2)).filter((pitch) => chord.tones.includes(pc(pitch)) && Math.abs(pitch - seat.at) <= 6 && !taken.has(pitch));
            // Bowed, a note is as loud at its end as where it began: not one that grinds on what's sung.
            const long = Math.min(to - from, 0.5 / spb);
            const grinds = (one) => [...sung, ...others].some((note) => Math.min(note.end, to) - Math.max(note.beat, from) >= long - NEAR && half(note.pitch, one));
            const clear = free.filter((one) => !grinds(one));
            const pitch = clear.find((one) => !taken.has(pc(one))) ?? clear[0];
            if (pitch === undefined) {
                bows[i] = null;
                return;
            }
            taken.add(pitch).add(pc(pitch));
            if (was && was.pitch === pitch && (to - was.beat) * spb < 8 && Math.abs(was.beat + was.length - from) < NEAR) was.length = to - was.beat;
            else {
                add('strings', from, to - from, pitch, (i === 3 ? 28 : 40) + 6 * stageAt(from), { pan: seat.pan });
                bows[i] = notes.at(-1);
            }
        });
    }

    // ---- The end: the last chord opened out over the note they hold, then the lowest and the highest as they let it go, to ring under the bells
    // that the rings go up to (flight-victory.js).
    const low = 36 + pc(final.root - 36) - (pc(final.root - 36) > 7 ? 12 : 0);
    const chord = { ...final, tones: final.tones.slice(0, 3) };
    const close = fine(Math.max(end, stop + 1.7 / spb));
    const most = clamp(Math.floor(((close - stop) * spb) / 0.3) - 1, 3, 7); // notes there's time for
    const rise = [handOf(chord)[0]];
    while (rise.length < most && !(rise.length >= 4 && pc(rise.at(-1)) === final.root)) rise.push(tone(chord, rise.at(-1)));
    piano(stop, 6, low, 58);
    piano(stop, 6, tone(chord, low, 1, 7), 48);
    // Slower as it goes.
    rise.forEach((pitch, i) => piano(stop + (close - stop) * ((i + 1) / (rise.length + 1)) ** 1.12, 7, pitch, 52 - i, { role: 'end' }));
    piano(close, 7, low, 50, { role: 'end' });
    const top = 72 + pc(final.root - 72);
    piano(close, 7, top <= rise.at(-1) && top < 77 ? top + 12 : top, 50, { role: 'end' });
    [[36, 0], [50, 2], [58, 1]].forEach(([from, i], k) => add('strings', stop, close + 1.4 / spb - stop, from + pc((chord.tones[i] ?? chord.tones[0]) - from), 50, { pan: [0.08, 0.3, -0.35][k], role: 'end' }));

    // ---- Nothing but the song's own harmony: a beat with two chords in it has one here, so what's struck while the other sounds is that one's nearest note, or none.
    const own = (note) => !['cue', 'end'].includes(note.role) && note.beat >= 0 && note.beat < stop;
    for (const note of notes) {
        const chord = now(note.beat);
        if (!own(note) || holds(chord, note.pitch)) continue;
        const low = note.pitch < 50 && !notes.some((one) => one !== note && one.inst === note.inst && one.beat === note.beat && one.pitch < note.pitch);
        const long = Math.min(note.length, 0.75);
        const near = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((step) => note.pitch + step).find((pitch) => (low ? chord.bass === pc(pitch) && pitch >= 34 : chord.tones.includes(pc(pitch)) && !rubs(pitch, note.beat, long, [...sung, ...others]))
            && !notes.some((one) => one !== note && one.inst === note.inst && one.pitch === pitch && Math.abs(one.beat - note.beat) < NEAR));
        if (near === undefined) note.length = 0;
        else note.pitch = near;
    }
    // A suspension the choir leans on is a wrong note under one voice: where they hold a note a half step from the bass, the bass is another of its chord's, the third first.
    const leans = (pitch, beat, long) => sung.some((note) => half(note.pitch, pitch) && (Math.min(note.end, beat + long) - Math.max(note.beat, beat)) * spb >= LEANS && note.beat <= beat + NEAR);
    for (const note of others.length ? [] : notes) {
        if (!own(note) || note.inst !== 'piano' || note.pitch > 52 || !leans(note.pitch, note.beat, note.length)) continue;
        const { tones } = now(note.beat);
        const free = [tones[1], tones[2], tones[0]].filter((tone) => tone !== undefined && !sung.some((one) => half(one.pitch, tone) && one.beat < note.beat + 0.75 && one.end > note.beat + 0.1));
        const near = free.length && [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((step) => note.pitch + step).find((pitch) => pc(pitch) === free[0] && pitch >= 34);
        if (near) note.pitch = near;
    }

    // ---- The pedal. What isn't in the next chord goes as that comes, and what would grind on a note given goes as it's given.
    for (const note of notes) {
        if (!own(note)) continue;
        const to = note.beat + note.length;
        const next = exact.find((chord) => chord.beat > note.beat + NEAR && chord.beat < to - NEAR && !holds(chord, note.pitch));
        // And a note goes as the tune comes to rest a half step from it.
        const against = sung.find((one) => one.beat > note.beat + NEAR && half(one.pitch, note.pitch) && (Math.min(one.end, next?.beat ?? to, to) - one.beat) * spb >= LEANS);
        if (against) note.length = against.beat - note.beat;
        if (against || !next) continue;
        note.length = next.beat - note.beat;
        const back = note.inst === 'strings' && exact.find((chord) => chord.beat > next.beat && chord.beat < to && holds(chord, note.pitch));
        if (back && (to - back.beat) * spb > 0.45) notes.push({ ...note, beat: back.beat, length: to - back.beat }); // bowed again once its chord is back
    }
    for (const { at, beat, pitch } of cues) {
        for (const note of [...notes]) {
            if (['cue', 'end'].includes(note.role) || !half(note.pitch, pitch) || note.beat + note.length <= at + NEAR || note.beat >= beat - NEAR) continue;
            const left = note.beat + note.length - beat;
            if (note.inst === 'strings' && left * spb > 0.45) notes.push({ ...note, beat, length: left }); // and bowed again after it
            note.length = at - note.beat;
        }
    }
    notes.splice(0, notes.length, ...notes.filter((note) => note.length > NEAR));

    // The same key struck twice at once is once, the louder.
    const struck = new Set();
    const once = notes.sort((a, b) => b.velocity - a.velocity).filter((note) => {
        const key = `${note.inst} ${note.pitch} ${note.beat.toFixed(2)}`;
        return !struck.has(key) && struck.add(key);
    });
    return { notes: once.sort((a, b) => a.beat - b.beat || a.pitch - b.pitch), count, end, close, meter, chords };
}
