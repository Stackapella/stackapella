// The rule for a song's opening (js/openings.js loads and keeps them; the mock API answers with this too, so it imports nothing,
// and the public pages that load the mock reach no more than this). The server works it out the same way
// (`templates.openings`, SongOpening.php): the rule in words and the cases both are tested on are contract/openings/openings-v1.json.
//
// An opening: { id, version, tune, beats, parts: [{ key, notes: [[start, length, pitch, word | null], ...] }] }. Beats count
// from the tune's first note and end with its last one shown; a word ending in "-" goes on into the next note.

const [FEWEST, MOST, LONGEST] = [8, 12, 16]; // notes, notes, beats
const SAME = 0.001; // beats closer than this are the same beat
const round = (x) => Math.floor(x * 1000 + 0.5) / 1000;

const sung = (part) => (Array.isArray(part.guide?.notes) ? part.guide.notes : [])
    .filter((n) => [n?.beat, n?.length, n?.pitch].every(Number.isFinite) && n.length > 0)
    .map((n) => ({ beat: n.beat, end: n.beat + n.length, pitch: n.pitch, word: n.lyric || null }))
    .sort((a, b) => a.beat - b.beat);

/** A part's notes between two beats, one that sounds over either edge cut there. */
const cut = (notes, from, to) => notes.map((n) => [Math.max(n.beat, from), Math.min(n.end, to), n])
    .filter(([start, end]) => end - start > SAME)
    .map(([start, end, n]) => [round(start - from), round(end - start), round(n.pitch), n.word]);

/** The opening of a song from its own notes, or null when its tune has none (a summary from the catalogue, an empty draft). */
export function openingFrom(template) {
    const parts = (template?.parts ?? []).map((p) => ({ key: p.key, melody: p.melody === true, notes: sung(p) }));
    const tune = parts.find((p) => p.melody) ?? parts[0];
    if (!tune?.notes.length) return null;
    const { notes } = tune;
    const from = notes[0].beat;
    const singing = (n) => parts.filter((p) => cut(p.notes, from, notes[n - 1].end).length).length;
    // To the end of the first phrase that brings the tune to eight notes; a voice not in by then has until the twelfth.
    const phrases = (template.sections ?? []).flatMap((s) => s.phrases ?? []).map(([, end]) => notes.filter((n) => n.beat < end - SAME).length);
    let n = Math.min(phrases.find((count) => count >= FEWEST) ?? notes.length, MOST);
    if (singing(n) < parts.length) n = Math.min(MOST, notes.length);
    while (n > 1 && notes[n - 1].end - from > LONGEST + SAME) n--;
    // A round goes on until its second voice has come in, however long that takes.
    if ([].concat(template.genre ?? []).includes('round') && parts.length > 1) while (n < notes.length && singing(n) < 2) n++;
    const to = notes[n - 1].end;
    return { id: template.id, version: template.version, tune: tune.key, beats: round(to - from), parts: parts.map((p) => ({ key: p.key, notes: cut(p.notes, from, to) })) };
}
