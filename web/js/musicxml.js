// A song as sheet music (docs/sheet-music-plan.md, slice 1): MusicXML 4.0 (partwise), for MuseScore,
// Sibelius, Dorico and the rest. Pure: a template in, the file's text out, unit-tested in
// tests/sheet-music.test.js. Each part is a staff; notes split at bar lines are tied; words go under
// their notes with MusicXML's syllables; a breath (`br`) is a breath mark on the note before it; the
// chords go over the melody. Pitches are spelled in the song's key and by its chords, as the Staff spells them (js/spelling.js).

import { harmonyCredit, isLibrarySong } from './song-credit.js';
import { DIVISIONS, piecesFor, tripletsIn, valuesFor } from './note-values.js';
import { spellChord, spellNotes } from './spelling.js';
import { keySignature, transposeKey } from './staff-layout.js';
import { bars as barsIn, meterChanges, wholeBarNumbers } from './bars.js';

export { DIVISIONS, piecesFor, tripletsIn, valuesFor };
const STEPS = 'CDEFGAB';

const KINDS = { maj: 'major', min: 'minor', dom7: 'dominant', maj7: 'major-seventh', min7: 'minor-seventh', maj6: 'major-sixth', min6: 'minor-sixth', dim: 'diminished', dim7: 'diminished-seventh', hdim7: 'half-diminished', aug: 'augmented', sus2: 'suspended-second', sus4: 'suspended-fourth', add9: 'major' };

const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A time signature's bar and beat: `{ beats, beatType, perBar }`, perBar in our beats (6/8's beat a dotted quarter). */
export function metreOf(timeSignature) {
    const [beats, beatType] = String(timeSignature || '4/4').split('/').map(Number);
    return { beats, beatType, perBar: beatType === 8 ? beats / 3 : beats, quarters: beatType === 8 ? 1.5 : 1 };
}

/**
 * Quarter notes from the song's start to `beat`. A beat is a dotted quarter in 6/8 and a quarter in 4/4, so a song whose
 * time signature changes (`meters`, docs/meters-plan.md) adds them up metre by metre; one metre is beat x quarters.
 */
export function quartersAt(template, beat) {
    let quarters = 0;
    let from = 0;
    let metre = metreOf(template.timeSignature);
    for (const change of meterChanges(template)) {
        if (change.beat >= beat) break;
        quarters += (change.beat - from) * metre.quarters;
        from = change.beat;
        metre = metreOf(change.timeSignature);
    }
    return quarters + (beat - from) * metre.quarters;
}

/** A part's clef, as the Staff names them: bass for a bass, treble with an 8 below for a low voice, else treble. */
export function clefNameOf(part) {
    if (part.key === 'bass') return 'bass';
    const notes = part.guide?.notes ?? [];
    const middle = notes.length ? [...notes].map((n) => n.pitch).sort((a, b) => a - b)[notes.length >> 1] : 67;
    return ['tenor', 'lead', 'baritone'].includes(part.key) || middle < 58 ? 'treble8' : 'treble';
}

const CLEF_XML = {
    bass: '<clef><sign>F</sign><line>4</line></clef>',
    treble8: '<clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>',
    treble: '<clef><sign>G</sign><line>2</line></clef>',
};
const clefOf = (part) => CLEF_XML[clefNameOf(part)];

/** Where a part's words go: MusicXML's single, begin, middle or end, from our hyphens ("val-" goes on; "a--" too, a word's own). */
function syllables(notes) {
    let open = false;
    return notes.map((n) => {
        if (!n.lyric) return null;
        const goesOn = /-$/.test(n.lyric);
        const syllabic = open ? (goesOn ? 'middle' : 'end') : goesOn ? 'begin' : 'single';
        open = goesOn;
        return { text: n.lyric.replace(/-+$/, ''), syllabic };
    });
}

function pitchXml(s) {
    return `<pitch><step>${STEPS[s.letter]}</step>${s.alter ? `<alter>${s.alter}</alter>` : ''}<octave>${s.octave}</octave></pitch>`;
}

function harmonyXml(chord, key, offset) {
    const { root, bass: b } = spellChord(chord, key);
    const bass = b ? `<bass><bass-step>${STEPS[b.letter]}</bass-step>${b.alter ? `<bass-alter>${b.alter}</bass-alter>` : ''}</bass>` : '';
    return `<harmony><root><root-step>${STEPS[root.letter]}</root-step>${root.alter ? `<root-alter>${root.alter}</root-alter>` : ''}</root><kind>${KINDS[chord.quality] ?? 'major'}</kind>${bass}${offset ? `<offset>${offset}</offset>` : ''}</harmony>`;
}

