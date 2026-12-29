// One path (docs/big-features-2026-12.md feature 1; docs/practice-plan.md slice 1): past week one, Home's one lead card is the
// next six weeks (js/one-path.js keeps it). ai-design's design (agent/ai-design-one-path, 2026-12-11), ai-marketing's words.
//
// - `offer`: once week one is over, the one ask: how many days a week (the weekly goal), then Start or Not now.
// - `day`: "Week 2 of 6": today's three pieces under one Start, each ticked once it's done (never struck through); a started
//   extra course as the card's quiet last line (Also started), so Home stays one lead card.
// - `end`: week 6: their first song's held note (day 1) beside the line sung today, then the next six weeks.
//
// OnePath draws it from what it's given; OnePathHome (Home's) reads the plan, ticks what's been done since, opens each
// piece and counts it all. This week and Your voice come in its slot, as they do in the plan's.

import { reactive } from 'vue';
import { engine, unlock } from '../audio.js';
import { localized, t } from '../i18n.js';
import { Icon } from './icon.js';
import { navigate } from '../router.js';
import { dayOf, nextLesson } from '../course.js';
import { lessonMinutes } from '../lesson-sums.js';
import { account, loadAccount } from '../stores/account.js';
import { learning, setGoal, setPath } from '../stores/learning.js';
import { local } from '../storage.js';
import { count } from '../usage.js';
import { songLeft } from '../left-off.js';
import { inFirstWeek } from './voice-care.js';
import { askSeen, readLedger } from '../asks.js';
import { PATH_WEEKS, dayComplete, dayOfWeek, doneToday, markDone, moveOn, offerSeen, pathNotNow, pathState, pathWeek, readDue, songLine, songNow, startPath } from '../one-path.js';
import { ONE_PATH_ASK as ASK, onePathOn } from '../one-path-on.js';
import { AlsoStarted, startedCourse } from './also-started.js';

export { AlsoStarted, startedCourse } from './also-started.js';

const DAYS = [2, 3, 5];
const VERSE = 1;
const SONG_MINUTES = 3;
const WARM_UP_MINUTES = 2;
const ANSWER = 'stackapella.onePathAnswer'; // { kind: 'start' | 'not_now', day, sent }: the read's, on this device only
const SHOWN = 'stackapella.onePathShownDays'; // the days the offer was shown (js/one-path.js OFFER_DAYS), kept on this device

/** What the plan needs that isn't in the progress: the first song (done?) and the song's own copy, with its lines. */
export const pathData = reactive({ read: false, songDone: false, song: null, songId: null, lines: null, title: null });

/** What Home shows (js/one-path.js pathState), or null: Home as it was. */
export function onePathShows() {
    if (!onePathOn() || !learning.loaded || learning.failed) return null;
    const state = pathState(learning.progress.path, { pastWeekOne: !inFirstWeek(), songDone: pathData.songDone, shownDays: shownDays() });
    return state === 'offer' && (!offerTurn() || guest()) ? null : state;
}

/** A guest isn't offered it: past lesson 1 the next lesson asks for an account, and what they've sung is on this device alone, so the account is what Home asks for. */
const guest = () => account.loaded && !account.me;

/** One ask a day (js/ask-ledger.js): the offer waits for a day no other ask has had. */
function offerTurn(now = Date.now()) {
    const { day, today } = readLedger();
    return day !== new Date(now).toDateString() || !today || today === ASK;
}

/** Reads the first song, and the day's song (its own copy, its lines and title), so the week and the song line are right. */
export async function readPathData() {
    try {
        const [{ yourSong }, { loadProjects, projects }, { ownCopy }, { loadTemplate, phrases }] = await Promise.all([import('../your-song.js'), import('../stores/projects.js'), import('../group-songs.js'), import('../templates.js')]);
        const mine = await yourSong();
        pathData.songDone = !!mine && mine.next === null;
        if (!projects.loaded) await loadProjects();
        const song = songNow(learning.progress.path);
        const template = await loadTemplate(song);
        Object.assign(pathData, { song, songId: ownCopy(song)?.id ?? null, lines: phrases(template)?.length ?? null, title: template.title });
    } catch (error) {
        console.warn("One path's song not read", error);
    }
    pathData.read = true;
}

