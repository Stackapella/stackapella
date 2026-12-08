// Every choir's default mix (the coordinator, 2026-11-22: "vary the balance ... between your voice dupes"): each part a
// little louder or softer, seeded by the song so it's the same every play, within ±1.5 dB; a small stereo spread (S a
// little left, A right, T left of centre, B right of it); the tune never quieter than another part; a level Plus set wins.
import { engine, unlock } from '/js/audio.js';
import { choirMix, choirPlaying, mixChoirShaped, mixPlaying, playChoir, renderChoir, seededUnit, stopChoir } from '/js/own-choir-player.js';
import { loudness } from '/js/polish.js';
import { recordingFits } from '/js/own-choir.js';
import { signedInShown, stepShown, takeBegun } from '/js/choir-steps.js';
import { dayOf } from '/js/course.js';
import { local } from '/js/storage.js';
import { assert, test } from './harness.js';

const voices = (seed) => ['soprano', 'alto', 'tenor', 'bass'].map((partKey) => ({ partKey, seed }));

test('choir mix: seeded, within 1.5 dB, the same each time', () => {
    const a = choirMix(voices('Rq5Sn1'), null, { tune: 'soprano' });
    const b = choirMix(voices('Rq5Sn1'), null, { tune: 'soprano' });
    assert(JSON.stringify(a) === JSON.stringify(b), 'the same song mixes the same');
    for (const { db } of Object.values(a)) assert(Math.abs(db) <= 1.5, `a level past 1.5 dB: ${db}`);
    const c = choirMix(voices('Other1'), null, { tune: 'soprano' });
    assert(JSON.stringify(a) !== JSON.stringify(c), 'another song varies differently');
    assert(seededUnit('x') >= -1 && seededUnit('x') <= 1);
});

test('choir mix: the spread, the tune clear and nearer the middle', () => {
    const mix = choirMix(voices('Rq5Sn1'), null, { tune: 'alto' });
    assert(mix.soprano.pan < 0 && mix.tenor.pan < 0 && mix.bass.pan > 0 && mix.alto.pan > 0, JSON.stringify(mix));
    assert(Math.abs(mix.tenor.pan) < Math.abs(mix.soprano.pan), 'the tenor nearer the middle than the soprano');
    assert(mix.alto.pan === 0.15, `the tune halfway to the middle: ${mix.alto.pan}`);
    for (const key of ['soprano', 'tenor', 'bass']) assert(mix.alto.db >= mix[key].db, `${key} louder than the tune`);
});

test("choir mix: a level set is from the part's own; the lead take sits where the tune does", () => {
    const sound = { balance: [{ partKey: 'bass', db: -4 }, { partKey: 'alto', db: 0 }] };
    const mix = choirMix([...voices('Rq5Sn1'), { partKey: 'lead-take', seed: 'Rq5Sn1' }], sound, { tune: 'soprano' });
    const plain = choirMix(voices('Rq5Sn1'), null, { tune: 'soprano' });
    assert(Math.abs(mix.bass.db - (plain.bass.db - 4)) < 1e-9, 'Plus set the bass 4 dB under where it sits');
    assert(mix.alto.db === plain.alto.db, 'a part left alone stays where it sits');
    assert(mix['lead-take'].pan === mix.soprano.pan && mix['lead-take'].db === mix.soprano.db, 'the lead is the tune');
});

// Four held notes as the parts, 3 s: enough for the loudness measure's gates.
const RATE = 48000;
const sung = (extra = []) => [...['soprano', 'alto', 'tenor', 'bass'].map((partKey, i) => ({ partKey, hz: [440, 330, 262, 131][i] })), ...extra]
    .map(({ partKey, hz }) => ({ partKey, seed: 'Rq5Sn1', sampleRate: RATE, offsetSeconds: 0, samples: Float32Array.from({ length: RATE * 3 }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / RATE)) }));
const every = (db) => ['soprano', 'alto', 'tenor', 'bass'].map((partKey) => ({ partKey, db }));
const lufs = async (voices, sound) => loudness((await renderChoir(voices, sound, { tune: 'soprano' })).channels, RATE);
const peakOf = async (voices, sound) => Math.max(...(await renderChoir(voices, sound, { tune: 'soprano' })).channels.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));

test('choir mix: every part turned down is softer, the usual mix stays as it was, and nothing clips', async () => {
    const voices = sung();
    const usual = await lufs(voices, { room: 'small', balance: every(0) });
    assert(Math.abs(usual + 14) < 0.3, `the usual mix at -14 LUFS, as before: ${usual}`);
    const same = (await renderChoir(voices, { room: 'small', balance: [] }, { tune: 'soprano' })).channels;
    const zero = (await renderChoir(voices, { room: 'small', balance: every(0) }, { tune: 'soprano' })).channels;
    assert(same[0].every((v, i) => v === zero[0][i]), 'no balance and every part at 0 are one sound');
    for (const down of [-3, -6, -12]) {
        const level = await lufs(voices, { room: 'small', balance: every(down) });
        assert(Math.abs(level - (usual + down)) < 0.4, `every part ${down} dB: ${level} from ${usual}`);
    }
    const up = await lufs(voices, { room: 'small', balance: every(6) });
    assert(up > usual + 2 && up < -9, `every part up is louder, within reason: ${up}`);
    for (const db of [0, 6, -6]) assert((await peakOf(voices, { room: 'small', balance: every(db) })) <= 10 ** (-1 / 20) + 1e-4, `nothing over -1 dBFS at ${db}`);
});

