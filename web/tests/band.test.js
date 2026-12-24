// The backing band (js/band.js): each style's arrangement, and the synth when there are no samples.
import { bandFor, renderBand, styleOf } from '/js/band.js';
import { account } from '/js/stores/account.js';
import { QUALITY } from '/js/synth.js';
import { assert, test } from './harness.js';

// C, F, G, C: a bar each in 4/4.
const CHORDS = [{ beat: 0, root: 0, quality: 'maj' }, { beat: 4, root: 5, quality: 'maj' }, { beat: 8, root: 7, quality: 'maj' }, { beat: 12, root: 0, quality: 'maj' }];

test('band: Gentle holds a chord and a root each bar; Pop strikes every beat with a kit; Swing walks', () => {
    const gentle = bandFor(CHORDS, { endBeat: 16, style: 'gentle' });
    assert(gentle.strikes.length === 4 && gentle.bass.length === 4, `gentle ${gentle.strikes.length} ${gentle.bass.length}`);
    assert(gentle.bass.map((n) => n.pitch % 12).join() === '0,5,7,0', gentle.bass.map((n) => n.pitch).join());
    assert(gentle.bass.every((n) => n.pitch >= 40 && n.pitch < 52), 'the bass sits from E2 up');
    const pop = bandFor(CHORDS, { endBeat: 16, style: 'pop' });
    assert(pop.strikes.length === 16 && pop.drums.some((d) => d.piece === 'kick') && pop.drums.some((d) => d.piece === 'snare'), 'pop');
    const swing = bandFor(CHORDS, { endBeat: 16, style: 'swing' });
    assert(swing.bass.length === 16, `four walking notes a bar: ${swing.bass.length}`);
    const into = swing.bass.find((n) => n.beat === 3).pitch;
    assert(Math.abs((into % 12) - 5) === 1 || Math.abs((into % 12) - 5) === 11, `beat 4 steps into F: ${into}`);
    assert(swing.drums.every((d) => d.piece.startsWith('brush')), 'brushes');
    assert(styleOf('pad') === 'gentle' && styleOf('swing') === 'swing', 'old sounds are Gentle');
});

const bundled = (id) => fetch(`/templates/${id}.json`).then((r) => r.json());
const struck = (band) => [...new Set(band.strikes.map((s) => Math.round(s.beat * 100) / 100))];

test('band: a song with a pickup is struck on its bars\' first beats, not counted from the pickup', async () => {
    const song = await bundled('amazing-grace');
    assert(song.pickupBeats === 1 && song.timeSignature === '3/4', 'Amazing Grace starts a beat before the bar');
    const gentle = bandFor(song.chords, { endBeat: 24, song });
    assert(struck(gentle).slice(0, 7).join() === '0,1,4,7,10,13,16', struck(gentle).join());
    assert(gentle.drums.slice(0, 3).map((d) => d.beat).join() === '2,5,8', `the tap on each bar's second beat: ${gentle.drums.map((d) => d.beat).join()}`);
    const pop = bandFor(song.chords, { endBeat: 24, song, style: 'pop' });
    assert([1, 4, 7].every((b) => pop.bass.find((n) => n.beat === b).velocity > pop.bass.find((n) => n.beat === b + 1).velocity), 'the strong beat is the bar\'s first');
    assert(pop.drums.filter((d) => d.piece === 'snare').slice(0, 3).map((d) => d.beat).join() === '2,5,8', 'the backbeat');
});

test('band: a pickup shorter than a beat is the singer\'s alone; a longer one is joined on its first whole beat', () => {
    const chords = [{ beat: 0, root: 7, quality: 'maj' }, { beat: 0.5, root: 0, quality: 'maj' }];
    assert(struck(bandFor(chords, { endBeat: 8.5, song: { timeSignature: '4/4', pickupBeats: 0.5 } })).join() === '0.5,4.5', 'in on the first bar');
    const long = bandFor([{ beat: 0, root: 0, quality: 'maj' }], { endBeat: 9.5, style: 'pop', song: { timeSignature: '4/4', pickupBeats: 1.5 } });
    assert(struck(long).slice(0, 3).join() === '0.5,1.5,2.5', struck(long).join());
});

