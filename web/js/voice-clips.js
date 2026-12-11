// A human voice in the lessons (docs/human-voice-plan.md): the clips a learn step names (`voice`: a list of slots), each
// an extra. Hillel, 2026-12-07: "Make sure courses work with/without record audio, it just upgrades once we have it". So a
// step never waits: what it offers is settled as it opens, from the clip lists this device already has (kept from an
// earlier screen or visit), and the fresh lists are for the steps after it. Offline, in another language, or with nothing
// recorded, a step offers nothing and is as it was.

import { reactive } from 'vue';
import { engine } from './audio.js';
import { clipList, courseOfSlot } from './course-clips.js';
import { locale } from './i18n.js';
import { local } from './storage.js';
import { prefs } from './stores/prefs.js';

const KEPT = 'stackapella.voiceClips'; // { course id: [clip] }, as last listed

/** Pressed, a clip sounds within this or counts as one that failed. */
export const READY_MS = 1000;

function kept() {
    try {
        const lists = JSON.parse(local.get(KEPT) || '{}');
        return lists && typeof lists === 'object' && !Array.isArray(lists) ? lists : {};
    } catch (error) {
        console.info('The kept clip lists could not be read', error?.message ?? error);
        return {};
    }
}

/** Each course's clips as last listed, and the courses listed on this visit. */
export const voices = reactive({ lists: kept(), fresh: {} });

/** What a clip is for, as it's counted (hv_play:unit): the hello, the first song, Home's welcome back, a unit's line (or any other), or a demonstration. */
export function voiceGroup(slot) {
    const name = String(slot).split('.').pop();
    return name === 'hello' ? 'hello' : name.startsWith('song-') ? 'song' : name.startsWith('back-') ? 'back' : /^(unit-|unheard$)/.test(name) ? 'unit' : 'demo';
}

// The first song's lines that speak of parts already sung: "your own voice is already there", "you're all four voices".
const SUNG_FIRST = { 'song-harmony': ['held'], 'song-tune': ['held'], 'song-high': ['held', 'tune', 'low'], 'song-done': ['held', 'tune', 'low', 'high'] };

/** Whether a line is true of someone who has sung these parts of their first song. */
export const voiceFits = (slot, sung) => (SUNG_FIRST[String(slot).split('.').pop()] ?? []).every((part) => (sung ?? []).includes(part));

/** Whether a lesson in `lang` may play it: speech only in its own language, singing marked `any` in every one. */
export function voiceSpeaks(clip, lang = locale.lang) {
    const language = clip.language ?? (clip.say ? null : 'any');
    return language === 'any' || language === String(lang).split('-')[0];
}

const listed = (slot, lists) => {
    const list = lists[courseOfSlot(slot)];
    return Array.isArray(list) ? list.find((clip) => clip?.slot === slot && clip.url) ?? null : null;
};

/** The clips a step naming `slots` offers now, in order: each decides for itself, and none waits. */
export function offeredVoices(slots, { lists = voices.lists, lang = locale.lang, online = navigator.onLine !== false } = {}) {
    if (!online) return [];
    return (slots ?? []).map((slot) => listed(slot, lists)).filter((clip) => clip && voiceSpeaks(clip, lang));
}

/** A clip taken down in Admin since its list was kept: this visit's list hasn't got it. */
export const voiceGone = (clip, { lists = voices.lists, fresh = voices.fresh } = {}) => !!fresh[courseOfSlot(clip.slot)] && !listed(clip.slot, lists);

/** Every slot a course's steps name. */
export const courseVoices = (course) => (course?.units ?? []).flatMap((unit) => unit.lessons.flatMap((lesson) => lesson.steps.flatMap((step) => step.voice ?? [])));

const asked = new Set(); // the courses asked for on this visit

/** Lists the clips of every course `slots` are from, once a visit, for the steps opened after. */
export async function loadVoices(slots) {
    const courses = [...new Set(slots.map(courseOfSlot))].filter((id) => !asked.has(id));
    await Promise.all(courses.map(async (id) => {
        asked.add(id);
        try {
            voices.lists[id] = [...(await clipList(id)).values()];
            voices.fresh[id] = true;
            local.set(KEPT, JSON.stringify(voices.lists));
        } catch (error) {
            asked.delete(id); // the next lesson asks again; until then, what was kept
            console.info('The lesson has no clip list', error?.message ?? error);
        }
    }));
}

