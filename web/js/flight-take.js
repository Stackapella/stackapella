// A flight is a take (docs/kite-game-plan.md, "Flight as a take"; Hillel, 2026-12-21: "make sure we build it so any song
// can be used and it acts like any other recording"). Fly the Song sings a library song's part through Sing's own path:
// the app's mic and engine, the song's project (the singer's own copy, else a new one from the template), its part's slot,
// startRecording and finishRecording, so the take is kept, scored by report.js, synced and counted as any Sing take is.
// Nothing here forks that path: it opens the project, sets what's heard for a flight, and reads the live pitch Sing reads.

import { audio, engine, openMic, unlock } from './audio.js';
import { account } from './stores/account.js';
import { submitScore } from './components/boards.js';
import * as db from './db.js';
import { hzToMidi } from './dsp.js';
import { ownCopy } from './group-songs.js';
import { hasTake } from './practice.js';
import { trackFrame, trackInWorker, VOICED_CLARITY } from './pitchtrack.js';
import { bleedCheck } from './quality.js';
import { scoreSummary } from './report.js';
import { scoreTake } from './scoring.js';
import { loadProjects, projects, saveProject, startFromTemplate } from './stores/projects.js';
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

/** Playing through a speaker, as the singer said (Sing's own question); null when they haven't said. */
export const onSpeaker = () => (audio.route ? audio.route === 'speakers' : null);

/**
 * The live pitch now, as Sing reads it for the voice's dot: the engine's input through the pitch tracker. `{ midi, hz,
 * loudness }`, `midi` null when there's no clear pitch.
 */
export function liveReading() {
    const frame = engine.inputFrame();
    if (!frame) return null;
    const reading = trackFrame(frame, engine.sampleRate, { minClarity: 0 });
    const clear = reading.hz > 0 && reading.clarity >= VOICED_CLARITY;
    return { midi: clear ? hzToMidi(reading.hz) : null, hz: clear ? reading.hz : 0, loudness: reading.loudness };
}

/** The input's latency in seconds (the timing check's, or its estimate): a reading is of the song this long ago. */
export const inputLatency = () => (audio.latencyFrames ?? 0) / (engine.sampleRate || 48000);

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

let before = null; // what's heard on this song, put back after the flight

/**
 * Starts the flight's take: from the song's start with a bar's count-in, the part's slot recording. With headphones the
 * only sound is the song's chords as a drone (every guide off); on a speaker, Sing's rule: the count-in and the starting
 * note, then nothing while they sing.
 */
export async function startFlight(slot, { speaker }) {
    before = { off: [...session.hearing.off], recordGuide: session.hearing.recordGuide, drone: session.practice?.drone ?? 'off' };
    session.hearing.off = session.parts.map((part) => part.id);
    session.hearing.recordGuide = false;
    if (!speaker) await setDrone('chord');
    session.rerecordId = slot.id;
    await startRecording({ fromStart: true, quiet: !!speaker, countIn: true });
}

/** The song's position being heard (seconds, negative in the count-in), or null when it isn't playing. */
export const flightPosition = () => engine.positionSeconds();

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
    await restore();
    closeSession();
}

/**
 * The flight's take scored as Sing scores a take (scoring.js on the pitch tracked in a worker, the bleed check, report.js's
 * summary kept with the take so it goes up with it), marked as flown, and, signed in, sent to the part's board on Sing's
 * terms: the guide off, full speed, its key offset, `source: 'flight'`, and `paths` when it took a harmony fork (then not
 * ranked). Resolves to `{ percent, board }` (`percent` null when it couldn't be scored; `board` the board's answer or null).
 */
export async function scoreFlight(part, { forked = false } = {}) {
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
        if (account.me && project.template?.id) {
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
