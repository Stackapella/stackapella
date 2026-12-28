// The onboarding funnel, counted anonymously (docs/onboarding-review.md, section 4; Hillel: "Yes" to
// the device keeping its firsts and a variant). Each step is a "first": counted the first time it
// happens on this device, so a step's total is devices, not events. The device remembers only which
// firsts it has counted, its experiment variant ("onb1-b": half of all devices share it, so it names
// no one) and the day it arrived; none of it leaves the device except as part of a daily total
// (js/usage.js, counts.create). No ID, no path, nothing about anyone.

import { whenHuman } from './automated.js';
import { watch } from 'vue';
import { local, session as tabStorage } from './storage.js';
import { count, formFactor, openedAs } from './usage.js';
import { account, deviceZone, loadAccount } from './stores/account.js';
import { api } from './api.js';
import { mockWanted } from './api-mode.js';

const KEY = 'stackapella.funnel';
const LANDING_VARIANT = 'stackapella.landingVariant'; // ?v= from the landing's Start, for the visit
// The account nudges' asks (docs/account-nudges-plan.md, section 6) are acct_*: N1 to N4, Settings and P4.
// acct_course_<place>: the course wall again, by where it was met (the home's lesson card, a lesson, the course map, a
// course's page), beside acct_course's total, so the growth pull tells them apart (anonymous counts, no ids).
export const ASKS = ['install', 'account', 'name', 'share', 'goal', 'remind', 'nudge', 'calendar', 'acct_week', 'acct_songs', 'acct_unit', 'acct_risk', 'acct_settings', 'acct_course', 'acct_course_home', 'acct_course_lesson', 'acct_course_map', 'acct_course_page', 'acct_phrase'];
const DAY = 86400000;
const ARRIVALS = ['f_arrive', 'f_arrive_start', 'f_arrive_installed'];

/**
 * Day one's furthest step (docs/retention-batch-2026-11-30.md item 1), in order: what the return counts carry as their
 * tail (back_d1:lesson3.app), so a return can be read by what the first day held. One word on the device, never a time.
 */
export const DAY_ONE_STEPS = ['none', 'note', 'lesson1', 'lesson3', 'take', 'harmony'];
const STEP_OF = { f_note: 'note', f_lesson1: 'lesson1', f_lesson3: 'lesson3', f_take: 'take', f_harmony: 'harmony' };

/**
 * What this device has kept: { firsts: { kind: true }, variant: 'onb1-b' | null, arrived: 'YYYY-MM-DD' | null, free: bool,
 * dayOne: a DAY_ONE_STEPS word, or null on a device that arrived before it was kept, accountDay: true when `arrived` is
 * the signed-in account's earlier first day, taken from the server (shareFirstDay), not this device's own }.
 */
function kept() {
    try {
        const k = JSON.parse(local.get(KEY) || 'null');
        if (k && typeof k === 'object') return { firsts: k.firsts ?? {}, variant: k.variant ?? null, arrived: k.arrived ?? null, free: !!k.free, dayOne: DAY_ONE_STEPS.includes(k.dayOne) ? k.dayOne : null, accountDay: !!k.accountDay, w1Day: typeof k.w1Day === 'string' ? k.w1Day : null, w1Sec: Number(k.w1Sec) || 0 };
    } catch (error) {
        console.info('The funnel record was unreadable; starting again', error?.message ?? error);
    }
    return { firsts: {}, variant: null, arrived: null, free: false, dayOne: null, accountDay: false, w1Day: null, w1Sec: 0 };
}

function keep(record) {
    local.set(KEY, JSON.stringify(record));
}

const today = (at = Date.now()) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** The variant counts carry ("onb1-b"): this device's experiment arm, else the landing's for this visit, else none. */
export function variant() {
    return kept().variant ?? tabStorage.get(LANDING_VARIANT) ?? null;
}

/** Counts `kind` once on this device, ever (a funnel step, or an ask shown or said yes to). */
export function first(kind) {
    const had = kept();
    if (had.firsts[kind]) return false;
    if (had.accountDay && kind.startsWith('f_')) return false; // an account's browser, not a new arrival: no funnel steps
    // Marked as it's counted, once a person has interacted with the page (js/automated.js): a page closed untouched
    // leaves its first to the next visit someone touches, rather than marking one that was never sent.
    whenHuman(() => {
        const record = kept();
        if (record.firsts[kind]) return;
        record.firsts[kind] = true;
        raiseDayOne(record, kind);
        keep(record);
        count(kind);
        if (ARRIVALS.includes(kind)) count(`${kind}:${formFactor()}`); // phone or desktop, nothing finer (decision 5)
    });
    return true;
}

/**
 * Week one: the arrival day and the six after it, on a device that arrived here (not an account's other browser). The
 * experiments' engagement counts (w1_day, w1_take, w1_min: docs/part1-test-plan.md) are only these days', so every arm is
 * read over the same first week however long the test runs.
 */
export function inWeekOne(at = Date.now()) {
    const record = kept();
    if (!record.arrived || record.accountDay) return false;
    const days = Math.round((Date.parse(today(at)) - Date.parse(record.arrived)) / DAY);
    return days >= 0 && days <= 6;
}

