// The song of the day in Fly the Song (js/flight-today.js): whose it is, how hard, in which season, and that it stays all day.
import { dayOf, EVERYONES, inSeason, onDay, songFor, todayFrom, todaysSong } from '/js/flight-today.js';
import { easiestFirst, songFacts } from '/js/fly-song-facts.js';
import { starsFor } from '/js/flight-star.js';
import { FREE_SONGS } from '/js/templates.js';
import { assert, test } from './harness.js';

const DAY = 20800; // 2026-12-13
const MARCH = dayOf(new Date(2027, 2, 9));
/** A song by name: how hard, its tune's reach, and what it is. */
const make = (id, hard, { reach = 12, genre = ['folk'], low = 60, ...more } = {}) => ({ id, hard, title: id, genre, summary: true, access: 'account', parts: [{ key: 'soprano', range: { low, high: low + reach } }], ...more });
const SONGS = [
    make('twinkle-twinkle-little-star', 1.8, { reach: 9, genre: ['lullaby'], summary: undefined }),
    make('plain', 2.5), make('near', 3, { genre: ['folk'] }), make('sea', 3.2, { genre: ['sea shanty'] }), make('town', 3.4, { genre: ['barbershop'] }),
    make('wide', 3.1, { reach: 21 }), make('hymn', 2.9, { genre: ['hymn'] }), make('carol', 3.05, { genre: ['christmas'] }), make('easter', 3.06, { genre: ['easter'] }),
    make('harder', 5), make('hardest', 7),
];
const order = (songs) => songs.map((song) => ({ song, hard: song.hard })).sort((a, b) => a.hard - b.hard);
const given = (best, more = {}) => ({ songs: SONGS, best, starsOf: (had) => had.stars, order, range: { low: 55, high: 72 }, ...more });
const well = (day, stars = 3) => ({ stars, day, dayStars: stars });
const days = (from, best, more) => Array.from({ length: 12 }, (_, i) => songFor(from + i, given(best, more)));

test('flight today: a small step harder than the song last flown well, a land not seen first, and never the hard ones at once', () => {
    const found = days(DAY, { 'twinkle-twinkle-little-star': well(DAY - 1) });
    assert(found.every(({ id }) => ['plain', 'near', 'sea', 'town', 'harder'].includes(id)), found.map(({ id }) => id).join());
    assert(new Set(found.map(({ id }) => id)).size > 1, 'the day chooses');
    assert(found.every(({ why }) => why === 'land'), 'none of their lands is seen yet');
    const later = songFor(DAY, given({ town: well(DAY - 1), plain: well(DAY - 9) }));
    assert(later.id === 'harder' || later.id === 'hardest', `from the last one, not the first: ${later.id}`);
    assert(songFor(DAY, given({ 'twinkle-twinkle-little-star': { stars: 3 } })).id, 'a best from before days were kept counts as well');
});

test('flight today: after a day with one star, as easy or easier, and never the harder', () => {
    const found = days(DAY, { harder: well(DAY - 5), town: well(DAY - 1, 1) });
    assert(found.every(({ id, why }) => ['twinkle-twinkle-little-star', 'plain', 'near', 'sea'].includes(id) && why === 'easy'), found.map(({ id }) => id).join());
    const only = songFor(DAY, given({ 'twinkle-twinkle-little-star': well(DAY - 1, 1) }));
    assert(only.id === 'twinkle-twinkle-little-star' && only.why === 'easy', 'nothing easier than the easiest: that one again');
    const both = onDay({ stars: 9 }, onDay({ stars: 9 }, null, 3, DAY - 1), 1, DAY - 1);
    assert(both.dayStars === 3, 'the best of a day is what the day was');
    const none = onDay({ stars: 9 }, well(DAY - 4), 0, DAY);
    assert(none.day === DAY - 4 && none.dayStars === 3 && onDay({ stars: 0 }, null, 0, DAY).day === undefined, 'a flight with nothing caught is no day of it');
});

