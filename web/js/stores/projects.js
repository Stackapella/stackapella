// Projects and their parts. The only module that knows where they're stored: IndexedDB, the
// working copy, and through the outbox (stores/cloud.js) the account, while signed in.

import { markRaw, reactive, shallowReactive, toRaw, watch } from 'vue';
import * as db from '../db.js';
import { local } from '../storage.js';
import { peaks } from '../dsp.js';
import { keptFrom, keptKey } from '../kept-takes.js';
import { notTheirs } from '../choir-take-state.js';
import { earliestSong, ownSong } from '../first-week.js';
import { chosenView, isNewSinger, PRACTICE_DEFAULTS } from '../practice.js';
import { firstPhrase, loadTemplate, partsFor } from '../templates.js';
import { PART_COLORS, transposeKey } from '../theme.js';
import { changed, deleted, movedInNow, onCloudChange, othersTakesOut, undoDeleted } from './cloud.js';
import { account, loadAccount } from './account.js';
import { count } from '../usage.js';

// Another device changed something: the lists show it.
onCloudChange(() => projects.loaded && loadProjects().catch((error) => console.error('The projects did not reload', error)));

// `list` is the person's projects (what the projects page shows; the free plan's limit is storage, 2026-11-07);
// `all` adds the beta singers' recording projects, which are kept apart (docs/beta-singers-plan.md).
export const projects = reactive({ list: [], all: [], loaded: false });

// Someone else here (or no one): an AI choir's take waiting on this device shows only to whoever sang it.
// (Not read: this device's data was just deleted, or a newer version of the app has it, and the page says to reload.)
watch(() => account.me?.id, () => projects.loaded && loadProjects().catch((error) => console.warn('The projects were not listed again', error)));


/**
 * Whether all that was ever sung on a copy is flights of Fly the Song (group-songs.js, earlierVersion). A flight is marked only on the device it was
 * flown on, and an earlier take kept under one isn't marked at all: with any take that can't be told, no.
 */
export function onlyFlights(parts) {
    const sung = parts.filter((p) => p.frames > 0 || p.keptTakes?.length);
    return sung.length > 0 && sung.every((p) => p.frames > 0 && !!p.takeId && p.flight?.takeId === p.takeId && !p.keptTakes?.length);
}

/** When the last flight kept on this device was sung, its take still the one flown and not gone back from (flight-layers.js); 0 with none. */
export const flownAt = (parts) => Math.max(0, ...parts.map((p) => (p.frames > 0 && !!p.takeId && p.flight?.takeId === p.takeId && !p.flight.leaves && p.recordedAt) || 0));

/** A project as the list shows it, with its parts' sizes and waveform peaks for the thumbnail. */
async function summarise(project) {
    const parts = (await db.allBy('parts', 'projectId', project.id)).sort((a, b) => a.order - b.order);
    const length = parts.reduce((max, p) => Math.max(max, p.offsetSeconds + Math.max(p.frames / p.sampleRate, p.guideSeconds ?? 0)), 0);
    // A template part with no take yet shows its guide.
    // deviceBytes: the takes as 16-bit, as they're kept here and sent up (Storage shows it until the account counts it).
    return { ...project, partCount: parts.length, recordedCount: parts.filter((p) => p.frames > 0).length, yourParts: parts.filter((p) => p.frames > 0 && p.templatePartKey).map((p) => p.templatePartKey), sungAt: Math.max(0, ...parts.map((p) => (p.frames > 0 && p.recordedAt) || 0)), length, recorded: parts.some((p) => p.frames > 0), onlyFlights: onlyFlights(parts), flownAt: flownAt(parts), everyPart: parts.length > 0 && parts.every((p) => p.frames > 0), deviceBytes: parts.reduce((sum, p) => sum + ((p.frames || 0) + (p.keptTakes ?? []).reduce((k, t) => k + (t.frames || 0), 0)) * 2, 0), thumbnail: markRaw(parts.map((p) => ({ peaks: p.peaks ?? p.guidePeaks, color: p.color }))) };
}

export async function loadProjects() {
    if (!(await listed())) return;
    // Another tab may be the one that brings the rest back, and tells only itself: listed again once this tab's own turn at it is over.
    movedInNow().catch((error) => console.info('The songs did not all move', error?.message ?? error)).then(listed).catch((error) => console.warn('The projects were not listed again', error));
}

