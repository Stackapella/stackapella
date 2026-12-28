// A flight is a take (docs/kite-game-plan.md, "Flight as a take"; Hillel, 2026-12-21: "make sure we build it so any song
// can be used and it acts like any other recording"). Fly the Song sings a library song's part through Sing's own path:
// the app's mic and engine, the song's project (the singer's own copy, else a new one from the template), its part's slot,
// startRecording and finishRecording, so the take is kept, scored by report.js, synced and counted as any Sing take is.
// Nothing here forks that path: it opens the project, sets what's heard for a flight, and reads the live pitch Sing reads.

import { audio, chooseRoute, closeMic, engine, isAppleMobile, looksWireless, openMic, unlock, useEstimate, wirelessListening } from './audio.js';
import { isAi } from './ai-voices.js';
import { api } from './api.js';
import { recordingApplies } from './recorded-guides.js';
import { account } from './stores/account.js';
import { loadCatalogue, versionsFor } from './stores/catalogue.js';
import * as db from './db.js';
import { countMicFailure, micPermission } from './mic-help.js';
import { ears } from './flight-ears.js';
import { mend } from './flight-waits.js';
import { copySinging, ownCopies, singsAs } from './group-songs.js';
import { hasTake } from './practice.js';
import { trackInWorker } from './pitchtrack.js';
import { bleedCheck } from './quality.js';
import { scoreSummary } from './report.js';
import { scoreTake } from './scoring.js';
import { local, session as tab } from './storage.js';
import { takeDeleted } from './stores/cloud.js';
import { deleteProject, loadProjects, projects, saveProject, startFromTemplate } from './stores/projects.js';
import { addMySlot, clearTakeOf, closeSession, finishRecording, followGuide, holdRecording, offerVoices, openSession, readyAhead, savePractice, session, setDrone, setScreen, startRecording, stillUnsaved, takeIdOf, takeOf, templatePart, updatePart, waitingPart } from './stores/session.js';
import { loadTemplate } from './templates.js';

let micError = null;
/** What the browser said when the mic last didn't open for a flight, for the app's own help (mic-help.js); null once it opened. */
export const micRefusal = () => micError;

const SOUND_BACK = 5000; // ms a stopped sound is given to come back: during a call an iPhone's never answers
/** The sound on again; one that was running before and doesn't come back is an error, never a wait for good. The very first may take as long as it needs. */
async function soundOn() {
    if (!engine.ctx || engine.ctx.state === 'running') return unlock();
    let late;
    const never = new Promise((_, refuse) => (late = setTimeout(() => refuse(new DOMException('The sound did not come back', 'InvalidStateError')), SOUND_BACK)));
    try {
        await Promise.race([unlock(), never]);
    } finally {
        clearTimeout(late);
    }
}
/** Whether the mic or the sound was only taken for now, by a call or another app: asking again later is the way, and nothing's wrong with what's allowed. */
export const micTaken = () => ['NotReadableError', 'AbortError', 'InvalidStateError'].includes(micError?.name);
/** The open mic gives nothing at all just now: a call has it, or its own switch is off. */
export const micMuted = () => !!engine.mic?.stream.getAudioTracks()[0]?.muted;

/** The app's mic, opened (a tap's work): resolves to whether it opened. */
export async function openFlightMic() {
    try {
        await soundOn();
        await openMic();
        micError = null;
        await recallListening();
        return !!engine.mic;
    } catch (error) {
        console.warn('The mic could not be opened for a flight', error);
        micError = error;
        countMicFailure(error);
        return false;
    }
}

/**
 * Playing through a speaker, as the singer said (Sing's own question, asked once a visit unless they've said never to ask), this visit or the last; null
 * when they haven't said, or it can't be told that it's still so: then ask. The app's route alone doesn't tell: it's "wired" until someone chooses.
 */
