// Part leaderboards (docs/leaderboards-plan.md; contract: boards.*), the least to build on the
// backend's foundation. At the foot of a recorded take of a song's part that beats your best there: Add it to the leaderboard, and who
// will see it; nothing is sent before the tap (docs/one-look-ux.md, section 5). Then where you stand, Challenge a friend and Take it
// off. On the song page: a part's board, Friends or Everyone, the top ten and your place. The
// worldwide board is opt-in, 18 and over, asked once as someone with a score opens a leaderboard. Course lessons
// never have boards; guests see "Make an account to compete" on the song page only. Someone else's
// name on a board can be reported (reports.create's boardEntryId): two people's reports hold it off
// the worldwide board until an admin looks.

import { AccountWall } from './account-wall.js';
import { Icon } from './icon.js';
import { APP_VERSION, ApiError, call } from '../api.js';
import { formatDate, formatNumber, t, tk } from '../i18n.js';
import { account } from '../stores/account.js';
import { navigate } from '../router.js';
import { audio } from '../audio.js';
import { local } from '../storage.js';
import { count } from '../usage.js';
import { Modal, toast } from './ui.js';
// What the scores were made with (a new scorer or pitch detector starts new boards).
import { SCORING_VERSION } from '../scoring.js';
import { PITCH_DETECTOR_VERSION } from '../pitchtrack.js';
import { boardName, byInitials, showsInitials } from './initials.js';
import { dailyFor } from '../daily-pick.js';
import { hadArcade } from '../stores/appearance.js';
import { keepsTyped } from '../typed.js';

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
export async function submitScore({ templateId, templateVersion, partKey, score, keyOffset = 0, guideMuted, takeId = null }) {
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
    };
    // Today's song: a take of its part, started from it, goes on its board too.
    const day = dailyFor(templateId, partKey);
    if (day) body.daily = day; // counted as sung by Sing itself (js/daily-pick.js countSung)
    return (await call('boards.scores.submit', { body })).data;
}

/**
 * A part's board: `{ entries, you, onGlobal, current, olderVersions, ... }`; scope 'friends',
 * 'global' or 'month', everyone's bests this month; `version` an earlier arrangement's
 * board (read only), else the current one.
 */
