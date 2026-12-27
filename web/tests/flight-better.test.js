// Getting better at a song in Fly the Song (js/flight-better.js): each flight's share in tune, kept here, and told only when it has really gone up.
import { besideBest, dropTune, keepTune, risen, TUNES } from '/js/flight-better.js';
import { heardMusic, toldOf } from '/js/flight-praise.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';
import { dice, flown, SINGERS } from './made-singers.js';

const flew = (tune, more = {}) => keepTune({ who: 'a', song: 'twinkle', speaker: false, tune, ...more });
/** Run with nothing kept, and what was there put back. */
function fresh(run) {
    const was = localStorage.getItem(TUNES);
    localStorage.removeItem(TUNES);
    try {
        return run();
    } finally {
        if (was === null) localStorage.removeItem(TUNES);
        else localStorage.setItem(TUNES, was);
    }
}

/** Flown one after another: what may be said of the last. */
const after = (...shares) => fresh(() => shares.map((share) => flew(share / 100)).at(-1));

test('flight better: "up from" when the last three flights are each over the three before and 8 points on the mean; before six, the most in tune yet', () => {
    const told = (...shares) => JSON.stringify(after(...shares));
    assert(told(40, 42, 44, 52, 54, 56) === '{"before":42,"yet":false}', `really better: from what, ${told(40, 42, 44, 52, 54, 56)}`);
    assert(after(40, 42, 44, 46, 48, 50).before === null, 'six points is not enough');
    assert(after(40, 42, 60, 58, 59, 61).before === null, 'as good as one of those before');
    assert(after(40, 42, 44, 52, 54).before === null && after(40, 42, 44, 52, 54).yet === false, 'five flights: too few for that, and hardly over the last');
    assert(after(58, 71).yet === false && after(58, 60, 66).yet && !after(58, 60, 64).yet && !after(70, 60, 66).yet, 'the most yet, clearly, from the third');
    assert(!after(40, 40, 40, 40, 40, 80).yet && after(40, 40, 40, 40, 40, 80).before === null, 'one good flight of six says nothing');
});

test('flight better: headphones with headphones and a speaker with a speaker, and each part its own', () => fresh(() => {
    for (const share of [0.4, 0.42, 0.44, 0.52, 0.54]) flew(share);
    for (const other of [{ speaker: true }, { song: 'twinkle/alto' }]) assert(flew(0.9, other).before === null && !flew(0.9, other).yet, JSON.stringify(other));
    assert(flew(null).before === null, 'one not known is not kept');
    assert(flew(0.56).before === 42, 'theirs are still there');
}));

test('flight better: a made-up singer who gets no better is next to never told so, and one who does is soon', async () => {
    const course = { ...courseFrom(await (await fetch('/templates/twinkle-twinkle-little-star.json')).json(), {}), open: 1.8 };
    const share = (singer, seed) => Math.round(100 * flown(course, singer, seed).tune);
    const roll = dice(5);
    const any = (list) => list[Math.floor(roll() * list.length)];
    const FLIGHTS = 14;
    for (const who of ['middling', 'beginner', 'flat']) {
        const shares = Array.from({ length: 16 }, (_, i) => share(SINGERS[who], i + 1));
        let [up, all] = [0, 0];
        for (let i = 0; i < 1000; i++) {
            const line = [];
            for (let n = 0; n < FLIGHTS; n++, all++) {
                line.push(any(shares));
                if (risen(line.slice(-8)).before !== null) up++;
            }
        }
        assert(up / all < 0.04, `${who}, no better: told so in ${((100 * up) / all).toFixed(1)}% of flights`);
    }
    const toward = (much) => ({ late: 0.1 - 0.06 * much, slide: 0.08 - 0.03 * much, bias: -0.3 + 0.3 * much, wander: 0.75 - 0.57 * much, jitter: 0.12 - 0.06 * much, vibrato: 0.3 * much });
    const learning = Array.from({ length: 10 }, (_, n) => Array.from({ length: 4 }, (_, i) => share(toward(Math.min(1, n / 7)), 100 + i))); // from middling to good in eight flights
    let soon = 0;
    for (let i = 0; i < 200; i++) {
        const line = [];
        if (learning.some((shares) => (line.push(any(shares)), risen(line.slice(-8)).before !== null))) soon++;
    }
    assert(soon / 200 > 0.85, `getting better: told by the tenth flight in ${soon} of 200`);
});

const line = (more = {}) => flew(0.5, more) && flew(0.51, more) && flew(0.6, more); // the third is their most yet

