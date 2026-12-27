// The songs Fly the Song can fly (js/flight-songs.js): what a link asks for, the open songs without the withheld ones, a
// link's fallbacks, the parts long enough to fly, and the picker's search.
import { accountToFly, easierSong, FIFTH_SONGS, FIRST_SONG, firstRound, flightAsk, flightDoor, flightPath, flownTitle, FOUR_SONGS, fourToFly, MIN_NOTES, partFor, partsToFly, searchSongs, songNamed, songsToFly, songsWithAccount } from '/js/flight-songs.js';
import { easiestFirst, hardOf, songFacts } from '/js/fly-song-facts.js';
import { courseFrom, tuneOf } from '/js/kite-game.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, test } from './harness.js';

const song = (id, over = {}) => ({ id, title: id, reviewed: true, summary: true, access: 'account', ...over });
const none = new Set();
const ids = (songs) => songs.map((s) => s.id).join(' ');

test('flight songs: a link names a song and a part; the tune is the song\'s own link', () => {
    const ask = flightAsk('?song=amazing-grace&part=alto&ref=part-page');
    assert(ask.song === 'amazing-grace' && ask.part === 'alto' && ask.linked, JSON.stringify(ask));
    assert(!flightAsk('').linked && flightAsk('').song === null, 'no link');
    const bad = flightAsk('?song=../Bad&part=alto');
    assert(bad.linked && bad.song === null && bad.part === null, 'not a slug: linked, but to nothing');
    assert(flightPath('amazing-grace', 'alto') === '/fly-the-song?song=amazing-grace&part=alto', flightPath('amazing-grace', 'alto'));
    const kept = flightPath('michael-row', null, '?song=amazing-grace&part=alto&lite=1');
    assert(kept === '/fly-the-song?song=michael-row&lite=1', kept);
});

test('flight songs: only open songs, startable on the account, never one withheld where the singer is', () => {
    const list = [song('open'), song('draft', { reviewed: false }), song('withheld'), song('free', { access: 'free' })];
    const withheld = new Set(['withheld']);
    const songs = songsToFly(list, { withheld, signedIn: true });
    assert(ids(songs) === 'open free', ids(songs));
    assert(ids(songsToFly(list, { withheld, signedIn: false })) === 'free', 'a guest: the free ones');
    assert(songNamed(songs, 'open', { withheld })?.id === 'open', 'an open song opens by its link');
    for (const id of ['draft', 'withheld', 'no-such-song', null]) assert(songNamed(songs, id, { withheld }) === null, `${id} falls back`);
});

test('flight songs: a guest\'s link to an open song that needs an account asks for one, and comes back to that flight', () => {
    const list = [song('open'), song('draft', { reviewed: false }), song('withheld'), song('free', { access: 'free' })];
    const withheld = new Set(['withheld']);
    assert(ids(songsWithAccount(list, { withheld, signedIn: false })) === 'open', 'never a draft, a withheld song or one a guest can fly');
    assert(songsWithAccount(list, { withheld, signedIn: true }).length === 0, 'signed in: none');
    const to = accountToFly({ pathname: '/fly-the-song', search: '?song=open&ref=song-fly' });
    assert(new URLSearchParams(to.split('?')[1]).get('next') === '/fly-the-song?song=open&ref=song-fly', to);
});

test('flight songs: a link to a song\'s other version opens it, unless that version is withheld here', () => {
    const carol = song('carol', { songVersions: [{ id: 'carol', name: 'us', here: true }, { id: 'carol-uk', name: 'uk', here: false }] });
    assert(songNamed([carol], 'carol-uk', { withheld: none })?.id === 'carol-uk', 'the version named');
    assert(songNamed([carol], 'carol-uk', { withheld: new Set(['carol-uk']) }) === null, 'withheld here');
});

