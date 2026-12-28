// Practise the set (docs/practice-playlist-plan.md; Brief H in docs/build-plan-2026-11-23.md): a choir group's songs one
// after another with your part louder (or without it), playing on with the phone locked. The set is rendered on open
// (practice-set-render.js) into ONE file that one media element plays: the installed app refuses a new play() while
// locked (the plan's 3a), so Next and Previous are seeks, never a new src. The lock screen's controls come from Media
// Session. Behind config.practiceSet (the practice_set switch, on for staff until Hillel's iPhone pass).

import { markRaw } from 'vue';
import { api } from '../api.js';
import { AppScreen } from '../components/page.js';
import { SetPlayer } from '../components/set-player.js';
import { locale, t } from '../i18n.js';
import { navigate } from '../router.js';
import { account, loadAuthConfig } from '../stores/account.js';
import { loadTemplate, templatePartName } from '../templates.js';
import { songTitle } from '../song-titles.js';
import { count } from '../usage.js';
import { estimateMb, isFresh, partFor, setSignature, setSongs, timeline, upcoming } from '../practice-set.js';
import { keepSet, keptSet, setKey, sweepSets } from '../practice-set-store.js';

const PICKED = (groupId) => `stackapella.setPart.${groupId}`;
const readPick = (groupId) => {
    try {
        return JSON.parse(localStorage.getItem(PICKED(groupId)) || 'null');
    } catch (error) {
        console.warn('The set part could not be read', error);
        return null;
    }
};
const keepPick = (groupId, pick) => {
    try {
        localStorage.setItem(PICKED(groupId), JSON.stringify(pick));
    } catch (error) {
        console.warn('The set part could not be kept', error);
    }
};

