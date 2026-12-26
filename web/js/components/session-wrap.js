// The first session's wrap (docs/onboarding-review.md, session 1 step 5; onboarding item 5): on lesson
// 3's end in the free course, on the day this device arrived, a card under the result (never a
// modal): what the session gave ("your note A3, 3 lessons, 8 stars") and exactly one keep-it ask for this
// device. Signed in: "Add tomorrow to my calendar", one tap, a calendar entry for tomorrow at about this time holding the
// next lesson's link (js/next-up.js; Hillel, 2026-11-29: it works on every device, where the push nudge it replaced needed
// push; counted cal_tomorrow_shown and cal_tomorrow_tap). Else install where it can (Chrome's one tap, the iPhone's Share
// then Add to Home Screen, the Mac's Add to Dock), else an account. The weekly goal left the wrap for the week row and the
// course hub, where a tap sets it, so the wrap gained nothing in length. "Not now" is a real answer, kept in the ask ledger
// (js/asks.js): every ask waits 14 days, and after three Not nows they stop.

import { homeCardSlot } from '../home-card-slot.js';
import { chordChange, SkillLine } from './skill-line.js';
import { CHORD_SECONDS } from '../chord-again.js';
import { inFirstWeek } from './voice-care.js';
import { PART_COLORS } from '../theme.js';
import { paint } from '../colors.js';
import { defineAsyncComponent } from 'vue';
import { dayOneNote, forgetDayOne } from '../day-one-note.js';
import { navigate } from '../router.js';
import { formatList, t } from '../i18n.js';
import { midiName } from '../dsp.js';
import { local } from '../storage.js';
import { askDue, askNotNow, askSeen, wrapAsk } from '../asks.js';
import { account } from '../stores/account.js';
import { learning } from '../stores/learning.js';
import { askNot, askShown, askYes, daysSinceArrival, first, funnelRecord } from '../funnel.js';
import { install, installed, iphone, macSafari } from './install.js';
import { loadReminder, pushSupported } from '../reminders.js';
import { addTomorrow, calendarAddedToday } from '../next-up.js';
import { count } from '../usage.js';
import { yourSongOn } from '../your-song-on.js';
import { Icon } from './icon.js';
import { rewards } from '../stores/appearance.js';
import { experiment } from '../experiments.js';
import { levelFor, nextLesson } from '../course.js';
import { signUpFor } from './account-wall.js';
import { Panel } from './lesson-ui.js';