/**
 * One part's bars as what's written in each (for this writer and the printed parts, js/print-score.js):
 * its notes on the grid and the rests between, split at bar lines into note values and tied, with
 * the words and breath marks. `bars`: [{ start, length }] in divisions. Each bar is a list of items,
 * `{ at, d, type, dot, triplet, rest, pitch, tieIn, tieOut, word, breath, note }` (`at` from the bar's
 * start, `note` the written note's index, the same on each tied piece), and its chords (for the
 * melody), `{ at, chord }`. A bar's `triplets` are tripletsIn's, and an item in one says which (`group`).
 */
export function measuresOf(part, template, bars, { melody = false } = {}) {
    const at = (beat) => Math.round(quartersAt(template, beat) * DIVISIONS); // a beat in divisions, metre by metre
    const notes = [...(part.guide?.notes ?? [])].sort((a, b) => a.beat - b.beat);
    const words = syllables(notes);
    // The part as events: a note or a rest, start and end in divisions.
    const events = [];
    let upTo = 0;
    notes.forEach((n, i) => {
        const start = at(n.beat);
        const end = Math.max(start + 1, at(n.beat + n.length));
        if (start > upTo) events.push({ start: upTo, end: start, rest: true });
        events.push({ start: Math.max(start, upTo), end, pitch: n.pitch, word: words[i], breath: !!notes[i + 1]?.br, note: i });
        upTo = end;
    });
    const songEnd = bars.at(-1).start + bars.at(-1).length;
    if (upTo < songEnd) events.push({ start: upTo, end: songEnd, rest: true });
    const chords = melody ? [...(template.chords ?? [])].map((c) => ({ ...c, at: at(c.beat) })) : [];
    return bars.map((bar) => {
        const end = bar.start + bar.length;
        const cuts = events.flatMap((ev) => [ev.start, ev.end]).filter((cut) => cut >= bar.start && cut <= end).map((cut) => cut - bar.start);
        const { quarters } = metreOf(bar.timeSignature ?? template.timeSignature);
        const triplets = tripletsIn(new Set([0, bar.length, ...cuts]), { ...bar, quarters });
        const items = [];
        const barChords = [];
        for (const ev of events) {
            const from = Math.max(ev.start, bar.start);
            const to = Math.min(ev.end, end);
            if (to <= from) continue;
            // The chords that change in this stretch, over the note that starts it.
            for (const chord of chords.filter((c) => c.at >= from && c.at < to)) barChords.push({ at: chord.at - bar.start, offset: chord.at - from, chord });
            const values = piecesFor(from - bar.start, to - bar.start, triplets, quarters !== 1);
            values.forEach((value, v) => {
                const tieIn = !ev.rest && (from > ev.start || v > 0);
                const tieOut = !ev.rest && (to < ev.end || v < values.length - 1);
                items.push({ ...value, rest: !!ev.rest, pitch: ev.pitch ?? null, tieIn, tieOut, word: !ev.rest && !tieIn ? ev.word : null, breath: !ev.rest && ev.breath && !tieOut, note: ev.note ?? null });
            });
        }
        return { items, chords: barChords, triplets };
    });
}

/** How each of a part's notes is written, as measuresOf counts them (js/spelling.js). */
export function spelledPart(part, template) {
    return spellNotes([...(part.guide?.notes ?? [])].sort((a, b) => a.beat - b.beat), template.key || 'C', { chords: template.chords });
}

/** The tempo mark for a metre: the beat's note value (a dotted quarter in 6/8) and the song's beats a minute. */
function tempoXml(metre, tempo) {
    const unit = metre.beatType === 8 ? '<beat-unit>quarter</beat-unit><beat-unit-dot/>' : '<beat-unit>quarter</beat-unit>';
    return `<direction placement="above"><direction-type><metronome>${unit}<per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${Math.round(tempo * metre.quarters)}"/></direction>`;
}