let latest = null; // the list begun last: only that one is shown
/** Lists the songs. Whether they were still changing hands as they were read (js/sync.js, moveIn): some may have been on their way. */
function listed() {
    const mine = (latest = (async () => {
        const me = account.me?.id;
        const owner = await db.get('meta', 'owner'); // read first: once it says they're this account's, every one of them is back
        const changing = !!me && !!owner && owner !== me;
        // A friend's song doesn't say which account sings in it: while the last one's are leaving, it can be theirs.
        const list = (await db.all('projects')).filter((p) => !notTheirs(p, me) && !(changing && p.shared));
        const all = (await Promise.all(list.map(summarise))).sort((a, b) => b.updatedAt - a.updatedAt);
        if (mine !== latest) return latest; // begun since, for whoever is here now
        if (account.me?.id !== me) return listed();
        ownSong.at = earliestSong(list);
        projects.all = all;
        projects.list = all.filter((p) => !p.beta);
        projects.loaded = true;
        return changing;
    })());
    return mine;
}

/** What the last-changed project used: a new one starts the same (docs/decisions.md). */
const LAST_SETTINGS = 'stackapella.newProject';
const STARTING = { bpm: 90, key: null, timeSignature: '4/4', countInBars: 1, metronome: true };

export function lastSettings() {
    try {
        const kept = JSON.parse(local.get(LAST_SETTINGS) || '{}');
        return { ...STARTING, ...Object.fromEntries(Object.entries(kept).filter(([key]) => key in STARTING)) };
    } catch {
        return { ...STARTING };
    }
}

/** Remembers a project's settings for the next new one (a plain project's, not a template's). */
export function rememberSettings({ bpm, key, timeSignature, countInBars, metronome }) {
    local.set(LAST_SETTINGS, JSON.stringify({ bpm, key, timeSignature, countInBars, metronome }));
}

/** Whether whoever is here reads the staff: the Staff view is the one they chose in Sing. Fly the Song writes real notes for them (js/flight-written.js). */
export async function readsStaff(templateId) {
    const list = projects.loaded ? projects.all : (await db.all('projects')).filter((p) => !notTheirs(p, account.me?.id));
    return chosenView(list, templateId) === 'staff';
}

/** A project's parts, its template, and each part's take (samples, by part id), for a lesson to score. */
export async function takesOf(projectId) {
    const project = await db.get('projects', projectId);
    const parts = await db.allBy('parts', 'projectId', projectId);
    const takes = new Map();
    for (const part of parts) {
        if (part.frames > 0) takes.set(part.id, await db.getAudio(part.id));
    }
    return { project, parts, template: project?.template ?? null, takes };
}

/** Whether this singer is still new (practice.js isNewSinger): offered the melody first. */
export async function newSinger({ projectId = null, templateId = null, me = null } = {}) {
    const [parts, list] = await Promise.all([db.all('parts'), db.all('projects')]);
    return isNewSinger(parts, list.filter((p) => !notTheirs(p, account.me?.id)), { projectId, templateId, me });
}

/** The project as kept on the device now (the sync may have saved it since a screen read it). */
export async function storedProject(id) {
    return (await db.get('projects', id)) ?? null;
}

export { shownTitle } from '../project-title.js'; // on its own, so a screen can say a song's name without this store

export async function createProject(fields) {
    if (!projects.loaded) {
        await loadProjects();
    }
    const now = Date.now();
    // Plain: a screen's own fields (a choir's parts, a lesson's place) can hold something Vue watches, which can't be stored.
    const project = plainCopy({
        id: crypto.randomUUID(),
        title: '', // named later, in the studio; lists show a placeholder until then
        ...lastSettings(),
        createdAt: now,
        updatedAt: now,
        ...fields,
    });
    await db.put('projects', project);
    await changed('project', project);
    ownSong.at ??= project.createdAt;
    const summary = await summarise(project);
    projects.all.unshift(summary);
    if (!project.beta) projects.list.unshift(summary);
    if (!project.beta && !project.course && !project.yourSong) count('song_created'); // a song of their own (a copy or an import too), not a beta or lesson one, nor Your first song's (every new singer's)
    return project;
}

