// A song's beats and bars: its length, and how that's said, its time signatures, where its bars fall and where a note's singing
// ends. Apart from the song builder's theory (theory.js, which gives them on), as every first visit loads this, and so do the public
// pages' players: these small rules are one file for them, not three. Pure, with no imports.

/** The song's length in beats: to the end of its last note. */
export function lengthBeats(template) {
    return template.parts.reduce((end, part) => Math.max(end, ...part.guide.notes.map((n) => n.beat + n.length)), 0);
}

const HAIR = 1e-6; // beats that are thirds add up to a hair under a whole second: that second has passed

/**
 * "2:54", for a time or a length in seconds. How long a song is, said the same everywhere (the coordinator, 2026-12-27: Guide Me was 1:54 on
 * its page and 1:55 on its parts'): from its first beat to the end of its last note, in whole seconds passed, as a clock counts, so a player
 * ends on the length it says. The ring after the last note isn't counted. App\Support\Pages\SongLength is the same rule on the server, and
 * both are held to tests/fixtures/song-lengths.json.
 */
export function clock(seconds) {
    const s = Math.max(0, Math.floor((seconds || 0) + HAIR));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const BREATH_BEATS = 0.5; // the last half beat before a new line (a `br` note) is a breath

/**
 * Where a note's singing ends, in beats: its end, less the breath when the next note starts a line
 * (`br`). The breath is the last half beat before that line, less any rest already there, and never
 * more than half the note. The arrangements write phrase ends full length; singers breathe anyway.
 * Here, not in scoring.js that forgives it: a public page's player sings by this rule and never scores.
 */
export function sungEnd(notes, i) {
    const note = notes[i];
    const end = note.beat + note.length;
    const next = notes[i + 1];
    if (!next?.br) return end;
    const breath = Math.max(0, BREATH_BEATS - Math.max(0, next.beat - end));
    return end - Math.min(breath, note.length / 2);
}

/** Compound time (6/8, 9/8, 12/8): a beat is a dotted quarter, three eighths. */
export const compound = (timeSignature) => String(timeSignature ?? '').endsWith('/8');

/** Beats per bar for counting in and the metronome (6/8, 9/8 and 12/8 count in dotted quarters: 2, 3 and 4). */
export function beatsPerBar(timeSignature) {
    return { '4/4': 4, '3/4': 3, '6/8': 2, '2/4': 2, '9/8': 3, '12/8': 4 }[timeSignature] ?? 4;
}

// ---- Metre changes (docs/meters-plan.md) --------------------------------------------------------------------------
// A song may change time signature mid-song: `meters`, a list of `{ beat, timeSignature }` in beats from the start, each
// holding until the next. A beat keeps its length across a change (6/8 counts dotted quarters, 4/4 quarters, so a 6/8
// verse's dotted quarter is the 4/4 chorus's quarter). A song with no `meters` takes exactly the old path: its bar lines
// at the pickup plus whole bars of its one `timeSignature`, extended backwards for the count-in.

const EPS = 1e-6;

/** The song's metre changes after its start, in order: `[{ beat, timeSignature }]` (anything else left out). */
export function meterChanges(song) {
    return (Array.isArray(song?.meters) ? song.meters : [])
        .filter((m) => m && Number.isFinite(m.beat) && m.beat > EPS && typeof m.timeSignature === 'string')
        .map((m) => ({ beat: m.beat, timeSignature: m.timeSignature }))
        .sort((a, b) => a.beat - b.beat);
}

/** The time signature in force at `beat`: the song's own, then each change from its beat on. */
export function meterAt(song, beat) {
    let timeSignature = song?.timeSignature ?? '4/4';
    for (const m of meterChanges(song)) if (m.beat <= beat + EPS) timeSignature = m.timeSignature;
    return timeSignature;
}

/**
 * The bar `beat` falls in: `{ start, beats, timeSignature, downbeat }` (`downbeat`: the beat is the bar's first). Before
 * the pickup (a count-in, the pickup itself) bars run backwards from it in the song's first metre, as they always have;
 * from the pickup on, each metre runs in whole bars from where it starts.
 */
export function barAt(song, beat) {
    const pickup = song?.pickupBeats ?? 0;
    const first = song?.timeSignature ?? '4/4';
    const runs = [{ from: pickup, timeSignature: first }, ...meterChanges(song).filter((m) => m.beat > pickup + EPS).map((m) => ({ from: m.beat, timeSignature: m.timeSignature }))];
    let run = runs[0];
    for (const r of runs) if (r.from <= beat + EPS) run = r;
    const n = beatsPerBar(run.timeSignature);
    const k = Math.floor((beat - run.from) / n + EPS);
    let start = run.from + k * n;
    let beats = n;
    // A change that doesn't fall on a bar line cuts the bar short (the song check refuses that; this keeps it sane).
    const next = runs.find((r) => r.from > start + EPS);
    if (next && next.from < start + n - EPS) beats = next.from - start;
    if (start > beat + EPS) start -= n;
    return { start, beats, timeSignature: run.timeSignature, downbeat: Math.abs(beat - start) < EPS };
}

/** The bars from `fromBeat` (default 0) up to `toBeat`: `[{ start, beats, timeSignature }]`, a pickup its own short bar. */
export function bars(song, toBeat, fromBeat = 0) {
    const out = [];
    const pickup = song?.pickupBeats ?? 0;
    let at = fromBeat;
    if (pickup > EPS && at < pickup - EPS) {
        out.push({ start: at, beats: pickup - at, timeSignature: song?.timeSignature ?? '4/4' });
        at = pickup;
    }
    while (at < toBeat - EPS) {
        const bar = barAt(song, at);
        out.push({ start: bar.start, beats: bar.beats, timeSignature: bar.timeSignature });
        at = bar.start + bar.beats;
    }
    return out;
}

/**
 * The printed numbers of the bars starting at `starts` (whole bars, in order, from the first): counting on from 1, and
 * from a song's `barNumbers` (`[{ beat, bar }]`: the bar starting at `beat` is printed bar `bar`) where it starts partway
 * through the composer's score or sings a left-out interlude as one bar's rest, so its bars match a singer's printed
 * copy (For Unto Us's bar 1 is Prout's 7). Bars in a row may have the same number: a slow printed bar written here as
 * two or more (Handel's in Since by Man Came Death). A mark off a bar line counts for nothing (the song check refuses it).
 */
export function numberBars(song, starts) {
    const marks = (Array.isArray(song?.barNumbers) ? song.barNumbers : [])
        .filter((m) => Number.isFinite(m?.beat) && Number.isInteger(m?.bar) && m.bar >= 1)
        .sort((a, b) => a.beat - b.beat);
    let n = 0;
    let j = 0;
    return starts.map((beat) => {
        n += 1;
        for (; j < marks.length && marks[j].beat <= beat + EPS; j++) if (Math.abs(marks[j].beat - beat) < EPS) n = marks[j].bar;
        return n;
    });
}

/** The printed numbers of a song's first `count` whole bars (numberBars), from its pickup on. */
export function wholeBarNumbers(song, count) {
    const starts = [];
    for (let at = song?.pickupBeats ?? 0; starts.length < count; ) {
        const bar = barAt(song, at);
        starts.push(bar.start);
        at = bar.start + bar.beats;
    }
    return numberBars(song, starts);
}

/** The bar lines up to `toBeat`, numbered as a score's bars are (numberBars): `[{ beat, number }]`, bar 1 the first whole bar (a pickup has none). */
export function barLines(song, toBeat) {
    const list = bars(song, toBeat, song?.pickupBeats ?? 0);
    const numbers = numberBars(song, list.map((bar) => bar.start));
    return list.map((bar, i) => ({ beat: bar.start, number: numbers[i] }));
}

/** The bar lines up to `toBeat` where a printed bar starts: barLines, a printed bar written here as several being its first one's line only. */
export function printedBarLines(song, toBeat) {
    return barLines(song, toBeat).filter((bar, i, all) => bar.number !== all[i - 1]?.number);
}
