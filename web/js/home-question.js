// Home's one question (Hillel, 2026-12-06, option 1a: "find a nice way to add a CTA on the main app home screen asking
// people for feedback"): the plan's featured band asks one question, with a box to answer in (components/home-question.js).
// This file is when and which. The device decides, from what it already keeps (its first day, its last visit, the practice
// days) and one note of its own, `stackapella.homeQuestion`: what was asked and how it went. Nothing is sent until Send,
// but the anonymous daily count of times shown. The rules are pure (tests/home-question.test.js).
//   - never on the first day; in the first week (FIRST_WEEK) only someone with an account who has sung: a guest's first week
//     has the account to ask about, and one ask is enough;
//   - it waits while another ask (js/asks.js) had the day, and for 14 days after a Not now to one;
//   - left unanswered, it waits a week; after three tries, a Not now or an answer, 90 days, then only a question not answered.

import { reactive, watch } from 'vue';
import { askHold, askSeen, daysAway, readLedger, SNOOZE } from './asks.js';
import { dayOf } from './course.js';
import { weekStart } from './first-week.js';
import { daysSinceArrival } from './funnel.js';
import { local } from './storage.js';
import { retiredDue } from './new-here.js';
import { account } from './stores/account.js';
import { learning } from './stores/learning.js';
import { count } from './usage.js';
import { KEPT_MS, forgetTyped, keepTyped, typedIn, typedWhen, whoNow } from './typed.js';

/** The first week's question ("What brought you back today?"). On since 2026-12-29 (Hillel: "everything possible live now"). */
export const FIRST_WEEK = true;

const KEY = 'stackapella.homeQuestion';
export const ASK = 'home_question'; // in the ask ledger: the day's one ask, once seen
const DAY = 86400000;
export const AWAY_DAYS = 7;
export const REGULAR_DAYS = 3;
export const IGNORED_WAIT = 7 * DAY;
export const MOST_TRIES = 3;
export const REST = 90 * DAY;
const QUESTIONS = ['away', 'firstWeek', 'regular'];

const empty = () => ({ key: null, day: null, at: 0, tries: 0, restAt: 0, answered: [] });

/** The device's note, every field checked (an unreadable one is as new). */
export function readNote(raw = local.get(KEY)) {
    try {
        const kept = JSON.parse(raw ?? 'null');
        if (!kept || typeof kept !== 'object') return empty();
        const number = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
        return { key: QUESTIONS.includes(kept.key) ? kept.key : null, day: typeof kept.day === 'string' ? kept.day : null, at: number(kept.at), tries: number(kept.tries), restAt: number(kept.restAt), answered: Array.isArray(kept.answered) ? kept.answered.filter((k) => QUESTIONS.includes(k)) : [] };
    } catch (error) {
        console.info("Home's question note was unreadable", error?.message ?? error);
        return empty();
    }
}

/** When it ended (a Not now, an answer, or the third try), or 0 while it's still asking. */
const endedAt = (note) => note.restAt || (note.tries >= MOST_TRIES ? note.at : 0);

/** The questions that fit, first first. `days`: since the first day; `away`: since the last visit; `practice`: day -> seconds. */
export function questionsFor({ days = null, away = 0, startedAt = null, practice = {} }, { now = Date.now(), firstWeek = FIRST_WEEK } = {}) {
    const since = days ?? (startedAt ? Math.round((Date.parse(dayOf(now)) - Date.parse(dayOf(startedAt))) / DAY) : 0);
    if (since < 1) return []; // the first day
    const newSinger = !startedAt || now - startedAt < 7 * DAY;
    if (!firstWeek && (newSinger || since <= 6)) return [];
    const sung = Object.entries(practice ?? {}).filter(([, seconds]) => seconds > 0).map(([day]) => day);
    return [
        away >= AWAY_DAYS && 'away',
        newSinger && startedAt && 'firstWeek',
        !newSinger && sung.length >= REGULAR_DAYS && sung.includes(dayOf(now)) && 'regular',
    ].filter(Boolean);
}

/** The question to ask now, or null. `note`: this device's; `ledger`: the other asks' (js/ask-ledger.js). */
export function questionDue(note, facts, ledger, { now = Date.now(), firstWeek = FIRST_WEEK } = {}) {
    const today = new Date(now).toDateString();
    if (ledger.day === today && ledger.today && ledger.today !== ASK) return null; // another ask had the day
    if (ledger.notAt && now - ledger.notAt < SNOOZE) return null; // a Not now to one
    const fits = questionsFor(facts, { now, firstWeek });
    // Asked today and not answered: it stays, as it was, all day.
    if (note.key && note.day === dayOf(now) && !note.restAt) return note.key;
    const ended = endedAt(note);
    if (ended && now - ended < REST) return null;
    if (!ended && note.at && now - note.at < IGNORED_WAIT) return null;
    return fits.find((key) => !note.answered.includes(key)) ?? null;
}

