// The audio session for the open project: loading it, its guides, the mix, the transport,
// practice and recording. Shared by the studio and the Sing screens (docs/singing-ux-plan.md,
// "A shared session store"), so both play, practise and record the same way. It holds no words
// and no dialogs: a screen asks it to act, and words what happened (finishRecording returns an
// outcome rather than showing a message).
//
// One project is open at a time: openSession(id) loads it, closeSession() stops everything.
// Everything audible is scheduled by the engine on the audio clock; the tick loop only reads the
// position for the screen.

import { addSung, flushSung } from '../voice-day.js';
import { computed, markRaw, reactive, shallowReactive, toRaw, watch } from 'vue';
import * as db from '../db.js';
import { countWeekOne, first, weekOneTakeSeconds } from '../funnel.js';
import { arrivalSong } from '../already-sing.js';
import { audio, engine, estimateCorrection, leadSeconds, onTimingMeasured, tookTake, unlock } from '../audio.js';
import { click, FRAMES_PER_PEAK, isSilent, peaks as toPeaks, suggestTranspose } from '../dsp.js';
import { liveSession, notSaved } from './session-live.js';
import { renderDroneNotes, renderGuide } from '../guides.js';
import { styleOf } from '../band-style.js';
import { lazyView } from '../lazy.js';
import { guideKey, loadRecordedGuide, mixVoices, recordingApplies } from '../recorded-guides.js';
import { catalogue, loadCatalogue, versionsFor } from './catalogue.js';
import { t } from '../i18n.js';
import { BACKING, DRONE, GUIDE_LEVELS, guideId, hasTake, nextSlot, PRACTICE_DEFAULTS, SPEAKERS_UNDER, trackLevels, voiceLevels, withClicks } from '../practice.js';
import { clearTake, deletedHere, deleteKeptTake, deletePart, makeSlot, openProject, saveLateTake, savePart, saveProject, useKeptTake, wholeSong } from './projects.js';
import { renderPart } from '../synth.js';
import { droneNotes } from '../drone.js';
import { lengthBeats, lyricLines, partsFor, phrases as templatePhrases } from '../templates.js';
import { beatsPerBar, defaultPartName, PART_COLORS, transposeKey } from '../theme.js';
import { aTurn } from '../../engine/engine.js';
import { barAt } from '../bars.js';
import { dismissSaidBy, toast } from '../components/ui.js';
import { earn, learning, practised } from './learning.js';
import { onCloudChange, refreshShared, tellSongOpen } from './cloud.js';
import { account, configKnown } from './account.js';
import { mayChangePart, staysOnDevice } from '../sync.js';
import { DELETED } from '../choir-take-state.js';
import { FADE_SECONDS, joinOn, joinPoints, matchGain, soundsDifferent, splice } from '../patch.js';
import { heardSpan, lineUp, trimmedSamples, trimsOf } from '../trim.js';
import { softened, softenedCopy } from '../soften-breaths.js';
import { trackContour, trackPart, trackPeaks } from '../share.js';
import { compress, DEFAULT_ROOM, impulseResponse, levelGains, limit, polishRender, ROOMS, spread } from '../polish.js';
import { prefs } from './prefs.js';
import { local, session as tabStorage } from '../storage.js';
import { takeBegun } from '../choir-steps.js';
import { count, sangBack, tried } from '../usage.js';
import { countAiHeard, isAi } from '../ai-voices.js';
import { choirVoices, countChoir, joinFor, loadOwnChoir } from '../own-choir.js';
import { keptIn } from '../unit-song.js';
import { playing } from '../play-along.js';

export const GUIDE_PEAKS_RATE = 48000; // guide outlines are made at 48 kHz (stores/projects.js)
export { FRAMES_PER_PEAK };

export const session = reactive({
    screen: 'sing', // 'sing' (practising) or 'studio' (mixing): setScreen()
    reloads: 0, // counts openings again with another device's change (screens holding a part re-find it)
    patching: null, // re-singing a phrase: { partId, plan } while it's recorded (prepareResing)
    openedId: null, // the project being opened or open
    project: null,
    parts: [],
    missing: false,
    saving: 0,
    position: 0,
    playing: false,
    recording: false,
    countInBeats: 0, // how many clicks the count-in has
    countIn: null, // the count-in's beat of the bar now (1 to the meter's last), counting up with its click
    recordFrom: 0,
    live: null, // the take being recorded: { peaks, count, color, name }
    rerecordId: null,
    guideHeard: false, // your guide played during the last take (for the boards)
    inReview: false, // Sing's Just recorded is open (Polished applies there)
    reviewing: false, // the review is playing your take with the others (never saved into practice)
    reviewOnly: null, // a part's id: the review plays that take alone (a choir clip's take, heard without the others)
    hearing: { off: [], guideLevel: GUIDE_LEVELS.medium, recordGuide: false }, // What you hear (per song on this device, never in the project)
    phase: null, // what the engine is playing: count-in, play, loop, listen, cue, turn
    preparing: false, // guides being rendered
    guidesVersion: 0,
    busy: false,
    starting: false, // a Play or a recording getting audio and the guides ready (ready())
    // Per slot id, what its guide is: { kind: 'real' | 'synth' | 'own' (a beta singer's earlier take) | 'other' (another singer's, accepted), credit, offered } (offered: a real
    // voice exists but the synth plays, for `why`: 'key', 'speed', 'version', 'chosen' or 'failed').
    guideVoices: {},
});
// The rest of the app reads it from here (session-live.js), so lesson 1 never has to load this store.
liveSession.value = session;

// Not reactive: big audio, timers and handles.
const kept = {
    singingFrom: null, // performance.now() when playing or recording began, for the weekly goal
    stops: 0, // counted at each Stop and each song closed, so a Play still getting ready knows it was called off (readyToPlay)
    takeComing: false, // a recording is getting ready (startRecording)
    singer: null, // who was signed in as the recording began, { me, mark }: the take is theirs, though they're signed out in another tab before its end
    samples: new Map(), // part id -> its take's samples
    guides: new Map(), // slot id -> rendered guide samples
    guideRates: new Map(), // slot id -> the sample rate its guide was rendered at (a render in progress mixes two)
    guidesKey: null,
    cue: null, // the starting note of the take to come, made ahead: `{ key, samples }` (readyAhead)
    rung: null, // the tempo ladder's next speed, rendered ahead ({ id, speed, ready, result })
    guidesReady: null,
    guidesRate: null,
    drone: null, // the drone's samples (docs/tune-chord-plan.md), at the guides' rate and speed
    droneMode: null, // the kind they are ('key' or 'chord')
    guideOffsets: new Map(), // slot id -> where its guide starts, in seconds (a real voice can start late)
    earlier: new Map(), // a beta project's: part key -> the singer's own earlier take of it, played as its guide (js/earlier-takes.js)
    earlierComing: null, // those still on their way from the server
    flightVoices: null, // the voices a flight of Fly the Song may have under it, by the key each was sung in: `{ partKey, voices: [{ transpose, recording }] }` (offerVoices)
    failedVoices: new Set(), // real voices' URLs that didn't load this time (offline): retried when online
    rendering: 0, // renders in flight (an open-time one and a Play-time one can overlap)
    sung: null, // a take held where it was stopped, `{ samples, sampleRate, from }` (holdRecording), and how it's being gone on with
    goesOn: null,
    closed: null, // the saves made as the last song was closed
    reading: null, // the last song opened, being read off the device
    finishing: null, // the take stopped and on its way in, to be kept (stopRecorder): leaving doesn't drop that one
    mend: null, // what's done to what is being recorded before it's joined to anything or kept (startRecording)
    frame: 0,
    wakeLock: null,
    practiceTimer: 0,
    partSaves: new Map(), // part -> its pending save's timer
    dropped: new Set(), // ids of parts deleted: a change made to one since is never saved, or it would be back without its sound
    reloadAfter: false, // another device changed the open project while it played: open it again on stop
    trimSettle: 0, // a trim drag settling before its take is placed and saved
};

/** True while project `id` is still the open one: async work checks it after every wait. */
function stillOpen(id) {
    return session.openedId === id && !!session.project;
}

Object.assign(session, {
    isTemplate: computed(() => !!session.project?.template),
    practice: computed(() => (session.isTemplate ? session.project.practice : null)),
    focusPart: computed(() => (session.practice?.focus ? session.parts.find((p) => p.id === session.practice.focus) ?? null : null)),
    anySolo: computed(() => session.parts.some((p) => p.solo)),
    // Slow practice plays the whole song slower: the guides, the words, the loops and the clicks.
    speed: computed(() => (session.isTemplate ? session.practice?.speed ?? 1 : 1)),
    tempo: computed(() => (session.project?.bpm || 90) * session.speed),
    beatSeconds: computed(() => 60 / session.tempo),
    pickup: computed(() => session.project?.template?.pickupBeats ?? 0),
    contentLength: computed(() => session.parts.reduce((max, p) => Math.max(max, p.frames > 0 ? heardSpan(p).to : 0, p.guideSeconds ?? 0), 0)),
    sections: computed(() => (session.isTemplate ? session.project.template.sections.map((s) => ({ name: s.name, startSeconds: s.startBeat * session.beatSeconds, endSeconds: s.endBeat * session.beatSeconds })) : [])),
    phraseList: computed(() => (session.isTemplate ? templatePhrases(session.project.template).map((p) => ({ ...p, startSeconds: p.startBeat * session.beatSeconds, endSeconds: p.endBeat * session.beatSeconds })) : [])),
    focusLines: computed(() => {
        const part = session.focusPart && templatePart(session.focusPart);
        if (!part) return [];
        return lyricLines(part, session.project.template.parts).map((line) => ({
            ...line,
            startSeconds: line.startBeat * session.beatSeconds,
            endSeconds: line.endBeat * session.beatSeconds,
            syllables: line.syllables.map((s) => ({ ...s, seconds: s.beat * session.beatSeconds })),
        }));
    }),
    slotCount: computed(() => session.parts.filter((p) => p.templatePartKey).length),
    progress: computed(() => {
        const slots = session.parts.filter((p) => p.templatePartKey);
        return { done: slots.filter(hasTake).length, total: slots.length };
    }),
});

// ---- Opening and closing ------------------------------------------------------------------------

/** Loads project `id` (its parts and takes) and starts rendering its guides. */
// Another device changed the open project: it opens again with their change (after playing or
// recording, never in the middle), so a later save here can't overwrite it.
tellSongOpen((id) => session.openedId === id || [...unsaved.values()].some(({ part }) => part.projectId === id));
onCloudChange((changes) => {
    const id = session.openedId;
    if (!id || !changes.some((c) => c.id === id || c.projectId === id)) return;
    if (session.recording || session.playing || session.busy || kept.takeComing) kept.reloadAfter = true; // opened again, it would forget which part is to be recorded
    else reloadFromCloud();
});

// Someone else signed in while a song of the last one's is open here: whatever is still saved of it is theirs, in their account alone (js/sync.js).
watch(() => account.me?.id, (now, was) => {
    const project = session.project;
    if (was && now !== was && project && !project.accountId && !project.shared && !staysOnDevice(project)) project.accountId = was;
}, { flush: 'sync' });

/** The open project opened again, with what's on the device now. */
async function reloadOpened() {
    kept.reloadAfter = false;
    if (!session.openedId) return false;
    engine.projectId = null; // the takes load again (a plain project's key doesn't change)
    await openSession(session.openedId, { refresh: false });
    session.reloads++; // screens holding a part (a dialog, Just recorded) take the new one
    return true;
}

async function reloadFromCloud() {
    if (!(await reloadOpened())) return;
    toast(session.project?.shared ? t('together.updated') : t('cloud.updated'));
}

// A friend's project comes up to date when the app comes back to the front.
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && session.project?.shared && !session.project.shared.removed) refreshShared(session.openedId);
});

export async function openSession(id, { refresh = true } = {}) {
    closeSession();
    kept.singer = null;
    session.openedId = id;
    await wholeSong(id).catch((error) => console.warn('The whole song was not put in', error)); // a guest's first phrase, signed in now
    const writing = [...unsaved.values()].filter(({ part, saving }) => saving && part.projectId === id).map(({ saving }) => saving);
    if (writing.length) await Promise.race([Promise.all(writing), new Promise((resolve) => setTimeout(resolve, 1500))]); // a take tried again as it was closed
    const opened = await (kept.reading = openProject(id));
    if (session.openedId !== id) return; // another project was opened meanwhile
    if (!opened) {
        session.missing = true;
        return;
    }
    session.project = opened.project;
    // A friend's project: what the others sang since, fetched now (it opens again if anything changed).
    if (refresh && opened.project.shared && !opened.project.shared.removed) refreshShared(id);
    session.parts = opened.parts.map((part) => ({ ...part, peaks: part.peaks ? markRaw(part.peaks) : null, guidePeaks: part.guidePeaks ? markRaw(part.guidePeaks) : null }));
    // A song just started keeps no guide outline yet (stores/projects.js startFromTemplate leaves it to this session's
    // render): the first render keeps it, for Home's thumbnail.
    unoutlined = new Set(opened.parts.filter((part) => part.templatePartKey && !part.guidePeaks).map((part) => part.id));
    kept.samples = opened.samples;
    showUnsaved();
    if (session.project.beta) {
        holdBetaKey(session.project);
        await loadEarlier(id);
        if (session.openedId !== id) return;
    }
    if (session.project.template) {
        // withOthers and compare were once saved by the review's listening: they follow the way you sing now.
        session.project.practice = { ...PRACTICE_DEFAULTS, ...session.project.practice, withOthers: false, compare: false };
        // Real voices come from the catalogue, and whether AI voices are on from auth.config (js/ai-voices.js): wait a moment
        // for both, then go with what's known.
        // A choir of their own (js/own-choir.js) waits for its parts too, once the switch is known.
        const choir = session.project.choir ? configKnown().then(() => loadOwnChoir()) : null;
        await Promise.race([Promise.all([loadCatalogue(), configKnown(), choir]), new Promise((resolve) => setTimeout(resolve, 1500))]);
        if (session.openedId !== id) return;
        prepareGuides(engine.unlocked ? engine.sampleRate : GUIDE_PEAKS_RATE);
    }
}

/** A part a singer was asked for is sung in the key it was asked for in: nothing else in the app moves it. */
function holdBetaKey(project) {
    project.transpose = project.beta.transpose ?? 0;
    if (project.template) project.key = transposeKey(project.template.key, project.transpose);
}

const EARLIER_WAIT_MS = 8000; // the longest a Play waits for an earlier take still on its way

/** A beta project's earlier takes: this device's at once, then the ones sent from elsewhere and another singer's, as they come. */
async function loadEarlier(id) {
    const earlier = session.project.beta.earlier ?? [];
    // Another singer's are only ever for a part in another key than the song's (its own has its real voices).
    const others = !!session.project.transpose;
    if (!earlier.length && !others) return;
    try {
        const { takesHere, takesSent } = await import('../earlier-takes.js');
        const here = await takesHere(session.project);
        if (!stillOpen(id)) return;
        kept.earlier = here;
        const elsewhere = earlier.filter((e) => !here.has(e.partKey));
        if (!elsewhere.length && !others) return;
        const coming = takesSent(session.project, elsewhere, { here }).then((sent) => {
            if (!stillOpen(id) || !sent.size) return;
            kept.earlier = new Map([...here, ...sent]);
            // Drawn and named now; the engine takes them at the next Play (ready()).
            if (!session.recording) return prepareGuides(engine.unlocked ? engine.sampleRate : GUIDE_PEAKS_RATE);
        }).catch((error) => console.warn('The earlier takes did not load: their guides play', error)).finally(() => {
            if (kept.earlierComing === coming) kept.earlierComing = null;
        });
        kept.earlierComing = coming;
    } catch (error) {
        console.warn('The earlier takes were not read: their guides play', error);
    }
}

/** The singer's own earlier take in a slot, or another singer's, in place of its guide: at full speed only, as it was sung. */
function earlierTake(slot, speed = session.practice?.speed ?? 1) {
    if (!session.project.beta || speed !== 1 || slot.templatePartKey === session.project.beta.partKey) return null;
    return kept.earlier.get(slot.templatePartKey) ?? null;
}

/**
 * Stops playback or recording (a recording in progress is dropped; one just stopped, still on its way in, is
 * kept by finishRecording all the same) and forgets the project. Saves still waiting (a slider's, a practice change)
 * are made at once; the promise is theirs.
 */
export function closeSession() {
    kept.stops++; // a Play still getting ready never sounds in the song opened next, nor in this one opened again
    // Left while playing (Back, a lesson's Back to the lesson): the run so far still counts, toward the goal and the
    // lesson's step (it was lost before: Sentry-free, but the free course's 4-words had 12 starts and 1 finish).
    if (session.playing && (!session.recording || kept.finishing)) doneSinging();
    const saves = [];
    for (const [part, timer] of kept.partSaves) {
        clearTimeout(timer);
        saves.push(saveSettings(part));
    }
    kept.partSaves.clear();
    for (const [partId, { part }] of unsaved) if (part.projectId === session.project?.id) saves.push(saveUnsaved(partId));
    if (kept.practiceTimer || saves.length) {
        clearTimeout(kept.practiceTimer);
        saves.push(persist(async () => {})); // the project too, before it goes
    }
    kept.practiceTimer = 0;
    cancelAnimationFrame(kept.frame);
    if (session.playing) {
        if (kept.finishing) engine.letCaptureEnd();
        else engine.cancelCapture();
        engine.stop();
    }
    kept.finishing = null;
    kept.reloadAfter = false; // it was this song's: the next one opened is read off the device anyway
    kept.wakeLock?.release().catch((error) => console.info('The wake lock was already gone', error));
    Object.assign(session, { openedId: null, project: null, parts: [], missing: false, position: 0, playing: false, recording: false, countIn: null, recordFrom: 0, live: null, rerecordId: null, inReview: false, reviewing: false, reviewOnly: null, hearing: { off: [], guideLevel: GUIDE_LEVELS.medium, recordGuide: false }, phase: null, preparing: false, busy: false, starting: false });
    kept.samples = new Map();
    kept.guides = new Map();
    kept.guideRates = new Map();
    kept.cue = null;
    kept.guidesKey = null;
    kept.flightVoices = null; // the flight's, never Sing's
    kept.rung = null;
    kept.sung = kept.goesOn = kept.mend = null; // a take held (holdRecording)
    kept.guidesReady = null;
    kept.guideOffsets = new Map();
    kept.earlier = new Map();
    kept.earlierComing = null;
    kept.failedVoices = new Set();
    session.guideVoices = {};
    return (kept.closed = Promise.all(saves));
}

