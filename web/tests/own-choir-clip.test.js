// The slow tune offered once for a voice made from a quick one (js/own-choir.js betterClip): only a listed clip tune
// the server doesn't mark slow; never held notes, a slow tune, or a song's own tune.
import { choirSample, rollRow } from '/js/choir-sample.js';
import { laneBars } from '/js/components/choir-player.js';
import { waveBars } from '/js/components/sing/choir-review.js';
import { pitchWord } from '/js/components/sing/choir-take.js';
import { isChoirTake, otherSingersTake, waitingTake } from '/js/choir-take-state.js';
import { renderGuide } from '/js/guides.js';
import { betterClip, chooseClip, chosenClip, clipPick, cutAt, ownChoir } from '/js/own-choir.js';
import { local, session } from '/js/storage.js';
import { assert, test } from './harness.js';

const TUNES = [
    { templateId: 'amazing-grace', stopBeat: 36, songId: 'amazing-grace', slow: true, recommended: true },
    { templateId: 'voice-capture', stopBeat: null, songId: 'happy-birthday', slow: false, recommended: false },
    { templateId: 'joy-to-the-world', stopBeat: 63, songId: 'joy-to-the-world', slow: false, recommended: false },
];
const voice = (templateId) => ({ savedAt: '2026-11-28T10:00:00Z', clipListen: { templateId } });

test('own choir: a quick tune\'s voice is offered the recommended slow one; held notes and slow tunes never', () => {
    const kept = ownChoir.data;
    try {
        ownChoir.data = { clipSongs: TUNES, voice: null };
        const offer = betterClip(voice('voice-capture'));
        assert(offer?.made === 'voice-capture' && offer.better === 'amazing-grace', JSON.stringify(offer));
        assert(betterClip(voice('joy-to-the-world'))?.better === 'amazing-grace', 'Joy to the World is quick too');
        assert(betterClip(voice('amazing-grace')) === null, 'a slow tune: nothing to offer');
        assert(betterClip(voice('voice-capture-guided')) === null, 'held notes: nothing to offer');
        assert(betterClip(voice('silent-night-own-song')) === null, 'a song not listed: nothing to offer');
        assert(betterClip(null) === null, 'no voice');
        ownChoir.data = { clipSongs: TUNES.map((t) => ({ ...t, recommended: false })), voice: null };
        assert(betterClip(voice('voice-capture')) === null, 'no recommended tune: nothing to offer');
    } finally {
        ownChoir.data = kept;
    }
});

test('own choir: every visit starts on the recommended tune; a tune picked holds for this visit only (Hillel, 2026-12-20)', () => {
    const kept = { data: ownChoir.data, chosen: clipPick.chosen, tab: session.get('stackapella.clipSong') };
    try {
        ownChoir.data = { clipSongs: TUNES, voice: null };
        session.remove('stackapella.clipSong');
        // A device that once picked Happy Birthday: the old remembered choice is dropped as the module loads, and never wins.
        local.set('stackapella.clipSong', 'voice-capture');
        assert(chosenClip().templateId === 'amazing-grace', `the default: ${chosenClip().templateId}`);
        chooseClip('joy-to-the-world');
        assert(chosenClip().templateId === 'joy-to-the-world' && clipPick.chosen === 'joy-to-the-world', 'picked: held for the visit');
        assert(local.get('stackapella.clipSong') === 'voice-capture', 'never written to the device again');
        session.remove('stackapella.clipSong'); // a new visit
        assert(chosenClip().templateId === 'amazing-grace', 'a new visit starts on Amazing Grace again');
    } finally {
        local.remove('stackapella.clipSong');
        ownChoir.data = kept.data;
        clipPick.chosen = kept.chosen;
        if (kept.tab) session.set('stackapella.clipSong', kept.tab);
        else session.remove('stackapella.clipSong');
    }
});

test('own choir: the tune cut short for a take sounds cut short, whichever was heard first', async () => {
    const song = { id: 'cut-test', version: 1, tempo: 60, parts: [{ key: 'soprano', guide: { notes: [0, 1, 2, 3].map((beat) => ({ beat, length: 1, pitch: 60 })) } }] };
    const seconds = async (template) => (await renderGuide({ templateId: template.id, templateVersion: template.version, part: template.parts[0], tempo: template.tempo, sampleRate: 8000 })).length / 8000;
    const whole = await seconds(song);
    const cut = await seconds(cutAt(song, 2));
    assert(whole > 3.5 && cut < 3, `whole ${whole} s, cut ${cut} s`);
    assert((await seconds(song)) === whole, 'and the whole song is whole again');
});