/** One part's measures as MusicXML, from measuresOf, with the attributes and tempo in the first. */
function partMeasures(part, template, bars, { first, melody }) {
    const key = template.key || 'C';
    const metre = metreOf(template.timeSignature);
    const fifths = (() => {
        const sig = keySignature(key);
        return sig.type === 'flat' ? -sig.count : sig.count;
    })();
    // The printed numbers (numberBars), so a download matches the singer's score; a pickup is the bar before the first. A bar
    // with the number of the one before it (a slow printed bar written here as several) is `implicit`, as the pickup is:
    // MusicXML's word for a bar with no number of its own.
    const pickups = bars[0]?.pickup ? 1 : 0;
    const printed = wholeBarNumbers(template, bars.length - pickups);
    const spelled = spelledPart(part, template);
    return measuresOf(part, template, bars, { melody }).map(({ items, chords, triplets }, b) => {
        const bar = bars[b];
        const number = bar.pickup ? printed[0] - 1 : printed[b - pickups];
        const uncounted = bar.pickup || number === printed[b - pickups - 1];
        let xml = `<measure number="${number}"${uncounted ? ' implicit="yes"' : ''}>`;
        if (b === 0) {
            xml += `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${fifths}</fifths><mode>${/m$/.test(key) ? 'minor' : 'major'}</mode></key>`
                + `<time><beats>${metre.beats}</beats><beat-type>${metre.beatType}</beat-type></time>${clefOf(part)}</attributes>`;
            if (first) xml += tempoXml(metre, template.tempo);
        } else if (bar.timeSignature && bar.timeSignature !== bars[b - 1].timeSignature) {
            // The metre changes here (docs/meters-plan.md): its time signature, and the beat's note value for the tempo.
            const now = metreOf(bar.timeSignature);
            xml += `<attributes><time><beats>${now.beats}</beats><beat-type>${now.beatType}</beat-type></time></attributes>`;
            if (first) xml += tempoXml(now, template.tempo);
        }
        items.forEach((item, i) => {
            const { of = null } = triplets[item.group] ?? {};
            // A chord sits over the first note value of the stretch where it changes.
            for (const c of chords.filter((c) => c.at - c.offset === item.at)) xml += harmonyXml(c.chord, key, c.offset);
            xml += '<note>';
            xml += item.rest ? '<rest/>' : pitchXml(spelled[item.note]);
            xml += `<duration>${item.d}</duration>`;
            if (item.tieIn) xml += '<tie type="stop"/>';
            if (item.tieOut) xml += '<tie type="start"/>';
            xml += `<type>${item.type}</type>${item.dot ? '<dot/>' : ''}`;
            if (item.triplet) xml += '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes>' + (of ? `<normal-type>${of}</normal-type>` : '') + '</time-modification>';
            const marks = [];
            if (item.tieIn) marks.push('<tied type="stop"/>');
            if (item.tieOut) marks.push('<tied type="start"/>');
            // Where a triplet begins and ends: without it another program writes no "3", and guesses which notes are in it.
            if (of && items[i - 1]?.group !== item.group) marks.push('<tuplet type="start" bracket="yes"/>');
            if (of && items[i + 1]?.group !== item.group) marks.push('<tuplet type="stop"/>');
            if (item.breath) marks.push('<articulations><breath-mark/></articulations>');
            if (marks.length) xml += `<notations>${marks.join('')}</notations>`;
            if (item.word) xml += `<lyric number="1"><syllabic>${item.word.syllabic}</syllabic><text>${escape(item.word.text)}</text></lyric>`;
            xml += '</note>';
        });
        if (b === bars.length - 1) xml += '<barline location="right"><bar-style>light-heavy</bar-style></barline>';
        return xml + '</measure>';
    }).join('');
}

/**
 * The rights line for a song's file. A library song: whose harmony it is as its credits say, and our
 * edition under CC BY-SA 4.0, credited to Stackapella ("Arrangement" where every part is simply ours),
 * with its public-domain tune and words said as such. A person's own song: their own credits only (we
 * claim nothing in it).
 */
export function rightsOf(template) {
    const credits = template.credits ?? {};
    const licence = template.licence;
    const pd = (what) => (/^public domain/i.test(licence?.[what] ?? '') ? ' (public domain)' : '');
    // The file's rights line, in English like the licence it names, whatever the app's language.
    const lines = [];
    if (credits.tune) lines.push(`Tune: ${credits.tune}${pd('tune')}.`); // i18n-ignore
    if (credits.words) lines.push(`Words: ${credits.words}${pd('words')}.`); // i18n-ignore
    if (isLibrarySong(template)) {
        const harmony = harmonyCredit(template);
        const plain = !harmony || harmony.name === 'Stackapella';
        if (!plain) lines.push(`${harmony.kind === 'harmony' ? 'Harmony' : 'Arrangement'}: ${harmony.name}.`); // i18n-ignore
        lines.push(`${plain ? 'Arrangement' : 'This edition'}: Stackapella (https://stackapella.com), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).`); // i18n-ignore
    }
    return lines.join(' ') || null;
}