// ---- The engine and saving ----------------------------------------------------------------------

/** A part's spread for Make it sound good: by its place among the parts heard, the lowest in the middle. */
function partSpread(part, all) {
    const heard = session.parts.filter((p) => all.get(p.id)?.audible || all.get(guideId(p.id))?.audible);
    const index = heard.indexOf(part);
    return index < 0 ? 0 : spread(index, heard.length);
}

/** Whether this part is the song's melody (Make it sound good puts it a little forward). */
function isMelody(part) {
    return !!part.templatePartKey && !!session.project?.template?.parts.find((p) => p.key === part.templatePartKey)?.melody;
}

/**
 * Whether a part's take can have its breaths softened: it has a take, and its part of the song has notes to tell the
 * breaths by (their gaps). A part nobody wrote, in a song made from nothing, has none: the switch isn't offered.
 */
export function canSoftenBreaths(part) {
    return kept.samples.has(part.id) && (templatePart(part)?.guide?.notes?.length ?? 0) > 0;
}

// Each take's softened copy, made once for the take and where it sits (a WeakMap by the take's own samples).
const softTakes = new WeakMap();

/**
 * A take as it's heard and exported: with its part's "Soften breaths" on (part.softBreaths; Hillel, 2026-11-16: "own
 * takes optional"), a copy with the breaths softened (js/soften-breaths.js), the gaps placed by where the take sits in
 * the song (its offset and its nudge); else the take itself, the very same samples, so with the switch off nothing
 * changes anywhere. The take as recorded (kept.samples) is never changed: scoring, re-singing and saving read that.
 */
function heardTake(part, samples = kept.samples.get(part.id)) {
    const how = softening(part, samples);
    if (!how) return samples;
    const made = softTakes.get(samples);
    if (made?.key === how.key) return made.samples;
    // Not made ahead (softenTake): made here, at once.
    const soft = softened(samples, part.sampleRate, how.notes, how.secondsPerBeat, how.offset);
    softTakes.set(samples, { key: how.key, samples: soft });
    return soft;
}

/** How a part's take is softened, or null when it isn't: its notes, the song's seconds a beat, where the take sits, and a key for all of it. */
function softening(part, samples) {
    if (!part.softBreaths || !samples) return null;
    const notes = templatePart(part)?.guide?.notes;
    if (!notes?.length) return null;
    const secondsPerBeat = 60 / (session.project?.bpm || 90);
    const offset = part.offsetSeconds + (part.nudgeSeconds || 0);
    return { notes, secondsPerBeat, offset, key: `${part.sampleRate}|${secondsPerBeat}|${offset}|${templatePart(part).key}` };
}

/**
 * A part's softened take made ahead, off the main thread (js/soften-worker.js), so whoever plays or exports it next
 * finds it ready (heardTake): before the engine takes the project's takes, and when the switch or the timing changes.
 */
async function softenTake(part) {
    const samples = kept.samples.get(part.id);
    const how = softening(part, samples);
    if (!how || softTakes.get(samples)?.key === how.key) return;
    const soft = await softenedCopy(samples, part.sampleRate, how.notes, how.secondsPerBeat, how.offset);
    softTakes.set(samples, { key: how.key, samples: soft });
}

// Every take's change of how it's heard, in turn: a file made right after the switch waits for it (renderMix).
let takesHeard = Promise.resolve();

/** A part's take put into the engine again, as it's heard now (its breaths softened or not), where the engine has the project. */
function reloadTake(part) {
    takesHeard = takesHeard.then(async () => {
        await softenTake(part);
        const samples = kept.samples.get(part.id);
        if (samples && engine.projectId?.startsWith(session.project?.id)) engine.setPart(part.id, engineSamples(part, samples), part.sampleRate, voiceMix(part.id));
    }).catch((error) => console.warn('A take could not be put back as it is heard now', error)); // i18n-ignore
    return takesHeard;
}

/**
 * What the engine plays for a take: its kept stretch (the trims), and with Hear it polished on,
 * levelled and gently compressed as Make it sound good does (the take itself stays dry).
 */
function engineSamples(part, samples) {
    const stretch = trimmedSamples(heardTake(part, samples), part.sampleRate, trimsOf(part));
    if (!polishedNow()) return stretch;
    const [gain] = levelGains([{ samples: stretch, sampleRate: part.sampleRate, melody: isMelody(part) }]);
    return compress(stretch.map((v) => v * gain), part.sampleRate);
}

/** Hear it polished: the takes levelled and in the room, as they'll sound when shared. */
export async function setHearPolished(on) {
    prefs.hearPolished = on;
    const playing = session.playing && !session.recording;
    if (playing) await stopPlayback();
    applyRoom();
    engine.projectId = null; // every take loads again, polished or not
    if (session.project && (await (playing ? readyToPlay() : ready())) && playing) startPlayback();
}

/** Polished plays in the studio and Sing's review; Sing's practice and recording stay dry. */
function polishedNow() {
    return prefs.hearPolished && (session.screen !== 'sing' || session.inReview);
}

/** Sing's review opened or closed: Polished (if on) comes or goes with it. */
export function setInReview(on) {
    if (session.inReview === on) return;
    session.inReview = on;
    if (!prefs.hearPolished) return;
    applyRoom();
    engine.projectId = null; // the takes load again, polished or dry, when they next play
}

function applyRoom() {
    if (!engine.ctx) return;
    const room = polishedNow() ? prefs.room ?? DEFAULT_ROOM : 'dry';
    engine.setRoom(impulseResponse(room, engine.sampleRate), ROOMS[room]?.wet ?? 0);
}

/** Unlocks audio (from the click) and loads this project's takes and guides into the engine. */
export async function ready() {
    // `starting` while a Play or a recording waits for audio and the guides: its disc shows it at once (Hillel, 2026-11-12:
    // "make sure there is instant feedback if we need to load"). Counted, as calls overlap.
    kept.readying = (kept.readying ?? 0) + 1;
    session.starting = true;
    try {
        return await readyNow();
    } finally {
        kept.readying--;
        session.starting = kept.readying > 0;
    }
}

/**
 * Ready, and still wanted: false when Stop was pressed (or the song closed) while the guides were made ready, so the sound never
 * starts by itself after a Stop; and false once a take has begun or is about to, whichever was pressed first: playing over it
 * would lose it. Everything that plays once ready asks this.
 */
async function readyToPlay() {
    const stops = kept.stops;
    return (await ready()) && kept.stops === stops && !session.recording && !kept.takeComing;
}

async function readyNow() {
    const id = session.openedId;
    await unlock();
    if (session.isTemplate) {
        // An earlier take of the singer's own, still on its way: waited for, a while, so this part is sung against it.
        if (kept.earlierComing) await Promise.race([kept.earlierComing, new Promise((resolve) => setTimeout(resolve, EARLIER_WAIT_MS))]);
        // The newest render: one that gave way to a newer (the catalogue arrived mid-render and changed the key) ends early with
        // only your part kept, and loading then played a saved solo's part as silence until the next Play (studio_solo, 2026-11-23).
        let waited;
        do {
            waited = prepareGuides(engine.sampleRate);
            await waited;
        } while (waited !== kept.guidesReady && stillOpen(id));
        // Your own part plays in its real voice from the first note: wait for it alone, never for the others (renderGuides).
        const focus = session.practice?.focus;
        while (focus && session.guideVoices[focus]?.loading && kept.arrival && stillOpen(id)) await kept.arrival;
    }
    if (!stillOpen(id)) return false;
    const loaded = `${session.project.id}:${session.guidesVersion}`;
    if (engine.projectId !== loaded) {
        // Takes whose breaths are softened are made ready first, off the main thread (softenTake).
        await Promise.all(session.parts.map(softenTake));
        if (!stillOpen(id)) return false;
        applyRoom();
        [...engine.parts.keys()].forEach((id) => engine.removePart(id));
        for (const [id, samples, sampleRate] of soundsNow()) engine.setPart(id, samples, sampleRate, voiceMix(id));
        engine.projectId = loaded;
    }
    syncMix();
    return true;
}

/** All the engine plays of the open project, `[id, samples, sampleRate]`, each made only when it's asked for. */
function* soundsNow() {
    for (const part of session.parts) {
        const samples = kept.samples.get(part.id);
        if (samples) yield [part.id, engineSamples(part, samples), part.sampleRate];
        const guide = kept.guides.get(part.id);
        // At its own rate: a render still going keeps each guide as it's done, before kept.guidesRate is set (it was
        // null mid-render, and an AudioBuffer of rate 0 threw; frontend2's finish-line audit, 2026-11-13).
        if (guide) yield [guideId(part.id), guide, kept.guideRates.get(part.id) ?? kept.guidesRate ?? engine.sampleRate];
    }
    if (kept.backing) yield [BACKING, kept.backing, kept.guidesRate ?? engine.sampleRate];
    if (kept.drone) yield [DRONE, kept.drone, kept.guidesRate ?? engine.sampleRate];
}

/**
 * What `ready()` and a recording's start would do in one go, done before it a turn of the page at a time, so a picture that moves isn't held up (Fly the
 * Song's first frame): each sound the engine hasn't got yet put into it, and with `cue`, `{ slot, octave, seconds }`, the starting note of a take from there made.
 * Nothing sounds and nothing is recorded. What changes later (the key, a voice arrived, the mic's rate) is made then, as without this; called again, only that is.
 */
export async function readyAhead({ cue = null } = {}) {
    const id = session.openedId;
    if (!session.isTemplate || !engine.unlocked || polishedNow() || kept.earlierComing) return;
    const mayStill = () => stillOpen(id) && !session.playing && !session.recording && !polishedNow() && kept.guidesKey === guidesKey(engine.sampleRate);
    await prepareGuides(engine.sampleRate);
    const focus = session.practice?.focus;
    while (focus && session.guideVoices[focus]?.loading && kept.arrival && stillOpen(id)) await kept.arrival;
    if (!stillOpen(id)) return;
    await Promise.all(session.parts.map(softenTake));
    /** The next sound the engine hasn't got; what it has and is no longer wanted is let go first, so there's never more of them at once than `ready()` has. */
    const nextOne = () => {
        const held = new Set();
        let next = null;
        for (const sound of soundsNow()) {
            if (engine.holds(...sound)) held.add(sound[0]);
            else next ??= sound;
        }
        for (const one of [...engine.parts.keys()]) if (!held.has(one)) engine.removePart(one);
        return next;
    };
    while (mayStill() && engine.projectId !== `${id}:${session.guidesVersion}`) {
        engine.projectId = null; // only part of it is in: whoever plays meanwhile loads it whole
        if (nextOne()) {
            await aTurn();
            const next = mayStill() && nextOne(); // looked for again: it may have changed, or been put in by another
            if (next) engine.setPart(...next, voiceMix(next[0]));
            continue;
        }
        applyRoom();
        engine.projectId = `${id}:${session.guidesVersion}`;
    }
    if (!cue) return;
    await aTurn();
    if (mayStill()) startCue(barAtSeconds(cue.seconds).oneBar, cue.slot, cue.octave, { from: cue.seconds, ahead: true });
}

/** The bar a recording from `seconds` counts in with, and what beats it has: 2/4 counts four, over two bars. */
function barAtSeconds(seconds) {
    const perBar = beatsPerBar(barAt(metreSong(), Math.round(seconds / session.beatSeconds)).timeSignature);
    return { perBar, oneBar: perBar === 2 ? 4 : perBar };
}

/**
 * Readies the guides at this sample rate and key, if not done already: a part's real voice where it
 * applies (docs/beta-singers-plan.md), otherwise the synth, rendered in a worker.
 */
export function prepareGuides(sampleRate) {
    if (!session.project) return Promise.resolve(); // closed meanwhile (left before it finished opening)
    const key = guidesKey(sampleRate);
    if (kept.guidesKey === key) return kept.guidesReady; // done, or still rendering: wait for it
    kept.guidesKey = key;
    kept.guidesReady = renderGuides(key, sampleRate);
    return kept.guidesReady;
}

/** What the guides are rendered for: the project, the rate, the key, the speed, the voices and the chords. */
function guidesKey(sampleRate) {
    const voices = session.parts.filter((p) => p.templatePartKey).map((p) => {
        const own = earlierTake(p);
        if (own) return `${p.templatePartKey}=own:${own.id}`;
        const urls = voiceChoice(p).recordings.map((r) => (kept.failedVoices.has(r.url) ? `${r.url}:failed` : r.url));
        return `${p.templatePartKey}=${urls.length ? urls.join('+') : 'synth'}`;
    }).join(',');
    const chords = session.project.template?.chords?.length ? styleOf(session.practice?.chordsSound) : 'none';
    // The speed too: a slower practice voice (and chords) render again, at that speed. And whether the catalogue had come: a
    // render made before it (Sing waits 1.5 s, and your part renders first) is made again once it's here, so each part's
    // voice says what it is and why (real_key: a moved key's synth says 'key').
    return `${session.openedId}:${sampleRate}:${session.project.transpose || 0}:${session.practice?.speed ?? 1}:${voices}:${chords}:${catalogue.loaded ? 'catalogue' : 'none'}`;
}

/**
 * A part's chosen voices, as stored: a list of version ids (one today; several for the choir), with
 * "synth" for the practice voice; empty means the default. Older projects kept 'real' or 'synth'.
 */
export function chosenVoices(practice, partKey) {
    const kept = practice?.voices?.[partKey];
    if (kept === 'synth') return ['synth'];
    return Array.isArray(kept) ? kept : [];
}

/**
 * What a slot's guide should be: the chosen real voices (else the default) when they apply, with the
 * reason when one exists but the synth plays instead. `versions` are every voice on offer.
 */
function voiceChoice(slot, speed = session.practice?.speed ?? 1) {
    const template = session.project.template;
    const flown = flightVoice(slot, speed);
    if (flown) return { recordings: [flown], why: null, credit: flown.credit, credits: [flown.credit], ai: false, aiBasedOn: null, choir: false, versions: [flown], chosen: [flown.id] };
    // A choir project (js/own-choir.js) plays the parts made from the singer's own singing, once they're ready.
    const found = session.project.beta ? betaVoice(slot) : session.project.choir && !joinFor(session.project.id) ? choirVoices(session.project, slot.templatePartKey) : versionsFor(template.id, slot.templatePartKey);
    if (!found) return { recordings: [], why: null, credit: null, ai: false, aiBasedOn: null, choir: false, versions: [], chosen: [] };
    const transpose = session.project.transpose || 0;
    const chosen = chosenVoices(session.practice, slot.templatePartKey);
    const synth = chosen.includes('synth');
    // Ids no longer published drop out; with none left, the default.
    let picked = chosen.map((id) => found.versions.find((v) => v.id === id)).filter(Boolean);
    if (!picked.length) picked = [found.versions.find((v) => v.default) ?? found.versions[0]];
    const applies = !(session.hearing.noAi && isAi(picked[0])) && picked.every((recording) => recordingApplies({ recording, version: found.version, template, transpose: transpose - (recording.choir ? session.project.choir?.keyShift ?? 0 : 0), speed, voice: synth ? 'synth' : 'real' }));
    const why = applies ? null : synth ? 'chosen' : found.version !== template.version ? 'version' : transpose !== 0 ? 'key' : 'speed';
    // `ai`: the voice picked is an AI one (js/ai-voices.js), so wherever it's credited it says so, never a singer's name.
    return { recordings: applies ? picked : [], why, credit: picked[0].credit, credits: picked.map((r) => r.credit), ai: isAi(picked[0]), aiBasedOn: picked[0].aiBasedOn ?? null, choir: !!picked[0].choir, versions: found.versions, chosen: synth ? ['synth'] : picked.map((r) => r.id) };
}

/** The voice a flight has under it: sung in the key it's flown in, or an octave from it, at full speed. */
function flightVoice(slot, speed) {
    if (kept.flightVoices?.partKey !== slot.templatePartKey || speed !== 1) return null;
    return kept.flightVoices.voices.find(({ transpose }) => ((session.project.transpose || 0) - transpose) % 12 === 0)?.recording ?? null;
}

/**
 * Fly the Song's voices for a part, in every key one was sung in (flight-take.js; docs/fly-easy-plan.md): for the song now open, until it closes.
 * Sing never has them: there a real voice is the song's own, in its own key.
 */
export function offerVoices(partKey, voices) {
    kept.flightVoices = { partKey, voices };
}

/** A beta project's real voice for a part: the ones My parts sent, for the version being recorded. */
function betaVoice(slot) {
    const recording = session.project.beta.guides?.find((g) => g.partKey === slot.templatePartKey);
    return recording ? { versions: [{ ...recording, default: true }], version: session.project.beta.templateVersion } : null;
}

