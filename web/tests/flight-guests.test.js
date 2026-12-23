// The rare guests (js/flight-world/wonders/rare-guests*.js; docs/fly-worlds-plan.md, "Moments"): their table, and the animals themselves, posed
// without a picture. What every moment must do (its odds, its hour, the same twice) is in flight-moments*.test.js.
import { BIRDS } from '/js/flight-world/life/birds.js';
import { PLACES } from '/js/flight-world/places.js';
import { hindClips, mistClips } from '/js/flight-world/wonders/rare-guests-grand.js';
import { foxClips, hareClips, stagClips } from '/js/flight-world/wonders/rare-guests-land.js';
import { MOMENTS as ALL } from '/js/flight-world/wonders/moments.js';
import { MOMENTS as GUESTS } from '/js/flight-world/wonders/rare-guests.js';
import { dolphinClips, fishClips, swanClips } from '/js/flight-world/wonders/rare-guests-water.js';
import { eagleClips, hummerClips, owlClips } from '/js/flight-world/wonders/rare-guests-wings.js';
import { WORLDS } from '/js/flight-world/worlds.js';
import { assert, test } from './harness.js';

const MOMENTS = Object.fromEntries(Object.keys(GUESTS).map((name) => [name, ALL[name]])); // with their chances (books/)

test('flight guests: each has a drawing, places that exist, and says what stands still for whoever asked for less motion', async () => {
    for (const [name, one] of Object.entries(MOMENTS)) {
        assert(typeof (await one.draw()) === 'function', `${name} has a drawing`);
        for (const place of one.places ?? []) assert(PLACES[place], `${name}: ${place} is a place`);
        assert('still' in one && (one.still === null || (one.still >= -one.lead && one.still <= one.lasts)), `${name}: at rest`);
        if (one.lasts !== Infinity) assert(one.lead + one.lasts <= 12, `${name} fits a short song`);
    }
});

test('flight guests: nothing people made in the worlds of river and hills, nothing green or on open water where it is winter', () => {
    for (const name of ['companion', 'skyful', 'paperboats', 'balloon', 'kite', 'dawnballoons']) assert(MOMENTS[name].built, `${name} is made by people`);
    for (const world of Object.keys(WORLDS)) if (WORLDS[world].wild) assert(Object.values(MOMENTS).some((one) => one.tier === 'often' && (!one.worlds || one.worlds.includes(world)) && !one.not?.includes(world) && !one.built), `${world} has a small surprise of its own`);
    for (const name of ['hummingbird', 'ladybug', 'dandelions', 'leap', 'paperboats']) assert(MOMENTS[name].not.includes('winter'), `${name} isn't out in the snow`);
});

test('flight guests: every animal is one body all through its movements, and every point of it is somewhere', () => {
    const all = { stag: stagClips, fox: foxClips, hare: hareClips, hind: hindClips, whale: mistClips, swan: swanClips, fish: fishClips, dolphin: dolphinClips, owl: owlClips, eagle: eagleClips, hummingbird: hummerClips };
    for (const [name, clips] of Object.entries(all)) {
        const first = clips()[0](0);
        clips().forEach((clip, k) => {
            for (let f = 0; f < 12; f++) {
                const shape = clip(f / 12);
                assert(shape.paint.length === first.paint.length && shape.index.length === first.index.length, `${name}, movement ${k}: the same points in the same order`);
                assert(shape.position.every((x) => Number.isFinite(x) && Math.abs(x) < 4), `${name}, movement ${k} at ${f}`);
                assert(shape.paint.every((x) => x >= 0 && x <= (name === 'whale' || name === 'hummingbird' ? 5 : 2)), `${name}: its paint`);
            }
        });
        // Its feet, wings and head move no more in one frame than an animal's do: nothing jumps as a movement comes round.
        const size = Math.max(...first.position.map(Math.abs));
        const [a, b] = [clips()[0](0.999).position, clips()[0](0).position];
        if (!['fish', 'dolphin'].includes(name)) assert(a.every((x, i) => Math.abs(x - b[i]) < size * 0.12), `${name} goes round without a jump`);
    }
    assert(BIRDS.goose.curl === undefined, 'the other birds are as they were');
});
