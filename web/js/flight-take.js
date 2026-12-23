// A flight is a take (docs/kite-game-plan.md, "Flight as a take"; Hillel, 2026-12-21: "make sure we build it so any song
// can be used and it acts like any other recording"). Fly the Song sings a library song's part through Sing's own path:
// the app's mic and engine, the song's project (the singer's own copy, else a new one from the template), its part's slot,
// startRecording and finishRecording, so the take is kept, scored by report.js, synced and counted as any Sing take is.
// Nothing here forks that path: it opens the project, sets what's heard for a flight, and reads the live pitch Sing reads.

import { audio, chooseRoute, closeMic, engine, openMic, unlock, useEstimate } from './audio.js';
import { isAi } from './ai-voices.js';
import { api } from './api.js';
import { recordingApplies } from './recorded-guides.js';
import { account } from './stores/account.js';
import { loadCatalogue, versionsFor } from './stores/catalogue.js';
import { submitScore } from './components/boards.js';
import * as db from './db.js';
import { countMicFailure } from './mic-help.js';
import { ears } from './flight-ears.js';
import { ownCopies, ownCopy } from './group-songs.js';
import { hasTake } from './practice.js';
import { trackInWorker } from './pitchtrack.js';
import { bleedCheck } from './quality.js';
import { scoreSummary } from './report.js';
import { scoreTake } from './scoring.js';
import { local, session as tab } from './storage.js';
import { takeDeleted } from './stores/cloud.js';
import { deleteProject, loadProjects, projects, saveProject, startFromTemplate } from './stores/projects.js';
import { addMySlot, clearTakeOf, closeSession, finishRecording, followGuide, offerVoices, openSession, session, setDrone, setScreen, startRecording, takeOf, templatePart, updatePart } from './stores/session.js';

let micError = null;
/** What the browser said when the mic last didn't open for a flight, for the app's own help (mic-help.js); null once it opened. */
export const micRefusal = () => micError;

/** The app's mic, opened (a tap's work): resolves to whether it opened. */
export async function openFlightMic() {
    await unlock();
    try {
        await openMic();
        micError = null;
        return !!engine.mic;
    } catch (error) {
        console.warn('The mic could not be opened for a flight', error);
        micError = error;
        countMicFailure(error);
        return false;
    }
}

/**
 * Playing through a speaker, as the singer said (Sing's own question, asked once a visit unless they've said never to ask); null
 * when they haven't said. The app's route alone doesn't tell: it's "wired" until someone chooses.
 */
export const onSpeaker = () => (tab.get('stackapella.headphones') || local.get('stackapella.headphones.never') ? audio.route === 'speakers' : null);

/** What they said: kept for every screen, and for this visit. */
export function sayListening(route) {
    tab.set('stackapella.headphones', '1');
    chooseRoute(route);
}

/**
 * The live pitch, as Sing reads it for the voice's dot (the engine's input through the pitch tracker), now and a moment ago:
 * `listen()` once a frame, then `reading(age)`, `{ midi, hz, loudness }`, `midi` null when there's no clear pitch.
 */
export const hearing = ears(engine);

/**
 * The song's time, in seconds, that the mic's newest sound was sung at (null when it isn't playing): the audio clock less the
 * round trip, exactly as the take is lined up, so a ring is judged where the take's score will be. What's heard now
 * (flightPosition) is already behind that clock by the headphones' own delay, so the round trip never comes off it as well.
 */
export function sungPosition() {
    const playing = engine.playing;
    if (!playing) return null;
    return playing.fromSeconds + engine.ctx.currentTime - playing.startTime - (audio.latencyFrames ?? 0) / engine.sampleRate;
}

/**
 * The song's project for a flight of `partKey`, opened as Sing opens it: the singer's own copy of the library song, else a
 * new one. `shift`: the key from their first note, kept only while the project has no take yet (a project's takes share
 * its key). A copy started for fewer singers gets the part it's missing. Returns `{ project, slot, shift }`, the shift the
 * flight flies in. `voices`: the real ones it may have under it (recordedVoices).
 */
export async function openFlight(template, partKey, shift, voices = []) {
    if (!projects.loaded) await loadProjects();
    let project = ownCopy(template.id);
    if (!project) project = await startFromTemplate(template, { focusKey: partKey, transpose: shift, renderGuides: false, keyChosen: true });
    await openSession(project.id);
    const taken = session.parts.some((part) => hasTake(part));
    if (!taken && (session.project.transpose ?? 0) !== shift) {
        session.project.transpose = shift;
        await saveProject({ ...session.project });
        await openSession(project.id); // the guides and drone at the new key
    }
    if (session.screen !== 'sing') setScreen('sing'); // from the studio: what's heard while recording is Sing's
    offerVoices(partKey, voices);
    return { project: session.project, slot: await slotFor(partKey), shift: session.project.transpose ?? 0 };
}

/** The slot of a part in the song now open, made when it hasn't one. */
export const slotFor = async (partKey) => session.parts.find((part) => part.templatePartKey === partKey) ?? (await addMySlot(partKey));

