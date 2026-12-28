// Practise away (docs/plus-sales-plan.md 7.1; behind practice_set, on with it after Hillel's iPhone pass): the choir set's
// one-file player (components/set-player.js) for a singer on their own: library songs of their choosing, each with their
// part louder or without it, playing on with the phone locked, in the background and offline once made. It's Plus, with
// the first song free: the same free song as the learning tracks' (tracks.claim, `for: away`), fixed by whichever is used
// first. Practising in the open app, and the site's part pages, stay free and untouched. The list lives on this device.

import { markRaw } from 'vue';
import { api } from '../api.js';
import { AppScreen } from '../components/page.js';
import { Modal } from '../components/ui.js';
import { AccountWall } from '../components/account-wall.js';
import { LoadingBlock } from '../components/screen-loading.js';
import { Icon } from '../components/icon.js';
import { PlusMoment } from '../components/plus-moment.js';
import { SetPlayer } from '../components/set-player.js';
import { t } from '../i18n.js';
import { navigate } from '../router.js';
import { account, loadAccount, loadAuthConfig } from '../stores/account.js';
import { isPlus, loadBilling } from '../stores/plan.js';
import { local } from '../storage.js';
import { listTemplates, loadTemplate, templatePartName } from '../templates.js';
import { songTitle } from '../song-titles.js';
import { count } from '../usage.js';
import { estimateMb, isFresh, setSignature, timeline } from '../practice-set.js';
import { keepSet, keptSet, setKey, sweepSets } from '../practice-set-store.js';

/** The singer's list, on this device: `[{ templateId, partKey }]`, the newest added first. */
const LIST = 'stackapella.away.list';
export const MOST_SONGS = 12;

export function readList() {
    try {
        const list = JSON.parse(local.get(LIST) || '[]');
        return Array.isArray(list) ? list.filter((s) => typeof s?.templateId === 'string').slice(0, MOST_SONGS) : [];
    } catch {
        return [];
    }
}

export const keepList = (list) => local.set(LIST, JSON.stringify(list.slice(0, MOST_SONGS)));

/** A song added (first), or moved to the top if it's there. */
export function withSong(list, templateId) {
    const kept = list.find((s) => s.templateId === templateId);
    return [kept ?? { templateId, partKey: null }, ...list.filter((s) => s.templateId !== templateId)].slice(0, MOST_SONGS);
}

/**
 * Which songs may play: all with Plus; else the free song alone (`free`), or, before any is fixed, none yet (`claim`:
 * the first song, offered to be the free one). `{ open, locked, claim }`, template ids.
 */
export function awayAccess(list, { plus, freeSong }) {
    const ids = list.map((s) => s.templateId);
    if (plus) return { open: ids, locked: [], claim: null };
    if (freeSong) return { open: ids.filter((id) => id === freeSong), locked: ids.filter((id) => id !== freeSong), claim: null };
    return { open: [], locked: ids.slice(1), claim: ids[0] ?? null };
}