// The parts opened with no guide outline kept (a song just started): their first render keeps one.
let unoutlined = new Set();

async function renderGuides(key, sampleRate) {
    kept.rendering++;
    session.preparing = true;
    try {
        const template = session.project.template;
        const transpose = session.project.transpose || 0;
        const slots = session.parts.filter((p) => templatePart(p));
        const voices = {};
        // Your part first, as it will sound (its real voice where it has one); every other part with a real voice still to
        // come plays the synth meanwhile (the worker, no download), so Play needn't wait for every part's voice to arrive
        // (2026-11-12: on a slow phone the first sound waited 12 s for four real voices, one after another). The real voices
        // follow after (kept.voicesDone), each swapped in at the next play.
        const focusId = session.practice?.focus ?? null;
        const ordered = [...slots].sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId));
        const later = [];
        for (const part of ordered) {
            const coming = part.id !== focusId && realComing(part);
            const rendered = coming ? await renderSynth(part, { template, transpose, sampleRate, voices }) : await renderOne(part, { template, transpose, sampleRate, voices });
            if (kept.guidesKey !== key) return; // a newer render took over
            if (coming) later.push(part);
            keepGuide(part, rendered, sampleRate);
        }
        // The chords underneath only when they're on (off by default): the band is the slow part on a phone.
        kept.backing = template.chords?.length && session.practice?.chords ? markRaw(await songBand(template, { transpose, speed: session.practice?.speed ?? 1, sampleRate, style: styleOf(session.practice?.chordsSound) })) : null;
        // The choir's clip take has no drone: its tune may change key (voice-capture: F, then A-flat; ai-modal).
        const droneMode = session.practice?.drone;
        const drone = clipTake() ? null : await renderDrone(droneMode, { sampleRate, speed: session.practice?.speed ?? 1 });
        if (kept.guidesKey !== key) return;
        kept.drone = drone;
        kept.droneMode = drone ? droneMode : null;
        session.guideVoices = voices;
        kept.guidesRate = sampleRate;
        session.guidesVersion++;
        kept.voicesDone = later.length ? realVoicesAfter(later, { key, template, transpose, sampleRate, voices }) : Promise.resolve();
    } finally {
        kept.rendering--;
        session.preparing = kept.rendering > 0;
    }
}

/** A slot's rendered guide kept for the engine, its lane's outline and length (the voice's own, at its own rate). */
function keepGuide(part, rendered, sampleRate) {
    kept.guides.set(part.id, rendered.samples);
    kept.guideRates.set(part.id, sampleRate);
    kept.guideOffsets.set(part.id, rendered.offsetSeconds);
    part.guidePeaks = markRaw(toPeaks(rendered.samples, FRAMES_PER_PEAK));
    part.guidePeaksRate = sampleRate;
    part.guideSeconds = rendered.offsetSeconds + rendered.samples.length / sampleRate;
    // The live part, as every other change to it is saved: never an older copy over a newer setting.
    if (unoutlined.delete(part.id)) saveSettings(part).catch((error) => console.warn('The guide outline was not kept', error));
}

/** Whether a slot's guide will be a real voice (one that hasn't failed to load here). */
function realComing(part) {
    if (earlierTake(part)) return false; // here already
    const choice = voiceChoice(part, session.practice?.speed ?? 1);
    return choice.recordings.length > 0 && choice.recordings.every((r) => !kept.failedVoices.has(r.url));
}

/** The synth for a slot whose real voice is still on its way (said so in its voice: `loading`). */
async function renderSynth(part, { template, transpose, sampleRate, voices, speed = session.practice?.speed ?? 1 }) {
    const choice = voiceChoice(part, speed);
    voices[part.id] = { kind: 'synth', credit: choice.credit, credits: choice.credits ?? [], ai: choice.ai, aiBasedOn: choice.aiBasedOn, choir: choice.choir, versions: choice.versions, chosen: choice.chosen, why: null, url: null, offsetSeconds: 0, loading: true };
    const samples = await renderGuide({ templateId: template.id, templateVersion: template.version, part: templatePart(part), tempo: template.tempo, transpose, speed, sampleRate });
    return { samples, sampleRate, offsetSeconds: 0 };
}

/**
 * The other parts' real voices, one after another (decoding every real voice at once can use hundreds of MB on a phone),
 * each kept as it arrives; the engine takes them at the next play (ready() reloads on a new guidesVersion), never
 * mid-phrase.
 */
async function realVoicesAfter(parts, { key, template, transpose, sampleRate, voices }) {
    const waiting = [...parts];
    while (waiting.length) {
        // The part you've chosen since (Sing's picker) jumps the queue: it's the one you'll hear first.
        const next = waiting.findIndex((p) => p.id === session.practice?.focus);
        const [part] = waiting.splice(next >= 0 ? next : 0, 1);
        let arrived;
        kept.arrival = new Promise((resolve) => (arrived = resolve));
        try {
            const rendered = await renderOne(part, { template, transpose, sampleRate, voices });
            if (kept.guidesKey !== key || !session.project) return;
            keepGuide(part, rendered, sampleRate);
            session.guideVoices = { ...voices };
            session.guidesVersion++;
        } finally {
            arrived(); // ready() waiting on your part hears of each arrival (or of the render giving way to a newer one)
        }
    }
}

/** One slot's guide: its real voice when it applies and loads, otherwise the synth. */
async function renderOne(part, { template, transpose, sampleRate, voices, speed = session.practice?.speed ?? 1 }) {
    const own = earlierTake(part, speed);
    if (own) {
        voices[part.id] = { kind: own.kind, credit: null, credits: [], ai: false, aiBasedOn: null, choir: false, versions: [], chosen: [], why: null, url: null, offsetSeconds: own.offsetSeconds };
        const { atRate } = await import('../earlier-takes.js');
        return atRate(own, sampleRate);
    }
    const choice = voiceChoice(part, speed);
    const about = { credit: choice.credit, credits: choice.credits ?? [], ai: choice.ai, aiBasedOn: choice.aiBasedOn, choir: choice.choir, versions: choice.versions, chosen: choice.chosen };
    if (choice.recordings.length && choice.recordings.every((r) => !kept.failedVoices.has(r.url))) {
        try {
            const decoder = new OfflineAudioContext(1, 1, sampleRate);
            const loaded = [];
            for (const recording of choice.recordings) {
                loaded.push(await loadRecordedGuide(recording, {
                    key: guideKey(template.id, template.version, part.templatePartKey, recording.id),
                    sampleRate,
                    decode: (bytes) => decoder.decodeAudioData(bytes),
                    // A library voice plays with its breaths softened, by its own part's notes (js/soften-breaths.js).
                    notes: templatePart(part)?.guide?.notes ?? null,
                    secondsPerBeat: 60 / template.tempo,
                }).catch((error) => {
                    kept.failedVoices.add(recording.url);
                    throw error;
                }));
            }
            const real = mixVoices(loaded);
            voices[part.id] = { kind: 'real', ...about, why: null, url: choice.recordings[0].url, ids: choice.recordings.map((r) => r.id), offsetSeconds: real.offsetSeconds };
            return real;
        } catch (error) {
            console.warn('The real voice could not load: the synth plays', error);
        }
    }
    const failed = choice.recordings.some((r) => kept.failedVoices.has(r.url));
    voices[part.id] = { kind: 'synth', ...about, why: failed ? 'failed' : choice.why, url: null, offsetSeconds: 0 };
    const samples = await renderGuide({ templateId: template.id, templateVersion: template.version, part: templatePart(part), tempo: template.tempo, transpose, speed, sampleRate });
    return { samples, sampleRate, offsetSeconds: 0 };
}

/**
 * Looks again for real voices: the catalogue afresh (a new voice since the app opened), and those
 * that failed to load (back online). Re-renders now unless something is playing; Play does it then.
 */
export async function refreshVoices() {
    const id = session.openedId;
    kept.failedVoices.clear();
    await loadCatalogue({ fresh: true });
    if (!stillOpen(id) || !session.isTemplate || session.playing) return;
    if (engine.unlocked) await ready();
    else await prepareGuides(GUIDE_PEAKS_RATE);
}

/** The template's part that a slot sings, or null for a plain part. */
/**
 * How well a part suits the singer's range, for the next part to suggest (lower is better): a part that
 * fits as written first, then the smallest shift; null when the range isn't known.
 */
export function rangeFit() {
    const singer = learning.progress?.range ?? null;
    if (!singer) return null;
    const shift = session.project?.transpose || 0; // the song's key as it stands
    return (slot) => {
        const range = templatePart(slot)?.range;
        if (!range) return 99;
        const fit = suggestTranspose(singer, { low: range.low + shift, high: range.high + shift });
        return (fit.fits ? 0 : 50) + Math.abs(fit.transpose);
    };
}

export function templatePart(part) {
    return part.templatePartKey ? session.project.template?.parts.find((tp) => tp.key === part.templatePartKey) ?? null : null;
}

/**
 * Which screen has the session: 'sing' practises (the focused part's mode decides what plays),
 * 'studio' mixes (every part as its row says; a beta project's part keeps its practice there).
 */
export function setScreen(screen) {
    const moved = session.screen !== screen;
    session.screen = screen;
    if (screen === 'sing' && session.project) loadHearing();
    if (moved && prefs.hearPolished) {
        // Polished is the studio's (and the review's), never Sing's practice: the takes load again.
        applyRoom();
        engine.projectId = null;
    }
    syncMix();
}

export function levels() {
    // The studio mixes, a beta project's too: every row as its Solo and Mute say, a take in place of
    // its guide (a beta singer, 2026-10-29: Solo and Mute "do not work reliably", then "when I want to
    // listen to my own playback, I can only hear the original tone": the beta studio had kept Sing's
    // practice, which plays your part's guide and, listening, only the melody with it).
    const mixing = session.screen === 'studio';
    let practice = !session.isTemplate ? { ...PRACTICE_DEFAULTS } : mixing ? { ...session.practice, focus: null } : session.practice;
    // Listen then repeat on your own: the listen half has your guide (the engine mutes it, and your
    // take, for your turn). Without this, "own" kept it silent and you heard only the others.
    if (kept.repeating && practice.mode === 'own') practice = { ...practice, mode: 'singAlong' };
    // Slower than full speed, takes (recorded at full speed) step aside for their guides.
    let slots = session.speed === 1 ? session.parts : session.parts.map((p) => (p.templatePartKey ? { ...p, useGuide: true } : p));
    // Sing plays the arrangement: the studio's mutes, solos and levels stay in the studio (a beta singer
    // heard only his own take while recording, the others muted out of sight). The whole song's Listen plays every part; part by part, yours (and the
    // melody). The review hears your take in place, with the others, without changing either.
    if (session.screen === 'sing' && session.isTemplate) {
        // What you hear turns parts off for the visit, recording included, and sets your guide's level.
        // A choir clip's review plays your take alone (reviewOnly): the choir's parts aren't heard there.
        slots = slots.map((p) => ({ ...p, muted: session.hearing.off.includes(p.id) || (session.reviewing && !!session.reviewOnly && p.id !== session.reviewOnly), solo: false, volume: 1 }));
        practice = session.reviewing ? { ...practice, mode: 'listen', withOthers: true, compare: true } : { ...practice, withOthers: practice.sing?.way === 'whole', compare: false };
        // Split ears is for headphones: on a speaker it would only put the music on one side of the room.
        practice = { ...practice, guideLevel: session.hearing.guideLevel, split: !!practice.split && !onSpeakers() };
    }
    return voiceLevels(slots, practice, { recordingId: session.rerecordId, melody: melodyKey(), othersLevel: onSpeakers() ? SPEAKERS_UNDER : 1, recordGuide: session.screen === 'sing' && session.hearing.recordGuide, hearRecorded: mixing });
}

/** Recording without headphones (the timing check's route, or "No headphones" before recording). */
export function onSpeakers() {
    return audio.route === 'speakers';
}

// What you hear is remembered (Hillel: so it needn't be set again): the parts on or off, and your
// guide while recording, per song on this device (never in the project, so the studio is
// untouched); your guide's level for every song (prefs).
const hearingKey = () => `stackapella.hearing.${session.project.id}`;

function loadHearing() {
    let kept = {};
    try {
        kept = JSON.parse(local.get(hearingKey()) || '{}');
    } catch (error) {
        console.warn('What you hear unreadable; every part on', error);
    }
    session.hearing = { off: Array.isArray(kept.off) ? kept.off : [], recordGuide: !!kept.recordGuide, guideLevel: prefs.guideLevel ?? GUIDE_LEVELS.medium };
}

/** This song's What you hear is kept on this device: the singer (or an earlier take) has set it. */
export const hearingKept = () => !!session.project && local.get(hearingKey()) !== null;

function saveHearing() {
    local.set(hearingKey(), JSON.stringify({ off: session.hearing.off, recordGuide: session.hearing.recordGuide }));
}

/** What you hear: a part on or off in Sing (recording too), remembered for this song. */
export function toggleHearing(id) {
    const off = session.hearing.off;
    session.hearing.off = off.includes(id) ? off.filter((x) => x !== id) : [...off, id];
    saveHearing();
    syncMix();
}

/** What you hear: your guide while you record (off unless turned on, mid-take too). */
export function setRecordGuide(on) {
    session.hearing.recordGuide = on;
    if (on && session.recording) session.guideHeard = true;
    saveHearing();
    syncMix();
}

/** The tune while a flight is sung (flight-take.js): how loud, now, for this take alone and never kept. Once heard, the take isn't ranked, as with the guide on. */
export function followGuide(level) {
    Object.assign(session.hearing, { recordGuide: level > 0, guideLevel: level, noAi: true });
    if (level > 0 && session.recording) session.guideHeard = true;
    syncMix();
}

/** What you hear: Sing along's guide level for this visit. */
export function setGuideLevel(level) {
    session.hearing.guideLevel = level;
    prefs.guideLevel = level;
    syncMix();
}

/** Settings' Reset: every part on, your guide off while recording, its level Medium. */
export function resetHearing() {
    session.hearing = { off: [], guideLevel: GUIDE_LEVELS.medium, recordGuide: false };
    prefs.guideLevel = GUIDE_LEVELS.medium;
    if (!session.project) return;
    local.remove(hearingKey());
    syncMix();
}

/** The song's melody part key (the template part marked `melody`), or null. */
export function melodyKey() {
    return session.project?.template?.parts.find((p) => p.melody)?.key ?? null;
}

/**
 * The harmony as the studio mixes it, whatever screen is open (a share is the song, not Sing's
 * practice mix): every part, at full speed, the takes where they're recorded.
 */
export function mixLevels() {
    const practice = session.isTemplate ? { ...session.practice, focus: null } : { ...PRACTICE_DEFAULTS };
    return voiceLevels(session.parts, practice, {});
}

/** Where the audible voices end (a take's kept stretch, a guide's length), in seconds. */
function heardEnd(all) {
    let end = 0;
    for (const part of session.parts) {
        if (all.get(part.id)?.audible && part.frames > 0) end = Math.max(end, heardSpan(part).to);
        if (all.get(guideId(part.id))?.audible && kept.guides.get(part.id)) end = Math.max(end, (kept.guideOffsets.get(part.id) ?? 0) + kept.guides.get(part.id).length / (kept.guideRates.get(part.id) ?? kept.guidesRate ?? engine.sampleRate));
    }
    return end || session.contentLength;
}

/** One voice's mix for the engine: a take sits at its recorded place, a guide from its own start. */
export function voiceMix(voiceId, all = levels()) {
    const level = all.get(voiceId) ?? { audible: false, volume: 0, pan: 0 };
    const part = session.parts.find((p) => p.id === voiceId);
    const guideOf = voiceId.endsWith(':guide') ? voiceId.slice(0, -':guide'.length) : null;
    // Hear it polished spreads the parts a little by voice, the lowest in the middle (as the export does).
    const owner = part ?? (guideOf ? session.parts.find((p) => p.id === guideOf) : null);
    const pan = polishedNow() && owner && level.spread !== 0 ? Math.max(-1, Math.min(1, level.pan + partSpread(owner, all))) : level.pan;
    // A trimmed take plays its kept stretch from where that stretch always sat (trimming never moves the singing).
    return { ...level, pan, offsetSeconds: part ? part.offsetSeconds + (part.nudgeSeconds || 0) + trimsOf(part).start / part.sampleRate : kept.guideOffsets.get(guideOf) ?? 0 };
}

/**
 * A part's voice (remembered in the project): 'real' for the default, 'synth' for the practice
 * voice, or a list of version ids (one today; several sing together in the choir, later).
 */
export async function setVoice(slot, voice) {
    if (session.recording) return;
    if (session.playing) await stopPlayback(); // the guides are swapped: start again from here
    const ids = voice === 'synth' ? ['synth'] : voice === 'real' ? [] : voice;
    if (!ids.includes('synth')) kept.failedVoices.clear(); // a real voice that failed is tried again
    session.practice.voices = { ...session.practice.voices, [slot.templatePartKey]: ids };
    savePractice();
    if (engine.unlocked) await ready();
    else await prepareGuides(GUIDE_PEAKS_RATE);
}

export function syncMix() {
    // A late change (a take's score worked out after Sing closed the song) has no mix to change.
    if (!session.project || !engine.projectId?.startsWith(session.project.id)) return;
    const all = levels();
    for (const part of session.parts) {
        engine.updatePart(part.id, voiceMix(part.id, all));
        if (part.templatePartKey) engine.updatePart(guideId(part.id), voiceMix(guideId(part.id), all));
    }
}