/**
 * A deep copy without Vue's proxies, which IndexedDB can't store: a reactive object spread into a
 * plain one keeps its nested objects as proxies.
 */
function plainCopy(value) {
    const raw = toRaw(value);
    if (Array.isArray(raw)) return raw.map(plainCopy);
    if (raw && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype) {
        return Object.fromEntries(Object.entries(raw).map(([key, item]) => [key, plainCopy(item)]));
    }
    return raw; // numbers, strings, typed arrays and the like are stored as they are
}

// The sync's own fields: kept as the account last said, whatever an open screen's copy has. The
// version is the one exception: a copy read before another device's change (pulled while it was
// open) saves at the version it read, so the account answers "Changed on another device" instead of
// losing that change; behind only this device's own saves, it takes the latest (js/sync.js).
const PROJECT_SYNC = ['notSaved', 'readOnly', 'ownVersion', 'accountId', 'restored', 'awayFor'];
const PART_SYNC = ['syncedTakeId', 'takeWaiting', 'takeRefused', 'backFor', 'ownVersion'];
function keepSync(fields, plain, had) {
    const read = plain.version;
    Object.assign(plain, Object.fromEntries(fields.map((f) => [f, had?.[f] ?? plain[f] ?? null])));
    const pulledSince = had && typeof read === 'number' && had.version !== read && had.ownVersion !== had.version;
    plain.version = pulledSince ? read : had?.version ?? read ?? null;
    return plain;
}

// Deleted here this visit, 'going' and then 'gone': a save still on its way for one (Sing closing it as it goes) never brings it
// back. Put back since (an Undo, Recently deleted, a backup), it's saved as any song is.
const gone = shallowReactive(new Map());
/** Whether a song was deleted here, and not brought back. */
export const deletedHere = (id) => gone.has(id);
const goneParts = new Set(); // the same, for the parts deleted one by one

/** Saves a project's settings. `there`: only one still on the device; deleted in another tab, it isn't made again. */
export async function saveProject(project, { there = false } = {}) {
    const plain = { ...plainCopy(project), updatedAt: Date.now() };
    const saved = await db.together(['projects'], async (at) => {
        const had = await at.get('projects', plain.id);
        if (gone.get(plain.id) === 'going' || (!had && (there || gone.has(plain.id)))) return false;
        keepSync(PROJECT_SYNC, plain, had);
        // A friend's song or their own is for the device to say: a tab of whoever was here before may have the other copy of it.
        if (had?.shared) plain.shared = had.shared;
        else if (had) delete plain.shared;
        await at.put('projects', plain);
        return true;
    });
    if (!saved) return plain;
    gone.delete(plain.id);
    await changed('project', plain);
    const index = projects.list.findIndex((p) => p.id === plain.id);
    const indexAll = projects.all.findIndex((p) => p.id === plain.id);
    if (index >= 0 || indexAll >= 0) {
        const summary = await summarise(plain);
        if (index >= 0) projects.list[index] = summary;
        if (indexAll >= 0) projects.all[indexAll] = summary;
    }
    return plain;
}

/**
 * Deletes a project with its parts and takes. Returns an undo that puts it all back (the toast's
 * Undo); signed in, the account keeps it in Recently deleted for 30 days too.
 */
export async function deleteProject(id) {
    gone.set(id, 'going');
    let project;
    let parts;
    const audio = new Map();
    try {
        await atMost(Promise.allSettled(turns.values())); // a take on its way in goes with the song, and comes back with it
        await othersTakesOut(id);
        // Read and taken away as one: what another tab saves is in what Undo puts back, or finds the song gone.
        ({ project, parts } = await db.together(TAKES, async (at) => {
            const all = { project: await at.get('projects', id), parts: await at.allBy('parts', 'projectId', id) };
            for (const part of all.parts) {
                for (const key of [part.id, ...(part.keptTakes ?? []).map((k) => keptKey(k.takeId))]) {
                    audio.set(key, await at.get('audio', key));
                    await at.remove('audio', key);
                }
                await at.remove('parts', part.id);
            }
            await at.remove('projects', id);
            return all;
        }));
    } catch (error) {
        gone.delete(id); // still here: it saves as before
        throw error;
    }
    gone.set(id, 'gone');
    projects.list = projects.list.filter((p) => p.id !== id);
    projects.all = projects.all.filter((p) => p.id !== id);
    if (project) await deleted('project', project);
    return async () => {
        gone.delete(id);
        if (!project) return;
        await db.together(TAKES, async (at) => {
            await at.put('projects', project);
            for (const part of parts) await putBack(at, part, audio);
        });
        await undoDeleted(project);
        await loadProjects();
    };
}