/** Pure: the note once `key` has been seen (the same one again today is the same try). */
export function withShown(note, key, now = Date.now()) {
    const day = dayOf(now);
    if (note.key === key && note.day === day) return note;
    return { ...note, key, day, at: now, tries: (endedAt(note) ? 0 : note.tries) + 1, restAt: 0 };
}

/** Pure: the note after a Not now, or after an answer (`sent`). */
export function withEnd(note, key, { now = Date.now(), sent = false } = {}) {
    return { ...withShown(note, key, now), restAt: now, answered: sent && !note.answered.includes(key) ? [...note.answered, key] : note.answered };
}

const keep = (note) => local.set(KEY, JSON.stringify(note));

/**
 * This visit's question, in memory only: `key` while it's asked ('ask') or thanked ('sent'), and what's typed, so leaving
 * Home and coming back keeps both. 'gone' after a Not now.
 */
export const homeQuestion = reactive({ key: null, state: null, text: '', email: '', canReply: false });
let typedAt = 0;
// Through a reload too, under the question it answers (never the email: js/typed.js).
watch(() => homeQuestion.text, (text) => {
    const form = `homeQuestion.${homeQuestion.key}`;
    if (text && text === typedIn(form)?.text) typedAt = typedWhen(form); // put back, not typed
    else {
        typedAt = Date.now();
        if (homeQuestion.key) keepTyped(form, { text });
    }
}, { flush: 'sync' });
// Whoever is here next never sees the last one's words.
watch(whoNow, (now, was) => {
    if (was) return Object.assign(homeQuestion, { text: '', email: '' });
    if (homeQuestion.state !== 'ask') return;
    const form = `homeQuestion.${homeQuestion.key}`; // only now it's known who was here all along
    if (homeQuestion.text) keepTyped(form, { text: homeQuestion.text });
    else homeQuestion.text = typedIn(form)?.text ?? '';
}, { flush: 'sync' });
/** Home opens: words typed too long ago are gone, as after a reload. */
export function forgetOldWords(now = Date.now()) {
    if (homeQuestion.state === 'ask' && now - typedAt >= KEPT_MS) Object.assign(homeQuestion, { text: '', email: '' });
}

/** Which question Home would ask now (the one already up this visit, else by the rules), or null. The course must be in. */
export function dueNow(now = Date.now()) {
    if (homeQuestion.state) return homeQuestion.state === 'gone' ? null : homeQuestion.key;
    if (retiredDue()) return null; // Home has something to say first (components/new-here.js)
    // A guest without a date still isn't asked: it would take the day's one ask from keep1, which draws guests (session-wrap.js).
    const startedAt = account.me ? weekStart(learning.progress, now) : learning.progress.startedAt;
    return questionDue(readNote(), { days: daysSinceArrival(now), away: daysAway(now), startedAt, practice: learning.progress.practice }, readLedger(), { now, firstWeek: FIRST_WEEK && (!!account.me || !account.loaded) }); // who's here not known yet: Home looks again before it asks (settleQuestion)
}

/** Home asks `key` from here on this visit. */
export function ask(key) {
    if (homeQuestion.state) return;
    Object.assign(homeQuestion, { key, state: 'ask', text: typedIn(`homeQuestion.${key}`)?.text ?? '' });
}

/** While it's on Home, Home's own asks (install, reminders) wait: one ask at a time. */
export const holdOthers = (on) => askHold(ASK, on);

/** It's been seen (scrolled into view): a try, the day's one ask, and the count, once a day. */
export function seen(now = Date.now()) {
    const note = readNote();
    const next = withShown(note, homeQuestion.key, now);
    if (next === note) return;
    keep(next);
    askSeen(ASK, now);
    count(`fb_home_shown:${homeQuestion.key}`);
}

/** Not now: it rests (its own note only: the other asks' Not nows aren't touched). */
export function notNow(now = Date.now()) {
    seen(now);
    keep(withEnd(readNote(), homeQuestion.key, { now }));
    Object.assign(homeQuestion, { text: '', email: '' }); // before the key: what's kept goes with them
    Object.assign(homeQuestion, { key: null, state: 'gone' });
}

/** Sent: thanked here for the rest of the visit. */
export function sent({ canReply = false, now = Date.now() } = {}) {
    seen(now);
    keep(withEnd(readNote(), homeQuestion.key, { now, sent: true }));
    Object.assign(homeQuestion, { state: 'sent', text: '', email: '', canReply });
    forgetTyped(`homeQuestion.${homeQuestion.key}`);
}