/** Runs `task`, then saves the project the change belongs to, even if it's closed meanwhile, counting what's being saved for the "Saving" label.
 * `there`: only a song still on the device; one deleted elsewhere isn't made again. */
export async function persist(task, project = session.project, { there = true } = {}) {
    session.saving++;
    try {
        await task();
        if (project) {
            const saved = await saveProject(project, { there });
            project.updatedAt = saved.updatedAt;
        }
    } catch (error) {
        console.error('Saving failed', error);
        toast(t('common.couldNotSave'), { tone: 'error' });
    } finally {
        session.saving--;
    }
}

/** Settings changes save shortly after the last one (a slider sends many). */
/** The review plays your take with the others (Hear it, Play phrase N, Hear it in place), or, given `only` (a part's
 * id), that take alone (a choir clip's Listen to your take). */
export function reviewListen({ only = null } = {}) {
    session.reviewing = true;
    session.reviewOnly = only;
    syncMix();
}

/**
 * A measured timing (the check after a first take, Hillel 2026-11-15): each take in the open song recorded with an
 * estimate on this mic moves by the difference, so it lines up as if it had been measured first. Its place moves, not
 * its nudge (the singer's own), and it's marked measured, so it never moves twice.
 */
export function lineUpEstimated(frames, rate, mic) {
    for (const part of session.parts) {
        const used = part.recordedWith;
        if (!part.takeId || !used?.estimated || (used.mic ?? null) !== (mic ?? null)) continue;
        const shift = estimateCorrection(used, part.sampleRate, frames, rate);
        updatePart(part, { offsetSeconds: part.offsetSeconds + shift, recordedWith: markRaw({ ...used, latencyFrames: Math.round((frames / rate) * part.sampleRate), estimated: false, lined: Math.round(shift * 1000) }) });
    }
}
onTimingMeasured(lineUpEstimated);

/** The review is over: Listen is as it was. */
export function clearReview() {
    if (!session.reviewing) return;
    session.reviewing = false;
    session.reviewOnly = null;
    syncMix();
}

export function updatePart(part, fields) {
    Object.assign(part, fields);
    // Soften breaths switched: the take is heard the other way from now. Its timing moved while it's on: the gaps move
    // with the take, once the slider rests (below).
    if ('softBreaths' in fields) reloadTake(part);
    const moved = part.softBreaths && 'nudgeSeconds' in fields;
    syncMix();
    clearTimeout(kept.partSaves.get(part));
    kept.partSaves.delete(part);
    if (kept.dropped.has(part.id)) return;
    // A slider sends many changes: saved once it rests. A tap (Solo, Mute) is saved at once, so a
    // reload straight after it keeps it.
    const tap = Object.keys(fields).every((key) => key === 'solo' || key === 'muted');
    if (tap) {
        persist(() => saveSettings(part));
        return;
    }
    kept.partSaves.set(part, setTimeout(() => {
        kept.partSaves.delete(part);
        if (moved) reloadTake(part);
        persist(() => saveSettings(part));
    }, 400));
}

function plainPart(part) {
    const { saveTimer, unsaved: _unsaved, ...plain } = part;
    return plain;
}

/** An open part's settings saved. One deleted meanwhile, here or in another tab, isn't made again: it would be back without its sound. */
const saveSettings = (part) => savePart(plainPart(part), null, { there: true });

/** Adds the parts a bigger group sings, or removes the ones a smaller group doesn't. */
/** The song for `singers` voices: parts it doesn't need go, new ones come. Returns an undo. */
export async function changeSingers(singers) {
    const id = session.openedId;
    if (session.playing) await stopPlayback();
    const template = session.project.template;
    const before = session.project.singers;
    const wanted = partsFor(template, singers);
    const undos = [];
    for (const part of session.parts.filter((p) => p.templatePartKey && !wanted.some((w) => w.key === p.templatePartKey))) {
        if (session.practice.focus === part.id) session.practice.focus = null;
        undos.push(await dropPart(part));
    }
    const project = session.project;
    const added = [];
    for (const part of wanted.filter((w) => !session.parts.some((p) => p.templatePartKey === w.key))) {
        const slot = await makeSlot(project, template, part, project.transpose || 0);
        added.push(slot.id);
        if (stillOpen(id)) session.parts.push({ ...slot, peaks: null, guidePeaks: markRaw(slot.guidePeaks) });
    }
    const undo = async () => {
        if (!stillOpen(id)) return;
        for (const slotId of added) {
            const slot = session.parts.find((p) => p.id === slotId);
            if (slot && !hasTake(slot)) await dropPart(slot);
        }
        for (const restore of undos) await restore();
        session.project.singers = before;
        await persist(async () => {});
    };
    project.singers = singers;
    if (!stillOpen(id)) {
        await saveProject(project); // left meanwhile: the parts are saved, so is the count
        return;
    }
    session.parts.sort((a, b) => a.order - b.order);
    kept.guidesKey = null; // render the new parts' guides
    if (engine.unlocked) await ready();
    await persist(async () => {});
    return undo;
}

/** Who made a part, for one made here in a friend's project. */
function myMark() {
    return session.project?.shared && account.me ? { createdBy: { id: account.me.id, name: account.me.name } } : {};
}

/** Whose what's sung now is: `{ me, mark }`, or null for a guest's (the first account's to sign in). */
const singerNow = () => (account.me ? { me: account.me.id, mark: myMark() } : null);

/** Whether this person may change `part`: always in their own project; in a friend's, only their own parts. */
export function mine(part) {
    return mayChangePart(session.project, part, account.me?.id);
}

/** In a friend's song: a part of it that's the singer's own, with its guide (the owner's slot stays theirs). */
export async function addMySlot(partKey, mark = myMark()) {
    const id = session.openedId;
    const project = session.project;
    const part = project?.template?.parts.find((p) => p.key === partKey);
    if (!part) return null;
    const slot = await makeSlot(project, project.template, part, project.transpose || 0, mark);
    if (!stillOpen(id)) return null;
    session.parts.push({ ...slot, peaks: null, guidePeaks: markRaw(slot.guidePeaks) });
    session.parts.sort((a, b) => a.order - b.order);
    kept.guidesKey = null; // its guide renders with the others
    if (engine.unlocked) await ready();
    return session.parts.find((p) => p.id === slot.id) ?? null;
}

/** New key: re-render the guides. Recorded takes stay in the key they were sung in. */
export async function changeKey() {
    const id = session.openedId;
    if (session.project.beta) holdBetaKey(session.project);
    if (session.playing) await stopPlayback();
    session.project.key = transposeKey(session.project.template.key, session.project.transpose || 0);
    await persist(async () => {});
    if (!stillOpen(id)) return;
    await prepareGuides(engine.unlocked ? engine.sampleRate : GUIDE_PEAKS_RATE);
    if (engine.unlocked && stillOpen(id)) await ready();
}

// ---- Practice (template projects) ---------------------------------------------------------------

export function savePractice() {
    clearTimeout(kept.practiceTimer);
    kept.practiceTimer = setTimeout(() => {
        kept.practiceTimer = 0;
        persist(async () => {});
    }, 500);
}

/** Puts `part` in focus for practice (or none, with null). */
export function practise(part) {
    if (!session.isTemplate) return;
    session.practice.focus = part?.id ?? null;
    session.practice.compare = false;
    if (part) session.practice.mode = hasTake(part) ? 'listen' : session.practice.mode;
    syncMix();
    savePractice();
}

export function setMode(mode) {
    if (!mode || !session.focusPart) return;
    session.practice.mode = mode;
    syncMix();
    savePractice();
}

export function setPractice(field, value) {
    session.practice[field] = value;
    syncMix();
    savePractice();
}

/**
 * The chords underneath, rendered when they're first turned on (the guides leave them out while they're
 * off) and added to what's playing, with no restart.
 */
export async function ensureChords() {
    const id = session.openedId;
    const template = session.project?.template;
    if (!template?.chords?.length || kept.backing) return;
    await ready(); // the guides first, at the engine's rate
    if (!stillOpen(id) || kept.backing) return;
    const key = kept.guidesKey;
    const sampleRate = kept.guidesRate ?? engine.sampleRate;
    const backing = markRaw(await songBand(template, { transpose: session.project.transpose || 0, speed: session.practice?.speed ?? 1, sampleRate, style: styleOf(session.practice?.chordsSound) }));
    if (!stillOpen(id) || kept.guidesKey !== key || kept.backing) return; // rendered again meanwhile
    kept.backing = backing;
    if (!engine.replaceBuffer(BACKING, backing, sampleRate)) engine.setPart(BACKING, backing, sampleRate, voiceMix(BACKING));
}

/** The chords' style (js/band.js: gentle, pop or swing): rendered again, so playback stops first. */
export async function setChordsSound(sound) {
    const id = session.openedId;
    if (!session.isTemplate || session.recording) return;
    if (session.playing) await stopPlayback();
    session.practice.chordsSound = sound;
    savePractice();
    if (!stillOpen(id)) return;
    if (engine.unlocked) await ready();
    else await prepareGuides(GUIDE_PEAKS_RATE);
}

/**
 * The drone for `mode` ('key' or 'chord'; docs/tune-chord-plan.md) at the guides' key and `speed`: a
 * steady straight tone under the song's lowest note, so it doesn't follow the part you pick. Null
 * when off, or for a song without chords asked for the chord.
 */
async function renderDrone(mode, { sampleRate, speed = 1 }) {
    const template = session.project?.template;
    if (!template || !mode || mode === 'off') return null;
    const lowest = Math.min(...template.parts.flatMap((p) => (p.guide?.notes ?? []).map((n) => n.pitch)));
    const notes = droneNotes(template, mode, { around: Number.isFinite(lowest) ? lowest : 55 });
    return notes.length ? markRaw(await renderDroneNotes(notes, { bpm: template.tempo, sampleRate, transpose: session.project.transpose || 0, speed })) : null;
}

/**
 * Drone: 'off', 'key' or 'chord'. On and off are live (the mix); a new kind renders the drone again
 * (only it), so playback stops first, as a change of the chords' sound does.
 */
export async function setDrone(mode) {
    const id = session.openedId;
    if (!session.isTemplate || session.recording || clipTake()) return;
    const kind = mode !== 'off' && mode !== kept.droneMode; // a drone not rendered yet: render it
    if (kind && session.playing) await stopPlayback();
    session.practice.drone = mode;
    savePractice();
    if (!stillOpen(id)) return;
    if (kind) {
        const sampleRate = kept.guidesRate ?? engine.sampleRate;
        const drone = await renderDrone(mode, { sampleRate, speed: session.practice.speed ?? 1 });
        if (!stillOpen(id) || session.practice.drone !== mode) return; // left, or changed again while it was made
        kept.drone = drone;
        kept.droneMode = drone ? mode : null;
        if (kept.drone && engine.ctx && engine.projectId?.startsWith(session.project.id) && !engine.replaceBuffer(DRONE, kept.drone, sampleRate)) engine.setPart(DRONE, kept.drone, sampleRate, voiceMix(DRONE));
    }
    syncMix();
}

/** Slow practice (1, 0.85 or 0.7): the guides render again at that speed, so playback stops first. */
export async function setSpeed(speed) {
    const id = session.openedId;
    if (!session.isTemplate || session.recording) return;
    if (session.playing) await stopPlayback();
    session.practice.speed = speed;
    savePractice();
    if (!stillOpen(id)) return;
    if (engine.unlocked) await ready();
    else await prepareGuides(GUIDE_PEAKS_RATE);
}

export function selectPhrase(index) {
    session.practice.phrase = index;
    if (index === null) session.practice.loop = false;
    else session.position = session.phraseList[index].startSeconds;
    savePractice();
    if (session.playing && !session.recording) startPlayback();
}

/**
 * Stops looping and carries on (a beta singer: "now I had it loop a section, but now can't get it to
 * unloop that section"): playing, the song goes on from where it is, past the phrase.
 */
export async function endLoop() {
    if (!session.practice?.loop) return;
    session.practice.loop = false;
    savePractice();
    if (!session.playing || session.recording) return;
    const at = session.position;
    await stopPlayback();
    session.position = at;
    if (await readyToPlay()) startPlayback();
}

/** Loops the selected phrase, or stops looping. False when no phrase is selected. */
export async function toggleLoop() {
    if (session.practice.phrase === null) return false;
    session.practice.loop = !session.practice.loop;
    savePractice();
    if (session.practice.loop) {
        if (await readyToPlay()) startPlayback();
    } else if (session.playing) {
        await stopPlayback();
    }
    return true;
}

/** Hear a phrase, then sing it back against the other parts (your guide muted). */
export async function listenThenRepeat() {
    // Each way out says why (console only, nothing about the singer): a press that played nothing can be traced (sing, 2026-11-30).
    const focus = session.focusPart;
    if (!focus) return console.info('Listen then repeat: no part in focus');
    if (session.recording) return console.info('Listen then repeat: recording');
    if (!(await readyToPlay())) return console.info('Listen then repeat: stopped, or the song closed, while getting ready');
    const list = session.practice.phrase === null ? session.phraseList.filter((p) => p.endSeconds > session.position + 0.05) : [session.phraseList[session.practice.phrase]];
    if (!list[0]) return console.info('Listen then repeat: no phrase from here');
    engine.play({
        bpm: session.tempo,
        beatsPerBar: beatsPerBar(session.project.timeSignature),
        ...songMetre(),
        pickupBeats: session.pickup,
        metronome: session.project.metronome,
        // Round and round on one phrase, unless you've turned Loop off.
        repeat: { phrases: list, mute: [guideId(focus.id), focus.id], cueBeats: 1, cycle: session.practice.phrase !== null && (session.practice.loop || !session.practice.loopChosen) },
    });
    kept.repeating = true;
    syncMix();
    session.playing = true;
    tick();
}

// ---- The tempo ladder (docs/practice-tracks-plan.md, "Build up to speed") ------------------------

/** Build up to speed: it starts here, and each clean round goes up a step, to full speed. */
export const LADDER = { start: 0.7, step: 0.05 };
const CLIMB_MARGIN_SECONDS = 0.12; // the next speed starts no nearer to now than this, or waits a round

/** The ladder's next speed after `speed`, or null at full speed. */
export function nextRung(speed) {
    return speed >= 1 ? null : Math.min(1, Math.round((speed + LADDER.step) * 100) / 100);
}

/**
 * Renders the guides (and the chords) at `speed` beside the ones playing, so the ladder's next speed
 * is ready before a clean round asks for it. Asked again for the same speed, the same render.
 */
export function renderAtSpeed(speed) {
    const id = session.openedId;
    if (kept.rung?.id === id && kept.rung.speed === speed) return kept.rung.ready;
    const sampleRate = engine.sampleRate;
    const rung = { id, speed, result: null, ready: null };
    rung.ready = (async () => {
        const template = session.project.template;
        const transpose = session.project.transpose || 0;
        const voices = {};
        const rendered = [];
        // One part after another, as renderGuides does (decoding every voice at once is heavy on a phone).
        for (const part of session.parts.filter((p) => templatePart(p))) {
            rendered.push({ part, ...(await renderOne(part, { template, transpose, sampleRate, voices, speed })) });
            if (kept.rung !== rung) return null; // another speed, or another song, took over
        }
        const backing = template.chords?.length && session.practice?.chords ? await songBand(template, { transpose, speed, sampleRate, style: styleOf(session.practice?.chordsSound) }) : null;
        const droneMode = session.practice?.drone;
        const drone = await renderDrone(droneMode, { sampleRate, speed });
        if (kept.rung !== rung) return null;
        rung.result = { speed, sampleRate, rendered, backing, drone, droneMode: drone ? droneMode : null, voices };
        return rung.result;
    })().catch((error) => {
        console.error('The next speed did not render', error);
        if (kept.rung === rung) kept.rung = null;
        return null;
    });
    kept.rung = rung;
    return rung.ready;
}

/**
 * Up a step at `startFrame` (the end of the turn heard now, engine.passEnd()): the next speed's
 * guides take the parts' places without a stop (what plays now keeps its own), and listen, then
 * repeat goes on from that frame at the new tempo, on the audio clock. False, and nothing changes,
 * when the next speed isn't rendered yet or the frame is too near: the ladder waits a round.
 */
export function climb(startFrame) {
    const rung = kept.rung?.id === session.openedId ? kept.rung.result : null;
    const focus = session.focusPart;
    const phrase = session.phraseList[session.practice?.phrase ?? -1];
    if (!rung || !focus || !phrase || session.recording || !kept.repeating || !session.playing) return false;
    if (startFrame / engine.sampleRate - engine.ctx.currentTime < CLIMB_MARGIN_SECONDS) return false;
    session.practice.speed = rung.speed;
    for (const { part, samples, offsetSeconds } of rung.rendered) {
        kept.guides.set(part.id, samples);
        kept.guideRates.set(part.id, rung.sampleRate);
        kept.guideOffsets.set(part.id, offsetSeconds);
        part.guidePeaks = markRaw(toPeaks(samples, FRAMES_PER_PEAK));
        part.guidePeaksRate = rung.sampleRate;
        part.guideSeconds = offsetSeconds + samples.length / rung.sampleRate;
        if (!engine.replaceBuffer(guideId(part.id), samples, rung.sampleRate)) engine.setPart(guideId(part.id), samples, rung.sampleRate, voiceMix(guideId(part.id)));
    }
    kept.backing = rung.backing ? markRaw(rung.backing) : null;
    if (rung.backing && !engine.replaceBuffer(BACKING, rung.backing, rung.sampleRate)) engine.setPart(BACKING, rung.backing, rung.sampleRate, voiceMix(BACKING));
    kept.drone = rung.drone;
    kept.droneMode = rung.droneMode;
    if (rung.drone && !engine.replaceBuffer(DRONE, rung.drone, rung.sampleRate)) engine.setPart(DRONE, rung.drone, rung.sampleRate, voiceMix(DRONE));
    session.guideVoices = rung.voices;
    // Kept as the guides at this speed, so ready() finds them and never rebuilds the parts mid-run.
    kept.guidesRate = rung.sampleRate;
    kept.guidesKey = guidesKey(rung.sampleRate);
    kept.guidesReady = Promise.resolve();
    session.guidesVersion++;
    engine.projectId = `${session.project.id}:${session.guidesVersion}`;
    kept.rung = null;
    const next = session.phraseList[session.practice.phrase]; // the same phrase, in seconds at the new tempo
    engine.play({
        bpm: session.tempo,
        beatsPerBar: beatsPerBar(session.project.timeSignature),
        ...songMetre(),
        pickupBeats: session.pickup,
        metronome: session.project.metronome,
        repeat: { phrases: [next], mute: [guideId(focus.id), focus.id], cueBeats: 1, cycle: true },
        startFrame,
    });
    syncMix(); // the new offsets, and at full speed the takes back in place of their guides
    savePractice();
    return true;
}

