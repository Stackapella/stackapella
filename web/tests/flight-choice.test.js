// Which country a flight crosses (js/flight-choice.js; docs/fly-worlds-plan.md, "Never the same twice running"): never like the last ones, lovely
// at first, with a rare moment as often as its odds say and a first one before long; and what's kept of it stays small.
import { chanceOf, chooseLand, flownNow, landAsked, lookOf, NEW, recordFrom } from '/js/flight-choice.js';
import { picked } from '/js/flight-world/books.js';
import { drawOf, happens, momentsFor, MOMENTS, ODDS } from '/js/flight-world/wonders/moments.js';
import { dice, seedOf, worldFor } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const template = fetch('/templates/amazing-grace.json').then((r) => r.json());
const rolls = (seed) => { const roll = dice(seed); return () => Math.floor(roll() * 2 ** 32); };
const world = 'valley';

/** `n` flights one after another on one device. */
function fly(course, n, seed, record = NEW) {
    const roll = rolls(seed);
    const flights = [];
    for (let i = 0; i < n; i++) {
        const flight = chooseLand(course, record, { roll });
        flights.push(flight);
        record = flownNow(record, course, flight);
    }
    return { flights, record };
}

test('flight choice: two flights running have another first picture, another skyline and another surprise', async () => {
    const course = courseFrom(await template);
    let [pairs, opening, skyline, weather, again, near] = [0, 0, 0, 0, 0, 0];
    for (let device = 1; device <= 12; device++) {
        const { flights } = fly(course, 20, device);
        assert(new Set(flights).size === 20, 'twenty numbers');
        const looks = flights.map((flight) => ({ ...lookOf(world, course, flight), moments: momentsFor(world, course, flight).filter(({ tier }) => tier !== 'often').map(({ name }) => name) }));
        looks.slice(1).forEach((look, i) => {
            pairs += 1;
            opening += look.opening === looks[i].opening ? 1 : 0;
            skyline += look.skyline === looks[i].skyline ? 1 : 0;
            weather += look.weather === looks[i].weather ? 1 : 0;
            again += look.moments.some((name) => looks[i].moments.includes(name)) ? 1 : 0;
            near += Object.keys(look).filter((key) => key !== 'moments' && look[key] === looks[i][key]).length;
        });
    }
    const told = `of ${pairs} pairs: the same opening ${opening}, skyline ${skyline}, weather ${weather}, rare moment ${again}; ${(near / pairs).toFixed(1)} of 12 alike`;
    assert(opening / pairs < 0.03 && skyline / pairs < 0.03 && weather / pairs < 0.06 && again === 0 && near / pairs < 4, told);
});

test('flight choice: choosing keeps the odds as they are', async () => {
    const course = courseFrom(await template);
    const usual = { ...NEW, flown: 50, met: 1, seen: Object.keys(MOMENTS).slice(0, 12).map(seedOf) }; // some met already: it's which one that changes, never how often
    let [rare, legend, gift] = [0, 0, 0];
    const roll = rolls(5);
    const n = 1500;
    for (let i = 0; i < n; i++) {
        const { tier } = drawOf(chooseLand(course, usual, { roll }));
        rare += tier === 'rare' ? 1 : 0;
        legend += tier === 'legend' ? 1 : 0;
        gift += tier === 'gift' ? 1 : 0;
    }
    assert(Math.abs(gift / n - ODDS.gift) < 0.017, `the northern lights ${gift} of ${n}`);
    assert(Math.abs(rare / n - ODDS.rare) < 0.02, `rare ${rare} of ${n}`);
    assert(Math.abs(legend / n - ODDS.legend) < 0.008, `legend ${legend} of ${n}`);
});

test('flight choice: nobody meets the same rare moment again till they have met most of those their song can have', async () => {
    const course = courseFrom(await template);
    const special = (flight) => momentsFor(world, course, flight).filter(({ tier }) => tier === 'rare').map(({ name }) => name);
    const can = new Set(Array.from({ length: 6000 }, (_, i) => special(Math.imul(i + 1, 2654435761) >>> 0)).flat());
    const met = [];
    for (const flight of fly(course, 170, 77).flights) for (const name of special(flight)) {
        const last = met.lastIndexOf(name);
        assert(last < 0 || new Set(met.slice(last)).size >= can.size * 0.6, `${name} again after ${met.slice(last).join(', ')}, of ${can.size}`);
        met.push(name);
    }
    assert(met.length > 8, `${met.length} met`);
});

test('flight choice: a song\'s small surprise is hardly ever the one last seen in it, whatever was flown between', async () => {
    const [row, grace] = (await Promise.all(['/templates/michael-row.json', '/templates/amazing-grace.json'].map((at) => fetch(at).then((r) => r.json())))).map((song) => courseFrom(song));
    const small = (course, flight) => momentsFor(worldFor(course.song), course, flight).filter(({ tier }) => tier === 'often').map(({ name }) => name);
    let [again, pairs] = [0, 0];
    for (let device = 1; device <= 60; device++) {
        const roll = rolls(device);
        let record = NEW;
        let last = null;
        for (let i = 0; i < 3; i++) {
            const flight = chooseLand(row, record, { roll });
            const its = small(row, flight);
            if (last && its.length) { pairs += 1; again += its.some((name) => last.includes(name)) ? 1 : 0; }
            if (its.length) last = its;
            record = flownNow(record, row, flight);
            record = flownNow(record, grace, chooseLand(grace, record, { roll }));
        }
        assert(record.small.length <= 2 && record.small.flat().every(Number.isInteger), JSON.stringify(record.small));
    }
    assert(pairs > 30 && again / pairs < 0.1, `the same one again in ${again} of ${pairs}`);
});