export function onSpeaker() {
    if (kindOf) return kindOf === 'untold' ? null : false;
    if (tab.get(ASKED) || local.get('stackapella.headphones.never')) return audio.route === 'speakers';
    const kept = keptListening();
    return kept?.route === 'speakers' ? true : !kept?.output || doubted ? null : false;
}
const ASKED = 'stackapella.headphones'; // answered this visit, on any screen
const SOUND = 'stackapella.flight.sound'; // the last answer in the game, `{ route, output }`: this device's alone, never sent
let kindOf = null; // they said headphones, and which kind isn't known: 'later' till the mic is open, 'untold' once its names didn't say
let doubted = false; // headphones the last time, and the sound comes out of something else now, or something without a name

/** The last visit's answer, `{ route, output }`, or null when there's none. */
function keptListening() {
    try {
        const kept = JSON.parse(local.get(SOUND) ?? 'null');
        return ['wired', 'bluetooth', 'speakers'].includes(kept?.route) ? kept : null;
    } catch (error) {
        console.info('The last answer is not readable: asked again', error?.message ?? error);
        return null;
    }
}
/** What the sound comes out of, by its name; null where the browser doesn't say (Safari, Firefox) or no mic was allowed yet. */
async function outputName() {
    try {
        const outputs = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'audiooutput' && device.label);
        return (outputs.find((device) => device.deviceId === 'default') ?? outputs[0])?.label ?? null;
    } catch (error) {
        console.info('The sound output is not known', error?.message ?? error);
        return null;
    }
}
// What says a wire for sure. A way out: a PC's or a Mac's own socket, a USB plug (Chrome ends its name with the plug's numbers). A mic: only one that's on a wired headset, by
// Android's and an iPhone's own names; any other wired mic may stand before somebody with Bluetooth in their ears.
const WIRED_OUT = /\bwired\b|\brealtek\b|\busb\b|\([\da-f]{4}:[\da-f]{4}\)$|\bexternal headphones\b/i;
const WIRED_MIC = /^(wired headset|headset microphone)$/i;
/**
 * Which headphones, for one who said headphones: 'bluetooth' or 'wired' where a name says so for certain, what the sound comes out of before the mic; else
 * null, and they're asked. Never a guess: Bluetooth reaches the ear late, and a flight that doesn't reckon with it misses rings that were sung.
 */
export function headphonesNamed({ output = null, mic = null, android = [] } = {}) {
    const wireless = (name) => looksWireless(name, { appleMobile: true }); // an iPhone lent to a Mac as its mic says nothing of the ears
    if (output) {
        if (wireless(output)) return 'bluetooth';
        if (/speaker|altavo|bocina/i.test(output)) return null; // it comes out of a speaker still: they may be about to put them on
        if (WIRED_OUT.test(output)) return 'wired';
    }
    const mics = [mic, ...android].filter(Boolean);
    return mics.some(wireless) ? 'bluetooth' : mics.some((name) => WIRED_MIC.test(name.trim())) ? 'wired' : null;
}
/** Every name an Android phone gives its ways in: those of what's connected now, "Wired headset" or "Bluetooth headset" among them. */
const androidNames = () => (/Android/.test(navigator.userAgent) ? audio.mics.map((mic) => mic.label) : []);

/**
 * Once the mic is open, so the outputs have their names: an answer given this visit is kept with the output it was for; one from another visit is used
 * again. "A speaker" always is. "Headphones" only while the sound still comes out of the same thing, by name: else they're asked, never switched without a
 * word, and never recorded with music out of a speaker (the coordinator's rule, 2026-12-23).
 */