test('flight today: only songs that fit their voice', () => {
    const best = { 'twinkle-twinkle-little-star': well(DAY - 1) };
    assert(days(DAY, best).every(({ id }) => id !== 'wide'), 'a range too small for it');
    assert(days(DAY, best, { range: null }).every(({ id }) => id !== 'wide'), 'no range known: an octave');
    assert(days(DAY, best, { range: { low: 48, high: 72 } }).some(({ id }) => id === 'wide'), 'a wide voice has the wide one');
    assert(days(DAY, { wide: well(DAY - 9), 'twinkle-twinkle-little-star': well(DAY - 1) }, { range: null, songs: [...SONGS, make('wide too', 2, { reach: 22, genre: ['sea shanty'] })] }).some(({ id }) => id === 'wide too'), 'one flown well says how far they reach');
});

test('flight today: carols only while the catalogue has them in season, a feast\'s never by itself, and Auld Lang Syne at New Year', () => {
    const [carol, now, easter, year] = [make('c', 3, { genre: ['Carol'] }), make('n', 3, { genre: ['christmas'], season: { key: 'carols', until: '2026-12-26' } }), make('e', 3, { genre: ['easter'] }), make('a', 3, { genre: ['scottish', 'new year'] })];
    assert(!inSeason(carol, DAY) && inSeason(now, DAY) && !inSeason(easter, DAY), 'as the songs\' pages do');
    assert(!inSeason(now, dayOf(new Date(2026, 11, 27))) && !inSeason(now, MARCH), 'a list kept from the season is over with it');
    assert(!inSeason(year, MARCH) && inSeason(year, dayOf(new Date(2026, 11, 31))) && inSeason(year, dayOf(new Date(2027, 0, 25))) && !inSeason(year, dayOf(new Date(2027, 0, 26))), 'New Year to Burns Night');
    assert(days(MARCH, { 'twinkle-twinkle-little-star': well(MARCH - 1) }).every(({ id }) => id !== 'carol' && id !== 'easter'), 'and neither is offered');
});

test('flight today: a song of faith is offered to somebody who has chosen one, never first', () => {
    const best = { 'twinkle-twinkle-little-star': well(DAY - 1) };
    assert(days(DAY, best).every(({ id }) => id !== 'hymn'), 'never chosen one');
    const songs = [...SONGS, make('their hymn', 2.2, { genre: ['gospel'] })];
    assert(days(DAY, { ...best, 'their hymn/alto': { stars: 4 } }, { songs }).some(({ id }) => id === 'hymn'), 'a part of one is one chosen');
});

test('flight today: a guest has the songs that open for them, and with all of them flown well the one longest ago', () => {
    const six = ['twinkle-twinkle-little-star', 'michael', 'grace', 'birthday', 'sleeping', 'row'].map((id, i) => make(id, 1.8 + i / 2, { summary: undefined, genre: i === 1 || i === 2 ? ['spiritual'] : ['round'] }));
    const first = days(DAY, { 'twinkle-twinkle-little-star': well(DAY - 1) }, { songs: six, range: null });
    assert(first.every(({ id }) => six.slice(1).some((song) => song.id === id)), 'one of the six');
    const all = Object.fromEntries(six.map((song, i) => [song.id, well(DAY - 1 - ((i * 7) % 11))]));
    const oldest = Object.entries(all).sort((a, b) => a[1].day - b[1].day)[0][0];
    const again = songFor(DAY, given(all, { songs: six, range: null }));
    assert(again.id === oldest && again.why === 'again', `${again.id}, not ${oldest}`);
    assert(songFor(DAY, given(Object.fromEntries(six.map((song) => [song.id, well(DAY)])), { songs: six })) === null, 'all of them flown today: none');
});