test('own choir: the pitch is said only where it is so: on, a little high or low, and nothing for another key or no voice', () => {
    assert(pitchWord(null, 10) === 'on' && pitchWord(null, -35) === 'on', 'near the note');
    assert(pitchWord('higher', -60) === 'low' && pitchWord('lower', 70) === 'high', "Sing's own hint, said as what they are");
    assert(pitchWord(null, 60) === null, 'off, and not for long enough to say');
    assert(pitchWord('higher', -300) === null && pitchWord(null, null) === null, 'another key, or nothing heard');
});

test("own choir: a take's wave fills its bars, the loudest full; a lane joins the notes that follow on", () => {
    const bars = waveBars(Float32Array.from([0.1, 0.4, 0, 0.2]), 4);
    assert(bars[1] === 1 && bars[2] === 0 && bars[3] > bars[0], String(bars));
    assert(waveBars(null, 3).join() === '0,0,0' && waveBars(Float32Array.from([0.5]), 4)[0] === 1, 'no take, or one too short for its bars');
    const lane = laneBars([{ from: 0.2, to: 0.3 }, { from: 0, to: 0.1 }, { from: 0.1, to: 0.15 }]);
    assert(JSON.stringify(lane) === '[{"from":0,"to":0.15},{"from":0.2,"to":0.3}]', JSON.stringify(lane));
});

test("own choir: a take not sent is whoever sang it's, and found again for its song", () => {
    const take = { id: 'p1', recordedCount: 1, choir: { requestId: null, forTemplateId: 'amazing-grace', whose: 'u1' } };
    assert(isChoirTake(take) && !isChoirTake({ choir: { requestId: 'rq1' } }) && !isChoirTake({}) && !isChoirTake(null), 'a take, not a choir');
    assert(!otherSingersTake(take, 'u1') && otherSingersTake(take, 'u2') && otherSingersTake(take, null), "theirs only: not another account's, nor with nobody signed in");
    assert(!otherSingersTake({ ...take, choir: { ...take.choir, whose: null } }, 'u2') && !otherSingersTake({ choir: { requestId: 'rq1', whose: 'u1' } }, 'u2'), 'sung before signing in, or a choir already made');
    const { whose: _whose, ...before } = take.choir;
    assert(waitingTake([{ ...take, choir: before }]) === null && !otherSingersTake({ ...take, choir: before }, 'u2'), 'one from before takes said whose they are is left as it was');
    assert(waitingTake([take], 'amazing-grace') === take && waitingTake([take], 'silent-night') === null && waitingTake([{ ...take, recordedCount: 0 }]) === null, 'its own song, once sung');
});

test('own choir: a sample\'s roll is its song\'s notes, as far as the audio goes', () => {
    const song = { tempo: 60, parts: [{ key: 'alto', guide: { notes: [{ beat: 0, length: 2, pitch: 60 }, { beat: 2, length: 4, pitch: 62 }, { beat: 8, length: 1, pitch: 64 }] } }] };
    const shares = (row) => JSON.stringify(row.map((n) => [n.from, n.to]));
    assert(shares(rollRow(song, 'alto', { seconds: 4 })) === '[[0,0.5],[0.5,1]]', 'a note held past the end stops there, and one after it is left out');
    assert(shares(rollRow(song, 'alto', { seconds: 4, startBeat: 2 })) === '[[0,1]]', 'a sample from the middle of the song');
    assert(shares(rollRow(song, 'alto', { seconds: 4, startSeconds: 2 })) === '[[0.5,1]]', 'a quiet start');
    assert(rollRow(song, 'kazoo', { seconds: 4 }) === null && rollRow(song, 'alto', { seconds: 0 }) === null, 'no such part, or no audio');
    const sample = choirSample();
    assert(sample === null || (sample.audio && sample.song && sample.parts.length && sample.seconds > 0), 'a sample is whole or none');
});