const READ_MS = 2500; // Home's own longest wait for anything late

/** Home draws the card once what it reads is in, so the week, the title and the day's song don't change under them; not for long. */
export async function pathReady() {
    if (onePathShows()) await Promise.race([Promise.all([pathData.read || readPathData(), loadAccount()]), new Promise((resolve) => setTimeout(resolve, READ_MS))]);
}

/**
 * The unit's song the line moves on to once Amazing Grace's verse is in (course.json's unit `song`: units 1 to 4): the one of
 * the unit the next lesson is in, else the nearest unit before it with one. `{ template, part, syllable }` or null.
 */
export function unitSong(course, next) {
    const units = course?.units ?? [];
    for (let i = next ? units.indexOf(next.unit) : -1; i >= 0; i--) if (units[i].song?.template) return units[i].song;
    return null;
}

/**
 * The day's song's own copy in their key (its tune, or the part the unit names, on its syllable when it has one, fitted to
 * their range as a lesson's song is), made the first time: never a course's copy, so Sing keeps where they left off.
 */
async function songCopy(song, def = null) {
    const [{ loadTemplate }, { loadProjects, startFromTemplate }, { ownCopy }, { songPartKey, onSyllable }, { realKeyFit }, { songFit }, { knownRange }] = await Promise.all([
        import('../templates.js'), import('../stores/projects.js'), import('../group-songs.js'), import('../unit-song.js'), import('../real-key.js'), import('../song-course.js'), import('../stores/learning.js'),
    ]);
    await loadProjects();
    let template = await loadTemplate(song);
    const part = songPartKey(template, def?.part ?? 'melody');
    let project = ownCopy(song);
    if (!project) {
        if (def?.syllable) template = onSyllable(template, part, def.syllable);
        const fit = (await realKeyFit(template, part, knownRange())) ?? songFit(template, part, knownRange(), learning.progress.home ?? null);
        project = await startFromTemplate(template, { focusKey: part, transpose: fit?.transpose ?? 0, keyChosen: true });
    }
    pathData.songId = project.id;
    return { project, part };
}

/** The answer to the offer, kept on this device for the read (never sent). */
const answered = (kind) => local.set(ANSWER, JSON.stringify({ kind, day: dayOf(), sent: false }));

/** Start (the offer's, or the next six weeks'): the days a week as the weekly goal, and the plan from today. */
export async function startOnePath(days, { again = false } = {}) {
    if (Number.isInteger(days) && days !== learning.progress.goal) await setGoal(days);
    await setPath(startPath(learning.progress.path));
    count(again ? 'pp_again' : 'pp_start');
    if (!again) answered('start');
}

/** Not now: on the offer, never offered again; at week 6's end, Home as it was. */
export async function notNowOnePath({ offer = true } = {}) {
    await setPath(pathNotNow(learning.progress.path));
    if (!offer) return;
    count('pp_not_now');
    answered('not_now');
}

/** The days the offer was shown on this device. */
function shownDays() {
    try {
        const days = JSON.parse(local.get(SHOWN) ?? '[]');
        return Array.isArray(days) ? days.filter((d) => typeof d === 'string') : [];
    } catch {
        return [];
    }
}

/** The offer shown today (Home, the first song's end): counted and kept once a day, toward its OFFER_DAYS. */
export function offerShown() {
    askSeen(ASK);
    const days = shownDays();
    if (days.includes(dayOf())) return;
    local.set(SHOWN, JSON.stringify(offerSeen(days)));
    count('pp_offer_shown');
}

/**
 * The offer at the first song's end (practice-plan.md slice 1: "at the end of the first song once all four parts are sung, if
 * that's on day 7 or later"): the same ask as Home's, quiet under the end's own primary (Sing the whole song). Done: a line.
 */
