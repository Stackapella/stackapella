// Part leaderboards (docs/leaderboards-plan.md; contract: boards.*), the least to build on the
// backend's foundation. After a recorded take of a song's part: "Your best", where you stand among
// friends and worldwide, or one line on why it didn't count (the server judges), and Challenge a
// friend. On the song page: a part's board, Friends or Everyone, the top ten and your place. The
// worldwide board is opt-in, 18 and over, asked once after a first counted score. Course lessons
// never have boards; guests see "Make an account to compete" on the song page only. Someone else's
// name on a board can be reported (reports.create's boardEntryId): two people's reports hold it off
// the worldwide board until an admin looks.

import { AccountWall } from './account-wall.js';
import { Icon } from './icon.js';
import { APP_VERSION, ApiError, call } from '../api.js';
import { formatDate, t, tk } from '../i18n.js';
import { account } from '../stores/account.js';
import { navigate } from '../router.js';
import { audio } from '../audio.js';
import { local } from '../storage.js';
import { count } from '../usage.js';
import { Modal, toast } from './ui.js';
// What the scores were made with (a new scorer or pitch detector starts new boards).
import { SCORING_VERSION } from '../scoring.js';
import { PITCH_DETECTOR_VERSION } from '../pitchtrack.js';
import { NewRecord } from '../game/record.js';
import { InitialsPicker, boardName, byInitials } from '../game/initials.js';
import { dailyFor } from '../game/daily.js';
import { effect } from '../game/effects.js';
import { game } from '../skin.js';

const ASKED = 'stackapella.boards.asked'; // the worldwide question, asked once on this device
const OUTPUT = { speakers: 'speaker', wired: 'wired', bluetooth: 'bluetooth' };
// Why a take didn't count, as the server says.
const WHY = {
    mode: tk('boards.why.mode'),
    key: tk('boards.why.key'),
    speed: tk('boards.why.speed'),
    guide: tk('boards.why.guide'),
    timing: tk('boards.why.timing'),
    bluetooth: tk('boards.why.bluetooth'),
    take: tk('boards.why.take'),
};

/** A recorded take's score, sent for the server to judge: `{ counted, why, best, improved }`. */
export async function submitScore({ templateId, templateVersion, partKey, score, keyOffset = 0, guideMuted, takeId = null, source = null, paths = false }) {
    const body = {
        templateId,
        templateVersion,
        partKey,
        scoringVersion: SCORING_VERSION,
        pitchDetectorVersion: PITCH_DETECTOR_VERSION,
        score: Math.round(score),
        mode: 'record', // only a recording is scored
        keyOffset,
        speed: 1, // takes are recorded at full speed, whatever the practice speed
        guideMuted: !!guideMuted,
        timingChecked: audio.latencyFrames !== null && !audio.latencyEstimated,
        output: OUTPUT[audio.route] ?? 'unknown',
        appVersion: APP_VERSION,
        ...(takeId ? { takeId } : {}),
        // Flown in Fly the Song (its board entry is marked), and whether it took a harmony fork (then not ranked).
        ...(source ? { source } : {}),
        ...(paths ? { paths: true } : {}),
    };
    // Game mode's daily challenge: a take of the day's song part, started from it, goes on its board too.
    const day = dailyFor(templateId, partKey);
    if (day) body.daily = day; // counted as sung by Sing itself, in either skin (js/daily-pick.js countSung)
    return (await call('boards.scores.submit', { body })).data;
}

/**
 * A part's board: `{ entries, you, onGlobal, current, olderVersions, ... }`; scope 'friends',
 * 'global' or (game mode) 'month', everyone's bests this month; `version` an earlier arrangement's
 * board (read only), else the current one.
 */
export async function boardOf(templateId, partKey, scope, version = null) {
    // Game mode's "This month" (game/effects.js, monthly): everyone's bests set this month.
    const query = scope === 'month' ? { scope: 'global', period: 'month' } : { scope, ...(version ? { version } : {}) };
    return (await call('boards.show', { params: { template: templateId, part: partKey }, query })).data;
}

/** Shows your best score on the worldwide boards, or stops (18 and over only). */
export async function setGlobal(on) {
    return (await call('boards.global.update', { body: { on } })).data;
}