test('flight songs: a part flies with 12 notes or more; the part asked for, else the tune', () => {
    const part = (key, count, over = {}) => ({ key, name: key, guide: { notes: Array.from({ length: count }, (_, beat) => ({ beat, length: 1, pitch: 60 })) }, ...over });
    const template = { parts: [part('soprano', 20, { melody: true }), part('alto', MIN_NOTES), part('tenor', MIN_NOTES - 1), part('piano', 40, { kind: 'instrument' })] };
    const parts = partsToFly(template);
    assert(parts.map((p) => p.key).join(' ') === 'soprano alto' && parts[0].tune && !parts[1].tune, JSON.stringify(parts));
    assert(partFor(parts, 'alto').key === 'alto', 'the part asked for');
    assert(partFor(parts, 'tenor').key === 'soprano' && partFor(parts, null).key === 'soprano', 'too short, or none asked for: the tune');
    assert(partFor([], 'alto') === null && partsToFly({ parts: [part('soprano', 3, { melody: true })] }).length === 0, 'nothing to fly');
});

test('flight songs: four are offered first, those of them that open here', () => {
    const all = FOUR_SONGS.map((id) => song(id));
    assert(FOUR_SONGS[0] === FIRST_SONG && FOUR_SONGS.length === 4, FOUR_SONGS.join(' '));
    assert(ids(fourToFly([song('open'), ...all].reverse())) === ids(all), 'in their own order');
    assert(ids(fourToFly([song('open'), all[0], all[2]])) === ids([all[0], all[2]]), 'one that needs an account, or is withheld here, is left out');
});

test('flight songs: an app in Spanish offers one more after the four, a song in Spanish that a guest sings whole too', () => {
    const own = song(FIFTH_SONGS.es);
    const all = [...FOUR_SONGS.map((id) => song(id)), own];
    for (const lang of ['es', 'es-MX']) assert(ids(fourToFly([...all].reverse(), lang)) === ids(all), `${lang}: after the four, which stay as they are`);
    for (const lang of ['en', undefined]) assert(ids(fourToFly(all, lang)) === ids(all.slice(0, 4)), `${lang}: the four alone`);
    assert(ids(fourToFly(all.slice(0, 4), 'es')) === ids(all.slice(0, 4)), 'withheld here: the four alone');
    assert(Object.values(FIFTH_SONGS).every((id) => FREE_SONGS.includes(id)), 'no account needed for it');
});

test('flight songs: the list starts with the one the game opens on, then the easiest to sing, then what isn\'t known A to Z', () => {
    const songs = [song('b', { title: 'New B' }), song('c', { title: 'New A' }), song('hard'), song('easy'), song(FIRST_SONG)];
    const hard = { easy: 1, hard: 5, [FIRST_SONG]: 2 };
    assert(ids(searchSongs(songs, '', 'en', (id) => hard[id])) === `${FIRST_SONG} easy hard c b`, ids(searchSongs(songs, '', 'en', (id) => hard[id])));
});

test('flight songs: how hard a tune is goes by its reach, its leaps, its quick notes and its length', () => {
    const tune = (pitches, length = 1) => pitches.map((pitch) => ({ pitch, length }));
    const of = (notes, rings = 24) => hardOf(notes, { rings, secondsPerBeat: 0.75 });
    const plain = [60, 62, 64, 62, 60, 62, 64, 65, 64, 62, 62, 60];
    assert(of(tune(plain)) < of(tune(plain.map((pitch) => (pitch === 65 ? 74 : pitch)))), 'a leap and a longer reach');
    assert(of(tune(plain)) < of(tune(plain, 0.4)), 'quicker');
    assert(of(tune(plain)) < of(tune(plain), 90), 'longer');
});

test('flight songs: what the list says of a song is what its start will (run tool/fly_song_facts.py again when a song changes)', async () => {
    for (const id of ['twinkle-twinkle-little-star', 'amazing-grace', 'happy-birthday', 'row-row-row', 'michael-row', 'are-you-sleeping', 'los-pollitos-dicen']) {
        const template = await (await fetch(`/templates/${id}.json`)).json();
        const course = courseFrom(template);
        const facts = songFacts(id);
        assert(facts?.rings === course.notes.length && Math.abs(facts.seconds - course.beats * course.secondsPerBeat) <= 0.5, `${id}: ${JSON.stringify(facts)}, not ${course.notes.length} rings`);
        const notes = tuneOf(template).guide.notes.filter((note) => Number.isFinite(note.pitch));
        assert(Math.abs(facts.hard - hardOf(notes, { rings: facts.rings, secondsPerBeat: course.secondsPerBeat })) < 0.006, `${id}: how hard`);
    }
    assert(songFacts('no-such-song') === null, 'one that is new since');
});