test('flight choice: a land\'s own wonder is one to hope for: about every other flight, and not three running', async () => {
    for (const song of ['/templates/twinkle-twinkle-little-star.json', '/tests/templates/silent-night.json']) {
        const course = courseFrom(await fetch(song).then((r) => r.json()));
        const land = worldFor(course.song);
        const n = 40 * 10;
        const came = {};
        const thrice = {};
        for (let device = 1; device <= 40; device++) {
            const nights = fly(course, 10, device * 7).flights.map((flight) => happens(land, course, flight).own.map(({ name }) => name));
            nights.forEach((own, i) => own.forEach((name) => {
                came[name] = (came[name] ?? 0) + 1;
                if (nights[i - 1]?.includes(name) && nights[i - 2]?.includes(name)) thrice[name] = (thrice[name] ?? 0) + 1;
            }));
        }
        assert(Object.keys(came).length, `${land} has one`);
        for (const [name, times] of Object.entries(came)) assert(times / n > 0.35 && times / n < 0.6 && (thrice[name] ?? 0) / n < 0.02, `${name}: ${times} of ${n}, ${thrice[name] ?? 0} of them the third running`);
    }
});

test('flight choice: until a singer has met a rare moment the chance rises gently, and then it is what it is', () => {
    const chances = Array.from({ length: 16 }, (_, dry) => chanceOf({ dry, met: 0 }));
    assert(chances[0] === chances[2] && Math.abs(chances[0] - ODDS.rare - ODDS.legend) < 1e-9, 'it starts where it always is');
    chances.slice(1).forEach((chance, i) => assert(chance >= chances[i] && chance - chances[i] < 0.04, `gently: ${chances[i]} to ${chance}`));
    let none = 1;
    const by = chances.map((chance) => (none *= 1 - chance));
    assert(by[14] < 0.05, `after fifteen flights ${(by[14] * 100).toFixed(1)}% have met none`);
    assert(by[4] > 0.4, `and it isn't handed out: after five, ${(by[4] * 100).toFixed(0)}% are still waiting`);
    assert(chanceOf({ dry: 40, met: 1 }) === chances[0], 'once met, the usual');
});

test('flight choice: a new singer\'s first flights are in fair weather, each with something in it, and no legend is spent on them', async () => {
    const course = courseFrom(await template);
    let plain = 0;
    for (let device = 1; device <= 40; device++) {
        const { flights } = fly(course, 3, device * 31);
        for (const flight of flights) {
            assert(drawOf(flight).tier !== 'legend', `${flight}`);
            if (['misty', 'shower'].includes(lookOf(world, course, flight).weather)) plain += 1;
        }
    }
    assert(plain <= 6, `${plain} of 120 in mist or rain`);
    assert(chooseLand(course, NEW, { first: true }) === picked(26), 'the first Amazing Grace is the one picked by eye');
    assert(chooseLand(course, flownNow(NEW, course, picked(26)), { first: true }) !== picked(26), 'and never twice');
});

test('flight choice: what is kept is a handful of numbers, and anything else is read as nothing', async () => {
    const course = courseFrom(await template);
    const { record } = fly(course, 30, 9);
    assert(record.last.length === 7 && record.flown === 30, `${record.last.length} of ${record.flown}`);
    assert(record.last.flat().every(Number.isInteger) && JSON.stringify(record).length < 560, JSON.stringify(record));
    assert(JSON.stringify(recordFrom(JSON.parse(JSON.stringify(record)))) === JSON.stringify(record), 'read back as it was');
    for (const odd of [null, 3, 'x', {}, { last: 'no' }, { last: [[1], ['a', 2], null], flown: -2, dry: 'x' }]) assert(JSON.stringify(recordFrom(odd)) === JSON.stringify(NEW), JSON.stringify(odd));
});

test('flight choice: an address asks for a land, and staff for a moment, on a flight that truly has it', async () => {
    const course = courseFrom(await template);
    const staff = { staff: true };
    assert(landAsked('?land=12', course) === 12 && landAsked('?land=0', course) === 0, 'the one asked for');
    for (const none of ['', '?land=x', '?land=-3', '?song=amazing-grace']) assert(landAsked(none, course) === null, none);
    const name = Object.keys(MOMENTS).find((one) => (MOMENTS[one].worlds ?? [world]).includes(world));
    const flight = landAsked(`?moment=${name}`, course, staff);
    assert(momentsFor(worldFor(course.song), course, flight).some((one) => one.name === name), `${name} on ${flight}`);
    assert(landAsked(`?moment=${name}`, course, { ...staff, after: flight }) > flight, 'the next one, flying again');
    assert(landAsked(`?moment=${name}`, course) === null, 'only for staff');
    assert(landAsked('?moment=nothing&land=5', course, staff) === 5, 'an unknown one changes nothing');
});