test('flight better: nobody is shown another\'s numbers, and one deleted is gone', () => fresh(() => {
    flew(0.5);
    flew(0.5);
    assert(!flew(0.9, { who: 'b' }).yet, 'another account on this device');
    assert(!flew(0.95).yet && !flew(0.99, { who: null }).yet, 'the first one again finds none, nor does a guest');
    localStorage.removeItem(TUNES);
    assert(line().yet, 'a third flight, their most');
    dropTune({ who: 'a', song: 'twinkle', speaker: false, tune: 0.6 });
    assert(flew(0.58).yet, 'against the ones before it');
    dropTune({ who: 'a', song: 'twinkle', speaker: false, tune: 0.4 });
    assert(!flew(0.6).yet, 'only the newest is ever taken out');
    assert(TUNES.startsWith('stackapella.'), 'and "Delete everything on this device" takes every key that begins so');
    for (let i = 0; i < 70; i++) flew(0.5, { song: `song ${i}` });
    for (let i = 0; i < 12; i++) flew(0.5, { song: 'song 69' });
    const { songs } = JSON.parse(localStorage.getItem(TUNES));
    assert(Object.keys(songs).length === 60 && songs['song 69'].headphones.length === 8, 'it never grows without end');
    localStorage.setItem(TUNES, '{"who":"a","songs":{"twinkle":{"headphones":"x"}}}');
    assert(line().yet, 'what cannot be read is as nothing');
}));

test('flight better: told beside the share in tune, and never without it', () => {
    const flight = { stars: 18, rings: 24, tune: 0.71, tuneWas: { before: 58, yet: false }, longest: 2 };
    assert(toldOf(flight).before === 58 && toldOf({ ...flight, tuneWas: null }).before === null, 'both numbers, or one');
    assert(toldOf({ ...flight, tune: 0.45, tuneWas: { before: 30, yet: false } }).before === null, 'a low one is not told, nor what it was');
    const yet = { ...flight, tuneWas: { before: null, yet: true } };
    assert(toldOf(yet).yet && !toldOf({ ...yet, tune: 0.45 }).yet && !toldOf(heardMusic(yet)).yet, 'their most yet, the same');
    assert(toldOf(heardMusic(flight)).before === null, 'nor one the music was heard in');
});

test('flight better: an old best is met without what rings sung right on add, and it never goes down', () => {
    const flown = { stars: 20, rings: 24, plain: 4000, score: 4600 };
    const old = { stars: 20, points: 4000, last: 4000 }; // kept before they added to it
    const met = besideBest(flown, old);
    assert(!met.newBest && !met.better && met.best.points === 4000 && met.best.last === 4600, `the same flight is no new best: ${JSON.stringify(met)}`);
    assert(!besideBest({ ...flown, plain: 3000, score: 4500 }, old).newBest, 'nor is one with fewer rings and more of them right on');
    const beaten = besideBest({ ...flown, plain: 4100, score: 4200 }, old);
    assert(beaten.newBest && beaten.better && beaten.best.points === 4200, 'really beaten, the new one has all it was given');
    assert(!besideBest(flown, { ...beaten.best, points: 4700 }).newBest && besideBest(flown, beaten.best).newBest && besideBest(flown, beaten.best).better, 'and from then on like is met with like');
    assert(!besideBest(flown).newBest && besideBest(flown).best.points === 4600, 'a first flight has nothing to beat, and is kept');
    assert(!besideBest(flown, { stars: 28, points: 9000 }).newBest && besideBest(flown, { stars: 28, points: 9000 }).best.points === 4600, 'one from when the song had more rings gives way');
    assert(!besideBest({ stars: 0, rings: 24, plain: 0, score: 0 }, { stars: 0, points: -1 }).newBest, 'and no rings are never a new best');
});

test('flight better: a round once through and all of it are never told as better or worse than each other', () => {
    const once = { stars: 16, rings: 18, plain: 3200, score: 3600 };
    const { best } = besideBest(once);
    assert(best.of === 18 && best.lastOf === 18, JSON.stringify(best));
    const poor = besideBest({ stars: 12, rings: 54, plain: 5000, score: 5200 }, best);
    assert(!poor.newBest && !poor.better && poor.best.stars === 16 && poor.best.of === 18 && poor.best.lastOf === 54, `three stars stand: ${JSON.stringify(poor)}`);
    const good = besideBest({ stars: 40, rings: 54, plain: 9000, score: 9400 }, poor.best);
    assert(!good.newBest && good.better && good.best.of === 54 && good.best.stars === 40, `flown well, the whole of it is kept: ${JSON.stringify(good)}`);
    assert(!besideBest(once, good.best).newBest && !besideBest(once, good.best).better, 'and back again');
    assert(besideBest({ ...once, stars: 17, plain: 3500, score: 3900 }, best).newBest, 'the same length is met as ever');
});