/** The worldwide question (18 and over), once: Not now is the safe answer. */
export const GlobalSheet = {
    components: { Modal },
    emits: ['close'],
    data: () => ({ busy: false }),
    template: `
        <Modal :title="t('boards.optIn.title')" @close="$emit('close')">
            <div class="space-y-4" data-boards-optin>
                <p class="text-cream">{{ t('boards.optIn.body') }}</p>
                <div class="flex flex-wrap justify-end gap-3">
                    <button ref="safe" type="button" class="btn-secondary" :disabled="busy" @click="$emit('close')">{{ t('boards.optIn.notNow') }}</button>
                    <button type="button" class="btn-primary" :disabled="busy" @click="yes">{{ t('boards.optIn.yes') }}</button>
                </div>
            </div>
        </Modal>`,
    mounted() {
        this.$nextTick(() => this.$refs.safe?.focus());
    },
    methods: {
        async yes() {
            this.busy = true;
            try {
                await setGlobal(true);
                toast(t('boards.optIn.done'));
                this.$emit('close');
            } catch (error) {
                console.warn('The worldwide board choice was not saved', error);
                toast(t('boards.optIn.failed'), { tone: 'error' });
            } finally {
                this.busy = false;
            }
        },
    },
};

// The reasons a name can be reported (reports.create's reason), the likely one first.
const REASONS = {
    offensive: tk('boards.report.reasons.offensive'),
    personal: tk('boards.report.reasons.personal'),
    spam: tk('boards.report.reasons.spam'),
    other: tk('boards.report.reasons.other'),
};

/** Report someone's name on a part's board: a reason, an optional note, then thanks. */
export const ReportName = {
    components: { Modal },
    props: { entry: { type: Object, required: true }, partName: { type: String, required: true } },
    emits: ['close'],
    data: () => ({ reason: 'offensive', note: '', website: '', busy: false }),
    setup: () => ({ REASONS, boardName }),
    template: `
        <Modal :title="t('boards.report.title')" @close="$emit('close')">
            <form class="space-y-4" data-board-report @submit.prevent="send">
                <p class="text-cream">{{ t('boards.report.who', { name: boardName(entry), part: partName }) }}</p>
                <fieldset class="space-y-3">
                    <legend class="label">{{ t('boards.report.why') }}</legend>
                    <label v-for="(label, r) in REASONS" :key="r" class="check-row"><input v-model="reason" type="radio" :value="r" class="radio" /> {{ t(label) }}</label>
                </fieldset>
                <label class="block space-y-1.5"><span class="label">{{ t('boards.report.note') }}</span><textarea v-model="note" class="input min-h-20 w-full" maxlength="500" rows="3"></textarea></label>
                <input v-model="website" type="text" name="website" class="hidden" tabindex="-1" autocomplete="off" aria-hidden="true" />
                <div class="flex flex-wrap justify-end gap-3">
                    <button type="button" class="btn-secondary" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" class="btn-primary" :disabled="busy">{{ t('boards.report.send') }}</button>
                </div>
            </form>
        </Modal>`,
    methods: {
        async send() {
            this.busy = true;
            try {
                await call('reports.create', { body: { boardEntryId: this.entry.id, reason: this.reason, note: this.note.trim(), website: this.website } });
                toast(t('boards.report.thanks'));
                this.$emit('close');
            } catch (error) {
                if (error instanceof ApiError && error.status === 404) {
                    toast(t('boards.report.gone'));
                    this.$emit('close');
                } else {
                    console.warn('The report was not sent', error);
                    toast(t('boards.report.failed'), { tone: 'error' });
                }
            } finally {
                this.busy = false;
            }
        },
    },
};

/** After a recorded take of a song's part: your best and where you stand, or why it didn't count. */
/** A challenge link for a part, to the share sheet (or copied): from a take's result and an empty friends' board. */
export async function challengeFriend({ templateId, partKey, partName, songTitle, score }) {
    try {
        const { url } = (await call('boards.challenges.create', { body: { templateId, partKey } })).data;
        const text = t('boards.challenge.text', { score, part: partName, song: songTitle });
        if (navigator.share) {
            await navigator.share({ text, url }).catch((error) => {
                if (error?.name !== 'AbortError') throw error;
            });
        } else {
            await navigator.clipboard.writeText(`${text} ${url}`);
            toast(t('boards.challenge.copied'));
        }
    } catch (error) {
        console.warn('The challenge was not made', error);
        toast(t('boards.challenge.failed'), { tone: 'error' });
    }
}

