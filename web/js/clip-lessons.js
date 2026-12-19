// A lesson opened from a clip card on My parts (the host, 2026-12-18: "it would be really helpful if the lessons were linked,
// when relevant"): a clip's brief often says "to the tune in the lesson (hear it there first)", so the card links the lesson
// it plays in, in a new tab. A singer recording a clip may not have reached that lesson's unit yet, so opening it from the card
// waives the unit's lock for that lesson on this device, the way a lesson's own page does (js/page-lesson.js). Only the card's
// link grants it; the lesson then works as any other, its stars kept.

import { reactive } from 'vue';
import { local } from './storage.js';

const KEY = 'stackapella.clipLessons'; // this device: the lessons opened from clip cards, newest last
const KEEP = 60; // more than any one singer's clips play in

function read() {
    try {
        const kept = JSON.parse(local.get(KEY) || '[]');
        return Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : [];
    } catch (error) {
        console.info('The lessons opened from clip cards were unreadable', error?.message ?? error);
        return [];
    }
}

const granted = reactive(read());

/** The card's link was followed: `lessonId` opens on this device, its unit's lock waived. */
export function grantClipLesson(lessonId) {
    const list = [...granted.filter((id) => id !== lessonId), lessonId].slice(-KEEP);
    granted.splice(0, granted.length, ...list);
    local.set(KEY, JSON.stringify(list));
}

/** Whether `lessonId` was opened from a clip card on this device. */
export const clipLesson = (lessonId) => !!lessonId && granted.includes(lessonId);

/** Forgets every lesson the cards opened (the tests). */
export function forgetClipLessons() {
    granted.splice(0);
    local.remove(KEY);
}