export const PathOffer = {
    data: () => ({ days: DAYS.includes(learning.progress.goal) ? learning.progress.goal : 3, answer: null }),
    setup: () => ({ DAYS }),
    template: `
        <div v-if="answer !== 'not_now'" class="mt-6 border-t border-line pt-5" data-path-offer>
            <template v-if="!answer">
                <p class="t-section">{{ t('onePath.offerEyebrow') }}</p>
                <p class="mt-2 font-semibold text-cream">{{ t('onePath.offerHeadline') }}</p>
                <p class="mt-1 text-sm text-muted">{{ t('onePath.offerBody') }}</p>
                <p id="path-offer-days" class="mt-4 mb-2 text-sm font-semibold text-cream">{{ t('onePath.daysLabel') }}</p>
                <div class="seg inline-grid grid-cols-3" role="radiogroup" aria-labelledby="path-offer-days">
                    <button v-for="d in DAYS" :key="d" type="button" role="radio" :aria-checked="days === d ? 'true' : 'false'" class="seg-option min-w-16 tabular-nums" :data-days="d" @click="days = d">{{ d }}</button>
                </div>
                <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                    <button type="button" class="btn-secondary" data-one-path-start @click="start">{{ t('onePath.start') }}</button>
                    <button type="button" class="link-quiet min-h-11" data-one-path-not-now @click="notNow">{{ t('common.notNow') }}</button>
                </div>
            </template>
            <p v-else-if="answer === 'start'" class="flex items-center gap-2 text-sm font-semibold text-cream" role="status" data-path-started><Icon name="check" :size="16" class="text-accent-strong" /> {{ t('onePath.started') }}</p>
        </div>`,
    components: { Icon },
    mounted() {
        offerShown();
    },
    methods: {
        async start() {
            await startOnePath(this.days);
            this.answer = 'start';
        },
        async notNow() {
            await notNowOnePath();
            this.answer = 'not_now';
        },
    },
};

/** Whether the first song's end offers the plan: all four parts theirs, past week one, nothing started or declined. */
export const pathOfferAtSongEnd = (sung) => onePathOn() && sung === 4 && pathState(learning.progress.path, { pastWeekOne: !inFirstWeek(), shownDays: shownDays() }) === 'offer' && offerTurn() && !guest();