export const PractiseAwayView = {
    components: { AccountWall, AppScreen, Icon, LoadingBlock, Modal, PlusMoment, SetPlayer },
    setup: () => ({ MOST_SONGS }),
    data: () => ({ list: [], titles: {}, templates: {}, phase: 'loading', failed: null, progress: 0, url: null, starts: [], total: 0, startAt: 0, lastIndex: 0, kind: 'louder', songs: [], confirmed: false, sizeMb: 0, plusFor: null, claiming: false, picking: null, adding: false, library: [], pick: '' }),
    computed: {
        signedIn: () => !!account.me,
        access() {
            return awayAccess(this.list, { plus: isPlus(), freeSong: account.config?.tracks?.freeSong ?? null });
        },
        /** The song whose part is asked next (one of theirs to play with no part chosen yet). */
        needsPart() {
            return this.list.find((s) => this.access.open.includes(s.templateId) && !s.partKey && this.templates[s.templateId]) ?? null;
        },
    },
    mounted() {
        this.open();
    },
    beforeUnmount() {
        if (this.url) URL.revokeObjectURL(this.url);
    },
    watch: {
        /**
         * Each step replaces the one before, and the button that was pressed with it: when that leaves focus on the page,
         * it moves to the new step's heading (or Play, or Try again), so the keyboard and a screen reader carry on there.
         */
        phase(now) {
            this.$nextTick(() => {
                if (this.focusPending()) return;
                const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;
                if (!lost) return;
                const target = { claim: '#away-free', pick: '#away-part', confirm: '#away-confirm', making: '[data-away-making]', ready: '[data-set-play]', plus: '[data-away-plus-go]', failed: '[data-away-retry]' }[now];
                if (target) document.querySelector(`[data-practise-away] ${target}`)?.focus();
            });
        },
    },
    methods: {
        async open() {
            this.phase = 'loading';
            await Promise.all([loadAuthConfig(), loadAccount()]).catch((error) => console.warn('The account did not load for Practise away', error));
            // Home only when the server says it's off: settings that couldn't be asked are said, with Try again.
            if (!account.config) {
                this.phase = 'lost';
                return;
            }
            if (!account.config.practiceSet) {
                navigate('/', { replace: true });
                return;
            }
            // Opened from a song's sheet (?song=): that song first on the list, and the address made plain.
            const asked = new URLSearchParams(location.search).get('song');
            this.list = asked ? withSong(readList(), asked) : readList();
            keepList(this.list);
            if (asked) history.replaceState(history.state, '', '/away');
            if (!account.me) {
                this.phase = 'wall';
                return;
            }
            await loadBilling().catch((error) => console.warn('The plan did not load for Practise away', error));
            sweepSets();
            await this.gather();
        },
        /** A song's part under its title (the one list: the UX check, 2026-11-30), as the player says it; else none yet. */
        partLine(entry) {
            const song = this.songs.find((x) => x.templateId === entry.templateId);
            const part = song?.template?.parts?.find((p) => p.key === song.partKey);
            if (part) return t('groups.yourPart', { part: templatePartName(part) });
            return song ? t('practiceSet.allParts') : '';
        },
        t,
        title(id) {
            return this.titles[id] ?? id;
        },
        /** Each song on the list loaded (its title, its parts), then the set made from the ones that may play. */
        async gather() {
            this.phase = 'loading';
            await Promise.all(this.list.map(async (s) => {
                if (this.templates[s.templateId]) return;
                try {
                    const template = markRaw(await loadTemplate(s.templateId));
                    this.templates = { ...this.templates, [s.templateId]: template };
                    this.titles = { ...this.titles, [s.templateId]: songTitle(template) };
                } catch (error) {
                    console.warn('A song did not load for Practise away', s.templateId, error);
                }
            }));
            this.start();
        },
        start() {
            if (!this.list.length) {
                this.phase = 'empty';
                return;
            }
            if (!this.access.open.length) {
                this.phase = this.access.claim ? 'claim' : 'plus';
                return;
            }
            if (this.needsPart) {
                this.picking = this.needsPart.templateId;
                this.phase = 'pick';
                return;
            }
            this.make();
        },
        parts(id) {
            return (this.templates[id]?.parts ?? []).filter((p) => p.kind !== 'instrument').map((p) => ({ key: p.key, label: templatePartName(p) }));
        },
        choosePart(id, key) {
            this.list = this.list.map((s) => (s.templateId === id ? { ...s, partKey: key } : s));
            keepList(this.list);
            this.picking = null;
            this.start();
        },
        /** Add a song (item 16): the library's songs, those on the list already greyed. */
        async openAdd() {
            this.pick = '';
            this.adding = true;
            this.library = (await listTemplates().catch(() => [])).map((s) => ({ id: s.id, title: songTitle(s) }));
        },
        addPicked() {
            if (!this.pick) return;
            this.list = withSong(this.list, this.pick);
            keepList(this.list);
            this.adding = false;
            this.start();
        },
        remove(id) {
            const at = this.list.findIndex((s) => s.templateId === id);
            this.list = this.list.filter((s) => s.templateId !== id);
            keepList(this.list);
            this.start();
            // Its row goes with the button: focus on the next song's Remove, else the one before, else the list's heading,
            // once the list is back (the set is gathered again, and the list waits while it loads).
            const next = this.list[at] ?? this.list[at - 1];
            this.focusAfter = next ? `[data-practise-away] [data-away-remove="${next.templateId}"]` : '[data-practise-away] #away-list';
            this.$nextTick(() => this.focusPending());
        },
        /** Focus kept for when its place is back on the page (remove's); true once given. */
        focusPending() {
            const target = this.focusAfter && document.querySelector(this.focusAfter);
            if (!target) return false;
            target.focus();
            this.focusAfter = null;
            return true;
        },
        /** A locked song tapped: the Plus sheet, in place (pulled, never pushed). */
        locked(id) {
            this.plusFor = id;
        },
        /** The first song, made the free one (the same free song as the learning tracks'). */
        async claim() {
            const id = this.access.claim;
            if (!id || this.claiming) return;
            this.claiming = true;
            try {
                const { data } = await api.tracks.claim(id, 'away');
                account.config = { ...account.config, tracks: { ...(account.config?.tracks ?? {}), freeSong: data.freeSong } };
                this.start();
            } catch (error) {
                if (error?.code === 'free_song_used') {
                    account.config = { ...account.config, tracks: { ...(account.config?.tracks ?? {}), freeSong: error.body?.tracks?.freeSong ?? null } };
                    this.start();
                } else {
                    console.warn('The free song was not claimed', error);
                    this.failed = t(error?.code === 'offline' ? 'common.offline' : 'practiceSet.failed');
                    this.phase = 'failed';
                }
            } finally {
                this.claiming = false;
            }
        },
        /** Renders the songs that may play into one file (or opens the one kept from last time), ready to play. */
        async make() {
            const back = this.starts.length === this.songs.length ? Math.min(this.lastIndex, Math.max(0, this.songs.length - 1)) : 0;
            const open = this.list.filter((s) => this.access.open.includes(s.templateId) && this.templates[s.templateId]);
            this.songs = open.map((s) => ({ templateId: s.templateId, title: this.title(s.templateId), template: this.templates[s.templateId], partKey: s.partKey, seconds: 0, ai: false }));
            this.phase = 'loading';
            this.starts = [];
            this.progress = 0;
            try {
                const render = await import('../practice-set-render.js');
                const key = setKey('away', this.kind); // never a choir's kept set
                const sig = setSignature(this.songs, this.kind, `${render.SAMPLE_RATE}:${render.KBPS}`);
                const kept = await keptSet(key);
                let made = isFresh(kept, sig) ? { blob: kept.blob, songs: kept.songs } : null;
                if (!made) {
                    if (!navigator.onLine) {
                        this.failed = t('practiseAway.offline');
                        this.phase = 'failed';
                        return;
                    }
                    if (globalThis.matchMedia?.('(pointer: coarse)').matches && !this.confirmed) {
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
                this.phase = 'ready';
            } catch (error) {
                console.warn('Practise away could not make the set', error);
                this.failed = error?.code === 'offline' ? t('common.offline') : t('practiceSet.failed');
                this.phase = 'failed';
            }
        },
        confirmMake() {
            this.confirmed = true;
            this.make();
        },
        setKind(kind) {
            if (kind === this.kind) return;
            this.kind = kind;
            this.make();
        },
    },
    template: `
        <AppScreen :title="t('practiseAway.title')" back="/" data-ui="practise-away">
            <div class="space-y-6" data-practise-away :data-away-phase="phase">
                <p class="t-lead">{{ t('practiseAway.lead') }}</p>
                <AccountWall v-if="phase === 'wall'" reason="songs" next="/away" />
                <LoadingBlock v-if="phase === 'lost'" failed data-away-lost @retry="open" />
                <p v-if="phase === 'loading'" class="text-muted" role="status">{{ t('create.loading') }}</p>
                <!-- Nothing yet (the UX review's item 16): Add a song, here, from the library (the group's Share a song's picker). -->
                <div v-if="phase === 'empty'" class="space-y-3" data-away-empty>
                    <p class="text-muted">{{ t('practiseAway.empty') }}</p>
                    <button type="button" class="btn-primary" data-away-add @click="openAdd"><Icon name="plus" :size="16" /> {{ t('practiseAway.addSong') }}</button>
                </div>
                <p v-if="phase === 'failed'" class="alert-inline text-[15px]" style="--alert-c: var(--color-bad)" role="alert"><span>{{ failed }}</span></p>
                <button v-if="phase === 'failed' && list.length" type="button" class="btn-secondary" data-away-retry @click="gather">{{ t('common.tryAgain') }}</button>

                <!-- The first song free (the learning tracks' free song): offered, never taken without the tap. -->
                <section v-if="phase === 'claim'" class="card space-y-4 p-5" aria-labelledby="away-free" data-away-claim>
                    <!-- The line itself says the first song is free, so no eyebrow repeats it (the UX check, 2026-11-29). -->
                    <p id="away-free" tabindex="-1" class="text-cream outline-none">{{ t('practiseAway.free.text', { song: title(access.claim) }) }}</p>
                    <button type="button" class="btn-primary min-h-12 justify-center" :aria-disabled="claiming ? 'true' : null" data-away-claim-go @click="claim">{{ t('practiseAway.free.go', { song: title(access.claim) }) }}</button>
                </section>
                <!-- Nothing open without Plus (the free song went to another): the Plus sheet's words in place. -->
                <section v-if="phase === 'plus'" class="card space-y-4 p-5" data-away-plus>
                    <p class="text-cream">{{ t('practiseAway.plus.text') }}</p>
                    <button type="button" class="btn-primary min-h-12 justify-center" data-away-plus-go @click="locked(list[0]?.templateId)">{{ t('practiseAway.plus.go') }}</button>
                </section>

                <!-- Their part in a song, asked once a song. -->
                <section v-if="phase === 'pick' && picking" class="card space-y-4 p-5" aria-labelledby="away-part" data-away-pick>
                    <h2 id="away-part" tabindex="-1" class="t-section outline-none">{{ t('practiseAway.part', { song: title(picking) }) }}</h2>
                    <div class="grid gap-2 sm:grid-cols-2">
                        <button v-for="p in parts(picking)" :key="p.key" type="button" class="btn-secondary min-h-12 justify-center" :data-away-part="p.key" @click="choosePart(picking, p.key)">{{ p.label }}</button>
                    </div>
                </section>

                <section v-if="phase === 'confirm'" class="card space-y-4 p-5" aria-labelledby="away-confirm" data-away-confirm>
                    <h2 id="away-confirm" tabindex="-1" class="t-section outline-none">{{ t('practiceSet.confirm.title') }}</h2>
                    <p class="text-muted">{{ t('practiceSet.confirm.text', { mb: sizeMb }) }}</p>
                    <button type="button" class="btn-primary min-h-12 justify-center" data-away-go @click="confirmMake">{{ t('practiceSet.confirm.go') }}</button>
                </section>

                <section v-if="phase === 'making'" class="card space-y-3 p-5 outline-none" role="status" tabindex="-1" data-away-making>
                    <p class="flex items-center gap-3 font-semibold text-cream"><span class="spinner size-5" aria-hidden="true"></span>{{ t('practiceSet.making', { count: songs.length }) }}</p>
                    <div class="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full bg-accent transition-[width]" :style="{ width: Math.round(progress * 100) + '%' }"></div></div>
                    <p class="t-hint">{{ t('practiceSet.makingHint') }}</p>
                </section>

                <SetPlayer v-if="phase === 'ready' && songs.length" :songs="songs" :url="url" :starts="starts" :total="total" :start-at="startAt" :kind="kind"
                    :album="t('practiseAway.title')" :lock-artist="(song, part) => (part ? t('groups.yourPart', { part }) : '')" play-count="away_play" :list="false"
                    @kind="setKind" @index="lastIndex = $event" />

                <!-- The one list (the player keeps none of its own here): each song with its part, Plus's locked ones marked and
                     opening the sheet; Remove; how to add more. -->
                <section v-if="list.length && phase !== 'wall' && phase !== 'loading'" class="space-y-3" aria-labelledby="away-list" data-away-list>
                    <h2 id="away-list" tabindex="-1" class="t-section outline-none">{{ t('practiseAway.list') }}</h2>
                    <ul class="card divide-y divide-line overflow-hidden p-0">
                        <li v-for="s in list" :key="s.templateId" class="flex min-h-14 items-center gap-3 px-4 py-2" :data-away-song="s.templateId">
                            <span class="min-w-0 flex-1"><span class="block truncate font-semibold text-cream" translate="no">{{ title(s.templateId) }}</span>
                                <span v-if="access.locked.includes(s.templateId)" class="block text-sm text-muted">{{ t('practiseAway.withPlus') }}</span>
                                <span v-else-if="partLine(s)" class="block text-sm text-muted" data-away-part>{{ partLine(s) }}</span></span>
                            <button v-if="access.locked.includes(s.templateId)" type="button" class="btn-secondary btn-sm gap-1.5" :data-away-locked="s.templateId" @click="locked(s.templateId)"><Icon name="lock" :size="14" />{{ t('practiseAway.unlock') }}</button>
                            <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-cream" :aria-label="t('practiseAway.remove', { song: title(s.templateId) })" :data-away-remove="s.templateId" @click="remove(s.templateId)"><Icon name="close" :size="18" /></button>
                        </li>
                    </ul>
                    <p class="flex flex-wrap items-center gap-x-3 text-sm text-muted"><button v-if="list.length < MOST_SONGS" type="button" class="link tap-44 font-semibold" data-away-add @click="openAdd">{{ t('practiseAway.addSong') }}</button><span>{{ t('practiseAway.most', { count: MOST_SONGS }) }}</span></p>
                </section>

                <!-- Which song: the library, as the group's Share a song asks it. -->
                <Modal v-if="adding" :title="t('practiseAway.addSong')" @close="adding = false">
                    <form class="space-y-4" data-away-picker @submit.prevent="addPicked">
                        <label class="block text-sm text-muted">{{ t('groups.whichSong') }}
                            <select v-model="pick" class="input mt-1" required data-away-pick-song>
                                <option value="" disabled>{{ t('groups.pickSong') }}</option>
                                <option v-for="s in library" :key="s.id" :value="s.id" :disabled="list.some((x) => x.templateId === s.id)" translate="no">{{ s.title }}</option>
                            </select>
                        </label>
                        <div class="flex justify-end gap-3">
                            <button type="button" class="btn-secondary" @click="adding = false">{{ t('common.cancel') }}</button>
                            <button type="submit" class="btn-primary" :disabled="!pick">{{ t('practiseAway.addIt') }}</button>
                        </div>
                    </form>
                </Modal>
                <PlusMoment v-if="plusFor" :title="t('practiseAway.plus.title')" :text="t('practiseAway.plus.text')" from="away" next="/away" price @close="plusFor = null" />
            </div>
        </AppScreen>`,
};
