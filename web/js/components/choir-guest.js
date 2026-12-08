// The AI choir's page for a guest (Hillel's "Choir Onboarding", 2026-12-08, two screens; docs/design-rules.md "An offer to
// someone new"): what they'd get leads, and the buttons are pinned where a thumb is, under the line that it's free. 1b, the
// three steps down a line, is the one shown; 1a, the song's roll with a sample choir to play, takes its place once there's a
// sample (js/choir-sample.js), and only if it loads. From a wide screen the words and buttons stand beside the picture.

import { choirColor } from './choir-head.js';
import { paint } from '../colors.js';
import { formatTime } from '../theme.js';
import { t } from '../i18n.js';
import { goBack, navigate } from '../router.js';
import { signInTo, signUpFor } from './account-wall.js';
import { account } from '../stores/account.js';
import { templatePartName } from '../templates.js';
import { choirSample, readySample } from '../choir-sample.js';
import { choirPosition, playSample, stopChoir } from '../own-choir-player.js';
import { renameScreen } from '../screen-name.js';
import { toast } from './ui.js';
import { Icon } from './icon.js';

// Where the words and the picture stand from 900 px.
const WORDS = 'min-[900px]:col-start-1 min-[900px]:row-start-1 min-[900px]:self-end';
const PICTURE = 'min-[900px]:col-start-2 min-[900px]:row-start-1 min-[900px]:row-span-2 min-[900px]:self-center';
const VOICES = ['soprano', 'alto', 'tenor', 'bass'];
const colorOf = (key, i) => paint(choirColor(key, i));