/**
 * A project for singing with a shared flight (flight-friend.js), opened: the singer's own copy of the song when it's in that flight's key and
 * tempo, else a new one in them. A part of the song is taken in its slot (slotFor); what's sung freely is a part of its own there.
 */
export async function openFlightWith(template, { partKey, shift }) {
    if (!projects.loaded) await loadProjects();
    const fits = ownCopies(template.id).find((project) => (project.transpose ?? 0) === shift && (project.bpm ?? template.tempo) === template.tempo);
    const project = fits ?? (await startFromTemplate(template, { focusKey: partKey, transpose: shift, renderGuides: false, keyChosen: true }));
    await openSession(project.id);
    return session.project;
}

/** That take, kept: named for what it is, never scored. */
export function keepFree(part, name) {
    updatePart(part, { name, scoring: null });
}

/** The flight kept with its take on this device, to be opened again (flight-share.js, flightData). It's never synced. */
export function keepFlight(part, data) {
    updatePart(part, { flight: { ...data, takeId: part.takeId } });
}

/** Whether the account has the recording now on this part: then Recently deleted can bring it back. */
export async function onAccount(partId) {
    const part = await db.get('parts', partId);
    return !!part?.takeId && part.takeId === part.syncedTakeId;
}

/**
 * Delete on a flight: its recording and score off this device, and off the account wherever they are there, with any link to this flight
 * (cloud.js, takeDeleted). A copy lent to an AI choir (before 2026-12-23, when a flight began to be sent by itself) goes too. The part stays, as it was before it was sung.
 */
export async function deleteFlight(part) {
    const had = await db.get('parts', part.id);
    if (!had?.takeId) return;
    await clearTakeOf(part);
    updatePart(part, { flight: null, score: null, scoring: null });
    if ((await db.get('parts', part.id))?.takeId) throw new Error('The flight\'s take is still there'); // said by whoever asked
    // Also one still on its way up, which nothing here says yet; what the account never had, it answers so.
    if (account.me || had.syncedTakeId === had.takeId) await takeDeleted(had.takeId);
    for (const project of projects.all.filter((p) => p.choir?.flown === part.id && !p.choir.requestId)) {
        const copies = await db.allBy('parts', 'projectId', project.id);
        if (copies.some((copy) => copy.recordedAt === had.recordedAt && copy.frames === had.frames)) await deleteProject(project.id);
    }
}

/** The flight of the take now on `partId`, its song open: `{ project, slot, flight }`, or null when there's none any more. */
export async function openKeptFlight(partId) {
    const kept = await db.get('parts', partId);
    if (!kept?.flight || kept.flight.takeId !== kept.takeId) return null;
    if (!projects.loaded) await loadProjects();
    await openSession(kept.projectId);
    const slot = session.parts.find((part) => part.id === partId);
    return slot && takeOf(slot) ? { project: session.project, slot, flight: kept.flight } : null;
}

let before = null; // what's heard on this song, put back after the flight

/**
 * Starts the flight's take: from the song's start with a bar's count-in, the part's slot recording. With headphones the
 * only sound is the song's chords as a drone (every guide off); on a speaker, Sing's rule: the count-in and the starting
 * note, then nothing while they sing. No `slot`: a new part; `chords` false when a friend's own sound has them, `firstNote` to hear that note on
 * headphones too, for a part in a key that isn't their own. `guide`: how loud the tune is under them on headphones (flight-guide.js), changed as it goes by
 * `followTune`. `line`, `{ seconds }`: from there on, for practice (flight-again.js): nothing of it is kept, and the take there is stays.
 */
export async function startFlight(slot, { speaker, chords = true, firstNote = false, guide = 0, line = null }) {
    if (audio.latencyFrames === null) useEstimate(); // no timing check yet: the browser's own round trip, as Sing takes it (record-setup.js)
    before = { off: [...session.hearing.off], recordGuide: session.hearing.recordGuide, guideLevel: session.hearing.guideLevel, drone: session.practice?.drone ?? 'off' };
    const tune = !speaker && guide > 0; // heard: their own part's guide, and nobody else's
    session.hearing.off = session.parts.map((part) => part.id).filter((id) => !tune || id !== slot?.id);
    followGuide(tune ? guide : 0);
    if (!speaker) await setDrone(chords ? 'chord' : 'off');
    session.rerecordId = slot?.id ?? null;
    if (line) {
        session.patching = { partId: slot.id, plan: null }; // as a line sung again in Sing: finishRecording hands it back and saves nothing
        session.position = line.seconds;
    }
    await startRecording({ fromStart: !line, quiet: !!speaker, countIn: true, firstNote });
}

/** The tune's level from here on, as the rings close or open. Only in a flight that began with it: one without stays without, and can be ranked. */
export function followTune(level) {
    if (session.guideHeard && level !== session.hearing.guideLevel) followGuide(level);
}

/** Whose real voice sang the tune in the flight just begun: `{ name }`, null for one who'd rather not be named; or null when it was the app's tone, or silent. */
export function voiceHeard(slot) {
    const voice = session.guideHeard ? session.guideVoices?.[slot?.id] : null;
    return voice?.kind === 'real' && !voice.ai && !voice.loading ? { name: voice.credit ?? null } : null;
}