/**
 * w1_day: a day of week one with the app open, once a local day (the arrival day included). Marked and counted once a
 * person has touched the page, as a first is, so an arm drawn as the page opened already goes with it.
 */
function weekOneDay(at = Date.now()) {
    if (!inWeekOne(at) || kept().w1Day === today(at)) return;
    whenHuman(() => {
        const record = kept();
        if (record.w1Day === today(at)) return;
        record.w1Day = today(at);
        keep(record);
        count('w1_day');
    });
}

/** Counts a week-one engagement kind `n` times, only in week one. */
export function countWeekOne(kind, n = 1, at = Date.now()) {
    if (!inWeekOne(at)) return;
    for (let i = 0; i < n; i++) count(kind);
}

/**
 * w1_min: whole minutes of kept takes in week one (a take's length, never voice care's voiced time, which stays on the
 * device: docs/voice-care-plan.md). The seconds short of a minute wait on the device for the next take.
 */
export function weekOneTakeSeconds(seconds, at = Date.now()) {
    if (!(seconds > 0) || !inWeekOne(at)) return;
    const record = kept();
    const total = record.w1Sec + seconds;
    const whole = Math.floor(total / 60);
    record.w1Sec = Math.round((total - whole * 60) * 10) / 10;
    keep(record);
    for (let i = 0; i < whole; i++) count('w1_min');
}

/**
 * A dated reason to come back, made on the arrival day (part1's leading measure, docs/part1-test-plan.md): a rehearsal day
 * picked or reminders turned on. f_plan, once a device, only on the day it arrived.
 */
export function firstPlan(at = Date.now()) {
    const arrived = kept().arrived;
    return !!arrived && arrived === today(at) && first('f_plan');
}

/**
 * On the arrival day only, a first that goes further than day one had: the step kept, and f_step:<step> counted for it
 * and for any it went past ("reached at least"), once a device each, so every arrival counts, returners or not. The
 * Coming back view reads a day one that ended at a step as that step's count less the next one's.
 */
function raiseDayOne(record, kind, at = Date.now()) {
    const step = STEP_OF[kind];
    if (!step || record.dayOne === null || record.arrived !== today(at)) return;
    const from = DAY_ONE_STEPS.indexOf(record.dayOne);
    const to = DAY_ONE_STEPS.indexOf(step);
    if (to <= from) return;
    for (const passed of DAY_ONE_STEPS.slice(from + 1, to + 1)) count(`f_step:${passed}`);
    record.dayOne = step;
}

/** An ask (install, account, name, share, goal, remind) was shown: counted the first time. */
export function askShown(name) {
    if (ASKS.includes(name)) first(`ask_${name}_shown`);
}

/** An ask was put off: a plain daily total each time (the annoyance readout), for the account nudges. */
export function askNot(name) {
    if (ASKS.includes(name) && (name.startsWith('acct_') || name === 'nudge')) count(`ask_${name}_not`);
}

/** An ask was said yes to: counted the first time. */
export function askYes(name) {
    if (ASKS.includes(name)) first(`ask_${name}_yes`);
}

/**
 * The app opened: on this device's first open, its arrival (f_arrive, or f_arrive_start when it came
 * from the landing's Start) and, while an experiment enrols, its arm, drawn at random; on later
 * days, the day-2 and first-week returns. `experiment` is auth.config's ({ id, arms, enrol }) or null;
 * `query` the address's search params.
 */
export function arrive({ experiment = null, query = new URLSearchParams(location.search), at = Date.now() } = {}) {
    // The landing's variant (?v=land1-b) holds for this visit, so its starts compare with its first takes.
    const fromLanding = query.get('v');
    if (fromLanding && /^[a-z0-9]+-[a-z0-9]+$/.test(fromLanding)) tabStorage.set(LANDING_VARIANT, fromLanding);
    const record = kept();
    // Signed in on this browser's first open (an account back on a new browser): its first day is the account's, so
    // this is a return, not an arrival. The account is asked first; signed out, offline or new today, it arrives.
    if (!record.arrived && account.me && !mockWanted()) {
        const open = () => firstOpen(experiment, query, fromLanding, at);
        loadAccount().then((me) => adoptFirstDay(me?.firstDay, at) || open(), open);
        return;
    }
    if (!record.arrived) {
        firstOpen(experiment, query, fromLanding, at);
        return;
    }
    const days = Math.round((Date.parse(today(at)) - Date.parse(record.arrived)) / DAY);
    // Day one's note (js/day-one-note.js) goes on day 14 even if the first week's card is never opened: reading it deletes it.
    if (days >= 14) import('./day-one-note.js').then((m) => m.dayOneNote(at)).catch((error) => console.warn('Day one\'s note was not checked', error));
    if (days === 1) first('f_day2');
    if (days >= 1 && days <= 6) first('f_week1');
    if (days === 6) first('f_day7'); // back on day 7: the experiments' longer return
    if (days >= 14 && days <= 20) first('f_day14'); // back in the third week: keep1's guardrail
    weekOneDay(at);
}

