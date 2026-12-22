// A flight is a take (docs/kite-game-plan.md, "Flight as a take"; Hillel, 2026-12-21: "make sure we build it so any song
// can be used and it acts like any other recording"). Fly the Song sings a library song's part through Sing's own path:
// the app's mic and engine, the song's project (the singer's own copy, else a new one from the template), its part's slot,
// startRecording and finishRecording, so the take is kept, scored by report.js, synced and counted as any Sing take is.
// Nothing here forks that path: it opens the project, sets what's heard for a flight, and reads the live pitch Sing reads.

import { audio, chooseRoute, closeMic, engine, openMic, unlock, useEstimate } from './audio.js';
import { account } from './stores/account.js';
import { submitScore } from './components/boards.js';
import * as db from './db.js';
import { waitingTake } from './choir-take-state.js';
import { ears } from './flight-ears.js';
import { ownCopies, ownCopy } from './group-songs.js';
import { hasTake } from './practice.js';
import { trackInWorker } from './pitchtrack.js';
import { bleedCheck } from './quality.js';
import { scoreSummary } from './report.js';
import { scoreTake } from './scoring.js';
import { local, session as tab } from './storage.js';
import { loadProjects, projects, savePart, saveProject, startFromTemplate } from './stores/projects.js';
import { addMySlot, closeSession, finishRecording, openSession, session, setDrone, startRecording, takeOf, templatePart, updatePart } from './stores/session.js';

/** The app's mic, opened (a tap's work): resolves to whether it opened. */
export async function openFlightMic() {
    await unlock();
    try {
        await openMic();
        return !!engine.mic;
    } catch (error) {
        console.warn('The mic could not be opened for a flight', error);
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
 * flight flies in.
 */
export async function openFlight(template, partKey, shift) {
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
    const slot = session.parts.find((part) => part.templatePartKey === partKey) ?? (await addMySlot(partKey));
    return { project: session.project, slot, shift: session.project.transpose ?? 0 };
}

/**
 * A project for singing freely with a shared flight (flight-friend.js), opened: the singer's own copy of the song when it's in that flight's
 * key and tempo, else a new one in them. The take is a part of its own there, no part of the song's.
 */
export async function openFreeFlight(template, { partKey, shift }) {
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

/**
 * A flight of a song's tune as the recording an AI choir's voice is made from ("Hear yourself as an AI choir" takes it from there: its terms, its
 * check, Make my choir): a project only for that, with a copy of the take. `silent` when it was sung with nothing playing. One already waiting for
 * this song stays as it is.
 */
export async function lendToChoir(template, partId, { shift, silent }) {
    if (!projects.loaded) await loadProjects();
    if (waitingTake(projects.all, template.id)) return;
    const [part, samples] = await Promise.all([db.get('parts', partId), db.getAudio(partId)]);
    if (!part || !samples) throw new Error('The flight has no take any more');
    const project = await startFromTemplate(template, { transpose: shift, renderGuides: false, keyChosen: true, focusKey: part.templatePartKey, choir: { requestId: null, forTemplateId: template.id, noHeadphones: silent, whole: !silent, flown: partId } });
    const slot = (await db.allBy('parts', 'projectId', project.id)).find(({ templatePartKey }) => templatePartKey === part.templatePartKey);
    const { frames, sampleRate, framesPerPeak, peaks, offsetSeconds, nudgeSeconds, recordedAt } = part;
    await savePart({ ...slot, frames, sampleRate, framesPerPeak, peaks, offsetSeconds, nudgeSeconds, recordedAt }, samples);
    await loadProjects();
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
 * note, then nothing while they sing. No `slot`: a new part; `chords` false when a friend's own sound has them.
 */
export async function startFlight(slot, { speaker, chords = true }) {
    if (audio.latencyFrames === null) useEstimate(); // no timing check yet: the browser's own round trip, as Sing takes it (record-setup.js)
    before = { off: [...session.hearing.off], recordGuide: session.hearing.recordGuide, drone: session.practice?.drone ?? 'off' };
    session.hearing.off = session.parts.map((part) => part.id);
    session.hearing.recordGuide = false;
    if (!speaker) await setDrone(chords ? 'chord' : 'off');
    session.rerecordId = slot?.id ?? null;
    await startRecording({ fromStart: true, quiet: !!speaker, countIn: true });
}

/** The song's position being heard (seconds, negative in the count-in), or null when it isn't playing. */
export const flightPosition = () => engine.positionSeconds();

/** The moment on the audio clock the song starts, or null when it isn't playing. */
export const songStart = () => (engine.playing ? engine.playing.startTime - engine.playing.fromSeconds : null);

/** Ends the flight and keeps its take, as Sing does: finishRecording's result. Then what's heard is put back. */
export async function endFlight({ interrupted = false } = {}) {
    const done = await finishRecording({ interrupted });
    await restore();
    return done;
}

async function restore() {
    if (!before || !session.project) return;
    session.hearing.off = before.off;
    session.hearing.recordGuide = before.recordGuide;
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
 * terms: the guide off, full speed, its key offset, `source: 'flight'`, and `paths` when it took a harmony fork (then not
 * ranked). Resolves to `{ percent, board }` (`percent` null when it couldn't be scored; `board` the board's answer or null).
 * `whole` false: the flight was cut short, so its score is kept with the take and sent nowhere.
 */
export async function scoreFlight(part, { forked = false, whole = true } = {}) {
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
        const bleed = bleedCheck(samples, part.sampleRate, { notes: tpart.guide.notes, beatSeconds, startSeconds, track });
        if (score.status !== 'scored' || bleed) {
            updatePart(part, { scoring: null });
            return { percent: null, board: null };
        }
        updatePart(part, { score: { ...scoreSummary(score), takeId }, scoring: null });
        let board = null;
        if (whole && account.me && project.template?.id) {
            board = await submitScore({ templateId: project.template.id, templateVersion: project.template.version, partKey: part.templatePartKey, score: score.percent, keyOffset: project.transpose || 0, guideMuted: true, takeId, source: 'flight', paths: forked })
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
