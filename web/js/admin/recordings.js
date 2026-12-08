// Recordings (Hillel, 2026-12-07: "id like to be easily track which course audio files need recording"): every course clip a
// lesson plays (admin.beta.clips.list), by course, the beginner course first, each with one plain state: Needs recording,
// Asked (who, since when), To review, Live (who sings it). What a learner hears now, and the recording once there's one.
// Ask a singer from a row, or tick several. The filters are in the address, so a view can be bookmarked. A slot added to
// clips.json shows up by itself; one no lesson plays doesn't.

import { api } from '../api.js';
import { engine, unlock } from '../audio.js';
import { EmptyState, Notice, StatusChip } from '../components/form.js';
import { Icon } from '../components/icon.js';
import { toast } from '../components/ui.js';
import { renderClip } from '../ear-rounds.js';
import { formatDate, formatNumber, locale, t, tk } from '../i18n.js';
import { navigate } from '../router.js';
import { ChangeSheet, errorsFrom, LoadFailed, refused } from './common.js';
import { AskedSheet, AskSheet, LinkSheet, SingerForm, singerName } from './singers.js';

export const BEGINNER = 'stackapella-course';
export const STATES = ['needs', 'asked', 'review', 'live'];
const STATE = {
    needs: { tone: 'warn', label: tk('admin.recordings.state.needs') },
    asked: { tone: 'info', label: tk('admin.recordings.state.asked') },
    review: { tone: 'info', label: tk('admin.recordings.state.review') },
    live: { tone: 'good', label: tk('admin.recordings.state.live') },
};
const FALLBACK = { description: tk('admin.recordings.now.description'), skip: tk('admin.recordings.now.skip') };
const NOTE = 57; // the guide voice's note: the A below middle C, easy in either voice's ear

/** The clips worth recording: still in the courses, and a lesson plays them. */
export const wanted = (clips) => clips.filter((c) => !c.retired && c.lessons.length);

/** The filters an address asks for ("?status=all&course=vibrato&language=en"); anything unknown is as if unsaid. */
export function filtersFrom(search) {
    const q = new URLSearchParams(search);
    const status = q.get('status');
    return { status: [...STATES, 'all'].includes(status) ? status : 'needs', course: q.get('course') ?? '', language: q.get('language') ?? '' };
}

/** The address for them, saying only what isn't usual. */
export function filtersPath({ status, course, language }) {
    const q = new URLSearchParams();
    if (status !== 'needs') q.set('status', status);
    if (course) q.set('course', course);
    if (language) q.set('language', language);
    return '/admin/recordings' + (q.size ? `?${q}` : '');
}

/** The courses, the beginner course first, then by name, each with its clips the filters leave. */
export function courseGroups(clips, { status, course, language }) {
    const groups = new Map();
    for (const c of wanted(clips)) {
        if (!groups.has(c.courseId)) groups.set(c.courseId, { id: c.courseId, title: c.courseTitle, count: 0, recorded: 0, clips: [] });
        const g = groups.get(c.courseId);
        g.count++;
        if (c.published) g.recorded++;
        if ((status === 'all' || c.state === status) && (!course || c.courseId === course) && (!language || c.language === language)) g.clips.push(c);
    }
    return [...groups.values()].sort((a, b) => (b.id === BEGINNER) - (a.id === BEGINNER) || a.title.localeCompare(b.title));
}