test('choir mix: one part turned down leaves the others alone, in every room', async () => {
    const voices = sung();
    for (const room of ['dry', 'small', 'chapel']) {
        const usual = await lufs(voices, { room, balance: every(0) });
        const less = await lufs(voices, { room, balance: [{ partKey: 'soprano', db: -12 }] });
        assert(less < usual - 0.5, `${room}: ${less} from ${usual}`);
        const step = await lufs(voices, { room, balance: every(-1) });
        assert(step < usual && step > usual - 2.5, `${room}: one step down is one step softer, never a jump: ${step} from ${usual}`);
    }
});

test('choir mix: the download is as it plays', async () => {
    const voices = sung();
    const bytes = async (db) => new Int16Array((await (await mixChoirShaped(voices, { room: 'small', balance: every(db) }, { tune: 'soprano' })).arrayBuffer()).slice(44, 44 + RATE * 4));
    const rms = (list) => Math.sqrt(list.reduce((sum, v) => sum + v * v, 0) / list.length);
    const [usual, soft] = [rms(await bytes(0)), rms(await bytes(-6))];
    assert(Math.abs(20 * Math.log10(soft / usual) + 6) < 0.5, `6 dB down in the file: ${20 * Math.log10(soft / usual)}`);
});

test('their own recording is offered only where it is in the key of the choir', () => {
    const clip = { url: 'https://example.com/a.m4a', templateId: 'amazing-grace', clipTranspose: 0 };
    const voice = { savedAt: '2026-12-01T10:00:00Z', clipListen: clip };
    const song = { templateId: 'amazing-grace', readyAt: '2026-12-01T10:03:00Z', leadTake: null, canUseRecordingAsLead: false };
    assert(recordingFits(song, voice), 'sung as written, the choir as written');
    assert(!recordingFits(song, { ...voice, clipListen: { ...clip, clipTranspose: -4 } }), 'sung from their own note, the choir as written');
    assert(!recordingFits({ ...song, leadTake: { id: 'lead-1' } }, voice), 'a choir moved to a whole take of theirs');
    assert(!recordingFits({ ...song, templateId: 'silent-night' }, voice), 'another song');
    assert(!recordingFits({ ...song, readyAt: '2026-11-20T10:00:00Z' }, voice), 'a choir older than the voice: its key not known');
    assert(!recordingFits(song, { ...voice, clipListen: null }) && !recordingFits(song, null) && !recordingFits(null, voice), 'no recording, no voice, no song');
});

test('the steps to a take: signed in once a device, a take only where the note step showed today', () => {
    const KEYS = ['signin', 'signed_in', 'ready', 'take'].map((s) => `stackapella.ocStep.${s}`).concat('stackapella.ocSignInSeen');
    const had = KEYS.map((k) => local.get(k));
    const today = dayOf();
    const kept = (step) => local.get(`stackapella.ocStep.${step}`);
    try {
        for (const k of KEYS) local.remove(k);
        signedInShown();
        assert(kept('signed_in') === null, 'never saw the card: nothing');
        stepShown('signin');
        local.set('stackapella.ocStep.signin', '2026-01-01'); // shown on another day
        signedInShown();
        assert(kept('signed_in') === '1', 'back signed in, whatever the day: a plain yes');
        stepShown('signin');
        assert(local.get('stackapella.ocSignInSeen') === null, 'counted once, for good');
        takeBegun();
        assert(kept('take') === null, 'a take with no note step today');
        local.set('stackapella.ocStep.ready', '2026-01-01');
        takeBegun();
        assert(kept('take') === null, 'nor one shown on another day');
        stepShown('ready');
        takeBegun();
        assert(kept('take') === today && kept('ready') === today, 'the note step, then a take');
    } finally {
        KEYS.forEach((k, i) => (had[i] === null ? local.remove(k) : local.set(k, had[i])));
    }
});

test('choir mix: a part is muted at once, and the rest stay as loud as they were', async () => {
    const parts = sung();
    const sound = { room: 'small', balance: [] };
    const level = (key) => engine.parts.get(`choir:${key}`).mix;
    try {
        await unlock();
        await playChoir(parts, sound, 0, { tune: 'soprano' });
        assert(choirPlaying.heard.length === 4 && engine.room, 'four parts, in the room');
        const before = level('bass').volume;
        await mixPlaying(parts, sound, { tune: 'soprano', heard: ['soprano', 'tenor', 'bass'] });
        assert(level('alto').audible === false && level('soprano').audible && level('bass').volume === before, 'the alto out, the bass as it was');
        assert(engine.playing && choirPlaying.heard.join() === 'soprano,tenor,bass', 'playing on');
        await mixPlaying(parts, { room: 'dry', balance: [{ partKey: 'bass', db: -6 }] }, { tune: 'soprano' });
        assert(!engine.room && level('alto').audible, 'no room, and the alto back');
        await playChoir(parts, sound, 0, { tune: 'soprano', heard: ['alto'] });
        assert(level('alto').audible && !level('soprano').audible, 'started with only the alto heard');
    } finally {
        stopChoir();
    }
    assert(!engine.room && ![...engine.parts.keys()].some((id) => id.startsWith('choir:')), 'nothing left behind');
});
