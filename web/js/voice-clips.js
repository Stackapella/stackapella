// A human voice in the lessons (docs/human-voice-plan.md): the clips a learn step names (`voice`: a list of slots), each
// an extra. Hillel, 2026-12-07: "Make sure courses work with/without record audio, it just upgrades once we have it". So a
// step never waits: what it offers is settled as it opens, from the clip lists this device already has (kept from an
// earlier screen or visit), and the fresh lists are for the steps after it. Offline, in another language, or with nothing
// recorded, a step offers nothing and is as it was.

import { reactive } from 'vue';
import { engine, unlock } from './audio.js';
import { clipList, courseOfSlot } from './course-clips.js';
import { locale } from './i18n.js';
import { local } from './storage.js';
import { prefs } from './stores/prefs.js';
import { count } from './usage.js';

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
    return name === 'hello' ? 'hello' : name.startsWith('song-') ? 'song' : name.startsWith('back-') ? 'back' : /^(unit-|unheard$|lesson1-end$)/.test(name) ? 'unit' : 'demo';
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

// ---- Spoken lines that play by themselves (Hillel, 2026-12-14: "auto-play makes it feel more interactive, along with a way to
// play again if needed"): on unless turned off, each line once on a device and then a Replay, one a screen and at most PER_VISIT
// a visit, never over the mic or another sound. Singing (a demonstration) is always a tap.
const PER_VISIT = 3;
const SCREEN_MS = 15000; // one a screen: none within this of the last one that played by itself
export const autoVisit = { autos: 0, lastAt: -Infinity }; // this visit's lines played by themselves (a check may start it afresh)

/** Spoken lines on or off, from Settings or a line's "Turn off voices": counted when it changes (spoken_on:settings, spoken_off:row). */
export function chooseVoices(on, where) {
    if (on !== (prefs.voices !== false)) count(`${on ? 'spoken_on' : 'spoken_off'}:${where}`);
    prefs.voices = on;
}

/** A line has just started by itself: it counts toward the visit's and the screen's. */
export function playedItself() {
    autoVisit.autos += 1;
    autoVisit.lastAt = performance.now();
}

/** Whether a spoken line may play by itself, the audio aside: on, under the visit's and screen's limits, nothing else playing or recording, in view, and no data to save. */
export function wantsItself() {
    if (prefs.voices === false || engine.playing || document.hidden || autoVisit.autos >= PER_VISIT || performance.now() - autoVisit.lastAt < SCREEN_MS) return false;
    return !navigator.connection?.saveData && !matchMedia('(prefers-reduced-data: reduce)').matches;
}

// Before any tap a browser lets nothing sound (an iPhone, a page just opened): a line that wants to play waits for the first
// tap on nothing that sounds, listens or leads elsewhere (text, a card, the page), which unlocks the audio and plays it.
const CONTROLS = 'button, a, input, select, textarea, label, summary, [role=button], [role=switch], [role=radio], [role=tab], [contenteditable]';
let waiting = null;
let watching = false;
function onTap(event) {
    if (!waiting || event.target?.closest?.(CONTROLS)) return;
    const go = waiting;
    waiting = null;
    unlock().then(go, (error) => console.info('The audio did not start for a spoken line', error?.message ?? error));
}

/** `then` runs on the first harmless tap (above); returns a way to stop waiting. One waits at a time: the latest. */
export function playOnFirstTap(then) {
    waiting = then;
    if (!watching) {
        document.addEventListener('pointerup', onTap, true);
        watching = true;
    }
    return () => {
        if (waiting === then) waiting = null;
    };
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

/** Whether a spoken line may play by itself now: wantsItself, and sound already let play by a tap. A mic left open by the lesson before isn't listening; one about to listen stops it (hush()). */
export const mayPlayItself = () => wantsItself() && engine.ctx?.state === 'running';

/** Whether Settings has anything to switch: voices turned off (to turn on again), or a spoken line to hear in this language. */
export const spokenKnown = () => prefs.voices === false || Object.values(voices.lists).some((list) => Array.isArray(list) && list.some((clip) => clip?.say && voiceSpeaks(clip)));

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

/** A skip this soon after a clip starts is early (hv_early): the clip was the wrong one, not too long. */
export const EARLY_SECONDS = 3;

/** A clip stopped before its end, by `group`: hv_skip, and hv_early too within EARLY_SECONDS of `startedAt` (the audio clock's). */
export function countSkip(group, startedAt) {
    count(`hv_skip:${group}`);
    if (engine.ctx && engine.ctx.currentTime - startedAt < EARLY_SECONDS) count(`hv_early:${group}`);
}

/**
 * A listening round's or a self-check's recorded clip, by `group` (round, check): its sound if it's ready within READY_MS
 * of the tap, else null, counted as hv_fail, so the round's own synth notes play and nothing waits. Its file was fetched
 * as the step opened (voiceFile), so it's usually there at once.
 */
export async function clipInTime(url, group) {
    try {
        return await inTime(voiceSound(url));
    } catch (error) {
        console.info('A recorded clip was late or failed: its notes play instead', error?.message ?? error);
        count(`hv_fail:${group}`);
        return null;
    }
}

/** A clip someone pressed Play on waits this long for its sound (Safari's first unlock and decode of a long line take
 * well over READY_MS; 2026-12-14 a pressed hello vanished on a Mac), before it's left out. */
export const TAPPED_MS = 15000;

/** `promise`, or a failure once `ms` (READY_MS) have passed (a screen's timer, never audio). */
export const inTime = (promise, ms = READY_MS) => {
    let timer;
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('the clip was not ready in time')), ms)));
    return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};