export const PracticeSetView = {
    components: { AppScreen, SetPlayer },
    props: { id: { type: String, required: true } },
    data: () => ({ group: null, failed: null, songs: [], skipped: 0, pick: null, phase: 'loading', progress: 0, url: null, starts: [], total: 0, startAt: 0, lastIndex: 0, kind: 'louder', events: [], choice: 'all', fromEvent: false, confirmed: false, sizeMb: 0 }),
    computed: {
        /** The parts to pick from when a song has no part of yours (in the order the songs have them, each once). */
        partChoices() {
            const seen = new Map();
            for (const song of this.songs) for (const p of song.template.parts) if (p.kind !== 'instrument' && !seen.has(p.key)) seen.set(p.key, { value: p.key, label: templatePartName(p), name: p.name ?? p.key });
            return [...seen.values()];
        },
        needsPick() {
            return this.songs.some((s) => !s.assigned);
        },
        /** Which set: each rehearsal or concert to come (its day, then its name: a long name cut on a phone keeps the day), then all the choir's songs. */
        setChoices() {
            const day = new Intl.DateTimeFormat(locale.lang, { weekday: 'short', day: 'numeric', month: 'short' });
            return [...this.events.map((e) => ({ value: e.id, label: `${day.format(new Date(e.startsAt))} · ${e.name}` })), { value: 'all', label: t('practiceSet.allSongs') }];
        },
        event() {
            return this.events.find((e) => e.id === this.choice) ?? null;
        },
    },
    mounted() {
        this.open();
    },
    beforeUnmount() {
        if (this.url) URL.revokeObjectURL(this.url);
    },
    methods: {
        t,
        async open() {
            this.phase = 'loading';
            // Opened straight from its address (a reload, the lock screen bringing the app back): the switch once it's known.
            await loadAuthConfig().catch((error) => console.warn('The config did not load for the set', error));
            // Back to the group only when the server says it's off: settings that couldn't be asked are said, with Try again.
            if (!account.config) {
                this.failed = t('common.offline');
                this.phase = 'failed';
                return;
            }
            if (!account.config.practiceSet) {
                navigate(`/groups/${this.id}`, { replace: true });
                return;
            }
            try {
                this.group = (await api.groups.show(this.id)).data;
            } catch (error) {
                console.warn('The group did not load for the set', error);
                this.failed = t(error?.code === 'offline' ? 'common.offline' : 'practiceSet.failed');
                this.phase = 'failed';
                return;
            }
            sweepSets(); // sets kept past their 14 days go
            // The group's rehearsals and concerts to come (a group linked to Event Schedule; none otherwise, or while it's away).
            try {
                this.events = upcoming((await api.groups.rehearsals.list({ params: { id: this.id } })).data?.events ?? []).slice(0, 4);
            } catch (error) {
                console.warn('The rehearsals did not load for the set', error);
            }
            const asked = new URLSearchParams(location.search).get('event');
            this.choice = this.events.some((e) => e.id === asked) ? asked : this.events[0]?.id ?? 'all';
            await this.gather();
            this.start();
        },
        /** The chosen set's songs (setSongs: a rehearsal's own in its order, else all), each song's template loaded. */
        async gather() {
            this.templates ??= new Map();
            const me = this.group.members.find((m) => m.id === account.me?.id);
            const mine = (templateId) => me?.assignments.find((a) => a.templateId === templateId)?.partKey ?? null;
            const { list, fromEvent } = setSongs(this.group.songs, this.event, mine);
            this.fromEvent = fromEvent;
            this.skipped = 0;
            const songs = [];
            for (const { song, assigned } of list) {
                // A paused choir's own song (no plan after its trial) isn't theirs to practise yet (it says so in a line).
                if (this.group.plan?.status === 'paused' && song.own) {
                    this.skipped++;
                    continue;
                }
                try {
                    if (!this.templates.has(song.templateId)) this.templates.set(song.templateId, markRaw(await loadTemplate(song.templateId)));
                    songs.push({ templateId: song.templateId, title: songTitle({ id: song.templateId, title: song.title }), template: this.templates.get(song.templateId), assigned, partKey: null, seconds: 0, ai: false });
                } catch (error) {
                    console.warn('A set song did not load', song.templateId, error);
                    this.skipped++;
                }
            }
            this.songs = songs;
            this.lastIndex = 0;
        },
        /** Their part asked when a song has none of theirs (once for the group), else the set made. */
        start() {
            if (!this.songs.length) {
                this.phase = 'empty';
                return;
            }
            this.pick = readPick(this.id);
            if (this.needsPick && !this.partChoices.some((c) => c.value === this.pick?.key)) {
                this.pick = null;
                this.phase = 'pick';
                return;
            }
            this.make();
        },
        async chooseSet(value) {
            if (value === this.choice) return;
            this.choice = value;
            this.phase = 'loading';
            await this.gather();
            this.start();
        },
        choosePart(key) {
            const choice = this.partChoices.find((c) => c.value === key);
            this.pick = { key, name: choice?.name ?? key };
            keepPick(this.id, this.pick);
            this.make();
        },
        /** Renders the set (every song, in order, into one file) and loads it, ready to play. */
        async make() {
            const back = this.starts.length === this.songs.length ? Math.min(this.lastIndex, this.songs.length - 1) : 0; // the song they were on, when the sound changes
            this.phase = 'loading';
            this.starts = [];
            this.progress = 0;
            for (const song of this.songs) song.partKey = partFor(song.template, song.assigned, this.pick);
            try {
                const render = await import('../practice-set-render.js');
                // Kept on this device from last time (slice 4): the same songs, parts and sound open at once.
                const key = setKey(this.id, this.kind);
                const sig = setSignature(this.songs, this.kind, `${render.SAMPLE_RATE}:${render.KBPS}`);
                const kept = await keptSet(key);
                let made = isFresh(kept, sig) ? { blob: kept.blob, songs: kept.songs } : null;
                if (!made) {
                    // On a phone, its size first and a tap to make it (never on mobile data unasked); "Not now" goes back.
                    if (this.onPhone() && !this.confirmed) {
                        this.sizeMb = estimateMb(this.songs.map((s) => s.template), render.KBPS);
                        this.phase = 'confirm';
                        return;
                    }
                    this.phase = 'making';
                    made = await render.renderSet(this.songs.map((s) => ({ template: s.template, partKey: s.partKey })), { kind: this.kind, onProgress: (p) => (this.progress = p) });
                    keepSet({ key, sig, blob: made.blob, songs: made.songs });
                }
                made.songs.forEach((m, i) => Object.assign(this.songs[i], { seconds: m.seconds, beatZero: m.beatZero, ai: m.ai }));
                ({ starts: this.starts, total: this.total } = timeline(this.songs));
                if (this.url) URL.revokeObjectURL(this.url);
                this.url = URL.createObjectURL(made.blob);
                this.startAt = this.starts[back] ?? 0;
                this.lastIndex = back;
                this.phase = 'ready'; // the player (components/set-player.js) loads the file and shows it on the lock screen
            } catch (error) {
                console.warn('The set could not be made', error);
                this.failed = error?.code === 'offline' ? t('common.offline') : t('practiceSet.failed');
                this.phase = 'failed';
            }
        },
        onPhone() {
            return !!globalThis.matchMedia?.('(pointer: coarse)').matches;
        },
        confirmMake() {
            this.confirmed = true;
            this.make();
        },
        notNow() {
            navigate(`/groups/${this.id}`);
        },
        setKind(kind) {
            if (kind === this.kind) return;
            this.kind = kind;
            this.make();
        },
    },
    template: `
        <AppScreen :title="t('practiceSet.title')" :back="'/groups/' + id" :eyebrow="group?.name ?? null" eyebrow-is-content data-ui="practice-set">
            <div class="space-y-6" data-practice-set>
                <p v-if="phase === 'failed'" class="alert-inline text-[15px]" style="--alert-c: var(--color-bad)" role="alert"><span>{{ failed }}</span></p>
                <button v-if="phase === 'failed'" type="button" class="btn-secondary" data-set-retry @click="songs.length ? make() : open()">{{ t('common.tryAgain') }}</button>
                <p v-if="phase === 'loading'" class="text-muted" role="status">{{ t('create.loading') }}</p>
                <p v-if="phase === 'empty'" class="text-muted" data-set-empty>{{ t('practiceSet.empty') }}</p>

                <p v-if="songs.length && phase !== 'failed'" class="t-lead">{{ t('practiceSet.lead', { count: songs.length }) }}</p>

                <!-- Which set (a group linked to Event Schedule): the next rehearsal by default, in its order; a later one; or
                     all the choir's songs. A rehearsal with no songs picked plays them all, and says so. -->
                <div v-if="events.length" class="space-y-2" data-set-which>
                    <label for="set-which" class="block text-sm font-semibold text-muted">{{ t('practiceSet.which') }}</label>
                    <select id="set-which" class="input min-h-12" :value="choice" :disabled="phase === 'making' || phase === 'loading'" @change="chooseSet($event.target.value)">
                        <option v-for="c in setChoices" :key="c.value" :value="c.value">{{ c.label }}</option>
                    </select>
                    <p v-if="event && !fromEvent" class="t-hint" data-set-none-picked>{{ t('practiceSet.noneForEvent') }}</p>
                </div>

                <!-- Their part, asked once for the group when a song has none of theirs (a director's assignment wins). -->
                <section v-if="phase === 'pick'" class="card space-y-4 p-5" aria-labelledby="set-part" data-set-pick>
                    <h2 id="set-part" class="t-section">{{ t('practiceSet.part.title') }}</h2>
                    <p class="t-hint">{{ t('practiceSet.part.hint') }}</p>
                    <div class="grid gap-2 sm:grid-cols-2">
                        <button v-for="c in partChoices" :key="c.value" type="button" class="btn-secondary min-h-12 justify-center" :data-set-part="c.value" @click="choosePart(c.value)">{{ c.label }}</button>
                    </div>
                </section>

                <!-- A phone: the set's size first, and nothing made (or downloaded) until the tap. -->
                <section v-if="phase === 'confirm'" class="card space-y-4 p-5" aria-labelledby="set-confirm" data-set-confirm>
                    <h2 id="set-confirm" class="t-section">{{ t('practiceSet.confirm.title') }}</h2>
                    <p class="text-muted" data-set-size>{{ t('practiceSet.confirm.text', { mb: sizeMb }) }}</p>
                    <div class="flex flex-wrap gap-2.5">
                        <button type="button" class="btn-primary min-h-12 flex-[1_1_160px] justify-center" data-set-go @click="confirmMake">{{ t('practiceSet.confirm.go') }}</button>
                        <button type="button" class="btn-secondary min-h-12 flex-[1_1_160px] justify-center" data-set-not-now @click="notNow">{{ t('practiceSet.confirm.notNow') }}</button>
                    </div>
                </section>

                <section v-if="phase === 'making'" class="card space-y-3 p-5" role="status" data-set-making>
                    <p class="flex items-center gap-3 font-semibold text-cream"><span class="spinner size-5" aria-hidden="true"></span>{{ t('practiceSet.making', { count: songs.length }) }}</p>
                    <div class="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full bg-accent transition-[width]" :style="{ width: Math.round(progress * 100) + '%' }"></div></div>
                    <p class="t-hint">{{ t('practiceSet.makingHint') }}</p>
                </section>

                <!-- The one-file player (components/set-player.js): the lock screen says your part and the group, the album the
                     rehearsal or Practise the set. -->
                <SetPlayer v-if="phase === 'ready' && songs.length" :songs="songs" :url="url" :starts="starts" :total="total" :start-at="startAt" :kind="kind"
                    :album="fromEvent ? event.name : t('practiceSet.title')" :lock-artist="(song, part) => (part ? t('practiceSet.lockLine', { part, group: group.name }) : group.name)"
                    @kind="setKind" @index="lastIndex = $event" />

                <p v-if="skipped && phase !== 'loading'" class="t-hint" data-set-skipped>{{ t('practiceSet.skipped', { count: skipped }) }}</p>
            </div>
        </AppScreen>`,
};