/** The bars a song spans, in divisions: a pickup bar if it has one, then whole bars to its last note. */
export function barsOf(template) {
    if (meterChanges(template).length) {
        // A song whose time signature changes: its bars where they fall, each with its own time signature.
        const endBeat = Math.max(...template.parts.flatMap((p) => (p.guide?.notes ?? []).map((n) => n.beat + n.length)), 0);
        const at = (beat) => Math.round(quartersAt(template, beat) * DIVISIONS);
        return barsIn(template, endBeat).map((bar, i) => ({
            start: at(bar.start),
            length: at(bar.start + bar.beats) - at(bar.start),
            timeSignature: bar.timeSignature,
            ...(i === 0 && (template.pickupBeats ?? 0) > 0 ? { pickup: true } : {}),
        }));
    }
    const metre = metreOf(template.timeSignature);
    const scale = metre.quarters * DIVISIONS;
    const bar = metre.perBar * scale;
    const pickup = Math.round((template.pickupBeats ?? 0) * scale);
    const ends = template.parts.flatMap((p) => (p.guide?.notes ?? []).map((n) => Math.round((n.beat + n.length) * scale)));
    const end = Math.max(pickup + bar, ...ends);
    const bars = pickup ? [{ start: 0, length: pickup, pickup: true }] : [];
    for (let start = pickup; start < end; start += bar) bars.push({ start, length: bar });
    return bars;
}

/**
 * The song as the studio has it: moved by `transpose` semitones (its key, notes and chords), at
 * `tempo` (default the song's), so the sheet matches what's sung. For both writers.
 */
export function asSung(template, { transpose = 0, tempo = null } = {}) {
    const pc = (n) => (n == null ? n : (((n + transpose) % 12) + 12) % 12);
    return {
        ...template,
        key: transposeKey(template.key, transpose),
        tempo: tempo || template.tempo,
        chords: (template.chords ?? []).map((c) => ({ ...c, root: pc(c.root), bass: pc(c.bass) })),
        parts: template.parts.map((p) => (p.guide?.notes ? { ...p, guide: { ...p.guide, notes: p.guide.notes.map((n) => ({ ...n, pitch: n.pitch + transpose })) } } : p)),
    };
}

/**
 * The song as MusicXML text. `partKeys`: the parts to write (default every part with notes), in the
 * template's order. `rights`: the credit and licence line (rightsOf's, by default).
 */
export function toMusicXML(template, { partKeys = null, rights = rightsOf(template), date = new Date() } = {}) {
    const parts = template.parts.filter((p) => (p.guide?.notes ?? []).length && (!partKeys || partKeys.includes(p.key)));
    if (!parts.length) throw new Error('No written parts to export');
    const bars = barsOf({ ...template, parts });
    const melodyKey = (template.parts.find((p) => p.melody) ?? template.parts[0]).key;
    const credits = template.credits ?? {};
    const harmony = harmonyCredit(template);
    const creators = [
        credits.tune ? `<creator type="composer">${escape(credits.tune)}</creator>` : '',
        credits.words ? `<creator type="lyricist">${escape(credits.words)}</creator>` : '',
        // An arranger where somebody arranged it; a composer's or a book's own parts, sung as printed, are named as the harmony.
        harmony ? `<creator type="${harmony.kind === 'harmony' && !harmony.name.includes('Stackapella') ? 'harmony' : 'arranger'}">${escape(harmony.name)}</creator>` : '',
    ].join('');
    const list = parts.map((p, i) => `<score-part id="P${i + 1}"><part-name>${escape(p.name ?? p.key)}</part-name><score-instrument id="P${i + 1}-I1"><instrument-name>${escape(p.name ?? p.key)}</instrument-name></score-instrument><midi-instrument id="P${i + 1}-I1"><midi-channel>${i + 1}</midi-channel><midi-program>53</midi-program></midi-instrument></score-part>`).join('');
    const body = parts.map((p, i) => `<part id="P${i + 1}">${partMeasures(p, template, bars, { first: i === 0, melody: p.key === melodyKey })}</part>`).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n'
        + '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n'
        + '<score-partwise version="4.0">'
        + `<work><work-title>${escape(template.title ?? '')}</work-title></work>`
        + `<identification>${creators}${rights ? `<rights>${escape(rights)}</rights>` : ''}<encoding><software>Stackapella</software><encoding-date>${date.toISOString().slice(0, 10)}</encoding-date></encoding></identification>`
        + `<part-list>${list}</part-list>${body}</score-partwise>\n`;
}