const GUIDE_FRAMES_PER_PEAK = 512;
let persisting = null;

/**
 * Makes a project from a harmony template: one slot per part, each with its guide's length and
 * waveform outline (for the projects page). Counts toward the free limit like any project, except
 * a beta singer's recording project (`beta`), which is kept apart.
 */
export async function startFromTemplate(whole, { transpose = 0, focusKey = null, singers = null, beta = null, course = null, idea = null, choir = null, keyChosen = false, renderGuides = true, taste = false } = {}) {
    // A guest's taste of a library song: its first phrase, then the free account's invitation (Sing; Hillel, 2026-11-15).
    const template = taste ? (firstPhrase(toRaw(whole)) ?? whole) : whole;
    const project = await createProject({
        title: template.title,
        bpm: template.tempo,
        key: transposeKey(template.key, transpose),
        timeSignature: template.timeSignature,
        countInBars: 1,
        metronome: false,
        template: plainCopy(template),
        transpose,
        singers: partsFor(template, singers ?? undefined).filter((p) => p.kind !== 'instrument').length,
        // A new project hears its real voices without being told they're new.
        practice: { ...PRACTICE_DEFAULTS, seedVoices: true, ...(keyChosen ? { sing: { keyChosen: true } } : {}) },
        ...(beta ? { beta } : {}),
        ...(course ? { course } : {}), // a song a lesson opened: listed, but not counted toward the limit
        ...(choir ? { choir: choir.requestId ? choir : { ...choir, whose: account.me?.id ?? null } } : {}), // Hear yourself as a choir (js/own-choir.js): { requestId } once its song is asked for; before that, whose take it is
        ...(idea ? { idea } : {}), // an idea's tune (docs/ideas-app-plan.md): { id, writer, partKey }, to add your voice to it
        ...(taste ? { taste: { song: whole.id } } : {}), // the song's first phrase only, until an account opens the rest (wholeSong)
    });
    // `renderGuides: false` (a song's Start from its sheet): Sing opens at once and its session renders the guides as it
    // opens (a part's real voice where there is one, the synth otherwise), while the singer reads how to sing. Rendering
    // every part here first held Start back by seconds on a phone (four synth renders, one after another, often thrown
    // away for the real voices: the speed pass, 2026-11-12). A lesson's song opens straight on singing: it renders first.
    for (const part of partsFor(template, singers ?? undefined)) {
        const slot = await makeSlot(project, template, part, transpose, {}, { render: renderGuides });
        if (part.key === focusKey) project.practice.focus = slot.id;
    }
    return saveProject(project);
}

/**
 * A guest's taste (startFromTemplate's `taste`), now signed in: the whole song in its place, so they keep going where they
 * were. Each part's guide runs the song's length (the session renders it as it opens), the parts the first phrase left
 * out are added, and the part they sang has its first phrase heard already. Null when it isn't a taste, or the song
 * didn't come (Sing goes on with the phrase, and tries again next time).
 */
export async function wholeSong(projectId) {
    const project = await db.get('projects', projectId);
    if (!project?.taste) return null;
    if (!account.loaded) await loadAccount();
    if (!account.me) return null;
    let whole;
    try {
        whole = await loadTemplate(project.taste.song);
    } catch (error) {
        console.warn("The whole song didn't come: Sing goes on with its first phrase", error);
        return null;
    }
    const { forgetGuides } = await import('../guides.js');
    forgetGuides(whole.id);
    const parts = await db.allBy('parts', 'projectId', projectId);
    const transpose = project.transpose || 0;
    const sung = partsFor(whole, project.singers || undefined);
    for (const part of sung) {
        const slot = parts.find((p) => p.templatePartKey === part.key);
        if (slot) await savePart({ ...slot, guideSeconds: notesSeconds(part, whole.tempo), guidePeaks: null });
        else await makeSlot(project, whole, part, transpose, {}, { render: false });
    }
    const progress = Object.fromEntries(Object.entries(project.practice?.progress ?? {}).map(([key]) => [key, { step: 'listen', phrases: { 0: 1 } }]));
    const { taste: _taste, ...rest } = project;
    return saveProject({ ...rest, template: plainCopy(whole), practice: { ...project.practice, progress } });
}

