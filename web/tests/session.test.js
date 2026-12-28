// The session store (js/stores/session.js): what the studio and the Sing screens share.
import { useDatabase } from '/js/db.js';
import { loadTemplate } from '/js/templates.js';
import { loadProjects, notesSeconds, openProject, startFromTemplate } from '/js/stores/projects.js';
import { closeSession, dropPart, levels, listenThenRepeat, openSession, practise, selectPhrase, session, setMode, stopPlayback, updatePart } from '/js/stores/session.js';
import { DRONE, guideId } from '/js/practice.js';
import { assert, close, test } from './harness.js';
import { useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';

/** A database of these tests' own, empty, so the free limit of 3 projects never gets in the way. */
async function freshDatabase() {
    useDatabase('stackapella-test-session');
    const { loadProjects: load, projects, deleteProject } = await import('/js/stores/projects.js');
    await load();
    for (const p of [...projects.list]) await deleteProject(p.id);
    useTransport(mockFetch);
}

test('session: opening a template project gives its parts, phrases, lines and progress', async () => {
    await freshDatabase();
    const project = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
    await openSession(project.id);
    assert(session.isTemplate && session.parts.length === 4, `${session.parts.length} parts`);
    assert(session.phraseList.length === 4, `${session.phraseList.length} phrases`);
    close(session.beatSeconds, 0.75, 1e-9, 'beat at 80 BPM');
    assert(session.progress.done === 0 && session.progress.total === 4, JSON.stringify(session.progress));
    assert(session.focusLines.length === 0, 'no part in focus, no lines');
});

test('session: practising a part focuses it, and the modes set what you hear', async () => {
    const soprano = session.parts.find((p) => p.templatePartKey === 'soprano');
    practise(soprano);
    assert(session.focusPart === soprano && session.focusLines.length === 4, 'the soprano is in focus, with its 4 lines');
    const heard = () => [...levels()].filter(([id, level]) => id.endsWith(':guide') && level.audible).map(([id]) => id);
    assert(heard().join() === guideId(soprano.id), `Listen: ${heard()}`);
    setMode('own');
    assert(heard().length === 3 && !heard().includes(guideId(soprano.id)), `On your own: ${heard()}`);
    // Listen then repeat on your own: the listen half has your guide (the engine mutes it for your turn).
    selectPhrase(0);
    await listenThenRepeat();
    assert(session.playing && heard().includes(guideId(soprano.id)), `listening, on your own: ${heard()}`);
    await stopPlayback();
    assert(!heard().includes(guideId(soprano.id)), `stopped: own again: ${heard()}`);
    selectPhrase(2);
    close(session.position, session.phraseList[2].startSeconds, 1e-9, 'the playhead moves to the phrase');
    const id = session.project.id;
    try {
        await closeSession(); // the pending practice change is saved as it closes
        assert(session.project === null && session.parts.length === 0, 'closed');
        const saved = await (await import('/js/db.js')).get('projects', id);
        assert(saved.practice.focus === soprano.id && saved.practice.mode === 'own' && saved.practice.phrase === 2, JSON.stringify(saved.practice));
    } finally {
        useDatabase('stackapella-test');
    }
});

test('session: the audio rebuilt under the song (an iPhone\'s mic opening at another rate): it plays on from where it was', async () => {
    await freshDatabase();
    const { engine } = await import('/js/audio.js');
    const { togglePlay } = await import('/js/stores/session.js');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const rate = () => (engine.sampleRate === 48000 ? 44100 : 48000);
    try {
        const project = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
        await openSession(project.id);
        practise(session.parts.find((p) => p.templatePartKey === 'alto'));
        setMode('own');
        session.position = 3;
        await togglePlay();
        await wait(700);
        const was = session.position;
        assert(was > 3 && was < 5, `playing: ${was}`);
        await engine.rebuild(rate());
        await wait(700);
        assert(session.playing && engine.playing, `stopped: ${session.playing} ${!!engine.playing}`);
        assert(session.position > was && session.position < was + 2, `from ${was} to ${session.position}`);
        // Stopped by the person while it was rebuilt: it stays stopped.
        const building = engine.rebuild(rate());
        await stopPlayback();
        await building;
        await wait(300);
        assert(!session.playing && !engine.playing, 'it started again by itself');
        // Listen then repeat goes on listening and repeating.
        selectPhrase(1);
        await listenThenRepeat();
        await engine.rebuild(rate());
        // It plays on once every guide is rendered at the new rate, which takes as long as the machine needs: waited for, never a fixed time.
        for (const until = performance.now() + 30000; session.playing && !engine.timeline && performance.now() < until; ) await wait(20);
        assert(session.playing && engine.timeline, `listen then repeat stopped: ${session.playing} ${!!engine.timeline}`);
        await wait(300);
        assert(session.playing && engine.timeline, 'listen then repeat stopped again');
        await stopPlayback();
        await closeSession();
    } finally {
        useDatabase('stackapella-test');
    }
});

test('session: Stop while the sound is being made ready keeps it stopped, whatever was about to play', async () => {
    await freshDatabase();
    const { engine } = await import('/js/audio.js');
    const { playFrom, togglePlay, toggleLoop } = await import('/js/stores/session.js');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const rate = () => (engine.sampleRate === 48000 ? 44100 : 48000);
    // Every way to play that makes the guides ready first: Stop comes while it does, and nothing may sound after.
    const stoppedMeanwhile = async (what) => {
        assert(session.starting, `${what}: nothing was being made ready, so this shows nothing`);
        await stopPlayback();
        for (const until = performance.now() + 30000; session.starting && performance.now() < until; ) await wait(20);
        assert(!session.starting, `${what}: still getting ready`);
        await wait(100);
        assert(!session.playing && !engine.timeline, `${what}: it started by itself after Stop`);
    };
    try {
        const project = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
        await openSession(project.id);
        practise(session.parts.find((p) => p.templatePartKey === 'alto'));
        selectPhrase(1);
        await listenThenRepeat();
        await engine.rebuild(rate()); // the guides are made again at the new rate, then it plays on
        await stoppedMeanwhile('listen then repeat, after the audio was rebuilt');
        listenThenRepeat();
        await stoppedMeanwhile('listen then repeat');
        togglePlay();
        await stoppedMeanwhile('Play');
        playFrom(2);
        await stoppedMeanwhile('Play from here');
        toggleLoop();
        await stoppedMeanwhile('Loop');
        // Stop, then Play: only the newest press counts.
        togglePlay();
        await stopPlayback();
        await togglePlay();
        assert(session.playing && engine.timeline, 'Play after Stop plays');
        await stopPlayback();
        // Closed and opened again meanwhile: the last visit's Play never sounds in this one.
        togglePlay();
        closeSession();
        await openSession(project.id);
        await wait(300);
        assert(!session.playing && !engine.timeline, 'a Play from before the song was closed sounded');
        await closeSession();
    } finally {
        useDatabase('stackapella-test');
    }
});

test('session: Play pressed while a recording gets ready, before or after it, never starts over the take', async () => {
    await freshDatabase();
    const { engine, unlock } = await import('/js/audio.js');
    const { finishRecording, playFrom, startRecording, togglePlay } = await import('/js/stores/session.js');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ways = { Play: togglePlay, 'Play from here': () => playFrom(2), 'Listen then repeat': listenThenRepeat };
    try {
        await unlock();
        engine.setLoopback(true); // no mic in the tests: what plays is what's recorded
        const project = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
        await openSession(project.id);
        const alto = session.parts.find((p) => p.templatePartKey === 'alto');
        practise(alto);
        selectPhrase(1);
        for (const [what, play] of Object.entries(ways)) {
            for (const first of ['Record', 'Play']) {
                session.rerecordId = alto.id;
                const pressed = first === 'Record' ? [startRecording({ countIn: true }), play()] : [play(), startRecording({ countIn: true })];
                await Promise.all(pressed);
                await wait(50);
                assert(session.recording && engine.playing?.recording && engine.capture, `${what}, ${first} pressed first: the take was played over`);
                const { kind } = await finishRecording(); // in the count-in: nothing kept
                assert(kind === 'short' && !session.recording && !session.playing, `${what}, ${first} pressed first: ${kind}`);
            }
        }
        // And Play plays again after it.
        await togglePlay();
        assert(session.playing && engine.timeline && !engine.playing.recording, 'Play after a take plays');
        await stopPlayback();
        await closeSession();
    } finally {
        engine.setLoopback(false);
        useDatabase('stackapella-test');
    }
});

test('session: a project opened while another is still loading wins, and the first never shows', async () => {
    await freshDatabase();
    try {
        const { startFromTemplate: start } = await import('/js/stores/projects.js');
        const a = await start(await loadTemplate('are-you-sleeping'), { singers: 2 });
        const b = await start(await loadTemplate('amazing-grace'), { singers: 3 });
        const first = openSession(a.id);
        const second = openSession(b.id);
        await Promise.all([first, second]);
        assert(session.project.id === b.id && session.parts.length === 3, `${session.project?.title}, ${session.parts.length} parts`);
        await closeSession();
    } finally {
        useDatabase('stackapella-test');
    }
});

test('session: a part deleted with a change still waiting to be saved stays deleted; its undo brings it back whole', async () => {
    await freshDatabase();
    const db = await import('/js/db.js');
    const { storeTake } = await import('/js/stores/session.js');
    const project = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
    try {
        await openSession(project.id);
        const part = session.parts[0];
        await storeTake(part, { offsetSeconds: 0, sampleRate: 48000, frames: 480 }, new Float32Array(480));
        updatePart(part, { volume: 0.5 }); // saved once it rests
        const undo = await dropPart(part);
        updatePart(part, { score: null }); // worked out after it was gone
        await new Promise((r) => setTimeout(r, 600));
        assert(!(await db.get('parts', part.id)) && !(await db.getAudio(part.id)), 'back again, without its sound');
        await undo();
        const back = await db.get('parts', part.id);
        assert(back?.volume === 0.5 && (await db.getAudio(part.id))?.length === 480, `undone: ${JSON.stringify(back)}`);
        updatePart(session.parts.find((p) => p.id === part.id), { volume: 0.25 });
        await new Promise((r) => setTimeout(r, 600));
        assert((await db.get('parts', part.id)).volume === 0.25, 'and changes to it are saved again');
        // Deleted with a change waiting, and the song closed at once: closing saves what waits, but not this.
        updatePart(session.parts.find((p) => p.id === part.id), { volume: 0.75 });
        await dropPart(session.parts.find((p) => p.id === part.id));
        await closeSession();
        assert(!(await db.get('parts', part.id)), 'saved as the song closed');
    } finally {
        await closeSession();
        useDatabase('stackapella-test');
    }
});

test('session: a take scored after Sing closed its song keeps the score with the take, and never throws', async () => {
    // Sentry 2026-11-16: back to the lesson while the pitch was tracked; the late score read the closed song.
    await freshDatabase();
    try {
        const project = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
        await openSession(project.id);
        const { ready } = await import('/js/stores/session.js');
        const { engine } = await import('/js/audio.js');
        await ready(); // the engine has the song, as it had when the take was recorded
        const soprano = session.parts.find((p) => p.templatePartKey === 'soprano');
        await closeSession();
        assert(session.project === null && engine.projectId?.startsWith(project.id), `closed, the engine still on it: ${engine.projectId}`);
        updatePart(soprano, { score: { percent: 81, takeId: null }, scoring: null });
        const { get } = await import('/js/db.js');
        let saved = null;
        for (let i = 0; i < 100 && saved?.score?.percent !== 81; i++) {
            await new Promise((resolve) => setTimeout(resolve, 20));
            saved = await get('parts', soprano.id);
        }
        assert(saved?.score?.percent === 81 && saved.scoring === null, `kept with its take: ${JSON.stringify(saved?.score)}, scoring ${saved?.scoring}`);
    } finally {
        useDatabase('stackapella-test');
    }
});

test('session: a real voice from the catalogue plays as the guide, only in its key, and the synth when chosen', async () => {
    const { catalogue, loadCatalogue } = await import('/js/stores/catalogue.js');
    const { setVoice } = await import('/js/stores/session.js');
    const { changeKey } = await import('/js/stores/session.js');
    await freshDatabase();
    try {
        await loadCatalogue();
        const template = await loadTemplate('amazing-grace');
        catalogue.list = [{ id: template.id, version: template.version, parts: [{ key: 'alto', guide: { partKey: 'alto', url: `${location.origin}/tests/fixtures/guide-48000.m4a`, sampleRate: 48000, frames: 144000, offsetFrames: 24000, credit: 'Sarah K.' } }] }];
        const project = await startFromTemplate(template, { singers: 4 });
        await openSession(project.id);
        await new Promise((resolve) => setTimeout(resolve, 50));
        while (session.preparing) await new Promise((resolve) => setTimeout(resolve, 20));
        const alto = session.parts.find((p) => p.templatePartKey === 'alto');
        const soprano = session.parts.find((p) => p.templatePartKey === 'soprano');
        // No part chosen yet: every real voice arrives after the synth has the song ready (renderGuides).
        for (let i = 0; i < 200 && session.guideVoices[alto.id]?.kind !== 'real'; i++) await new Promise((resolve) => setTimeout(resolve, 20));
        const voice = session.guideVoices[alto.id];
        assert(voice?.kind === 'real' && voice.credit === 'Sarah K.', JSON.stringify(voice));
        close(voice.offsetSeconds, 0.5, 1e-9, 'the guide starts half a second in');
        close(alto.guideSeconds, 0.5 + 3, 1e-6, 'its length on the lane');
        assert(session.guideVoices[soprano.id].kind === 'synth' && session.guideVoices[soprano.id].why === null, 'no real soprano: the synth, with nothing to say');
        await setVoice(alto, 'synth');
        assert(session.guideVoices[alto.id].kind === 'synth' && session.guideVoices[alto.id].why === 'chosen', JSON.stringify(session.guideVoices[alto.id]));
        assert(JSON.stringify(session.practice.voices.alto) === '["synth"]', 'remembered in the project, as a list');
        await setVoice(alto, 'real');
        session.project.transpose = 2;
        await changeKey();
        assert(session.guideVoices[alto.id].kind === 'synth' && session.guideVoices[alto.id].why === 'key', JSON.stringify(session.guideVoices[alto.id]));
        await closeSession();
        catalogue.list = [];
    } finally {
        useDatabase('stackapella-test');
    }
});

test('session: a real voice that cannot load (offline) falls back to the synth, and says so', async () => {
    const { catalogue, loadCatalogue } = await import('/js/stores/catalogue.js');
    await freshDatabase();
    try {
        await loadCatalogue();
        const template = await loadTemplate('amazing-grace');
        catalogue.list = [{ id: template.id, version: template.version, parts: [{ key: 'tenor', guide: { partKey: 'tenor', url: `${location.origin}/tests/fixtures/missing.m4a`, sampleRate: 48000, frames: 48000, offsetFrames: 0, credit: null } }] }];
        const project = await startFromTemplate(template, { singers: 4 });
        await openSession(project.id);
        await new Promise((resolve) => setTimeout(resolve, 50));
        while (session.preparing) await new Promise((resolve) => setTimeout(resolve, 20));
        const tenor = session.parts.find((p) => p.templatePartKey === 'tenor');
        assert(session.guideVoices[tenor.id].kind === 'synth' && session.guideVoices[tenor.id].why === 'failed', JSON.stringify(session.guideVoices[tenor.id]));
        await closeSession();
        catalogue.list = [];
    } finally {
        useDatabase('stackapella-test');
    }
});

test('session: a song started from its sheet opens without rendering its guides first, and keeps their outline once its session renders them', async () => {
    try {
        await freshDatabase();
        const template = await loadTemplate('amazing-grace');
        const project = await startFromTemplate(template, { singers: 4, renderGuides: false });
        const started = (await openProject(project.id)).parts;
        assert(started.every((p) => p.guidePeaks === null), 'no outline yet: Start no longer waits for four renders');
        const soprano = template.parts.find((p) => p.key === 'soprano');
        close(started.find((p) => p.templatePartKey === 'soprano').guideSeconds, notesSeconds(soprano, template.tempo), 1e-9, 'the length from the notes');
        assert(notesSeconds({ guide: { notes: [{ beat: 0, length: 1 }, { beat: 6, length: 2 }] } }, 120) === 4, 'the last note ends at beat 8: 4 s at 120');
        await openSession(project.id);
        await new Promise((resolve) => setTimeout(resolve, 50));
        while (session.preparing) await new Promise((resolve) => setTimeout(resolve, 20));
        let kept = [];
        for (let i = 0; i < 50 && kept.length < 4; i++) {
            kept = (await openProject(project.id)).parts.filter((p) => p.guidePeaks?.length);
            if (kept.length < 4) await new Promise((resolve) => setTimeout(resolve, 20));
        }
        assert(kept.length === 4, `the first render's outline kept on ${kept.length} of 4 parts, for Home's thumbnail`);
    } finally {
        closeSession();
        useDatabase('stackapella-test');
    }
});

test('session: your part plays its real voice from the first note; the others start on the synth and swap in as theirs arrive', async () => {
    const { catalogue, loadCatalogue } = await import('/js/stores/catalogue.js');
    const { ready } = await import('/js/stores/session.js');
    await freshDatabase();
    try {
        await loadCatalogue();
        const template = await loadTemplate('amazing-grace');
        const guide = (key, id) => ({ id, partKey: key, url: `${location.origin}/tests/fixtures/guide-48000.m4a?${key}`, sampleRate: 48000, frames: 144000, offsetFrames: 24000, credit: 'Sarah K.' });
        catalogue.list = [{ id: template.id, version: template.version, parts: ['alto', 'tenor'].map((key, i) => ({ key, guide: guide(key, `g${i}`), versions: [{ ...guide(key, `g${i}`), default: true }] })) }];
        const project = await startFromTemplate(template, { singers: 4, focusKey: 'alto' });
        await openSession(project.id);
        await ready();
        const alto = session.parts.find((p) => p.templatePartKey === 'alto');
        const tenor = session.parts.find((p) => p.templatePartKey === 'tenor');
        assert(session.guideVoices[alto.id]?.kind === 'real' && !session.guideVoices[alto.id].loading, `your part, real at once: ${JSON.stringify(session.guideVoices[alto.id])}`);
        for (let i = 0; i < 200 && session.guideVoices[tenor.id]?.kind !== 'real'; i++) await new Promise((resolve) => setTimeout(resolve, 20));
        assert(session.guideVoices[tenor.id]?.kind === 'real', `the tenor's real voice arrives after: ${JSON.stringify(session.guideVoices[tenor.id])}`);
    } finally {
        catalogue.list = [];
        closeSession();
        useDatabase('stackapella-test');
    }
});

test('session: made ready ahead of a take (readyAhead), all that is heard is as it would have been, and copied once', async () => {
    await freshDatabase();
    const { engine, unlock } = await import('/js/audio.js');
    const { dropRecording, ready, readyAhead, setDrone, startRecording } = await import('/js/stores/session.js');
    const setPart = engine.setPart;
    const play = engine.play;
    let copied = [];
    let beside = []; // of another song, or an older one of the same, still there as one is put in: more memory than it takes
    let cue = null;
    try {
        const project = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 });
        await openSession(project.id);
        await unlock();
        engine.setLoopback(true); // the recorder needs no mic
        engine.setPart = function (id, ...rest) {
            copied.push(id);
            beside.push(...[...engine.parts.keys()].filter((one) => one === id || (one !== DRONE && !session.parts.some((part) => one === guideId(part.id)))));
            return setPart.call(this, id, ...rest);
        };
        engine.play = function (how) {
            cue = how.cue;
            return play.call(this, how);
        };
        const slot = session.parts[1];
        const alike = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
        const sounds = () => [...engine.parts].map(([id, { buffer, offsetSeconds, mix }]) => [id, offsetSeconds, JSON.stringify(mix), buffer.sampleRate, buffer.getChannelData(0)]).sort(([a], [b]) => (a < b ? -1 : 1));
        /** What of the sounds isn't the same, for the message; '' when all of it is. */
        const other = (a, b) => (a.length !== b.length ? `${a.length} and ${b.length} sounds` : a.flatMap(([id, at, mix, rate, samples], i) => [id !== b[i][0] && 'id', at !== b[i][1] && `at ${at} and ${b[i][1]}`, mix !== b[i][2] && `mix ${mix} and ${b[i][2]}`, rate !== b[i][3] && 'rate', !alike(samples, b[i][4]) && 'samples'].filter(Boolean)).join('; '));
        /** The starting note a take of `slot` gets, sung `octave` half steps away. */
        const noteOf = async (octave) => {
            session.rerecordId = slot.id;
            await startRecording({ fromStart: true, countIn: true, firstNote: true, octave });
            await dropRecording();
            return cue.samples;
        };
        const [low, high] = [await noteOf(0), await noteOf(12)];
        engine.projectId = null;
        await ready();
        const whole = sounds();
        assert(whole.length === 4 && !alike(low, high), `${whole.length} sounds, two different notes`);

        for (const id of [...engine.parts.keys()]) engine.removePart(id);
        engine.projectId = null;
        copied = [];
        await Promise.all([readyAhead({ cue: { slot, octave: 0, seconds: 0 } }), readyAhead()]); // two at once put nothing in twice
        assert(copied.length === 4 && new Set(copied).size === 4, `copied: ${copied}`);
        await ready();
        assert(copied.length === 4 && other(sounds(), whole) === '', `the same, and not copied again: ${copied}, ${other(sounds(), whole)}`);
        assert(alike(await noteOf(0), low), 'the starting note made ahead is the one there would have been');
        await readyAhead({ cue: { slot, octave: 0, seconds: 0 } });
        assert(alike(await noteOf(12), high), 'made ahead for another octave, it is not used');

        // Changed between: only what's new is put in.
        copied = [];
        await setDrone('chord');
        await readyAhead();
        await ready();
        assert(copied.length === 1 && engine.parts.size === 5, `with the drone: ${copied}`);

        // The song closed while it's under way: nothing of it is put into the next one, and that one has all of its own.
        engine.projectId = null;
        for (const id of [...engine.parts.keys()]) engine.removePart(id);
        await readyAhead();
        engine.projectId = null;
        engine.removePart(guideId(session.parts[0].id));
        const under = readyAhead();
        beside = [];
        const next = await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 2 });
        await openSession(next.id);
        await under;
        await readyAhead();
        await ready();
        assert([...engine.parts.keys()].every((id) => session.parts.some((part) => id === guideId(part.id))) && engine.parts.size === session.parts.length, `the next song's own: ${[...engine.parts.keys()]}`);
        assert(beside.length === 0, `the last song's sounds let go of first: ${beside}`);
    } finally {
        delete engine.setPart;
        delete engine.play;
        await closeSession();
        engine.setLoopback(false);
        useDatabase('stackapella-test');
    }
});