/**
 * The real voices that sang this part and may be heard under a flight, by the key each sang in: `[{ transpose, recording }]`, half steps from the
 * song's own key. Its own voice is the catalogue's; the others are for the game alone (templates.flightVoices). None when it can't be asked: the
 * app's tone sings then.
 */
export async function recordedVoices(template, partKey) {
    const asked = await Promise.allSettled([loadCatalogue(), api.templates.flightVoices(template.id)]);
    for (const { reason } of asked) if (reason) console.info('Which real voices there are is not known', reason.message ?? reason);
    const found = versionsFor(template.id, partKey);
    const own = found?.versions.find((v) => v.default) ?? found?.versions[0];
    const voices = own && !isAi(own) && recordingApplies({ recording: own, version: found.version, template }) ? [{ transpose: 0, recording: own }] : [];
    const others = asked[1].value?.data ?? [];
    return [...voices, ...others.filter((voice) => voice.partKey === partKey).map((recording) => ({ transpose: recording.transpose, recording }))];
}

/** The song's position being heard (seconds, negative in the count-in), or null when it isn't playing. */
export const flightPosition = () => engine.positionSeconds();

/** The moment on the audio clock the song starts, or null when it isn't playing. */
export const songStart = () => (engine.playing ? engine.playing.startTime - engine.playing.fromSeconds : null);

/** Ends the flight and keeps its take, as Sing does: finishRecording's result. Then what's heard is put back. */
export async function endFlight({ interrupted = false } = {}) {
    const heard = session.guideHeard;
    const done = await finishRecording({ interrupted });
    session.patching = null; // a line too short to hand back
    await restore();
    return done && { ...done, heard };
}

async function restore() {
    if (!before || !session.project) return;
    Object.assign(session.hearing, { off: before.off, recordGuide: before.recordGuide, guideLevel: before.guideLevel, noAi: false });
    if ((session.practice?.drone ?? 'off') !== before.drone) await setDrone(before.drone);
    before = null;
}

/** Leaving: the session closed (a flight left mid-song keeps nothing more than finishRecording kept). */
export async function leaveFlight() {
    hearing.close();
    await restore();
    closeSession();
    closeMic(); // the browser's mic light goes out, and a phone's sound comes back from the call it was in
}

/**
 * The flight's take scored as Sing scores a take (scoring.js on the pitch tracked in a worker, the bleed check, report.js's
 * summary kept with the take so it goes up with it), marked as flown, and, signed in, sent to the part's board on Sing's
 * terms: the guide off (`heard`: the tune was under it, so it isn't ranked), full speed, its key offset, `source: 'flight'`, and `paths` when it took a harmony fork (then not
 * ranked). Resolves to `{ percent, board }` (`percent` null when it couldn't be scored; `board` the board's answer or null).
 * `whole` false: the flight was cut short, so its score is kept with the take and sent nowhere.
 */
export async function scoreFlight(part, { forked = false, whole = true, heard = false } = {}) {
    const project = session.project;
    const samples = takeOf(part);
    const tpart = templatePart(part);
    updatePart(part, { flownTakes: [...(part.flownTakes ?? []), part.takeId].filter(Boolean).slice(-20) });
    if (!project || !samples || !tpart) {
        updatePart(part, { scoring: null });
        return { percent: null, board: null };
    }
    const takeId = (await db.get('parts', part.id))?.takeId ?? null;
    try {
        const beatSeconds = 60 / (project.bpm || 90);
        const startSeconds = part.offsetSeconds + (part.nudgeSeconds || 0);
        const phrases = session.phraseList.map((p) => [p.startBeat, p.endBeat]);
        const track = await trackInWorker(samples, part.sampleRate);
        const score = scoreTake(track, tpart.guide.notes, { beatSeconds, startSeconds, transpose: project.transpose || 0, phrases, timing: audio.latencyEstimated ? 'estimated' : 'measured' });
        if ((await db.get('parts', part.id))?.takeId !== takeId) return { percent: null, board: null }; // deleted meanwhile: nothing of it is kept or sent
        const bleed = bleedCheck(samples, part.sampleRate, { notes: tpart.guide.notes, beatSeconds, startSeconds, track });
        if (score.status !== 'scored' || bleed) {
            updatePart(part, { scoring: null });
            return { percent: null, board: null };
        }
        updatePart(part, { score: { ...scoreSummary(score), takeId }, scoring: null });
        let board = null;
        if (whole && account.me && project.template?.id) {
            board = await submitScore({ templateId: project.template.id, templateVersion: project.template.version, partKey: part.templatePartKey, score: score.percent, keyOffset: project.transpose || 0, guideMuted: !heard, takeId, source: 'flight', paths: forked })
                .catch((error) => {
                    console.info('The flight\'s score was not sent to the board', error?.message ?? error);
                    return null;
                });
        }
        return { percent: score.percent, board };
    } catch (error) {
        console.error('The flight\'s take could not be scored', error);
        updatePart(part, { scoring: null });
        return { percent: null, board: null };
    }
}