/** The card, drawn from what it's given (ai-design's mock, in the app's words). */
export const OnePath = {
    components: { AlsoStarted, Icon },
    props: {
        state: { type: String, default: 'day' }, // offer, day or end
        lesson: Boolean, // the offer: they have a lesson to go on to
        plan: { type: Boolean, default: false }, // offered without a first song done (offerTitlePlan)
        week: { type: Number, default: 2 },
        weeks: { type: Number, default: PATH_WEEKS },
        goal: { type: Number, default: 3 }, // days a week
        today: { type: Number, default: 1 }, // which of this week's days today is
        pieces: { type: Array, default: () => [] }, // [{ kind, title, line, minutes, done }]
        carry: { type: Object, default: null }, // a started extra course: { id, title, line }
        then: { type: Object, default: null }, // week 6: { label, line }, or null: not kept on this device
        now: { type: Object, default: null },
        playing: { type: String, default: null },
        quiet: Boolean, // their first song's card leads Home, its button the one primary: every button here steps back to outline
    },
    emits: ['start', 'not-now', 'lesson', 'piece', 'play', 'carry'],
    data: (vm) => ({ days: DAYS.includes(vm.goal) ? vm.goal : 3 }),
    setup: () => ({ DAYS }),
    template: `
        <div data-plan data-one-path :data-one-path-state="state">
            <!-- One header row, as Home's plan (option B, 2026-12-20): the title and its length, the quick word's chip at its end. -->
            <div class="flex flex-wrap items-center gap-x-4 gap-y-3" data-plan-header>
                <div class="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <component :is="state === 'day' ? 'h1' : 'h2'" class="text-lg font-semibold text-cream" data-plan-title>{{ state === 'offer' ? (plan ? t('onePath.offerTitlePlan') : t('onePath.offerTitle')) : t('onePath.weekOf', { week: state === 'end' ? weeks : week, weeks }) }}</component>
                <p v-if="state === 'day'" class="text-sm tabular-nums text-muted" data-plan-meta data-one-path-meta>{{ t('onePath.dayMeta', { today, goal, minutes }) }}</p>
                </div>
                <slot name="word" />
            </div>
            <div data-plan-grid>
                <div class="min-w-0" data-plan-panel data-plan-step data-plan-col data-plan-row="1" data-one-path-card>
                    <!-- The offer: one question, then Start. -->
                    <template v-if="state === 'offer'">
                        <p class="t-section">{{ t('onePath.offerEyebrow') }}</p>
                        <h1 class="mt-3 text-cream" data-one-path-headline>{{ t('onePath.offerHeadline') }}</h1>
                        <p class="mt-2 max-w-[44ch] text-muted md:text-lg">{{ t('onePath.offerBody') }}</p>
                        <div class="mt-5" data-one-path-days>
                            <p id="one-path-days" class="mb-2 text-sm font-semibold text-cream">{{ t('onePath.daysLabel') }}</p>
                            <div class="seg inline-grid grid-cols-3" role="radiogroup" aria-labelledby="one-path-days">
                                <button v-for="d in DAYS" :key="d" type="button" role="radio" :aria-checked="days === d ? 'true' : 'false'" class="seg-option min-w-16 tabular-nums" :data-days="d" @click="days = d">{{ d }}</button>
                            </div>
                        </div>
                        <div class="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
                            <button type="button" :class="go" class="btn-lg max-sm:w-full" data-one-path-start @click="$emit('start', days)">{{ t('onePath.start') }}</button>
                            <button type="button" class="link-quiet min-h-11" data-one-path-not-now @click="$emit('not-now')">{{ t('common.notNow') }}</button>
                        </div>
                        <!-- Who came to sing goes straight on, the offer left for another day. -->
                        <p v-if="lesson" class="mt-4 border-t border-line pt-3"><button type="button" class="link-quiet min-h-11" data-one-path-lesson @click="$emit('lesson')">{{ t('onePath.offerLesson') }}</button></p>
                    </template>
                    <!-- A day: three pieces, ticked as they're done, under one Start. -->
                    <template v-else-if="state === 'day'">
                        <div class="flex items-center justify-between gap-4">
                            <p class="t-section">{{ t('onePath.today') }}</p>
                            <ol class="flex gap-1.5" :aria-label="t('onePath.weekOf', { week, weeks })" data-one-path-weeks>
                                <li v-for="w in weeks" :key="w" class="h-1.5 w-6 rounded-full" :class="w < week ? 'bg-accent' : w === week ? 'bg-accent/60' : 'bg-line'"><span class="sr-only">{{ w < week ? t('onePath.srWeekDone') : w === week ? t('onePath.srWeekNow') : '' }}</span></li>
                            </ol>
                        </div>
                        <ol class="mt-4 grid gap-2 min-[900px]:grid-cols-3 min-[900px]:gap-3" data-one-path-pieces>
                            <li v-for="(p, i) in pieces" :key="p.kind" class="flex items-center gap-3 rounded-2xl p-3 min-[900px]:flex-col min-[900px]:items-start min-[900px]:p-5" :class="!p.done && i === next ? 'bg-raised' : 'bg-raised/40'" :data-piece="p.kind" :data-done="p.done ? '' : null" :data-next="i === next ? '' : null">
                                <span class="grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums" :class="p.done ? 'bg-accent text-accent-ink' : i === next ? 'border-[1.5px] border-accent text-cream' : 'border-[1.5px] border-muted text-muted'" aria-hidden="true"><Icon v-if="p.done" name="check" :size="16" /><template v-else>{{ i + 1 }}</template></span>
                                <span class="min-w-0 flex-1">
                                    <span class="block font-semibold leading-snug min-[900px]:mt-3 min-[900px]:text-lg" :class="p.done ? 'text-muted' : 'text-cream'" translate="no">{{ p.title }}</span>
                                    <span class="block text-sm text-muted min-[900px]:text-base">{{ p.line }}</span>
                                </span>
                                <span class="shrink-0 text-sm tabular-nums text-muted">{{ t('onePath.minutes', { minutes: p.minutes }) }}</span>
                                <span v-if="p.done" class="sr-only">{{ t('onePath.srDone') }}</span>
                            </li>
                        </ol>
                        <div class="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                            <button v-if="next >= 0" type="button" :class="go" class="btn-lg max-sm:w-full" data-one-path-go @click="$emit('piece', pieces[next].kind)">{{ pieces.some((p) => p.done) ? t('onePath.carryOn') : t('onePath.start') }}</button>
                            <p v-else class="flex items-center gap-2 font-semibold text-cream" data-one-path-done><Icon name="check" :size="18" class="text-accent-strong" /> {{ t('onePath.doneToday') }}</p>
                        </div>
                        <!-- A started extra course: the card's quiet last line, never a second card. -->
                        <AlsoStarted v-if="carry" :carry="carry" class="mt-4 border-t border-line pt-4" @open="$emit('carry')" />
                    </template>
                    <!-- Week 6: then and now, side by side, then the next six weeks. -->
                    <template v-else>
                        <p class="t-section">{{ then ? t('onePath.endEyebrow') : t('onePath.weekOf', { week: weeks, weeks }) }}</p>
                        <h1 class="mt-3 text-cream" data-one-path-headline>{{ then ? t('onePath.endHeadline') : now ? t('onePath.endHeadlineNow') : t('onePath.endHeadlineNone') }}</h1>
                        <ul v-if="sides.length" class="mt-5 grid gap-2 min-[900px]:grid-cols-2 min-[900px]:gap-3" data-one-path-then-now>
                            <li v-for="side in sides" :key="side.key" class="flex items-center gap-3 rounded-2xl bg-raised p-3 min-[900px]:p-4" :data-side="side.key">
                                <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full bubble" :class="side.key === 'now' ? 'bubble-primary' : 'bubble-clear'" :aria-label="t('onePath.play', { label: side.label })" @click="$emit('play', side.key)"><Icon :name="playing === side.key ? 'stop' : 'play'" :size="18" /></button>
                                <span class="min-w-0"><span class="block font-semibold text-cream">{{ side.label }}</span><span class="block text-sm text-muted">{{ side.line }}</span></span>
                            </li>
                        </ul>
                        <div class="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
                            <button type="button" :class="go" class="btn-lg max-sm:w-full" data-one-path-again @click="$emit('start')">{{ t('onePath.startNext') }}</button>
                            <button type="button" class="link-quiet min-h-11" data-one-path-not-now @click="$emit('not-now')">{{ t('common.notNow') }}</button>
                        </div>
                    </template>
                </div>
                <slot />
            </div>
        </div>`,
    computed: {
        next: (vm) => vm.pieces.findIndex((p) => !p.done),
        go: (vm) => (vm.quiet ? 'btn-secondary' : 'btn-primary'),
        minutes: (vm) => vm.pieces.reduce((sum, p) => sum + (p.minutes ?? 0), 0),
        sides: (vm) => [vm.then && { key: 'then', ...vm.then }, vm.now && { key: 'now', ...vm.now }].filter(Boolean),
    },
};

