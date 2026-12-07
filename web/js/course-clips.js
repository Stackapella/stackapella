// Real singers' clips for the courses (web/course/plus/clips.json's slots, recorded by beta singers
// and published: contract courses.clips.list). A listening round's clip or a self-check's model can
// name a slot (`"clip": "vibrato.natural"`); once it's published it plays, credited, and until then
// (or offline, or when the file won't load) the step plays its own notes, or describes the sound.
// The list is asked once per course and each recording decoded once.

import { api } from './api.js';
import { locale, t, tk } from './i18n.js';
import { engine } from './audio.js';

const lists = new Map(); // course id: a promise of Map(slot: { url, durationSeconds, credit })
const buffers = new Map(); // url: a promise of an AudioBuffer

/** The course a slot belongs to: its id's first part ("pop.breathy" is Pop and country's). */
export const courseOfSlot = (slot) => String(slot).split('.')[0];

/** A course's published clips, by slot; rejects when the list can't be had (asked again next time: offline now, say). */
export function clipList(courseId) {
    if (!lists.has(courseId)) {
        lists.set(courseId, api.courses.clips.list(courseId)
            .then((response) => new Map((response.data ?? []).map((clip) => [clip.slot, clip])))
            .catch((error) => {
                lists.delete(courseId);
                throw error;
            }));
    }
    return lists.get(courseId);
}

/** A course's published clips, by slot (empty when there are none, or the list can't be had). */
export function publishedClips(courseId) {
    return clipList(courseId).catch((error) => {
        console.warn('Course clips not loaded', error);
        return new Map();
    });
}

/** Whether a clip may play in this language: English speech never plays over a Spanish lesson. */
export const clipSpeaks = (clip, lang = locale.lang) => !clip?.language || clip.language === 'any' || clip.language === String(lang).split('-')[0];

/** The published clips for every slot named in `slots` that this language may hear: `{ slot: { url, credit, ... } }`. */
export async function publishedFor(slots) {
    const named = [...new Set(slots.filter(Boolean))];
    const courses = await Promise.all([...new Set(named.map(courseOfSlot))].map(async (id) => [id, await publishedClips(id)]));
    const byCourse = new Map(courses);
    return Object.fromEntries(named.map((slot) => [slot, byCourse.get(courseOfSlot(slot))?.get(slot) ?? null]).filter(([, clip]) => clip && clipSpeaks(clip)));
}

/** A published clip's sound, decoded at the context's rate; rejects when it won't load. */
export function clipBuffer(url) {
    if (!buffers.has(url)) {
        buffers.set(url, fetch(url)
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`clip ${r.status}`))))
            .then((data) => engine.ctx.decodeAudioData(data))
            .catch((error) => {
                buffers.delete(url);
                throw error;
            }));
    }
    return buffers.get(url);
}

// How a clip's singer is credited, by the clip's style (courses.clips.list `creditStyle`): "Beatbox by
// Sam", "Yodel by Ana", "Spoken by Jo"; anything else is "Sung by".
const CREDIT_STYLES = {
    beatbox: tk('voices.creditBy.beatbox'),
    yodel: tk('voices.creditBy.yodel'),
    vibrato: tk('voices.creditBy.vibrato'),
    hum: tk('voices.creditBy.hum'),
    trill: tk('voices.creditBy.trill'),
    spoken: tk('voices.creditBy.spoken'),
};

/** A published clip's credit line ("Beatbox by Sam"), or '' for an anonymous one. */
export function clipCredit(clip) {
    if (!clip?.credit) return '';
    return t(CREDIT_STYLES[clip.creditStyle] ?? tk('choose.sungBy'), { name: clip.credit });
}