export const ChoirGuest = {
    components: { Icon },
    props: {
        back: { type: String, default: '/' },
        here: { type: String, required: true }, // this page, for the way back from signing up
    },
    // loading: there's a sample and it's on its way (neither screen is drawn until it's known which); sample: it's here.
    data: () => ({ loading: !!choirSample(), sample: null, playing: false, starting: false, at: 0 }),
    setup: () => ({ WORDS, PICTURE }),
    computed: {
        signUp: (vm) => signUpFor('choir', vm.here),
        signIn: (vm) => signInTo(vm.here),
        voices: () => VOICES.map((key, i) => ({ key, name: templatePartName({ key, name: key }), color: colorOf(key, i) })),
        rows: (vm) => (vm.sample?.rows ?? []).map((row, i) => ({ ...row, name: templatePartName(row.part), color: colorOf(row.key, i) })),
        /** How they hear it's ready, only as it really is: an email if they've gone (on unless they turn it off), else in the app. */
        waitLine: () => (account.config?.choirEmail === true ? t('ownChoir.guest.waitEmail') : t('ownChoir.guest.waitApp')),
    },
    async created() {
        if (!this.loading) return;
        this.sample = await readySample();
        this.loading = false;
        this.$nextTick(renameScreen);
    },
    mounted() {
        renameScreen();
    },
    beforeUnmount() {
        this.stop();
    },
    methods: {
        formatTime,
        goBack,
        navigate,
        async toggle() {
            if (this.playing || this.starting) {
                this.stop();
                return;
            }
            this.starting = true;
            try {
                await playSample(this.sample.buffer);
                if (!this.starting) {
                    stopChoir(); // stopped, or left, as it started
                    return;
                }
                this.playing = true;
                this.follow();
            } catch (error) {
                console.warn('The sample choir did not play', error);
                toast(t('common.didntWork'), { tone: 'error' });
            } finally {
                this.starting = false;
            }
        },
        stop() {
            cancelAnimationFrame(this.frame);
            if (this.playing) stopChoir();
            this.playing = false;
            this.starting = false;
            this.at = 0;
        },
        /** The line's place, read once a frame from the audio clock (nothing here keeps time). */
        follow() {
            const now = choirPosition();
            if (!this.playing) return;
            if (!now || now.done || now.seconds >= this.sample.seconds) {
                this.stop();
                return;
            }
            this.at = now.seconds / this.sample.seconds;
            this.frame = requestAnimationFrame(() => this.follow());
        },
    },
    template: `
        <div class="flex min-h-dvh flex-col" data-choir-guest data-choir-off="signedOut" :data-guest="loading ? 'loading' : sample ? 'sample' : 'steps'">
            <header class="app-wrap pt-[calc(1rem+env(safe-area-inset-top))]" data-ui="page-header">
                <div class="mx-auto w-full max-w-[480px] min-[900px]:max-w-[1000px]"><button type="button" class="grid size-11 place-items-center rounded-full bg-raised text-cream transition hover:bg-line" data-header-btn :aria-label="t('common.back')" @click="goBack(back)"><Icon name="back" :size="22" /></button></div>
            </header>
            <p v-if="loading" class="app-wrap mx-auto w-full max-w-[480px] pt-6 text-muted" role="status">{{ t('common.loading') }}</p>
            <!-- The words, the picture, then the buttons, held at the foot of the screen (a window too short for that scrolls them).
                 From 900 px the words and buttons at the start, the picture beside them. -->
            <div v-else class="app-wrap flex flex-1 flex-col">
                <div class="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-7 pt-5 [@media(max-height:44rem)]:gap-5 [@media(max-height:44rem)]:pt-3 min-[900px]:grid min-[900px]:max-w-[1000px] min-[900px]:grid-cols-2 min-[900px]:content-center min-[900px]:gap-x-20 min-[900px]:pb-[10vh]">
                    <!-- 1b: three steps down a line, the first a voice, the last the four parts. -->
                    <template v-if="!sample">
                        <h1 class="t-title-lg whitespace-pre-line text-cream" :class="WORDS">{{ t('ownChoir.guest.title') }}</h1>
                        <ol :class="PICTURE" data-guest-steps>
                            <li class="grid grid-cols-[32px_minmax(0,1fr)] gap-x-3.5">
                                <span class="flex flex-col items-center gap-1.5" aria-hidden="true"><span class="grid size-7 place-items-center rounded-full bg-raised text-sm font-bold text-cream" data-ui="step-dot">1</span><span class="w-0.5 flex-1 bg-raised"></span></span>
                                <div class="flex min-w-0 flex-col gap-2.5 pb-6 [@media(max-height:44rem)]:pb-3.5">
                                    <h2 class="text-lg font-bold leading-7 text-cream">{{ t('ownChoir.record.title') }}</h2>
                                    <span class="flex gap-1" aria-hidden="true"><span class="h-2 w-[38%] rounded bg-cream"></span><span class="h-2 w-[14%] rounded bg-cream"></span></span>
                                </div>
                            </li>
                            <li class="grid grid-cols-[32px_minmax(0,1fr)] gap-x-3.5">
                                <span class="flex flex-col items-center gap-1.5" aria-hidden="true"><span class="grid size-7 place-items-center rounded-full bg-raised text-sm font-bold text-cream" data-ui="step-dot">2</span><span class="w-0.5 flex-1 bg-raised"></span></span>
                                <div class="flex min-w-0 flex-col gap-1 pb-6 [@media(max-height:44rem)]:pb-3.5">
                                    <h2 class="text-lg font-bold leading-7 text-cream">{{ t('ownChoir.guest.make') }}</h2>
                                    <p class="text-[15px] leading-snug text-muted" data-guest-wait>{{ waitLine }}</p>
                                </div>
                            </li>
                            <li class="grid grid-cols-[32px_minmax(0,1fr)] gap-x-3.5">
                                <span class="flex justify-center" aria-hidden="true"><span class="grid size-7 place-items-center rounded-full bg-cream text-sm font-bold text-ink" data-ui="step-dot">3</span></span>
                                <div class="flex min-w-0 flex-col gap-1">
                                    <h2 class="text-lg font-bold leading-7 text-cream">{{ t('ownChoir.guest.hear') }}</h2>
                                    <p class="text-[15px] leading-snug text-muted" data-guest-ai>{{ t('ownChoir.guest.byAi') }}</p>
                                    <span class="mt-2 grid grid-cols-[minmax(64px,auto)_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 text-sm text-muted" aria-hidden="true" data-guest-parts>
                                        <template v-for="v in voices" :key="v.key"><span>{{ v.name }}</span><span class="h-2 rounded" :style="{ background: v.color }"></span></template>
                                    </span>
                                </div>
                            </li>
                        </ol>
                    </template>
                    <!-- 1a: the sample's own notes, one voice and the parts it becomes, with Play; then the words. -->
                    <template v-else>
                        <section class="rounded-3xl bg-panel px-[18px] pb-4 pt-5" :class="PICTURE" :aria-label="t('ownChoir.guest.sample')" data-guest-roll>
                            <div class="relative grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-2.5 gap-y-3" aria-hidden="true">
                                <span class="text-sm font-bold text-cream">{{ t('ownChoir.review.you') }}</span>
                                <span class="relative h-2.5" data-roll-row="you"><span v-for="(n, i) in sample.you" :key="i" class="absolute top-0 h-2.5 rounded-full bg-cream" :style="{ left: n.from * 100 + '%', width: 'calc(' + (n.to - n.from) * 100 + '% - 2px)' }"></span></span>
                                <span></span><span class="t-section">{{ t('ownChoir.guest.becomes') }}</span>
                                <template v-for="row in rows" :key="row.key">
                                    <span class="text-sm text-muted" translate="no">{{ row.name }}</span>
                                    <span class="relative h-2.5" :data-roll-row="row.key"><span v-for="(n, i) in row.notes" :key="i" class="absolute top-0 h-2.5 rounded-full" :style="{ left: n.from * 100 + '%', width: 'calc(' + (n.to - n.from) * 100 + '% - 2px)', background: row.color }"></span></span>
                                </template>
                                <!-- The moving line, over the notes' column alone. -->
                                <span class="pointer-events-none absolute -inset-y-1.5 end-0 start-[6.125rem]" dir="ltr"><span class="absolute inset-y-0 w-0.5 rounded-full bg-cream" :class="playing ? '' : 'opacity-0'" :style="{ left: at * 100 + '%' }" data-guest-line></span></span>
                            </div>
                            <button type="button" class="mt-4 flex min-h-14 w-full items-center gap-3 rounded-sm border-t border-edge pt-3 text-start" :aria-pressed="playing ? 'true' : 'false'" :aria-busy="starting ? 'true' : null" data-guest-play @click="toggle">
                                <span class="grid size-11 shrink-0 place-items-center rounded-full bg-cream text-ink" aria-hidden="true"><span v-if="starting" class="spinner size-5"></span><Icon v-else :name="playing ? 'stop' : 'play'" :size="18" /></span>
                                <span class="min-w-0"><span class="block text-[15px] font-semibold text-cream">{{ t('ownChoir.guest.sample') }}</span><span class="block text-[13px] text-subtle" data-guest-length>{{ t('ownChoir.guest.sampleLine', { time: formatTime(sample.seconds) }) }}</span></span>
                            </button>
                        </section>
                        <div class="flex flex-col gap-3" :class="WORDS">
                            <h1 class="t-title-lg text-cream">{{ t('ownChoir.title') }}</h1>
                            <p class="t-lead">{{ t('ownChoir.guest.lead') }}</p>
                        </div>
                    </template>
                    <footer class="sticky bottom-0 z-10 -mx-[16px] mt-auto flex flex-col items-center gap-2.5 bg-ink px-[16px] min-[900px]:mx-0 min-[900px]:px-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-4 [@media(max-height:30rem)]:static min-[900px]:static min-[900px]:col-start-1 min-[900px]:row-start-2 min-[900px]:mt-0 min-[900px]:max-w-[400px] min-[900px]:items-start" data-guest-foot>
                    <p class="t-hint">{{ t('ownChoir.guest.free') }}</p>
                    <a :href="signUp" class="btn-primary min-h-14 w-full py-2 text-center text-lg leading-tight font-bold whitespace-normal" data-choir-sign-up @click.prevent="navigate(signUp)">{{ t('wrap.makeAccount') }}</a>
                    <a :href="signIn" class="link inline-flex min-h-11 items-center" data-choir-sign-in @click.prevent="navigate(signIn)">{{ t('wall.haveAccount') }}</a>
                    </footer>
                </div>
            </div>
        </div>`,
};