export const RecordingsSection = {
    components: { AskedSheet, AskSheet, ChangeSheet, EmptyState, Icon, LinkSheet, LoadFailed, Notice, SingerForm, StatusChip },
    props: { me: { type: Object, required: true } },
    data: () => ({ clips: null, sessions: [], blanks: 0, singers: [], failed: false, ...filtersFrom(location.search), picked: [], sheet: null, link: null, playing: null, busy: false, errors: null }),
    setup: () => ({ STATE, STATES, formatDate, formatNumber, navigate, singerName }),
    template: `
        <div class="space-y-6" :class="picked.length ? 'pb-24' : ''" data-recordings>
            <div>
                <h1 class="text-2xl font-bold text-cream">{{ t('admin.nav.recordings') }}</h1>
                <p v-if="clips" class="mt-1 text-cream" data-recordings-total><span class="text-lg font-bold">{{ t('admin.recordings.total', { recorded: formatNumber(recorded), count: formatNumber(all.length) }) }}</span><template v-if="toReview"> · <button type="button" class="link" @click="status = 'review'; course = ''; language = ''">{{ t('admin.recordings.toReview', { count: toReview }) }}</button></template></p>
                <p class="mt-1 max-w-prose text-sm text-muted">{{ t('admin.recordings.intro') }}</p>
            </div>
            <LoadFailed v-if="failed" :message="failed" @retry="load" />
            <p v-else-if="!clips" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <template v-else>
                <div class="grid gap-3 sm:grid-cols-3" role="group" :aria-label="t('admin.recordings.filters')">
                    <label class="space-y-1"><span class="label">{{ t('admin.recordings.status') }}</span>
                        <select v-model="status" class="input" data-filter-status>
                            <option v-for="s in STATES" :key="s" :value="s">{{ t(STATE[s].label) }} ({{ formatNumber(countOf(s)) }})</option>
                            <option value="all">{{ t('admin.recordings.allOf', { count: formatNumber(all.length) }) }}</option>
                        </select></label>
                    <label class="space-y-1"><span class="label">{{ t('admin.recordings.course') }}</span>
                        <select v-model="course" class="input" data-filter-course>
                            <option value="">{{ t('admin.recordings.everyCourse') }}</option>
                            <option v-for="g in courses" :key="g.id" :value="g.id" translate="no">{{ g.title }}</option>
                        </select></label>
                    <label class="space-y-1"><span class="label">{{ t('admin.recordings.language') }}</span>
                        <select v-model="language" class="input" data-filter-language>
                            <option value="">{{ t('admin.recordings.everyLanguage') }}</option>
                            <option v-for="l in languages" :key="l" :value="l">{{ languageName(l) }}</option>
                        </select></label>
                </div>
                <EmptyState v-if="!shown.length" icon="mic" :title="status === 'needs' && !course && !language ? t('admin.recordings.allDone') : t('admin.recordings.none')" :body="t('admin.recordings.noneHint')" />
                <!-- Everything on screen, whatever its course, language or kind (Hillel, 2026-12-08: "allow me to check all parts"). -->
                <label v-if="onScreen.length" class="flex min-h-11 cursor-pointer items-center gap-3 px-4 font-semibold text-cream"><span class="grid w-6 shrink-0 place-items-center"><input type="checkbox" class="checkbox" :checked="picked.length === onScreen.length" :indeterminate.prop="somePicked" data-pick-all @change="pickAll" /></span> {{ t('admin.recordings.pickAll', { count: onScreen.length }) }}</label>
                <section v-for="g in shown" :key="g.id" class="space-y-3" :aria-labelledby="'course-' + g.id" :data-course="g.id">
                    <div class="flex items-center gap-3 px-4">
                        <span class="grid w-6 shrink-0 place-items-center"><input v-if="g.clips.length" type="checkbox" class="checkbox" :checked="pickedIn(g) === g.clips.length" :indeterminate.prop="someIn(g)" :aria-label="t('admin.recordings.pickCourse', { course: g.title })" data-pick-course @change="pickCourse(g)" /></span>
                        <h2 :id="'course-' + g.id" class="min-w-0 flex-1 text-lg font-bold text-cream" translate="no">{{ g.title }}</h2>
                        <p class="shrink-0 text-sm text-muted">{{ t('admin.singers.sessions.recorded', { recorded: g.recorded, count: g.count }) }}</p>
                    </div>
                    <!-- Two lines a row, to scan (ai-voice, for Hillel's 46): what's said or sung; then its lesson, kind, length and
                         language. Its state and quiet buttons at the right: the ticks are the way to ask. -->
                    <ul class="card divide-y divide-line overflow-hidden">
                        <li v-for="c in g.clips" :key="c.id" class="flex items-start gap-3 px-4 py-3 sm:items-center" :data-clip="c.id">
                            <span class="grid w-6 shrink-0 place-items-center pt-0.5 sm:pt-0"><input v-model="picked" type="checkbox" class="checkbox" :value="c.id" :aria-label="t('admin.recordings.pick', { clip: c.say || c.sing })" /></span>
                            <div class="min-w-0 flex-1 space-y-2 sm:flex sm:items-center sm:gap-4 sm:space-y-0">
                                <div class="min-w-0 flex-1">
                                    <p class="line-clamp-2 text-cream sm:line-clamp-1" :title="c.say ? c.say + ' (' + c.sing + ')' : c.sing" translate="no"><q v-if="c.say">{{ c.say }}</q><template v-else>{{ c.sing }}</template></p>
                                    <p class="text-sm text-muted sm:truncate"><template v-for="(l, i) in c.lessons" :key="l.id"><template v-if="i">, </template><a :href="'/learn/' + l.id" class="link-quiet" translate="no" data-lesson @click.prevent="navigate('/learn/' + l.id)">{{ l.title }}</a></template> · {{ c.say ? t('admin.recordings.spoken') : t('admin.recordings.sung') }} · {{ t('admin.recordings.seconds', { seconds: c.seconds }) }} · {{ languageName(c.language) }}<span v-if="!c.published && !c.fallback?.guide" data-now> · {{ t(nowWords(c)) }}</span></p>
                                </div>
                                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 sm:shrink-0 sm:flex-nowrap sm:justify-end">
                                    <p v-if="detail(c)" class="text-sm text-muted sm:max-w-48 sm:truncate" :title="detail(c)" data-detail>{{ detail(c) }}</p>
                                    <StatusChip :tone="STATE[c.state].tone" :label="t(STATE[c.state].label)" :data-state="c.state" />
                                    <button v-if="c.published" type="button" class="btn-ghost btn-sm" :aria-pressed="playing?.id === c.id" :aria-label="playing?.id === c.id ? t('studio.stop') : t('admin.recordings.playRecording')" :title="t('admin.recordings.playRecording')" data-play-recording @click="playRecording(c)"><Icon :name="playing?.id === c.id ? 'stop' : 'play'" :size="16" /></button>
                                    <button v-else-if="c.fallback?.guide" type="button" class="btn-ghost btn-sm" :aria-label="t('admin.recordings.playNow')" :title="t('admin.recordings.playNow')" data-play-now @click="playNow(c)"><Icon name="play" :size="16" /></button>
                                    <a v-if="c.reviewId" :href="'/admin/review/' + c.reviewId" class="btn-secondary btn-sm" data-review @click.prevent="navigate('/admin/review/' + c.reviewId)">{{ t('admin.recordings.review') }}</a>
                                    <button v-else type="button" class="btn-ghost btn-sm" data-ask-clip @click="ask([c.id])">{{ c.state === 'needs' ? t('admin.singers.ask.title') : t('admin.recordings.askElse') }}</button>
                                </div>
                            </div>
                        </li>
                    </ul>
                </section>
            </template>
            <!-- Several ticked: asked for all at once, from a bar that stays in reach. -->
            <div v-if="picked.length" class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]" role="region" :aria-label="t('admin.recordings.chosenLabel')" data-picked>
                <div class="app-wrap flex items-center justify-between gap-3 py-3">
                    <p class="font-semibold text-cream" role="status">{{ t('admin.recordings.chosen', { count: picked.length }) }}</p>
                    <div class="flex gap-2"><button type="button" class="btn-ghost" @click="picked = []">{{ t('admin.recordings.clear') }}</button><button type="button" class="btn-primary" data-ask-picked @click="ask(inOrder(picked))">{{ t('admin.singers.ask.title') }}</button></div>
                </div>
            </div>

            <AskSheet v-if="sheet?.kind === 'ask'" :session="sheet.session" :singers="singers" :clips="all" :sessions="sessions" @close="sheet = null" @asked="asked" @invite="sheet = { kind: 'invite', ask: $event }" />
            <AskedSheet v-if="sheet?.kind === 'asked'" :singer="sheet.singer" :session="sheet.session" @close="sheet = null" @link="sheet = { kind: 'link', singer: sheet.singer }" />
            <SingerForm v-if="sheet?.kind === 'invite'" :templates="[]" :ask="sheet.ask" :blanks="blanks" @close="sheet = null" @saved="invited" />
            <ChangeSheet v-if="sheet?.kind === 'link'" :needs-sudo="false" :title="t('admin.singers.newLinkTitle', { name: singerName(sheet.singer) })" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="newLink">
                <p class="text-cream">{{ t('admin.singers.newLinkBody') }}</p>
            </ChangeSheet>
            <LinkSheet v-if="link" :link="link.url" :name="link.name" @close="link = null" />
        </div>`,
    computed: {
        all: (vm) => wanted(vm.clips ?? []),
        recorded: (vm) => vm.all.filter((c) => c.published).length,
        toReview: (vm) => vm.all.filter((c) => c.state === 'review').length,
        courses: (vm) => courseGroups(vm.clips ?? [], { status: 'all', course: '', language: '' }),
        languages: (vm) => [...new Set(vm.all.map((c) => c.language))].sort(),
        somePicked: (vm) => vm.picked.length > 0 && vm.picked.length < vm.onScreen.length,
        onScreen: (vm) => vm.shown.flatMap((g) => g.clips.map((c) => c.id)),
        shown: (vm) => courseGroups(vm.clips ?? [], vm).filter((g) => g.clips.length),
    },
    watch: {
        status: 'keepAddress',
        course: 'keepAddress',
        language: 'keepAddress',
    },
    created() {
        this.load();
    },
    unmounted() {
        this.playing?.audio.pause();
    },
    methods: {
        keepAddress() {
            this.picked = []; // only what's on screen is ever ticked
            history.replaceState(history.state, '', filtersPath(this));
        },
        async load() {
            this.failed = false;
            try {
                const [clips, singers] = await Promise.all([api.admin.beta.clips.list(), api.admin.beta.singers.list()]);
                this.clips = clips.data;
                this.sessions = clips.sessions ?? [];
                this.blanks = clips.agreementBlanks ?? 0;
                this.singers = singers.data;
            } catch (error) {
                refused(error);
                this.failed = t('admin.recordings.failed');
            }
        },
        countOf(state) {
            return this.all.filter((c) => c.state === state).length;
        },
        languageName(code) {
            if (code === 'any') return t('admin.recordings.anyLanguage');
            return new Intl.DisplayNames([locale.lang], { type: 'language' }).of(code) ?? code;
        },
        /** Who, and since when. */
        detail(c) {
            const day = (at) => (at ? formatDate(at, { month: 'short', day: 'numeric' }) : '');
            if (c.state === 'asked') return c.asked.map((a) => t('admin.recordings.askedOf', { name: singerName(a), date: day(a.at) })).join(', ');
            if (c.published) return c.published.singer ? t('admin.recordings.recordedBy', { name: c.published.singer }) : '';
            return '';
        },
        /** What a learner gets now, when there's nothing to play. */
        nowWords(c) {
            return FALLBACK[Object.keys(c.fallback ?? {}).find((k) => FALLBACK[k])] ?? tk('admin.recordings.now.nothing');
        },
        playRecording(c) {
            const same = this.playing?.id === c.id;
            this.playing?.audio.pause();
            this.playing = null;
            if (same) return;
            const audio = new Audio(c.published.url);
            audio.onended = () => (this.playing = null);
            audio.play().catch((error) => {
                console.warn('Playback', error);
                this.playing = null;
                toast(t('admin.guides.playFailed'), { tone: 'error' });
            });
            this.playing = { id: c.id, audio };
        },
        /** The guide voice's version, as a learner hears it today. */
        async playNow(c) {
            this.playing?.audio.pause();
            this.playing = null;
            try {
                await unlock();
                engine.preview(renderClip(c.fallback.guide, NOTE, { tempo: c.fallback.guide.tempo ?? 72, sampleRate: engine.sampleRate }), engine.sampleRate);
            } catch (error) {
                console.warn('Playback', error);
                toast(t('admin.guides.playFailed'), { tone: 'error' });
            }
        },
        pickedIn(g) {
            return g.clips.filter((c) => this.picked.includes(c.id)).length;
        },
        someIn(g) {
            return this.pickedIn(g) > 0 && this.pickedIn(g) < g.clips.length;
        },
        /** Everything on screen, or none once all of it is. */
        pickAll() {
            this.picked = this.picked.length === this.onScreen.length ? [] : [...this.onScreen];
        },
        /** A course's tick: all of it on screen, or none once all are. */
        pickCourse(g) {
            const ids = g.clips.map((c) => c.id);
            const all = ids.every((id) => this.picked.includes(id));
            this.picked = all ? this.picked.filter((id) => !ids.includes(id)) : [...new Set([...this.picked, ...ids])];
        },
        /** Ticked in any order, recorded in the page's. */
        inOrder(ids) {
            return this.onScreen.filter((id) => ids.includes(id));
        },
        ask(ids) {
            const can = this.all.filter((c) => ids.includes(c.id));
            const all = ids.filter((id) => can.some((c) => c.id === id));
            const only = all.length === 1 ? can[0] : null;
            this.sheet = { kind: 'ask', session: { id: null, name: only ? only.say || only.sing : t('admin.recordings.chosen', { count: all.length }), all, open: all.filter((id) => can.find((c) => c.id === id).state === 'needs') } };
        },
        asked(answer) {
            this.sheet = { kind: 'asked', ...answer };
            this.picked = [];
            this.load();
        },
        invited({ data, link }) {
            this.sheet = null;
            this.picked = [];
            if (link) this.link = { url: link, name: singerName(data) };
            this.load();
        },
        async newLink() {
            this.busy = true;
            this.errors = null;
            try {
                this.invited(await api.admin.beta.singers.link(this.sheet.singer.id, { expiresAt: null }));
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) refused(error);
            } finally {
                this.busy = false;
            }
        },
    },
};