async function recallListening() {
    if (local.get('stackapella.headphones.never')) return;
    const kept = keptListening();
    const output = await outputName();
    if (kindOf) {
        const kind = headphonesNamed({ output, mic: audio.mic?.label, android: androidNames() });
        if (!kind) return void (kindOf = 'untold');
        sayListening(kind);
        return local.set(SOUND, JSON.stringify({ route: kind, output }));
    }
    if (tab.get(ASKED)) {
        if (kept?.route === audio.route && kept.output !== output) local.set(SOUND, JSON.stringify({ route: audio.route, output }));
        return;
    }
    if (!kept) return;
    doubted = kept.route !== 'speakers' && (!output || output !== kept.output);
    if (doubted) return;
    tab.set(ASKED, '1');
    chooseRoute(kept.route);
}
/** What they last said they listen on, 'wired', 'bluetooth' or 'speakers'; null before they've ever said. */
export const heardOn = () => (kindOf ? 'wired' : tab.get(ASKED) || local.get('stackapella.headphones.never') ? audio.route : keptListening()?.route ?? null);

/** They said headphones, and the mic's name didn't tell which kind: that's asked now. */
export const kindUntold = () => kindOf === 'untold';

/** What they said: kept for every screen, and for this visit. 'headphones' alone is kept once it's known which kind: from the names an open mic gives, or by asking. */
export function sayListening(route) {
    kindOf = route === 'headphones' ? 'later' : null;
    if (kindOf) return chooseRoute('wired');
    tab.set(ASKED, '1');
    doubted = false;
    local.set(SOUND, JSON.stringify({ route, output: null })); // the output's name comes with the mic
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
 * flight flies in. `voices`: the real ones it may have under it (everyVoice).
 */
export async function openFlight(template, partKey, shift, voices = []) {
    if (!projects.loaded) await loadProjects();
    let project = copySinging(template);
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
    const fits = ownCopies(template.id).find((project) => (project.transpose ?? 0) === shift && (project.bpm ?? template.tempo) === template.tempo && !project.taste && singsAs(project.template, template));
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
    if (part.unsaved && (await stillUnsaved(part))) return void (await clearTakeOf(part)); // it was never anywhere else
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
    const kept = waitingPart(partId) ?? (await db.get('parts', partId)); // one that isn't saved yet is only on the screen
    if (!kept?.flight || kept.flight.takeId !== kept.takeId) return null;
    if (!projects.loaded) await loadProjects();
    await openSession(kept.projectId);
    const slot = session.parts.find((part) => part.id === partId);
    return slot && takeOf(slot) && slot.flight?.takeId === slot.takeId ? { project: session.project, slot, flight: slot.flight } : null;
}

let before = null; // what's heard on this song, put back after the flight

/**
 * Starts the flight's take: from the song's start with a bar's count-in, the part's slot recording. With headphones the
 * only sound is the song's chords as a drone (every guide off); on a speaker, Sing's rule: the count-in and the starting
 * note, then nothing while they sing. No `slot`: a new part; `chords` false when a friend's own sound has them, `firstNote` to hear that note on
 * headphones too, `octave` semitones from where it's written, where they'll sing it. `guide`: how loud the tune is under them on headphones (flight-guide.js), changed as it goes by
 * `followTune`. `line`, `{ seconds }`: from there on, for practice (flight-again.js): nothing of it is kept, and the take there is stays. `goesOn`: a flight
 * that was held (holdFlight) goes on from there (flight-pause.js, inSeconds), into the same take.
 * `cuts`: where the song waited for them, this recording's own seconds, added to as it goes: taken out of it before it's held or kept.
 */
export async function startFlight(slot, { speaker, chords = true, firstNote = false, octave = 0, guide = 0, line = null, goesOn = null, cuts = null }) {
    if (audio.latencyFrames === null) useEstimate(); // no timing check yet: the browser's own round trip, as Sing takes it (record-setup.js)
    if (session.screen !== 'sing') setScreen('sing'); // sung over their own, from the studio: only then is a guide heard, and the others not
    before = { off: [...session.hearing.off], recordGuide: session.hearing.recordGuide, guideLevel: session.hearing.guideLevel, drone: session.practice?.drone ?? 'off', focus: session.practice?.focus ?? null };
    const tune = !speaker && guide > 0; // heard: their own part's guide, and nobody else's
    session.hearing.off = session.parts.map((part) => part.id).filter((id) => !tune || id !== slot?.id);
    if (tune && session.practice) session.practice.focus = slot?.id ?? null; // its real voice is waited for, whichever part the song was opened for
    followGuide(tune ? guide : 0);
    if (!speaker) await setDrone(chords ? 'chord' : 'off');
    session.rerecordId = slot?.id ?? null;
    if (line) {
        session.patching = { partId: slot.id, plan: null }; // as a line sung again in Sing: finishRecording hands it back and saves nothing
        session.position = line.seconds;
    }
    await readyFlight(slot, { speaker, firstNote, octave, seconds: line?.seconds ?? goesOn?.seconds ?? 0 });
    await startRecording({ fromStart: !line && !goesOn, quiet: !!speaker, countIn: true, firstNote, octave, goesOn, mend: cuts && ((samples, rate, from) => (cuts.length ? mend(samples, rate, cuts, from) : samples)) });
}

/** What `startFlight` needs made and in the engine, a turn of the page at a time: called while the plane is still on the grass, so the first frame of the flight isn't held up by it. */
export const readyFlight = (slot, { speaker, firstNote = false, octave = 0, seconds = 0 }) => readyAhead({ cue: speaker || firstNote ? { slot, octave, seconds } : null });

let keeping = null; // settled once the recording just stopped is held or kept, with nothing of it: leaving waits for it (leaveFlight)
function waitedFor(job) {
    keeping = Promise.allSettled([job]).then(() => null);
    return job;
}

/** The flight stopped where it is, what was sung held for `startFlight({ goesOn })`, or for `endFlight`. */
export const holdFlight = () => waitedFor(holdIt());
async function holdIt() {
    await holdRecording();
    await restore();
}

/**
 * The mic let go of while a flight is held, so its light goes out, but only where having it back is sure to ask nothing and to change nothing: a browser
 * that has said yes for good, and no iPhone or wireless headset, which would switch the sound over. Elsewhere it stays open, and nothing is recorded. `held()`: still so.
 */
export async function restMic(held) {
    if (isAppleMobile() || wirelessListening() || (await micPermission()) !== 'granted') return;
    if (held()) closeMic();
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
 * The real voices that sang this song and may be heard with a flight, by part and by the key each sang in: `[{ partKey, transpose, recording }]`, half steps from
 * the song's own key; every part when no `partKeys` are named. Its own voices are the catalogue's; the others are for the game alone (templates.flightVoices).
 * None when it can't be asked: the app's tone sings the tune then, and nobody goes behind.
 */
export async function everyVoice(template, partKeys = template.parts.map(({ key }) => key)) {
    const asked = await Promise.allSettled([loadCatalogue(), api.templates.flightVoices(template.id)]);
    for (const { reason } of asked) if (reason) console.info('Which real voices there are is not known', reason.message ?? reason);
    // The others are of the notes the song has now: none for a copy whose part has older ones.
    const now = await loadTemplate(template.id).catch(() => null);
    return partKeys.flatMap((partKey) => {
        const found = versionsFor(template.id, partKey);
        const own = found?.versions.find((v) => v.default) ?? found?.versions[0];
        const voices = own && !isAi(own) && recordingApplies({ recording: own, version: found.version, template }) ? [{ partKey, transpose: 0, recording: own }] : [];
        const others = now && !singsAs(now, template, partKey) ? [] : asked[1].value?.data ?? [];
        return [...voices, ...others.filter((voice) => voice.partKey === partKey).map((recording) => ({ partKey, transpose: recording.transpose, recording }))];
    });
}

/** The song's position being heard (seconds, negative in the count-in), or null when it isn't playing. */
export const flightPosition = () => engine.positionSeconds();

/** The moment on the audio clock the song starts, or null when it isn't playing. */
export const songStart = () => (engine.playing ? engine.playing.startTime - engine.playing.fromSeconds : null);

/** Ends the flight and keeps its take, as Sing does: finishRecording's result. Then what's heard is put back. `held`: it may yet go on, and this is what there is of it; `unheard`: nobody was heard in it. */
export const endFlight = (how) => waitedFor(endIt(how));
async function endIt({ interrupted = false, held = false, unheard = false } = {}) {
    const done = await finishRecording({ interrupted, held, unheard });
    session.patching = null; // a line too short to hand back
    await restore();
    return done;
}

async function restore() {
    if (!before || !session.project) return;
    Object.assign(session.hearing, { off: before.off, recordGuide: before.recordGuide, guideLevel: before.guideLevel, noAi: false });
    if (session.practice && session.practice.focus !== before.focus) {
        session.practice.focus = before.focus;
        savePractice(); // the take was saved with it
    }
    if ((session.practice?.drone ?? 'off') !== before.drone) await setDrone(before.drone);
    before = null;
}

/**
 * Leaving: the mic let go of (a recording just stopped has it until its last notes are in: the engine), and the session closed once that recording is kept.
 * A flight left mid-song keeps nothing more than finishRecording kept. `work`: the stops still under way.
 */
export async function leaveFlight(work = null) {
    hearing.close();
    const { openedId, project } = session;
    if (engine.capture && !engine.capture.onEnd) await work; // the stop of what's being recorded may be waiting its turn: the mic is its own till then
    closeMic(); // the browser's mic light goes out, and a phone's sound comes back from the call it was in
    await work;
    await keeping;
    if (session.openedId !== openedId || session.project !== project) return void (before = null); // another song is open by now
    await restore();
    closeSession();
}

/**
 * The flight's take scored as Sing scores a take (scoring.js on the pitch tracked in a worker, the bleed check, report.js's
 * summary kept with the take so it goes up with it), marked as flown. Sent to no leaderboard, daily challenge or anything
 * else that compares people (Hillel, 2026-12-23: a flight doesn't "show all the rings for quicker notes", so it's kept
 * "separate from the competition part"). Resolves to `{ percent }`, null when it couldn't be scored, `music` when that's because the mic heard the music.
 */
export async function scoreFlight(part) {
    const project = session.project;
    const samples = takeOf(part);
    const tpart = templatePart(part);
    updatePart(part, { flownTakes: [...(part.flownTakes ?? []), part.takeId].filter(Boolean).slice(-20) });
    if (!project || !samples || !tpart) {
        updatePart(part, { scoring: null });
        return { percent: null };
    }
    const takeId = await takeIdOf(part);
    try {
        const beatSeconds = 60 / (project.bpm || 90);
        const startSeconds = part.offsetSeconds + (part.nudgeSeconds || 0);
        const phrases = session.phraseList.map((p) => [p.startBeat, p.endBeat]);
        const track = await trackInWorker(samples, part.sampleRate);
        const score = scoreTake(track, tpart.guide.notes, { beatSeconds, startSeconds, transpose: project.transpose || 0, phrases, timing: audio.latencyEstimated ? 'estimated' : 'measured' });
        if ((await takeIdOf(part)) !== takeId) return { percent: null }; // deleted meanwhile: nothing of it is kept or sent
        const bleed = bleedCheck(samples, part.sampleRate, { notes: tpart.guide.notes, beatSeconds, startSeconds, track });
        if (score.status !== 'scored' || bleed) {
            updatePart(part, { scoring: null });
            return { percent: null, music: !!bleed };
        }
        updatePart(part, { score: { ...scoreSummary(score), takeId }, scoring: null });
        return { percent: score.percent };
    } catch (error) {
        console.error('The flight\'s take could not be scored', error);
        updatePart(part, { scoring: null });
        return { percent: null };
    }
}