/**
 * Harmonise my song (docs/harmonise-my-song-plan.md): an own song takes the template made from one
 * of its takes. That take's part becomes the tune's (its take and offsets untouched), and each other
 * part of the template is added as a guide part to learn and record over, after the song's own parts.
 */
export async function adoptTemplate(projectId, template, melodySlotId) {
    const project = await db.get('projects', projectId);
    if (!project) throw new Error('not_found');
    const plain = plainCopy(template);
    const parts = await db.allBy('parts', 'projectId', projectId);
    const melodyKey = (plain.parts.find((p) => p.melody) ?? plain.parts[0]).key;
    const tune = parts.find((p) => p.id === melodySlotId);
    if (tune) await savePart({ ...tune, templatePartKey: melodyKey });
    let order = Math.max(-1, ...parts.map((p) => p.order ?? 0));
    for (const part of plain.parts) {
        if (part.key !== melodyKey) await makeSlot(project, plain, part, 0, { order: ++order });
    }
    return saveProject({ ...project, template: plain, transpose: 0, key: plain.key, bpm: plain.tempo, timeSignature: plain.timeSignature, singers: Math.max(project.singers ?? 0, partsFor(plain).filter((p) => p.kind !== 'instrument').length) });
}

/** A slot for `part` of a template project, with its guide's length and outline. */
export async function makeSlot(project, template, part, transpose = 0, extra = {}, { render = true } = {}) {
    const sampleRate = 48000;
    const order = template.parts.indexOf(part);
    // The guides' renderer (with the synth and scoring) loaded when a song is started, not with the store: Home lists your
    // songs with this store and never renders a guide (2026-11-12, main.js's split). `render: false` leaves the outline
    // to the session that opens next (it renders every guide as it opens) and takes the length from the notes.
    const guide = render ? await (await import('../guides.js')).renderGuide({ templateId: template.id, templateVersion: template.version, part, tempo: template.tempo, transpose, sampleRate }) : null;
    const id = crypto.randomUUID();
    const slot = {
        id,
        projectId: project.id,
        name: part.name,
        color: PART_COLORS[order % PART_COLORS.length],
        order,
        volume: 1,
        pan: 0,
        muted: false,
        solo: false,
        offsetSeconds: 0,
        nudgeSeconds: 0,
        sampleRate,
        frames: 0,
        framesPerPeak: GUIDE_FRAMES_PER_PEAK,
        peaks: null,
        templatePartKey: part.key,
        ...(part.kind === 'instrument' ? { kind: 'instrument' } : {}),
        useGuide: false,
        guideSeconds: guide ? guide.length / sampleRate : notesSeconds(part, template.tempo),
        guidePeaks: guide ? peaks(guide, GUIDE_FRAMES_PER_PEAK) : null,
        createdAt: Date.now(),
        ...extra,
    };
    await savePart(slot);
    return slot;
}

/** How long a part's guide runs, from its notes (seconds at `tempo`): the last note's end. */
export function notesSeconds(part, tempo) {
    const end = Math.max(0, ...(part.guide?.notes ?? []).map((n) => n.beat + n.length));
    return tempo > 0 ? (end * 60) / tempo : 0;
}

/** A project with its parts (in order) and each part's samples. */
export async function openProject(id) {
    // A friend's song says nothing of whose copy it is: while the songs change hands it may be the last one's (loadProjects), so that's waited for.
    const changing = async () => !!account.me && ![null, account.me.id].includes((await db.get('meta', 'owner')) ?? null) && !!(await db.get('projects', id))?.shared;
    // However long that takes: "not on this device" would be wrong. Over, and still not theirs (no room, say), it isn't here for them.
    for (let turn = null; await changing(); ) {
        if (turn === movedInNow()) return null;
        turn = movedInNow();
        await Promise.allSettled([turn]);
    }
    const project = await db.get('projects', id);
    if (!project || notTheirs(project, account.me?.id)) {
        return null;
    }
    const parts = (await db.allBy('parts', 'projectId', id)).sort((a, b) => a.order - b.order);
    const samples = new Map();
    for (const part of parts) {
        const data = await db.getAudio(part.id);
        if (data) {
            samples.set(part.id, data);
        }
    }
    return { project, parts, samples };
}