test('flight songs: easiest first, by the version that would be flown, without a song nothing is known of', () => {
    const songs = [song('danny-boy'), song('no-such-song'), song('hymn'), song('michael-row')];
    const order = easiestFirst(songs, ({ id }) => (id === 'hymn' ? 'amazing-grace' : id));
    assert(ids(order.map((it) => it.song)) === 'michael-row hymn danny-boy', JSON.stringify(order));
    assert(order.every(({ rings, seconds, hard }, i) => rings && seconds && hard >= (order[i - 1]?.hard ?? 0)), JSON.stringify(order));
});

test('flight songs: an easier song is a clear step easier, the easiest not flown well yet, and none for the easiest', () => {
    const order = [['a', 1.8], ['b', 2], ['c', 3], ['d', 3.2], ['e', 5]].map(([id, hard]) => ({ song: song(id), hard }));
    assert(easierSong(order, 'e').id === 'a' && easierSong(order, 'e', (id) => 'ab'.includes(id)).id === 'c', 'from the easiest on');
    assert(easierSong(order, 'd', (id) => 'ab'.includes(id)) === null, 'c is hardly easier than d');
    assert(easierSong(order, 'a') === null && easierSong(order, 'b') === null, 'the easiest have none');
    const known = [...order.slice(0, 2), { song: song(FIRST_SONG), hard: 2.1 }, ...order.slice(2)];
    assert(easierSong(known, 'e').id === FIRST_SONG && easierSong(known, 'e', (id) => id === FIRST_SONG).id === 'a', 'the one everyone knows before the rest');
    assert(easierSong(order, 'new').id === 'a' && easierSong([], 'e') === null, 'one nothing is known of, and none known');
});

test('flight songs: the picker lists A to Z and finds a song without its accents', () => {
    const songs = [song('b', { title: 'Shenandoah' }), song('a', { title: 'Él Cant' }), song('c', { title: 'Amazing Grace' })];
    assert(searchSongs(songs, '', 'en').map((s) => s.title).join(', ') === 'Amazing Grace, Él Cant, Shenandoah', 'A to Z');
    assert(ids(searchSongs(songs, 'el c', 'en')) === 'a', 'no accents needed');
    assert(searchSongs(songs, 'zzz', 'en').length === 0, 'none');
});

test('flight songs: the game names a round without saying so, and changes no other title', () => {
    assert(flownTitle({ id: 'row-row-row', title: 'Row, Row, Row Your Boat (round)' }) === 'Row, Row, Row Your Boat', flownTitle({ id: 'row-row-row', title: 'Row, Row, Row Your Boat (round)' }));
    for (const title of ['Are You Sleeping (Frère Jacques)', 'Amazing Grace']) assert(flownTitle({ id: 'x', title }) === title, title);
});

test('fly the song: how the game was opened is one of six doors, never the tag itself', () => {
    const doors = {
        '': 'none', '?song=amazing-grace&part=alto': 'none',
        '?ref=fly-tool': 'card', '?ref=song-fly&song=amazing-grace': 'card', '?ref=part-fly-end': 'card', '?ref=part-fly': 'card',
        '?ref=games-page': 'page', '?song=x&part=alto&ref=h-Ab12': 'shared', '?with=Ab12': 'shared', '?ref=reddit': 'link', '?ref=flyer': 'link', '?flown=3&ref=reddit': 'kept',
    };
    for (const [search, door] of Object.entries(doors)) assert(flightDoor(search) === door, `${search}: ${flightDoor(search)}`);
});

test('fly the song: the first harmony after the first song is a round, once, and only for somebody who has never sung one here', () => {
    const songs = [{ id: FIRST_SONG }, { id: 'row-row-row' }];
    assert(firstRound(songs, FIRST_SONG, { [FIRST_SONG]: { stars: 20 } })?.id === 'row-row-row', 'after Twinkle');
    assert(firstRound(songs, 'amazing-grace', {}) === null, 'after another song, its own harmony');
    assert(firstRound(songs, FIRST_SONG, { 'row-row-row': { stars: 1 } }) === null, 'flown it: then Twinkle\'s alto');
    assert(firstRound(songs, FIRST_SONG, { 'amazing-grace/alto': { stars: 3 } }) === null, 'they know what a harmony is');
    assert(firstRound([{ id: FIRST_SONG }], FIRST_SONG, {}) === null, 'not open here');
});