/** The focus part's note where it's about to be sung (the selected phrase's first, or the next from here), or null. */
function noteHere(slot = session.focusPart, position = session.position) {
    const part = slot && templatePart(slot);
    if (!part?.guide?.notes?.length) return null;
    const phrase = session.phraseList[session.practice.phrase ?? -1];
    const from = phrase ? phrase.startSeconds : Math.max(0, position - 0.01);
    return part.guide.notes.find((n) => n.beat * session.beatSeconds >= from - 0.01) ?? part.guide.notes[0];
}

/** The starting note for a count-in of `beats`, of the part recorded: held until a beat before the singing, as samples for the engine's `cue`. `ahead`: only made, for the take that comes (readyAhead). */
function startCue(beats, slot, octave = 0, { from, ahead = false } = {}) {
    const note = noteHere(slot, from);
    const seconds = (beats - 1) * session.beatSeconds - 0.05;
    if (!note || seconds < 0.3) return null;
    const { sampleRate } = engine;
    const transpose = (session.project.transpose || 0) + octave;
    const key = [note.pitch, seconds, transpose, sampleRate].join();
    const samples = kept.cue?.key === key ? kept.cue.samples : renderPart([{ beat: 0, length: seconds, pitch: note.pitch }], { bpm: 60, sampleRate, transpose });
    kept.cue = ahead ? { key, samples } : null;
    return { samples, sampleRate };
}

/** Plays the focus part's first note (of the selected phrase, or of the part). */
export async function startingNote() {
    if (!noteHere()) return;
    const id = session.openedId;
    await unlock();
    if (!stillOpen(id)) return;
    const note = noteHere();
    if (!note) return;
    engine.preview(renderPart([{ beat: 0, length: 1.5, pitch: note.pitch }], { bpm: 60, sampleRate: engine.sampleRate, transpose: session.project.transpose || 0 }), engine.sampleRate);
}

// ---- The transport ------------------------------------------------------------------------------

export async function togglePlay() {
    if (session.recording) return;
    if (session.playing) {
        await stopPlayback();
    } else {
        if (session.position >= session.contentLength - 0.05) session.position = 0;
        if (await readyToPlay()) startPlayback();
    }
}

/** Plays from the position, or loops the selected phrase when looping is on. */
export function startPlayback({ to = null } = {}) {
    const starting = !session.playing; // a seek while playing carries on the same playback
    const phrase = session.practice?.loop ? session.phraseList[session.practice.phrase] : null;
    if (!Number.isFinite(session.position) || session.position < 0) session.position = 0;
    // Count me in (Play along, docs/play-along-plan.md item 6): a player's hands are on the strings, so a bar of clicks
    // before playback starts, on the audio clock as a take's count-in is. On by default for players; never on a seek.
    const perBar = beatsPerBar(session.project.timeSignature);
    const countMeIn = starting && !!playing() && session.practice?.playCount !== false;
    engine.play({
        ...(countMeIn ? { countInBeats: (session.countInBeats = perBar === 2 ? 4 : perBar), countInFromOne: true } : {}),
        fromSeconds: phrase ? phrase.startSeconds : session.position,
        toSeconds: phrase ? null : to, // a stretch (Play phrase N) ends on the audio clock
        bpm: session.tempo,
        beatsPerBar: perBar,
        ...songMetre(),
        pickupBeats: session.pickup,
        metronome: session.project.metronome,
        loop: phrase ? { startSeconds: phrase.startSeconds, endSeconds: phrase.endSeconds } : null,
    });
    session.playing = true;
    if (starting) {
        // Only guides that sound: a part whose guide the mix leaves out (muted, a solo elsewhere, its take instead) doesn't count.
        const all = levels();
        const heard = session.parts.filter((p) => all.get(guideId(p.id))?.audible).map((p) => session.guideVoices?.[p.id]);
        // A song made from the singer's own singing is counted as its own (own_choir_heard), never as the catalogue's AI.
        if (session.project.choir) {
            if (heard.some((v) => v?.kind === 'real' && v.choir)) countChoir('own_choir_heard');
        } else countAiHeard(heard);
    }
    singing();
    tick();
}

/** The audio was rebuilt under the song (an iPhone's mic opening at another rate stops it): it plays on from where it was. */
engine.onRebuilt = () => {
    if (!session.playing || session.recording) return;
    if (kept.repeating) listenThenRepeat();
    else startPlayback();
};

export async function stopPlayback() {
    kept.stops++; // what was still getting ready to play gives way (readyToPlay)
    await engine.stop();
    if (kept.repeating) {
        kept.repeating = false;
        syncMix();
    }
    session.playing = false;
    session.phase = null;
    cancelAnimationFrame(kept.frame);
    doneSinging();
    if (kept.reloadAfter) reloadFromCloud();
}

// ---- Practice time, toward the weekly goal (docs/vocal-coaching-plan.md, "The weekly goal") ----

const PRACTICE_RUN_SECONDS = 30; // a run this long earns the practice run's XP

/** Playing or recording began (a seek while playing carries on the same run). */
function singing() {
    kept.singingFrom ??= performance.now();
}

/** The seconds sung in this song so far, the run going on now included (a lesson's step is done at SONG_USED_SECONDS). */
export function sungSeconds() {
    const running = kept.singingFrom === null || kept.singingFrom === undefined ? 0 : (performance.now() - kept.singingFrom) / 1000;
    return (session.practice?.sungSeconds ?? 0) + running;
}

/** Playing or recording stopped: the time counts toward the goal, and a long enough run earns XP. */
function doneSinging() {
    if (kept.singingFrom === null || kept.singingFrom === undefined) return;
    const seconds = (performance.now() - kept.singingFrom) / 1000;
    kept.singingFrom = null;
    // Kept with the song too: a lesson's "Use it" step is done once its song has been sung in.
    if (session.practice) {
        session.practice.sungSeconds = Math.round((session.practice.sungSeconds ?? 0) + seconds);
        savePractice();
    }
    const counted = seconds >= PRACTICE_RUN_SECONDS ? earn('practiceRun', { seconds }) : practised(seconds);
    counted.catch((error) => console.error('Practice time not counted', error));
}

/** Plays from `seconds` (Trim's "Play from the start" and "Play to the end"), to `to` when given. */
export async function playFrom(seconds, { to = null } = {}) {
    if (session.recording) return;
    if (session.playing) await stopPlayback();
    session.position = Math.max(0, seconds);
    if (await readyToPlay()) startPlayback({ to });
}

/** Moves the playhead (not while recording), carrying on playing from there if playing. */
export function seek(seconds) {
    if (session.recording) return;
    session.position = seconds;
    if (session.playing) startPlayback();
}

/** Reads what the engine is playing, once a frame, for the screen. */
function tick() {
    const info = engine.positionInfo();
    if (!info) return;
    const position = info.position;
    session.phase = info.phase;
    // Never a position that isn't a number: the next Play starts from it, and from NaN nothing sounds.
    if (!Number.isFinite(position)) {
        kept.frame = requestAnimationFrame(tick);
        return;
    }
    if (session.recording) {
        const beat = 60 / (session.project.bpm || 90);
        if (position < session.recordFrom - 0.02) {
            // The click sounding now, counted 1 to the count-in's length (it ends where the singing starts); before the
            // first click (the engine's lead): 0, counting in with nothing to show yet.
            const left = Math.ceil((session.recordFrom - position) / beat - 0.02);
            session.countIn = left > session.countInBeats ? 0 : session.countInBeats - left + 1;
        } else {
            session.countIn = null;
        }
    }
    session.position = Math.max(session.recording ? session.recordFrom : 0, position);
    const ended = info.done || (!session.recording && info.phase === 'play' && position >= session.contentLength + 0.1);
    if (ended) {
        stopPlayback();
        if (info.phase === 'play') session.position = session.contentLength;
        return;
    }
    kept.frame = requestAnimationFrame(tick);
}

// ---- Recording ----------------------------------------------------------------------------------

/**
 * Records from the position (or from 0:00, `fromStart`): into the part `session.rerecordId` names, or a new part. The mic is
 * already open (the screen opened it during setup, docs/architecture.md "Invariants").
 */
/** The open song's metre for barAt: its time signature, pickup and changes (docs/meters-plan.md; none on most songs). */
function metreSong() {
    return { timeSignature: session.project?.timeSignature ?? '4/4', pickupBeats: session.pickup ?? 0, meters: session.project?.template?.meters ?? null };
}

/** What engine.play needs to accent a changing song's bar lines: nothing at all for a song in one metre. */
function songMetre() {
    const meters = session.project?.template?.meters;
    return meters?.length ? { meters, timeSignature: session.project.timeSignature } : {};
}

/** The choir's clip take (an own choir's or a join's 30 seconds): a project made only for it, not yet sent. */
export function clipTake() {
    return !!session.project?.choir && !session.project.choir.requestId;
}

/**
 * Records from where the song is (the studio: from its start). `quiet`: only the count-in and the starting note, then
 * nothing while they sing (a take on speakers, as the choir's no-headphones clip: Fly the Song on speakers); `countIn`: a
 * bar's count-in even when the song's own is off (a flight always counts in); `firstNote`: the starting note under it, whatever else is heard, `octave` semitones from its place.
 * `goesOn`, `{ seconds, early, sings }`: the take that was held (holdRecording) goes on from there, recorded from `early` seconds before it; `sings`: when its first note is.
 * `mend(samples, sampleRate, from)` gives the samples to have in place of this recording's, `from` where in the song it starts, before it's joined or kept (flight-waits.js).
 */
export async function startRecording({ fromStart = false, quiet = false, countIn = false, firstNote = false, octave = 0, goesOn = null, mend = null } = {}) {
    kept.takeComing = true; // from the press: a Play pressed while it gets ready never starts over the take (readyToPlay)
    if (!goesOn) kept.singer = singerNow();
    let begins = false;
    try {
        begins = await ready();
    } finally {
        kept.takeComing = false; // from here to `recording` nothing waits
        if (!begins && kept.reloadAfter && !session.recording && !session.playing) reloadFromCloud(); // put off for a take that isn't to be
    }
    if (!begins) return;
    kept.mend = mend;
    if (!goesOn) kept.sung = null;
    else session.position = goesOn.seconds;
    kept.goesOn = goesOn;
    // The studio always records from the start (Hillel: "In the studio we should always rewind to
    // the start before recording"); Sing records from where it is.
    if (fromStart) session.position = 0;
    session.reviewing = false;
    session.reviewOnly = null;
    session.guideHeard = session.hearing.recordGuide; // the take counts with the guide off unless it played
    syncMix();
    const target = session.parts.find((p) => p.id === session.rerecordId);
    session.live = { ...(target ? { name: target.name, color: target.color } : freshLook()), peaks: new Float32Array(Math.ceil((600 * engine.sampleRate) / FRAMES_PER_PEAK)), count: 0 };
    session.recordFrom = session.position;
    // The metre where recording starts: one bar of it counts in.
    const { perBar, oneBar } = barAtSeconds(session.recordFrom);
    // The choir's 30 seconds sung without headphones (Hillel): at least a bar's count-in, heard with the starting note, then
    // nothing plays while they sing (the coordinator's fix, 2026-12-19: no backing reaching the mic).
    const silent = quiet || (!!session.project.choir?.noHeadphones && !session.project.choir.requestId);
    // The count-in (Hillel, 2026-11-22: "count to 4 and show 1 2 3 4", "or count to 3 if it's a waltz", and for every
    // recording): one bar of the song's metre (2/4 counts four, over two bars), ending exactly where the singing starts,
    // pickup or not. Off when the song's Count-in is off, except a no-headphones clip take, which needs one to see.
    if (clipTake()) {
        count('choir_take_started'); // the choir's anonymous counts (no IDs)
        takeBegun();
    }
    const counted = session.project.countInBars || silent || clipTake() || countIn;
    // Without headphones: the starting note under the count-in, ending a beat before they sing (the engine's `cue`), so they
    // start in tune with no backing reaching the mic.
    const cue = silent || firstNote ? startCue(oneBar, target, octave) : null;
    engine.play({
        silent,
        fromSeconds: session.recordFrom,
        bpm: session.project.bpm || 90,
        beatsPerBar: perBar,
        pickupBeats: session.pickup,
        ...songMetre(),
        countInBeats: (session.countInBeats = counted ? oneBar : 0),
        cue,
        countInFromOne: true, // its first click is the accented one: "1
        metronome: session.project.metronome && !!session.project.bpm,
        record: true,
        latencyFrames: audio.latencyFrames ?? 0,
        earlySeconds: goesOn?.early ?? 0,
        onChunk: addLivePeaks,
        leadSeconds: leadSeconds(),
    });
    session.recording = true;
    session.playing = true;
    singing();
    navigator.wakeLock?.request('screen').then((lock) => (kept.wakeLock = lock)).catch((error) => console.info('The screen may sleep while recording', error));
    tick();
}

/** What the next part of this song is called, and a color no other one has. */
function freshLook() {
    const used = new Set(session.parts.map((p) => p.color));
    return { name: defaultPartName(session.parts.length), color: PART_COLORS.find((c) => !used.has(c)) ?? PART_COLORS[session.parts.length % PART_COLORS.length] };
}

function addLivePeaks(chunk) {
    const live = session.live;
    if (!live) return;
    const added = toPeaks(chunk, FRAMES_PER_PEAK);
    if (live.count + added.length <= live.peaks.length) {
        live.peaks.set(added, live.count);
        live.count += added.length;
    }
}

/**
 * Stops recording and keeps the take. Returns what happened, for the screen to word:
 * - `{ kind: 'short', interrupted }`: stopped during the count-in, nothing kept;
 * - `{ kind: 'silent' }`: the mic heard pure silence, nothing kept;
 * - `{ kind: 'slot', part, first, next, everyPart, undo, interrupted, upTo, gaps }`: a template part;
 * - `{ kind: 'new', part, undo, interrupted, upTo, gaps }`: a new part.
 * Left before the take was all in (the song closed, or opened again), it's kept with its part all the same: `closed`, with no `undo`.
 * A phrase sung again (`patch`) isn't: it's only kept once they've heard it in place.
 * `undo()` puts things back; `upTo` is where the take ends, in seconds. `held`: it may still go on (holdRecording), and this is what there is of it so far. `unheard`: kept,
 * but nobody was heard in it (a flight in a room with a fan), so it isn't counted as a part sung yet (countTake).
 */