/** A lesson sung today, in any course. */
export function lessonSungToday(progress, today = dayOf()) {
    const kept = [progress.lessons, ...Object.values(progress.courses ?? {}).map((c) => c?.lessons)];
    return kept.some((lessons) => Object.values(lessons ?? {}).some((l) => l?.at && dayOf(l.at) === today));
}

/** The free course's lesson sung last today, as `{ unit, lesson }`, or null. */
function sungToday(course, progress, today = dayOf()) {
    let best = null;
    for (const unit of course?.units ?? []) {
        for (const lesson of unit.lessons) {
            const at = progress.lessons?.[lesson.id]?.at;
            if (at && dayOf(at) === today && (!best || at > best.at)) best = { unit, lesson, at };
        }
    }
    return best;
}

/** "The tune" inside a sentence: "the tune", "la melodía". */
const lowerFirst = (words) => words.charAt(0).toLocaleLowerCase() + words.slice(1);

/** Home's card: the plan read from the progress, its pieces, and what each tap does. */
export const OnePathHome = {
    components: { OnePath },
    props: { quiet: Boolean },
    data: () => ({ carry: null, playing: null, kept: { then: false, now: false } }), // kept: week 6's two takes, on this device
    setup: () => ({ learning, pathData }),
    template: `<OnePath v-if="state" :state="state" :plan="!pathData.songDone" :lesson="!!next" :week="week ?? 1" :goal="learning.progress.goal" :today="today" :pieces="pieces" :carry="carry" :then="then" :now="now" :playing="playing" :quiet="quiet" @start="start" @not-now="notNow" @lesson="open('lesson')" @piece="open" @play="play" @carry="openCarry"><slot /><template #word><slot name="word" /></template></OnePath>`,
    computed: {
        state: () => onePathShows(),
        path: () => learning.progress.path ?? null,
        week: (vm) => pathWeek(vm.path, { songDone: pathData.songDone }),
        today: () => dayOfWeek(learning.progress),
        done: (vm) => doneToday(vm.path),
        next: () => (learning.course ? nextLesson(learning.course.units, learning.progress) : null),
        pieces(vm) {
            const out = [{ kind: 'warmUp', title: t('onePath.piece.warmUp'), line: t('onePath.piece.inRange'), minutes: WARM_UP_MINUTES, done: vm.done.warmUp }];
            // Ticked, a piece names what was done today: the lesson sung today (not the one after it), the line sung.
            const n = (vm.done.lesson && sungToday(learning.course, learning.progress)) || (vm.next && !learning.progress.lessons[vm.next.lesson.id]?.stars ? vm.next : null);
            if (n) {
                const units = learning.course.units;
                out.push({ kind: 'lesson', title: localized(n.lesson.title), line: t('onePath.piece.lessonLine', { unit: units.indexOf(n.unit) + 1, place: n.unit.lessons.indexOf(n.lesson) + 1, total: n.unit.lessons.length }), minutes: lessonMinutes(n.lesson), done: vm.done.lesson });
            }
            const { line, whole } = songLine(vm.path, vm.done.song, pathData.lines);
            out.push({ kind: 'song', title: pathData.title ?? '', line: whole ? t('onePath.piece.songWhole', { verse: VERSE }) : t('onePath.piece.songLine', { verse: VERSE, line }), minutes: SONG_MINUTES, done: vm.done.song });
            return out;
        },
        then: (vm) => (vm.kept.then ? { label: t('onePath.then.label'), line: t('onePath.then.line') } : null),
        now: (vm) => (vm.kept.now ? { label: t('onePath.now.label'), line: t('onePath.now.line', { verse: VERSE, line: Math.max(1, Math.min(vm.path?.phrase ?? 1, pathData.lines ?? 4)), part: lowerFirst(t('yourSong.part.tune')) }) } : null),
    },
    watch: {
        state: { handler: 'arrived', immediate: true },
        // The line moved on to another song (here, or from another device): its copy, lines and title.
        'path.song'(song, was) {
            if (song !== was) readPathData();
        },
    },
    async mounted() {
        if (!pathData.read) await readPathData();
        this.tick();
        this.read();
    },
    unmounted() {
        this.source?.stop();
    },
    methods: {
        /** Each state's count once it shows, and Also started while it's a day. */
        async arrived(state) {
            if (state === 'offer') offerShown();
            if (state === 'end') {
                count('pp_week6');
                // Only what this device can play: a take sung on another one, or none sung, has no Play that does nothing.
                if (!pathData.read) await readPathData();
                const [then, now] = await Promise.all([pathData.songDone ? heldTake() : null, tuneTake()]);
                this.kept = { then: !!then, now: !!now };
            }
            this.carry = state === 'day' ? await startedCourse() : null;
        },
        /** Ticks what's been done today since the card was last here: a lesson sung, the song's line sung. */
        tick() {
            if (this.state !== 'day' || !this.path) return;
            // A new day, with yesterday's song sung whole: the unit's song, from its first line.
            let path = this.done.song ? this.path : moveOn(this.path, pathData.lines, unitSong(learning.course, this.next)?.template);
            if (!this.done.lesson && lessonSungToday(learning.progress)) path = markDone(path, 'lesson');
            const left = songLeft();
            if (!this.done.song && path.song === this.path.song && pathData.songId && left?.projectId === pathData.songId && left.day === dayOf()) path = markDone(path, 'song', Date.now(), { lines: pathData.lines });
            if (path === this.path) return;
            if (dayComplete(doneToday(path)) && !dayComplete(this.done)) count(`pp_day_w${Math.min(this.week, PATH_WEEKS)}`);
            setPath(path).catch((error) => console.error('One path not kept', error));
        },
        /** The read's day-14 returns, by the answer kept on this device. */
        read() {
            let answer = null;
            try {
                answer = JSON.parse(local.get(ANSWER) || 'null');
            } catch (error) {
                console.info("One path's answer was unreadable", error?.message ?? error);
            }
            const due = readDue(answer);
            due.kinds.forEach((kind) => count(kind));
            if (due.sent && !answer.sent) local.set(ANSWER, JSON.stringify({ ...answer, sent: true }));
        },
        start(days) {
            return startOnePath(days, { again: this.state === 'end' });
        },
        notNow() {
            return notNowOnePath({ offer: this.state === 'offer' });
        },
        /** A piece: the warm-up alone, the next lesson, or the song's line; each comes back to Home, ticked. */
        async open(kind) {
            if (kind === 'warmUp') return navigate('/workout?only=warmup');
            if (kind === 'lesson' && this.next) return navigate('/learn/' + this.next.lesson.id);
            if (kind !== 'song') return;
            try {
                const song = songNow(this.path);
                const { project, part } = await songCopy(song, (learning.course?.units ?? []).find((u) => u.song?.template === song)?.song ?? null);
                const { line, whole } = songLine(this.path, false, pathData.lines);
                navigate(`/p/${encodeURIComponent(project.id)}/sing?part=${encodeURIComponent(part)}` + (whole ? '' : `&phrase=${line - 1}`));
            } catch (error) {
                console.error("One path's song did not open", error);
            }
        },
        openCarry() {
            count('pp_also_tap');
            navigate('/learn/c/' + this.carry.id);
        },
        /** Week 6: their first song's held note, or the song's tune as sung last; again to stop. On the audio clock. */
        async play(which) {
            this.source?.stop();
            if (this.playing === which) {
                this.playing = null;
                return;
            }
            await unlock();
            const take = await (which === 'then' ? heldTake() : tuneTake());
            if (!take) return;
            const source = engine.ctx.createBufferSource();
            source.buffer = engine.toBuffer(take.samples, take.sampleRate);
            source.connect(engine.playBus);
            source.onended = () => {
                if (this.source === source) this.playing = null;
            };
            source.start(engine.ctx.currentTime + 0.03);
            this.source = source;
            this.playing = which;
        },
    },
};

/** The first song's held note (day 1), or null. */
async function heldTake() {
    const { yourTakes } = await import('../your-song.js');
    return (await yourTakes()).find((take) => take.part === 'held') ?? null;
}

/** The song's tune as last sung (today's line), or null. */
async function tuneTake() {
    if (!pathData.songId) return null;
    const db = await import('../db.js');
    const parts = (await db.allBy('parts', 'projectId', pathData.songId)).filter((p) => p.frames > 0).sort((a, b) => (b.recordedAt ?? 0) - (a.recordedAt ?? 0));
    const part = parts[0];
    const samples = part ? await db.getAudio(part.id) : null;
    return samples?.length ? { samples, sampleRate: part.sampleRate } : null;
}