test('flight today: the first seven, and then till three songs have three stars, it is one everybody knows, its own words first, never a long way up at once', () => {
    const known = ['happy-birthday', 'row-row-row', 'drunken-sailor', 'are-you-sleeping', 'three-blind-mice', 'londons-burning', 'home-on-the-range', 'brahms-lullaby', 'danny-boy', 'greensleeves', 'amazing-grace', 'michael-row'];
    const lesser = ['hey-ho-nobody-home', 'with-cat-like-tread', 'shenandoah', 'shorty-george-blues', 'oyfn-pripetchik'];
    const songs = [SONGS[0], ...known.map((id, i) => make(id, 2.4 + i / 4)), make('daisy-bell', 6.1), make('los-pollitos-dicen', 3.7), make('las-mananitas', 5.7), ...lesser.map((id, i) => make(id, 2 + i / 2)), ...Array.from({ length: 12 }, (_, i) => make(`plain ${i}`, 2.2 + i / 3))];
    const days = (stars, count = 28, more = {}, best = { 'twinkle-twinkle-little-star': well(DAY - 1, 2) }) => {
        let kept = null;
        return Array.from({ length: count }, (_, i) => {
            kept = todaysSong(todayFrom(JSON.parse(JSON.stringify(kept))), DAY + i, given(best, { songs, ...more }));
            if (stars) best = { ...best, [kept.id]: onDay({ stars: Math.max(stars, best[kept.id]?.stars ?? 0) }, best[kept.id], stars, DAY + i) };
            return kept.id;
        });
    };
    for (const stars of [0, 1, 2]) {
        const found = days(stars);
        assert(!found.slice(0, 13).some((id) => lesser.includes(id) || id.startsWith('plain')), `${stars} stars: ${found.join()}`);
        assert(found[0] !== 'daisy-bell', 'not a long way up at first');
        assert(found.every((id, i) => !found.slice(Math.max(0, i - 13), i).includes(id)), `twice in a fortnight, ${stars} stars: ${found.join()}`);
    }
    assert(days(3).slice(0, 7).every((id) => known.includes(id) || id === 'daisy-bell'), `the first seven, whatever their stars: ${days(3).join()}`);
    assert(days(3).slice(7).some((id) => !known.includes(id) && id !== 'daisy-bell'), `three with three stars: all of them: ${days(3).join()}`);
    assert(days(3).every((id, i, all) => !all.slice(Math.max(0, i - 13), i).includes(id)), 'and never twice in a fortnight');
    assert(days(0, 2, { lang: 'es-MX' })[0] === 'los-pollitos-dicen' && !days(2, 7, { lang: 'en' }).includes('los-pollitos-dicen') && !days(2, 7, { lang: 'de' }).includes('three-blind-mice'), `by the language: ${days(0, 5, { lang: 'es-MX' }).join()}`);
    const night = make('noche-de-paz', 3, { genre: ['villancico', 'sacred'], season: { key: 'carols' } });
    const others = songs.filter(({ id }) => !['los-pollitos-dicen', 'las-mananitas'].includes(id));
    assert(days(0, 1, { lang: 'es', songs: [...others, night] })[0] === 'noche-de-paz' && days(0, 1, { lang: 'es', songs: [...others, { ...night, season: undefined }] })[0] !== 'noche-de-paz', 'a carol everybody knows, in its season');
    const seven = songs.slice(0, 7);
    assert(days(2, 28, { songs: seven }).every((id, i, all) => !all.slice(Math.max(0, i - 4), i).includes(id)), `a guest's few, the one longest ago: ${days(2, 28, { songs: seven }).join()}`);
    assert(JSON.stringify(todayFrom({ day: DAY, id: 'x', why: 'step', past: [[DAY - 1, 'y'], 'z', null] }).past) === JSON.stringify([[DAY - 1, 'y']]), 'read back, what makes sense of it');
});

