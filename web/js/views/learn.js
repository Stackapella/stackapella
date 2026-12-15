// A lesson (docs/vocal-coaching-plan.md, "A lesson"): its steps one at a time with a progress bar
// (learn, try, play it through for stars, use it in a real song, record), then the end screen with
// the stars, the XP and Replay or Continue. At /learn/<lesson id>. A step that opens a song (Use
// it, Record) makes or reopens the course's own copy of it, and Sing brings the learner back here.
// In a Sharpen up session (js/sharpen.js) a lesson opens at its scored part and goes on to the next.

import { titleAndLine, turnsOn } from '../turns.js';
import { LoadingBlock } from '../components/screen-loading.js';
import { markUsable } from '../first-screen.js';
import { VoiceCareLine } from '../components/voice-care.js';
import { markRaw } from 'vue';
import { game, sk } from '../skin.js';
import { arrivedToday, askShown, askYes, first, variant } from '../funnel.js';
import { askDue, askNotNow, askSeen, claimOffer, wrapAsk } from '../asks.js';
import { openWeekSong, weekSongNow, weekSongWhole } from '../week-song.js';
import { detour, detourBack, detourDone, detourTarget, inDetour, offerShown, pieceOf, sayLineOnce, songOfferFor, startDetour } from '../song-offer.js';
import { signUpFor } from '../components/account-wall.js';
import { allWords, formatDate, formatNumber, localized, t, tk } from '../i18n.js';
import { api, ApiError } from '../api.js';
import { account } from '../stores/account.js';
import { backTo, goBack, navigate } from '../router.js';
import { renameScreen } from '../screen-name.js';
import { addXp, cappedWidening, dayOf, nextLesson, strictnessFor, starsFor, unitOpen, voiceType } from '../course.js';
import { addCourseTime, COOL_DOWN, findLesson, finishBoss, finishLesson, KEY_REACH, knownRange, learning, loadCooldown, loadFirstSong, loadLearning, loadPlusCourses, loadSongCourse, noteSung, practised, rawLesson, remember, setCoursePersonal, setHome, setLessonKey, SONG_USED_SECONDS } from '../stores/learning.js';
import { keyName } from '../theory.js';
import { overOwnTakes, partOfLesson } from '../song-part.js';
import { keepScore } from '../stores/cloud.js';
import { audio, closeMic, engine, hush, unlock } from '../audio.js';
import { HEAR_FIRST, SONG_OFFERED, yourSongOn } from '../your-song-on.js';
import { helloPreview, unit1VoicesOn } from '../unit1-voices.js';
import { deviceOf, micExplained, micHelp } from '../mic-help.js';
import { playSound, starsSound } from '../sounds.js';
import { prefetchStores, projectsStore } from '../lazy-stores.js';
import { loadTemplate, partsFor, templatePartName, validateTemplate } from '../templates.js';
import { trackInWorker } from '../pitchtrack.js';
import { PART_COLORS } from '../theme.js';
import { midiName } from '../dsp.js';
import { partKeysFor } from '../listening.js';
import { KeyStrip } from '../components/note-keyboard.js';
import { local, session as tabStorage } from '../storage.js';
import { lessonEnded, lessonReached } from '../left-off.js';
import { chordAgainDue } from '../chord-again.js';
import { CoursePart } from '../components/course-part.js';
import { LearnVisual } from '../components/learn-visual.js';
import { BossBar, BossEnd, BossIntro, ChordAgain, CourseWall, EarRounds, FactCard, InAppCard, LiveChord, PlusHighCard, SkillLine, SongMoment, TomorrowCalendar, Exercise, KeepSong, LessonComplete, LessonEnd, NoteResult, prefetchLesson, TakeResult, ThenAndNow, VoiceCard } from '../components/lazy-lesson.js';
// The note finder stays with the lesson (measured 2026-11-13: loaded on use, the mic step after Continue opened 1.8 s
// later on Slow 4G, where most new singers leave; with the lesson, at once).
import { VoiceCapture } from '../components/voice-capture.js';
import { daysInARow, easyRange, endCase, endLine, HEARD, lessonMinutes, levelWord, newEnd, noteLine, resultLine, unitPath } from '../results.js';
import { Icon, Logo } from '../components/icon.js';
import { toast } from '../components/ui.js';
import { count, countFor, sangBack } from '../usage.js';
import { claimShare, streakMilestone } from '../share-moment.js';
import { SessionWrap, ShareResult } from '../components/lazy-results.js';
import { courseGroup, courseLessons, courseStanding, courseView, courseVisible, guestOpen, lessonAccess, lessonAfter, nextInGroup, songCourse, songCourseEnd, songCourseVisible } from '../courses.js';
import { pageLesson, takePageLesson } from '../page-lesson.js';
import { isSongLesson, songExercise, songFit, songOf, songTranspose } from '../song-course.js';
import { underLayers } from '../under-mix.js';
import { realKeyFit } from '../real-key.js';
import { countUnitSong, unitSongOffer, unitSongProject } from '../unit-song.js';
import { experiment, lessonFor } from '../experiments.js';
import { isScored, lastScoredAt, prefetchSteps, stepOf } from '../lesson-steps.js';
import { anyTitleSeen, clearMs, cue, lazyComponent, load, markTitleSeen, titleSeen } from '../game/modules.js';
import { endSharpen, sharpenAt, sharpenOn, sharpenStart } from '../sharpen.js';
import { courseRules, effect, setCourseRules } from '../game/effects.js';
import { flipKeyBase } from '../flip-key.js';
import { flipLesson, flipRest, flipStarted, flipStopped } from '../flip-rest.js';
import { whistleBase } from '../whistle.js';
import { capMinutes, capReached } from '../daily-cap.js';
import { slowed } from '../home-today.js';
import { BOSS_PASS, bossBeaten, bossOpen, bossPercent, bossResult, challengeOf } from '../boss.js';
import { addTomorrow, nextUpLine, nextUpParts, nextUpWhy, sendMyselfTheLink } from '../next-up.js';
import { HearFirst } from '../components/hear-first.js';
import { VoiceClips } from '../components/voice-clips.js';
import { courseVoices, loadVoices, voiceFits, voiceGroup } from '../voice-clips.js';
import { keptWithheldList, mayFallBack, notHereLine } from '../withheld.js';
import { cameForTest } from '../singing-test/store.js';

const CONFIG_WAIT_MS = 1500; // the most a first visit's lesson waits for the withheld list

// The song step's key line, in Sing's own words for the part that fits (views/sing.js FIT_WORDS).
const FIT_WORDS = { real: tk('sing.realKey'), fits: tk('sing.fitsYourRange'), lower: tk('sing.fitsYourRangeLower'), higher: tk('sing.fitsYourRangeHigher'), closest: tk('course.fitClosest') };
const GO_ON = { learn: tk('course.continue'), try: tk('course.goOn.try'), play: tk('course.goOn.play'), use: tk('course.goOn.play'), record: tk('course.goOn.record'), home: tk('course.goOn.home') };
const STEP_KIND = { learn: tk('course.step.learn'), try: tk('course.step.try'), play: tk('course.step.play'), use: tk('course.step.use'), record: tk('course.step.record'), home: tk('course.step.home') };
// Words for the scorer's tips (js/scoring.js TIPS).
const TIP_WORDS = { breathSupport: tk('course.tip.breathSupport'), relaxHigh: tk('course.tip.relaxHigh'), listenFirst: tk('course.tip.listenFirst'), onsets: tk('course.tip.onsets'), breatheEarly: tk('course.tip.breatheEarly'), waitForBeat: tk('course.tip.waitForBeat') };
const HOME_WAIT_MS = 20000; // mic2's arm b: Skip shows after this long finding your note with no note yet
const DEFAULT_HOME = 57; // A3, where most untrained voices are comfortable, until unit 1 finds theirs
const FLIP_UNTIL_FOUND = 5; // semitones above the comfortable note, until the course finds the singer's flip

const TitleCard = lazyComponent('titleCard', 'TitleCard'); // game mode's only: loaded with game mode

// A friend's note (docs/improvement-log.md, row 4): lesson 1's shared card links here with ?their=<note> (and
// ?ref=share-note), so the friend is asked for their own note with the sender's beside it. Kept for the tab, only a
// note's name ("A3", "C#4"); nothing about who sent it.
const FRIEND_KEY = 'stackapella.friendNote';
const NOTE_NAME = /^[A-G]#?\d$/;

/** Takes ?their= from the address once (counted as the friend's landing seen), then keeps it for the tab. */
function takeFriendNote(search = location.search) {
    const their = new URLSearchParams(search).get('their');
    if (!their || !NOTE_NAME.test(their)) return;
    if (tabStorage.get(FRIEND_KEY) !== their) count('note_friend_seen');
    tabStorage.set(FRIEND_KEY, their);
}

/** The stars' celebration (js/celebrate.js), loaded on use: only a lesson's end shows it. */
function celebrateAt(stars, el) {
    import('../celebrate.js').then((m) => m.celebrate(stars, el), (error) => console.info('No celebration', error?.message ?? error));
}

const SING_PART = { held: tk('yourSong.sing.held'), tune: tk('yourSong.sing.tune'), low: tk('yourSong.sing.low'), high: tk('yourSong.sing.high') };
const SONG_TITLE = 'Amazing Grace'; // i18n-ignore: the first song's name, the same in every language
const HARMONY = 'stackapella-course.song-harmony'; // our host's line at the first song's day 1
const UNHEARD = 'stackapella-course.unheard'; // and when we couldn't hear them
const LESSON_ONE_END = 'stackapella-course.lesson1-end'; // and at lesson 1's end, their note found
const CHORD_AGAIN_SKIP = 'stackapella.chordAgainSkip'; // Not today: the day it was put off