export async function boardOf(templateId, partKey, scope, version = null) {
    // "This month": everyone's bests set this month.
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
    mixins: [keepsTyped((vm) => `report.name.${vm.entry.id}`, ['note'])],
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
                this.typedSent();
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

/** Taken off by hand on this device: from then on every score is asked for by a tap (else the next take would put it back). */
const TAKEN_OFF = 'stackapella.boards.takenOff';

/** Takes your own score on a part off every leaderboard it's on. */
export async function takeOff(templateId, partKey) {
    await call('boards.scores.remove', { params: { template: templateId, part: partKey } });
    local.set(TAKEN_OFF, '1');
}

/** Whether a take sung now would count, so an offer never ends in a no: the guide off, the timing checked, no Bluetooth. */
export const wouldCount = ({ guideMuted }) => !!guideMuted && audio.route !== 'bluetooth' && audio.latencyFrames !== null && !audio.latencyEstimated;

/**
 * What a take does (docs/one-look-ux.md, section 5): `offer` when it beats what's there (nothing is sent before the tap), `add` for
 * someone who had game mode on and is on this leaderboard already (as before the arcade look went; not once they've taken a score off), or null.
 */
export function takeStep({ score, you, had, takenOff }) {
    if (you && had && !takenOff) return 'add';
    return !you || Math.round(score) > you.score ? 'offer' : null;
}

/** At the foot of a recorded take: "Add it to the leaderboard" and who will see it; then where it stands, and Take it off. */
export const TakeBest = {
    components: { Icon },
    props: { templateId: { type: String, required: true }, templateVersion: { type: Number, required: true }, partKey: { type: String, required: true }, partName: { type: String, required: true }, songTitle: { type: String, required: true }, score: { type: Number, required: true }, keyOffset: { type: Number, default: 0 }, guideMuted: Boolean, takeId: { type: String, default: null } },
    emits: ['result'], // the server's answer (sing.js keeps a new best's line)
    data: () => ({ step: null, board: null, result: null, note: '', busy: false, challenging: false }),
    setup: () => ({ formatNumber, navigate }),
    template: `
        <section v-if="step" class="border-t border-line pt-4 text-sm" :aria-label="t('boards.heading')" data-take-best :data-step="step">
            <div v-if="step === 'added'" ref="after" tabindex="-1" role="status" class="space-y-1 outline-none" data-ui="take-best">
                <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-cream"><Icon name="check" :size="16" class="shrink-0" /><span><b data-best>{{ t('boards.add.on', { score: formatNumber(result.best) }) }}</b><span v-if="rankLine" data-ui="take-ranks"> · {{ rankLine }}</span></span>
                    <button type="button" class="link-quiet tap-44" :disabled="busy" data-take-off @click="off">{{ t('boards.add.takeOff') }}</button></p>
                <p class="flex flex-wrap items-center gap-x-4 gap-y-1"><a :href="boardUrl" class="link tap-44" data-see-board @click.prevent="navigate(boardUrl)">{{ t('boards.add.see') }}</a>
                    <button type="button" class="link tap-44" :disabled="challenging" @click="challenge">{{ t('boards.challenge.button') }}</button></p>
            </div>
            <div v-else class="space-y-1">
                <p v-if="note" ref="note" tabindex="-1" role="status" class="text-cream outline-none" data-take-note>{{ note }}</p>
                <template v-if="step === 'offer'">
                    <button type="button" class="link tap-44 font-semibold" :disabled="busy" data-add-to-board @click="add">{{ busy ? t('boards.add.adding') : t('boards.add.button') }}</button>
                    <p class="max-w-prose text-muted" data-who-sees>{{ who }}</p>
                </template>
            </div>
        </section>`,
    computed: {
        /** Who will see it, and how you're named there: said before anything is sent. */
        who() {
            const score = formatNumber(Math.round(this.score));
            const initials = showsInitials(account.me);
            if (this.board?.onGlobal) return (initials ? t('boards.add.whoWorldInitials', { score }) : t('boards.add.whoWorld', { score }));
            return (initials ? t('boards.add.whoInitials', { score }) : t('boards.add.who', { score }));
        },
        /** "#2 among friends", once there's someone to be second to, and today's place. */
        rankLine() {
            const parts = [];
            if (this.board?.you?.rank && this.board.entries.length > 1) parts.push(t('boards.rankFriends', { rank: this.board.you.rank }));
            if (this.result?.daily?.counted && this.result.daily.rank) parts.push(t('game.daily.rank', { rank: this.result.daily.rank }));
            return parts.join(' · ');
        },
        boardUrl: (vm) => `/t/${vm.templateId}?part=${encodeURIComponent(vm.partKey)}&board=1`,
    },
    async created() {
        if (!account.me || !wouldCount(this)) return; // a guest's takes, and those that can't count, are never offered
        try {
            this.board = await boardOf(this.templateId, this.partKey, 'friends'); // read only: nothing is sent
        } catch (error) {
            if (!(error instanceof ApiError)) console.warn('The leaderboard did not load', error);
            return; // no leaderboard for this song, or offline
        }
        const step = takeStep({ score: this.score, you: this.board.you, had: hadArcade(), takenOff: !!local.get(TAKEN_OFF) });
        if (step === 'add') await this.send();
        else this.step = step;
    },
    methods: {
        /** The score sent, and where it stands read back; answers whether it's on. */
        async send() {
            this.result = await submitScore(this).catch((error) => {
                console.warn('The score was not sent', error);
                return null;
            });
            if (!this.result) return false;
            this.$emit('result', this.result);
            if (!this.result.counted) return false;
            this.board = await boardOf(this.templateId, this.partKey, 'friends').catch((error) => {
                console.warn('The place was not read', error);
                return { ...this.board, you: null };
            });
            this.step = 'added';
            return true;
        },
        async add() {
            this.busy = true;
            const on = await this.send();
            this.busy = false;
            if (!on) {
                // The server's own reason, or that it didn't send; the offer stays only where trying again can help.
                this.note = !this.result ? t('boards.add.failed') : t(WHY[this.result.why] ?? 'boards.why.other');
                if (this.result) this.step = 'no';
            }
            this.$nextTick(() => (on ? this.$refs.after : this.$refs.note)?.focus());
        },
        async off() {
            this.busy = true;
            try {
                await takeOff(this.templateId, this.partKey);
                Object.assign(this, { step: 'offer', result: null, note: t('boards.add.off') });
                this.board = { ...this.board, you: null };
                this.$nextTick(() => this.$refs.note?.focus());
            } catch (error) {
                console.warn('The score was not taken off', error);
                toast(t('boards.add.offFailed'), { tone: 'error' });
            } finally {
                this.busy = false;
            }
        },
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
    components: { AccountWall, GlobalSheet, Icon, ReportName },
    props: { startOpen: Boolean, templateId: { type: String, required: true }, partKey: { type: String, required: true }, partName: { type: String, required: true }, songTitle: { type: String, default: '' }, color: { type: String, default: null } },
    data: () => ({ open: false, scope: 'friends', board: null, failed: false, viewed: false, reporting: null, version: null, challenging: false, asking: false, takingOff: false }),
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
                                <th scope="col" :class="board.you && !version ? 'w-20' : 'w-11'" class="p-0"><span class="sr-only">{{ t('boards.report.short') }}</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="e in board.entries" :key="e.id ?? e.rank + e.name" class="group" :class="e.you ? 'ge-board-you' : ''" data-board-entry :data-you="e.you ? '' : null">
                                <td class="rounded-s-xl px-1 py-2"><span class="ge-board-rank" :class="e.rank === 1 ? 'is-first' : ''">{{ e.rank }}</span></td>
                                <td class="overflow-hidden px-2 py-2">
                                    <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                        <span class="max-w-full shrink-0 truncate font-semibold text-cream" translate="no" :data-initials="byInitials(e) ? '' : null">{{ boardName(e) }}</span>
                                        <span v-if="e.you" class="ge-board-you-tag">{{ t('boards.youTag') }}</span>
                                    </span>
                                </td>
                                <td class="px-2 py-2 text-end text-base font-bold tabular-nums text-cream" data-ui="board-score">{{ e.score }}</td>
                                <td class="hidden whitespace-nowrap px-2 py-2 text-end text-muted sm:table-cell">{{ day(e.at) }}</td>
                                <td class="rounded-e-xl py-2 pe-2 text-end">
                                    <button v-if="!e.you && e.id" type="button" class="tap-44 inline-grid size-8 place-items-center rounded-full text-muted hover:bg-raised hover:text-cream" :aria-label="t('boards.report.button', { name: boardName(e) })" :title="t('boards.report.short')" data-report-entry @click="reporting = e"><Icon name="more" :size="16" /></button>
                                    <button v-else-if="e.you && !version" type="button" class="link-quiet tap-44 whitespace-nowrap text-xs" :disabled="takingOff" data-take-off @click="off">{{ t('boards.add.takeOff') }}</button>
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
                                    <td class="rounded-e-xl py-2 pe-2 text-end"><button v-if="!version" type="button" class="link-quiet tap-44 whitespace-nowrap text-xs" :disabled="takingOff" data-take-off @click="off">{{ t('boards.add.takeOff') }}</button></td>
                                </tr>
                            </template>
                        </tbody>
                    </table>
                    <p v-if="board && board.entries.length && board.you && !board.you.rank && !board.entries.some((e) => e.you)" class="text-muted">{{ t('boards.yourBest', { score: board.you.score }) }}</p>
                    <p v-if="board && scope !== 'friends' && !board.onGlobal && account.me.isAdult" class="text-muted" data-not-on-global>{{ t('boards.notOnGlobalLead') }} <a href="/settings" class="link tap-44" @click.prevent="navigate('/settings')">{{ t('boards.notOnGlobalLink') }}</a></p>
                    <p v-if="version" class="border-t border-line pt-3 text-muted" data-board-version>{{ t('boards.versions.readOnly', { version }) }} <button type="button" class="link inline-flex min-h-6 items-center" @click="showVersion(null)">{{ t('boards.versions.back') }}</button></p>
                    <p v-else-if="board?.olderVersions?.length && scope !== 'month'" class="border-t border-line pt-3 text-muted" data-board-versions>{{ t('boards.versions.earlier') }}
                        <template v-for="(v, i) in board.olderVersions" :key="v"><template v-if="i">, </template><button type="button" class="link inline-flex min-h-6 items-center" @click="showVersion(v)">{{ t('boards.versions.version', { version: v }) }}</button></template></p>
                    <GlobalSheet v-if="asking" @close="asking = false" />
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
        scopes: () => ['friends', 'global', 'month'],
    },
    created() {
        // Come from a take's "See the leaderboard": open, with no question over it (it was asked for a place, not a choice).
        if (this.startOpen) this.toggle();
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
            if (this.open && account.me && !this.board) this.load().then(this.askWorldwide);
            // The button pressed is replaced by the other one: focus goes to it, never lost to the page.
            this.$nextTick(() => (this.open ? this.$refs.closer : this.$refs.opener)?.focus());
        },
        /** The worldwide question, once, as someone with a score here opens it (18 and over, not already on it). */
        askWorldwide() {
            if (!account.me?.isAdult || !this.board?.you || this.board.onGlobal || local.get(ASKED)) return;
            local.set(ASKED, '1');
            this.asking = true;
        },
        /** Your own score, off every leaderboard it's on. */
        async off() {
            this.takingOff = true;
            try {
                await takeOff(this.templateId, this.partKey);
                await this.load();
                toast(t('boards.add.off'));
                this.$nextTick(() => this.$refs.closer?.focus());
            } catch (error) {
                console.warn('The score was not taken off', error);
                toast(t('boards.add.offFailed'), { tone: 'error' });
            } finally {
                this.takingOff = false;
            }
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