const TAKES = ['projects', 'parts', 'audio']; // where a part's takes are: written, taken away and put back as one

// What's done to a part's takes goes one after another. A Solo tap saved while its new take is would put the one before back over it, and one still
// waiting as the part is deleted would bring it back without its sound.
const turns = new Map(); // part id -> its newest turn, not over yet
const TURN_MS = 5000; // the longest any waits for those before it: one that hangs never holds the next save, or a delete

/** `work` over, however it ended, or TURN_MS gone by. */
const atMost = (work) => work && Promise.race([Promise.allSettled([work]), new Promise((resolve) => setTimeout(resolve, TURN_MS))]);

function inTurn(partId, task) {
    const mine = Promise.resolve(atMost(turns.get(partId))).then(task); // whoever asked for the last one was told if it failed
    const over = () => turns.get(partId) === mine && turns.delete(partId);
    turns.set(partId, mine);
    mine.then(over, over);
    return mine;
}

/**
 * Saves a part's settings, and its audio when `samples` is given: all of it, or nothing. `there`: only a part that's still on the device, in a song that is;
 * `made`: a new one, in a song that is. One deleted here isn't made again. `takeId`: the new take's, when the screen has it already. Resolves to the part as
 * saved, or null when it wasn't.
 */
export function savePart(part, samples = null, how = {}) {
    return inTurn(part.id, () => writePart(part, samples, how).catch((error) => {
        // Broken off by the browser (iOS does as the phone locks): singing is written once more, from the start. With no room left it would only fail again.
        if (!samples || error?.name === 'QuotaExceededError') throw error;
        console.warn('A take was not written; once more', error);
        return writePart(part, samples, how);
    }));
}

/** What a part's row says of its take. */
const TAKE_FIELDS = ['takeId', 'frames', 'sampleRate', 'framesPerPeak', 'peaks', 'offsetSeconds', 'nudgeSeconds', 'trimStartFrames', 'trimEndFrames', 'recordedAt', 'recordedWith', 'score', 'scoring', 'flight'];
/** Whether a part's row and a copy of it are of the same take, or both of none. `takeWas`: the ids the row's take had before the sync gave it another (js/sync.js). */
const sameTake = (row, copy) => (row.frames || 0) === (copy.frames || 0) && (!row.frames || [row.takeId ?? null, ...(row.takeWas ?? [])].includes(copy.takeId ?? null));

async function writePart(part, samples, { there = false, made = false, clear = false, takeId = null, by = account.me?.id } = {}) {
    const sound = samples instanceof Int16Array ? samples : samples ? db.toInt16(samples) : null;
    const plain = plainCopy(part); // deep: a nested object set from a screen (a score) can be a proxy
    const saved = await db.together(TAKES, async (at) => {
        const had = await at.get('parts', plain.id);
        const project = await at.get('projects', plain.projectId);
        if (((there || made) && !project) || (!had && (there || goneParts.has(plain.id))) || (!project && gone.has(plain.projectId))) return false;
        // Recording over a take keeps it (Hillel: "keep all takes so users can swap to try"): its audio
        // under its own key, its details in the part's keptTakes, newest first.
        const old = sound && had?.frames > 0 && !(takeId && had.takeId === takeId) ? await at.get('audio', plain.id) : null;
        const replaced = old ? keptFrom(had) : null;
        if (replaced) await at.put('audio', old, keptKey(replaced.takeId));
        if (sound) await at.put('audio', sound, plain.id);
        if (clear) await at.remove('audio', plain.id);
        // A part made in a friend's project is the singer's own (the owner's are the project's).
        if (!had && !plain.createdBy && account.me && project?.shared) plain.createdBy = { id: account.me.id, name: account.me.name };
        if (had?.createdBy) plain.createdBy = had.createdBy; // named since this screen read it: sung with no one signed in (js/sync.js, guests)
        keepSync(PART_SYNC, plain, had);
        // Settings saved from a copy that has another take than the device (one still being saved, or that couldn't be; one sung in another tab): the row
        // goes on saying what its sound is.
        if (!sound && !clear && had && !sameTake(had, plain)) for (const field of TAKE_FIELDS) if (field in had || field in plain) plain[field] = had[field] ?? null;
        // A new recording is a new take (the account's takes are immutable); otherwise it's the same one.
        plain.takeId = sound ? takeId ?? crypto.randomUUID() : plain.frames > 0 ? had?.takeId ?? plain.takeId ?? null : null;
        // The kept takes are the device's record: a screen's copy of the part never replaces them. Nor what the take was called before.
        plain.takeWas = sound || clear ? null : had?.takeWas ?? null;
        // Who sang it, for as long as it's only here: someone else may be signed in by now, in another tab (js/sync.js, anotherSinger).
        // Null: no one was signed in. A take that says nothing (from before takes did) goes on saying nothing (js/sync.js, guests).
        plain.sungBy = sound ? by ?? null : clear ? undefined : (had ?? plain).sungBy;
        plain.comes = sound || clear ? null : had?.comes ?? null;
        plain.keptTakes = replaced ? [replaced, ...(had.keptTakes ?? [])] : had?.keptTakes ?? plain.keptTakes ?? [];
        await at.put('parts', plain);
        return true;
    });
    if (!saved) return null;
    // Asked on the first recording, not before: Firefox asks the person (operations-plan.md).
    if (sound) persisting ??= db.persist();
    await partChanged(plain);
    return plain;
}