export const TakeBest = {
    components: { GlobalSheet, NewRecord, InitialsPicker },
    props: { templateId: { type: String, required: true }, templateVersion: { type: Number, required: true }, partKey: { type: String, required: true }, partName: { type: String, required: true }, songTitle: { type: String, required: true }, score: { type: Number, required: true }, keyOffset: { type: Number, default: 0 }, guideMuted: Boolean, takeId: { type: String, default: null } },
    emits: ['result'], // the board's answer (game mode's ghost keeps a new best's line)
    data: () => ({ result: null, friends: null, global: null, asking: false, challenging: false, naming: false }),
    setup: () => ({ WHY, account, game }),
    template: `
        <div v-if="result" class="space-y-1 text-sm" data-take-best>
            <!-- Game mode: the result as a block (frontend2's split: the score large, the new best, the ranks on their own line, Challenge a friend as a button). -->
            <div v-if="result.counted && game()" class="space-y-2" data-ui="take-best">
                <p class="flex flex-wrap items-center gap-x-3 gap-y-2 text-cream"><b data-best>{{ t('boards.best', { score: result.best }) }}</b><NewRecord v-if="recordShown" :best="result.best" :before="result.before ?? null" /><span v-else-if="result.improved" class="chip-accent">{{ t('boards.newBest') }}</span></p>
                <p v-if="rankLine || result.daily?.counted" class="text-muted" data-ui="take-ranks"><span v-if="rankLine">{{ rankLine }}</span><span v-if="result.daily?.counted" data-daily-rank><template v-if="rankLine"> · </template>{{ t('game.daily.rank', { rank: result.daily.rank }) }}</span></p>
                <button type="button" class="btn-secondary btn-sm" :disabled="challenging" @click="challenge">{{ t('boards.challenge.button') }}</button>
            </div>
            <p v-else-if="result.counted" class="text-cream"><b data-best>{{ t('boards.best', { score: result.best }) }}</b><!-- Game mode's NEW RECORD in place of "a new best" (docs/game-elements-plan.md): only on a best the board counted --><NewRecord v-if="recordShown" :best="result.best" :before="result.before ?? null" /><span v-else-if="result.improved" class="text-muted"> · {{ t('boards.newBest') }}</span><span v-if="rankLine" class="text-muted"> · {{ rankLine }}</span><span v-if="result.daily?.counted" class="text-muted" data-daily-rank> · {{ t('game.daily.rank', { rank: result.daily.rank }) }}</span>
                <button type="button" class="link ms-2" :disabled="challenging" @click="challenge">{{ t('boards.challenge.button') }}</button></p>
            <p v-else class="text-muted">{{ WHY[result.why] ? t(WHY[result.why]) : t('boards.why.other') }}</p>
            <!-- Game mode's arcade initials, offered on a new record (docs/game-elements-plan.md) -->
            <button v-if="recordShown && account.me && account.me.boardsName !== 'initials'" type="button" class="link tap-44" data-enter-initials @click="naming = true">{{ t('game.initials.enter') }}</button>
            <InitialsPicker v-if="naming" @close="naming = false" />
            <GlobalSheet v-if="asking" @close="asking = false" />
        </div>`,
    computed: {
        /** Game mode's NEW RECORD, on a best the board counted. */
        recordShown() {
            return !!(this.result?.counted && this.result.improved && effect('celebrations'));
        },
        rankLine() {
            const parts = [];
            if (this.friends?.you?.rank) parts.push(t('boards.rankFriends', { rank: this.friends.you.rank }));
            if (this.global?.onGlobal && this.global?.you?.rank) parts.push(t('boards.rankWorld', { rank: this.global.you.rank }));
            return parts.join(' · ');
        },
    },
    async created() {
        if (!account.me) return; // a guest's takes aren't scored on the boards
        try {
            this.result = await submitScore(this);
        } catch (error) {
            if (!(error instanceof ApiError)) console.warn('The score was not sent', error);
            return; // an old app or offline: the take's own result says enough
        }
        this.$emit('result', this.result);
        if (!this.result.counted) return;
        const [friends, global] = await Promise.allSettled([boardOf(this.templateId, this.partKey, 'friends'), boardOf(this.templateId, this.partKey, 'global')]);
        this.friends = friends.status === 'fulfilled' ? friends.value : null;
        this.global = global.status === 'fulfilled' ? global.value : null;
        // The worldwide question, once, after a first counted score (18 and over, not already on it).
        if (account.me.isAdult && this.global && !this.global.onGlobal && !local.get(ASKED)) {
            local.set(ASKED, '1');
            this.asking = true;
        }
    },
    methods: {
        /** A challenge link for this part, to the share sheet (or copied). */
        async challenge() {
            this.challenging = true;
            await challengeFriend({ templateId: this.templateId, partKey: this.partKey, partName: this.partName, songTitle: this.songTitle, score: this.result.best });
            this.challenging = false;
        },
    },
};