/** Tomorrow's weekday (0 is Sunday, as the reminders' days) and now to the nearest quarter hour, "HH:MM". */
export function tomorrowAtThisTime(now = new Date()) {
    const minutes = Math.round((now.getHours() * 60 + now.getMinutes()) / 15) * 15 % (24 * 60);
    return { days: [(now.getDay() + 1) % 7], time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` };
}
/**
 * Which keep-it ask fits this device: 'prompt' (one tap), 'iphone', 'mac', 'account', or null. On
 * Safari an added app keeps its own storage, apart from Safari's (docs/account-nudges-plan.md, F1),
 * so installing keeps nothing that's here: a guest is asked for the account, and only someone
 * signed in (whose account comes along) is offered the app.
 */
export function keepAskFor({ isInstalled = installed(), prompt = !!install.prompt, isIphone = iphone(), isMac = macSafari(), signedIn = !!account.me } = {}) {
    if (!isInstalled && prompt) return 'prompt';
    if (!isInstalled && signedIn && isIphone) return 'iphone';
    if (!isInstalled && signedIn && isMac) return 'mac';
    return signedIn ? null : 'account';
}

/** The ledger's name (and the funnel's) for a keep-it ask. */
const ledgerName = (ask) => (ask === 'account' || ask === 'calendar' ? ask : 'install');

export const SessionWrap = {
    components: { Icon, Panel },
    props: { lessons: { type: Number, required: true }, stars: { type: Number, required: true }, quiet: Boolean }, // quiet: the screen's one primary is Up next's (lesson-complete.js), so the ask's button is an outline
    data: () => ({ answered: false }),
    setup: () => ({ learning, midiName, rewards }),
    template: `
        <Panel tag="section" edge class="w-full space-y-5 p-5 text-start" aria-labelledby="wrap-title" data-session-wrap>
            <h2 id="wrap-title" class="text-lg font-semibold text-cream">{{ learning.progress.home !== null ? t('wrap.titleSerious', { note: midiName(Math.round(learning.progress.home)), lessons, stars }) : t('wrap.titleNoNoteSerious', { lessons, stars }) }}</h2>
            <div v-if="ask" class="space-y-3 border-t border-line pt-4" data-wrap-keep :data-ask="ask">
                <!-- Installing is said for what it is, never as a way to keep what's here: on Safari an added app starts fresh, so a guest there is asked for the account. -->
                <p class="font-semibold text-cream">{{ ask === 'account' ? (rewards() ? t('wrap.account', { stars }) : t('wrap.accountSerious', { stars })) : ask === 'calendar' ? t('wrap.nudgeTitle') : t('wrap.installApp') }}</p>
                <p v-if="ask === 'iphone'" class="text-sm text-muted">{{ t('install.iphone') }} {{ t('install.signInThere') }}</p>
                <p v-else-if="ask === 'mac'" class="text-sm text-muted">{{ t('install.mac') }} {{ t('install.signInThere') }}</p>
                <div class="flex flex-wrap items-center gap-3">
                    <button v-if="ask === 'prompt'" type="button" :class="quiet ? 'btn-secondary' : 'btn-primary'" data-wrap-install @click="installNow"><Icon name="download" :size="16" /> {{ t('install.button') }}</button>
                    <button v-else-if="ask === 'account'" type="button" :class="quiet ? 'btn-secondary' : 'btn-primary'" data-wrap-account @click="makeAccount">{{ t('wrap.makeAccount') }}</button>
                    <button v-else-if="ask === 'calendar'" type="button" :class="quiet ? 'btn-secondary' : 'btn-primary'" data-wrap-calendar @click="calendar">{{ t('courses.wall.calendar') }}</button>
                    <button type="button" class="tap-44 btn-ghost btn-sm" data-wrap-not-now @click="notNow">{{ t('install.later') }}</button>
                </div>
            </div>
        </Panel>`,
    computed: {
        /** The next lesson's id, for tomorrow's entry: the one to do next in the course. */
        nextId() {
            return learning.course ? nextLesson(learning.course.units, learning.progress)?.lesson.id ?? null : null;
        },
        /** The one keep-it ask: tomorrow in the calendar, signed in, else keepAskFor's. */
        ask() {
            if (this.answered) return null;
            // Not asked again on a day the entry was made at lesson 1's end or the wall (docs/coming-back-plan.md, Now 1).
            // With your first song on, its email is the way back, so the calendar stays on the wall.
            if (account.me && this.nextId && !yourSongOn() && askDue('calendar') && !calendarAddedToday()) return 'calendar';
            const ask = keepAskFor();
            return ask && askDue(ledgerName(ask)) ? ask : null;
        },
    },
    watch: {
        ask: {
            handler(ask) {
                Object.assign(wrapAsk, { shown: true, asking: !!ask });
                if (!ask) return;
                if (ask === 'calendar') count('cal_tomorrow_shown');
                askShown(ledgerName(ask));
                askSeen(ledgerName(ask)); // today's one ask: Home's cards wait for another day
            },
            immediate: true,
        },
    },
    beforeUnmount() {
        Object.assign(wrapAsk, { shown: false, asking: false });
    },
    methods: {
        /** "Add tomorrow to my calendar": an entry for tomorrow at about this time, holding the next lesson's link. */
        calendar() {
            count('cal_tomorrow_tap');
            askYes('calendar');
            const { time } = tomorrowAtThisTime();
            const [hour, minute] = time.split(':').map(Number);
            addTomorrow(this.nextId, { hour, minute }, null);
            this.answered = true;
        },
        async installNow() {
            const prompt = install.prompt;
            if (!prompt) return;
            install.prompt = null;
            prompt.prompt();
            const choice = await prompt.userChoice.catch(() => null);
            if (choice?.outcome === 'accepted') {
                askYes('install');
                first('f_install');
            }
            this.answered = true;
        },
        makeAccount() {
            askYes('account');
            navigate('/signin?mode=signup&for=progress');
        },
        notNow() {
            askNotNow(ledgerName(this.ask));
            this.answered = true;
        },
    },
};

/**
 * Back on another day of the first week (onboarding step 7), the reminders offer, where install is
 * done or can't be (Home's install card offers install itself): "Want a nudge on your practice
 * days?". A guest makes an account first (reminders need one), signed in it's the reminders screen.
 * Not now as every ask's (js/asks.js): 14 days, and never after three.
 */
export const RemindAsk = {
    components: { Panel },
    mixins: [homeCardSlot], // one card a visit on Home (js/home-card-slot.js)
    data: () => ({ due: false, answered: false }),
    template: `
        <Panel v-if="cardShown" tag="section" edge class="flex flex-wrap items-center gap-4 p-5" aria-labelledby="remind-ask-title" data-remind-ask data-ask>
            <div class="min-w-52 flex-1">
                <h2 id="remind-ask-title" class="font-semibold text-cream">{{ t('wrap.remindTitle') }}</h2>
                <p class="text-sm text-muted">{{ t('wrap.remindWhy') }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-3">
                <button type="button" class="btn-primary" data-remind-yes @click="yes">{{ t('reminders.ask') }}</button>
                <button type="button" class="tap-44 btn-ghost btn-sm" data-remind-not-now @click="notNow">{{ t('install.later') }}</button>
            </div>
        </Panel>`,
    computed: {
        /**
         * Home's install card asks first (one ask a screen): while it can show (Chrome's offer, an
         * iPhone or Safari on a Mac, not installed, not put off), this waits. Chrome's offer can
         * arrive after the page opens, so it's watched.
         */
        installAsks() {
            return !installed() && askDue('install') && !!(install.prompt || iphone() || macSafari());
        },
        shown() {
            // Signed in only: reminders need an account, and a guest's home already asks for one (the coordinator,
            // 2026-11-08: hide it for guests rather than wall it).
            return !!account.me && this.due && !this.answered && !this.installAsks && askDue('remind');
        },
    },
    async created() {
        const days = daysSinceArrival();
        // With your first song on, week one asks for nothing but the next part (reminders stay in Settings).
        if (days === null || days < 1 || days > 6 || yourSongOn() || !pushSupported() || !askDue('remind')) return;
        if (account.me) {
            const reminder = await loadReminder().catch(() => null);
            if (reminder?.thisDevice || reminder?.enabled) return;
        }
        this.due = true;
    },
    methods: {
        /** On screen, never while another card has the place (js/home-card-slot.js): only then is it the day's ask. */
        onScreen() {
            askShown('remind');
            askSeen('remind');
        },
        yes() {
            navigate(account.me ? '/settings/reminders' : '/signin?mode=signup&for=reminders&next=/settings/reminders');
        },
        notNow() {
            askNotNow('remind');
            this.answered = true;
        },
    },
};

const WEEK_SEEN = 'stackapella.firstWeekSeen'; // the first week's card, put away
const SHARE_SEEN = 'stackapella.weekShareShown'; // the day wk_share_shown was last counted
const SHARE_POINTS = 20; // day 7's share: today beats day one by this many points of the chord

/**
 * Your first week (docs/onboarding-review.md, step 11): on Home from the seventh day of the device's
 * first week (until the tenth), what the week gave: "Your first week: 3 days sung, 11 lessons, note
 * A3, range G2 to D4." Plain facts in both skins (game mode's rewards stay where they are). Put away
 * with Got it, for good.
 *
 * keep1 (docs/account-nudges-plan.md, N1 and section 6): for a guest with something to keep (3
 * lessons with stars, or a song recorded) on days 7 to 13, the card is the experiment's exposure.
 * Both arms see it until day 13; arm b adds the keep row ("Keep this week: your note, 86 stars and
 * level 3, on any device. It's free.") with Make a free account and Not now, which puts the whole
 * card away (in place of Got it). Within the ask ledger's caps; never in week one.
 */
export const FirstWeek = {
    mixins: [homeCardSlot], // one card a visit on Home (js/home-card-slot.js)
    // Day one beside today (docs/first-week-plan.md change 4): loaded only when day one's note is kept.
    components: { SkillLine, ShareResult: defineAsyncComponent(() => import('./share-result.js').then((m) => m.ShareResult)), WeekThenNow: defineAsyncComponent(() => import('./week-then-now.js').then((m) => m.WeekThenNow)), Panel },
    props: { songs: { type: Boolean, default: false } }, // a song recorded on this device
    data: () => ({ seen: local.get(WEEK_SEEN) === '1', dayOne: null }),
    setup: () => ({ learning }),
    template: `
        <Panel v-if="cardShown" tag="section" edge class="p-5" aria-labelledby="first-week-title" data-first-week>
            <div class="flex flex-wrap items-center gap-4">
                <div class="min-w-52 flex-1">
                    <h2 id="first-week-title" class="font-semibold text-cream">{{ t('wrap.week.title') }}</h2>
                    <p class="text-sm text-cream">{{ facts }}</p>
                </div>
                <button v-if="!keep" type="button" class="tap-44 btn-ghost btn-sm" data-first-week-done @click="done">{{ t('wrap.week.done') }}</button>
            </div>
            <!-- What the week measured, and the one exercise for it (the consultant's UX review, item 6). -->
            <SkillLine class="mt-4" />
            <!-- Day one beside today, while day one's 2 seconds are kept on this device (never sent). -->
            <WeekThenNow v-if="dayOne" class="mt-4" :kept="dayOne" />
            <!-- Day 7, how far you've come (docs/next-features-2026-11-29.md item 6): today 20 points or more over day one,
                 in tune inside the chord. A numbers-only card; day one's note never leaves the device. -->
            <div v-if="weekShare" class="mt-4 border-t border-line pt-4" data-week-share>
                <ShareResult :label="t('wrap.week.shareOffer')" :milestone="weekShare" :color="shareColor" />
            </div>
            <div v-if="keep" class="mt-4 space-y-3 border-t border-line pt-4" data-first-week-keep>
                <p class="text-cream">{{ keepLine }}</p>
                <div class="flex flex-wrap items-center gap-3">
                    <button type="button" class="btn-secondary" data-first-week-account @click="makeAccount">{{ t('wrap.makeAccount') }}</button>
                    <button type="button" class="tap-44 btn-ghost btn-sm" data-first-week-not-now @click="notNow">{{ t('install.later') }}</button>
                </div>
            </div>
        </Panel>`,
    computed: {
        days: () => daysSinceArrival(),
        /** Lessons with stars since this device arrived, as the week's facts count them. */
        weekLessons() {
            const since = Date.parse(funnelRecord().arrived);
            return Object.values(learning.progress.lessons ?? {}).filter((l) => l?.stars && l.at >= since).length;
        },
        facts() {
            if (this.seen || this.days === null) return null;
            const arrived = funnelRecord().arrived;
            const sung = Object.keys(learning.progress.practice ?? {}).filter((day) => day >= arrived && (learning.progress.practice[day] ?? 0) > 0).length;
            if (!sung && !this.weekLessons) return null;
            const home = learning.progress.home;
            const range = learning.progress.range;
            const parts = [t('wrap.week.days', { count: sung }), t('wrap.week.lessons', { count: this.weekLessons })];
            if (home !== null) parts.push(t('wrap.week.note', { note: midiName(Math.round(home)) }));
            if (range && range.high > range.low) parts.push(t('wrap.week.range', { low: midiName(range.low), high: midiName(range.high) }));
            return parts.join(', ') + '.';
        },
        /** Lessons with stars, ever: three of them (or a song) is something worth keeping. */
        starred() {
            return Object.values(learning.progress.lessons ?? {}).filter((l) => l?.stars);
        },
        /** keep1's arm, drawn only for a guest it's for (at exposure): 'a', 'b', or null. */
        arm() {
            if (account.me || !account.loaded || this.seen || !this.facts || this.days < 7 || this.days > 13) return null;
            if (this.starred.length < 3 && !this.songs) return null;
            if (!askDue('acct_week')) return null;
            const { arm, ready } = experiment('keep1');
            return ready ? arm : null;
        },
        shown() {
            return !!this.facts && ((this.days >= 6 && this.days <= 9) || !!this.arm);
        },
        /**
         * Day 7's share: from the seventh day, when the newest chord result beats day one by SHARE_POINTS or more of the
         * chord (in tune for 4.1 of 5 seconds is 82). The card's numbers alone, linked to lesson 1 with ref=week.
         */
        weekShare() {
            if (!this.shown || this.days < 6) return null;
            const change = chordChange(learning.progress?.chordAgain ?? [], inFirstWeek());
            if (!change) return null;
            const then = Math.round((change.first / CHORD_SECONDS) * 100);
            const now = Math.round((change.seconds / CHORD_SECONDS) * 100);
            if (now - then < SHARE_POINTS) return null;
            return { kind: 'week', title: t('wrap.week.shareTitle'), headline: t('wrap.week.shareHeadline'), line: t('wrap.week.shareLine', { then, now }), text: t('wrap.week.shareText', { then, now }), lessonId: null };
        },
        shareColor: () => paint(PART_COLORS[0]),
        keep() {
            return this.arm === 'b';
        },
        /** "Keep this week: your note, 86 stars and level 3, on any device. It's free." (stars and badges off: lessons). */
        keepLine() {
            const what = [];
            if (learning.progress.home !== null) what.push(t('wrap.week.keepNote'));
            if (this.starred.length) {
                what.push(rewards() ? t('wrap.week.keepStars', { count: this.starred.reduce((sum, l) => sum + l.stars, 0) }) : t('wrap.week.keepLessons', { count: this.starred.length }));
                if (rewards()) what.push(t('wrap.week.keepLevel', { level: levelFor(learning.progress.xp?.total ?? 0).level }));
            }
            if (this.songs) what.push(t('wrap.week.keepSongs'));
            return t('wrap.week.keep', { what: formatList(what) });
        },
    },
    watch: {
        // Either may come while the card is already up.
        weekShare: { flush: 'post', handler: 'onScreen' },
        keep: { flush: 'post', handler: 'onScreen' },
    },
    created() {
        dayOneNote().then((kept) => (this.dayOne = kept), (error) => console.warn('Day one\'s note was not read', error));
    },
    methods: {
        /** On screen, never while another card has the place (js/home-card-slot.js): the share counted once a day, and the keep row the day's ask. */
        onScreen() {
            if (!this.cardShown) return;
            const today = new Date().toDateString();
            if (this.weekShare && local.get(SHARE_SEEN) !== today) {
                local.set(SHARE_SEEN, today);
                count('wk_share_shown');
            }
            if (this.keep) {
                askShown('acct_week');
                askSeen('acct_week');
            }
        },
        done() {
            local.set(WEEK_SEEN, '1');
            this.seen = true;
            forgetDayOne(); // put away: day one's note goes with it
        },
        makeAccount() {
            askYes('acct_week');
            navigate(signUpFor('week', '/'));
        },
        notNow() {
            askNot('acct_week');
            askNotNow('acct_week');
            this.done();
        },
    },
};
