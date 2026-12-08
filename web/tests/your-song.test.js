// Your first song's parts, kept (js/your-song.js; docs/first-song-plan.md): one ordinary song made by the first part, a part
// sung again replaced, a made part never over a sung one, and the key fixed but for Move it up. In the tests' own database.
import * as db from '/js/db.js';
import { partBody, partFromServer, projectBody, projectFromServer } from '/js/sync.js';
import { projects } from '/js/stores/projects.js';
import { keepPart, LINE_SECONDS, lineOf, yourSong, yourTakes } from '/js/your-song.js';
import { assert, test } from './harness.js';

const RATE = 8000;
const take = (level = 0.25, seconds = LINE_SECONDS) => ({ samples: new Float32Array(Math.round(seconds * RATE)).fill(level), sampleRate: RATE });
const songs = async () => (await db.all('projects')).length;

/** Runs `body` on an empty database of the tests' own, with the app's list of songs put back after. */
async function alone(body) {
    const name = 'stackapella-your-song';
    const before = { list: [...projects.list], all: [...projects.all], loaded: projects.loaded };
    await new Promise((resolve, reject) => Object.assign(indexedDB.deleteDatabase(name), { onsuccess: resolve, onerror: reject }));
    db.useDatabase(name);
    try {
        await body();
    } finally {
        db.useDatabase('stackapella');
        Object.assign(projects, before);
    }
}

test('your song: nothing before the first part, then one song, a part a day, to all four', () => alone(async () => {
    assert((await yourSong()) === null, 'before the first part');
    let now = await keepPart('held', take(), { home: 55, made: true });
    assert(now.home === 55 && now.sung.join() === 'held' && now.next === 'tune', JSON.stringify(now));
    for (const part of ['tune', 'low', 'high']) now = await keepPart(part, take());
    assert(now.sung.join() === 'held,tune,low,high' && now.next === null, JSON.stringify(now));
    assert((await songs()) === 1, 'more than one song');
    assert((await yourTakes()).map((t) => t.part).join() === 'held,tune,low,high', 'the takes, in order');
}));

test('your song: no held note yet, so it is still the next part', () => alone(async () => {
    const now = await keepPart('tune', take(), { home: 60 });
    assert(now.sung.join() === 'tune' && now.next === 'held', JSON.stringify(now));
}));

test('your song: a made part never replaces a sung one; sung again, the new take is kept and the old one stays', () => alone(async () => {
    await keepPart('held', take(0.1), { home: 55, made: true });
    await keepPart('held', take(0.2), { home: 55 });
    assert((await keepPart('held', take(0.3), { home: 55, made: true })) === null, 'made over sung');
    assert(Math.abs((await yourTakes())[0].samples[100] - 0.2) < 0.01, 'the sung take');
    const part = (await db.all('parts'))[0];
    assert((await db.all('parts')).length === 1 && part.keptTakes.length === 1, 'one part, its earlier take kept');
}));

test('your song: the key is fixed once a part is kept, but for Move it up', () => alone(async () => {
    const { song } = await keepPart('held', take(), { home: 50 });
    assert((await keepPart('held', take(), { home: 52 })) === null && (await yourSong()).home === 50, 'another key, unasked');
    assert((await keepPart('tune', take(), { home: 52, move: true })) === null, 'another key with another part');
    const up = await keepPart('held', take(), { home: 52, move: true });
    assert(up.home === 52 && up.song === song && up.sung.join() === 'held', 'moved up, the same song');
    const made = await keepPart('held', take(), { home: 53, made: true, move: true });
    assert(made.home === 53 && made.song === song, 'moved up with a made part, over the sung one');
    // With the tune sung too, moving starts a new song: what was sung in the old key stays theirs.
    await keepPart('tune', take());
    const again = await keepPart('held', take(), { home: 54, move: true });
    assert(again.home === 54 && again.song !== song && again.sung.join() === 'held', JSON.stringify(again));
    assert((await db.allBy('parts', 'projectId', song)).length === 2, 'the old takes, kept');
}));

test('your song: two parts kept at once make one song, and one that fails stops nothing', () => alone(async () => {
    const bad = keepPart('drums', take(), { home: 55 }).then(() => null, (error) => error);
    await Promise.all([keepPart('held', take(), { home: 55 }), keepPart('tune', take(), { home: 55 })]);
    assert((await bad) instanceof Error, 'a part that is not one');
    assert((await songs()) === 1 && (await yourSong()).sung.length === 2, 'one song, both parts');
}));

test('your song: deleted, it is as if it never was', () => alone(async () => {
    const { song } = await keepPart('held', take(), { home: 55 });
    await db.remove('projects', song);
    assert((await yourSong()) === null, 'the song is gone');
}));

test('your song: its mark and key go to the account and come back', () => alone(async () => {
    const { song } = await keepPart('held', take(), { home: 57 });
    const sent = projectBody(await db.get('projects', song), 'change');
    assert(sent.settings.fromLesson === 'first-song' && sent.settings.yourSong.home === 57, JSON.stringify(sent.settings));
    const back = projectFromServer({ ...sent, id: song });
    assert(back.fromLesson === 'first-song' && back.yourSong.home === 57, JSON.stringify(back));
}));

test('your song: sung on one device, it is sung over and heard on another', () => alone(async () => {
    const { song } = await keepPart('held', take(0.1), { home: 57, made: true });
    await keepPart('tune', take(0.2));
    // What the account keeps, then what a pull writes on a device with nothing of it (js/sync.js).
    const project = projectBody(await db.get('projects', song), 'change');
    const sent = await Promise.all((await db.allBy('parts', 'projectId', song)).map(async (part) => ({ body: { ...partBody(part, 'change'), id: part.id }, samples: await db.getAudio(part.id), frames: part.frames })));
    for (const p of sent) await db.remove('parts', p.body.id);
    await db.remove('projects', song);
    assert((await yourSong()) === null, 'an empty device');
    await db.put('projects', projectFromServer({ ...project, id: song }));
    for (const { body, samples, frames } of sent) {
        await db.putAudio(body.id, samples);
        await db.put('parts', partFromServer(body, { id: 'take', sampleRate: RATE, frames, offsetFrames: 0 }));
    }
    const there = await yourSong();
    assert(there.home === 57 && there.sung.join() === 'held,tune' && there.next === 'low' && there.at > 0, JSON.stringify(there));
    const takes = await yourTakes();
    assert(takes.map((x) => `${x.part} ${x.sampleRate} ${x.samples[100].toFixed(1)}`).join() === `held ${RATE} 0.1,tune ${RATE} 0.2`, 'the takes, theirs');
}));

test('your song: the line is cut from a take that heard it first, nine seconds from its own beat 0', () => {
    const turn = 13; // the part lessons' turn starts here
    const samples = new Float32Array(20 * RATE);
    samples.fill(0.5, Math.round(turn * 0.75 * RATE));
    const line = lineOf({ samples, sampleRate: RATE }, turn);
    assert(LINE_SECONDS === 9 && line.samples.length === 9 * RATE, `${line.samples.length}`);
    assert(line.samples[0] === 0 && Math.abs(line.samples[RATE] - 0.5) < 1e-6, 'from the turn, faded in');
    const short = lineOf(take(0.5, 3));
    assert(short.samples.length === 9 * RATE && short.samples[5 * RATE] === 0, 'silence past a short take');
});
