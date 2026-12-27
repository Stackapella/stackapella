// The song's own place on its flight's horizon (js/flight-world/scenery.js): it's flown toward, it goes without a jump, and nothing built is ever in a land that's to be land alone.
// Every place is checked against the songs' own files in server/tests/Unit/Sharing/FarPlacesTest.php.
import { FAR_PLACES, farPlace, landAlone, roomFor } from '/js/flight-world/far-places.js';
import { placedAt, thereAt } from '/js/flight-world/scenery.js';
import { assert, test } from './harness.js';

const places = Object.entries(FAR_PLACES);

test('scenery: a song has its own place or none', () => {
    assert(farPlace({ id: 'amazing-grace', genre: ['hymn'] }) && !farPlace({ id: 'twinkle-twinkle' }) && !farPlace({ id: 'constructor' }) && !farPlace(null), 'its own');
    assert(farPlace({ id: 'silent-night-uk' }) === farPlace({ id: 'silent-night' }), 'a UK version, its song\'s');
});

test('scenery: nothing built stands in a spiritual or a Jewish song, whatever its list says', () => {
    for (const genre of [['spiritual', 'gospel'], ['Jewish'], ['yiddish', 'lullaby']]) {
        assert(landAlone({ genre }), genre.join(', '));
        assert(farPlace({ id: 'amazing-grace', genre }) === null, `${genre.join(', ')}: no church`);
        assert(farPlace({ id: 'loch-lomond', genre }), `${genre.join(', ')}: hills are land`);
    }
    assert(!landAlone({ genre: ['hymn', 'gospel'] }) && !landAlone({}) && !landAlone(null), 'any other may');
});

test('scenery: a land with the Red Canyon in it has no place on its horizon, and any other may', () => {
    assert(!roomFor([{ kind: 'arch' }, { kind: 'canyon', red: true }]), 'the Red Canyon');
    assert(roomFor([]) && roomFor([{ kind: 'canyon' }, { kind: 'bridge' }]), 'any other land, an ordinary canyon too');
});

test('scenery: it only ever grows on the way, the last of it quickest', () => {
    for (const [song, place] of places) for (const aspect of [390 / 844, 1.6]) {
        const seen = [0, 0.25, 0.5, 0.75, 1, 1.4].map((k) => placedAt(place, aspect, k).high);
        assert(seen.every((high, i) => !i || high >= seen[i - 1]), `${song}: never smaller: ${seen}`);
        assert(seen[4] - seen[3] > seen[1] - seen[0] && seen[5] === seen[4], `${song}: as a place nears, and no nearer than there`);
        assert(seen[4] <= (aspect < 1 ? 0.36 : 0.4), `${song}: never over the whole sky`);
    }
});

test('scenery: what is built stands beside the rings, never behind them', () => {
    for (const [song, place] of places.filter(([, { built }]) => built)) for (const aspect of [390 / 844, 1.6]) {
        const { az } = placedAt(place, aspect, 1);
        assert(az >= (aspect < 1 ? 0.1 : 0.25), `${song}: ${az}`);
    }
});

test('scenery: there from before the first note, and gone by degrees before the lights and the morning', () => {
    assert(thereAt(-8, 48) === 1 && thereAt(30, 48) === 1 && thereAt(48 * 0.96, 48) === 0 && thereAt(60, 48) === 0, 'there, and gone');
    assert(thereAt(41.5, 48) > 0.1 && thereAt(41.5, 48) < 0.9, 'by degrees');
});

test('scenery: gone before something great has the sky, and back by degrees where there\'s time', () => {
    const at = (beat, ...away) => thereAt(beat, 100, away);
    const sun = { from: 40, to: 55 };
    assert(at(0, sun) === 1 && at(29, sun) === 1 && at(70, sun) === 1, 'there before it and after it');
    for (let beat = 39; beat <= 56; beat++) assert(at(beat, sun) === 0, `gone all the while: ${beat}`);
    for (let beat = 0; beat < 100; beat += 0.5) assert(Math.abs(at(beat + 0.5, sun) - at(beat, sun)) < 0.12, `never at once: ${beat}`);
    for (let beat = -8; beat < 23; beat++) assert(at(beat, { from: 10, to: 22 }) === 0, 'one that comes early finds it not yet there');
    for (let beat = 59; beat < 100; beat++) assert(at(beat, { from: 60, to: 85 }) === 0, 'and after a late one it stays away');
});
