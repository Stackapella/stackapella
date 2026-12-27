// Music as lanes (js/openings.js, js/components/lanes.js): a song's own first notes and words, the others above and below each
// other in time, a round's second voice in sight, and the welcome's lanes note for note our Amazing Grace.
import { laneLayout } from '/js/components/lanes.js';
import { WELCOME } from '/js/components/painted.js';
import { openingFrom } from '/js/opening.js';
import { openingOf } from '/js/openings.js';
import { assert, test } from './harness.js';

const bundled = (id) => fetch(`/templates/${id}.json`).then((r) => r.json());
const FREE = ['amazing-grace', 'are-you-sleeping', 'michael-row', 'happy-birthday', 'twinkle-twinkle-little-star', 'row-row-row', 'los-pollitos-dicen'];

test('openings: the tune\'s first notes with their words, every part cut to the same beats', async () => {
    for (const id of FREE) {
        const song = await bundled(id);
        const o = openingFrom(song);
        const tune = o.parts.find((p) => p.key === o.tune).notes;
        assert(tune[0][0] === 0, `${id}: beats count from the tune's first note`);
        assert(Math.abs(tune.at(-1)[0] + tune.at(-1)[1] - o.beats) < 0.01, `${id}: it ends with the tune's last note shown`);
        const round = song.genre.includes('round');
        assert(tune.length >= 8 && (round || (tune.length <= 12 && o.beats <= 16)), `${id}: ${tune.length} notes, ${o.beats} beats`);
        for (const p of o.parts) for (const [start, length] of p.notes) assert(start >= 0 && length > 0 && start + length <= o.beats + 0.01, `${id}'s ${p.key} runs out of it: ${start}, ${length}`);
        if (round) assert(o.parts.filter((p) => p.notes.length).length >= 2, `${id}: a round's second voice is in it`);
    }
});

test('openings: the rule is the server\'s, on the cases both are tested on', async () => {
    const { cases } = await fetch('/contract/openings/openings-v1.json').then((r) => r.json());
    assert(cases.length >= 10, `${cases.length} cases`);
    for (const { name, song, opening } of cases) {
        const o = openingFrom(song);
        assert(JSON.stringify(o && { tune: o.tune, beats: o.beats, parts: o.parts }) === JSON.stringify(opening), `${name}: ${JSON.stringify(o)}`);
    }
    assert(openingOf({ parts: [{ key: 'soprano', guide: { notes: [] } }] }) === 'none', 'a song without notes has no lanes');
});

test('lanes: words fit their notes, voices stay above each other, and a round\'s second voice is in sight', async () => {
    for (const id of FREE) {
        const o = openingFrom(await bundled(id));
        const { width, rows } = laneLayout(o);
        const tall = rows.find((r) => r.tall);
        assert(rows.filter((r) => r.tall).length === 1 && tall.key === o.tune, `${id}: the tune is the tall lane`);
        const words = tall.notes.filter((n) => n.word);
        assert(words.length >= 4 && tall.notes[0].word, `${id}: it opens with its words: ${words.map((n) => n.word)}`);
        assert(words.every((n) => !n.word.endsWith('-')), `${id}: no hyphen on a note`);
        for (const [i, a] of tall.notes.entries()) if (i) assert(a.x >= tall.notes[i - 1].x + tall.notes[i - 1].w - 0.01, `${id}: two notes of one voice overlap`);
        const late = rows.filter((r) => !r.tall && r.notes.length).map((r) => (r.notes[0].x / 100) * width);
        assert(Math.min(...late) <= 215, `${id}: a second voice within a tile's width: ${late}`);
        const small = laneLayout(o, undefined, 128); // a phone's tile, 160 px across
        const enters = small.rows.filter((r) => !r.tall && r.notes.length).map((r) => (r.notes[0].x / 100) * small.width);
        assert(small.rows.find((r) => r.tall).notes[0].word && Math.min(...enters) <= 130, `${id}: a second voice within a phone's tile: ${enters}`);
    }
});

test('lanes: a voice alone has every word on its note, as wide as it needs', async () => {
    const o = openingFrom(await bundled('amazing-grace'));
    const both = laneLayout(o);
    const alone = laneLayout({ ...o, parts: o.parts.filter((p) => p.key === o.tune) });
    const word = (l) => l.rows.find((r) => r.tall).notes.map((n) => n.word).join(' ');
    assert(alone.rows.length === 1 && word(alone) === word(both), `its words: ${word(alone)}`);
    assert(alone.width >= both.width - 1, `as wide alone as with the others: ${alone.width}, ${both.width}`);
});

test('lanes: the welcome is our Amazing Grace, note for note', async () => {
    const song = await bundled('amazing-grace');
    for (const part of song.parts) {
        const notes = part.guide.notes.filter((n) => n.beat < 14.5).map((n) => [n.beat, Math.min(n.length, 14.5 - n.beat), n.pitch, (n.lyric ?? '').replace(/-$/, '')]);
        assert(JSON.stringify(WELCOME[part.key]) === JSON.stringify(notes), `${part.key}: ${JSON.stringify(notes)}`);
    }
});
