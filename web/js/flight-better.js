// Getting better at a song in Fly the Song (docs/decisions.md, 2026-12-27): how much of each flight was sung in tune, kept on this device alone, so the end card can
// say it when it has really gone up, with both numbers. Never sent. Like is compared with like: the same song and part, headphones with headphones, a speaker with a speaker.
//
// They're the numbers of who's here: another account, or none, finds none and starts its own, and signing out takes them away (stores/account.js).

import { starsFor } from './flight-star.js';
import { BY_KEY } from './flight-key.js';
import { RULES } from './kite-game.js';
import { local } from './storage.js';

export const TUNES = 'stackapella.flight.tunes'; // { who, songs: { [song or song/part]: { headphones: [58, 71], speaker: [] } } }, whole percents, the newest last
const MOST = 8; // flights of a song
const SONGS = 60; // the ones flown last
const [EACH, RISE] = [3, 8]; // flights beside as many before them, and the points between their means: one flight beside another is mostly chance, some 7 to 10 points of it
const YET = 5; // points over every flight before, while there are too few for that

const wayOf = (speaker) => (speaker ? 'speaker' : 'headphones');

function kept(who) {
    try {
        const all = JSON.parse(local.get(TUNES) ?? 'null');
        if (all?.who === who && all.songs && typeof all.songs === 'object') return all.songs;
    } catch (error) {
        console.info('How in tune the last flights were could not be read', error?.message ?? error);
    }
    return {};
}
const sharesIn = (songs, song, way) => (Array.isArray(songs[song]?.[way]) ? songs[song][way].filter(Number.isFinite) : []);

function keep(who, songs, song, way, shares) {
    const { [song]: had = {}, ...rest } = songs;
    const all = [...Object.entries(rest), [song, { ...had, [way]: shares }]].slice(-SONGS); // the song just flown goes last
    local.set(TUNES, JSON.stringify({ who, songs: Object.fromEntries(all) }));
}

/**
 * A flight (`done`, as kite-game.js's `result` has it) beside the best kept of its song (`had`: `{ stars, of, points, by, last, lastBy, lastOf }`, or nothing): `{ best, newBest, better }`: what to keep, whether it's
 * the new best, and whether it's better than the last one. `by` and `lastBy` are the rules a score was given by: one from before rings sung right on added to it (3) is met without
 * them, like with like, so nobody beats an old best by a count it never had, and it stands as it was until it's really beaten. A flight whose key came to the singer (`done.moved`, flight-key.js) and one
 * that kept its key are never told as better or worse than each other either: the one with more rings is kept, and nothing's said. `of` and `lastOf` are the rings there were: a round flown once
 * through and all of it (flight-round.js) are never told as better or worse than each other, and the newer length is the one kept, once it has as many stars, or two.
 */
export function besideBest(done, had = null) {
    const over = (points, by) => ((by ?? 1) < 3 ? done.plain : done.score) > points;
    const other = (rings) => rings !== undefined && rings !== done.rings; // one kept before this was counted is met as it always was
    const before = had?.points === undefined || had.stars > done.rings || other(had.of) ? null : had; // one from when the song had more rings can't be beaten
    const stands = other(had?.of) && starsFor(done) < Math.min(2, starsFor({ stars: had.stars, rings: had.of }));
    const unlike = (by) => (by === BY_KEY) !== !!done.moved;
    const beaten = !stands && (!before || (unlike(before.by) ? done.stars > before.stars : over(before.points, before.by)));
    const by = done.moved ? BY_KEY : RULES;
    return {
        best: { ...(beaten ? { stars: done.stars, of: done.rings, points: done.score, by } : had), last: done.score, lastBy: by, lastOf: done.rings },
        newBest: !!before && beaten && !unlike(before.by) && done.stars > 0, // said of rings caught, never of none, and only over an earlier flight: a first one has nothing to beat
        better: had?.last !== undefined && !other(had.lastOf) && !unlike(had.lastBy) && done.stars > 0 && over(had.last, had.lastBy),
    };
}

const mean = (list) => list.reduce((sum, share) => sum + share, 0) / list.length;
/**
 * What's true to say of the newest of `shares`: `before`, the mean of the three flights before the last three, when all of those are over all of these and by 8 points on the mean, so that a singer
 * who sings no better is next to never told so (flight-better.test.js); `yet`, whether it's clearly the most in tune so far, from the third flight till there are six.
 */
export function risen(shares) {
    const [late, early] = [shares.slice(-EACH), shares.slice(-2 * EACH, -EACH)];
    if (early.length === EACH) return { before: Math.min(...late) > Math.max(...early) && mean(late) - mean(early) >= RISE ? Math.round(mean(early)) : null, yet: false };
    return { before: null, yet: shares.length >= EACH && shares.at(-1) >= Math.max(...shares.slice(0, -1)) + YET };
}

/** A flight's share kept (`tune`, 0 to 1; null when it isn't known, and nothing is). Answers what may be said of it (`risen`). */
export function keepTune({ who, song, speaker, tune }) {
    if (tune === null) return { before: null, yet: false };
    const [songs, way, now] = [kept(who), wayOf(speaker), Math.round(tune * 100)];
    const shares = [...sharesIn(songs, song, way), now].slice(-MOST);
    keep(who, songs, song, way, shares);
    return risen(shares);
}

/** That flight's share taken out again, if it's still the newest: it was deleted, or its mic heard the music too. */
export function dropTune({ who, song, speaker, tune }) {
    if (tune === null) return;
    const [songs, way] = [kept(who), wayOf(speaker)];
    const shares = sharesIn(songs, song, way);
    if (shares.at(-1) === Math.round(tune * 100)) keep(who, songs, song, way, shares.slice(0, -1));
}