export async function finishRecording({ interrupted = false, held = false, unheard = false } = {}) {
    const { openedId: id, project, live } = session;
    // Noted before the wait: what it's a take of, whatever is on the screen by the time it's in.
    // One held (holdRecording) has no `live` any more: a part of its own gets its name and color here.
    const of = { project, look: live ? { name: live.name, color: live.color } : freshLook(), ...(kept.singer ?? { me: account.me?.id, mark: myMark() }), target: session.parts.find((p) => p.id === session.rerecordId) ?? null, order: session.parts.length, patch: !!session.patching, recordedWith: howRecorded() };
    const joined = heldNow();
    const take = joined(await stopRecorder({ keep: true }));
    if (!stillOpen(id) || session.project !== project) return keepLeft(of, take, interrupted, unheard);
    kept.sung = held ? take : null;
    session.live = null;
    let target = session.parts.find((p) => p.id === session.rerecordId);
    session.rerecordId = null;
    // In a friend's project, singing someone else's part makes it your own part of that voice.
    if (target && !mayChangePart(project, target, of.me)) target = target.templatePartKey ? await addMySlot(target.templatePartKey, of.mark) : null;
    syncMix();
    const recordFrom = take?.from ?? session.recordFrom;
    session.position = recordFrom;
    if (tooShort(take)) return { kind: 'short', interrupted: interrupted || !!take?.interrupted };
    if (isSilent(take.samples)) {
        session.patching = null;
        return { kind: 'silent' };
    }
    tookTake(); // toward offering a fresh timing check (audio.js recheckDue)
    if (session.patching) {
        // A re-sung phrase: nothing is saved yet; the screen offers it in place (patchedTake).
        const { partId, plan } = session.patching;
        session.patching = null;
        const part = session.parts.find((p) => p.id === partId);
        return part ? { kind: 'patch', part, plan, samples: take.samples, sampleRate: take.sampleRate, recordFrom } : { kind: 'short', interrupted: false };
    }
    const about = aboutTake(take, interrupted);
    const fields = takeFields(take, of.recordedWith);
    if (target) {
        const before = { fields: { offsetSeconds: target.offsetSeconds, nudgeSeconds: target.nudgeSeconds, sampleRate: target.sampleRate, frames: target.frames, peaks: target.peaks, framesPerPeak: target.framesPerPeak ?? FRAMES_PER_PEAK, recordedWith: target.recordedWith ?? null, ...trimFields(target) }, samples: kept.samples.get(target.id) };
        const first = !hasTake(target);
        const previousScore = target.score ?? null; // for "+6% since last time"
        if (!(await storeTake(target, fields, take.samples, { me: of.me }))) return notKept;
        // The take recorded over is kept (projects.js savePart): Undo uses it again, and the new one is kept in turn.
        const stored = target.unsaved ? null : await db.get('parts', target.id);
        if (stored) Object.assign(target, { takeId: stored.takeId, keptTakes: stored.keptTakes ?? [] });
        const previous = !first && stored ? target.keptTakes[0]?.takeId : null;
        const undo = !stored ? () => (target.unsaved ? letGo(target) : backFrom(target, first)) : previous ? () => useTake(target, previous) : () => (before.samples ? storeTake(target, before.fields, before.samples) : clearTakeOf(target));
        // Kept, and the project closed or opened again meanwhile (left, or another device's change): only that it's kept.
        if (!stillOpen(id)) {
            countTake(target, { first, unheard }); // counted as any take kept
            sangBack();
            return { kind: 'slot', part: target, first, next: null, everyPart: false, undo, previousScore, ...about };
        }
        const next = (target.templatePartKey && nextSlot(session.parts, session.project.template, target.id, rangeFit())) || null;
        const everyPart = !!target.templatePartKey && session.progress.done === session.progress.total;
        countTake(target, { first, unheard, everyPart });
        sangBack(); // a take kept: sung today, on a day after the first (once a day)
        if (session.focusPart?.id === target.id) session.practice.mode = 'listen';
        syncMix();
        session.position = recordFrom;
        return { kind: 'slot', part: target, first, next, everyPart, undo, previousScore, ...about };
    }
    session.parts.push(newPart({ ...of, order: session.parts.length }, fields));
    const part = session.parts[session.parts.length - 1]; // the reactive copy
    if (!(await storeTake(part, fields, take.samples, { made: true, me: of.me }))) {
        session.parts = session.parts.filter((p) => p.id !== part.id);
        return notKept;
    }
    countTake(part, { first: true, unheard });
    part.takeId ??= (await db.get('parts', part.id))?.takeId ?? null; // known here at once, as a slot's is: what's kept with the take says which (flight-take.js)
    if (!stillOpen(id)) {
        sangBack();
        return { kind: 'new', part, undo: () => dropPart(part), ...about };
    }
    session.position = recordFrom;
    sangBack();
    return { kind: 'new', part, undo: () => dropPart(part), ...about };
}

const notKept = { kind: 'short', interrupted: false }; // its part was deleted meanwhile
const tooShort = (take) => !take || take.samples.length < take.sampleRate * 0.3;

const aboutTake = (take, interrupted) => ({ interrupted: interrupted || !!take.interrupted, upTo: take.from + take.samples.length / take.sampleRate, gaps: take.emptyQuanta > 0 });

/** How a recording is made now, for a beta take sent later (after a reload, or on another mic). Raw: saved as is. */
const howRecorded = () => markRaw({ latencyFrames: audio.latencyFrames, estimated: !!audio.latencyEstimated, mic: audio.mic?.label ?? null });

/** What a part has of a new take. */
const takeFields = (take, recordedWith) => ({
    offsetSeconds: take.from,
    nudgeSeconds: 0,
    trimStartFrames: 0, // a new take is whole
    trimEndFrames: 0,
    recordedAt: Date.now(), // "just now", on the studio's row
    score: null, // How it went, once it's worked out (js/report.js)
    scoring: Date.now(), // while it's worked out, the take waits to go up with it (js/sync.js)
    sampleRate: take.sampleRate,
    frames: take.samples.length,
    framesPerPeak: FRAMES_PER_PEAK,
    peaks: markRaw(toPeaks(take.samples, FRAMES_PER_PEAK)),
    recordedWith,
});

const newPart = ({ project, look, mark, order }, fields) => ({ id: crypto.randomUUID(), projectId: project.id, ...look, order, volume: 1, pan: 0, muted: false, solo: false, createdAt: Date.now(), ...mark, ...fields });

/**
 * A take whose song was closed before it was all in (left right after Stop): kept on the device with the part it was sung for, as finishRecording would have.
 * Nobody's there to work out how it went, so it goes up without. A song or part deleted meanwhile stays deleted.
 */
async function keepLeft({ project, target, patch, ...of }, take, interrupted, unheard) {
    const none = { kind: 'short', interrupted: false };
    if (!project || patch || tooShort(take) || isSilent(take.samples)) return none;
    const fields = { ...takeFields(take, of.recordedWith), scoring: null };
    const about = { ...aboutTake(take, interrupted), closed: true, undo: null };
    const now = { fields, samples: take.samples, takeId: crypto.randomUUID() };
    let saving = null; // the part it's being saved with, and what that had before
    session.saving++;
    try {
        await kept.closed; // what was still to be saved of the song first, or it would be saved over the take
        if (!(await db.get('projects', project.id))) return none;
        let slot = target;
        if (target && !mayChangePart(project, target, of.me)) {
            // In a friend's project, singing someone else's part makes it your own part of that voice.
            const voice = project.template?.parts.find((p) => p.key === target.templatePartKey);
            if (!voice) return none;
            slot = await makeSlot(project, project.template, voice, project.transpose || 0, of.mark);
        }
        if (slot) await saveUnsaved(slot.id); // one before it first
        const had = slot && (await db.get('parts', slot.id));
        if (slot && !had) return none;
        // The same song open again: its own copy of the part has the take from now on, or the next thing saved of it (its volume, Solo) would be saved over the take.
        const open = slot ? await openAgain(project, slot.id) : null;
        const before = open ? takeNow(open) : { fields: takeNow(had ?? {}).fields, samples: null };
        fields.takeId = now.takeId; // with the take from the first moment, so what's saved of the part meanwhile is never taken for the one before it (projects.js, writePart)
        if (open) takeOn(open, fields, take.samples);
        const part = open ? plainPart(open) : slot ? { ...had, ...fields } : newPart({ project, ...of }, fields);
        saving = { part: open ?? part, before, made: !slot, project, me: of.me ?? account.me?.id ?? null };
        if (unsaved.has(part.id)) throw behind();
        const saved = await saveLateTake(part, take.samples, { made: !slot, takeId: now.takeId, by: of.me });
        if (!saved) {
            if (open && takeNow(open).samples === take.samples) showTake(open, before);
            return none;
        }
        saving = null;
        part.takeId = saved.takeId;
        const shown = await openAgain(project, part.id);
        if (shown) {
            if (shown !== open) takeOn(shown, fields, take.samples); // opened while it was being saved
            Object.assign(shown, { takeId: saved.takeId, keptTakes: saved.keptTakes });
            if (shown !== open) await saveSettings(shown); // and something of it saved before it had the take
        } else if (session.project?.id === project.id && !kept.dropped.has(part.id)) {
            session.parts.push({ ...saved, peaks: fields.peaks, guidePeaks: saved.guidePeaks ? markRaw(saved.guidePeaks) : null });
            session.parts.sort((a, b) => a.order - b.order);
            takeOn(session.parts.find((p) => p.id === part.id), fields, take.samples);
        }
        takeCounted(part, take.samples);
        const first = !slot || !hasTake(had);
        countTake(part, { first, unheard });
        sangBack();
        return slot ? { kind: 'slot', part, first, next: null, everyPart: false, previousScore: had.score ?? null, ...about } : { kind: 'new', part, ...about };
    } catch (error) {
        console.error('Saving failed', error);
        if (saving) keepUnsaved(saving, now, error); // it isn't lost while the app is open
        else toast(t('common.couldNotSave'), { tone: 'error' });
        return none;
    } finally {
        session.saving--;
    }
}

/** Part `id` of a song closed and open again, as the screens have it, once it's been read off the device; null when that song isn't open, or has no such part. */
async function openAgain(project, id) {
    if (session.openedId !== project.id) return null;
    await kept.reading?.catch(() => null); // whoever opens it says what went wrong
    return session.project?.id === project.id ? session.parts.find((p) => p.id === id) ?? null : null;
}

// ---- A take that can't be saved -----------------------------------------------------------------
// With no room left, or the browser breaking off what's written, the singing is still here: it stays on the screen, its part marked, with Try again, until
// it's saved, they let it go, or the app is closed. Leaving the song keeps it, and it's tried again then, and as the app comes back to the front. The device
// has the take before it meanwhile, whole, and what's saved of the part says so.

const TAKE_FIELDS = ['offsetSeconds', 'nudgeSeconds', 'trimStartFrames', 'trimEndFrames', 'recordedAt', 'score', 'scoring', 'sampleRate', 'frames', 'framesPerPeak', 'peaks', 'recordedWith', 'flight', 'takeId'];
// part id -> { part (as the screen has it), project, me (whose it is), apart (someone else has been here since), made (a new one: the device hasn't got it),
// before (what's said of the take the device has), takes (oldest first), tries, full (no room left, the last time) }. Each take is `{ fields, samples, takeId }`, its samples 16-bit as the device keeps them: half the memory.
const unsaved = shallowReactive(new Map());
const behind = () => Object.assign(new Error('The take before it is not saved yet'), { behind: true });
const FULL_AFTER = 2; // tries or takes with no room left, before it's said that the device is full
const compact = (samples) => (samples instanceof Float32Array ? db.toInt16(samples) : samples);
const heard = (samples) => (samples instanceof Int16Array ? db.toFloat32(samples) : samples);

/** What an open part has of its take now. */
const takeNow = (part) => ({
    fields: { ...Object.fromEntries(TAKE_FIELDS.map((key) => [key, part[key] ?? null])), peaks: part.peaks ? markRaw(toRaw(part.peaks)) : null },
    samples: kept.samples.get(part.id) ?? null,
});

/** An open part with that take, or with none. */
function showTake(part, { fields, samples }) {
    if (samples) return takeOn(part, fields, heard(samples));
    Object.assign(part, fields);
    kept.samples.delete(part.id);
    engine.removePart(part.id);
    syncMix();
}

const openPart = (partId) => session.parts.find((p) => p.id === partId) ?? null;

/** A take that couldn't be saved kept here, after those of its part that couldn't be before it. `error`: why. */
function keepUnsaved({ part, project, before, made, me = kept.singer?.me ?? account.me?.id }, take, error) {
    const waiting = unsaved.get(part.id) ?? shallowReactive({ project: project ? toRaw(project) : null, me: me ?? (project?.accountId === DELETED ? null : project?.accountId) ?? null, apart: !!me && !!account.me && account.me.id !== me, made, before: before.fields, takes: [], tries: 0 });
    waiting.part = part;
    waiting.takes.push({ ...take, samples: compact(take.samples) });
    failedAgain(waiting, error);
    unsaved.set(part.id, waiting);
    notSaved.agreed = notSaved.stay = false; // what they answered was about the others (session-live.js)
    Object.assign(part, { takeId: take.takeId, unsaved: true });
    showUnsaved(); // where its song is opened again since
    sayUnsaved(part.id);
}

function failedAgain(waiting, error) {
    waiting.tries++;
    if (!error?.behind) waiting.full = error?.name === 'QuotaExceededError'; // that one wasn't tried itself
}

function sayUnsaved(partId) {
    const all = [...unsaved.values()];
    const waiting = unsaved.get(partId);
    const full = waiting.full && Math.max(waiting.tries, all.reduce((many, one) => many + one.takes.length, 0)) >= FULL_AFTER;
    for (const part of new Set([waiting.part, openPart(partId)])) if (part) part.unsaved = full ? 'full' : true; // its line says the same (components/not-saved.js)
    toast(full ? t('studio.unsaved.full') : t('studio.unsaved.message'), { tone: 'error', seconds: 20, saidBy: partId, actions: [{ label: t('common.tryAgain'), run: () => saveAgain(partId) }] });
}

/** Nothing of the part waits any more: saved, or let go. */
function settled(partId) {
    unsaved.delete(partId);
    dismissSaidBy(partId);
}

/** Try again: whether it's saved now, and says which. Of a part with nothing waiting it says nothing: it was saved, or let go, meanwhile. */
export async function saveAgain(partId) {
    const waiting = unsaved.get(partId);
    if (!waiting || !asked(waiting)) return true;
    // Asked for in two places at once, it's one try, and said once.
    return (waiting.again ??= saveUnsaved(partId).then((saved) => {
        if (saved) toast(t('studio.takeKeptLeft'));
        else if (unsaved.has(partId) && asked(waiting)) sayUnsaved(partId);
        return saved;
    }).finally(() => (waiting.again = null)));
}

/** Whether every take of the open song is saved, those that weren't tried again (and said): what's shared is what's on the account. */
export async function allSaved() {
    let all = true;
    for (const [partId, { part }] of [...unsaved]) if (part.projectId === session.openedId) all = (await saveAgain(partId)) && all;
    return all;
}

/** A part's take that isn't saved, once a try under way is over: whether it still isn't. */
export async function stillUnsaved(part) {
    await unsaved.get(part.id)?.saving;
    return unsaved.has(part.id);
}

/** Every take of a part that isn't saved yet, the oldest first, so each is there among its earlier ones. True once there's none. */
function saveUnsaved(partId) {
    const waiting = unsaved.get(partId);
    if (!waiting) return Promise.resolve(true);
    return (waiting.saving ??= writeUnsaved(partId, waiting).catch((error) => {
        console.warn('A take is still not saved', error);
        failedAgain(waiting, error);
        return false;
    }).finally(() => (waiting.saving = null)));
}

/** Someone else than whoever sang it is signed in, or was last: it's never put in their account, and isn't seen or heard until its own is back. */
const anothers = ({ me, apart }) => !!me && (apart || (!!account.me && account.me.id !== me));
/** What whoever is here now is asked about: not another's, nor one in a song they deleted (Undo brings that back). */
const asked = (waiting) => !anothers(waiting) && !deletedHere(waiting.part.projectId);

/**
 * Whether the device is theirs whose take it is, as the device itself says: another tab may know before this one that someone else is here, and as they come
 * back it's still the other's until that one's songs have left (cloud.js, moveIn). Saved before that, it would go with them.
 */
async function itsTurn(waiting) {
    if (!waiting.me) return true;
    const owner = await db.get('meta', 'owner');
    waiting.apart = (account.me ? account.me.id !== waiting.me : waiting.apart && !owner) || (!!owner && owner !== waiting.me);
    return !waiting.apart;
}

async function writeUnsaved(partId, waiting) {
    const { project, takes } = waiting;
    if (deletedHere(waiting.part.projectId) || !(await itsTurn(waiting))) return false;
    while (takes.length) {
        const [take] = takes;
        const saved = await savePart({ ...plainPart(waiting.part), ...(takes.length > 1 ? take.fields : {}) }, take.samples, { takeId: take.takeId, by: waiting.me ?? undefined });
        if (!saved) return false; // its part or song is deleted: it's there for their Undo
        takes.shift();
        takeCounted(saved, take.samples);
        waiting.made = false;
        waiting.before = takeNow(saved).fields;
        for (const part of new Set([waiting.part, openPart(partId)])) if (part) part.keptTakes = saved.keptTakes;
        if (takes.length) continue;
        if (unsaved.get(partId) === waiting) settled(partId);
        for (const part of new Set([waiting.part, openPart(partId)])) if (part) part.unsaved = null;
        const song = (await db.get('projects', waiting.part.projectId)) ?? project;
        if (song) await saveProject(waiting.me && !song.accountId && !song.shared && !staysOnDevice(song) ? { ...song, accountId: waiting.me } : song);
        await showSaved(waiting, saved, take).catch((error) => console.warn('A take is saved, and not shown yet', error));
    }
    return true;
}

/** Its song was being opened as the take was saved, and has what the device had before it. */
async function showSaved({ part, before }, saved, { samples }) {
    if (session.openedId !== part.projectId || openPart(part.id) === part) return;
    const shown = await openAgain({ id: part.projectId }, part.id);
    const earlier = saved.keptTakes ?? [];
    if (!shown) {
        if (session.project?.id !== part.projectId || kept.dropped.has(part.id)) return;
        session.parts.push({ ...saved, peaks: null });
        session.parts.sort((a, b) => a.order - b.order);
    } else if (shown.unsaved || (hasTake(shown) && !earlier.some(({ takeId }) => takeId === shown.takeId))) return; // that take, or one after it
    showTake(openPart(part.id), { fields: before, samples });
    openPart(part.id).keptTakes = earlier;
}

/** The song just opened has its takes that aren't saved yet, too. */
function showUnsaved() {
    for (const [partId, waiting] of unsaved) {
        const { part, takes } = waiting;
        const there = openPart(partId);
        if (anothers(waiting) || part.projectId !== session.project?.id || kept.dropped.has(partId) || !takes.length || (there && there === part)) continue;
        if (there) {
            waiting.before = takeNow(there).fields; // as the device has it
            showTake(there, { fields: takeNow(part).fields, samples: takes.at(-1).samples });
            there.unsaved = part.unsaved ?? true;
        } else if (waiting.made) {
            session.parts.push(plainPart(part));
            session.parts.sort((a, b) => a.order - b.order);
            showTake(openPart(partId), { fields: { unsaved: part.unsaved ?? true }, samples: takes.at(-1).samples });
        } else continue; // deleted
        waiting.part = openPart(partId);
    }
}