/**
 * A part's board on the song page: Friends or Everyone, the top ten and your place. A song whose
 * arrangement changed lists its earlier arrangements' boards, each read only.
 */
const SCOPE_WORDS = { friends: tk('boards.friends'), global: tk('boards.everyone'), month: tk('boards.month') };
// The switch's own words, short enough for one line at 360 px (its spoken name is SCOPE_WORDS').
const SCOPE_SHORT = { friends: tk('boards.friends'), global: tk('boards.everyone'), month: tk('boards.monthShort') };
// Each board's empty state: what it is, and how to get on it.
const EMPTY = {
    friends: { title: tk('boards.emptyFriends.title'), how: tk('boards.emptyFriends.how') },
    global: { title: tk('boards.empty'), how: tk('boards.emptyGlobalHow') },
    month: { title: tk('boards.monthEmpty'), how: tk('boards.emptyMonthHow') },
    version: { title: tk('boards.emptyVersion'), how: tk('boards.emptyVersionHow') },
};

export const PartBoard = {
    components: { AccountWall, Icon, ReportName },
    props: { templateId: { type: String, required: true }, partKey: { type: String, required: true }, partName: { type: String, required: true }, songTitle: { type: String, default: '' }, color: { type: String, default: null } },
    data: () => ({ open: false, scope: 'friends', board: null, failed: false, viewed: false, reporting: null, version: null, challenging: false }),
    setup: () => ({ account, boardName, byInitials, SCOPE_WORDS, SCOPE_SHORT, EMPTY, navigate }),
    // Hillel's mockup 1a: one card, "Leaderboard" with the part as a tag and a small switch to its
    // right, then a table (#, singer, score, date) with your row marked YOU, the earlier arrangements at its foot.
    template: `
        <div class="text-sm" data-part-board>
            <button v-if="!open" ref="opener" type="button" class="link inline-flex min-h-6 items-center" aria-expanded="false" @click="toggle">{{ t('boards.title', { part: partName }) }}</button>
            <!-- The part card's own lower half under a divider, never a third frame (docs/leaderboard-redesign-plan.md). -->
            <section v-else class="ge-board mt-1 space-y-3 border-t border-line pt-3" :aria-label="t('boards.title', { part: partName })">
                <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <!-- Its name is what it shows (the heading and the part), expanded; never a different spoken name. -->
                    <button ref="closer" type="button" class="flex min-h-6 items-center gap-2 text-start" aria-expanded="true" @click="toggle">
                        <span class="text-base font-bold text-cream" data-ui="board-title">{{ t('boards.heading') }}</span>
                        <span class="ge-board-part"><span class="size-2 rounded-full" :style="{ background: color ?? 'currentColor' }" aria-hidden="true"></span>{{ partName }}</span>
                    </button>
                    <!-- One row always: the whole width on a phone, the options sharing it (never stacked). -->
                    <div v-if="account.me" class="seg ge-board-scope flex w-full sm:w-auto" role="radiogroup" :aria-label="t('boards.scope')">
                        <button v-for="s in scopes" :key="s" type="button" role="radio" :aria-checked="scope === s" class="seg-option tap-44 min-w-0 flex-1 whitespace-nowrap leading-tight sm:flex-none" :aria-label="t(SCOPE_WORDS[s])" :data-board-scope="s" @click="choose(s)">{{ t(SCOPE_SHORT[s]) }}</button>
                    </div>
                </div>
                <AccountWall v-if="!account.me" reason="boards" bare />
                <template v-else>
                    <p v-if="failed" class="text-muted" role="status">{{ t('boards.failed') }}</p>
                    <p v-else-if="!board" class="text-muted" role="status">{{ t('boards.loading') }}</p>
                    <!-- Empty: what it is and how to get on it, per board; nothing drawn. -->
                    <div v-else-if="!board.entries.length" class="ge-board-empty rounded-xl border border-dashed border-line px-4 py-5 text-center" data-board-empty :data-scope="scope">
                        <p class="font-semibold text-cream" data-ui="board-empty-title">{{ t(EMPTY[version ? 'version' : scope].title) }}</p>
                        <p class="mx-auto mt-1 max-w-sm text-muted">{{ scope === 'friends' && !version && board.you ? t('boards.emptyFriends.howWithBest', { score: board.you.score }) : t(EMPTY[version ? 'version' : scope].how, { part: partName, date: monthEnds }) }}</p>
                        <!-- No friend on it yet, but a best of yours on this part: the result's own Challenge a friend, here too. -->
                        <button v-if="scope === 'friends' && !version && board.you" type="button" class="btn-secondary btn-sm mt-3" data-ui="board-challenge" :disabled="challenging" @click="challenge">{{ t('boards.challenge.button') }}</button>
                    </div>
                    <table v-else class="w-full table-fixed border-separate border-spacing-y-1">
                        <thead>
                            <tr class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                                <th scope="col" class="w-10 px-1 text-start font-semibold">{{ t('boards.col.rank') }}</th>
                                <th scope="col" class="px-2 text-start font-semibold">{{ t('boards.col.singer') }}</th>
                                <th scope="col" class="w-14 px-2 text-end font-semibold">{{ t('boards.col.score') }}</th>
                                <th scope="col" class="hidden w-20 px-2 text-end font-semibold sm:table-cell">{{ t('boards.col.date') }}</th>
                                <th scope="col" class="w-11 p-0"><span class="sr-only">{{ t('boards.report.short') }}</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="e in board.entries" :key="e.id ?? e.rank + e.name" class="group" :class="e.you ? 'ge-board-you' : ''" data-board-entry :data-you="e.you ? '' : null">
                                <td class="rounded-s-xl px-1 py-2"><span class="ge-board-rank" :class="e.rank === 1 ? 'is-first' : ''">{{ e.rank }}</span></td>
                                <td class="overflow-hidden px-2 py-2">
                                    <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                        <span class="max-w-full shrink-0 truncate font-semibold text-cream" translate="no" :data-initials="byInitials(e) ? '' : null">{{ boardName(e) }}</span>
                                        <!-- Flown in Fly the Song: a small paper plane, a mark only (ranked as any take is). -->
                                        <span v-if="e.source === 'flight'" class="inline-flex shrink-0 text-muted" role="img" :aria-label="t('boards.flown')" :title="t('boards.flown')" data-board-flown><Icon name="plane" :size="14" /></span>
                                        <span v-if="e.you" class="ge-board-you-tag">{{ t('boards.youTag') }}</span>
                                    </span>
                                </td>
                                <td class="px-2 py-2 text-end text-base font-bold tabular-nums text-cream" data-ui="board-score">{{ e.score }}</td>
                                <td class="hidden whitespace-nowrap px-2 py-2 text-end text-muted sm:table-cell">{{ day(e.at) }}</td>
                                <td class="rounded-e-xl py-2 pe-2 text-end">
                                    <button v-if="!e.you && e.id" type="button" class="tap-44 inline-grid size-8 place-items-center rounded-full text-muted hover:bg-raised hover:text-cream" :aria-label="t('boards.report.button', { name: boardName(e) })" :title="t('boards.report.short')" data-report-entry @click="reporting = e"><Icon name="more" :size="16" /></button>
                                </td>
                            </tr>
                            <!-- Further down than tenth: a gap, then your own row, marked as the top ten's are. -->
                            <template v-if="youBelow">
                                <tr data-ui="board-gap" aria-hidden="true"><td class="px-1 text-center leading-none text-muted">⋯</td><td></td><td></td><td class="hidden sm:table-cell"></td><td></td></tr>
                                <tr class="ge-board-you" data-board-entry data-you>
                                    <td class="rounded-s-xl px-1 py-2"><span class="ge-board-rank">{{ board.you.rank }}</span></td>
                                    <td class="overflow-hidden px-2 py-2"><span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><span class="max-w-full shrink-0 truncate font-semibold text-cream" translate="no">{{ board.you.initials || account.me.name }}</span><span class="ge-board-you-tag">{{ t('boards.youTag') }}</span></span></td>
                                    <td class="px-2 py-2 text-end text-base font-bold tabular-nums text-cream" data-ui="board-score">{{ board.you.score }}</td>
                                    <td class="hidden px-2 py-2 sm:table-cell"></td>
                                    <td class="rounded-e-xl py-2"></td>
                                </tr>
                            </template>
                        </tbody>
                    </table>
                    <p v-if="board && board.entries.length && board.you && !board.you.rank && !board.entries.some((e) => e.you)" class="text-muted">{{ t('boards.yourBest', { score: board.you.score }) }}</p>
                    <p v-if="board && scope !== 'friends' && !board.onGlobal && account.me.isAdult" class="text-muted" data-not-on-global>{{ t('boards.notOnGlobalLead') }} <a href="/settings" class="link tap-44" @click.prevent="navigate('/settings')">{{ t('boards.notOnGlobalLink') }}</a></p>
                    <p v-if="version" class="border-t border-line pt-3 text-muted" data-board-version>{{ t('boards.versions.readOnly', { version }) }} <button type="button" class="link inline-flex min-h-6 items-center" @click="showVersion(null)">{{ t('boards.versions.back') }}</button></p>
                    <p v-else-if="board?.olderVersions?.length && scope !== 'month'" class="border-t border-line pt-3 text-muted" data-board-versions>{{ t('boards.versions.earlier') }}
                        <template v-for="(v, i) in board.olderVersions" :key="v"><template v-if="i">, </template><button type="button" class="link inline-flex min-h-6 items-center" @click="showVersion(v)">{{ t('boards.versions.version', { version: v }) }}</button></template></p>
                    <ReportName v-if="reporting" :entry="reporting" :part-name="partName" @close="reporting = null" />
                </template>
            </section>
        </div>`,
    computed: {
        /** You're on this board but below its top ten: shown as a row after a gap. */
        youBelow() {
            return !!(this.board?.entries.length && this.board.you?.rank && !this.board.entries.some((e) => e.you));
        },
        /** When this month's board starts again ("Dec 1"). */
        monthEnds() {
            return this.board?.endsAt ? formatDate(this.board.endsAt, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
        },
        /** Friends and Everyone; in game mode with Monthly boards on, This month too. */
        scopes: () => (effect('monthly') ? ['friends', 'global', 'month'] : ['friends', 'global']),
    },
    methods: {
        day(at) {
            return formatDate(at, { month: 'short', day: 'numeric' });
        },
        async challenge() {
            this.challenging = true;
            await challengeFriend({ templateId: this.templateId, partKey: this.partKey, partName: this.partName, songTitle: this.songTitle, score: this.board.you.score });
            this.challenging = false;
        },
        toggle() {
            this.open = !this.open;
            if (this.open && account.me && !this.board) this.load();
            // The button pressed is replaced by the other one: focus goes to it, never lost to the page.
            this.$nextTick(() => (this.open ? this.$refs.closer : this.$refs.opener)?.focus());
        },
        choose(scope) {
            this.scope = scope;
            if (scope === 'month') this.version = null; // a month is the current arrangement's
            this.load();
        },
        /** An earlier arrangement's board, or (null) back to the current one. */
        showVersion(version) {
            this.version = version;
            this.load();
        },
        async load() {
            this.board = null;
            this.failed = false;
            try {
                this.board = await boardOf(this.templateId, this.partKey, this.scope, this.version);
                if (!this.viewed) {
                    this.viewed = true;
                    count('leaderboard_viewed');
                }
            } catch (error) {
                if (this.version && error instanceof ApiError && error.status === 404) {
                    // An earlier arrangement with no one on it in this scope.
                    this.board = { entries: [], you: null, onGlobal: false, current: false, olderVersions: [] };
                    return;
                }
                console.warn('The board did not load', error);
                this.failed = true;
            }
        },
    },
};