/** A part saved goes to the account too. It's on the device by now: failing to note that never says it wasn't saved, or it would be put back as it was. */
const partChanged = (part) => changed('part', part).catch((error) => console.error('A part saved is not noted for the account yet', error));

/**
 * Saves a take whose song may be closed, and deleted meanwhile: here, by the sync, or with the last account's as another signs in. Resolves to the part as
 * saved, or null when it or its song is gone. It never deletes a sound: with the part or song gone nothing's written, and gone just after, its delete had
 * all of it. `made`: a part of its own, new with this take.
 */
export async function saveLateTake(part, samples, { made = false, takeId = null, by } = {}) {
    const saved = await savePart(part, samples, { made, there: !made, takeId, by });
    if (!saved) return null;
    try {
        const song = await db.get('projects', part.projectId);
        if (song) await saveProject(song, { there: true });
        return (await db.get('parts', part.id)) ?? null;
    } catch (error) {
        console.error('A take is saved, its song not marked as changed', error);
        return saved;
    }
}

/**
 * A kept take back as the part's current one; the current one is kept in its place. Nudge and trim
 * start again (a trim made for one take rarely fits another). A take the account already has stays
 * its own (the sync switches the part to it); one it lacks goes up as a new take.
 */
export function useKeptTake(partId, takeId) {
    return inTurn(partId, async () => {
        const used = await db.together(TAKES, async (at) => {
            const had = await at.get('parts', partId);
            const entry = had?.keptTakes?.find((k) => k.takeId === takeId);
            const sound = entry ? await at.get('audio', keptKey(takeId)) : null;
            if (!sound) return null;
            const current = had.frames > 0 ? await at.get('audio', partId) : null;
            const rest = had.keptTakes.filter((k) => k.takeId !== takeId);
            const keptTakes = current ? [keptFrom(had), ...rest] : rest;
            if (current) await at.put('audio', current, keptKey(keptTakes[0].takeId));
            await at.put('audio', sound, partId);
            await at.remove('audio', keptKey(takeId));
            const plain = {
                ...had,
                frames: entry.frames,
                sampleRate: entry.sampleRate,
                framesPerPeak: entry.framesPerPeak ?? had.framesPerPeak,
                peaks: entry.peaks,
                offsetSeconds: entry.offsetSeconds,
                recordedAt: entry.recordedAt,
                score: entry.score,
                nudgeSeconds: 0,
                trimStartFrames: 0,
                trimEndFrames: 0,
                takeId,
                takeWas: null,
                sungBy: entry.by,
                comes: null,
                syncedTakeId: entry.synced ? takeId : had.syncedTakeId ?? null,
                keptTakes,
            };
            await at.put('parts', plain);
            return { part: plain, samples: heard(sound) };
        });
        if (used) await partChanged(used.part);
        return used;
    });
}

