// A song given new notes while flights of the old ones are kept, shared and sung with (Twinkle's version 2, 2026-12-23): a new flight is of the
// song as it is now, and an old one stays what it was. js/group-songs.js (copySinging), flight-songs.js, flight-take.js, flight-friend.js.
import { api } from '/js/api.js';
import { meetFlight } from '/js/flight-friend.js';
import { openSong } from '/js/flight-songs.js';
import { recordedVoices } from '/js/flight-take.js';
import { copySinging, earlierVersion, singsAs } from '/js/group-songs.js';
import { onlyFlights, projects } from '/js/stores/projects.js';
import { loadTemplate } from '/js/templates.js';
import { assert, test } from './harness.js';

const ID = 'twinkle-twinkle-little-star';
const copy = (song) => JSON.parse(JSON.stringify(song));
/** The song as an older version had it: another alto note, and another chord under the first "are". */
const before = (song) => {
    const old = { ...copy(song), version: song.version - 2 };
    old.parts.find((part) => part.key === 'alto').guide.notes.find((note) => note.beat === 14).pitch -= 2;
    old.chords.find((chord) => chord.beat === 0).root = 9;
    return old;
};
async function withCopies(copies, work) {
    const kept = { list: projects.list, loaded: projects.loaded };
    Object.assign(projects, { list: copies, loaded: true });
    try {
        return await work();
    } finally {
        Object.assign(projects, kept);
    }
}
const mine = (id, template, more = {}) => ({ id, template, transpose: 0, bpm: template.tempo, updatedAt: 1, ...more });

test('flight copies: two versions sing the same by their notes and chords, whatever their words, and a part by its own notes', async () => {
    const now = await loadTemplate(ID);
    const old = before(now);
    const words = { ...copy(now), version: 99, description: 'New words' };
    words.parts[0].guide.notes[0].lyric = 'Twin';
    words.chords = words.chords.map(({ bass, quality, ...chord }) => ({ quality, ...chord, ...(bass === null ? {} : { bass }) })); // as a server may write them
    assert(singsAs(words, now) && !singsAs(old, now), 'the whole song');
    assert(singsAs(old, now, 'soprano') && !singsAs(old, now, 'alto'), 'a part');
});

test('flight copies: a new flight is of the song as it is now, in its own copy, and one whose notes are the same is flown on as before', async () => {
    const now = await loadTemplate(ID);
    const old = mine('old', before(now), { updatedAt: 9 });
    await withCopies([old], async () => {
        const { template } = await openSong(ID);
        assert(template.version === now.version && singsAs(template, now), 'the new notes, though the old copy is there');
        assert(copySinging(template) === null, 'and never recorded on the old copy');
    });
    const words = mine('words', { ...copy(now), version: now.version - 1 }, { bpm: 66 });
    await withCopies([old, words], async () => {
        const { template } = await openSong(ID);
        assert(template.tempo === 66 && copySinging(template)?.id === 'words', 'the copy that sings the same, at its own tempo');
    });
});

test('flight copies: a recorded voice is never heard under a part with other notes', async () => {
    const now = await loadTemplate(ID);
    const { flightVoices, catalogue } = api.templates;
    api.templates.catalogue = async () => ({ data: [] }); // this page has no server to ask
    api.templates.flightVoices = async () => ({ data: ['soprano', 'alto'].map((partKey) => ({ id: partKey, partKey, transpose: -3 })) });
    try {
        const keys = async (template, part) => (await recordedVoices(template, part)).filter(({ transpose }) => transpose).map(({ transpose }) => transpose).join();
        assert((await keys(now, 'soprano')) === '-3' && (await keys(now, 'alto')) === '-3', 'the song as it is');
        assert((await keys(before(now), 'soprano')) === '-3', 'the tune, the same in both');
        assert((await keys(before(now), 'alto')) === '', 'the alto, which had another note');
    } finally {
        Object.assign(api.templates, { flightVoices, catalogue });
    }
});

test('flight copies: a friend sings with a shared flight in the notes it was flown in, and in the song itself when they are the same', async () => {
    const now = await loadTemplate(ID);
    const old = before(now);
    const real = api.harmonies.flight;
    const line = { v: 2, part: 'soprano', fork: null, octave: 0, from: 0, line: btoa('\0\0'), rings: 'c', forks: null, open: null, name: 'Dana' };
    const only = ({ id, tempo, timeSignature, genre, chords, sections, parts }) => ({ id, tempo, timeSignature, genre, chords, sections, parts: parts.map(({ key, name, melody, range, guide }) => ({ key, name, melody, range, guide: { notes: guide.notes } })) });
    let song = old;
    api.harmonies.flight = async () => ({ data: { id: 'abc', template: { id: ID, version: song.version }, song: only(song), land: 5, shift: 0, beatZeroSeconds: 0, audio: { url: URL.createObjectURL(new Blob(['x'])) }, flights: [line] } });
    try {
        const flown = (await meetFlight('abc')).songOf(now);
        assert(flown.version === old.version && singsAs(flown, old) && flown.title === now.title, 'the notes and chords in their recording');
        song = copy(now);
        assert((await meetFlight('abc')).songOf(now) === now, 'the same song');
    } finally {
        api.harmonies.flight = real;
    }
});

test('flight copies: an older copy with nothing but flights is an earlier version beside the new one, and in any doubt nothing is said', async () => {
    const now = await loadTemplate(ID);
    const old = (more = {}) => mine('old', { ...before(now), version: now.version - 1 }, { title: now.title, onlyFlights: true, updatedAt: 9, ...more });
    const newer = (template = now, more = {}) => mine('new', template, { title: now.title, onlyFlights: true, updatedAt: 5, ...more });
    const said = (...copies) => withCopies(copies, () => copies.filter(earlierVersion).map((p) => p.id).join());
    assert((await said(newer(), old())) === 'old', 'the older one, and not the new one');
    assert((await said(old())) === '', 'alone, it is simply the song');
    assert((await said(newer(), old({ onlyFlights: false }))) === '', 'with something sung in the studio');
    assert((await said(newer(), old({ title: 'For Grandma' }))) === '', 'with a name of its own');
    assert((await said(newer(), old({ shared: { owner: { name: 'Dana' } } }))) === '' && (await said(newer(), old({ course: { id: 'x' } }))) === '', 'a friend\'s, or a course\'s');
    assert((await said(newer({ ...copy(before(now)), version: now.version }), old())) === '', 'when only its words are new');
});

test('flight copies: only flights means every take there is one, and none that can\'t be told', () => {
    const flown = { frames: 9, takeId: 'a', flight: { takeId: 'a' } };
    const empty = { frames: 0, takeId: null };
    assert(onlyFlights([flown, empty]), 'a flight and parts not sung');
    assert(!onlyFlights([empty]) && !onlyFlights([]), 'nothing sung');
    assert(!onlyFlights([flown, { frames: 9, takeId: 'b' }]), 'a take from the studio, or a flight from another device');
    assert(!onlyFlights([{ ...flown, takeId: 'c' }]), 'sung again in the studio');
    assert(!onlyFlights([{ ...flown, keptTakes: [{ takeId: 'd', frames: 9 }] }]), 'an earlier take under it');
});
