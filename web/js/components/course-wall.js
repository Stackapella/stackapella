// The course's account wall (Hillel, 2026-11-06: a free account "after lesson 1 of any course"), one
// component wherever a guest meets it: a lesson past the first (learn.js), the course map's picked
// lesson and a course's page (`compact`). It says what comes with the account (their stars, their note,
// their place in the course, every lesson of every course) and that it's free with no card, never a
// price, a countdown or a second loud frame. Counted as the course's account ask, acct_course: shown once
// a device, yes on any way in, and Back to the course (under Not now, since the UX review) as its Not now. A wall, not a nudge: it isn't the
// ledger's ask of the day, but while it's up no other account ask shows (js/asks.js wallUp: one at a time).
//
// Google and Apple are on the wall itself, the email way a link to sign-up, so a guest is one tap from an account
// rather than a page away (wall1's arm b, for everyone since Hillel's "Stop both, decide", 2026-11-12; docs/decisions.md).

import { markRaw } from 'vue';
import { localized, t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { account, providerSignIn } from '../stores/account.js';
import { learning } from '../stores/learning.js';
import { askNot, askShown, askYes } from '../funnel.js';
import { midiName } from '../dsp.js';
import { Icon } from './icon.js';
import { game } from '../skin.js';
import { addTomorrow, nextUpLine, nextUpWhy, sendMyselfTheLink } from '../next-up.js';
import { easyRange } from '../results.js';
import { partKeysFor } from '../listening.js';
import { countUnitSong, unitSongProject } from '../unit-song.js';
import { count } from '../usage.js';
import { toast } from './ui.js';
import { TomorrowCalendar } from './tomorrow-calendar.js';
import { wallDown, wallUp } from '../asks.js';
import { SongBars } from './song-bars.js';

const PROVIDERS = { google: tk('auth.google'), apple: tk('auth.apple') };

/**
 * Their own note, as lesson 1 kept it on this device (js/day-one-note.js: the last seconds of the held note, never sent),
 * played inside its chord (Hillel, 2026-12-14: "should we play the chord instead?"): lesson 1's chord moment mix, their
 * note with the two guide voices around it (chord-moment.js chordMix), on the audio clock, its bars filling as it sounds.
 * Only where there's a take; nothing stands in for one.
 */
const WallTake = {
    components: { Icon },
    props: { take: { type: Object, required: true } },
    setup: () => ({ midiName }),
    data: () => ({ playing: false, at: 0 }),
    computed: {
        seconds: (vm) => vm.take.samples.length / vm.take.sampleRate,
        length: (vm) => `0:${String(Math.max(1, Math.round(vm.seconds))).padStart(2, '0')}`, // i18n-ignore: a time
        /** The take's loudness in 32 bars, the quietest a third of the tallest's height. */
        bars() {
            const { samples } = this.take;
            const per = Math.max(1, Math.floor(samples.length / 32));
            const peaks = Array.from({ length: 32 }, (_, i) => {
                let most = 0;
                for (let j = i * per; j < Math.min(samples.length, (i + 1) * per); j += 8) most = Math.max(most, Math.abs(samples[j]));
                return most;
            });
            const top = Math.max(...peaks) || 1;
            return peaks.map((p) => 0.3 + 0.7 * (p / top));
        },
    },
    template: `
        <div class="card flex items-center gap-4 p-4" data-wall-take>
            <button type="button" class="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-ink" :aria-label="playing ? t('courses.wall.takeStop') : t('courses.wall.takePlay')" data-wall-take-play @click="toggle"><Icon :name="playing ? 'stop' : 'play'" :size="20" /></button>
            <div class="min-w-0 flex-1 space-y-2">
                <p class="flex items-baseline justify-between gap-3"><span class="font-semibold text-cream" translate="no">{{ t('courses.wall.takeChord', { note: midiName(take.note) }) }}</span><span class="text-sm tabular-nums text-muted">{{ length }}</span></p>
                <div class="flex h-7 items-center gap-[3px]" aria-hidden="true" data-wall-take-bars><span v-for="(h, i) in bars" :key="i" class="flex-1 rounded-sm" :class="(i + 0.5) / bars.length <= at ? 'bg-accent' : 'bg-accent/30'" :style="{ height: Math.round(h * 100) + '%' }" :data-played="(i + 0.5) / bars.length <= at ? '' : null"></span></div>
            </div>
        </div>`,
    unmounted() {
        this.stop();
    },
    methods: {
        async toggle() {
            if (this.playing) return this.stop();
            const [{ engine, unlock }, { chordMix }] = await Promise.all([import('../audio.js'), import('./chord-moment.js')]);
            await unlock();
            const ctx = engine.ctx;
            const source = ctx.createBufferSource();
            const { samples, sampleRate } = chordMix(this.take, this.take.note); // the take's own length: the bars fill over it
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(engine.playBus);
            const start = ctx.currentTime + 0.03;
            source.onended = () => this.stop(true);
            source.start(start);
            this.source = source;
            this.playing = true;
            // The bars follow the audio clock (drawing only: what sounds is scheduled above).
            const follow = () => {
                this.at = Math.min(1, Math.max(0, (ctx.currentTime - start) / this.seconds));
                if (this.playing) this.frame = requestAnimationFrame(follow);
            };
            this.frame = requestAnimationFrame(follow);
        },
        /** Stopped (or `ended`: heard to its end, the bars left full). */
        stop(ended = false) {
            cancelAnimationFrame(this.frame);
            if (this.source) {
                this.source.onended = null;
                if (!ended) this.source.stop();
                this.source = null;
            }
            this.playing = false;
            this.at = ended ? 1 : 0;
        },
    },
};

export const CourseWall = {
    components: { Icon, SongBars, TomorrowCalendar, WallTake },
    setup: () => ({ PROVIDERS, navigate, addTomorrow, sendMyselfTheLink }), // navigate: the template's sign-in link (Sentry, 2026-11-10: it wasn't there)
    props: {
        course: { type: Object, default: null }, // a course from the catalogue, or null for the free course
        lessonId: { type: String, required: true }, // the lesson it opens, to come back to after sign-up
        home: { type: String, default: '' }, // Back to the course's address (the lesson page only)
        // Their first song under way (docs/first-song-plan.md): { song, sung: ['held'], tune: true while part 2 may be sung first }.
        // The same wall in the song's words: their own bar, what the account saves, and the tune under Not now.
        yourSong: { type: Object, default: null },
        compact: Boolean, // the course map's card and a course's page: the heading, the keeps and the way in
        level: { type: Number, default: null }, // its heading's level where the page's outline needs another (Home: 2, under the lesson's h1)
        place: { type: String, required: true, validator: (v) => ['home', 'lesson', 'map', 'page'].includes(v) }, // where it was met, for the counts
    },
    template: `
        <!-- The lesson page's wall, in Hillel's design (2026-12-14, "let's improve the design of the screen"): no card of its
             own, a large title and one line, their own note to play back where lesson 1 kept it, the account's ways in as
             full-width buttons (the first provider the one primary), Sign in centred, and under a hairline a quiet way out
             which opens the ways back for later as two cards and the way on without an account. -->
        <!-- Design 2 (2026-12-15): on a wide screen, what the account keeps on the left (their note, range and parts, their place,
             their take: real data only) and the ways in as a card on the right, the quiet way out under it. -->
        <section v-if="!compact" class="mx-auto grid w-full max-w-[30rem] gap-7 md:max-w-[60rem] md:grid-cols-2 md:items-center md:gap-14" :aria-labelledby="uid" data-needs-account data-wall-full>
            <div class="flex min-w-0 flex-col gap-7">
            <div class="space-y-2.5">
                <component :is="'h' + (level ?? 2)" :id="uid" class="t-title text-cream [text-wrap:balance]">{{ yourSong ? (yourSong.sung.length > 1 ? t('yourSong.wall.titleMany') : t('yourSong.wall.title')) : take ? t('courses.wall.titleVoice') : t('courses.wall.title') }}</component>
                <p v-if="yourSong" class="text-[17px] leading-normal text-muted [text-wrap:pretty]" data-wall-your-song>{{ yourSong.sung.length > 1 ? t('yourSong.wall.lineMany') : t('yourSong.wall.line') }}</p>
                <p v-else class="text-[17px] leading-normal text-muted [text-wrap:pretty]">{{ line }}</p>
            </div>
            <SongBars v-if="yourSong" :sung="yourSong.sung" :song="yourSong.song" mine />
            <ul v-if="kept && !yourSong" class="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel" data-wall-kept>
                <li class="flex items-center gap-3.5 px-4 py-3.5"><span class="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-[13px] font-extrabold text-ink" translate="no" aria-hidden="true">{{ kept.note }}</span><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('courses.wall.keptNote') }}</span><span class="block text-[13px] text-muted" translate="no">{{ kept.detail }}</span></span></li>
                <li v-if="kept.next" class="flex items-center gap-3.5 px-4 py-3.5"><span class="grid size-11 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-strong" aria-hidden="true"><Icon name="arrow" :size="18" class="rtl:-scale-x-100" /></span><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('courses.wall.keptPlace') }}</span><span class="block text-[13px] text-muted" translate="no" data-wall-next>{{ kept.next }}</span></span></li>
            </ul>
            <WallTake v-if="take && !yourSong" :take="take" />
            </div>
            <div class="flex min-w-0 flex-col gap-3">
            <div class="flex flex-col gap-3 md:rounded-3xl md:border md:border-line md:bg-panel md:p-7" data-wall-providers>
                <p class="hidden text-lg font-semibold text-cream md:block">{{ t('courses.wall.createFree') }}</p>
                <template v-if="inline">
                    <button v-for="(p, i) in providers" :key="p" type="button" class="w-full justify-center" :class="i === 0 ? 'btn-primary' : 'btn-secondary'" :data-wall-provider="p" @click="provider(p)">{{ t(PROVIDERS[p]) }}</button>
                    <a :href="signUp" class="btn-secondary w-full justify-center" data-needs-account-yes @click.prevent="yes()">{{ t('courses.wall.emailButton') }}</a>
                </template>
                <a v-else :href="signUp" class="btn-primary w-full justify-center" data-needs-account-yes @click.prevent="yes()">{{ t('wrap.makeAccount') }}</a>
                <p class="text-center text-sm text-muted">{{ t('courses.wall.haveAccount') }} <a :href="signIn" class="link inline-flex min-h-11 items-center font-semibold" data-wall-sign-in @click.prevent="navigate(signIn)">{{ t('courses.wall.signInLink') }}</a></p>
            </div>
            <div class="flex flex-col gap-2 pt-6" data-wall-foot>
                <!-- What waits, named (docs/retention-plan.md, idea 2): the lesson this wall opens, over the quiet way out. -->
                <p v-if="nextUp && !yourSong && !kept?.next" class="text-center text-[13px] text-muted" translate="no" data-wall-next>{{ nextUp }}</p>
                <button type="button" class="link-quiet inline-flex min-h-11 items-center gap-1 self-center" :aria-expanded="later ? 'true' : 'false'" :aria-controls="uid + '-later'" data-wall-not-now @click="later = !later">{{ t('courses.wall.notRightNow') }}<Icon name="chevron" :size="16" class="transition-transform" :class="later ? 'rotate-180' : ''" /></button>
                <div v-if="later" :id="uid + '-later'" class="flex flex-col gap-3" data-wall-later>
                    <div class="grid gap-2.5 min-[480px]:grid-cols-2" data-wall-back>
                        <button v-if="canShare" type="button" class="card flex min-h-11 flex-col items-start gap-1 p-4 text-left" data-wall-send @click="sendMyselfTheLink(lessonId)"><span class="font-semibold text-cream">{{ t('courses.wall.sendLink') }}</span><span class="text-sm text-muted">{{ t('courses.wall.sendDetail') }}</span></button>
                        <TomorrowCalendar card place="wall" :lesson-id="lessonId" :free="!course" />
                    </div>
                    <!-- Unit 1's song (retention row 8, idea 4): a minute inside a real song first, the free course's full wall only. -->
                    <p v-if="yourSong?.tune" class="flex justify-center"><button type="button" class="link inline-flex min-h-11 items-center" data-wall-tune @click="singTune">{{ t('yourSong.wall.tuneFirst') }}</button></p>
                    <p v-else-if="song" class="flex justify-center" data-wall-song><button type="button" class="link inline-flex min-h-11 items-center" :disabled="songOpening" data-wall-song-open @click="singSong">{{ t('courses.wall.songFirst') }}</button></p>
                    <a v-if="home" :href="home" class="link-quiet inline-flex min-h-11 items-center self-center text-sm" data-needs-account-not @click.prevent="notNow">{{ t('courses.wall.withoutAccount') }}</a>
                </div>
                <p v-if="kept" class="text-center text-[13px] text-muted" data-wall-stays>{{ t('courses.wall.staysHere') }}</p>
            </div>
            </div>
        </section>
        <section v-else :class="compact ? 'space-y-3' : 'card space-y-5 p-6'" :aria-labelledby="uid" data-needs-account>
            <component :is="'h' + (level ?? (compact ? 3 : 2))" :id="uid" class="font-semibold text-cream" :class="compact ? 'text-base' : 'text-xl'">{{ yourSong ? (yourSong.sung.length > 1 ? t('yourSong.wall.titleMany') : t('yourSong.wall.title')) : t('courses.wall.title') }}</component>
            <SongBars v-if="yourSong" :sung="yourSong.sung" :song="yourSong.song" mine />
            <p v-if="yourSong" class="text-cream" data-wall-your-song>{{ yourSong.sung.length > 1 ? t('yourSong.wall.lineMany') : t('yourSong.wall.line') }}</p>
            <!-- What waits, named (docs/retention-plan.md, idea 2): the lesson this wall opens. -->
            <p v-if="nextUp && !yourSong" class="text-sm text-cream" translate="no" data-wall-next>{{ nextUp }}</p>
            <p v-if="nextWhy && !yourSong" class="text-sm text-muted" translate="no" data-wall-next-why>{{ nextWhy }}</p>
            <ul v-if="!yourSong" class="space-y-2" data-wall-keeps>
                <li v-for="keep in keeps" :key="keep" class="flex items-start gap-2.5 text-sm text-cream"><Icon name="check" :size="16" class="mt-0.5 shrink-0 text-good" />{{ keep }}</li>
            </ul>
            <p class="text-sm text-muted">{{ t('courses.wall.free') }}</p>
            <div v-if="inline" class="flex flex-col gap-2.5" :class="compact ? '' : 'max-w-sm'" data-wall-providers>
                <button v-for="p in providers" :key="p" type="button" class="btn-primary w-full justify-center" :data-wall-provider="p" @click="provider(p)">{{ t(PROVIDERS[p]) }}</button>
                <a :href="signUp" class="link inline-flex min-h-6 items-center self-start text-sm" data-needs-account-yes @click.prevent="yes()">{{ t('courses.wall.email') }}</a>
            </div>
            <div v-else class="flex flex-wrap items-center gap-x-5 gap-y-3">
                <a :href="signUp" class="btn-primary" :class="compact ? 'w-full justify-center' : ''" data-needs-account-yes @click.prevent="yes()">{{ t('wrap.makeAccount') }}</a>
            </div>
            <!-- One way to continue above (the consultant's UX review, item 2); under a hairline, Sign in for someone with an
                 account, and Not now, which opens the gentler ways in place: a song first, back to the course (its
                 acct_course Not now, counted as before). The full wall's way back for later shows at once, on phones too
                 (docs/coming-back-plan.md, Now 1): Send myself the link where there's a share sheet, beside Add tomorrow to
                 my calendar. -->
            <div class="space-y-2 border-t border-line pt-3" data-wall-foot>
                <TomorrowCalendar v-if="!compact" place="wall" :lesson-id="lessonId" :free="!course" data-wall-back>
                    <button v-if="canShare" type="button" class="link inline-flex min-h-11 items-center" data-wall-send @click="sendMyselfTheLink(lessonId)">{{ t('courses.wall.sendLink') }}</button>
                </TomorrowCalendar>
                <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-sm">
                    <a :href="signIn" class="link inline-flex min-h-11 items-center" data-wall-sign-in @click.prevent="navigate(signIn)">{{ t('courses.wall.signIn') }}</a>
                    <button type="button" class="link-quiet inline-flex min-h-11 items-center gap-1" :aria-expanded="later ? 'true' : 'false'" :aria-controls="uid + '-later'" data-wall-not-now @click="later = !later">{{ t('courses.wall.notNow') }}<Icon name="chevron" :size="16" class="transition-transform" :class="later ? 'rotate-180' : ''" /></button>
                </div>
                <div v-if="later" :id="uid + '-later'" class="flex flex-col items-start gap-1 text-sm" data-wall-later>
                    <!-- Unit 1's song (retention row 8, idea 4): a minute inside a real song first, the free course's full wall only. -->
                    <p v-if="yourSong?.tune" class="flex items-center"><button type="button" class="link inline-flex min-h-11 items-center" data-wall-tune @click="singTune">{{ t('yourSong.wall.tuneFirst') }}</button></p>
                    <p v-else-if="song" class="flex items-center" data-wall-song><button type="button" class="link inline-flex min-h-11 items-center" :disabled="songOpening" data-wall-song-open @click="singSong">{{ t('courses.wall.songFirst') }}</button></p>
                    <!-- The compact card's quiet way back for later (idea 2): the share sheet where the device has one, else a
                         calendar entry for tomorrow, morning or evening, made here. -->
                    <p v-if="compact" class="flex flex-wrap items-center gap-x-4 gap-y-1" data-wall-back>
                        <button v-if="canShare" type="button" class="link inline-flex min-h-11 items-center" data-wall-send @click="sendMyselfTheLink(lessonId)">{{ t('courses.wall.sendLink') }}</button>
                        <button v-else-if="!choosingTime" type="button" class="link inline-flex min-h-11 items-center" data-wall-calendar @click="choosingTime = true">{{ t('courses.wall.calendar') }}</button>
                        <template v-else>
                            <span class="text-muted">{{ t('courses.wall.calendar') }}:</span>
                            <button type="button" class="link inline-flex min-h-11 items-center" data-wall-calendar-at="morning" @click="addTomorrow(lessonId, 'morning')">{{ t('courses.wall.morning') }}</button>
                            <button type="button" class="link inline-flex min-h-11 items-center" data-wall-calendar-at="evening" @click="addTomorrow(lessonId, 'evening')">{{ t('courses.wall.evening') }}</button>
                        </template>
                    </p>
                    <a v-if="home" :href="home" class="link inline-flex min-h-11 items-center" data-needs-account-not @click.prevent="notNow">{{ t('course.backToCourse') }}</a>
                </div>
            </div>
        </section>`,
    data: () => ({ later: false, songShown: false, uid: 'wall-' + Math.random().toString(36).slice(2, 8), choosingTime: false, canShare: typeof navigator.share === 'function', songOpening: false, take: null }),
    computed: {
        next: (vm) => '/learn/' + vm.lessonId,
        nextUp: (vm) => nextUpLine(vm.lessonId),
        nextWhy: (vm) => nextUpWhy(vm.lessonId),
        signUp: (vm) => `/signin?mode=signup&for=course&next=${encodeURIComponent(vm.next)}`,
        signIn: (vm) => `/signin?next=${encodeURIComponent(vm.next)}`,
        /** Unit 1's song, offered on the free course's full wall (not a Plus course's, not the map's compact card). */
        song: (vm) => (!vm.course && !vm.compact && !vm.yourSong ? learning.course?.units?.[0]?.song ?? null : null),
        providers: () => (account.config?.methods ?? Object.keys(PROVIDERS)).filter((m) => m in PROVIDERS),
        inline: (vm) => vm.providers.length > 0,
        /** What a free account keeps, from what this device knows (the free course, once their note is found): the note, its
            likely range and parts, and the lesson the wall opens. Nothing stands in for what isn't known. */
        kept() {
            const home = learning.progress.home;
            if (home == null || this.course) return null;
            const note = Math.round(home);
            const range = easyRange(home, learning.progress.range);
            const parts = partKeysFor(note).map((key) => t(key)).join(', ');
            const next = this.nextUp;
            return {
                note: midiName(note),
                detail: range.guess ? t('courses.wall.keptRangeLikely', { low: midiName(range.low), high: midiName(range.high), parts }) : t('courses.wall.keptRange', { low: midiName(range.low), high: midiName(range.high), parts }),
                next: next ? this.nextUp : '',
            };
        },
        /** The full wall's one line: what the account keeps (their note, where it's known) and that it's free. */
        line: (vm) => (learning.progress.home != null && !vm.course ? t('courses.wall.lineNote') : t('courses.wall.linePlace')),
        /** What comes with the account: the stars this course has from them, their note, their place, every lesson. */
        keeps() {
            const lessons = this.course ? learning.progress.courses?.[this.course.id]?.lessons ?? {} : learning.progress.lessons ?? {};
            const stars = Object.values(lessons).reduce((sum, kept) => sum + (kept?.stars ?? 0), 0);
            const done = Object.values(lessons).filter((kept) => kept?.stars).length;
            const title = localized(this.course?.title ?? learning.course?.title) || '';
            const home = learning.progress.home;
            return [
                // Serious mode counts lessons, never stars (docs/skins-plan.md).
                ...(stars ? [game() ? t('courses.wall.keepStars', { count: stars }) : t('courses.wall.keepLessons', { count: done })] : []),
                ...(home != null && !this.course ? [t('courses.wall.keepNote', { note: midiName(home) })] : []),
                ...(title ? [t('courses.wall.keepPlace', { course: title })] : []),
                t('courses.wall.keepAll'),
            ];
        },
    },
    // Up from its first render, so an account ask further down the page waits rather than showing with it.
    created() {
        wallUp(this.uid);
    },
    unmounted() {
        wallDown(this.uid);
    },
    mounted() {
        // Their own note to play back, on the free course's full wall: lesson 1's, while this device keeps it.
        if (!this.compact && !this.course && !this.yourSong) {
            import('../day-one-note.js')
                .then(({ dayOneNote }) => dayOneNote())
                .then((kept) => (this.take = kept?.samples?.length && typeof kept.note === 'number' ? markRaw(kept) : null))
                .catch((error) => console.info('No note to play back on the wall', error?.message ?? error));
        }
        askShown('acct_course');
        askShown(`acct_course_${this.place}`);
    },
    watch: {
        // The song's offer is seen once Not now opens it (us_shown:wall, as before when it showed at once).
        later(open) {
            if (open && this.yourSong?.tune && !this.tuneShown) {
                this.tuneShown = true;
                count('ys_next_shown:wall');
            }
            if (open && this.song && !this.songShown) {
                this.songShown = true;
                countUnitSong('shown', 'wall');
            }
        },
    },
    methods: {
        yes() {
            askYes('acct_course');
            askYes(`acct_course_${this.place}`);
            navigate(this.signUp);
        },
        provider(p) {
            askYes('acct_course');
            askYes(`acct_course_${this.place}`);
            providerSignIn(p, { intended: this.next });
        },
        /** Sing unit 1's song first: its tune in Sing along, the other voices around it (counted us_tap:wall, us_kept:wall). */
        async singSong() {
            this.songOpening = true;
            try {
                const project = await unitSongProject(this.song, { lessonId: this.lessonId, unitId: learning.course.units[0].id, place: 'wall' });
                navigate(`/p/${project.id}/sing`);
            } catch (error) {
                console.error("Unit 1's song could not open from the wall", error);
                toast(t('course.songFailed'), { tone: 'error' });
            } finally {
                this.songOpening = false;
            }
        },
        /** Sing the tune first: the first song's part 2, which a guest may sing. */
        singTune() {
            count('ys_next_tap:wall');
            navigate('/learn/first-song-tune');
        },
        notNow() {
            askNot('acct_course');
            navigate(this.home);
        },
    },
};