export const LearnView = {
    components: { PlusHighCard, ChordAgain, SkillLine, LoadingBlock, HearFirst, VoiceClips, EarRounds, VoiceCapture, KeyStrip, BossBar, BossEnd, BossIntro, VoiceCareLine, LiveChord, SongMoment, SessionWrap, ThenAndNow, TomorrowCalendar, CoursePart, CourseWall, VoiceCard, FactCard, Exercise, InAppCard, KeepSong, LearnVisual, LessonComplete, LessonEnd, NoteResult, TakeResult, Icon, Logo, ShareResult, TitleCard },
    props: { id: { type: String, required: true } },
    // `kept`: this visit's sung steps, their results and takes by step index (a later step may build on
    // one: js/lesson-steps.js's `earlier`), emptied on replay and gone when the lesson closes.
    // `sharpen`: this lesson's place in a Sharpen up session (`{ place, total, start, nextId }`), or null.
    data: () => ({ foundChord: null, lineAt: 0, chordPlayed: false, turnNow: 'idle', songAsk: false, mySong: null, mySongRead: !yourSongOn(), songMoving: false, songPart: null, songJust: null, firstSong: null, songLine: null, songSung: [], songPlaying: false, songEmail: null, saved: null, weekSongHere: false, weekSongOpening: false, endScreen: '', courseEndShown: false, songOfferHere: false, songOfferGone: false, higherHere: false, songOfferOpening: false, detourOpen: detour(), detourLine: false, detourFinished: false, chordAgainAt: 0, chordAgainHere: false, configWaited: false, sharpen: null, guiding: false, step: 0, micAsked: false, result: null, done: null, ran: false, checking: false, error: null, askHeard: false, tip: null, used: false, skippedHome: false, noSound: false, skipped: false, micPermission: null, noteClip: null, kept: { results: {}, takes: {} }, titleCard: null, songLooked: false, songStep: null, songError: null, flipRestAt: null, capRest: false, capFrom: null, takesOn: {}, bossStarted: false, bossNotes: null, bossLive: 0, bossSaid: '', fitLine: '', unitSongOpening: false, startPending: false, cantSing: false, listening: false, calendarTime: false, homeWaited: false, micFailed: false, slower: new URLSearchParams(location.search).get('slower') === '1' }),
    // A step's Then and now offers its card with the lesson's name and link (docs/design-rules.md, Sharing in lessons).
    provide() {
        return { lessonShare: () => this.thenShareContext };
    },
    setup: () => ({ partKeysFor, nextUpParts, SING_PART, SONG_TITLE, HARMONY, UNHEARD, LESSON_ONE_END, voiceFits, account, learning, nextUpLine, nextUpWhy, STEP_KIND, localized, PART_COLORS, TIP_WORDS, HEARD, game, sk, askYes, effect, bossResult, bossBeaten , courseRules, streakMilestone }),
    template: `
        <div data-ui="screen" class="flex min-h-dvh flex-col bg-ink">
            <!-- Game mode's title card, the first time a lesson opens (docs/game-elements-plan.md) -->
            <TitleCard v-if="titleCard && variant.ready" v-bind="titleCard" @done="titleCard = null" />
            <!-- The bar the window's width, Back near its edge (16 px), never further in than the site's logo (Hillel, 2026-11-10,
                 docs/design-rules.md); the bar's height is every screen's (app-bar), its rule the page's width. -->
            <header class="border-b border-line"><div class="app-bar px-4">
                <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full glass-bubble text-cream" :aria-label="t('course.backToCourse')" @click="leave"><Icon name="back" :size="22" /></button>
                <div v-if="entry" class="min-w-0 flex-1">
                    <p v-if="sharpen" class="truncate text-xs font-semibold text-accent-strong" data-sharpen-place>{{ t('sharpen.place', { place: sharpen.place, total: sharpen.total }) }}</p>
                    <!-- Lesson 1 (Hillel's design 2, 2026-12-15): Step 1 of 2 and its bars, centred; All set once the note is found (both
                         bars lit); Lesson 1 complete at its end. The page's eyebrow names where you are. -->
                    <div v-else-if="lessonOne" class="flex items-center justify-center gap-2.5" data-header-dots>
                        <template v-if="!done && needsAccount === false"><span class="text-[13px] tabular-nums text-muted" data-step-label>{{ foundOne ? t('course.allSet') : t('course.stepOf', { step: step + 1, total: entry.lesson.steps.length }) }}</span><span class="flex items-center gap-1.5" aria-hidden="true" data-step-bars><span v-for="(s, i) in entry.lesson.steps" :key="i" class="h-1 w-7 rounded-full sm:w-10" :class="foundOne || i === step ? 'bg-accent' : i < step ? 'bg-accent/50' : 'bg-line'"></span></span></template>
                        <p v-else-if="done" class="flex items-center gap-1.5 text-[13px] text-cream" data-header-done><Icon name="check" :size="14" class="text-good" />{{ t('course.lessonComplete', { n: 1 }) }}</p>
                    </div>
                    <p v-else class="truncate text-xs text-muted" translate="no">{{ localized(entry.unit.title) }}</p>
                    <p v-if="!lessonOne" class="line-clamp-2 text-[17px] font-semibold leading-snug text-cream" translate="no">{{ needsAccount ? t('courses.wall.saveProgress') : localized(entry.lesson.title) }}</p>
                </div>
                <!-- The step, once (80.png: no second label over the heading): its count and the bars. -->
                <!-- Lesson 1's finder: Skip for now up here, out of the way (the no-sound one, longer, stays at the foot). -->
                <button v-if="lessonOne && entry && lessonOneSkip" type="button" class="link-quiet min-h-11 shrink-0 px-1 text-sm" data-home-skip @click="skipHome">{{ t('course.home.skip') }}</button>
                <span v-else-if="lessonOne && entry" class="size-11 shrink-0" aria-hidden="true"></span>
                <div v-if="entry && !lessonOne && !done && needsAccount === false && !flipRestAt && !capRest && !(entry.boss && (!bossStarted || effect('boss')))" class="flex shrink-0 items-center gap-2">
                    <span class="text-xs tabular-nums text-muted">{{ t('course.stepCount', { step: step + 1, total: entry.lesson.steps.length }) }}<span v-if="slower" data-slower> · {{ t('course.slower') }}</span><span class="sr-only"> · {{ t(STEP_KIND[current.kind] ?? STEP_KIND.play) }}</span></span>
                    <span class="flex w-14 gap-1 sm:w-24" aria-hidden="true" data-step-bars><span v-for="(s, i) in entry.lesson.steps" :key="i" class="h-1.5 flex-1 rounded-full" :class="i <= step ? 'bg-accent' : 'bg-line'"></span></span>
                </div>
                <!-- On the wall, the lesson before it finished (Hillel's wall design, 2026-12-14): only where it's true. -->
                <p v-else-if="entry && needsAccount && doneBefore" class="flex shrink-0 items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-strong" data-wall-done><Icon name="check" :size="14" />{{ t('courses.wall.lessonDoneShort', { n: doneBefore }) }}</p>
            </div></header>
            <!-- A song course opened from a lesson's song piece (js/song-offer.js): the way back to the course, at the top, until they go back or finish. -->
            <div v-if="detourHere" class="border-b border-line px-4 py-2" data-detour-back><button type="button" class="link tap-44 text-sm" @click="backToCourse">{{ t('songCourse.offer.back') }}</button></div>
            <!-- A lesson's end sits in the middle of a desktop's height, not at the top over an empty half (Hillel: "too much bottom space"). -->
            <div class="mx-auto flex w-full flex-col gap-6 px-4 pb-[max(4rem,calc(env(safe-area-inset-bottom)+2rem))] pt-8 min-[900px]:px-10" :class="needsAccount ? 'max-w-[1100px] md:pt-16' : flipRestAt || capRest ? 'max-w-xl flex-1 justify-center' : entry?.boss && (!bossStarted || done) ? 'max-w-xl md:flex-1 md:justify-center md:pb-16' : split || foundOne ? 'max-w-[1200px] md:pt-16' : turns && !done ? 'max-w-[67.5rem] flex-1 !pb-0 max-[899px]:!pt-6 [@media(max-height:45rem)]:!pt-4' : completeEnd || (done && (songPart || (noteDone && songSung.length))) ? 'max-w-[67.5rem] md:flex-1 md:justify-center md:pb-16' : done && !done.unheard && !noteDone ? 'max-w-5xl md:flex-1 md:justify-center md:pb-16' : done && noteDone ? (lessonOne ? 'max-w-5xl' : 'max-w-3xl') : takeResult && !done ? 'max-w-4xl' : 'max-w-xl'">
                <p v-if="detourLine && !done" class="text-sm font-semibold text-cream" role="status" data-detour-line>{{ t('songCourse.offer.already') }}</p>
                <LoadingBlock v-if="loadingBlock" :failed="learning.failed" @retry="retryLoad" />
                <p v-else-if="!entry" class="text-cream">{{ t('course.noLesson') }} <a href="/" class="link" @click.prevent="navigate('/')">{{ t('course.backToCourse') }}</a></p>
                <!-- Signed out past lesson 1 of a course (Hillel, 2026-11-06): a free account, never a price. -->
                <!-- The account still being checked where a guest would meet the wall: the lesson's own wait, never a flash of the wall. -->
                <p v-else-if="needsAccount === null || (needsAccount && !mySongRead)" class="text-muted" role="status" data-account-checking>{{ t('course.loading') }}</p>
                <CourseWall v-else-if="needsAccount" place="lesson" :your-song="wallSong" :course="entry.course" :lesson-id="entry.lesson.id" :home="courseHome" :level="1" />
                <p v-else-if="!open" class="text-cream">{{ entry.boss ? sk('boss.lockedSerious', 'boss.locked') : sk('course.lockedSerious', 'course.locked') }} <a href="/" class="link" @click.prevent="navigate('/')">{{ t('course.backToCourse') }}</a></p>
                <!-- A unit's boss round (docs/boss-round-plan.md): its intro before the first step, and its own end. -->
                <BossIntro v-else-if="entry.boss && !bossStarted && !done" ref="bossIntro" :unit="entry.unitIndex + 1" :unit-title="localized(entry.unit.title)" :title="localized(entry.lesson.title)" :best="bossResult(learning.progress, entry.unit.id)?.best ?? null" :beaten="bossBeaten(learning.progress, entry.unit.id)" :ready="!!bossNotes" @start="bossStart" @later="goBack('/learn')" />
                <BossEnd v-else-if="done && done.boss" ref="bossEnd" :done="done" :title="localized(entry.lesson.title)" @again="bossAgain" @back="goBack('/learn')" />
                <!-- A course's daily cap (js/daily-cap.js, First steps to belting): checked as one of its lessons opens, never mid-lesson. -->
                <section v-else-if="capRest" class="card flex w-full flex-col items-center gap-5 p-6 text-center md:p-8" data-ui="cap-rest" data-cap-rest>
                    <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('course.dailyCap.title') }}</h1>
                    <p class="max-w-prose text-muted">{{ t('course.dailyCap.line') }}</p>
                    <button type="button" class="btn-primary" @click="goBack(courseHome)">{{ t('course.backToCourse') }}</button>
                </section>
                <!-- Yodeling's five-minute flip cap (js/flip-rest.js): checked as a flip lesson opens, never mid-lesson. -->
                <section v-else-if="flipRestAt" class="card flex w-full flex-col items-center gap-5 p-6 text-center md:p-8" data-flip-rest>
                    <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('course.flipRest.title') }}</h1>
                    <p class="max-w-prose text-muted">{{ t('course.flipRest.line', { time: flipRestTime }) }}</p>
                    <button type="button" class="btn-primary" @click="goBack(courseHome)">{{ t('course.backToCourse') }}</button>
                </section>

                <!-- The end screen: couldn't hear (nothing earned, nothing lost) -->
                <section v-else-if="done && done.unheard" class="flex flex-col items-center gap-5 text-center" aria-labelledby="done-title">
                    <h1 id="done-title" ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ done.skipped ? t('course.done.skippedTitle') : sk('course.done.unheardTitle', 'game.done.continue') }}</h1>
                    <p class="max-w-prose text-muted">{{ done.skipped ? sk('course.done.skippedSerious', 'course.done.skipped') : sk('course.done.unheardSerious', 'course.done.unheard') }}</p>
                    <!-- Our host on it, when it's recorded: a tap, never by itself, as they've just been told it didn't work. -->
                    <VoiceClips v-if="!done.skipped && !voicesHeld" class="text-start" :slots="[UNHEARD]" tap @gone="$refs.heading?.focus({ preventScroll: true })" />
                    <div class="flex flex-wrap justify-center gap-3">
                        <button type="button" class="btn-primary" @click="replay">{{ t('course.tryAgain') }}</button>
                        <button type="button" class="btn-secondary" @click="continueOn">{{ next ? t('course.next') : t('course.backToCourse') }}</button>
                    </div>
                </section>
                <!-- Your comfortable note (ux-spec 5.8, 48.png): the note, big, with the keyboard round it -->
                <!-- Day 1 of your first song (docs/first-song-plan.md): their part of it, in place of the note's own end. -->
                <component :is="firstSong.SongEnd" v-else-if="done && noteDone && songSung.length" ref="end" :sung="songSung" just="held" :song="SONG_TITLE" :place="{ place: done.place, total: done.total }" :note="learning.progress.home" :range="easyRange(learning.progress.home, learning.progress.range)" :guest="!account.me" :next="songNext" :email="songEmail" :playing="songPlaying" :stars="done.stars" :fresh="done.fresh" longer @keep="continueOn" @next="continueOn" @back="continueOn" @sing="singPart" @again="singHeld" @hear="hearSong" @email="emailMe">
                    <!-- Our host on what they've just done, when it's recorded (docs/human-voice-plan.md). -->
                    <VoiceClips v-if="!voicesHeld && voiceFits(HARMONY, songSung)" :slots="[HARMONY]" @play="stopSong" @gone="$refs.end?.focus()" />
                    <template #note>
                        <p v-if="friendNote" class="text-cream" translate="no" data-friend-compare>{{ t('course.friendNote.both', { theirs: friendNote, yours: midiName(Math.round(learning.progress.home)) }) }}</p>
                        <div v-if="askHeard" class="space-y-3 border-t border-line pt-5">
                            <p class="text-sm text-muted">{{ t('results.heard') }}</p>
                            <div class="flex flex-wrap gap-2">
                                <button v-for="(label, value) in HEARD" :key="value" type="button" class="chip tap-44 hover:text-cream" @click="saveHeard(value)">{{ t(label) }}</button>
                                <button type="button" class="chip tap-44 text-muted hover:text-cream" @click="askHeard = false">{{ t('course.heard.skip') }}</button>
                            </div>
                        </div>
                        <ShareResult :label="t('results.share.note')" :note="noteShare" :entry="entry" :lesson-title="localized(entry.lesson.title)" :unit-title="localized(entry.unit.title)" :color="color" />
                    </template>
                </component>
                <section v-else-if="done && noteDone" class="flex flex-col items-center gap-6" aria-labelledby="done-title">
                    <h1 id="done-title" ref="heading" tabindex="-1" class="sr-only">{{ t(done.word) }}</h1>
                    <NoteResult ref="noteResult" :wide="lessonOne" :home="learning.progress.home" :range="easyRange(learning.progress.home, learning.progress.range)" :line="noteLine(learning.progress.home, voiceType(learning.progress.range))" :stars="done.stars" :xp="done.xp" :fresh="done.fresh">
                        <!-- Your note in a chord, live (Hillel, 2026-11-23: lesson 1 must deliver "I just sang harmony"), straight under
                             the note, in view: they hold it and two guide voices fade in around it. Where the mic can't open, the end
                             of the note they held, played back. -->
                        <!-- song1's arm b (docs/coming-back-plan.md, decision 4): the first line of Michael, Row round their note instead. -->
                        <!-- Your first song, when the note they held couldn't make their part (js/held-note.js): they sing it all the way through instead. -->
                        <!-- Last in the slot, our host on the note they've just found (the voice UX review, item 9), lined up under the
                             chord: by itself once the chord has played (held till then), and the chord gives way while she speaks. -->
                        <template #after-line><div v-if="songAsk" class="flex w-full max-w-md flex-col items-center gap-4 text-center" data-song-ask><p class="text-cream">{{ t('yourSong.first.yours') }}</p><component :is="firstSong.SongBars" :sung="[]" :song="SONG_TITLE" soon="" /><button type="button" class="btn-secondary" data-song-ask-sing @click="singHeld">{{ t('yourSong.sing.held') }}</button></div><SongMoment v-else-if="chordMoment && song1b" :note="learning.progress.home" :color="color" :clip="noteClip" /><LiveChord v-else-if="chordMoment" :note="learning.progress.home" :color="color" :clip="noteClip" :quiet="lineAt" @played="chordPlayed = true" /><VoiceClips v-if="lessonOne && !voicesHeld" :key="'end' + id" :slots="[LESSON_ONE_END]" :hold="chordMoment && !song1b && !chordPlayed" slim data-lesson-end-line @play="lineAt++" /></template>
                        <!-- What waits, named (docs/retention-plan.md, idea 2), as the course wall says it: lesson 1's end is where a first
                             session often ends. Design 2: Up next and its minutes, the lesson, and why it matters for harmony (first week, change 1). -->
                        <template v-if="next && nextUpParts(next.id)" #side>
                            <div class="flex flex-col gap-1" data-end-up-next>
                                <p class="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{{ t('course.upNext', { minutes: nextUpParts(next.id).minutes }) }}</p>
                                <p class="text-lg font-semibold text-cream" translate="no" data-end-next-line>{{ t('course.upNextTitle', { number: nextUpParts(next.id).number, title: nextUpParts(next.id).title }) }}</p>
                                <p v-if="nextUpWhy(next.id)" class="text-sm text-muted" translate="no" data-end-next-why>{{ nextUpWhy(next.id) }}</p>
                            </div>
                        </template>
                    </NoteResult>
                    <!-- Their note beside the friend's who sent the card (docs/improvement-log.md, row 4). -->
                    <p v-if="friendNote && learning.progress.home !== null" class="text-center text-cream" translate="no" data-friend-compare>{{ t('course.friendNote.both', { theirs: friendNote, yours: midiName(Math.round(learning.progress.home)) }) }}</p>
                    <div v-if="askHeard" class="w-full space-y-3 border-t border-line pt-5 text-center">
                        <p class="text-sm text-muted">{{ t('results.heard') }}</p>
                        <div class="flex flex-wrap justify-center gap-2">
                            <button v-for="(label, value) in HEARD" :key="value" type="button" class="chip tap-44 hover:text-cream" @click="saveHeard(value)">{{ t(label) }}</button>
                            <button type="button" class="chip tap-44 text-muted hover:text-cream" @click="askHeard = false">{{ t('course.heard.skip') }}</button>
                        </div>
                    </div>
                    <!-- One primary way on (onboarding review 2, 7): Next lesson, held at the foot of the screen (Hillel's lesson 1
                         design, 2026-12-14); sharing and singing again are quieter, in the page. -->
                    <div class="flex flex-wrap justify-center gap-3">
                        <!-- Your note, to share (onboarding step 6): the most shareable fact of the first session. -->
                        <ShareResult :label="t('results.share.note')" :note="noteShare" :entry="entry" :lesson-title="localized(entry.lesson.title)" :unit-title="localized(entry.unit.title)" :color="color" />
                        <button type="button" class="btn-ghost" @click="replay">{{ done.stars < 3 && game() ? t('results.playAgainStars') : t('course.singNoteAgain') }}</button>
                    </div>
                    <div class="sticky bottom-0 z-10 -mx-4 w-[calc(100%+2rem)] bg-ink/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur" data-end-sticky>
                        <button type="button" class="btn-primary h-14 w-full justify-center text-[17px]" @click="continueOn">{{ next ? t('course.next') : t('course.backToCourse') }}</button>
                    </div>
                </section>
                <!-- Lesson complete (ux-spec 5.8, 50.png and 51.png) -->
                <!-- An unscored lesson's end (the cool-down): its own line and one way on, no stars. -->
                <!-- A part of Your first song: what's theirs now, to hear, and what's next. -->
                <component :is="songPart.End" v-else-if="done && songPart" :just="songJust" :kept="songPart.keeping" />
                <section v-else-if="done && done.unscored" class="flex flex-col items-center gap-6 py-10 text-center" data-unscored-end>
                    <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ localized(entry.lesson.endLine) || t('course.cooldown.end') }}</h1>
                    <button type="button" class="btn-primary" data-unscored-done @click="goBack(courseHome)">{{ t('common.done') }}</button>
                </section>
                <template v-else-if="done">
                    <!-- Hillel's lesson complete (2026-12-07), or the end before it where js/results.js newEnd says; the same props and slots. -->
                    <component :is="completeEnd ? 'LessonComplete' : 'LessonEnd'" ref="end" :done="done" :end="completeEnd" :path="path" :next="upNext" :course="nextCourse" :ask-heard="askHeard" @back="backToMap" @next="continueOn" @course="navigate('/learn/c/' + nextCourse.entry.id)" @replay="replay" @heard="saveHeard" @skip-heard="askHeard = false">
                        <!-- A way back (docs/coming-back-plan.md, Now 1): lesson 1's end says what tomorrow holds, with its calendar link. -->
                        <template v-if="tomorrowId" #tomorrow><TomorrowCalendar place="l1" :lesson-id="tomorrowId" line center /></template>
                        <template v-if="unitShare" #share><ShareResult :icon="completeEnd ? 'share' : 'arrow'" :label="t('results.share.button')" :milestone="unitMoment" :entry="entry" :course-slug="shareSlug" :color="color" /></template>
                        <!-- Hillel's lesson complete has Share beside Back to the course, whichever moment it shares. -->
                        <template v-else-if="completeEnd && resultShare" #share><div class="contents" data-end-share><ShareResult v-bind="shareBind" icon="share" :label="game() ? t('boards.challenge.button') : t('results.share.button')" /></div></template>
                        <!-- The unit's song (retention row 8, unit-song.js): one quiet card under the main button, its part opened
                             straight in Sing along with the other voices singing. Game mode's words in game mode. -->
                        <template v-if="unitSong" #song>
                            <div class="space-y-2 rounded-2xl border border-line p-4 text-start" data-unit-song :data-place="unitSong.place">
                                <p class="font-semibold text-cream" translate="no">{{ unitSongLine('title') }}</p>
                                <p class="text-sm text-muted" translate="no">{{ unitSongLine('text') }}</p>
                                <button type="button" class="btn-secondary w-full" :disabled="unitSongOpening" data-unit-song-open @click="openUnitSong">{{ t('course.unitSong.sing') }}</button>
                            </div>
                        </template>
                        <!-- Your first song's next part, at the end of a lesson of unit 1 (docs/first-song-plan.md): where a lesson ends, the part. -->
                        <template v-else-if="partNext" #song>
                            <div class="space-y-3 rounded-2xl border border-line p-4 text-start" data-part-next>
                                <p class="text-sm text-cream"><b translate="no">{{ SONG_TITLE }}</b>: {{ t('yourSong.card.count', { count: mySong.sung.length, total: mySong.sung.length + mySong.left }) }}</p>
                                <button type="button" class="btn-secondary w-full" :data-part-next-sing="partNext" @click="singPart(partNext)">{{ t(SING_PART[partNext]) }}</button>
                            </div>
                        </template>
                        <!-- The song piece sung well (js/song-offer.js, Brief I2): one quiet line under Next, never instead of it, the
                             whole song a line at a time in its song course; a guest's is the account ask in the song's words. -->
                        <template v-else-if="songOffer" #song>
                            <div class="space-y-2 rounded-2xl border border-line p-4 text-start" data-song-offer :data-guest="songOffer.guest ? '' : null">
                                <p class="font-semibold text-cream">{{ songOfferLine('title') }}</p>
                                <p class="text-sm text-muted">{{ songOfferLine('text') }}</p>
                                <button type="button" class="btn-secondary w-full" :disabled="songOfferOpening" data-song-offer-open @click="openSongOffer">{{ songOfferLine('button') }}</button>
                                <button v-if="songOffer.guest" type="button" class="link-quiet tap-44 text-sm" data-song-offer-not @click="songOfferNotNow">{{ t('common.notNow') }}</button>
                            </div>
                        </template>
                        <!-- One song for the week (retention item 4): its next phrase, one quiet line under Next, inside the offers'
                             budget; once every phrase is in, the whole song with the others. -->
                        <template v-else-if="weekSongLine" #song>
                            <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4 text-start" data-week-song-end>
                                <p class="min-w-0 flex-1 text-sm text-cream" translate="no">{{ weekSongLine.whole ? t('home.weekSong.lessonEndWhole') : effect('title') ? t('game.home.weekSongBonus', { n: weekSongLine.phrase + 1, title: weekSongLine.title }) : t('home.weekSong.lessonEnd', { n: weekSongLine.phrase + 1, title: weekSongLine.title }) }}</p>
                                <button type="button" class="btn-secondary btn-sm" :disabled="weekSongOpening" data-week-song-sing @click="singWeekSong">{{ weekSongLine.whole ? t('rehearse.singThrough') : t('home.weekSong.singPhrase', { n: weekSongLine.phrase + 1 }) }}</button>
                            </div>
                        </template>
                    </component>
                    <!-- The unit's boss, just opened by this challenge (past week one, not tried yet): one quiet line, never a pop-up. -->
                    <div v-if="bossUnlocked" class="mx-auto mt-4 flex max-w-prose flex-wrap items-center justify-center gap-3 text-center" data-boss-unlocked>
                        <p class="text-sm text-cream" translate="no">{{ effect('boss') ? t('boss.unlocked.game', { title: localized(entry.unit.boss.title) }) : t('boss.unlocked.review', { title: localized(entry.unit.boss.title) }) }}</p>
                        <button type="button" class="btn-secondary btn-sm" @click="navigate('/learn/' + entry.unit.boss.id)">{{ effect('boss') ? t('boss.takeItOn') : t('boss.review.start') }}</button>
                    </div>
                    <!-- Your chord again (docs/first-week-plan.md, change 2): days 2 to 7, the day's first lesson end, once a day,
                         under the way on (never instead of Next lesson). -->
                    <!-- Plus's course_end (docs/plus-sales-plan.md, section 6; the coordinator, 2026-11-28): a song course's last
                         lesson's end, its one secondary in Share's place that day; once a device, within the ask caps. -->
                    <PlusHighCard v-if="courseEndShown" class="mx-auto mt-6 max-w-md" surface="course_end" :song="localized(entry.course.title)" :next="courseHome" @close="courseEndShown = false" />
                    <ChordAgain v-if="chordAgainShown" class="mx-auto mt-6" :note="learning.progress.home" :screen="endScreen" @skip="skipChordAgain" />
                    <!-- One measured skill and one next exercise (the consultant's UX review, item 6), in both skins. -->
                    <SkillLine class="mx-auto mt-6 w-full max-w-prose" />
                    <!-- Voice care (docs/voice-care-plan.md): one quiet line after a long day's singing, the cool-down a tap away. -->
                    <VoiceCareLine class="mx-auto mt-4 max-w-prose text-center" />
                    <!-- Keep the finale (js/keep-song.js): a finale that opts in, kept as a song in Sing. -->
                    <KeepSong v-if="entry.lesson.keepSong" class="mt-6" :lesson="entry.lesson" :kept="kept" :base="stepBase" />
                    <!-- The first session's wrap (onboarding step 5): what it gave, your week, one way to keep it. -->
                    <SessionWrap v-if="wrap" :lessons="wrap.lessons" :stars="wrap.stars" :quiet="!!completeEnd" />
                    <!-- A guest's free lesson of a Plus course (Hillel let guests try one, 2026-10-30): kept here, and in an account once made. -->
                    <section v-if="guestSave" class="w-full space-y-3 rounded-3xl border border-edge bg-panel p-5 text-start" aria-labelledby="guest-save-title" data-guest-save>
                        <h2 id="guest-save-title" class="font-semibold text-cream">{{ t('courses.guest.title') }}</h2>
                        <p class="text-sm text-muted">{{ t('courses.guest.body', { course: localized(entry.course.title) }) }}</p>
                        <a :href="guestSignUp" class="btn-sm" :class="completeEnd ? 'btn-secondary' : 'btn-primary'" data-guest-signup @click.prevent="askYes('acct_course'); navigate(guestSignUp)">{{ t('wrap.makeAccount') }}</a>
                    </section>
                    <!-- The free course's first unit done (onboarding step 6): your voice card, to keep and share. -->
                    <VoiceCard v-if="voiceCardShown" :entry="entry" :lesson-title="localized(entry.lesson.title)" :unit-title="localized(entry.unit.title)" :color="color" />
                    <!-- The lesson's fact card (docs/courses-ideas.md, idea 1): below the stars and the wraps, in both skins. -->
                    <FactCard v-if="entry.lesson?.fact" :fact="entry.lesson.fact" />
                    <!-- Share where the celebration is (onboarding step 4): on two or three stars, with the take that earned them. -->
                    <!-- Not beside the session wrap (one keep-it ask beside the goal): it comes back on the next lesson's end. -->
                    <!-- At most one Share a session (js/share-moment.js; docs/design-rules.md, Sharing in lessons): the first earned moment shows it. -->
                    <div v-if="!completeEnd && resultShare" class="flex justify-center" data-end-share>
                        <ShareResult v-bind="shareBind" :label="game() ? t('boards.challenge.button') : t('results.share.result')" />
                    </div>
                    <p v-if="done.tip && TIP_WORDS[done.tip]" class="max-w-prose text-sm text-cream">{{ t('course.done.tip') }} {{ t(TIP_WORDS[done.tip]) }}</p>
                </template>

                <!-- Too low? Move it up, on the first song's second day: their first note once more, in place of the step. -->
                <component :is="songPart.Move" v-else-if="songMoving" :home="songPart.home" :color="color" @moved="songMoved" @cancel="songMoved" />

                <!-- A step -->
                <!-- A Learn step: its takeaway and steps on the left, its picture on the right (above, smaller, on a phone). -->
                <section v-else :aria-label="t(STEP_KIND[current.kind] ?? STEP_KIND.play)" :class="split ? 'grid gap-8 md:grid-cols-2 md:items-center md:gap-14' : turns ? 'flex flex-1 flex-col' : ''">
                    <!-- In an app's own browser, before anything else: the mic likely won't work here. -->
                    <InAppCard v-if="askMic && inApp" :app="inApp" class="md:col-span-2" />
                    <div v-if="split && noteCard" class="md:order-2"><div class="rounded-3xl bg-panel px-5 py-6 md:px-8 md:py-10" data-note-card-picture-panel><p class="mb-6 hidden text-xs font-semibold uppercase tracking-[0.12em] text-muted md:block">{{ t('course.noteCard.see') }}</p><svg viewBox="0 0 300 190" class="mx-auto h-36 w-full max-w-sm md:h-44" aria-hidden="true" data-note-card-picture><g class="text-line" fill="none" stroke="currentColor" stroke-width="1.5"><path v-for="i in 5" :key="i" :d="'M0 ' + (30 + (i - 1) * 30) + ' H300'" /></g><g class="text-line" fill="currentColor"><circle cx="38" cy="33" r="6" /><circle cx="256" cy="13" r="6" /><circle cx="202" cy="98" r="6" /><circle cx="92" cy="155" r="6" /><circle cx="147" cy="178" r="6" /></g><rect x="114" y="42" width="64" height="64" rx="22" fill="var(--color-accent)" opacity="0.18" /><rect x="120" y="48" width="52" height="52" rx="18" fill="none" stroke="var(--color-accent)" stroke-opacity="0.55" stroke-width="3" /><circle cx="146" cy="74" r="15" fill="var(--color-accent)" /><rect x="170" y="28" width="54" height="24" rx="12" fill="var(--color-cream)" /><text x="197" y="45" text-anchor="middle" fill="var(--color-ink)" font-size="13" font-weight="700">{{ t('course.noteCard.yours') }}</text></svg><!-- An example: nobody has sung yet, so the lit key has no name. --><div class="mx-auto mt-8 hidden w-full max-w-sm md:block" data-note-card-keys><KeyStrip :note="57" /></div><p class="mt-6 hidden text-[15px] leading-normal text-muted md:block" data-note-card-see>{{ t('course.noteCard.seeLine') }}</p></div></div>
                    <div v-else-if="split" class="md:order-2 md:pb-8"><component :is="songPart.Bars" v-if="current.visual === 'parts' && songPart" :sung="songPart.sung ?? []" :song="SONG_TITLE" soon="next" class="mx-auto max-w-[22rem]" data-step-parts /><LearnVisual v-else :key="'v' + step" :type="current.visual" class="max-w-[12rem] md:max-w-[22rem]" /></div>
                    <div class="flex flex-col gap-5" :class="turns ? 'flex-1' : ''">
                    <BossBar v-if="entry.boss && effect('boss')" :total="bossTotal" :scored="bossScored" :live="result ? 0 : bossLive" :round="bossRound" :rounds="bossRounds" :said="bossSaid" />
                    <p v-if="step === 0 && entry.lesson.findsHome && chordMoment && !hearFirst && !noteCard" class="-mb-2 text-[15px] font-medium text-cream/85" data-chord-promise>{{ song1b || songDay ? t('chordMoment.song.promise') : t('chordMoment.promise') }}</p>
                    <!-- No eyebrow here: the header already names the unit, the lesson and the step (the no-repetition rule). -->
                    <!-- mic2's arm b (docs/improvement-log.md row 11): hear it first, one tip, and the mic ask below; no reading screen. -->
                    <template v-if="hearFirst">
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none" data-step-line>{{ t('mic2.title') }}</h1>
                        <HearFirst :color="color" :hello="helloVoices" @heard="countOnce('l1_hear')" />
                        <p class="text-cream" data-mic2-tip>{{ t('mic2.tip') }}</p>
                        <button v-if="!cantSing" type="button" class="link inline-flex min-h-11 items-center self-start" data-cant-sing-open @click="openCantSing">{{ t('mic2.cantSing') }}</button>
                    </template>
                    <template v-else-if="turns">
                        <h1 ref="heading" tabindex="-1" class="font-extrabold leading-[1.1] tracking-[-0.02em] text-cream outline-none [text-wrap:balance] min-[900px]:text-[40px]" :class="stepWords.title.length > 30 ? 'text-2xl' : 'text-[30px] [@media(max-height:45rem)]:text-[26px]'" data-step-line :data-turn-title="stepWords.title.length > 30 ? 'long' : ''" translate="no">{{ stepWords.title }}</h1>
                        <p v-if="stepWords.line" class="-mt-3 text-base leading-[1.45] text-muted [text-wrap:pretty] min-[900px]:text-lg" data-turn-line translate="no">{{ stepWords.line }}</p>
                    </template>
                    <template v-else-if="noteCard">
                        <p class="-mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-accent-strong" translate="no" data-note-card-eyebrow>{{ localized(entry.unit.title) }}</p>
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none [text-wrap:balance]" data-step-line translate="no">{{ localized(current.headline ?? current.text) }}</h1>
                        <p class="-mt-2 text-[17px] leading-normal text-muted [text-wrap:pretty]" data-note-card-line><span v-if="chordMoment" data-chord-promise>{{ (song1b || songDay ? t('chordMoment.song.promise') : t('chordMoment.promise')) + ' ' }}</span><span v-if="current.headline && current.text" translate="no">{{ localized(current.text) }}</span></p>
                    </template>
                    <!-- Lesson 1's note found: its words sit beside the note's panel, with the step's capture (below). -->
                    <template v-else-if="foundOne"></template>
                    <h1 v-else-if="!songLine" ref="heading" tabindex="-1" class="leading-snug text-cream outline-none" data-step-line :class="finderOne ? 'text-center text-[28px] font-extrabold leading-tight tracking-[-0.02em] [text-wrap:balance] sm:text-4xl' : current.headline ? 't-title' : 'text-2xl font-semibold'" translate="no">{{ localized(current.headline ?? current.text) }}</h1>
                    <p v-if="finderOne && !songLine" class="-mt-3 text-center text-[17px] text-muted" data-finder-sub>{{ t('capture.calmSub') }}</p>
                    <!-- A step's own title over its line (sing2's Find the note; any sung step's, outside turns): the line under it, never lost. -->
                    <p v-if="!turns && !songLine && current.kind !== 'learn' && current.headline && current.text" class="-mt-2 text-base leading-[1.45] text-muted [text-wrap:pretty]" data-step-sub translate="no">{{ localized(current.text) }}</p>
                    <!-- A person's voice here, when one's recorded (docs/human-voice-plan.md): an extra, so without it the step is as it was. -->
                    <VoiceClips v-if="stepVoices.length" :key="'vc' + id + step" :slots="stepVoices" :hold="!!titleCard" @gone="$refs.heading?.focus({ preventScroll: true })" />
                    <!-- The steps in one list card (design 2): the number, the step, and its detail at the end where there's room. -->
                    <ol v-if="current.steps?.length && noteCard" class="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel" data-step-points>
                        <li v-for="(item, i) in current.steps" :key="i" class="flex items-center gap-3 px-4 py-3">
                            <span class="grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-[13px] font-bold tabular-nums text-accent-strong" aria-hidden="true">{{ i + 1 }}</span>
                            <span class="min-w-0 flex-1 text-[15px] font-semibold leading-tight text-cream" translate="no">{{ localized(item.title) }}</span>
                            <span v-if="item.detail" class="hidden shrink-0 text-end text-[13px] text-muted min-[480px]:block" translate="no">{{ localized(item.detail) }}</span>
                        </li>
                    </ol>
                    <!-- Her hello, which only Hear it first played: a slim play row under the steps, waiting for a press (the mic ask stays the one primary). -->
                    <VoiceClips v-if="noteCard && helloVoices.length" :key="'hello' + id" :slots="helloVoices" :hold="!!titleCard" slim data-note-card-hello />
                    <ol v-else-if="current.steps?.length && !hearFirst" class="card divide-y divide-line overflow-hidden" data-step-points>
                        <li v-for="(item, i) in current.steps" :key="i" class="flex items-center gap-4 px-5 py-3.5">
                            <span class="w-5 shrink-0 text-center text-lg font-semibold tabular-nums text-muted" aria-hidden="true">{{ i + 1 }}</span>
                            <span class="min-w-0"><span class="block font-semibold text-cream" translate="no">{{ localized(item.title) }}</span><span class="block text-sm text-muted" translate="no">{{ localized(item.detail) }}</span></span>
                        </li>
                    </ol>
                    <p v-if="songCanMove" class="flex flex-wrap items-center gap-x-2 text-sm text-muted" data-song-low>{{ t('yourSong.move.ask') }} <button type="button" class="link inline-flex min-h-11 items-center" data-song-move-up @click="songMoving = true">{{ t('yourSong.move.go') }}</button></p>
                    <!-- A lesson that needs headphones says so quietly on its first card, before the mic asks. -->
                    <p v-if="needsHeadphones && step === 0 && !done" class="flex items-center gap-2 text-sm text-muted" data-best-headphones><Icon name="headphones" :size="16" class="shrink-0" />{{ t('course.bestWithHeadphones') }}</p>
                    <!-- Your part (course-parts.js), on a course with parts: its lesson 1's first card, beside the course page's. -->
                    <CoursePart v-if="partPickHere" :course="entry.course" class="pt-2" />
                    <p v-if="needsFlip" class="rounded-2xl border border-line p-3 text-sm text-muted" role="status" data-needs-flip>{{ t('courses.flipFirst') }}</p>
                    <p v-if="needsWhistle" class="rounded-2xl border border-line p-3 text-sm text-muted" role="status" data-needs-whistle>{{ t('courses.whistleFirst') }}</p>
                    <div v-if="!turns && learning.progress.home === null && !entry.lesson.findsHome && !song && !songPart?.sung && (current.kind === 'try' || current.kind === 'play')" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-3 text-sm text-muted"><span>{{ t('course.home.reminder') }}</span><button type="button" class="btn-ghost btn-sm" @click="navigate('/learn/' + homeLesson)">{{ t('course.home.reminderLink') }}</button></div>

                    <!-- A song course's step (js/song-course.js): its notes come with the song, so it waits for them. -->
                    <p v-if="song && !songStep" class="text-muted" role="status" data-song-step>{{ songError || t('course.loading') }}</p>
                    <Exercise v-else-if="current.kind === 'learn' && current.listen" :key="'l' + step" :exercise="stepListen" :base="stepBase" :under-takes="underTakes" mode="listen" :color="color" :music-key="musicKey" :can-lower="canLower" :can-higher="canHigher" :higher-shown="higherShown" @lower="moveKey(-1)" @higher="moveKey(1)" @done="ran = true" />
                    <Exercise v-else-if="current.kind === 'try'" :key="'t' + step" :exercise="stepExercise" :base="stepBase" mode="try" :strictness="strictness" :color="color" :music-key="musicKey" :can-lower="canLower" :can-higher="canHigher" :higher-shown="higherShown" @lower="moveKey(-1)" @higher="moveKey(1)" @done="ran = true" @practised="practised" />
                    <template v-else-if="current.kind === 'play'">
                        <Exercise v-show="!takeResult || guiding || turns" ref="exercise" :key="'p' + step" :turns="turns" :no-more="takesUsed" :earns-bonus="!entry.boss && courseRules.combo" :exercise="stepExercise" :base="stepBase" :under-takes="underTakes" :headphones-for="needsHeadphones ? entry.lesson.id : ''" :personal="personal" mode="play" :strictness="strictness" :color="color" :music-key="typicalNote ? null : musicKey" :can-lower="canLower" :can-higher="canHigher" :higher-shown="higherShown" @lower="moveKey(-1)" @higher="moveKey(1)" @done="scored" @practised="practised" @lit="bossLive = $event" @stage="turnNow = $event">
                            <!-- Where its notes start from, until theirs is found: one row under the lane (8a). -->
                            <template #under><button v-if="typicalNote" type="button" class="flex min-h-11 w-full items-center justify-between gap-x-3 px-1 text-start text-sm text-subtle" data-turn-home @click="navigate('/learn/' + homeLesson)"><span>{{ t('course.turns.typical') }}</span><span class="shrink-0 border-b-2 border-accent font-semibold text-cream">{{ t('course.turns.findYours') }} <span aria-hidden="true">›</span></span></button></template>
                        </Exercise>
                        <!-- The take's result (ux-spec 5.8, 49.png) -->
                        <p v-if="entry.boss && takeResult" class="text-lg font-semibold text-cream" role="status" data-boss-round>{{ t('boss.roundResult', { round: bossRound, percent: formatNumber(takeResult.percent) }) }}</p>
                        <template v-else-if="takeResult && !guiding && !(turns && ['listen', 'sing'].includes(turnNow))">
                            <TakeResult :result="takeResult" :brief="turns" :xp="takeXp" :together-first="!entry.course && entry.unitIndex === 0" />
                            <ThenAndNow v-if="current.exercise?.thenAndNow" :id="current.exercise.thenAndNow" :others="current.exercise.thenAndNowOthers ?? []" :now="result?.take ?? null" />
                            <p v-if="vibratoLine" class="text-cream" role="status">{{ vibratoLine }}</p>
                            <!-- A course's own measure, said plainly (a registered scorer's line, js/lesson-scores.js). -->
                            <p v-if="result?.line" class="text-cream" data-measured-line>{{ t(result.line.key, result.line.values ?? {}) }}</p>
                            <p v-if="result?.heardFirst" class="text-sm text-muted" data-heard-first>{{ t('course.read.heardFirst') }}</p>
                            <p v-if="result?.foldSaid" class="text-sm text-muted" data-whistle-fold>{{ t('course.whistle.folded') }}</p>
                            <p v-for="(line, i) in harmonyLines" :key="'h' + i" class="text-cream">{{ line }}</p>
                            <p v-if="measuresLine" class="text-sm text-muted">{{ measuresLine }}</p>
                            <div class="flex flex-wrap gap-3">
                                <!-- Sing it again, quiet after a take (one primary: Continue); Share waits for the lesson's end. -->
                                <button v-if="!takesUsed && !turns" type="button" class="btn-ghost" @click="playAgain">{{ !takeResult.heard && takeResult.stars < 3 && game() ? t('results.playAgainStars') : t('course.replay') }}</button>
                                <!-- After two weak takes: a take with the guide singing too, unscored (components/exercise.js). -->
                                <button v-if="result?.offerGuide && !takesUsed && !turns" type="button" class="btn-ghost" data-sing-with-guide @click="singWithGuide">{{ t('course.withGuide') }}</button>
                            </div>
                        </template>
                        <p v-else-if="result && !turns" class="text-center text-cream" role="status">{{ result.percent === null ? t('course.notHeard') : sk('course.resultSerious', 'course.result', { percent: result.percent, stars: starsOf(result) }) }}</p>
                    </template>
                    <!-- A Plus course's own step (js/lesson-steps.js: the trace lane, listen and choose, ...): it shows its own result. -->
                    <component :is="registered.component" v-else-if="registered" :key="'r' + step" :exercise="current.exercise" :base="stepBase" :strictness="strictness" :color="color" :music-key="musicKey" :can-lower="canLower" :can-higher="canHigher" :higher-shown="higherShown" :earlier="kept" :personal="personal" @lower="moveKey(-1)" @higher="moveKey(1)" @done="registeredDone" @practised="practised" />
                    <template v-else-if="current.kind === 'home'">
                        <!-- A lesson that opens on finding your note (an experiment's short lesson 1): the mic moment here first,
                             as a step before it would carry it: in an app's browser its card, else Turn on my mic and why. -->
                        <div v-if="micFirst" class="flex flex-col gap-4" data-mic-first>
                            <InAppCard v-if="inApp" :app="inApp" />
                            <button type="button" class="btn-primary btn-lg self-start" data-mic-first-go @click="micOn"><Icon v-if="!inApp" name="mic" :size="18" /> {{ inApp ? t('course.mic.carryOn') : t('course.mic.turnOn') }}</button>
                            <p class="text-xs text-muted" data-mic-why>{{ t('course.mic.why') }}</p>
                        </div>
                        <!-- Their note found, on the same breath the song comes in around it, and the lesson ends by itself. -->
                        <component :is="firstSong.SongLine" v-else-if="songLine" :line="firstSong.line" :note="songLine.note" @done="songHeard" />
                        <template v-else>
                            <p v-if="friendNote" class="text-center text-lg font-semibold text-cream" data-friend-note>{{ t('course.friendNote.ask', { note: friendNote }) }}</p>
                            <!-- Lesson 1's note found (Hillel's design 2, 2026-12-15): the words, Hear it and in a chord, and the parts on the
                                 left; the note's panel (the capture's own, found) on the right; on a phone the note first. -->
                            <div :class="foundOne ? 'grid gap-7 md:grid-cols-2 md:items-center md:gap-14' : ''" data-found-one>
                                <VoiceCapture ref="capture" mode="note" :color="color" :calm="lessonOne" :class="foundOne ? 'md:order-2' : ''" @found="foundHome" @no-sound="(now) => (noSound = now)" />
                                <div v-if="foundOne" class="flex flex-col gap-5 md:order-1">
                                    <p class="-mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-accent-strong" data-found-eyebrow>{{ t('capture.foundEyebrow') }}</p>
                                    <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none" data-step-line>{{ t('capture.foundTitle') }}</h1>
                                    <p class="-mt-2 text-[17px] leading-normal text-muted" translate="no" data-found-line>{{ t('capture.foundLine', { note: midiName(Math.round(learning.progress.home)) }) }}</p>
                                    <div class="flex flex-wrap gap-2.5">
                                        <button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge bg-panel px-5 font-semibold text-cream" translate="no" data-hear-found @click="$refs.capture?.playIt()"><Icon name="play" :size="14" class="text-accent-strong" />{{ t('capture.hear', { note: midiName(Math.round(learning.progress.home)) }) }}</button>
                                        <button v-if="noteClip" type="button" class="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge bg-panel px-5 font-semibold text-cream" :aria-pressed="foundChord ? 'true' : 'false'" data-hear-chord @click="hearFoundChord"><Icon :name="foundChord ? 'volume' : 'play'" :size="14" class="text-accent-strong" />{{ t('capture.inChord') }}</button>
                                    </div>
                                    <div class="rounded-2xl border border-line bg-panel p-4" data-suits>
                                        <p class="flex flex-wrap items-center gap-2"><span class="me-1 text-[15px] font-semibold text-cream">{{ t('capture.partsMay') }}</span><span v-for="key in partKeysFor(Math.round(learning.progress.home))" :key="key" class="rounded-full bg-accent/15 px-3 py-1 text-[13px] font-semibold text-accent-strong">{{ t(key) }}</span></p>
                                        <p class="mt-2 text-[13px] text-muted">{{ t('capture.firstGuess') }}</p>
                                    </div>
                                </div>
                            </div>
                        </template>
                        <p v-if="skippedHome" class="text-center text-muted" role="status">{{ t('course.home.skipped') }}</p>
                    </template>
                    <template v-else-if="current.kind === 'use' || current.kind === 'record'">
                        <button type="button" class="btn-primary btn-lg self-start" :disabled="checking" @click="openSong"><Icon name="mic" :size="18" /> {{ current.kind === 'record' ? t('course.recordIn') : t('course.openIn') }}</button>
                        <p v-if="fitLine" class="text-sm text-cream" data-fit-line>{{ fitLine }}</p>
                        <p v-if="current.kind === 'use'" class="text-sm text-muted" role="status">{{ used ? t('course.usedIt') : t('course.useFirst') }}</p>
                        <p v-if="current.kind === 'record' && result" class="text-cream" role="status">{{ result.noTake ? t('course.recordFirst') : result.percent === null ? t('course.notHeard') : sk('course.resultSerious', 'course.result', { percent: result.percent, stars: starsOf(result) }) }}</p>
                        <p v-if="current.kind === 'record' && result && measuresLine" class="text-sm text-muted">{{ measuresLine }}</p>
                        <button v-if="current.kind === 'record'" type="button" class="btn-ghost btn-sm self-start" :disabled="checking" @click="checkRecording">{{ checking ? t('course.checking') : t('course.checkRecording') }}</button>
                    </template>
                    <!-- A whistle moved down to compare (js/whistle.js), said once on this device. -->
                    <p v-if="registered && result?.foldSaid" class="text-sm text-muted" role="status" data-whistle-fold>{{ t('course.whistle.folded') }}</p>
                    <!-- mic2's arm b: Can't sing right now? Listen through it (the chord with the practice voice in your place), or
                         a way back later (the wall's own: the share sheet, else one calendar entry for tomorrow). -->
                    <!-- No box round it (the 2026-11-23 language: never a box inside a box, and Listen through it is its own card). -->
                    <!-- ear1's arm b (mic2's follow-up, docs/feature-ideas.md item 5): Can't sing right now? opens Train your ear, three
                         listening rounds and Sing it tonight, in place of the reading on of mic2's b. -->
                    <div v-if="ear1b && cantSing && !done" class="flex flex-col gap-3 border-t border-line pt-4" data-cant-sing>
                        <p class="t-section">{{ t('ear.title') }}</p>
                        <EarRounds :color="color" :lesson-id="entry.lesson.id" />
                    </div>
                    <div v-else-if="mic2b && cantSing && !done" class="flex flex-col gap-3 border-t border-line pt-4" data-cant-sing>
                        <p class="t-section">{{ t('mic2.later.title') }}</p>
                        <component :is="firstSong.SongLine" v-if="listening && songDay && firstSong" whole :line="firstSong.line" :note="learning.progress.home ?? 57" @done="(heard) => heard && countOnce('l1_listen_heard')" />
                        <HearFirst v-else-if="listening" filled :color="color" @heard="countOnce('l1_listen_heard')" />
                        <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                            <button v-if="!listening" type="button" class="btn-secondary min-h-11 max-sm:w-full max-sm:justify-center" data-cant-sing-listen @click="listenThrough">{{ t('mic2.later.listen') }}</button>
                            <button v-if="canShareLink" type="button" class="btn-secondary min-h-11 max-sm:w-full max-sm:justify-center" data-cant-sing-link @click="laterLink">{{ t('courses.wall.sendLink') }}</button>
                            <button v-else-if="!calendarTime" type="button" class="btn-secondary min-h-11 max-sm:w-full max-sm:justify-center" data-cant-sing-calendar @click="calendarTime = true">{{ t('courses.wall.calendar') }}</button>
                            <template v-else>
                                <button type="button" class="btn-secondary min-h-11 max-sm:w-full max-sm:justify-center" data-cant-sing-calendar-at="morning" @click="laterCalendar('morning')">{{ t('courses.wall.morning') }}</button>
                                <button type="button" class="btn-secondary min-h-11 max-sm:w-full max-sm:justify-center" data-cant-sing-calendar-at="evening" @click="laterCalendar('evening')">{{ t('courses.wall.evening') }}</button>
                            </template>
                        </div>
                    </div>
                    <p v-if="error" class="text-sm text-bad" role="alert">{{ error }}</p>

                    <!-- The foot, pinned: Back in glass, and the way on (or past) at the end. A sung step (128.png):
                         Skip, quiet, and a wide Continue that waits until it's done. -->
                    <div v-if="!songLine && !lessonOneSkip" :class="turns ? 'mt-auto flex-nowrap' : 'flex-wrap'" class="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 bg-ink/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
                        <!-- Skip only while there's something to skip: once the step is done, Back (onboarding review 2, 12). -->
                        <button v-if="sungStep && !canGoOn" type="button" class="link-quiet min-h-11 px-2" :class="turns ? 'text-base font-semibold' : 'text-sm'" data-skip @click="skip">{{ t('course.skip') }}</button>
                        <button v-else-if="!noteCard && !foundOne" type="button" class="btn-ghost" @click="step === 0 ? goBack('/') : go(step - 1)">{{ t('common.back') }}</button>
                        <!-- Finding your note, there's nothing to press until a note is held (or skipped): a hint, not a dead button. -->
                        <button v-if="current.kind === 'home' && !canGoOn && homeSkip" type="button" class="link-quiet min-h-11 text-sm" data-home-skip @click="skipHome">{{ noSound ? t('micCheck.skipSetup') : t('course.home.skip') }}</button>
                        <!-- mic2's arm b: no equal Skip while the mic is fine; a quiet Can't sing right now? in its place. -->
                        <button v-else-if="current.kind === 'home' && !canGoOn" type="button" class="link-quiet min-h-11 text-sm" :disabled="cantSing" data-cant-sing-open @click="openCantSing">{{ t('mic2.cantSing') }}</button>
                        <p v-else-if="current.kind === 'record' && !canGoOn" class="text-sm text-muted">{{ t('course.recordGoOnHint') }}</p>
                        <!-- A sung step (Hillel, as the warm-up): what's left to do beside the way on, which lights up once it's done. -->
                        <div v-else class="ms-auto flex min-w-0 items-center gap-3 max-sm:flex-1 max-sm:justify-end" :class="noteCard || foundOne ? 'w-full' : ''">
                            <span v-if="sungStep && !canGoOn && !turns" class="text-end text-sm text-muted" data-go-on-hint>{{ registered?.hint ? t(last ? registered.hint.finish : registered.hint.goOn) : last ? t('course.singToFinish') : t('course.singToGoOn') }}</span>
                            <!-- Train your ear open (the UX check, 2026-11-29): its rounds and Sing it tonight lead, so the mic's ask drops to a quiet link. -->
                            <button type="button" :class="earOpen && askMic ? 'link inline-flex min-h-11 items-center gap-1.5 text-sm' : ['btn-primary max-sm:grow', noteCard || foundOne ? 'h-14 w-full grow justify-center text-[17px]' : '', askMic && mic2b && !inApp ? 'h-14 px-7 text-[17px]' : turns ? 'min-h-14 min-w-0 grow whitespace-normal text-lg font-bold leading-tight min-[900px]:w-[340px] min-[900px]:grow-0' : '']" :disabled="!canGoOn" data-go-on :data-ui="turns ? 'turn-go-on' : null" @click="goOn"><Icon v-if="(askMic && !inApp) || noteCard" name="mic" :size="18" /> {{ askMic ? (inApp ? t('course.mic.carryOn') : t('course.mic.turnOn')) : turns && !canGoOn ? (last ? t('course.turns.toFinish') : t('course.turns.toGoOn')) : takesUsed && takeResult ? t('course.goodEnough') : last ? t('course.finish') : noteCard ? t('course.noteCard.go') : goOnWords }}</button>
                        </div>
                        <!-- Lesson 1's card: the mic is asked for next, said under the one way on; its note found: another try under Finish. -->
                        <p v-if="noteCard" class="flex basis-full items-start gap-2 text-[13px] leading-snug text-muted" data-note-card-mic><Icon name="lock" :size="14" class="mt-0.5 shrink-0" />{{ t('course.noteCard.mic') }}</p>
                        <p v-if="foundOne" class="flex basis-full justify-center"><button type="button" class="link-quiet min-h-11 font-semibold" data-try-another @click="$refs.capture?.again()">{{ t('capture.tryAnother') }}</button></p>
                        <!-- Before the mic: what comes back once you sing (the consultant's UX review, item 5c): finding your note,
                             the note itself, big, and where it sits; any other step, the notes lighting up and how close you were. -->
                        <p v-if="askMic && !inApp && !earOpen" class="order-first basis-full text-sm text-cream sm:text-end" data-mic-next>{{ current.kind === 'home' || entry.lesson.findsHome ? t('course.mic.nextNote') : t('course.mic.nextNotes') }}</p>
                        <!-- Before the browser asks for the mic: why we listen, in one line (docs/onboarding-review.md, step 2). -->
                        <p v-if="askMic && mic2b" class="flex basis-full items-start justify-center gap-2 text-cream sm:justify-end" data-mic-why><Icon name="lock" :size="18" class="mt-0.5 shrink-0 text-accent-strong" />{{ t('mic2.privacy') }}</p>
                        <p v-else-if="askMic" class="basis-full text-center text-xs text-muted sm:text-end" data-mic-why>{{ t('course.mic.why') }}</p>
                        <!-- ear1's b, where mic2's b doesn't already say it: Can't sing right now? beside the mic ask and finding your note. -->
                        <p v-if="earLink" class="flex basis-full justify-center sm:justify-end"><button type="button" class="link inline-flex min-h-11 items-center text-sm" data-cant-sing-open @click="openCantSing">{{ t('mic2.cantSing') }}</button></p>
                    </div>
                    </div>
                </section>
            </div>
        </div>`,
    computed: {
        /** Your chord again: offered on days 2 to 7 (js/chord-again.js chordAgainDue), not on lesson 1's own end, not after Not today. */
        chordAgainShown() {
            void this.chordAgainAt;
            if (this.chordAgainHere) return true; // once on this lesson end it stays (its result keeps today's entry, which ends "due")
            if (!this.done || this.entry?.lesson?.findsHome || this.done.unscored) return false;
            return !yourSongOn() && chordAgainDue(learning.progress) && local.get(CHORD_AGAIN_SKIP) !== new Date().toDateString();
        },
        /** The friend's note, on the free course's first lesson only (row 4); else null. */
        friendNote() {
            if (this.entry?.course || this.entry?.unitIndex !== 0 || this.entry?.lesson?.id !== this.entry?.unit?.lessons?.[0]?.id) return null;
            const kept = tabStorage.get(FRIEND_KEY);
            return kept && NOTE_NAME.test(kept) ? kept : null;
        },
        /** The lesson, in the free course or a Plus course this account can see (else none, as an unknown id). */
        found(vm) {
            // A part of Your first song waits for its key and takes, never sung without them (and isn't there with the song off).
            const entry = learning.loaded && (vm.songPart || !partOfLesson(vm.id)) ? findLesson(vm.id) : null;
            if (!entry?.course) return entry;
            // A song course: its own catalogue (live, or staff while it's reviewed); the song itself is its gate.
            if (songCourse(entry.course)) return songCourseVisible(vm.songEntry, account.me) ? entry : null;
            return courseVisible(learning.catalogue.find((c) => c.id === entry.course.id), account.me, account.config) ? entry : null;
        },
        /** An experiment's arm of this lesson (its `variants`, js/experiments.js), drawn as it opens. */
        /** The lesson still loading (its data, its experiment's arm, the mic's arm, the withheld list). */
        loadingBlock: (vm) => !learning.loaded || !vm.variant.ready || !vm.mic2.ready || !vm.ear1.ready || !vm.song1.ready || vm.waitingForWithheld || (!vm.entry && !learning.coursesLoaded && !vm.songLooked),
        variant: (vm) => lessonFor(vm.found?.lesson),
        /** The lesson as this device sees it: its variant's steps for an arm it's in, else as written. */
        entry: (vm) => (vm.found && vm.variant.lesson !== vm.found.lesson ? { ...vm.found, lesson: vm.variant.lesson } : vm.found),
        /** This lesson's song course's catalogue entry (`{ id, template, status }`), or null. */
        songEntry: (vm) => (isSongLesson(vm.id) ? learning.songs?.find((c) => vm.id.startsWith(`${c.prefix}-`)) ?? null : null),
        /** Which step a song step's notes were asked for: a new one asks again. */
        songKey: (vm) => (vm.song && vm.entry ? `${vm.id}:${vm.step}` : null),
        /** The current step's song (`{ template, part, phrases }`), when its notes come from one. */
        song: (vm) => songOf(vm.current),
        /** What the step plays: a song step's exercise once its notes are in, else the step's own. */
        // "Try it slower" (Home's Today line, docs/home-returning-plan.md): the lesson at 85% of its tempo, this visit only.
        /** A part of Your first song, over the singer's own takes (js/song-part.js); null in any other lesson. */
        /** Too low? Move it up: as the tune opens, while the held note is all they've sung, so moving it costs them nothing. */
        songCanMove: (vm) => vm.songPart?.part === 'tune' && vm.step === 0 && vm.songPart.sung?.join() === 'held',
        songOver: (vm) => (vm.songPart ? overOwnTakes(vm.current?.exercise ?? vm.current?.listen, vm.songPart.part, vm.songPart.takes) : null),
        stepExercise: (vm) => vm.songOver?.exercise ?? slowed(vm.song && vm.current?.exercise?.song ? vm.songStep?.exercise : vm.current?.exercise, vm.slower),
        stepListen: (vm) => vm.songOver?.exercise ?? slowed(vm.song && vm.current?.listen?.song ? vm.songStep?.exercise : vm.current?.listen, vm.slower),
        /** The progress this lesson's course reads: a Plus course's own lessons, or the free course's. */
        courseProgress: (vm) => (vm.entry?.course ? courseView(learning.progress, vm.entry.course.id) : learning.progress),
        /** The course's public slug, for a shared card's link to the lesson's page: the free course's is 'harmony'; a song course has none. */
        shareSlug: (vm) => (!vm.entry ? null : !vm.entry.course ? 'harmony' : songCourse(vm.entry.course) ? null : learning.catalogue.find((c) => c.id === vm.entry.course.id)?.slug ?? null),
        /** This lesson's end may offer Share: the session's first earned moment, or this one again (a unit's end shares the unit instead). */
        endShare: (vm) => !vm.courseEndShown && !!vm.entry && !vm.unitMoment && !vm.partNext && !vm.songOffer && !vm.weekSongLine && !!vm.endScreen && claimShare(`lesson:${vm.entry.lesson.id}`, vm.endScreen),
        /** The take's Share is due here: two or three stars, and not beside the session wrap. */
        resultShare: (vm) => vm.done?.stars >= 2 && !!vm.takeResult && !vm.wrap && vm.endShare,
        shareBind: (vm) => ({ result: vm.takeResult, record: !!vm.done.newBest, entry: vm.entry, lessonTitle: localized(vm.entry.lesson.title), unitTitle: localized(vm.entry.unit.title), color: vm.color, courseSlug: vm.shareSlug, streak: vm.done.streakNew ? streakMilestone(vm.done.streak) : null }),
        /** What this lesson's end completes (js/results.js endCase), for the new end screen; null keeps the old one (the beginner course's first unit). */
        completeEnd(vm) {
            if (!vm.done || vm.done.unheard || vm.done.unscored || vm.done.boss || vm.noteDone || !newEnd(vm.entry)) return null;
            return endCase({ entry: vm.entry, course: vm.entry.course ?? learning.course, progress: vm.courseProgress, next: vm.next ? findLesson(vm.next.id) : null, first: !!vm.done.first, sharpen: !!vm.sharpen, song: !!vm.entry.course && songCourse(vm.entry.course) });
        },
        /** A unit, or the whole course, just finished (its last lesson sung, with stars): its own card in the unit-done panel. */
        unitMoment(vm) {
            const e = vm.entry;
            const d = vm.done;
            if (!e || !d || !(d.stars >= 1) || e.cooldown || e.boss || !vm.shareSlug) return null;
            // The new end says what's complete, and Share beside it shares that, whatever comes next; the old one's only where nothing did.
            const end = vm.completeEnd;
            if (end ? end.kind === 'lesson' : vm.upNext || e.unit.lessons.at(-1)?.id !== e.lesson.id) return null;
            const course = e.course ?? learning.course;
            const courseName = localized(course?.title);
            const unit = localized(e.unit.title);
            if (end ? end.kind === 'course' : course?.units?.at(-1)?.id === e.unit.id) return { kind: 'course', title: t('results.share.courseDone'), headline: courseName, line: t('results.share.courseLine'), text: t('results.share.courseText', { course: courseName }), lessonId: null };
            return { kind: 'unit', title: t('results.share.unitDone'), headline: unit, line: courseName, text: t('results.share.unitText', { unit, course: courseName }), lessonId: e.unit.lessons[0].id };
        },
        // Not beside the voice card (the free course's first unit done): its Share your voice is that moment's one Share.
        unitShare: (vm) => !vm.courseEndShown && !!vm.unitMoment && !vm.songOffer && !vm.weekSongLine && !vm.voiceCardShown && !!vm.endScreen && claimShare(`${vm.unitMoment.kind}:${vm.entry.unit.id}`, vm.endScreen),
        /** One of the catalogue's courses just finished, every lesson of it sung: its entry, or null. */
        finishedCourse(vm) {
            if (!vm.done?.stars || !vm.entry?.course || vm.next || vm.sharpen || vm.entry.boss) return null;
            const entry = learning.catalogue.find((c) => c.id === vm.entry.course.id);
            return entry && courseStanding(entry, vm.entry.course, learning.progress).finished ? entry : null;
        },
        /** The course to take after it: the next in its category, on along its path (once every course's lessons are in). */
        nextCourse(vm) {
            if (!vm.finishedCourse || !learning.coursesLoaded) return null;
            const cards = learning.catalogue.map((entry) => courseStanding(entry, learning.courses[entry.id], learning.progress, { open: courseVisible(entry, account.me, account.config, account.loaded), missing: true }));
            return nextInGroup(cards, courseGroup(vm.finishedCourse), vm.finishedCourse.id)[0] ?? null;
        },
        /** A song course's last lesson sung (with stars): where Plus's course_end may show, in Share's place that day. */
        courseEnd: (vm) => songCourseEnd(vm.entry, vm.done, vm.upNext),
        /**
         * The unit's song at its end (retention row 8): a unit of the free course's first four with a song, its challenge
         * sung with stars (never a boss), and nothing up next in the unit. `place` (u1 to u4) is what's counted.
         */
        unitSong: (vm) => unitSongOffer({ entry: vm.entry, done: vm.done, progress: learning.progress, course: learning.course }),
        /**
         * The song offer at this lesson's end (js/song-offer.js; Brief I2): one secondary at a lesson's end, after the first
         * week's chord again and the unit's song, before Share; a lower one waits for a later lesson end. A guest's is the
         * account ask (asks.js's ledger as acct_song: one ask a day across kinds, Not now's rules). It's an offer too, in the
         * offers' shared budget (one a screen, two a session), and it waits beside the first session's wrap's ask.
         */
        songOffer() {
            if (!this.done || this.done.unscored || this.done.unheard || this.songOfferGone || this.entry?.course || this.entry?.boss) return null;
            if (this.higherHere || this.chordAgainShown || this.unitSong || this.partNext) return null; // a higher one shown here, even if closed
            const offer = songOfferFor({ lesson: this.entry?.lesson, results: this.kept.results, progress: learning.progress, config: account.config, songs: learning.songs, me: account.me, online: navigator.onLine, here: this.songOfferHere });
            if (!offer || !learning.courses[offer.courseId]) return null; // its course loaded first, so the tap opens at once
            if (offer.guest && !this.songOfferHere && !askDue('acct_song')) return null;
            // Beside the first session's wrap, it waits while the wrap has an ask up (or hasn't drawn yet): a later lesson end.
            if (this.wrap && !this.songOfferHere && (!wrapAsk.shown || wrapAsk.asking)) return null;
            // One offer a screen, two a session, shared with Share and Be the voice (asks.js claimOffer).
            if (!this.endScreen || !claimOffer(`song:${this.entry.lesson.id}`, this.endScreen)) return null;
            return { ...offer, title: localized(learning.courses[offer.courseId].title) };
        },
        /**
         * One song for the week (js/week-song.js): its next phrase at a lesson's end while its week lasts, once a day, never
         * beside the song offer or a unit's song, and inside the offers' budget (one a screen, two a session). Before Share:
         * it's the reason the singer chose to come back, and Share has every other lesson's end.
         */
        weekSongLine() {
            if (!this.done || this.done.unscored || this.done.unheard || this.entry?.course || this.entry?.boss || !this.endScreen) return null;
            if (this.songOffer || this.unitSong || this.partNext || this.chordAgainShown) return null;
            const kept = weekSongNow();
            if (!kept || (kept.sungOn === new Date().toDateString() && !this.weekSongHere)) return null;
            if (!claimOffer(`week:${kept.song}`, this.endScreen)) return null;
            return { ...kept, whole: weekSongWhole(kept) };
        },
        /**
         * Your first song's next part, offered where a lesson of unit 1 ends (lesson 1's own end has it already), inside the
         * offers' budget. Never beside the unit's song, nor with no note of theirs yet to sing it from.
         */
        partNext() {
            if (!this.done || this.done.unscored || this.done.unheard || this.entry?.course || this.entry?.boss || this.entry?.unitIndex !== 0 || this.lessonOne) return null;
            if (!this.mySong?.next || this.unitSong || !this.endScreen || !claimOffer('your-song', this.endScreen)) return null;
            return this.mySong.next;
        },
        /** The account wall in their song's words, on the free course and the song's own parts. The tune may be sung first, once. */
        wallSong: (vm) => (vm.mySong?.sung.length && !vm.entry?.course ? { song: SONG_TITLE, sung: vm.mySong.sung, tune: !vm.mySong.sung.includes('tune') } : null),
        /** This lesson is in the song course a song offer opened (the detour), or ended it just now. */
        detourHere() {
            return this.detourFinished || inDetour({ lessonId: this.id }, this.detourOpen);
        },
        /** What a step's Then and now card names and links to (bullseye.js, breath-hold.js inject it as lessonShare). */
        thenShareContext: (vm) => (vm.entry && vm.shareSlug ? { lessonId: vm.entry.lesson.id, lessonTitle: localized(vm.entry.lesson.title), courseSlug: vm.shareSlug, color: vm.color } : null),
        /** A Plus course's own values for its scorers (`progress.courses.<id>.personal`); none for the free course. */
        personal: (vm) => (vm.entry?.course ? learning.progress.courses?.[vm.entry.course.id]?.personal ?? {} : {}),
        /** A Plus course's gates: staff try every lesson before launch (js/courses.js). */
        access: (vm) => (vm.entry?.course ? lessonAccess(vm.entry.course, vm.id, learning.progress, { signedIn: !!account.me, staff: !!account.me?.staff }) : null),
        /** Where Back to the course goes: the Plus course's page, or the free course. */
        courseHome: (vm) => (vm.songEntry ? `/learn/s/${vm.songEntry.template}` : vm.entry?.course ? `/learn/c/${vm.entry.course.id}` : '/learn'),
        /** A Learn step with a picture: side by side on a wide screen. */
        // A part lesson's "parts" (the song's bars) needs the song read; until then, and anywhere else, no picture's column.
        split: (vm) => !vm.done && vm.current?.kind === 'learn' && !!vm.current.visual && !vm.hearFirst && (vm.current.visual !== 'parts' || !!vm.songPart),
        /** The free course's first lesson. */
        /** Day 1 of your first song: lesson 1, with the song on. */
        songDay: (vm) => vm.lessonOne && yourSongOn(),
        /** The next lesson, for day 1's end. */
        songNext: (vm) => (vm.upNext ? { number: vm.upNext.number, title: vm.upNext.lesson.title, minutes: vm.upNext.minutes } : null),
        /** Lesson 1's reading card, in Hillel's design (2026-12-14): its picture, eyebrow, title and line, steps on a line. */
        noteCard: (vm) => vm.lessonOne && !!vm.entry?.lesson.findsHome && vm.current?.kind === 'learn' && !vm.hearFirst && !vm.turns && !vm.done,
        /** Lesson 1's note found, before Finish (Hillel's design): "Found it", "That's your note.", Finish with Try another note under it. */
        foundOne: (vm) => vm.lessonOne && vm.current?.kind === 'home' && vm.ran && !vm.skippedHome && !vm.songLine && !vm.done && learning.progress.home !== null,
        lessonOne: (vm) => !!vm.entry && !vm.entry.course && vm.entry.unitIndex === 0 && vm.entry.unit.lessons[0]?.id === vm.entry.lesson.id,
        /**
         * Experiment mic2 (docs/improvement-log.md row 11): lesson 1's first screen, drawn as lesson 1 first shows. An
         * app's own browser stays out (its in-app card is the same in both arms), and so does a device that came for the
         * singing test (the site's page, or a test before its lessons: singing-test/store.js cameForTest).
         */
        // With your first song on, arm b is everyone's (HEAR_FIRST turns it off alone).
        mic2: (vm) => (!vm.lessonOne || vm.inApp || cameForTest() ? { arm: null, ready: true } : helloPreview() ? { arm: 'b', ready: true } : yourSongOn() ? { arm: HEAR_FIRST ? 'b' : null, ready: true } : experiment('mic2')),
        /**
         * A very first visit, before auth.config (and its withheld list) has come: a lesson that could sing another song where
         * the singer is waits for it, at most CONFIG_WAIT_MS, so a withheld song never shows and then swaps. Lessons with no
         * altSong (lesson 1) never wait; a list kept from a visit before means no wait either.
         */
        waitingForWithheld: (vm) => !account.config && !keptWithheldList() && !vm.configWaited && mayFallBack(rawLesson(vm.id)),
        mic2b: (vm) => vm.mic2.arm === 'b',
        /**
         * Experiment ear1 (mic2's follow-up; docs/feature-ideas.md item 5): arm b's Can't sing right now? and a mic refusal open
         * Train your ear. Drawn as lesson 1 shows, like mic2; an app's own browser stays out.
         */
        ear1: (vm) => (vm.lessonOne && !vm.inApp && !vm.songDay ? experiment('ear1') : { arm: null, ready: true }),
        ear1b: (vm) => vm.ear1.arm === 'b',
        /**
         * Experiment song1 (docs/coming-back-plan.md, decision 4; after mic2 reads): arm b ends lesson 1 inside Michael, Row
         * (components/song-moment.js), arm a with the longer chord. Drawn as lesson 1 shows, since its promise differs from
         * the first screen; an app's own browser stays out, like mic2's.
         */
        song1: (vm) => (vm.lessonOne && !vm.inApp && !vm.songDay ? experiment('song1') : { arm: null, ready: true }),
        song1b: (vm) => vm.song1.arm === 'b',
        /** Train your ear is open (ear1's b, after Can't sing right now?): it's the one call, the mic's ask a quiet link. */
        earOpen: (vm) => vm.ear1b && vm.cantSing && !vm.done,
        /** ear1's b: Can't sing right now? in the foot, where the mic is asked and while finding your note (mic2's b has its own). */
        earLink: (vm) => vm.ear1b && !vm.mic2b && !vm.cantSing && !vm.done && (vm.askMic || (vm.current?.kind === 'home' && !vm.canGoOn)),
        /** What a mic refusal offers in place of a bare Skip: Train your ear (ear1's b), Listen through it (mic2's b), or nothing. */
        gentleWay: (vm) => (vm.ear1b ? 'ear' : vm.mic2b ? 'listen' : null),
        /** Arm b's first screen: Hear it first in place of the reading. */
        hearFirst: (vm) => vm.mic2b && vm.step === 0 && vm.current?.kind === 'learn' && !vm.done,
        /** Arm b: Skip on finding your note only once the mic failed, nothing was heard, or 20 s passed with no note. */
        /** Lesson 1's finder, before the note is found (design 2: its title centred, over the ring). */
        finderOne: (vm) => vm.lessonOne && !vm.done && vm.current?.kind === 'home' && !vm.foundOne && !vm.skippedHome,
        lessonOneSkip: (vm) => vm.lessonOne && !vm.done && vm.current?.kind === 'home' && !vm.canGoOn && vm.homeSkip && !vm.noSound,
        homeSkip: (vm) => !vm.mic2b || vm.micFailed || vm.noSound || vm.homeWaited,
        /** Arm b, finding your note and waiting for one (the 20 s before Skip shows). */
        homeWaiting: (vm) => vm.mic2b && !vm.done && vm.current?.kind === 'home' && !vm.canGoOn && !vm.micFirst,
        micHelpOpen: () => micHelp.open,
        canShareLink: () => typeof navigator.share === 'function',
        /** A lesson whose sound under you rests through a speaker (`headphones: "needed"`, its own or its course's). */
        needsHeadphones: (vm) => (vm.entry?.lesson.headphones ?? vm.entry?.course?.headphones) === 'needed',
        /** The part pick on a course with parts: its first lesson's first card. */
        partPickHere: (vm) => !vm.done && vm.step === 0 && !!vm.entry?.part && vm.entry.unitIndex === 0 && vm.entry.unit.lessons[0]?.id === vm.entry.lesson.id,
        open: (vm) => !!vm.entry && (vm.entry.cooldown || (vm.access ? vm.access.open : pageLesson(learning.course?.id, vm.entry.lesson.id) || (unitOpen(learning.course.units, vm.entry.unitIndex, learning.progress) && (!vm.entry.boss || bossOpen(vm.entry.unit, learning.progress))))),
        /** The lesson that finds your note, for the reminder when it was skipped. */
        homeLesson: () => learning.course?.units[0]?.lessons.find((l) => l.findsHome)?.id ?? null,
        /** The lesson as it opens, once the account is known (js/page-lesson.js takes a page's grant then), or null. */
        pageArrival: (vm) => (vm.entry && !vm.entry.cooldown && !vm.entry.boss && account.loaded ? `${vm.entry.course?.id ?? 'free'}:${vm.entry.lesson.id}` : null),
        /**
         * Signed out, past a course's first lesson (any course, the free one too): a free account to keep going. Null
         * (not known yet) while the account is still being checked on a device that kept none: a member opening a later
         * lesson directly saw the wall flash before their account came (the coordinator, 2026-11-08).
         */
        /** On the wall, the lesson before this one's place in its unit when it's finished (starred), else 0. */
        doneBefore() {
            const lessons = this.entry?.unit?.lessons ?? [];
            const at = lessons.findIndex((lesson) => lesson.id === this.entry?.lesson.id);
            return at > 0 && this.courseProgress?.lessons?.[lessons[at - 1].id]?.stars ? at : 0;
        },
        needsAccount() {
            const entry = this.entry;
            // Your first song: a guest sings the first two parts, and an account opens the rest (docs/first-song-plan.md).
            if (entry?.songPart && !account.me && !['held', 'tune'].includes(partOfLesson(entry.lesson.id))) return account.loaded ? true : null;
            if (!entry || account.me || entry.boss || entry.cooldown) return false;
            const wall = entry.course ? !!this.access?.needsAccount
                // Only the free course's own lessons (a song's lessons and the like keep their own rules).
                : !!learning.course && courseLessons(learning.course).some((l) => l.lesson.id === entry.lesson.id) && !guestOpen(learning.course, entry.lesson.id);
            if (!wall) return false;
            return account.loaded ? true : null;
        },
        /** P4: a guest's first lesson of a course, at its end, offered the account (counted as acct_course). */
        guestSave() {
            return !!(this.done && !this.noteDone && !this.done.unscored && this.entry?.course && !account.me);
        },
        guestSignUp() {
            return `/signin?mode=signup&for=progress&next=${encodeURIComponent(this.courseHome)}`;
        },
        current: (vm) => vm.entry?.lesson.steps[vm.step] ?? null,
        /** The step's clips of a person (`voice`). The hello has its own place, on Hear it first's card. */
        /** Beginner unit 1's clips wait for their switch (js/unit1-voices.js). */
        voicesHeld: (vm) => !!vm.entry && !vm.entry.course && !vm.entry.cooldown && vm.entry.unitIndex === 0 && !unit1VoicesOn(),
        helloVoices: (vm) => (vm.voicesHeld ? [] : (vm.current?.voice ?? []).filter((slot) => voiceGroup(slot) === 'hello')),
        stepVoices: (vm) => (vm.hearFirst || vm.voicesHeld ? [] : (vm.current?.voice ?? []).filter((slot) => voiceGroup(slot) !== 'hello' && voiceFits(slot, vm.songPart?.sung))),
        /** The voice card: the free course's first unit, every lesson in it with stars. */
        voiceCardShown() {
            if (!this.done || this.done.unheard || this.entry?.course || this.entry?.boss || this.entry?.unitIndex !== 0) return false;
            return this.entry.unit.lessons.every((lesson) => learning.progress.lessons?.[lesson.id]?.stars);
        },
        /** Your note for its card: "A3", and what it suits. */
        noteShare() {
            const home = learning.progress.home;
            if (home === null) return null;
            const line = noteLine(home, voiceType(learning.progress.range));
            return { name: midiName(Math.round(home)), line: t(line.key, line.voiceKey ? { voice: t(line.voiceKey) } : line.values) };
        },
        /** The first session's wrap: the free course's third lesson (or later) done on the day this device arrived. */
        wrap() {
            if (!this.done || this.done.unheard || this.entry?.course || this.entry?.boss || !arrivedToday()) return null;
            const sung = Object.values(learning.progress.lessons ?? {}).filter((l) => l?.stars);
            return sung.length >= 3 ? { lessons: sung.length, stars: sung.reduce((sum, l) => sum + l.stars, 0) } : null;
        },
        /** The chord moment shows, unless this device is in the onb1 experiment's control arm (docs/onboarding-review.md section 4). */
        chordMoment: () => variant() !== 'onb1-a',
        /** The way on opens the mic for the first time (the next step finds your note): it says so, and why. */
        askMic: (vm) => vm.entry?.lesson.steps[vm.step + 1]?.kind === 'home' && !audio.mic && vm.micPermission !== 'granted',
        /** The note finder is the lesson's first step, so no step before it said why we listen: it says so itself, first. */
        micFirst: (vm) => vm.step === 0 && vm.current?.kind === 'home' && !vm.micAsked && !audio.mic && vm.micPermission !== 'granted',
        /** An app's own browser (Instagram, TikTok...), by name, or null. */
        inApp: () => deviceOf(navigator.userAgent, { touchPoints: navigator.maxTouchPoints ?? 0 }).inApp,
        /** The lesson that finds your note, done with a note found: its own end (the keyboard). */
        noteDone: (vm) => !!vm.entry?.lesson.findsHome && learning.progress.home !== null && !vm.skippedHome,
        /** An exercise's result to show, once it's scored and heard. */
        takeResult() {
            const r = this.result;
            // Heard is all this step asks (`score: "heard"`): said, with the take to listen to, and no measure.
            if (r?.heard && r.chart) return { ...r.chart, heard: true, percent: null, stars: null, word: tk('results.heardYou'), line: null };
            if (!r || r.percent === null || !r.chart?.dots?.length) return null;
            const stars = this.starsOf(r);
            // `label`: a course measure's own name for its percent (ring, steadiness), else it's "on pitch".
            return { ...r.chart, percent: r.percent, stars, word: levelWord(stars, r.percent), line: resultLine({ target: r.chart.target, lit: r.chart.lit, hold: r.chart.hold }), label: r.label ?? null };
        },
        /** What the stars measure, when the lesson teaches something else (the review's #16), or holds. */
        measuresLine() {
            const step = this.current;
            if (step?.measures) return localized(step.measures);
            return step?.exercise?.score === 'hold' ? sk('course.stars.holdSerious', 'course.stars.hold') : '';
        },
        /** 8-vibrato: what was heard, described, never graded ("a gentle vibrato, about 5.5 a second"). */
        vibratoLine() {
            if (this.current?.exercise?.show !== 'vibrato' || !this.result || this.result.percent === null) return '';
            const v = this.result.vibrato;
            return v ? t('course.vibrato.heard', { rate: formatNumber(Math.round(v.hz * 2) / 2, { maximumFractionDigits: 1 }) }) : t('course.vibrato.straight');
        },
        /** Two lines (the Counterpoint course, js/harmony.js): your own line held, any pulls onto a partner, and the rules checklist. */
        harmonyLines() {
            const h = this.result?.percent === null ? null : this.result?.harmony;
            if (!h) return [];
            const lines = [];
            if (game() && h.ownLine >= 3 && h.heardPartners) lines.push(t('harmony.ownLine', { count: formatNumber(h.ownLine) })); // a streak: the game skin's
            if (h.pulls) lines.push(h.pulls.length ? t('harmony.pulled', { count: formatNumber(h.pulls.length) }) : t('harmony.pulledNone'));
            else if (h.withPartners && !h.heardPartners) lines.push(t('harmony.speaker'));
            if (h.checks) {
                lines.push(t('harmony.contrary', { count: formatNumber(h.checks.contrary), moves: formatNumber(h.checks.moves) }));
                lines.push(h.checks.parallels.length ? t('harmony.parallels', { count: formatNumber(h.checks.parallels.length) }) : t('harmony.parallelsNone'));
                if (h.checks.directs?.length) lines.push(t('harmony.directs', { count: formatNumber(h.checks.directs.length) }));
                lines.push(h.checks.cadence ? t('harmony.cadence') : t('harmony.noCadence'));
            }
            return lines;
        },
        /** The XP finishing on this take would earn (the play step is the lesson's scored one). */
        takeXp() {
            if (!this.takeResult || this.takeResult.heard || !this.last) return null;
            return addXp(learning.progress, { kind: 'exercise', stars: this.takeResult.stars }).gained || null;
        },
        path: (vm) => (vm.entry ? unitPath(vm.entry.unit, vm.courseProgress, vm.entry.lesson.id) : []),
        /** The Up next card: the next lesson, its own Learn picture, a line and about how long. */
        /** Lesson 1's end (the free course's first lesson, finished with a star): tomorrow's lesson for its way back, else null. */
        tomorrowId() {
            const first = learning.course?.units?.[0]?.lessons?.[0];
            if (this.songDay || !this.done || this.done.unscored || !this.done.stars || this.entry?.course || !first || this.entry?.lesson.id !== first.id) return null;
            return this.upNext?.lesson.id ?? null;
        },
        upNext() {
            const lesson = this.next;
            if (!lesson) return null;
            const learn = lesson.steps.find((s) => s.kind === 'learn' && s.visual);
            const said = lesson.steps.find((s) => s.headline);
            // Its number in its unit, so the end names it as the map does (docs/retention-plan.md, idea 2: "Next: Lesson 2").
            const number = (findLesson(lesson.id)?.index ?? -1) + 1 || null;
            return { lesson, number, minutes: lessonMinutes(lesson), visual: learn?.visual ?? null, line: said?.headline ?? null };
        },
        last: (vm) => !!vm.entry && vm.step === vm.entry.lesson.steps.length - 1,
        /**
         * The main button names what comes next (the consultant's UX review, item 5b): Try it before an exercise, Sing
         * it before a song, On to recording before a recorded take, Find your note before the note; Continue before more reading.
         */
        goOnWords(vm) {
            const next = vm.entry?.lesson.steps[vm.step + 1]?.kind;
            return t(GO_ON[next] ?? GO_ON.learn);
        },
        color: (vm) => vm.paint(PART_COLORS[((vm.entry?.unit.colour ?? 4) - 1) % PART_COLORS.length]),
        /**
         * How far Lower and Higher may move this lesson's key: KEY_REACH either way, or less where a step's exercise
         * says (`keyRange: { down, up }`, First steps to belting: `up: 0` hides Higher), the tightest in the lesson.
         */
        keyLimits(vm) {
            const ranges = (vm.entry?.lesson.steps ?? []).map((s) => (s.exercise ?? s.listen)?.keyRange).filter(Boolean);
            const limit = (side) => Math.max(0, Math.min(KEY_REACH, ...ranges.map((r) => (Number.isFinite(r[side]) ? r[side] : KEY_REACH))));
            return { down: limit('down'), up: limit('up') };
        },
        /** Lower or Higher on this lesson (128.png), kept with the course's progress, within the lesson's limits. */
        keyShift: (vm) => Math.max(-vm.keyLimits.down, Math.min(vm.keyLimits.up, learning.progress.keys?.[vm.id] ?? 0)),
        /** The note the exercises are built on: the one that fits your voice (unit 1 finds it), moved by the key. */
        // Your first song keeps its own, whatever the lessons do since: its four parts are sung on different days.
        base: (vm) => vm.songPart?.home ?? (learning.progress.home ?? DEFAULT_HOME) + vm.keyShift,
        /**
         * The note this step is built on: the base, or for `exercise.base: 'flip'` (Yodeling) the
         * singer's own flip note above it, kept by the course (`personal.flip`; a fifth until it's found).
         */
        // A Learn step's example (`listen`) is laid the same way as the exercise it introduces.
        // A song step is built on the song's own tonic, in the key that fits your range (js/song-course.js).
        // `base: 'flipKey'` (a song's yodel tag) moves a little from the flip note into the line's key (flipKeyBase).
        stepBase(vm) {
            if (vm.songStep) return vm.songStep.tonic + vm.keyShift;
            const laid = vm.current?.exercise ?? vm.current?.listen;
            // `base: 'whistle'` (Whistling): laid from your whistle note (`personal.whistle`), at the octave nearest your voice's.
            if (laid?.base === 'whistle') return whistleBase(vm.personal.whistle, vm.base, vm.keyShift);
            if (laid?.base !== 'flip' && laid?.base !== 'flipKey') return vm.base;
            if (vm.personal.flip === undefined) return vm.base + FLIP_UNTIL_FOUND;
            return vm.base + (laid.base === 'flipKey' ? flipKeyBase(vm.personal.flip, laid.lineKey ?? 0) : vm.personal.flip);
        },
        /** A step built on the flip note before the course has found it. */
        /** A step laid from the whistle note before lesson 1 has found it. */
        needsWhistle: (vm) => (vm.current?.exercise ?? vm.current?.listen)?.base === 'whistle' && !Number.isFinite(vm.personal.whistle),
        needsFlip: (vm) => ['flip', 'flipKey'].includes((vm.current?.exercise ?? vm.current?.listen)?.base) && vm.personal.flip === undefined,
        /** When flip lessons open again, as a time of day. */
        flipRestTime: (vm) => (vm.flipRestAt ? formatDate(vm.flipRestAt, { timeStyle: 'short' }) : ''),
        /** Earlier steps' takes this step sings over (`exercise.under: { step }` or `{ steps: [...] }`, js/under-mix.js), from this visit. */
        underTakes: (vm) => vm.songOver?.under ?? underLayers(vm.current?.exercise?.under, vm.kept.takes),
        /** "Key D♭": the exercises' tonic, named as a key. */
        // The step's own note: a song's tonic, or a step laid from the flip or the whistle note, as it's sung.
        // None where the lesson's key is fixed (`keyRange` 0 and 0, Your first song's parts): no row asking about it.
        musicKey: (vm) => (!vm.keyLimits.down && !vm.keyLimits.up ? '' : keyName({ tonic: vm.stepBase, mode: vm.songStep?.minor ? 'minor' : 'major' })),
        canLower: (vm) => vm.keyShift > -vm.keyLimits.down,
        canHigher: (vm) => vm.keyShift < vm.keyLimits.up,
        /**
         * A step's takes are used up (`exercise.retries`, First steps to belting: the voice teacher's limit on repeats):
         * no Sing it again or more stars, and the way on says "Good enough: move on".
         */
        takesUsed: (vm) => Number.isFinite(vm.current?.exercise?.retries) && (vm.takesOn[vm.step] ?? 0) >= vm.current.exercise.retries,
        /** Higher shown at all: not where the lesson may only go lower (`keyRange.up: 0`). */
        higherShown: (vm) => vm.keyLimits.up > 0,
        /** A step heard first and then sung (js/turns.js, Hillel's 8a). */
        turns: (vm) => turnsOn(vm.current, { course: vm.entry?.course ?? null, unit: vm.entry?.unitIndex ?? 0, song: !!vm.entry?.course && songCourse(vm.entry.course) }),
        /** Its notes start from a typical note, as theirs isn't found yet: the row under the lane says so (8a), until a note is missed or nothing's heard, when the key to change takes its place. */
        typicalNote: (vm) => vm.turns && (!vm.result || (vm.result.chart && vm.result.chart.lit === vm.result.chart.target.length)) && learning.progress.home === null && !vm.entry.lesson.findsHome && !vm.song && !vm.songPart?.sung,
        stepWords: (vm) => titleAndLine(localized(vm.current.text), vm.current.headline ? localized(vm.current.headline) : ''),
        /** An exercise to sing (Try it, Sing it): Skip and the wide Continue. */
        sungStep: (vm) => vm.current?.kind === 'try' || vm.current?.kind === 'play' || !!vm.registered,
        /** A step type from js/lesson-steps.js (a Plus course's), or null. */
        registered: (vm) => (vm.current ? stepOf(vm.current.kind) : null),
        // A Plus course is beyond the beginner's units: standard unless a lesson says otherwise (the
        // free course's first four units are relaxed by their place, js/course.js strictnessFor).
        strictness: (vm) => (vm.current?.songPiece ? 'relaxed' : null) ?? vm.entry?.lesson.strictness ?? (vm.entry?.course ? 'standard' : strictnessFor(vm.entry?.unitIndex ?? 0)),
        /** Learn and Use it go on at once; a sung step once it's been tried. */
        canGoOn() {
            const kind = this.current?.kind;
            if (kind === 'play' && this.current.exercise?.score === 'heard') return !!this.result?.heard; // any take we hear, or Skip
            // A boss's round must be heard to count: sing it again, or Skip (the try then doesn't count).
            if (kind === 'play' || (this.registered && isScored(kind))) return !!this.result && !(this.entry?.boss && this.result.percent === null);
            if (this.registered) return this.ran; // an unscored registered step: once it's done
            if (kind === 'record') return !!this.result && !this.result.noTake;
            if (kind === 'home') return (learning.progress.home !== null && this.ran) || this.skippedHome;
            if (kind === 'use') return this.used;
            if (kind === 'try') return this.ran; // Wait for me ends by itself once every note is found
            return true;
        },
        /** This challenge's end opened the unit's boss, and it hasn't been tried (docs/boss-round-plan.md). */
        bossUnlocked() {
            const entry = this.entry;
            if (!this.done || this.done.unheard || !entry || entry.boss || entry.course || !entry.unit.boss) return false;
            return challengeOf(entry.unit)?.id === entry.lesson.id && bossOpen(entry.unit, learning.progress) && !bossResult(learning.progress, entry.unit.id);
        },
        /** A boss's sung steps' indexes (its rounds). */
        bossSteps: (vm) => (vm.entry?.boss ? vm.entry.lesson.steps.map((s, i) => (s.kind === 'play' || (stepOf(s.kind) && isScored(s.kind)) ? i : -1)).filter((i) => i >= 0) : []),
        bossRounds: (vm) => vm.bossSteps.length,
        bossRound: (vm) => Math.max(1, vm.bossSteps.filter((i) => i <= vm.step).length),
        /** The round's scored notes, from each step's notes (loaded as the intro shows). */
        bossTotal: (vm) => vm.bossSteps.reduce((sum, i) => sum + (vm.bossNotes?.[i] ?? 1), 0),
        /** Notes' worth scored so far: each finished round's percent of its notes (the bar's honest drain). */
        bossScored: (vm) => vm.bossSteps.reduce((sum, i) => sum + ((vm.kept.results[i]?.percent ?? 0) / 100) * (vm.bossNotes?.[i] ?? 1), 0),
        /** The lesson after this one, if it's open (an experienced singer jumps from their note to unit 5). */
        next() {
            if (!this.entry || this.entry.boss) return null; // a boss ends back on the course
            if (this.sharpen) return findLesson(this.sharpen.nextId ?? '')?.lesson ?? null; // the session's next, or its end
            if (this.entry.course) return lessonAfter(this.entry.course, this.entry.lesson.id, learning.progress, { signedIn: !!account.me, staff: !!account.me?.staff });
            const units = learning.course.units;
            const here = this.entry;
            const lessons = units.flatMap((unit, unitIndex) => unit.lessons.map((lesson) => ({ unit, unitIndex, lesson })));
            const after = lessons[lessons.findIndex((l) => l.lesson.id === here.lesson.id) + 1];
            return after && unitOpen(units, after.unitIndex, learning.progress) ? after.lesson : null;
        },
    },
    watch: {
        /** A course finished: which to take next needs to know how far every other one got. */
        finishedCourse(entry) {
            if (entry) loadPlusCourses();
        },
        courseEnd: {
            immediate: true,
            handler(now) {
                // Decided once, as the end shows: shown, it keeps its place even as the ask is taken for the day.
                if (now && !this.courseEndShown) import('../components/plus-high.js').then(({ plusHighDue }) => {
                    if (this.courseEnd && !this.courseEndShown) this.courseEndShown = plusHighDue('course_end');
                }).catch((error) => console.info('The Plus card was not loaded', error?.message ?? error));
            },
        },
        // Your chord again, kept on this lesson end once it shows (see chordAgainShown); a new lesson end starts again.
        /** The song offer, once on this lesson end: today's, counted (a guest's as the ask, seen in the ledger). */
        weekSongLine(line) {
            if (line && !this.weekSongHere) {
                this.weekSongHere = true;
                count('week_song_end');
            }
        },
        partNext(part) {
            if (part) count('ys_next_shown:end');
        },
        songOffer(offer) {
            if (!offer || this.songOfferHere) return;
            this.songOfferHere = true;
            offerShown(offer);
            if (offer.guest) askSeen('acct_song');
        },
        chordAgainShown(shown) {
            if (shown) this.chordAgainHere = true;
            if (shown && this.done) this.higherHere = true; // the song offer waits for a later lesson end, even after Not today
        },
        // Loaded: the first screen can be used, and a first visit may fetch the rest of the app now (js/first-screen.js).
        loadingBlock: {
            handler(loading) {
                if (!loading) markUsable();
            },
            immediate: true,
        },
        /** The first-visit wait's cap: the lesson as it is once CONFIG_WAIT_MS have passed (a screen's timer, never audio). */
        waitingForWithheld: {
            immediate: true,
            handler(waiting) {
                if (waiting && !this.configWait) this.configWait = setTimeout(() => (this.configWaited = true), CONFIG_WAIT_MS);
            },
        },
        /** A friend's landing that reached its own note: counted once (note_friend_found). */
        done(now, before) {
            // Each lesson end drawn (a done result arriving) is a new screen for the offers' budget: the same lesson sung
            // again later is another lesson end, while a redraw of this one keeps its offer.
            if (now && !before) this.endScreen = `end:${this.id}:${Date.now()}`;
            if (now && !before && this.songDay && !this.songSung.length) local.set(SONG_OFFERED, String(Date.now())); // Home has their song from here
            if (!now) this.chordAgainHere = false; // a new lesson end starts your chord again's place afresh
            if (!now) Object.assign(this, { songOfferHere: false, songOfferGone: false, higherHere: false, weekSongHere: false });
            // A song piece sung well: its song's course loaded now, so the offer can show and open at once (js/song-offer.js).
            const song = now && !before && account.config?.songOffer ? pieceOf(this.entry?.lesson)?.song : null;
            if (song?.template) loadSongCourse({ template: song.template }).catch((error) => console.info('The song course for the offer did not load', error?.message ?? error));
            if (now && !before && this.noteDone && this.friendNote) count('note_friend_found');
        },
        // mic2's arm b and ear1's: a refusal is a choice (the mic help opens on "No problem", with Listen through it or Train
        // your ear), and Skip shows once the mic has failed.
        gentleWay: {
            immediate: true,
            handler(way) {
                if (way === 'ear') micHelp.gentle = { ear: true, listen: () => this.openCantSing() };
                else if (way) micHelp.gentle = { listen: () => this.listenThrough() };
                else if (this.gentleSet) micHelp.gentle = null;
                this.gentleSet = !!way;
            },
        },
        micHelpOpen(open) {
            if (open && (this.mic2b || this.ear1b)) this.micFailed = true;
        },
        homeWaiting: {
            immediate: true,
            handler(waiting) {
                clearTimeout(this.homeWait);
                if (waiting && !this.homeWaited) this.homeWait = setTimeout(() => (this.homeWaited = true), HOME_WAIT_MS); // a screen's hint, never audio
            },
        },
        /** The unit's song on screen: counted once a device a place (us_shown). */
        'unitSong.place': {
            immediate: true,
            handler(place) {
                if (place) countUnitSong('shown', place);
            },
        },
        // A lesson arrived at from its own public page (js/page-lesson.js, Hillel: "Yes, once"): granted as it opens,
        // once the account is known, when it would otherwise be walled or locked.
        pageArrival: {
            immediate: true,
            handler(key) {
                if (!key) return;
                const entry = this.entry;
                const course = entry.course ?? learning.course;
                const blocked = !this.open || (!account.me && !guestOpen(course, entry.lesson.id));
                takePageLesson(course?.id, entry.lesson.id, blocked);
            },
        },
        // The title card waits for the wall to be ruled out: once the account is known (a member opening a later lesson
        // directly) or comes after a sign-in, it plays as on any first visit.
        needsAccount(now, before) {
            if (now === false && before !== false) {
                this.showTitle();
                this.countStart(); // the lesson opens now (the account loaded, or the guest signed up): its start and its step
                this.reachStep(this.step);
            }
        },
        // The lesson's own step components (lesson-steps.js loads them on demand), fetched as it opens.
        'entry.lesson': { handler: (lesson) => prefetchSteps(lesson), immediate: true },
        // A song step's key, said under Open in Sing (Hillel: "One line under Open in Sing").
        current: { handler() { this.loadFitLine(); }, immediate: true },
        // The course's own game rules (course.json's "game", a lesson's "quiet"), for the lesson open.
        entry: {
            handler(entry) {
                setCourseRules(entry?.course ?? null, entry?.lesson ?? null);
            },
            immediate: true,
        },
        // A boss's note counts (its songs' notes too), for the bar and the score's weights, as it opens.
        'entry.lesson.id': {
            handler() {
                this.loadBossNotes();
            },
            immediate: true,
        },
        // P4 is counted (acct_course) and takes the day's one ask, so nothing else asks beside it;
        // it isn't held back by the ledger, as it's the lesson the guest chose, with no Not now.
        guestSave(shown) {
            if (!shown) return;
            askShown('acct_course');
            askSeen('acct_course');
        },
        id() {
            this.readDetour();
            flipStopped();
            this.capStop();
            this.sharpen = null;
            this.reset();
            this.flipOpen({ check: true });
            this.capOpen({ check: true });
            this.beginSharpen();
            this.showTitle();
        },
        /**
         * A take's result: its stars' sound as the last lands (two or three), and focus on its
         * heading, so a screen reader says the measure and Tab goes on to Listen back and the rest.
         */
        takeResult(now, before) {
            if (this.entry?.boss) return; // a boss's round: no stars, so no stars' sound; its line says the percent
            if (now && !before && now.stars >= 2) starsSound(now.stars, 0.35 + (now.stars - 1) * 0.3);
            if (now && !before) this.focusWhenShown('[data-result-heading]');
        },
        step(now) {
            this.reachStep(now);
            this.bossLive = 0;
            // The new step's heading takes focus and names the tab: the route stays the lesson's, so screen-name.js
            // wouldn't (the first-week a11y pass, 2026-11-14: the tab kept step 1's words through the lesson).
            this.$nextTick(() => {
                this.$refs.heading?.focus({ preventScroll: true });
                renameScreen();
            });
        },
        /** A song step's notes, loaded with its song each time the step (or the lesson) changes. */
        songKey: {
            handler() {
                this.resolveSong();
            },
            immediate: true,
        },
    },
    async created() {
        takeFriendNote();
        // Already allowed (an earlier visit): the way on is plain Continue. Not every browser can say.
        navigator.permissions
            ?.query({ name: 'microphone' })
            .then((status) => (this.micPermission = status.state))
            .catch((error) => console.info('The mic permission could not be read', error?.message ?? error));
        this.readDetour();
        await loadLearning();
        if (this.songDay) this.readyFirstSong();
        else if (yourSongOn()) this.readMySong();
        if (partOfLesson(this.id)) await this.readySongPart();
        else if (this.id === COOL_DOWN) await loadCooldown(); // voice care's cool-down, outside every course
        else if (!this.entry && isSongLesson(this.id)) {
            // A song course's lesson: that song's course first (never the Plus courses).
            await loadSongCourse({ lessonId: this.id }).catch((error) => console.error('The song course could not load', error));
            this.songLooked = true;
        } else if (!this.entry) await loadPlusCourses(); // a Plus course's lesson: its course first
        // Back from Sing: where the learner was in this lesson.
        const kept = Number(tabStorage.get(`stackapella.lesson.${this.id}`));
        if (kept && this.entry && kept < this.entry.lesson.steps.length) {
            this.step = kept;
            this.flipOpen({ check: false }); // back from Sing mid-lesson: never stopped part-way
            this.capOpen({ check: false });
            this.beginSharpen({ resumed: true });
        } else if (this.entry) {
            this.flipOpen({ check: true });
            this.capOpen({ check: true });
            tabStorage.set(`stackapella.lesson.${this.id}.reached`, ''); // a new run: its steps count afresh
            // Counted once the lesson really opens: never behind the course's account wall (a walled guest's view isn't a
            // start: first_week_real, 2026-11-12, found every wall view counted lesson 2 started), nor before that's known.
            this.startPending = !this.entry.boss;
            if (this.needsAccount === false) this.countStart();
            this.beginSharpen();
            this.showTitle();
        }
        this.reachStep(this.step);
        // The course's clips, listed once the screen is up, for the steps opened after this one (js/voice-clips.js).
        const voiced = courseVoices(this.entry?.course ? learning.courses[this.entry.course.id] : learning.course);
        if (voiced.length) requestAnimationFrame(() => loadVoices(voiced));
        if (this.current?.kind === 'record') this.checkRecording();
        if (this.current?.kind === 'use') this.checkUse();
        this.$nextTick(() => (this.$refs.bossIntro ? this.$refs.bossIntro.focus() : this.$refs.heading?.focus({ preventScroll: true })));
    },
    mounted() {
        // The exercise and the results (components/lazy-lesson.js) and the song stores (lazy-stores.js: a song step's Open
        // in Sing), fetched once the lesson's first screen has painted.
        requestAnimationFrame(() => {
            prefetchLesson();
            prefetchStores();
        });
    },
    beforeUnmount() {
        closeMic(); // the exercises' mic: done with until the next lesson
        this.stopSong();
        this.stopFoundChord();
        flipStopped();
        setCourseRules(); // every other screen keeps game mode's everything
        this.capStop();
        document.removeEventListener('visibilitychange', this.capSeen);
        clearTimeout(this.homeWait);
        if (this.gentleSet) micHelp.gentle = null;
    },
    methods: {
        /**
         * The week's song from a lesson's end: its own copy (or a new one) opened in Sing on the next phrase, part by part;
         * every phrase in, the whole song with the others (?arrival=sung). Loaded on the tap, so a lesson carries none of it.
         */
        async singWeekSong() {
            if (!weekSongNow() || this.weekSongOpening) return;
            this.weekSongOpening = true;
            try {
                await openWeekSong();
            } catch (error) {
                console.warn('The song for the week did not open', error);
                toast(t('common.didntWork'), { tone: 'error' });
            } finally {
                this.weekSongOpening = false;
            }
        },
        skipChordAgain() {
            local.set(CHORD_AGAIN_SKIP, new Date().toDateString());
            this.chordAgainHere = false;
            this.chordAgainAt++;
        },
        /** Try again after the course's data didn't load (LoadingBlock's Retry). */
        retryLoad() {
            loadLearning();
        },
        /** mic2's own counts, once a lesson run (docs/improvement-log.md row 11). */
        countOnce(kind) {
            this.countedOnce ??= new Set();
            if (this.countedOnce.has(kind)) return;
            this.countedOnce.add(kind);
            count(kind);
        },
        /** Can't sing right now?: its two ways, shown in place. */
        openCantSing() {
            this.cantSing = true;
            if (!this.ear1b) this.countOnce('l1_later_shown'); // Train your ear counts its own (ear_shown)
            // Opened from the pinned foot: the panel is up the page, so it's brought into view and its Play focused.
            else this.$nextTick(() => {
                document.querySelector('[data-cant-sing]')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                this.focusWhenShown('[data-ear-play]');
            });
        },
        /** Listen through it: the chord with the practice voice in your place (from the link, or a refusal). */
        listenThrough() {
            this.cantSing = true;
            this.listening = true;
            this.countOnce('l1_listen');
        },
        laterLink() {
            this.countOnce('l1_later_link');
            sendMyselfTheLink(this.entry.lesson.id);
        },
        laterCalendar(when) {
            this.countOnce('l1_later_cal');
            addTomorrow(this.entry.lesson.id, when);
        },
        /**
         * Focus on `selector` once it's on the page: the next tick, or, if a part draws a moment later (a lesson part whose
         * code came in just now, components/lazy-lesson.js), as soon as it does, for up to 3 s.
         */
        focusWhenShown(selector) {
            const focus = () => {
                const target = document.querySelector(selector);
                target?.focus({ preventScroll: true });
                return !!target;
            };
            this.$nextTick(() => {
                if (focus()) return;
                const watch = new MutationObserver(() => focus() && watch.disconnect());
                watch.observe(this.$el, { childList: true, subtree: true });
                setTimeout(() => watch.disconnect(), 3000); // a page's own timer, never audio
            });
        },
        /**
         * A capped course's lesson opening (daily-cap.js): resting for the day once its minutes are spent (`check`: as
         * it opens, never on coming back mid-lesson), else its time counts from now, while it's on screen.
         */
        capOpen({ check }) {
            this.capRest = false;
            const course = this.entry?.course;
            if (!this.entry || !this.open || capMinutes(course) === null) return;
            if (check && capReached(learning.progress, course)) {
                this.capRest = true;
                return;
            }
            this.capFrom = document.hidden ? null : Date.now();
            this.capSeen ??= () => (document.hidden ? this.capStop() : this.capFrom === null && !this.capRest && capMinutes(this.entry?.course) !== null && (this.capFrom = Date.now()));
            document.addEventListener('visibilitychange', this.capSeen);
        },
        /** The time since the lesson opened (or came back on screen) joins the day's count. */
        capStop() {
            if (this.capFrom === null) return;
            const seconds = (Date.now() - this.capFrom) / 1000;
            this.capFrom = null;
            const course = this.entry?.course;
            if (course) addCourseTime(course.id, seconds).catch((error) => console.error('The day\'s time was not kept', error));
        },
        /** A flip lesson opening: its time counts toward the flip cap, unless the cap says rest first (`check`). */
        flipOpen({ check }) {
            this.flipRestAt = null;
            if (!this.entry || !this.open || !flipLesson(this.entry.lesson)) return;
            const until = check ? flipRest() : null;
            if (until) this.flipRestAt = until;
            else flipStarted();
        },
        /** Game mode's title card ("Stage 2-3"), once a lesson on this device, as it begins (its module loaded first: game/modules.js). */
        async showTitle() {
            const entry = this.entry;
            // Never on the cool-down: it's no stage of the game (unscored, outside every course).
            if (!entry || entry.boss || entry.lesson.unscored || !this.open || this.needsAccount !== false || this.step !== 0 || this.sharpen || !effect('titles')) return; // no fanfare before a wall
            await load('titleCard');
            if (this.entry !== entry || this.step !== 0 || titleSeen(entry.lesson.id)) return;
            // Not over the device's very first lesson (Hillel, 2026-11-15: "Skip it on the first lesson"): no card seen and no
            // lesson finished here yet. Marked seen all the same, so the card plays from the second lesson on.
            const firstHere = !anyTitleSeen() && !Object.keys(learning.progress.lessons ?? {}).length;
            markTitleSeen(entry.lesson.id);
            if (firstHere) return;
            this.titleCard = { unit: entry.unitIndex + 1, lesson: entry.index + 1, unitTitle: localized(entry.unit.title), lessonTitle: localized(entry.lesson.title), colour: this.color };
        },
        /** The first step's own mic moment (micFirst): said why, counted as the step before it would be, then the note finder asks. */
        micOn() {
            micExplained();
            this.micAsked = true;
        },
        /** The way on. "Turn on my mic" said why on the screen, so the browser asks next with no sheet first. */
        goOn() {
            this.stopFoundChord();
            if (this.askMic) micExplained();
            this.go(this.step + 1);
        },
        goBack,
        navigate,
        midiName,
        starsFor,
        easyRange,
        noteLine,
        voiceType,
        /**
         * A Sharpen up session on this lesson (opened from the course page, js/sharpen.js): straight to
         * its scored part. `resumed`: back from Sing, already at its step.
         */
        beginSharpen({ resumed = false } = {}) {
            const run = this.entry?.course ? sharpenAt(this.id) : null;
            const start = run ? sharpenStart(this.entry.lesson) : null;
            if (start === null) return;
            this.sharpen = { place: run.place, total: run.total, start, nextId: run.ids[run.index + 1] ?? null };
            if (!resumed) {
                if (run.index === 0) count('sharpen_up'); // a session's first lesson: one session
                this.go(start);
            }
        },
        /** Back, from the header: out of the lesson; out of a Sharpen up session too, to its course page. */
        leave() {
            if (!this.sharpen) return goBack('/');
            endSharpen();
            tabStorage.set(`stackapella.lesson.${this.id}`, ''); // opened again later, it starts at its start
            backTo(this.courseHome); // back to the course page it came from, never a second copy of it
        },
        reset() {
            this.takesOn = {};
            this.stopSong();
            Object.assign(this, { chordPlayed: false, songAsk: false, songMoving: false, songLine: null, songSung: [], songEmail: null, saved: null, guiding: false, step: this.sharpen?.start ?? 0, result: null, done: null, ran: false, error: null, tip: null, used: false, skippedHome: false, skipped: false, kept: { results: {}, takes: {} }, bossStarted: false, bossLive: 0, bossSaid: '' });
        },
        /**
         * A song step's exercise (js/song-course.js): the song loaded (only someone who may start it
         * gets its notes), its phrases laid as the course's exercise, in the key that fits your range.
         * An answer for a step already left is dropped (Next is quick); a song that won't load says so.
         */
        async resolveSong() {
            const spec = this.song;
            const asked = this.songKey;
            this.songStep = null;
            this.songError = null;
            if (!spec) return;
            const listen = !this.current.exercise?.song;
            try {
                const template = await loadTemplate(spec.template);
                if (asked !== this.songKey) return;
                const { exercise, tonic, minor } = songExercise(template, listen ? this.current.listen : this.current.exercise, { listen });
                this.songStep = { exercise, tonic: tonic + songTranspose(template, spec.part, knownRange(), learning.progress.home ?? null), minor };
            } catch (error) {
                if (asked !== this.songKey) return;
                // A song piece whose song can't load (offline: a library song isn't kept for it) is passed over quietly.
                if (this.current?.songPiece) {
                    console.info('The song piece was passed over', error?.code ?? error?.message ?? error);
                    this.go(this.step + 1);
                    return;
                }
                // A song this account may not open (plus_required, not_found) is a refusal, not a fault.
                if (error instanceof ApiError && error.status < 500) console.info('The lesson song was refused', error.code);
                else console.error('The lesson song could not open', error);
                this.songError = notHereLine(error) ?? t('course.songFailed');
            }
        },
        /** Lower or Higher: a semitone, for every exercise in this lesson from now on. */
        moveKey(direction) {
            setLessonKey(this.id, this.keyShift + direction).catch((error) => console.error('The key was not kept', error));
        },
        /** Skip: on past a sung step. Skipping the scored one ends the lesson without stars (nothing lost). */
        skip() {
            // A song piece's Skip goes straight to the lesson's end, and isn't a skipped lesson (the drill was its measure).
            if (this.current?.songPiece) {
                count('song_piece_skipped');
                this.go(this.step + 1);
                return;
            }
            if ((this.current.kind === 'play' || (this.registered && isScored(this.current.kind))) && !this.result) this.skipped = true;
            this.go(this.step + 1);
        },
        /** A run with the mic: its time counts toward the week's goal at once. */
        practised(seconds) {
            this.guiding = false; // a guided take has ended: back to the kept result
            if (this.entry?.lesson.unscored) return; // the cool-down is never part of progress
            practised(seconds).catch((error) => console.error('Practice time not counted', error));
        },
        go(step) {
            if (step < 0) return;
            if (step >= this.entry.lesson.steps.length) {
                this.finish();
                return;
            }
            this.guiding = false;
            this.step = step;
            this.result = null;
            this.ran = false;
            this.error = null;
            tabStorage.set(`stackapella.lesson.${this.id}`, String(step));
            // Week one's Today line picks a free course lesson up here on a later day (js/left-off.js).
            if (!this.entry.course && !this.entry.boss && !this.entry.cooldown) lessonReached(this.id, step);
            if (this.current.kind === 'play' || (this.registered && isScored(this.current.kind))) this.skipped = false; // back on the sung step: a skip no longer stands
            if (this.current.kind === 'use') this.checkUse();
            if (this.current.songPiece) {
                count('song_piece_shown');
                // The lesson's own exercise is sung, so the lesson is kept now: leaving during the piece loses nothing, and
                // it isn't a lesson stopped in.
                if (this.keepLesson()) {
                    tabStorage.set(`stackapella.lesson.${this.id}`, '');
                    lessonEnded(this.id);
                }
            }
        },
        /**
         * A result's stars: from its percent, never under a generous first lesson's floor (`minStars`),
         * nor over a take heard first's ceiling (`maxStars`, sight-singing's Hear it first).
         */
        starsOf(result) {
            return Math.min(result.maxStars ?? 3, Math.max(starsFor({ percent: result.percent, timing: 'none' }), result.minStars ?? 0));
        },
        /** Their first song so far, for the wall's words and the next part at a lesson's end. */
        async readMySong() {
            try {
                const [{ PARTS, yourSong }] = await Promise.all([import('../your-song.js'), allWords()]);
                const song = await yourSong();
                this.mySong = song && { ...song, left: PARTS.length - song.sung.length };
            } catch (error) {
                console.error('Your first song could not be read', error);
            }
            this.mySongRead = true;
        },
        /** A part of Your first song, ready to sing: its lesson, the song's key, and the takes it's sung over. */
        async readySongPart() {
            try {
                // Never behind the switch: a part's lesson is reached only from a song already begun (Home's card, its emails).
                const [store, { SongPartEnd }, { SongMove }, { SongBars }] = await Promise.all([import('../your-song.js'), import('../components/song-part-end.js'), import('../components/song-move.js'), import('../components/song-bars.js'), loadFirstSong(), allWords()]);
                const [song, takes] = await Promise.all([store.yourSong(), store.yourTakes()]);
                const home = song?.home ?? Math.round(learning.progress.home ?? DEFAULT_HOME);
                this.songPart = markRaw({ part: partOfLesson(this.id), home, sung: song?.sung ?? null, takes, keeping: null, keepPart: store.keepPart, lineOf: store.lineOf, End: SongPartEnd, Move: SongMove, Bars: SongBars });
            } catch (error) {
                console.error('Your first song could not load', error);
            } finally {
                this.songLooked = true;
            }
        },
        /** Moved up, or left as it was: back to the step, in the song's key and over the note they've just held. */
        async songMoved() {
            await this.readySongPart();
            this.songMoving = false;
            this.$nextTick(() => this.$refs.heading?.focus({ preventScroll: true }));
        },
        /** A part sung: its line kept as theirs, and the line alone to listen back to (the lesson hears it first). */
        keepSongPart(result) {
            const { part, home, keepPart, lineOf } = this.songPart;
            const keeping = keepPart(part, lineOf(result.take, result.turnFrom), { home }).then(
                (now) => this.songPartKept(now),
                (error) => {
                    console.error('The part was not kept', error);
                    toast(t('common.didntWork'), { tone: 'error' });
                },
            );
            this.songPart = markRaw({ ...this.songPart, keeping });
            return { ...result, chart: { ...result.chart, take: lineOf(result.chart.take, result.turnFrom) } };
        },
        /** It's theirs: counted the first time, and said to the account, for the email they may have asked for. */
        songPartKept(now) {
            const { part, sung } = this.songPart;
            this.songJust = part;
            const parts = now?.sung.length ?? 0;
            if (part === 'held') count('ys_sung');
            if (part === 'held' && !sung?.length) count('ys_line'); // day 1's note couldn't make it: this is their first part
            if (parts > (sung?.length ?? 0) && parts > 1) count(`ys_part:${parts}`);
            this.songPart = markRaw({ ...this.songPart, sung: now?.sung ?? sung });
            if (account.me && parts) api.account.partEmail.sung({ song: 'first', sung: parts, next: null }).catch((error) => console.info('The next part was not told to the account', error?.message ?? error));
        },
        scored(result) {
            if (this.songPart && result.heard) result = this.keepSongPart(result);
            this.result = result;
            if (result.percent !== null || result.heard) this.takesOn = { ...this.takesOn, [this.step]: (this.takesOn[this.step] ?? 0) + 1 }; // this visit's takes, for `retries`
            if (result.percent !== null || result.heard) sangBack(); // a note scored: sung today (once a day, after the first day)
            this.tip = result.tips?.[0] ?? null;
            // Kept for a later step of this visit (its take beneath it, its result to compare).
            const { take = null, ...rest } = result;
            this.kept = { results: { ...this.kept.results, [this.step]: rest }, takes: { ...this.kept.takes, [this.step]: take ?? result.chart?.take ?? null } };
            // A Plus course's own values (a first hold's length as the learner's baseline), kept with its progress.
            if (result.personal && this.entry?.course) setCoursePersonal(this.entry.course.id, result.personal).catch((error) => console.error('Not kept', error));
            // The notes sung on pitch widen the range the course knows (unit 1 finds it as you sing); a
            // span slide's by at most a tone at either end, so one strained note can't raise every key.
            if (result.percent !== null && result.sung?.length) {
                const sung = [Math.min(...result.sung), Math.max(...result.sung)];
                noteSung(...(this.current?.exercise?.score === 'span' ? cappedWidening(learning.progress.range, sung) : sung));
            }
            if (this.entry?.boss && result.percent !== null) this.bossSaid = t('boss.said', { round: this.bossRound, percent: formatNumber(Math.round((this.bossScored / Math.max(1, this.bossTotal)) * 100)), pass: formatNumber(BOSS_PASS) });
            if (typeof result.heard === 'boolean') return; // nothing measured: no weak spot, no history
            // A song piece (js/song-pieces.js) is a song's line, not the drill: never a weak spot, never in the history.
            if (this.current?.songPiece) {
                count('song_piece_done');
                return;
            }
            remember(result).catch((error) => console.error('Not remembered', error)); // for the workout's weak spot
            // The history (scores.create): the exercise's numbers, by lesson and step.
            // The lean and the entry timing, as a take's summary keeps them (Brief F: the lean line covers lessons too).
            const lean = { tendency: typeof result.tendency === 'number' ? Math.round(result.tendency) : null, entryMs: result.entryMs ?? null, timingPercent: result.timingPercent ?? null };
            if (result.percent !== null) keepScore({ lesson: `${this.id}.${this.step}`, summary: { pitchPercent: result.percent, stars: this.starsOf(result), insights: result.insights ?? [], ...lean } }).catch((error) => console.error('Score not kept', error));
        },
        /** A registered step's end: a scored one's result, or an unscored one done. */
        registeredDone(result) {
            if (isScored(this.current.kind)) this.scored(result);
            else this.ran = true;
        },
        /** Lesson 1's note found: their held note inside its chord (chord-moment.js chordMix), on the audio clock; again stops it. */
        async hearFoundChord() {
            if (this.foundChord) return this.stopFoundChord();
            const [{ engine, unlock }, { chordMix }] = await Promise.all([import('../audio.js'), import('../components/chord-moment.js')]);
            await unlock();
            const { samples, sampleRate } = chordMix(this.noteClip, Math.round(learning.progress.home));
            const source = engine.ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(engine.playBus);
            source.onended = () => {
                if (this.foundChord === source) this.foundChord = null;
            };
            source.start(engine.ctx.currentTime + 0.03);
            this.foundChord = markRaw(source);
        },
        stopFoundChord() {
            const source = this.foundChord;
            this.foundChord = null;
            source?.stop();
        },
        async foundHome(midi, clip = null) {
            this.noteClip = clip ? markRaw(clip) : null; // in memory, for the chord moment
            if (this.songDay && this.firstSong) this.songLine = { note: midi }; // at once: on the same breath
            // Day one's note, kept on this device for day 7's "day one beside today" (js/day-one-note.js; never sent).
            if (clip) import('../day-one-note.js').then((m) => m.keepDayOne(clip, midi)).catch((error) => console.warn('Day one\'s note was not kept', error));
            await setHome(midi);
            this.ran = true;
            this.skippedHome = false;
        },
        /** Day 1 of your first song, read ahead (its song, its screens and their words), so nothing waits when the note is found. */
        async readyFirstSong() {
            try {
                const [{ SongLine }, { SongEnd }, { SongBars }, { keepPart, yourSong, yourTakes }, { heldPart }, { heldSpans, lineMix, lineSeconds, loadLine }] = await Promise.all([
                    import('../components/song-line.js'), import('../components/song-end.js'), import('../components/song-bars.js'), import('../your-song.js'), import('../held-note.js'), import('../song-line.js'), allWords(),
                ]);
                const line = await loadLine();
                this.firstSong = markRaw({ SongLine, SongEnd, SongBars, keepPart, yourSong, yourTakes, heldPart, heldSpans, lineMix, lineSeconds, line });
            } catch (error) {
                console.warn('Your first song could not load: lesson 1 goes on without it', error);
            }
        },
        /** The line heard (or stopped): their part made from the note they held, kept, and lesson 1 ends by itself. */
        async songHeard() {
            const song = this.firstSong;
            try {
                // The key is their note's, once and for all: lesson 1 sung again keeps the song's own.
                const kept = await song.yourSong();
                const home = kept?.home ?? Math.round(this.songLine.note);
                const part = song.heldPart(this.noteClip, home, song.heldSpans(song.line), song.lineSeconds(song.line));
                const now = part ? await song.keepPart('held', part, { home, made: true }) : null;
                this.songSung = (now ?? kept)?.sung ?? [];
                if (now && !kept) count('ys_line');
                if (this.songSung.length && account.me) {
                    count('ys_next_shown:end');
                    this.readEmail();
                }
            } catch (error) {
                console.error('The first song\'s part was not kept', error);
            }
            this.songAsk = !this.songSung.length; // no part: theirs to sing, at the end
            this.songLine = null;
            this.go(this.step + 1);
        },
        /** Sing my note again: their first part sung all the way through, in its own lesson. */
        singHeld() {
            navigate('/learn/first-song-held');
        },
        /** Sing the tune now: the next part, in its own lesson. */
        singPart(part) {
            count('ys_next_tap:end');
            navigate(`/learn/first-song-${part}`);
        },
        /** Email me when my next part is ready: whether to offer it, or that it's on. */
        async readEmail() {
            if (!account.me?.emailVerified) return; // it goes only to a confirmed address
            try {
                const { on, left } = (await api.account.partEmail.show()).data;
                this.songEmail = on ? 'on' : left > 0 ? 'offer' : null;
            } catch (error) {
                console.info('The next part\'s email was not offered', error?.code ?? error);
            }
        },
        async emailMe() {
            try {
                await api.account.partEmail.ask({ song: 'first', sung: this.songSung.length, next: null });
                this.songEmail = 'on';
            } catch (error) {
                console.info('The next part\'s email was not turned on', error?.code ?? error);
                toast(t('common.didntWork'), { tone: 'error' });
            }
        },
        /** Hear yourself in it: the line with their own parts in place, or stop it. */
        async hearSong() {
            if (this.songPlaying) return this.stopSong();
            hush(); // the host's line, still playing
            const song = this.firstSong;
            this.songPlaying = true;
            const [kept, takes] = await Promise.all([song.yourSong(), song.yourTakes()]);
            if (!this.songPlaying || !kept) return this.stopSong(); // stopped, or left, meanwhile
            await unlock();
            const { samples, sampleRate } = song.lineMix(song.line, kept.home, engine.sampleRate, { mine: Object.fromEntries(takes.map((take) => [take.part, take])) });
            const source = engine.ctx.createBufferSource();
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(engine.playBus);
            source.onended = () => this.stopSong();
            this.songSource = source;
            source.start(engine.ctx.currentTime + 0.05);
        },
        stopSong() {
            this.songPlaying = false;
            if (!this.songSource) return;
            this.songSource.onended = null;
            this.songSource.stop();
            this.songSource = null;
        },
        /** Skipped: go on with a typical note (DEFAULT_HOME); the lesson counts, with one star, to replay later. */
        skipHome() {
            first('f_note_skip'); // the funnel: the note skipped on this device
            this.skippedHome = true;
        },
        /**
         * The lesson's stars: from its last sung step (exercise or recording); a lesson with nothing
         * to score (learning, practising in a song) is done when it's done. Null when that step couldn't be heard.
         */
        lessonSung() {
            const steps = this.entry.lesson.steps;
            const scoredAt = lastScoredAt(steps); // a song piece after it never sets the stars (js/song-pieces.js)
            // The last scored step's own result, kept by scored(): a step after it (a selfcheck, a learn card)
            // clears this.result as it opens, and the lesson's stars are still that step's.
            const result = scoredAt >= 0 ? this.kept.results[scoredAt] ?? (this.step === scoredAt ? this.result : null) : null;
            const scored = scoredAt >= 0;
            const percent = result?.percent ?? null;
            if (scored && percent === null) return null;
            // The combo bonus: notes lit in runs of 10 or more.
            return { scored, result, percent, stars: scored ? Math.max(1, this.starsOf(result)) : this.skippedHome ? 1 : 3, bonus: scored ? result?.comboBonus ?? 0 : 0 };
        },
        /**
         * The lesson kept (its stars, XP and counts), once a run: before its song piece, else at its end. Sung again after that
         * (Back from the piece) and better, only what's new is added. Null when it couldn't be heard: nothing to keep.
         */
        keepLesson() {
            const sung = this.lessonSung();
            const had = this.saved;
            if (!sung) return had;
            if (had && sung.stars <= had.sung.stars && (sung.percent ?? 0) <= (had.sung.percent ?? 0)) return had;
            const { percent, stars, bonus } = sung;
            // As they were before this lesson: read first, since finishLesson changes the progress at once.
            const before = had ? had.before : this.courseProgress.lessons[this.id]?.stars ?? 0;
            const firstToday = had ? had.firstToday : !((learning.progress.xp?.days?.[dayOf()] ?? 0) > 0); // no lesson finished yet today (slice 2's Streak!)
            const finished = finishLesson(this.id, { percent, stars: Math.max(stars, had?.sung.stars ?? 0), bonus, again: had ? { stars: had.sung.stars, bonus: had.sung.bonus } : null });
            this.saved = {
                sung,
                before,
                firstToday,
                outcome: had ? Promise.all([had.outcome, finished]).then(([a, b]) => ({ ...b, xp: a.xp + b.xp, levelledUp: a.levelledUp || b.levelledUp, newBest: a.newBest || b.newBest })) : finished,
            };
            return this.saved;
        },
        async finish() {
            if (this.entry.boss) return this.finishBossRound();
            // Unscored (the cool-down): no stars, XP, progress or celebration, just its own last line.
            if (this.entry.lesson.unscored) {
                tabStorage.set(`stackapella.lesson.${this.id}`, '');
                this.done = { unscored: true };
                this.$nextTick(() => this.$refs.heading?.focus({ preventScroll: true }));
                return;
            }
            const kept = this.keepLesson();
            tabStorage.set(`stackapella.lesson.${this.id}`, '');
            lessonEnded(this.id);
            if (!kept) {
                // Couldn't hear: it earns nothing and costs nothing (the stars kept stay as they were).
                this.done = { stars: 0, xp: 0, unheard: true, skipped: this.skipped, tip: null };
                this.$nextTick(() => this.$refs.heading?.focus({ preventScroll: true }));
                return;
            }
            const { before, firstToday, sung: { scored, result, percent } } = kept;
            const outcome = await kept.outcome;
            // The detour's song finished (its part's last lesson, the whole song): counted, and its way back stays on this end.
            if (inDetour({ lessonId: this.id }, this.detourOpen) && this.entry.unit.lessons?.at(-1)?.id === this.id) {
                detourDone();
                this.detourFinished = true;
            }
            const unit = this.entry.unit;
            this.done = {
                label: scored ? result?.label ?? null : null, // a course measure's name for the percent
                ...outcome,
                tip: typeof this.tip === 'string' ? this.tip : null,
                word: levelWord(outcome.stars, percent ?? 100),
                line: endLine({ stars: outcome.stars, before, scored }),
                fresh: outcome.stars >= 2,
                percent, // serious mode's heading: the measure, not the stars
                first: before === 0, // its first stars: a unit or a course may be finished by it (results.js endCase)
                streak: courseRules.streak ? daysInARow(learning.progress) : 0, // a course without streaks shows none
                streakNew: firstToday, // the day's first lesson end: game mode's Streak! bursts over the streak chip, once
                place: unit.lessons.findIndex((l) => l.id === this.id) + 1,
                total: unit.lessons.length,
                unit: this.entry.unitIndex + 1, // game mode's stage clear names the unit and the lesson
                sharpened: !!this.sharpen && !this.sharpen.nextId, // a Sharpen up session's last lesson
            };
            this.chime(outcome.stars);
            // A level, or the unit (or the whole course) finished for the first time: the special sound, after the stars.
            const unitDone = before === 0 && unit.lessons.at(-1)?.id === this.id;
            if (outcome.levelledUp || unitDone) playSound('special');
            // Game mode: a unit's stage clear (docs/game-feel-plan.md, slice 2), its card over the results and, with Game
            // sounds, its own chip fanfare; a level that came with it is on the card (its own cue plays in the tally).
            if (unitDone && effect('titles') && !this.sharpen) {
                this.titleCard = { unit: this.entry.unitIndex + 1, lesson: this.done.place, unitTitle: localized(unit.title), lessonTitle: localized(this.entry.lesson.title), colour: this.color, clear: true, level: outcome.levelledUp ? outcome.level.level : null, ms: clearMs() };
                cue('stageClear');
            }
            // Earned just now: a small celebration for 2 stars, the full burst for 3, as the stars land.
            if (outcome.stars >= 2) this.$nextTick(() => celebrateAt(outcome.stars, this.$refs.end?.starsEl() ?? this.$refs.noteResult?.$el ?? null));
            // Once, at the end of the first lesson, for a signed-in learner: where they came from.
            this.askHeard = !!account.me && !account.me.heardFrom && this.entry.lesson.findsHome;
            this.$nextTick(() => {
                if (this.$refs.end) this.$refs.end.focus();
                else this.$refs.heading?.focus({ preventScroll: true });
                renameScreen();
            });
        },
        /** "How did you hear about Stackapella?": once per person, one tap. */
        async saveHeard(value) {
            this.askHeard = false;
            try {
                account.me = (await api.account.update({ heardFrom: value })).data;
            } catch (error) {
                console.warn('heardFrom not saved', error);
            }
        },
        replay() {
            this.reset();
        },
        /**
         * A boss's note counts by step (docs/boss-round-plan.md): an exercise's notes, or its song's part's phrases, so
         * the bar and the score weigh each round by its notes before it's sung. A song that won't load counts one note.
         */
        async loadBossNotes() {
            const entry = this.entry;
            this.bossNotes = null;
            if (!entry?.boss) return;
            const counts = await Promise.all(entry.lesson.steps.map(async (step) => {
                const exercise = step.exercise;
                if (!exercise?.song) return Math.max(1, exercise?.notes?.length ?? 1);
                try {
                    return Math.max(1, songExercise(await loadTemplate(exercise.song.template), exercise, { listen: false }).exercise.notes.length);
                } catch (error) {
                    console.info('A boss song\'s notes could not be counted', error?.message ?? error);
                    return 1;
                }
            }));
            if (this.entry === entry) this.bossNotes = counts;
        },
        /** Into the boss's first round, from its intro (always round 1: a reload mid-round lost the rounds before it). */
        bossStart() {
            this.bossStarted = true;
            if (this.step !== 0) this.go(0);
            this.$nextTick(() => this.$refs.heading?.focus({ preventScroll: true }));
        },
        /** Again, from its end: straight into the first round (the intro's been seen). */
        bossAgain() {
            this.reset();
            this.bossStart();
        },
        /**
         * A boss's end: every round's percent, weighted by its notes, as one (none when a round was skipped or not heard:
         * it doesn't count, and nothing's lost); 80% beats it. Kept with no stars; game mode's fanfare on a win.
         */
        async finishBossRound() {
            tabStorage.set(`stackapella.lesson.${this.id}`, '');
            const skipped = this.bossSteps.some((i) => !(i in this.kept.results));
            const percent = skipped ? null : bossPercent(this.bossSteps.map((i) => ({ percent: this.kept.results[i].percent ?? null, notes: this.bossNotes?.[i] ?? 1 })));
            if (percent === null) this.done = { boss: true, counted: false, skipped };
            else {
                const outcome = await finishBoss(this.entry.unit.id, percent);
                this.done = { boss: true, counted: true, percent, ...outcome };
                // The boss stage's win: its fanfare and the full burst. The calm review has none.
                if (outcome.beaten && effect('boss')) {
                    cue('stageClear');
                    this.$nextTick(() => celebrateAt(3, this.$refs.bossEnd?.$el ?? null));
                }
            }
            this.$nextTick(() => this.$refs.bossEnd?.focus());
        },
        /** The take's result: play the exercise again, from the tap. */
        playAgain() {
            this.result = null;
            this.$nextTick(() => this.$refs.exercise?.start());
        },
        /** A take with the guide singing too, over the kept result (it stays, and so does going on). */
        singWithGuide() {
            this.guiding = true;
            this.$nextTick(() => this.$refs.exercise?.singWithGuide());
        },
        /** The stars' chime, a note for each, rising (on the audio clock, as the stars appear). */
        chime(stars) {
            starsSound(stars, 0.35 + (stars - 1) * 0.3);
        },
        /**
         * A lesson's step reached, anonymous: fs_r:<lessonId>.<step> in the free course (where 4-words' 12 starts and 1
         * finish were lost), cs_r:<lessonId>.<step> in any other; once per step each time the lesson is run, kept for the
         * tab so coming back from Sing doesn't count again.
         */
        /** lesson_start and the course's start, once this run, when the lesson opens (never behind the wall). */
        countStart() {
            if (!this.startPending || !this.entry) return;
            this.startPending = false;
            count('lesson_start'); // a lesson begun, not one come back to from Sing
            countFor(this.entry.course ? 'pl_s' : 'fl_s', this.entry.course ? this.entry.course.id : this.entry.lesson.id); // by course, or the free course's lesson
            if (this.entry.course) countFor('cl_s', this.entry.lesson.id); // any other course's lesson, by its own id
            // The first lesson begun in an app's own browser (Instagram, Facebook and the like), where the mic often can't open.
            if (!this.entry.course && this.entry.unitIndex === 0 && this.entry.unit.lessons[0]?.id === this.entry.lesson.id && this.inApp) count('l1_inapp');
        },
        reachStep(index) {
            const entry = this.entry;
            if (!entry || entry.boss || entry.cooldown || index === null || index === undefined) return;
            if (this.needsAccount !== false) return; // behind the wall, or not yet known: counted when it opens
            const key = `stackapella.lesson.${this.id}.reached`;
            const reached = (tabStorage.get(key) ?? '').split(',').filter(Boolean);
            if (reached.includes(String(index))) return;
            tabStorage.set(key, [...reached, index].join(','));
            countFor(entry.course ? 'cs_r' : 'fs_r', `${entry.lesson.id}.${index}`);
        },
        /** "Use it": done once the lesson's song has been sung in (for a while) or recorded. */
        async checkUse() {
            const step = this.current;
            const { loadProjects, projects } = await projectsStore();
            await loadProjects();
            const project = projects.all.find((p) => p.course?.lessonId === this.id && p.template?.id === step.template);
            this.used = !!project && ((project.practice?.sungSeconds ?? 0) >= SONG_USED_SECONDS || !!project.recorded);
        },
        /** Back to the course from a lesson's end with a next lesson: the course page, never a second copy of it. */
        backToMap() {
            if (this.sharpen) return this.leave();
            backTo(this.courseHome);
        },
        continueOn() {
            if (this.completeEnd && !this.next && !this.sharpen) return this.backToMap(); // its button says Back to the course
            if (this.sharpen) sharpenOn(this.id); // the session moves on (or ends, with the course page next)
            navigate(this.next ? `/learn/${this.next.id}` : this.entry?.course ? this.courseHome : '/');
        },
        /** A record step's song id: its template's, or a Plus course's own song's (`courseSong`, songs/<id>.json; course_check holds its id to the file name). */
        songIdOf: (step) => step.template ?? step.courseSong?.replace(/^.*\/|\.json$/g, ''),
        /** A record step's song: a template, or one in the Plus course's own folder (course_check checks it). */
        async stepSong(step) {
            if (!step.courseSong) return loadTemplate(step.template);
            const file = learning.catalogue.find((c) => c.id === this.entry.course?.id)?.file ?? '';
            const response = await fetch(`/course/plus/${file.replace(/[^/]*$/, '')}${step.courseSong}`);
            if (!response.ok) throw new Error(`The course's song could not load (${response.status})`);
            return validateTemplate(await response.json());
        },
        /** The course's own copy of the song, made once per lesson and reopened after. */
        /**
         * The line under a song step's Open in Sing: how the part fits you ("Alto fits your range", "... sung an
         * octave lower"), as the lesson's copy has it, or will when it's made. Nothing for a copy made before
         * songs opened in your key (it kept the printed key), or with nothing known of your voice yet.
         */
        async loadFitLine() {
            this.fitLine = '';
            const step = this.current;
            if (!step || (step.kind !== 'use' && step.kind !== 'record') || step.part === 'all' || (!step.template && !step.courseSong)) return;
            const lessonId = this.id;
            try {
                const { loadProjects, projects } = await projectsStore();
                await loadProjects();
                const existing = projects.all.find((p) => p.course?.lessonId === lessonId && p.template?.id === this.songIdOf(step));
                const template = await this.stepSong(step);
                const key = [step.part].flat()[0];
                const fit = existing ? existing.course?.fit ?? null : (await realKeyFit(template, key, knownRange())) ?? songFit(template, key, knownRange(), learning.progress.home ?? null);
                const part = template.parts.find((p) => p.key === key);
                if (!fit || !part || this.id !== lessonId || this.current !== step) return;
                const words = fit.real ? FIT_WORDS.real : !fit.fits ? FIT_WORDS.closest : fit.octave < 0 ? FIT_WORDS.lower : fit.octave > 0 ? FIT_WORDS.higher : FIT_WORDS.fits;
                this.fitLine = t(words, { part: templatePartName(part) });
            } catch (error) {
                console.info('The song step\'s key line was left out', error?.message ?? error);
            }
        },
        /** The unit song's title or line in the singer's language: game mode's own where it has them. */
        /** The offer's words: game mode's door to a song stage, the calm line, or a guest's account ask, all in the song's name. */
        songOfferLine(field) {
            const o = this.songOffer;
            if (!o) return '';
            if (o.guest) return { title: t('songCourse.offer.guest.title', { song: o.title }), text: t('songCourse.offer.guest.text'), button: t('wrap.makeAccount') }[field];
            if (game()) return { title: t('songCourse.offer.game.title', { song: o.title }), text: t('songCourse.offer.game.text'), button: t('songCourse.offer.game.open') }[field];
            return { title: t('songCourse.offer.title', { song: o.title }), text: t('songCourse.offer.text'), button: t('songCourse.offer.open') }[field];
        },
        /** The detour: the song's course in the part they sang, on the step after their line (a guest makes an account first). */
        async openSongOffer() {
            const offer = this.songOffer;
            if (!offer) return;
            this.songOfferOpening = true;
            try {
                const entry = await loadSongCourse({ template: offer.template });
                const target = entry ? detourTarget(learning.courses[entry.id], offer) : null;
                if (!target) throw new Error('No song course lesson for the offer');
                startDetour({ from: this.id, courseId: entry.id, template: offer.template, part: offer.part }, target);
                count(offer.guest ? 'song_offer_ask_open' : 'song_offer_open');
                navigate(offer.guest ? signUpFor('library', `/learn/${target.lessonId}`) : `/learn/${target.lessonId}`);
            } catch (error) {
                console.error('The song offer did not open', error);
                toast(t('course.songFailed'), { tone: 'error' });
            } finally {
                this.songOfferOpening = false;
            }
        },
        /** Another lesson (or the first): the detour read again, and its line said once on its first lesson. */
        readDetour() {
            this.detourOpen = detour();
            this.detourFinished = false;
            this.detourLine = sayLineOnce(this.id);
        },
        /** A guest's Not now: the ask's own rules (asks.js), and the line goes. */
        songOfferNotNow() {
            askNotNow('acct_song');
            count('song_offer_ask_not');
            this.songOfferGone = true;
        },
        /** Back to the course: the detour ends, the course keeps its place. */
        backToCourse() {
            if (!this.detourFinished) detourBack();
            this.detourOpen = null;
            navigate('/learn');
        },
        unitSongLine(field) {
            const s = this.unitSong;
            return localized((game() && s.game?.[field]) || s[field]);
        },
        /** Opens the unit's song: its part (the tune, or the part named), in the singer's key, straight in Sing along. */
        async openUnitSong() {
            this.unitSongOpening = true;
            this.error = null;
            try {
                const project = await unitSongProject(this.unitSong, { lessonId: this.id, unitId: this.entry.unit.id, place: this.unitSong.place });
                navigate(`/p/${project.id}/sing`);
            } catch (error) {
                console.error("The unit's song could not open", error);
                this.error = t('course.songFailed');
            } finally {
                this.unitSongOpening = false;
            }
        },
        async courseProject() {
            const { loadProjects, projects, startFromTemplate } = await projectsStore();
            await loadProjects();
            const step = this.current;
            const existing = projects.all.find((p) => p.course?.lessonId === this.id && p.template?.id === this.songIdOf(step));
            if (existing) return existing;
            const template = await this.stepSong(step);
            const focusKey = step.part === 'all' ? partsFor(template, step.singers)[0].key : [step.part].flat()[0];
            // Hillel, 2026-11-02: the song opens in the singer's key (docs/song-keys-plan.md), the same rule as
            // song courses; kept as chosen so Sing doesn't fit it again, and Lower and Higher still move it.
            // A part with a real voice keeps the song's own key when the singer's range covers it within two
            // semitones (real-key.js, Hillel: "Prefer the real key").
            const fit = (await realKeyFit(template, focusKey, knownRange())) ?? songFit(template, focusKey, knownRange(), learning.progress.home ?? null);
            return startFromTemplate(template, { singers: step.singers, focusKey, transpose: fit?.transpose ?? 0, keyChosen: true, course: { lessonId: this.id, fit } });
        },
        async openSong() {
            this.error = null;
            try {
                const project = await this.courseProject();
                tabStorage.set(`stackapella.lesson.${this.id}`, String(this.step));
                navigate(`/p/${project.id}/sing`);
            } catch (error) {
                console.error('The lesson song could not open', error);
                this.error = t('course.songFailed');
            }
        },
        /** A recording step: the part (or every part) has a take, scored against its notes. */
        async checkRecording() {
            const step = this.current;
            this.checking = true;
            try {
                const { loadProjects, projects, takesOf } = await projectsStore();
                await loadProjects();
                const project = projects.all.find((p) => p.course?.lessonId === this.id && p.template?.id === this.songIdOf(step));
                if (!project) return;
                const { parts, template, takes } = await takesOf(project.id);
                // `part`: one part, a list of them (Stack the tag's lead and baritone), or 'all'.
                const wanted = parts.filter((p) => p.templatePartKey && (step.part === 'all' || [step.part].flat().includes(p.templatePartKey)));
                if (!wanted.length || wanted.some((p) => !takes.get(p.id))) {
                    this.result = { percent: null, noTake: true };
                    return;
                }
                // The parts that could be heard, averaged; none heard is "couldn't hear", never 0%.
                const percents = [];
                for (const part of wanted) {
                    const samples = takes.get(part.id);
                    const notes = template.parts.find((tp) => tp.key === part.templatePartKey).guide.notes;
                    const track = await trackInWorker(samples, part.sampleRate);
                    const { scoreTake } = await import('../scoring.js'); // on use: lesson 1's first screen never scores
                    const score = scoreTake(track, notes, { beatSeconds: 60 / template.tempo, startSeconds: part.offsetSeconds + (part.nudgeSeconds || 0), transpose: project.transpose || 0, strictness: this.strictness, timing: 'none' });
                    if (score.status === 'scored') percents.push(score.percent);
                    if (score.status === 'scored' && !this.tip) this.tip = score.tips?.[0] ?? null;
                }
                this.result = { percent: percents.length ? Math.round(percents.reduce((a, b) => a + b, 0) / percents.length) : null };
            } catch (error) {
                console.error('The recording could not be checked', error);
                toast(t('course.checkFailed'), { tone: 'error' });
            } finally {
                this.checking = false;
            }
        },
    },
};
