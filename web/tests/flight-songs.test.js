// The songs Fly the Song can fly (js/flight-songs.js): what a link asks for, the open songs without the withheld ones, a
// link's fallbacks, the parts long enough to fly, and the picker's search.
import { accountToFly, FIRST_SONG, flightAsk, flightDoor, flightPath, flownTitle, FOUR_SONGS, fourToFly, MIN_NOTES, partFor, partsToFly, searchSongs, songNamed, songsToFly, songsWithAccount } from '/js/flight-songs.js';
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