/** A stored take as it's played. */
const heard = (sound) => (sound instanceof Int16Array ? db.toFloat32(sound) : sound ?? null);

/** A part's current take kept among its earlier ones, as one recorded over is: for a part about to be cleared (clearTake). */
export function shelveTake(partId) {
    return inTurn(partId, () => db.together(TAKES, async (at) => {
        const had = await at.get('parts', partId);
        const sound = had?.frames > 0 ? await at.get('audio', partId) : null;
        if (!sound) return;
        const entry = keptFrom(had);
        await at.put('audio', sound, keptKey(entry.takeId));
        await at.put('parts', { ...had, keptTakes: [entry, ...(had.keptTakes ?? [])] });
    }));
}

/** A kept take gone from the device (never the current one). Returns what it was, or null. */
export function deleteKeptTake(partId, takeId) {
    return inTurn(partId, () => db.together(TAKES, async (at) => {
        const had = await at.get('parts', partId);
        const entry = had?.keptTakes?.find((k) => k.takeId === takeId);
        if (!entry) return null;
        await at.remove('audio', keptKey(takeId));
        await at.put('parts', { ...had, keptTakes: had.keptTakes.filter((k) => k.takeId !== takeId) });
        return entry;
    }));
}

/** Removes a part's recording but keeps the part (a template slot goes back to its guide). */
export function clearTake(part) {
    return inTurn(part.id, () => writePart({ ...toRaw(part), frames: 0, peaks: null }, null, { there: true, clear: true }));
}

/** A deleted part back, and its delete called off, in one step: a sync in between would send the delete. Null when its song is gone. */
const undone = ({ part, sound }) => db.together([...TAKES, 'outbox'], async (at) => {
    if (!(await at.get('projects', part.projectId))) return null;
    await at.remove('outbox', `deletePart:${part.id}`);
    return putBack(at, { ...part, backFor: null }, new Map([[part.id, sound]])); // asked for by hand: its take brings it back whatever it did before (js/sync.js)
});

/**
 * Deletes a part and its take, once what was being saved of it is in. The earlier takes' sounds stay where they are. Returns an undo that puts back what
 * was on the device: it resolves to `{ part, samples }`, or null when there was nothing, or its song is gone.
 */
export async function deletePart(id) {
    const { part, sound } = await inTurn(id, async () => {
        let was = null;
        goneParts.add(id);
        try {
            const its = await db.get('parts', id);
            if (its) await othersTakesOut(its.projectId);
            was = await db.together(TAKES, async (at) => {
                const all = { part: await at.get('parts', id), sound: await at.get('audio', id) };
                await at.remove('audio', id);
                await at.remove('parts', id);
                return all;
            });
            if (was.part) await deleted('part', was.part);
            return was;
        } catch (error) {
            goneParts.delete(id); // still here, or here again: it saves as before
            if (was?.part) await undone(was);
            throw error;
        }
    });
    return () => inTurn(id, async () => {
        goneParts.delete(id);
        const back = part && (await undone({ part, sound }));
        if (!back) return null;
        await partChanged(back);
        return { part: back, samples: heard(await db.get('audio', id)) };
    });
}

/**
 * An Undo's: `part` as it was, with its sounds (`audio`, by key). Recorded again since, in a tab that didn't know it was deleted, it keeps that take, and
 * what it had before is among its earlier ones.
 */
async function putBack(at, part, audio) {
    const now = await at.get('parts', part.id);
    const sound = audio.get(part.id);
    for (const [key, stored] of audio) if (stored && key !== part.id && part.keptTakes?.some((k) => keptKey(k.takeId) === key)) await at.put('audio', stored, key);
    if (!(now?.frames > 0) || now.takeId === part.takeId) {
        if (sound) await at.put('audio', sound, part.id);
        await at.put('parts', part);
        return part;
    }
    const was = sound && part.frames > 0 ? keptFrom(part) : null;
    if (was) await at.put('audio', sound, keptKey(was.takeId));
    const before = [...(was ? [was] : []), ...(part.keptTakes ?? [])].filter((k) => !now.keptTakes?.some((n) => n.takeId === k.takeId));
    const both = { ...now, keptTakes: [...(now.keptTakes ?? []), ...before] };
    await at.put('parts', both);
    return both;
}