/** A part's newest take gone back from: the one before it, which is the first of its earlier ones, or its guide. */
const backFrom = (part, first) => (!first && part.keptTakes?.length ? useTake(part, part.keptTakes[0].takeId) : clearTakeOf(part));

/** The newest take of a part that isn't saved let go: the one before it is there again. Resolves to an undo. */
async function letGo(part) {
    const waiting = unsaved.get(part.id);
    const first = !hasTake(waiting.before);
    let under; // the take the device has, read once nothing's being tried
    do {
        if (!(await stillUnsaved(part))) return backFrom(part, first); // it's in by now
        under = { fields: waiting.before, samples: waiting.made || first || waiting.takes.length > 1 ? null : await db.getAudio(part.id) };
    } while (waiting.saving || under.fields !== waiting.before || !unsaved.has(part.id));
    const now = takeNow(part);
    waiting.takes.pop();
    if (!waiting.takes.length) {
        settled(part.id);
        part.unsaved = null;
        if (waiting.made) {
            session.parts = session.parts.filter((p) => p.id !== part.id);
            kept.samples.delete(part.id);
            engine.removePart(part.id);
        } else showTake(part, under);
    } else showTake(part, waiting.takes.at(-1));
    return () => {
        if (waiting.made && !openPart(part.id) && session.project?.id === part.projectId) session.parts.push(part);
        return storeTake(openPart(part.id) ?? part, now.fields, now.samples, { made: waiting.made });
    };
}

// iOS breaks a save off as the phone is locked: it's tried again as the app comes back.
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') for (const [partId, waiting] of [...unsaved]) if (!waiting.again && asked(waiting)) saveUnsaved(partId).then((saved) => saved && !waiting.again && toast(t('studio.takeKeptLeft')));
});

// Another account signs in on this device, here or in another tab: what the last one sang waits, unseen and unsaid, for as long as the page is open, also once
// nobody's signed in, and is tried again when they're back and the device is theirs. A guest's goes into the first account that signs in, as their songs do.
watch(() => account.me?.id, (me) => {
    for (const [partId, waiting] of unsaved) {
        if (me) waiting.me ??= me;
        if (!anothers(waiting)) continue;
        waiting.apart = true;
        dismissSaidBy(partId);
    }
    backWithTheirs();
}, { flush: 'sync' });
onCloudChange((changes) => {
    if (changes.some(({ id, removed }) => removed && id === null)) backWithTheirs(); // the device has changed hands (cloud.js, moveIn)
    for (const { kind, id } of changes) {
        if (kind !== 'account') continue; // deleted: what waits for it is no one's again, as its songs are (js/sync.js, disown)
        for (const waiting of unsaved.values()) if (waiting.me === id) Object.assign(waiting, { me: null, apart: false, project: waiting.project && { ...waiting.project, accountId: null } });
    }
});

function backWithTheirs() {
    for (const [partId, waiting] of [...unsaved]) {
        if (!waiting.apart || account.me?.id !== waiting.me) continue;
        itsTurn(waiting).then((its) => its && unsaved.get(partId) === waiting && saveAgain(partId).then(() => showUnsaved())).catch((error) => console.warn('A take still waits', error));
    }
}

// A song deleted has nothing more to say of its takes; brought back (Undo), it does.
watch(() => [...unsaved].filter(([, { part }]) => deletedHere(part.projectId)).map(([partId]) => partId), (now, was) => {
    now.forEach(dismissSaidBy);
    for (const partId of was) if (!now.includes(partId) && unsaved.has(partId) && asked(unsaved.get(partId))) sayUnsaved(partId);
});

// A reload would lose them: whoever is about to reload the page asks first (session-live.js, mayReload).
Object.assign(notSaved, {
    any: () => [...unsaved.values()].some(asked),
    save: async () => {
        for (const partId of [...unsaved.keys()]) await saveUnsaved(partId);
        return !notSaved.any();
    },
});
// The browser's own Reload or Close: it asks in its own words (an iPhone's doesn't ask). Only listened for with something to lose.
const beforeLeaving = (event) => {
    if (notSaved.agreed) return;
    event.preventDefault();
    event.returnValue = ''; // for the browsers that still go by it
};
watch(() => notSaved.any(), (any) => (any ? addEventListener : removeEventListener)('beforeunload', beforeLeaving), { flush: 'sync' });

/** The part whose newest take waits to be saved, as the screen has it, if there's one for whoever is here. */
export const waitingPart = (partId) => (unsaved.has(partId) && asked(unsaved.get(partId)) ? unsaved.get(partId).part : null);

/** An open part has another take from here on. What's playing, or being recorded, goes on as it is: it's heard the next time. */
function takeOn(part, fields, samples) {
    Object.assign(part, fields);
    kept.samples.set(part.id, samples);
    if (session.playing) engine.projectId = null; // the takes load again when they next play
    else if (engine.projectId?.startsWith(session.project.id)) engine.setPart(part.id, engineSamples(part, samples), part.sampleRate, voiceMix(part.id));
    syncMix();
}

/**
 * What the take being stopped goes with, noted before it's waited for: gives the function that makes the whole of it, `from` where in the song it starts,
 * mended, once, and joined to what was held before it, when it went on from there.
 */
function heldNow() {
    const { goesOn: at, mend, sung } = kept;
    kept.goesOn = kept.mend = null;
    const from = at ? at.seconds - at.early : session.recordFrom;
    return (recorded) => {
        const take = recorded && mend ? { ...recorded, samples: mend(recorded.samples, recorded.sampleRate, from) } : recorded;
        if (!at || !sung) return take ? { ...take, from } : sung;
        if (!take || take.samples.length <= 2 * FADE_SECONDS * take.sampleRate) return sung; // stopped again before it was sung in
        const joined = joinOn(sung, { ...take, from }, at);
        return { ...joined, emptyQuanta: sung.emptyQuanta + take.emptyQuanta, lateStart: sung.lateStart, interrupted: take.interrupted };
    };
}

/**
 * Stops recording and holds what was sung, in memory, for `startRecording({ goesOn })` to go on from (a flight paused: js/flight-pause.js). Nothing is
 * kept with the song until finishRecording, which gets it all as one take. The part, or the phrase sung again, stays the one being recorded.
 */
export async function holdRecording() {
    const id = session.openedId;
    if ((engine.positionSeconds() ?? 0) < session.recordFrom - (kept.goesOn?.early ?? 0)) engine.cancelCapture(); // in the count-in: nothing to wait for
    const joined = heldNow();
    const take = joined(await stopRecorder({ keep: true }));
    if (!stillOpen(id)) return;
    kept.sung = take;
    session.live = null;
    syncMix();
}

/**
 * Stops recording and keeps nothing (the recording stage's Start over): the part stays as it was,
 * and the same part (or re-sung phrase) is set to record again from the same place.
 */
export async function dropRecording() {
    const id = session.openedId;
    await stopRecorder();
    kept.sung = kept.goesOn = kept.mend = null;
    if (!stillOpen(id)) return;
    session.live = null;
    syncMix();
    session.position = session.recordFrom;
}

/** The engine stopped and the session out of recording; the take, or null when there was none. `keep`: it's to be kept, even when the song is closed before it's in. */
async function stopRecorder({ keep = false } = {}) {
    const { project } = session;
    const finishing = (kept.finishing = keep ? {} : null);
    session.busy = true;
    try {
        return await engine.stop({ keep });
    } catch (error) {
        console.warn('The take was dropped (the project was closed)', error);
        return null;
    } finally {
        if (kept.finishing === finishing) kept.finishing = null;
        if (session.project === project) stopped();
    }
}

/** Out of recording. A song closed meanwhile is out of it already, and what's open now is another's. */
function stopped() {
    session.recording = false;
    session.playing = false;
    session.countIn = null;
    cancelAnimationFrame(kept.frame);
    kept.wakeLock?.release().catch((error) => console.info('The wake lock was already gone', error));
    session.busy = false;
    doneSinging();
}

// ---- Re-sing a phrase (docs/more-features-plan.md, feature 11; js/patch.js) ------------------------

/**
 * Where a re-sung phrase would join `part`'s take, in project seconds: `{ from, to, singFrom,
 * singTo, phraseIndex }` (singTo: the word to sing on to when a held note moved the join), or null.
 */
export function resingPlan(part, phraseIndex) {
    const take = kept.samples.get(part.id);
    const notes = templatePart(part)?.guide.notes;
    const phrase = session.phraseList[phraseIndex];
    if (!take || !notes || !phrase) return null;
    const beat = 60 / (session.project.bpm || 90); // recordings are made at full speed
    const joins = joinPoints({
        take,
        sampleRate: part.sampleRate,
        takeStartSeconds: part.offsetSeconds + (part.nudgeSeconds || 0),
        notes: notes.map((n) => ({ start: n.beat * beat, end: (n.beat + n.length) * beat, lyric: n.lyric ?? null })),
        startSeconds: phrase.startBeat * beat,
        endSeconds: phrase.endBeat * beat,
        beatSeconds: beat,
    });
    return { ...joins, phraseIndex };
}

/** Sets up recording just that stretch: from a couple of beats before the join (to come in with the others). */
export function prepareResing(part, plan) {
    const beat = 60 / (session.project.bpm || 90);
    session.patching = { partId: part.id, plan };
    session.rerecordId = part.id;
    session.position = Math.max(0, plan.from - 2 * beat);
}

/** Leaves re-singing without recording (Cancel, or leaving the screen). */
export function cancelResing() {
    if (session.patching && session.rerecordId === session.patching.partId) session.rerecordId = null;
    session.patching = null;
}

/**
 * The take with the re-sung phrase in place: `{ samples, different }`, or null when the new
 * recording can't be joined (made at another sample rate). The new phrase gets the take's nudge,
 * is gain-matched to the singing around it, and is crossfaded in at both joins.
 */
export function patchedTake({ part, plan, samples: patch, sampleRate, recordFrom }) {
    const take = kept.samples.get(part.id);
    if (!take || sampleRate !== part.sampleRate) return null;
    const takeStart = part.offsetSeconds + (part.nudgeSeconds || 0);
    const frame = (seconds) => Math.round((seconds - takeStart) * sampleRate);
    const fromFrame = Math.max(0, frame(plan.from));
    const toFrame = Math.min(take.length, frame(plan.to));
    if (!(toFrame > fromFrame)) return null;
    const patchStart = frame(recordFrom + (part.nudgeSeconds || 0));
    const sung = patch.subarray(Math.max(0, fromFrame - patchStart), Math.max(0, toFrame - patchStart));
    const around = take.subarray(Math.max(0, fromFrame - 2 * sampleRate), Math.min(take.length, toFrame + 2 * sampleRate));
    const gain = matchGain(around, sung, sampleRate);
    return {
        samples: splice(take, patch, { fromFrame, toFrame, patchStart, gain, fadeFrames: Math.round(FADE_SECONDS * sampleRate) }),
        different: soundsDifferent(around, sung, sampleRate),
    };
}

/** Hears `samples` as `part`'s take without saving anything (a re-sung phrase on trial). */
export function tryTake(part, samples) {
    kept.samples.set(part.id, samples);
    engine.projectId = null; // the engine takes the new samples when it next plays
}

/** Keeps a re-sung phrase: a new take for the part. Returns an undo to the take before, or null when it couldn't be saved (it's been said): the one before is there again. */
export async function keepTake(part, samples, before) {
    const { recordedAt = null } = part;
    // Peaks made here are at 512 frames each; a take from the account may have had coarser ones.
    const of = (sound, at) => ({ peaks: markRaw(toPeaks(sound, FRAMES_PER_PEAK)), framesPerPeak: FRAMES_PER_PEAK, recordedAt: at });
    if (!(await storeTake(part, of(samples, Date.now()), samples, { failed: () => t('sing.resing.notSaved') }))) {
        tryTake(part, before); // the phrase was on trial: it's what storeTake found, and put back
        return null;
    }
    return () => storeTake(part, of(before, recordedAt), before, { failed: () => t('common.couldNotSave') });
}

/** XP for a part's first take, and for the take that finishes a harmony. */
function recorded(everyPart) {
    earn('part').then(() => everyPart && earn('harmony')).catch((error) => console.error('XP not added', error));
}

const NOT_YET = 'stackapella.flight.unheard'; // on this device: parts whose only takes had nobody heard in them

/** A part's first take is counted (its XP, "First part"); one nobody was heard in waits for the first they are heard in, however many takes later. */
export function countTake(part, { first, unheard = false, everyPart = false }) {
    const waiting = (local.get(NOT_YET) ?? '').split(' ').filter(Boolean);
    const waits = waiting.includes(part.id);
    if (unheard) return void (first && !waits && local.set(NOT_YET, [...waiting, part.id].join(' ')));
    if (first || waits) recorded(everyPart);
    if (waits) local.set(NOT_YET, waiting.filter((id) => id !== part.id).join(' '));
}

/** Which take a part has: the device's word, or the screen's for one that isn't saved yet. */
export const takeIdOf = async (part) => (part.unsaved ? part.takeId : (await db.get('parts', part.id))?.takeId) ?? null;

/** The current take's samples for `part` (dry, as recorded), or null. */
export function takeOf(part) {
    return kept.samples.get(part.id) ?? null;
}

/** What any take kept counts as, wherever they are by then. After it's saved: a save that fails isn't a take. */
function takeCounted(part, samples) {
    count('take_recorded');
    first('f_take'); // the funnel: this device's first take
    tried('record');
    countWeekOne('w1_take'); // the experiments' week-one engagement (docs/part1-test-plan.md): the take, and its length in whole minutes
    if (!part.sampleRate || !samples?.length) return;
    // Voice care's day (on this device only): a take's length is time sung.
    addSung(samples.length / part.sampleRate);
    flushSung();
    weekOneTakeSeconds(samples.length / part.sampleRate);
}

/**
 * A part's new take, heard and saved. One that can't be saved stays on the screen, its part marked `unsaved`, and is said so (keepUnsaved). False when the
 * part was deleted meanwhile. `made`: a new part. With `failed`, for one that's only an edit of a take there is (a phrase sung again), one that can't be saved
 * is said not to be, in its words, and false: the part is as it was. A song deleted elsewhere is made again, for what was sung in it.
 */
export async function storeTake(part, fields, samples, { made = false, failed: said = null, me } = {}) {
    if (part.unsaved) await saveUnsaved(part.id); // the one before first: it's kept among the earlier ones
    const project = session.project?.id === part.projectId ? session.project : null;
    const before = takeNow(part);
    const take = { samples, takeId: crypto.randomUUID() };
    let saved = null;
    let failed = null;
    Object.assign(part, { ...fields, takeId: take.takeId }); // from the first moment, so what's saved of the part meanwhile is never taken for the one before it
    kept.samples.set(part.id, samples);
    engine.setPart(part.id, engineSamples(part, samples), part.sampleRate, voiceMix(part.id));
    syncMix();
    take.fields = takeNow(part).fields;
    session.saving++;
    try {
        if (part.unsaved) throw behind();
        saved = await savePart(plainPart(part), samples, { takeId: take.takeId, by: me ?? account.me?.id });
    } catch (error) {
        console.error('Saving failed', error);
        failed = error;
    } finally {
        session.saving--;
    }
    if (failed && said) {
        toast(said(), { tone: 'error' });
        showTake(part, before);
        return false;
    }
    if (failed) {
        keepUnsaved({ part, project, before, made, me }, take, failed);
        return true;
    }
    if (!saved) {
        if (kept.samples.get(part.id) === samples) showTake(part, before);
        return false;
    }
    await persist(async () => {}, project, { there: false });
    takeCounted(part, samples);
    // A real take for a part a voice like theirs sang (Hear yourself as a choir): the choir is that much more really them.
    if (session.project?.choir && session.guideVoices?.[part.id]?.choir) countChoir('own_choir_replaced');
    if (session.project?.id) keptIn(session.project.id); // a unit's song opened from its end: us_kept for that place
    if (tabStorage.get(`stackapella.fromGroup.${session.project?.id}`)) first('grp_sang'); // a member's first take on a group's song
    if (session.parts.filter((p) => p.frames > 0).length >= 2) first('f_harmony'); // and its first song of two parts sung
    // Breadth: a take of a song's part kept; a second part of the same song; every part of it yours.
    const sung = session.parts.filter((p) => p.templatePartKey && p.frames > 0).length;
    if (sung >= 2) tried('stack');
    if (sung && sung === session.parts.filter((p) => p.templatePartKey).length && sung >= 2) tried('whole');
    // The song a song or part page brought them for (part1): a part of it kept, then two, or another song's part instead.
    const came = arrivalSong();
    const song = session.project?.template?.id;
    if (came && song && part.templatePartKey) {
        if (song !== came) first('f_song_other');
        else {
            first('f_song');
            if (sung >= 2) first('f_song_parts');
        }
    }
    return true;
}

/**
 * A part's kept take as its current one (Hillel: "keep all takes so users can swap to try"): heard
 * at once, the take it replaces kept in turn. Returns an undo that swaps them back, or null.
 */
export async function useTake(part, takeId) {
    if (part.unsaved && !(await saveAgain(part.id))) return null; // it would be lost in their place
    const was = part.takeId;
    const used = await useKeptTake(part.id, takeId);
    if (!used) return null;
    hasTakeOf(part, used.part);
    kept.samples.set(part.id, used.samples);
    if (engine.projectId?.startsWith(session.project?.id)) engine.setPart(part.id, engineSamples(part, used.samples), part.sampleRate, voiceMix(part.id));
    syncMix();
    return was ? () => useTake(part, was) : null;
}