test('band: a song that changes meter is struck on the new bars', () => {
    const song = { timeSignature: '4/4', pickupBeats: 1, meters: [{ beat: 5, timeSignature: '3/4' }, { beat: 11, timeSignature: '4/4' }] };
    const band = bandFor([{ beat: 0, root: 0, quality: 'maj' }], { endBeat: 19, song });
    assert(struck(band).join() === '0,1,5,8,11,15', struck(band).join());
    assert(band.drums.map((d) => d.beat).join() === '0,2,4,6,9,12,14,16,18', band.drums.map((d) => d.beat).join());
});

test('band: a chord between two beats is struck there, and the beats after it stay on the beat', () => {
    const chords = [{ beat: 0, root: 0, quality: 'maj' }, { beat: 1.5, root: 5, quality: 'maj' }];
    const pop = bandFor(chords, { endBeat: 4, style: 'pop', song: { timeSignature: '4/4' } });
    assert(struck(pop).join() === '0,1,1.5,2,3', struck(pop).join());
    assert(pop.bass.every((n, i) => !pop.bass[i + 1] || n.beat + n.length <= pop.bass[i + 1].beat), 'no bass note runs into the next');
});

test('band: in 6/8 the hat divides the beat in three, as the song does', () => {
    const pop = bandFor([{ beat: 0, root: 0, quality: 'maj' }], { endBeat: 2, style: 'pop', song: { timeSignature: '6/8' } });
    const hats = pop.drums.filter((d) => d.piece === 'hat-closed').map((d) => Math.round(d.beat * 3));
    assert(hats.join() === '0,1,2,3,4,5', hats.join());
});

test('band: Swing\'s bass walks only the chord\'s own notes, whatever its quality and its written bass', () => {
    const wrong = [];
    for (const [quality, steps] of Object.entries(QUALITY)) {
        for (let bass = 0; bass < 12; bass++) {
            const tones = [...steps.map((step) => (2 + step) % 12), bass];
            // Two bars of the chord on D; each bar's last beat leads into the next.
            const walk = bandFor([{ beat: 0, root: 2, quality, bass }, { beat: 8, root: 7, quality: 'maj' }], { endBeat: 12, style: 'swing' }).bass.filter((n) => n.beat < 3 || (n.beat >= 4 && n.beat < 7));
            if (walk[0].pitch % 12 !== bass) wrong.push(`${quality} over ${bass} starts on ${walk[0].pitch}`);
            for (const n of walk) if (!tones.includes(n.pitch % 12)) wrong.push(`${quality} over ${bass}: ${n.pitch}`);
        }
    }
    assert(!wrong.length, wrong.slice(0, 6).join('; '));
    // C over E, then B diminished: E, G, C, not E, A flat, B; and B's own fifth is F.
    const walk = bandFor([{ beat: 0, root: 0, quality: 'maj', bass: 4 }, { beat: 4, root: 11, quality: 'dim' }, { beat: 8, root: 0, quality: 'maj' }], { endBeat: 12, style: 'swing' }).bass.map((n) => n.pitch % 12);
    assert(walk.slice(0, 3).join() === '4,7,0' && walk.slice(4, 7).join() === '11,2,5', walk.join());
});

test('band: a song\'s last bass note is its chord\'s; a loop\'s leads back to its first', () => {
    const chords = [{ beat: 0, root: 0, quality: 'maj' }, { beat: 4, root: 7, quality: 'maj' }];
    const last = (options) => bandFor(chords, { endBeat: 8, style: 'swing', ...options }).bass.at(-1).pitch % 12;
    assert([7, 11, 2].includes(last({ song: { timeSignature: '4/4' } })), `the song ends on ${last({ song: { timeSignature: '4/4' } })}`);
    assert([11, 1].includes(last({})), `the loop leads into C: ${last({})}`);
});

test('band: with no samples the synth plays it, a loop exactly its length', async () => {
    const before = account.config;
    account.config = { ...(before ?? {}), instrumentsIndexUrl: null };
    try {
        const band = bandFor(CHORDS, { endBeat: 16, style: 'pop' });
        const out = await renderBand(band, { bpm: 120, sampleRate: 24000, endBeat: 16, style: 'pop', loop: true });
        assert(out.length === 16 * 0.5 * 24000, `a loop: ${out.length}`);
        const energy = out.reduce((sum, v) => sum + v * v, 0);
        assert(energy > 1, `it sounds: ${energy}`);
        const keysOnly = await renderBand(band, { bpm: 120, sampleRate: 24000, endBeat: 16, tracks: ['keys'] });
        assert(keysOnly.reduce((sum, v) => sum + v * v, 0) > 1, 'the keys alone');
    } finally {
        account.config = before;
    }
});