/** This device's first open: its arrival (f_arrive, or f_arrive_start from the landing's Start) and its experiment arm. */
function firstOpen(experiment, query, fromLanding, at = Date.now()) {
    const record = kept();
    if (record.arrived) return; // the account's day was taken meanwhile
    record.arrived = today(at);
    record.dayOne = 'none'; // day one's furthest step, raised as it goes (raiseDayOne)
    if (experiment?.enrol && Array.isArray(experiment.arms) && experiment.arms.length) {
        // The landing's Start already drew this visitor's arm (and promised what it shows): kept.
        const drawn = experiment.arms.map((arm) => `${experiment.id}-${arm}`);
        if (drawn.includes(fromLanding)) record.variant = fromLanding;
        else {
            const pick = new Uint32Array(1);
            crypto.getRandomValues(pick);
            record.variant = drawn[pick[0] % drawn.length];
        }
    }
    keep(record);
    // The home-screen app opening with no record isn't a new person (an iPhone install starts its own storage): counted as
    // an install's first open, which no arrival read adds (the coming back plan's change 5).
    if (openedAs() === 'app') first('f_arrive_installed');
    else first(query.get('from') === 'start' ? 'f_arrive_start' : 'f_arrive');
    weekOneDay(at);
}

/**
 * The signed-in account's first day, when it's before this device's (or this device has none yet): kept as this device's
 * arrival, so its returns count from the day the person first came, on whichever browser. Day one's step stays this
 * device's, and isn't the account's, so it goes with no tail. Whether it was taken.
 */
function adoptFirstDay(firstDay, at = Date.now()) {
    if (typeof firstDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(firstDay) || firstDay >= today(at)) return false;
    const record = kept();
    if (record.arrived && record.arrived <= firstDay) return false;
    record.arrived = firstDay;
    record.accountDay = true;
    keep(record);
    return true;
}

let firstDaySent = null; // the account this page load told its first day and zone to

/**
 * Signed in: this device's first day and the account's agree on the earlier (ai-backend's users.first_day, 2026-12-01).
 * An earlier account day is taken here; an earlier device day is sent up (account.update firstDay; the server keeps the
 * earliest). The device's time zone goes with it when the account's differs (its emails' calendar links, in the singer's
 * own time). Once a page load, after sign-up, any sign-in and each load. With the mock, nothing.
 */
export async function shareFirstDay(me = account.me, at = Date.now()) {
    if (!me?.id || mockWanted()) return;
    adoptFirstDay(me.firstDay, at);
    const arrived = kept().arrived;
    const fields = {};
    if (arrived && !(typeof me.firstDay === 'string' && me.firstDay <= arrived)) fields.firstDay = arrived;
    const zone = deviceZone();
    if (zone && zone !== me.timezone) fields.timezone = zone;
    if (!Object.keys(fields).length || firstDaySent === me.id) return;
    firstDaySent = me.id;
    try {
        const answer = (await api.account.update(fields, { quietly: true }))?.data;
        if (!adoptFirstDay(answer?.firstDay, at) && account.me?.id === me.id) {
            if (fields.firstDay) account.me.firstDay = answer?.firstDay ?? fields.firstDay;
            if (fields.timezone) account.me.timezone = answer?.timezone ?? fields.timezone;
        }
    } catch (error) {
        firstDaySent = null;
        console.info('The first day and zone were not shared with the account', error?.code ?? error?.message ?? error);
    }
}

/**
 * The account's plan as this device sees it: Plus started here (f_plus, an experiment's guardrail, as
 * the server's own count can't know an arm) once an account this device saw on the free plan turns
 * Plus; signing in to one already on Plus counts nothing.
 */
export function planSeen(plan) {
    const record = kept();
    if (plan === 'plus') {
        if (record.free) first('f_plus');
    } else if (plan && !record.free) {
        record.free = true;
        keep(record);
    }
}

/** The weekly goal met: a funnel step only in the device's first week (days 1 to 7). */
export function goalMet(met, at = Date.now()) {
    const arrived = kept().arrived;
    if (!met || !arrived) return;
    if (Math.round((Date.parse(today(at)) - Date.parse(arrived)) / DAY) <= 6) first('f_goal_met');
}

/** Whole days since this device arrived (0 on its first day), or null before it has. */
export function daysSinceArrival(at = Date.now()) {
    const arrived = kept().arrived;
    return arrived ? Math.round((Date.parse(today(at)) - Date.parse(arrived)) / DAY) : null;
}

/** Whether this is the day the device arrived (its first session, for the session wrap). */
export function arrivedToday(at = Date.now()) {
    return kept().arrived === today(at);
}

/** For tests: what this device has kept. */
export function funnelRecord() {
    return kept();
}

// The account's plan as it's read (signed in, a refresh after checkout): f_plus when it turns Plus here.
watch(() => account.me?.plan ?? null, planSeen);
// Signed in or the account loaded: the first day shared with it (after sign-up or sign-in, and on each load).
watch(() => [account.me?.id ?? null, account.me?.firstDay ?? null, account.me?.timezone ?? null], () => shareFirstDay(), { immediate: true });