/** An open part says of its take what the device's copy (`saved`) does. */
function hasTakeOf(part, saved) {
    for (const key of ['frames', 'sampleRate', 'framesPerPeak', 'offsetSeconds', 'recordedAt', 'score', 'nudgeSeconds', 'trimStartFrames', 'trimEndFrames', 'takeId', 'syncedTakeId', 'keptTakes']) part[key] = saved[key];
    part.peaks = saved.peaks ? markRaw(saved.peaks) : null;
}

/** A kept take gone from the device; the session's copy follows. Returns what it was, or null. */
export async function dropTake(part, takeId) {
    const gone = await deleteKeptTake(part.id, takeId);
    if (gone) part.keptTakes = (part.keptTakes ?? []).filter((k) => k.takeId !== takeId);
    return gone;
}

const trimFields = (part) => ({ trimStartFrames: part.trimStartFrames ?? 0, trimEndFrames: part.trimEndFrames ?? 0 });
const TRIM_SETTLE_MS = 150; // a timer for saving and re-placing a take, never for scheduling audio

/** Plays a part's take with its trims (once the engine has this project; ready() loads it otherwise). */
function placeTake(part) {
    const samples = kept.samples.get(part.id);
    if (samples && engine.projectId?.startsWith(session.project.id)) engine.setPart(part.id, engineSamples(part, samples), part.sampleRate, voiceMix(part.id));
    syncMix();
}

/**
 * Trims a part's take (feature 17): `{ start, end }` in frames at the take's rate. The recording
 * stays whole; the part keeps two numbers. Returns an undo.
 */
export async function setTrims(part, { start, end }) {
    const before = trimFields(part);
    const within = trimsOf({ ...part, trimStartFrames: start, trimEndFrames: end }); // within the take, never overlapping
    Object.assign(part, { trimStartFrames: within.start, trimEndFrames: within.end });
    // A drag sends many: the take is placed and saved once it settles (the sheet draws at once).
    clearTimeout(kept.trimSettle);
    await new Promise((resolve) => (kept.trimSettle = setTimeout(resolve, TRIM_SETTLE_MS)));
    placeTake(part);
    if (session.playing && !session.recording) startPlayback(); // the new stretch plays from here on
    await persist(() => saveSettings(part));
    return () => setTrims(part, { start: before.trimStartFrames, end: before.trimEndFrames });
}

/**
 * "Line up the ends" for every recorded part: 'start' or 'end'. The song ends at the template's last
 * note when there is one. Returns one undo for them all, or null when there was nothing to line up.
 */
export async function lineUpParts(mode) {
    const beatSeconds = 60 / (session.project.bpm || 90); // takes are recorded at full speed
    const template = session.project.template;
    const trims = lineUp(session.parts, mode, { beatSeconds, songEnd: template ? lengthBeats(template) * beatSeconds : null });
    if (!trims.size) return null;
    const undos = [];
    for (const part of session.parts) {
        if (trims.has(part.id)) undos.push(await setTrims(part, trims.get(part.id)));
    }
    return async () => {
        for (const undo of undos) await undo();
    };
}

/** A template slot goes back to its guide. Returns an undo, or null if there was no take. */
export async function clearTakeOf(part) {
    if (part.unsaved) return letGo(part);
    const before = { fields: { offsetSeconds: part.offsetSeconds, nudgeSeconds: part.nudgeSeconds, sampleRate: part.sampleRate, frames: part.frames, peaks: part.peaks, ...trimFields(part) }, samples: kept.samples.get(part.id) };
    Object.assign(part, { frames: 0, peaks: null, trimStartFrames: 0, trimEndFrames: 0 });
    kept.samples.delete(part.id);
    engine.removePart(part.id);
    syncMix();
    await persist(() => clearTake(plainPart(part)));
    return before.samples ? () => storeTake(part, before.fields, before.samples) : null;
}

/** Removes a part and its take. Returns an undo that puts both back. */
export async function dropPart(part) {
    const samples = kept.samples.get(part.id) ?? null;
    const id = session.openedId;
    session.parts = session.parts.filter((p) => p.id !== part.id);
    kept.samples.delete(part.id);
    engine.removePart(part.id);
    kept.dropped.add(part.id);
    for (const [one, timer] of kept.partSaves) {
        if (one.id !== part.id) continue;
        clearTimeout(timer);
        kept.partSaves.delete(one);
    }
    let undoDelete = null;
    const had = unsaved.get(part.id); // a take of it that isn't saved yet
    settled(part.id);
    await persist(async () => (undoDelete = await deletePart(part.id)));
    return async () => {
        kept.dropped.delete(part.id);
        await had?.saving;
        const waiting = had?.takes.length && !anothers(had) ? had : null; // one that was being tried again may have been saved, and gone with the part
        if (waiting) unsaved.set(part.id, waiting);
        else part.unsaved = null;
        // Back on the device as it was there, though the song's closed by now: with a take that came in just before it went, and its earlier ones.
        let back = null;
        await persist(async () => {
            back = (await undoDelete?.()) ?? null;
            if (back || !undoDelete || waiting) return;
            const saved = await savePart(plainPart(part), samples, { made: true }); // it was gone already (another tab): from here, then
            back = saved && { part: saved, samples };
        }, stillOpen(id) ? session.project : null);
        if (waiting) saveAgain(part.id).catch((error) => console.warn('A take is still not saved', error));
        if (!stillOpen(id) || session.parts.some((p) => p.id === part.id) || (undoDelete && !back && !waiting)) return;
        if (back && !waiting && back.part.takeId !== part.takeId) hasTakeOf(part, back.part);
        session.parts.push(part);
        session.parts.sort((a, b) => a.order - b.order);
        const sound = waiting ? samples : back?.samples ?? samples;
        if (sound) kept.samples.set(part.id, sound);
        // The engine loads it all again when it next plays (now, if it's running): the take, and a slot's guide.
        kept.guidesKey = null;
        engine.projectId = null;
        if (engine.unlocked) await ready();
        syncMix();
        await persist(() => saveSettings(part)); // what was still to be saved of it
    };
}

// ---- Export -------------------------------------------------------------------------------------

const CHORDS_UNDER = 0.5; // Export's piano chords, as loud as Sing's chords start

/** The mix as heard now, rendered to stereo: `{ channels, sampleRate }`. */
/** The mix as heard, for export: the chords left out unless `chords` (they're "a cappella" by default). */
/**
 * The mix for Export: as heard, or polished in `room`; or a practice track (feature 12) of
 * `track.partId`: 'without' it, with it 'louder', 'split' between the ears or it 'alone', with a
 * click and a bar of count-in if asked.
 */
export async function renderMix({ chords = false, room = null, track = null, only = null, mix: asMixed = false, sampleRate = engine.sampleRate } = {}) {
    // A file has every real voice: wait for those still arriving after the first play (renderGuides), then ready() takes them.
    if (!(await ready())) throw new Error('The project was closed');
    await kept.voicesDone;
    if (!(await ready())) throw new Error('The project was closed');
    await takesHeard; // a take whose Soften breaths was just switched is in the engine as it's heard now
    let all = asMixed ? mixLevels() : levels();
    // Sing's chords never go in a file; Export's "Piano chords underneath" adds the song's own, on piano.
    all.set(BACKING, { audible: false, volume: 0, pan: 0 });
    all.set(DRONE, { audible: false, volume: 0, pan: 0 }); // a drone is for practice, never in a file
    if (track) all = trackLevels(all, track.partId, track.kind);
    if (only) all = onlyTake(all, only);
    const piano = chords ? await pianoChords() : null;
    const mix = [...all.keys()].map((id) => ({ id, ...voiceMix(id, all) }));
    if (piano) mix.push({ id: 'export-chords', audible: true, volume: CHORDS_UNDER, pan: 0, ...piano });
    // To where the voices heard end (a share's mix must not run past its takes), with a moment's tail.
    const lengthSeconds = heardEnd(all) + 0.5;
    const rendered = room ? await polishedMix(all, room, lengthSeconds, sampleRate, piano) : await engine.render(mix, lengthSeconds, sampleRate);
    if (!track?.click) return rendered;
    const clicked = withClicks(rendered, {
        beatSeconds: 60 / (session.project.bpm || 90), // takes are recorded at full speed
        beatsPerBar: beatsPerBar(session.project.timeSignature),
        ...songMetre(),
        pickupBeats: session.pickup,
        accent: click(rendered.sampleRate, { hz: 2500 }),
        normal: click(rendered.sampleRate),
    });
    limit(clicked.channels, clicked.sampleRate); // the clicks on top of a full mix never clip
    return clicked;
}

/**
 * Renders with some guides' audio swapped in for one file, then puts what plays back: a choir's full-quality parts for
 * its Download (Plus; the studio plays the lighter listening copy). `voices`: the template part key -> { samples,
 * sampleRate }; only guides made from the singer's own voice are swapped.
 */
export async function withChoirAudio(voices, render) {
    const swapped = [];
    for (const part of session.parts) {
        const voice = session.guideVoices[part.id]?.choir ? voices.get(part.templatePartKey) : null;
        const entry = voice && engine.parts.get(`${part.id}:guide`);
        if (!entry) continue;
        swapped.push([entry, entry.buffer]);
        entry.buffer = engine.toBuffer(voice.samples, voice.sampleRate);
    }
    try {
        return await render();
    } finally {
        for (const [entry, buffer] of swapped) entry.buffer = buffer;
    }
}

/** Just one part's take heard (Share just my part): every other voice silent. */
function onlyTake(all, partId) {
    return new Map([...all].map(([id, level]) => [id, id === partId ? { ...level, audible: true } : { ...level, audible: false }]));
}

/**
 * A share's mix (contract/api.md harmonies.create): the whole harmony as heard, or `partId`'s take
 * alone, polished in `room` (or dry), with each heard part's peaks every 50 ms (`tracks`) and the
 * published voices heard (`guides`). Beat 0 is the mix's start for a song's project. With `pitchOf` (the mix's seconds to
 * `{ startSeconds, endSeconds }`), each part's pitch there too, for the grid video.
 */
export async function shareMix({ room = null, partId = null, pitchOf = null } = {}) {
    if (session.speed !== 1) throw Object.assign(new Error('Slow practice is on'), { code: 'slow' });
    // At most 48 kHz (the account's limit): an audio interface at 96 kHz renders down.
    const rendered = await renderMix({ room, only: partId, mix: true, sampleRate: Math.min(48000, engine.sampleRate) });
    const all = partId ? onlyTake(mixLevels(), partId) : mixLevels();
    const mixSeconds = rendered.channels[0].length / rendered.sampleRate;
    const tracks = [];
    const heard = []; // each track's samples, for its pitch
    const guides = [];
    const choirParts = [];
    let ai = false; // an AI voice is heard in the mix (an AI guide, or a part made from the singer's own singing)
    for (const part of session.parts) {
        const take = all.get(part.id);
        const guide = all.get(guideId(part.id));
        if (take?.audible && kept.samples.get(part.id)) {
            const samples = trimmedSamples(kept.samples.get(part.id), part.sampleRate, trimsOf(part));
            const { offsetSeconds } = voiceMix(part.id, all);
            tracks.push({ name: (part.name || '').slice(0, 60) || '1', color: part.color.toLowerCase(), ...trackPart(part.id), peaks: trackPeaks(samples, part.sampleRate, { offsetSeconds, volume: take.volume, mixSeconds }) });
            heard.push({ samples, sampleRate: part.sampleRate, offsetSeconds });
        } else if (guide?.audible && kept.guides.get(part.id)) {
            const voiced = { samples: kept.guides.get(part.id), sampleRate: kept.guideRates.get(part.id) ?? kept.guidesRate ?? engine.sampleRate, offsetSeconds: kept.guideOffsets.get(part.id) ?? 0 };
            tracks.push({ name: (part.name || '').slice(0, 60) || '1', color: part.color.toLowerCase(), ...trackPart(part.id), peaks: trackPeaks(voiced.samples, voiced.sampleRate, { offsetSeconds: voiced.offsetSeconds, volume: guide.volume, mixSeconds }) });
            heard.push(voiced);
            // A part made from the singer's own singing goes as `choirParts` (its own kind of id), so the share page credits it
            // as AI made from their singing; every other published voice as `guides`.
            const voice = session.guideVoices[part.id];
            if (voice?.kind === 'real') (voice.choir ? choirParts : guides).push(...(voice.ids ?? []));
            if (voice?.kind === 'real' && (voice.ai || voice.choir)) ai = true;
        }
    }
    if (pitchOf) await addContours(tracks.slice(0, 9), heard, pitchOf(mixSeconds), mixSeconds);
    return { ...rendered, ai, tracks: tracks.slice(0, 12), guides: guides.slice(0, 16), choirParts: choirParts.slice(0, 16), beatZeroSeconds: session.project.template ? 0 : null };
}

/**
 * Each track's pitch over the stretch a video is made of, one part at a time in the worker (a phone finds a whole long
 * song's four parts slow, and the video shows a minute at most). A part that can't be read goes without: its tile shows
 * the waveform alone, and the share never fails for it. The tracker loads here, so no screen carries it from the start.
 */
async function addContours(tracks, heard, { startSeconds, endSeconds }, mixSeconds) {
    let trackInWorker;
    try {
        ({ trackInWorker } = await import('../pitchtrack.js'));
    } catch (error) {
        console.warn('The share goes without its pitch lines', error);
        return;
    }
    for (const [i, track] of tracks.entries()) {
        const { samples, sampleRate, offsetSeconds } = heard[i];
        const from = Math.max(0, Math.round((startSeconds - offsetSeconds) * sampleRate));
        const stretch = samples.subarray(from, Math.max(from, Math.round((endSeconds - offsetSeconds) * sampleRate)));
        if (!stretch.length) continue;
        try {
            track.contour = trackContour(await trackInWorker(stretch, sampleRate), { offsetSeconds: offsetSeconds + from / sampleRate, mixSeconds });
        } catch (error) {
            console.warn('A part goes without its pitch line', error);
        }
    }
}

/**
 * Stems (Plus): each recorded part on its own, dry, as a mono WAV's samples at its take's rate, lined
 * up from the song's start (so they line up again in any editor), its trims kept, and its breaths softened where the
 * part's switch says so (heardTake). [{ part, samples, sampleRate }]
 */
export function renderStems() {
    const length = session.contentLength + 0.5;
    return session.parts.filter((part) => kept.samples.get(part.id)).map((part) => {
        const sampleRate = part.sampleRate;
        const out = new Float32Array(Math.ceil(length * sampleRate));
        const stretch = trimmedSamples(heardTake(part), sampleRate, trimsOf(part));
        const at = Math.round((part.offsetSeconds + (part.nudgeSeconds || 0)) * sampleRate + trimsOf(part).start);
        for (let i = Math.max(0, -at); i < stretch.length && at + i < out.length; i++) out[at + i] = stretch[i];
        return { part, samples: out, sampleRate };
    });
}

/**
 * Make it sound good (js/polish.js): every audible voice as heard (a take's kept stretch, or a
 * guide), dry, in the parts' order, levelled, compressed, spread and in `room`, at -14 LUFS.
 */
// The band isn't in a first lesson's modules (band-style.js): loaded when a song's chords first play,
// from this page's own version (js/lazy.js: a newer one waiting reloads, never mixes).
const loadBand = lazyView(() => import('../band.js'));

/**
 * A template song's chords played by the band (js/band.js) in `style`: Sing's chords underneath
 * (keys, bass, and the groove in Pop and Swing), or with `tracks` just some of it.
 */
async function songBand(template, { transpose = 0, speed = 1, sampleRate, style = 'gentle', tracks = ['keys', 'bass', 'drums'] }) {
    const { bandFor, renderBand } = await loadBand();
    const endBeat = Math.max(...template.parts.map((p) => p.guide.notes.reduce((end, n) => Math.max(end, n.beat + n.length), 0)));
    const band = bandFor(template.chords, { endBeat, song: template, style });
    return renderBand(band, { bpm: template.tempo, sampleRate, endBeat, style, transpose, speed, drums: style !== 'gentle', tracks });
}

/** The song's chords on piano, for Export (the real piano when it's there): `{ samples, sampleRate }`, or null. */
async function pianoChords() {
    const template = session.project.template;
    if (!template?.chords?.length) return null;
    const sampleRate = kept.guidesRate ?? engine.sampleRate;
    const samples = await songBand(template, { transpose: session.project.transpose || 0, speed: session.practice?.speed ?? 1, sampleRate, tracks: ['keys'] });
    return { samples, sampleRate, offsetSeconds: 0 };
}

async function polishedMix(all, room, lengthSeconds, sampleRate, piano = null) {
    const voices = [];
    for (const part of session.parts) {
        for (const id of [part.id, guideId(part.id)]) {
            const level = all.get(id);
            const playing = engine.parts.get(id);
            if (!level?.audible || !playing) continue;
            const samples = id === part.id ? trimmedSamples(heardTake(part), part.sampleRate, trimsOf(part)) : playing.buffer.getChannelData(0);
            const sampleRate = id === part.id ? part.sampleRate : playing.buffer.sampleRate;
            voices.push({ samples, sampleRate, offsetSeconds: voiceMix(id, all).offsetSeconds, volume: level.volume, pan: level.pan, spread: level.spread ?? partSpread(part, all), audible: true, melody: isMelody(part) });
        }
    }
    if (piano) voices.push({ samples: piano.samples, sampleRate: piano.sampleRate, offsetSeconds: 0, volume: CHORDS_UNDER, pan: 0, spread: 0, audible: true, under: true });
    return polishRender({ voices, lengthSeconds, sampleRate, room });
}