test('flight today: a weak, a fairly good and a very good newcomer, two weeks of the real songs in English and in Spanish', async () => {
    const ids = (await (await fetch('/tests/templates.json')).json()).filter((id) => !FREE_SONGS.includes(id));
    const read = async (path, summary) => {
        const { id, title, genre, reviewed, hidden, parts } = await (await fetch(path)).json();
        return reviewed !== false && !hidden && parts ? { id, title, genre, summary, parts: parts.map(({ key, range }) => ({ key, range })) } : null;
    };
    const songs = (await Promise.all([...FREE_SONGS.map((id) => read(`/templates/${id}.json`)), ...ids.map((id) => read(`/tests/templates/${id}.json`, true))])).filter(Boolean);
    const starsOf = ({ stars }, id) => starsFor({ stars, rings: songFacts(id).rings });
    const SINGERS = { weak: { range: { low: 55, high: 70 }, stars: (i) => (i % 3 === 1 ? 1 : 2) }, fair: { range: { low: 55, high: 72 }, stars: (i) => (i % 5 === 4 ? 2 : 3) }, good: { range: { low: 52, high: 77 }, stars: () => 3 } };
    for (const from of [dayOf(new Date(2026, 11, 28)), MARCH]) for (const lang of ['en', 'es']) for (const [who, { range, stars }] of Object.entries(SINGERS)) {
        let best = { 'twinkle-twinkle-little-star': { stars: { weak: 14 }[who] ?? 24, day: from - 1, dayStars: stars(0) } };
        let kept = null;
        const found = [];
        for (let i = 0; i < 14; i++) {
            const day = from + i;
            kept = todaysSong(todayFrom(JSON.parse(JSON.stringify(kept))), day, { songs, best, starsOf, order: easiestFirst, range, lang });
            const won = stars(i);
            const rings = Math.round(songFacts(kept.id).rings * [0, 0.2, 0.6, 1][won]);
            best = { ...best, [kept.id]: onDay({ stars: Math.max(rings, best[kept.id]?.stars ?? 0) }, best[kept.id], won, day) };
            found.push(kept.id);
        }
        const said = `${who}, ${lang}, day ${from}: ${found.join()}`;
        const known = found.filter((id) => EVERYONES[lang].includes(id)).length;
        assert(found.slice(0, 7).every((id) => EVERYONES[lang].includes(id)), `the first seven are known ones: ${said}`);
        assert(new Set(found).size === 14, `none twice: ${said}`);
        assert(kept.nth === 14 && (who === 'weak' ? known >= (lang === 'en' ? 14 : 11) : known < 14), `${known} known; the weak one's go on, the others' open up: ${said}`);
        if (lang === 'es') assert(EVERYONES.es.indexOf(found[0]) < 5, `Spanish words first: ${said}`);
    }
});

test('flight today: the same all day whatever they fly, another the next, and one that no longer opens gives way', () => {
    const best = { 'twinkle-twinkle-little-star': well(DAY - 1) };
    const kept = todaysSong(null, DAY, given(best));
    assert(todaysSong(kept, DAY, given({ ...best, harder: well(DAY) })) === kept, 'all day');
    let last = kept;
    for (let day = DAY + 1; day < DAY + 9; day++) {
        const next = todaysSong(last, day, given(best));
        assert(next.id !== last.id, `another on day ${day}`);
        last = next;
    }
    const gone = todaysSong(kept, DAY, given(best, { songs: SONGS.filter((song) => song.id !== kept.id) }));
    assert(gone.id !== kept.id, 'signed out, or withheld');
    assert(JSON.stringify(todayFrom(JSON.parse(JSON.stringify(kept)))) === JSON.stringify(kept) && todayFrom({ day: 'x' }) === null && todayFrom(undefined) === null, 'read back, or none');
    assert(dayOf(new Date(2026, 11, 13, 0, 1)) === DAY && dayOf(new Date(2026, 11, 13, 23, 59)) === DAY, 'their own midnight');
});