// ---- Spoken lines that play by themselves (the coordinator for Hillel, 2026-12-07): never until someone has chosen to hear one.
const SKIPS = 2; // skipped in a row: back to tapping, until Settings turns it on

/** What a spoken line heard changes: `tap` (they played it), `end` (heard out) or `skip` (one that played by itself). */
export function afterLine({ auto, skips }, what) {
    if (what === 'tap') return { auto: auto ?? true, skips: 0 };
    if (what === 'end') return { auto, skips: 0 };
    return skips + 1 >= SKIPS ? { auto: false, skips: 0 } : { auto, skips: skips + 1 };
}

export function lineHeard(what) {
    const { auto, skips } = afterLine({ auto: prefs.spokenAuto, skips: prefs.spokenSkips }, what);
    Object.assign(prefs, { spokenAuto: auto, spokenSkips: skips });
}

const PLAYED = 'stackapella.linesPlayed'; // the slots of the lines this device has played

function playedLines() {
    try {
        const slots = JSON.parse(local.get(PLAYED) || '[]');
        return Array.isArray(slots) ? slots : [];
    } catch (error) {
        console.info('The lines played could not be read', error?.message ?? error);
        return [];
    }
}

/** Whether this device has ever played a line: one plays by itself once ever, then waits for a tap (the coordinator, 2026-12-09). */
export const linePlayed = (slot) => playedLines().includes(slot);

export function keepPlayed(slot) {
    if (!linePlayed(slot)) local.set(PLAYED, JSON.stringify([...playedLines(), slot]));
}

/** The line of `clips` that may play by itself: spoken, not a demonstration with a few words in it, and never played here. */
export const firstLine = (clips) => clips.find((clip) => clip.say && voiceGroup(clip.slot) !== 'demo' && !linePlayed(clip.slot)) ?? null;

/**
 * Whether a spoken line may play by itself now: chosen, sound already let play by a tap, nothing playing or recording, in
 * view, and no data to save. A mic left open by the lesson before isn't listening; one about to listen stops it (hush()).
 */
export function mayPlayItself() {
    if (prefs.spokenAuto !== true || engine.playing || engine.ctx?.state !== 'running' || document.hidden) return false;
    return !navigator.connection?.saveData && !matchMedia('(prefers-reduced-data: reduce)').matches;
}

/** Whether Settings has anything to switch: a spoken line to hear in this language, or a choice already made. */
export const spokenKnown = () => prefs.spokenAuto !== null || Object.values(voices.lists).some((list) => Array.isArray(list) && list.some((clip) => clip?.say && voiceSpeaks(clip)));

let meter = null; // listens to everything the app plays
/** Whether the app is sounding now (a chime, a fanfare, a lesson's notes). */
export function sounding() {
    if (meter?.context !== engine.ctx) {
        meter = engine.ctx.createAnalyser();
        engine.playBus.connect(meter);
    }
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    return samples.some((value) => Math.abs(value) > 0.001);
}

const files = new Map(); // url: a promise of the file's bytes

/** A clip's file, fetched once (as its step opens). Not decoded: that needs the audio, which waits for a tap. */
export function voiceFile(url) {
    if (!files.has(url)) {
        files.set(url, fetch(url)
            .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(`clip ${response.status}`))))
            .catch((error) => {
                files.delete(url);
                throw error;
            }));
    }
    return files.get(url);
}

/** A clip's sound (after unlock()). decodeAudioData empties what it's given, so it's given a copy. */
export async function voiceSound(url) {
    const bytes = await voiceFile(url);
    return engine.ctx.decodeAudioData(bytes.slice(0));
}

/** `promise`, or a failure once READY_MS have passed (a screen's timer, never audio). */
export const inTime = (promise) => {
    let timer;
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('the clip was not ready in time')), READY_MS)));
    return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};
