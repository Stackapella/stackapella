// The review queue (docs/beta-singers-plan.md, "The review queue"): newest first, filtered by
// status, song and part. One take at a time: play it in the mix (accepted voices or the synth),
// A/B against the synth guide, the pitch chart with the scores and the singer's note, light fixes
// heard as they're set, then accept, ask for another take (pinned to a phrase) or reject. Keys: J
// and K for next and previous, Space to play, B for A/B, A to accept. Editors listen and ask for
// retakes; only an admin fixes and decides.

import { reactive } from 'vue';
import { api, ApiError } from '../api.js';
import { unlock as unlockAudio } from '../audio.js';
import { local } from '../storage.js';
import { formatDate, formatList, formatNumber, t, tk } from '../i18n.js';
import { navigate, route } from '../router.js';
import { trackInWorker } from '../pitchtrack.js';
import { loadTemplate, phrases as phraseList, templatePartName } from '../templates.js';

/** A take's name: the song and part, or for a course clip (no song) its slot. */
function takeTitle(item) {
    return item.kind === 'clip' ? t('admin.review.clipTitle', { slot: item.clip?.id ?? '' }) : inKey(`${item.template?.title ?? ''}, ${templatePartName({ key: item.partKey })}`, item);
}

/** A take in another key than the song's says so: `item`'s transpose and the key sung. */
function inKey(name, item) {
    return item.transpose ? t('admin.singers.inKey', { name, key: keyLabel(item.template.key) }) : name;
}
import { EmptyState, Field, Notice, StatusChip } from '../components/form.js';
import { Icon } from '../components/icon.js';
import { Modal, toast } from '../components/ui.js';
import { ChangeSheet, errorsFrom, LoadFailed, loadInto, refused, when } from './common.js';
import { PitchChart } from '../components/pitch-chart.js';
import * as mix from './review-mix.js';
import { singerName } from './singers.js';
import { keyLabel } from '../theme.js';

export const STATUS = {
    uploading: { tone: 'muted', label: tk('admin.review.status.uploading') },
    processing: { tone: 'muted', label: tk('admin.review.status.processing') },
    submitted: { tone: 'info', label: tk('admin.review.status.submitted') },
    in_review: { tone: 'info', label: tk('admin.review.status.in_review') },
    retake: { tone: 'warn', label: tk('admin.review.status.retake') },
    rejected: { tone: 'muted', label: tk('admin.review.status.rejected') },
    accepted: { tone: 'good', label: tk('admin.review.status.accepted') },
    failed: { tone: 'bad', label: tk('admin.review.status.failed') },
    // Open takes (slice 2b): held until the singer's email is confirmed, and not chosen once another became the voice.
    held: { tone: 'muted', label: tk('admin.review.status.held') },
    not_chosen: { tone: 'muted', label: tk('admin.review.status.notChosen') },
};
/** A status as its chip, a newer one the screen doesn't know yet said plainly rather than breaking the list. */
const statusOf = (status) => STATUS[status] ?? { tone: 'muted', label: tk('admin.review.status.other') };
const PUBLISH = {
    pending: { tone: 'info', label: tk('admin.review.publish.pending') },
    published: { tone: 'good', label: tk('admin.review.publish.published') },
    failed: { tone: 'bad', label: tk('admin.review.publish.failed') },
};
const FAILURE = {
    not_audio: tk('admin.review.failure.not_audio'),
    wrong_format: tk('admin.review.failure.wrong_format'),
    wrong_length: tk('admin.review.failure.wrong_length'),
    processing_error: tk('admin.review.failure.processing_error'),
};
// What the device's check found in a clip sent anyway (beta.submissions.create `misses`).
const MISSES = { quiet: tk('admin.review.miss.quiet'), clipping: tk('admin.review.miss.clipping'), short: tk('admin.review.miss.short') };
const sentAnyway = (item) => (item.scores?.verdict === 'anyway' ? t('admin.review.anyway', { reasons: formatList((item.scores.misses ?? []).filter((m) => MISSES[m]).map((m) => t(MISSES[m]))) }) : '');

const TENDENCY = { flat: tk('admin.review.tendency.flat'), sharp: tk('admin.review.tendency.sharp'), mixed: tk('admin.review.tendency.mixed') };
const FILTERS = [
    { value: 'waiting', label: tk('admin.review.filter.waiting') },
    { value: '', label: tk('admin.review.filter.all') },
    { value: 'retake', label: tk('admin.review.status.retake') },
    { value: 'accepted', label: tk('admin.review.status.accepted') },
    { value: 'rejected', label: tk('admin.review.status.rejected') },
    { value: 'failed', label: tk('admin.review.status.failed') },
];
const PARTS = ['soprano', 'alto', 'tenor', 'bass'];
const ADJUST = [
    { field: 'offsetMs', label: tk('admin.review.adjust.offset'), help: tk('admin.review.adjust.offsetHelp'), min: -500, max: 500, step: 1, unit: tk('common.ms') },
    { field: 'trimStartMs', label: tk('admin.review.adjust.trimStart'), help: tk('admin.review.adjust.trimStartHelp'), min: 0, max: 60000, step: 10, unit: tk('common.ms') },
    { field: 'trimEndMs', label: tk('admin.review.adjust.trimEnd'), help: null, min: 0, max: 60000, step: 10, unit: tk('common.ms') },
    { field: 'gainDb', label: tk('admin.review.adjust.gain'), help: tk('admin.review.adjust.gainHelp'), min: -12, max: 12, step: 0.5, unit: tk('admin.review.adjust.db') },
];
/** Where a take can still be decided (accept, retake, reject), as the contract says. */
const DECIDABLE = ['submitted', 'in_review'];
const PUBLISH_CHECKS = 20; // every 3 seconds while a guide is being published: a minute

/** The single-letter keys, which can be turned off (they'd get in the way of a screen reader's own). */
const shortcuts = reactive({ on: local.get('stackapella.admin.shortcuts') !== 'off' });

function setShortcuts(on) {
    shortcuts.on = on;
    local.set('stackapella.admin.shortcuts', on ? '' : 'off');
}

/** The queue as last listed, for J and K on a take. */
const queue = { ids: [], query: '' };

/** Groups by song part (admin.beta.submissions.list?groupBy=part, meta.groups) merged across pages: one a part. */
export function mergeGroups(had = [], more = []) {
    const out = had.map((g) => ({ ...g, takes: [...g.takes] }));
    for (const g of more) {
        const same = out.find((o) => o.templateId === g.templateId && o.partKey === g.partKey && o.version === g.version && (o.transpose ?? 0) === (g.transpose ?? 0));
        if (same) same.takes.push(...g.takes.filter((id) => !same.takes.includes(id)));
        else out.push({ ...g, takes: [...g.takes] });
    }
    return out;
}

/** The queue: the takes waiting, or any status, by song and part. */
const QueueList = {
    components: { EmptyState, LoadFailed, StatusChip, Icon },
    props: { templates: { type: Array, required: true } },
    data() {
        const q = new URLSearchParams(location.search);
        return { groups: null, items: null, failed: false, cursor: null, loadingMore: false, status: q.get('status') ?? 'waiting', template: q.get('template') ?? '', part: q.get('part') ?? '', singer: q.get('singer') ?? '' };
    },
    setup: () => ({ FILTERS, PARTS, STATUS, statusOf, when, keyLabel, templatePartName, takeTitle, singerName, sentAnyway, shortcuts, setShortcuts }),
    template: `
        <div class="space-y-6">
            <div class="flex flex-wrap items-end justify-between gap-3">
                <h1 class="text-2xl font-bold text-cream">{{ t('admin.nav.review') }}</h1>
                <div class="flex flex-wrap gap-2">
                    <label class="sr-only" for="review-status">{{ t('admin.review.filter.status') }}</label>
                    <select id="review-status" v-model="status" class="input !w-auto !py-2" @change="load()"><option v-for="f in FILTERS" :key="f.value" :value="f.value">{{ t(f.label) }}</option></select>
                    <label class="sr-only" for="review-song">{{ t('admin.singers.song') }}</label>
                    <select id="review-song" v-model="template" class="input !w-auto !py-2" @change="load()">
                        <option value="">{{ t('admin.review.filter.allSongs') }}</option>
                        <option v-for="tpl in templates" :key="tpl.id" :value="tpl.id" translate="no">{{ tpl.title }}</option>
                    </select>
                    <label class="sr-only" for="review-part">{{ t('admin.singers.part') }}</label>
                    <select id="review-part" v-model="part" class="input !w-auto !py-2" @change="load()">
                        <option value="">{{ t('admin.review.filter.allParts') }}</option>
                        <option v-for="key in PARTS" :key="key" :value="key">{{ templatePartName({ key }) }}</option>
                    </select>
                </div>
            </div>
            <p v-if="singer" class="flex flex-wrap items-center gap-3 text-sm text-cream">
                <span>{{ items?.length ? t('admin.review.oneSinger', { name: singerName(items[0].singer) }) : t('admin.review.oneSingerUnnamed') }}</span>
                <button type="button" class="btn-ghost btn-sm" @click="singer = ''; load()">{{ t('admin.review.everyone') }}</button>
            </p>
            <LoadFailed v-if="failed" :message="failed" @retry="load()" />
            <p v-else-if="!items" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <EmptyState v-else-if="!items.length" icon="mic" :title="status === 'waiting' ? t('admin.review.noneWaiting') : t('admin.review.none')" />
            <!-- The waiting takes by song part (open takes: several singers may record one part): the part's voice now beside
                 them, one tap to hear it and compare, the part with the oldest waiting take first. -->
            <div v-else-if="grouped.length" class="space-y-4" data-review-groups>
                <section v-for="g in grouped" :key="g.templateId + ':' + g.partKey + ':' + g.version + ':' + g.transpose" class="card overflow-hidden" :aria-label="g.title + ', ' + g.partName" :data-review-group="g.partKey">
                    <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3">
                        <h2 class="font-bold text-cream"><span translate="no">{{ g.title }}</span> · {{ g.partName }} <span class="text-sm font-normal text-muted">{{ t('admin.review.group.version', { version: g.version }) }}</span></h2>
                        <p class="flex flex-wrap items-center gap-x-2 text-sm text-muted" data-group-voice>
                            <span>{{ g.guide ? t('admin.review.group.voiceNow', { name: g.guide.singer.name }) : g.transpose ? t('admin.review.group.otherKey', { key: keyLabel(g.key) }) : t('admin.review.group.noVoice') }}</span>
                            <a v-if="g.guide?.submission" :href="'/admin/review/' + g.guide.submission" class="link tap-44 inline-flex min-h-6 items-center" data-group-hear @click.prevent="openId(g.guide.submission)">{{ t('admin.review.group.hear') }}</a>
                        </p>
                    </div>
                    <ul class="divide-y divide-line">
                        <li v-for="item in g.items" :key="item.id">
                            <a :href="'/admin/review/' + item.id" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-raised" @click.prevent="open(item)">
                                <span class="min-w-0 flex-1">
                                    <span class="block font-bold text-cream" translate="no">{{ singerName(item.singer) }}</span>
                                    <span class="text-sm text-muted">{{ when(item.createdAt) }}</span>
                                </span>
                                <span v-if="sentAnyway(item)" class="text-sm text-warn" data-sent-anyway>{{ sentAnyway(item) }}</span>
                                <span v-if="item.scores?.pitchPercent !== null && item.scores?.pitchPercent !== undefined" class="text-sm text-cream">{{ t('admin.review.onPitch', { percent: item.scores.pitchPercent }) }}<template v-if="item.scores.timingPercent !== null && item.scores.timingPercent !== undefined"> · {{ t('admin.review.timingPercent', { percent: item.scores.timingPercent }) }}</template></span>
                                <StatusChip :tone="statusOf(item.status).tone" :label="t(statusOf(item.status).label)" />
                            </a>
                        </li>
                    </ul>
                </section>
            </div>
            <ul v-else class="card divide-y divide-line">
                <li v-for="item in items" :key="item.id">
                    <a :href="'/admin/review/' + item.id" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-raised" @click.prevent="open(item)">
                        <span class="min-w-0 flex-1">
                            <span class="block font-bold text-cream" translate="no">{{ takeTitle(item) }}</span>
                            <span v-if="item.kind === 'clip'" class="block text-sm text-cream" data-clip-brief>{{ item.clip.sing }}</span>
                            <span class="text-sm text-muted"><span translate="no">{{ singerName(item.singer) }}</span> · {{ when(item.createdAt) }}</span>
                        </span>
                        <span v-if="sentAnyway(item)" class="text-sm text-warn" data-sent-anyway>{{ sentAnyway(item) }}</span>
                                <span v-if="item.scores?.pitchPercent !== null && item.scores?.pitchPercent !== undefined" class="text-sm text-cream">{{ t('admin.review.onPitch', { percent: item.scores.pitchPercent }) }}<template v-if="item.scores.timingPercent !== null && item.scores.timingPercent !== undefined"> · {{ t('admin.review.timingPercent', { percent: item.scores.timingPercent }) }}</template></span>
                        <StatusChip v-if="item.template && item.template.version !== item.template.currentVersion" tone="warn" :label="t('admin.review.olderVersion', { version: item.template.version })" />
                        <StatusChip :tone="statusOf(item.status).tone" :label="t(statusOf(item.status).label)" />
                    </a>
                </li>
            </ul>
            <button v-if="cursor && !failed" type="button" class="btn-secondary" :disabled="loadingMore" @click="load(true)">{{ loadingMore ? t('admin.loading') : t('admin.loadMore') }}</button>
            <label class="check-row text-muted"><input type="checkbox" class="checkbox" :checked="shortcuts.on" @change="setShortcuts($event.target.checked)" /> <span>{{ t('admin.review.keys') }}</span></label>
        </div>`,
    computed: {
        /** The page's takes in their groups (ids joined to the list), when the server sent groups. */
        grouped() {
            if (!this.groups?.length || !this.items) return [];
            const byId = new Map(this.items.map((item) => [item.id, item]));
            return this.groups.map((g) => ({ ...g, items: g.takes.map((id) => byId.get(id)).filter(Boolean) })).filter((g) => g.items.length);
        },
    },
    created() {
        this.load();
    },
    methods: {
        query() {
            const q = new URLSearchParams();
            if (this.status !== 'waiting') q.set('status', this.status);
            if (this.template) q.set('template', this.template);
            if (this.part) q.set('part', this.part);
            if (this.singer) q.set('singer', this.singer);
            return q.toString();
        },
        async load(more = false) {
            if (!more) history.replaceState({}, '', `/admin/review${this.query() ? `?${this.query()}` : ''}`);
            // The waiting queue by song part; any other status as one list, as before.
            const groupBy = this.status === 'waiting' ? 'part' : undefined;
            if (!more) this.groups = null;
            await loadInto(this, 'items', () => api.admin.beta.submissions.list({ status: this.status || undefined, template: this.template || undefined, part: this.part || undefined, singer: this.singer || undefined, groupBy, cursor: more ? this.cursor : undefined }).then((page) => {
                if (groupBy) this.groups = mergeGroups(more ? this.groups ?? [] : [], page.meta?.groups ?? []);
                return page;
            }), { more });
            queue.ids = (this.items ?? []).map((item) => item.id);
            queue.query = this.query();
        },
        open(item) {
            this.openId(item.id);
        },
        openId(id) {
            navigate(`/admin/review/${id}${queue.query ? `?${queue.query}` : ''}`);
        },
    },
};

/** Asking for another take: a note the singer sees, pinned to a phrase they can loop. */
const RetakeSheet = {
    components: { Modal, Field, Notice },
    props: { phrases: { type: Array, required: true }, picked: Number, busy: Boolean, errors: Object },
    emits: ['close', 'send'],
    data() {
        return { note: '', phrase: this.picked ?? '' };
    },
    template: `
        <Modal :title="t('admin.review.retakeTitle')" :dismissable="!busy" @close="$emit('close')">
            <form class="space-y-5" @submit.prevent="$emit('send', { note: note.trim(), beat: phrase === '' ? null : phrases[phrase][0] })">
                <Field :label="t('admin.review.retakeNote')" :help="t('admin.review.retakeNoteHelp')" :error="errors?.note" required v-slot="f">
                    <textarea :id="f.id" v-model="note" rows="3" maxlength="1000" required class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid"></textarea>
                </Field>
                <Field :label="t('admin.review.retakePhrase')" :help="t('admin.review.retakePhraseHelp')" :error="errors?.beat" v-slot="f">
                    <select :id="f.id" v-model="phrase" class="input" :aria-describedby="f.describedby">
                        <option value="">{{ t('admin.review.noPhrase') }}</option>
                        <option v-for="(p, i) in phrases" :key="i" :value="i">{{ t('admin.review.phrase', { number: i + 1 }) }}</option>
                    </select>
                </Field>
                <Notice v-if="errors && !Object.keys(errors).length" tone="bad">{{ t('admin.requestFailed') }}</Notice>
                <div class="flex justify-end gap-3">
                    <button type="button" class="btn-secondary" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" class="btn-primary" :disabled="busy || !note.trim()">{{ busy ? t('common.saving') : t('admin.review.askRetake') }}</button>
                </div>
            </form>
        </Modal>`,
};

/** Accepting (as the default voice, or kept as an alternate), or rejecting with a kind note. */
const DecideSheet = {
    components: { Modal, Field },
    // waiting: how many other takes of this part are still waiting (told they weren't chosen when this becomes its voice).
    // songKey: the key sung, when it isn't the song's own (kept, never published: nothing to choose about learners).
    props: { kind: { type: String, required: true }, busy: Boolean, waiting: { type: Number, default: 0 }, songKey: { type: String, default: null } },
    emits: ['close', 'confirm'],
    data: () => ({ makeDefault: true, note: '', abuse: false, notChosen: '' }),
    template: `
        <Modal :title="kind === 'accept' ? t('admin.review.acceptTitle') : t('admin.review.rejectTitle')" :dismissable="!busy" @close="$emit('close')">
            <form class="space-y-5" @submit.prevent="$emit('confirm', kind === 'accept' ? songKey ? {} : { makeDefault, notChosenNote: makeDefault && waiting ? notChosen.trim() || null : null } : { note: note.trim() || null, abuse })">
                <p v-if="kind === 'accept' && songKey" class="text-cream" data-accept-kept>{{ t('admin.review.acceptKeptBody', { key: songKey }) }}</p>
                <template v-else-if="kind === 'accept'">
                    <p class="text-cream">{{ t('admin.review.acceptBody') }}</p>
                    <label class="check-row"><input v-model="makeDefault" type="checkbox" class="checkbox" /> <span>{{ t('admin.review.makeDefault') }}<span class="block text-sm text-muted">{{ t('admin.review.makeDefaultHelp') }}</span></span></label>
                    <!-- Open takes: the part's other waiting takes are told they weren't chosen, with one note for all of them. -->
                    <template v-if="makeDefault && waiting">
                        <p class="text-sm text-cream" data-not-chosen-count>{{ t('admin.review.notChosen.count', { count: waiting }) }}</p>
                        <Field :label="t('admin.review.notChosen.note')" :help="t('admin.review.notChosen.help')" v-slot="f">
                            <textarea :id="f.id" v-model="notChosen" rows="3" maxlength="500" class="input" :aria-describedby="f.describedby" data-not-chosen-note></textarea>
                        </Field>
                    </template>
                </template>
                <template v-else>
                    <!-- A normal "not this one", or refused for abuse (Lend your voice: they can't claim again). -->
                    <fieldset class="space-y-2" data-reject-kind>
                        <legend class="label">{{ t('admin.review.rejectKind') }}</legend>
                        <label class="check-row"><input v-model="abuse" type="radio" :value="false" class="radio" /> <span>{{ t('admin.review.rejectNormal') }}</span></label>
                        <label class="check-row"><input v-model="abuse" type="radio" :value="true" class="radio" data-reject-abuse /> <span>{{ t('admin.review.rejectAbuse') }}<span class="block text-sm text-muted">{{ t('admin.review.rejectAbuseHelp') }}</span></span></label>
                    </fieldset>
                    <Field :label="t('admin.review.rejectNote')" :help="t('admin.review.rejectNoteHelp')" v-slot="f">
                        <textarea :id="f.id" v-model="note" rows="3" maxlength="1000" class="input" :aria-describedby="f.describedby"></textarea>
                    </Field>
                </template>
                <div class="flex justify-end gap-3">
                    <button type="button" class="btn-secondary" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" :class="kind === 'accept' ? 'btn-primary' : 'btn-danger'" :disabled="busy">{{ busy ? t('common.saving') : kind === 'accept' ? t('admin.review.accept') : abuse ? t('admin.review.refuseAbuse') : t('admin.review.reject') }}</button>
                </div>
            </form>
        </Modal>`,
};

/** One take. */
const ReviewTake = {
    components: { ChangeSheet, PitchChart, RetakeSheet, DecideSheet, LoadFailed, Notice, StatusChip, Field, Icon },
    props: { id: { type: String, required: true }, me: { type: Object, required: true } },
    data: () => ({
        item: null,
        failed: false,
        waitingOthers: 0, // other waiting takes of this part (the accept sheet's not chosen)
        template: null,
        master: null,
        track: null,
        voices: null,
        audioFailed: false,
        adjust: null, // as being tried; saved with Save fixes (or before a decision)
        hear: 'take', // or 'synth', the A/B
        others: 'real', // 'real', 'synth' or 'off'
        playing: false,
        position: null,
        picked: null,
        sheet: null,
        busy: false,
        errors: null,
        newTakeNote: '',
    }),
    setup: () => ({ STATUS, statusOf, PUBLISH, FAILURE, TENDENCY, ADJUST, templatePartName, takeTitle, singerName, sentAnyway, formatDate, formatNumber, when }),
    template: `
        <div class="space-y-6" :class="item ? 'max-sm:pb-40' : ''">
            <a :href="backHref" class="btn-ghost btn-sm" @click.prevent="back"><Icon name="back" :size="16" /> {{ t('admin.review.backToQueue') }}</a>
            <LoadFailed v-if="failed" :message="failed" @retry="load" />
            <p v-else-if="!item" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <template v-else>
                <header class="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h1 ref="heading" tabindex="-1" class="text-2xl font-bold text-cream outline-none" translate="no">{{ takeTitle(item) }}</h1>
                        <p class="text-sm text-muted">{{ t('admin.review.sungBy', { name: singerName(item.singer) }) }}<template v-if="item.singer.credit"> · {{ t('admin.review.creditAs', { credit: item.singer.credit }) }}</template> · {{ when(item.createdAt) }}</p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <StatusChip :tone="statusOf(item.status).tone" :label="t(statusOf(item.status).label)" />
                        <StatusChip v-if="PUBLISH[item.publish]" :tone="PUBLISH[item.publish].tone" :label="t(PUBLISH[item.publish].label)" />
                    </div>
                </header>
                <!-- A course clip: what they were asked to sing, in place of the song (docs/courses/clips-to-record.md). -->
                <Notice v-if="item.kind === 'clip'" tone="info" data-clip-asked><span class="font-semibold">{{ t('admin.review.clipAsked') }}</span> <q v-if="item.clip.say" class="font-semibold" translate="no">{{ item.clip.say }}</q> {{ item.clip.sing }} <span class="text-muted">{{ t('admin.review.clipSeconds', { seconds: formatNumber(item.clip.seconds) }) }}</span></Notice>
                <Notice v-if="item.template && item.template.version !== item.template.currentVersion" tone="warn">{{ t('admin.review.drift', { version: item.template.version, current: item.template.currentVersion }) }}</Notice>
                <Notice v-if="item.failure" tone="bad">{{ t(FAILURE[item.failure]) }}</Notice>
                <Notice v-if="item.singerNote" tone="info"><span class="font-semibold">{{ t('admin.review.singerSays') }}</span> <span translate="no">{{ item.singerNote }}</span></Notice>
                <Notice v-if="item.adminNote" tone="info"><span class="font-semibold">{{ t('admin.review.youSaid') }}</span> <span translate="no">{{ item.adminNote }}</span></Notice>

                <section class="card space-y-4 p-5" :aria-label="t('admin.review.listen')">
                    <div class="flex flex-wrap items-center gap-3">
                        <!-- A phone has these in the bar at the bottom, in reach of a thumb. -->
                        <button type="button" class="btn-primary max-sm:hidden" :disabled="!ready" @click="toggle"><Icon :name="playing ? 'stop' : 'play'" :size="18" /> {{ playing ? t('studio.stop') : t('admin.review.play') }}</button>
                        <div v-if="notesMatch" class="seg max-sm:hidden" role="group" :aria-label="t('admin.review.thisPart')">
                            <button type="button" class="seg-option" :aria-pressed="hear === 'take'" @click="setHear('take')">{{ t('admin.review.hearTake') }}</button>
                            <button type="button" class="seg-option" :aria-pressed="hear === 'synth'" @click="setHear('synth')">{{ t('admin.review.hearSynth') }}</button>
                        </div>
                        <div v-if="item.kind !== 'clip'" class="w-full min-w-0 sm:w-auto">
                            <label class="sr-only" for="review-others">{{ t('admin.review.others') }}</label>
                            <select id="review-others" v-model="others" class="input !py-2 sm:!w-auto" @change="rearrange">
                                <option value="real">{{ t('admin.review.othersReal') }}</option>
                                <option value="synth">{{ t('admin.review.othersSynth') }}</option>
                                <option value="off">{{ t('admin.review.othersOff') }}</option>
                            </select>
                        </div>
                        <span class="text-sm tabular-nums text-muted" aria-live="off">{{ clock }}</span>
                    </div>
                    <p v-if="!ready && !audioFailed" class="text-sm text-muted" role="status">{{ t('admin.review.loadingAudio') }}</p>
                    <Notice v-if="audioFailed" tone="bad">{{ t('admin.review.audioFailed') }} <button type="button" class="link" @click="load">{{ t('common.tryAgain') }}</button></Notice>
                    <p v-if="voices && voices.real.size" class="text-sm text-muted">{{ t('admin.review.realVoices', { parts: realParts }) }}</p>
                    <Notice v-if="voices?.failed.length" tone="warn">{{ t('admin.review.voiceFailed') }}</Notice>
 <Notice v-if="template && !notesMatch" tone="info">{{ t('admin.review.notesChanged') }}</Notice>
                    <PitchChart v-if="part && notesMatch" :notes="sungNotes" :track="track" :beat-seconds="beatSeconds" :offset-seconds="(adjust?.offsetMs ?? 0) / 1000" :phrases="phrases" :picked="picked" :position="playing ? position : null" :label="t('admin.review.chartLabel')" @pick="pickPhrase" />
                    <p v-if="template && !part" class="text-sm text-muted">{{ t('admin.review.noNotes') }}</p>
                    <p v-if="part && notesMatch" class="help">{{ t('admin.review.chartHelp') }}</p>
                </section>

                <section class="grid gap-4 lg:grid-cols-2">
                    <div class="card p-5">
                        <h2 class="font-bold text-cream">{{ t('admin.review.checks') }}</h2>
                        <ul class="mt-3 space-y-1.5 text-sm text-cream">
                            <li v-if="item.scores?.pitchPercent !== null && item.scores?.pitchPercent !== undefined">{{ t('admin.review.onPitch', { percent: item.scores.pitchPercent }) }}</li>
                            <li v-if="item.scores?.timingPercent !== null && item.scores?.timingPercent !== undefined">{{ t('admin.review.timingPercent', { percent: item.scores.timingPercent }) }}</li>
                            <li v-if="item.scores?.tries">{{ t('admin.review.tries', { count: item.scores.tries }) }}</li>
                            <li v-if="item.scores?.timingMs !== null && item.scores?.timingMs !== undefined">{{ item.scores.timingMs >= 0 ? t('admin.review.late', { ms: item.scores.timingMs }) : t('admin.review.early', { ms: -item.scores.timingMs }) }}</li>
                            <li v-if="item.scores?.clipping" class="text-warn">{{ t('admin.review.clipping') }}</li>
                            <li v-if="sentAnyway(item)" class="text-warn" data-sent-anyway>{{ sentAnyway(item) }}</li>
                            <li v-if="item.scores?.noise && item.scores.noise !== 'low'" class="text-warn">{{ item.scores.noise === 'high' ? t('admin.review.noiseHigh') : t('admin.review.noiseSome') }}</li>
                            <li v-if="item.scores?.bleed" class="text-warn">{{ t('admin.review.bleed') }}</li>
                            <li v-for="p in item.scores?.phrases ?? []" :key="p.index"><button type="button" class="btn-ghost btn-sm" @click="pickPhrase(p.index)">{{ t(TENDENCY[p.tendency] ?? TENDENCY.mixed, { number: p.index + 1, percent: p.pitchPercent }) }}</button></li>
                        </ul>
                        <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                            <dt class="text-muted">{{ t('admin.review.device') }}</dt><dd class="text-cream" translate="no">{{ item.device }}</dd>
                            <dt class="text-muted">{{ t('admin.review.mic') }}</dt><dd class="text-cream" translate="no">{{ item.mic || t('admin.review.unknownMic') }}</dd>
                            <dt class="text-muted">{{ t('admin.review.length') }}</dt><dd class="text-cream">{{ t('admin.review.lengthAndRate', { seconds: formatNumber(item.durationSeconds, { maximumFractionDigits: 1 }), rate: formatNumber(item.sampleRate) }) }}</dd>
                            <dt class="text-muted">{{ t('admin.review.loudness') }}</dt><dd class="text-cream">{{ t('admin.review.dbfs', { db: formatNumber(item.loudnessDbfs, { maximumFractionDigits: 1 }) }) }}</dd>
                            <dt class="text-muted">{{ t('admin.review.timing') }}</dt><dd class="text-cream">{{ t('admin.review.latency', { ms: formatNumber((item.latencyFrames / item.sampleRate) * 1000, { maximumFractionDigits: 1 }) }) }}</dd>
                        </dl>
                    </div>
                    <!-- The fixes are for the published guide: a take in another key is kept as it was sung. -->
                    <form v-if="!otherKey" class="card space-y-4 p-5" @submit.prevent="saveAdjust">
                        <h2 class="font-bold text-cream">{{ t('admin.review.fix') }}</h2>
                        <p class="text-sm text-muted">{{ t('admin.review.fixHelp') }}</p>
                        <Field v-for="a in ADJUST" :key="a.field" :label="t('admin.review.adjust.labelValue', { label: t(a.label), value: t(a.unit, { value: formatNumber(adjust[a.field]), ms: formatNumber(adjust[a.field]) }) })" :help="a.help ? t(a.help) : null" :error="errors?.[a.field]" required v-slot="f">
                            <input v-fill :id="f.id" v-model.number="adjust[a.field]" type="range" :min="a.min" :max="maxOf(a)" :step="a.step" class="range w-full" :disabled="!canFix" :aria-describedby="f.describedby" @change="a.field === 'gainDb' || rearrange()" @input="a.field === 'gainDb' && liveGain()" />
                        </Field>
                        <div class="flex flex-wrap justify-end gap-3">
                            <button type="button" class="btn-ghost btn-sm" :disabled="!canFix || !dirty" @click="resetAdjust">{{ t('admin.review.undoFixes') }}</button>
                            <button type="submit" class="btn-secondary btn-sm" :disabled="!canFix || !dirty || busy">{{ t('admin.review.saveFixes') }}</button>
                        </div>
                    </form>
                </section>

                <section class="card flex flex-wrap items-center gap-3 p-5" :aria-label="t('admin.review.decide')">
                    <template v-if="decidable">
                        <button v-if="isAdmin" type="button" class="btn-primary max-sm:hidden" :disabled="busy" @click="ask('accept')"><Icon name="check" :size="16" /> {{ t('admin.review.accept') }}</button>
                        <button type="button" class="btn-secondary max-sm:hidden" :disabled="busy" @click="ask('retake')">{{ t('admin.review.askRetake') }}</button>
                        <button v-if="isAdmin" type="button" class="btn-ghost" :disabled="busy" @click="ask('reject')">{{ t('admin.review.reject') }}</button>
                    </template>
                    <!-- Sung in another key: kept for Hillel, and never published. -->
                    <template v-else-if="item.status === 'accepted' && otherKey">
                        <p class="flex-1 text-sm text-cream max-sm:basis-full" data-kept>{{ item.publish === 'published' ? t('admin.review.inFlight', { key: otherKey }) : item.publish === 'pending' ? t('admin.review.publishing') : item.publish === 'failed' ? t('admin.review.publishFailed') : t('admin.review.kept', { key: otherKey }) }}</p>
                        <button v-if="master" type="button" class="btn-primary" :disabled="busy" data-download-take @click="download"><Icon name="download" :size="16" /> {{ t('admin.review.download') }}</button>
                        <button v-if="isAdmin && ['none', 'failed'].includes(item.publish)" type="button" class="btn-secondary" :disabled="busy" data-use-in-flight @click="useInFlight">{{ t('admin.review.useInFlight') }}</button>
                        <button v-else-if="isAdmin && item.publish === 'published'" type="button" class="btn-secondary" :disabled="busy" data-remove-from-flight @click="removeFromFlight">{{ t('admin.review.removeFromFlight') }}</button>
                        <button v-if="isAdmin" type="button" class="btn-secondary" :disabled="busy" data-review-new-take @click="askNewTake">{{ t('admin.newTake.button') }}</button>
                    </template>
                    <template v-else-if="item.status === 'accepted'">
                        <p class="flex-1 text-sm text-cream">{{ item.publish === 'published' ? t('admin.review.isGuide') : item.publish === 'failed' ? t('admin.review.publishFailed') : t('admin.review.publishing') }}</p>
                        <button v-if="isAdmin && (item.publish === 'failed' || item.publish === 'published')" type="button" class="btn-secondary" :disabled="busy" @click="publish">{{ t('admin.review.publishAgain') }}</button>
                        <!-- The singer wants to record again (Hillel): the same singer, this take live meanwhile (a clip's too, since
                             2026-12-14: a host's demo to redo); or a part's take comes down. -->
                        <span v-if="isAdmin" class="flex basis-full flex-wrap gap-2 sm:basis-auto">
                            <button type="button" class="btn-secondary" :disabled="busy" data-review-new-take @click="askNewTake">{{ t('admin.newTake.button') }}</button>
                            <button v-if="item.publish === 'published' && item.kind !== 'clip'" type="button" class="btn-ghost text-bad" :disabled="busy" data-review-withdraw @click="ask('withdraw')">{{ t('admin.withdraw.button') }}</button>
                        </span>
                    </template>
                    <p v-else-if="item.reviewedAt" class="text-sm text-muted">{{ t('admin.review.decided', { when: when(item.reviewedAt) }) }}</p>
                    <span class="ms-auto flex gap-2">
                        <button type="button" class="btn-ghost btn-sm" :disabled="!previousId" @click="go(previousId)">{{ t('admin.review.previous') }}</button>
                        <button type="button" class="btn-ghost btn-sm" :disabled="!nextId" @click="go(nextId)">{{ t('admin.review.next') }}</button>
                    </span>
                </section>
            </template>
            <!-- A phone (Hillel reviews from his): play, this part's take or the synth, and the decision in one bar
                 at the bottom, in reach of one thumb. Reject, Previous and the fixes stay on the page. -->
            <div v-if="item" class="fixed inset-x-0 bottom-0 z-30 space-y-2 border-t border-line bg-panel px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden" data-review-bar>
                <div class="flex items-center gap-2">
                    <button type="button" class="btn-primary min-h-12 flex-1" :disabled="!ready" @click="toggle"><Icon :name="playing ? 'stop' : 'play'" :size="18" /> {{ playing ? t('studio.stop') : t('admin.review.play') }}</button>
                    <div v-if="notesMatch" class="seg shrink-0" role="group" :aria-label="t('admin.review.thisPart')">
                        <button type="button" class="seg-option min-h-11" :aria-pressed="hear === 'take'" @click="setHear('take')">{{ t('admin.review.hearTake') }}</button>
                        <button type="button" class="seg-option min-h-11" :aria-pressed="hear === 'synth'" @click="setHear('synth')">{{ t('admin.review.hearSynth') }}</button>
                    </div>
                </div>
                <div v-if="decidable" class="flex items-center gap-2">
                    <button v-if="isAdmin" type="button" class="btn-secondary min-h-12 flex-1" :disabled="busy" @click="ask('accept')"><Icon name="check" :size="16" /> {{ t('admin.review.accept') }}</button>
                    <button type="button" class="btn-secondary min-h-12 flex-1" :disabled="busy" @click="ask('retake')">{{ t('admin.review.askRetake') }}</button>
                    <button type="button" class="btn-ghost min-h-12 min-w-12 shrink-0" :disabled="!nextId" :aria-label="t('admin.review.next')" @click="go(nextId)"><Icon name="chevron" :size="18" class="-rotate-90 rtl:rotate-90" /></button>
                </div>
            </div>
            <RetakeSheet v-if="sheet === 'retake'" :phrases="phrases" :picked="picked" :busy="busy" :errors="errors" @close="sheet = null" @send="retake" />
            <DecideSheet v-if="sheet === 'accept' || sheet === 'reject'" :kind="sheet" :busy="busy" :waiting="waitingOthers" :song-key="otherKey" @close="sheet = null" @confirm="decide" />
            <ChangeSheet v-if="sheet === 'newTake'" :title="t('admin.newTake.title', { name: singerName(item.singer), part: item.kind === 'clip' ? item.clip?.id ?? '' : templatePartName({ key: item.partKey }) })" :me="me" :busy="busy" :errors="errors" :reasoned="false" :needs-sudo="false" @close="sheet = null" @confirm="newTake">
                <p class="text-cream">{{ item.kind === 'clip' ? t('admin.newTake.clipBody', { name: singerName(item.singer) }) : t('admin.newTake.body', { name: singerName(item.singer) }) }}</p>
                <label class="block space-y-1.5"><span class="label">{{ t('admin.needs.noteLabel', { name: singerName(item.singer) }) }}</span><textarea v-model="newTakeNote" class="input min-h-16 w-full" maxlength="500" rows="2" data-new-take-note></textarea></label>
            </ChangeSheet>
            <ChangeSheet v-if="sheet === 'withdraw'" :title="t('admin.guides.withdrawTitle', { name: singerName(item.singer), part: templatePartName({ key: item.partKey }), song: item.template?.title ?? '' })" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="withdraw">
                <p class="text-cream">{{ t('admin.guides.removeBody') }}</p>
            </ChangeSheet>
        </div>`,
    computed: {
        isAdmin: (vm) => vm.me.role === 'admin',
        decidable: (vm) => DECIDABLE.includes(vm.item?.status),
        canFix: (vm) => vm.isAdmin && (vm.decidable || vm.item?.status === 'accepted'),
        dirty: (vm) => !!vm.adjust && ADJUST.some((a) => vm.adjust[a.field] !== vm.item.adjust[a.field]),
        ready: (vm) => !!vm.master && !!vm.voices,
        part: (vm) => vm.template?.parts.find((p) => p.key === vm.item.partKey) ?? null,
        /** The key it was sung in, when it isn't the song's own: kept for Hillel, never published. */
        otherKey: (vm) => (vm.item?.transpose ? keyLabel(vm.item.template.key) : null),
        sungNotes: (vm) => vm.part.guide.notes.map((n) => ({ ...n, pitch: n.pitch + (vm.item.transpose ?? 0) })),
        /** The app's notes are the ones the take was sung to (not a newer version's). */
        notesMatch: (vm) => !!vm.template && vm.template.version === vm.item?.template?.version,
        peak: (vm) => (vm.master ? mix.peakDbfs(vm.master.samples) : null),
        beatSeconds: (vm) => 60 / (vm.template?.tempo ?? 60),
        phrases: (vm) => (vm.notesMatch ? phraseList(vm.template).map((p) => [p.startBeat, p.endBeat]) : []),
        realParts: (vm) => [...vm.voices.real.keys()].map((key) => templatePartName({ key })).join(', '),
        length: (vm) => Math.max(
            vm.master ? vm.master.samples.length / vm.master.sampleRate + Math.max(0, (vm.adjust?.offsetMs ?? 0) / 1000) : 0,
            ...[...(vm.voices?.synth.values() ?? []), ...(vm.voices?.real.values() ?? [])].map((v) => v.offsetSeconds + v.samples.length / v.sampleRate),
        ),
        clock() {
            const seconds = this.playing ? this.position ?? 0 : 0;
            const format = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
            return `${format(seconds)} / ${format(this.length)}`;
        },
        backHref: () => `/admin/review${queue.query ? `?${queue.query}` : ''}`,
        previousId: (vm) => queue.ids[queue.ids.indexOf(vm.id) - 1] ?? null,
        nextId: (vm) => (queue.ids.indexOf(vm.id) >= 0 ? queue.ids[queue.ids.indexOf(vm.id) + 1] ?? null : null),
    },
    watch: {
        id() {
            this.load();
        },
    },
    created() {
        this.load();
    },
    mounted() {
        this.onKey = (event) => this.key(event);
        document.addEventListener('keydown', this.onKey);
    },
    unmounted() {
        document.removeEventListener('keydown', this.onKey);
        cancelAnimationFrame(this.frame);
        clearTimeout(this.publishTimer);
        mix.clear();
    },
    methods: {
        async load() {
            const id = this.id;
            this.stopPlaying();
            clearTimeout(this.publishTimer);
            Object.assign(this, { item: null, failed: false, template: null, master: null, track: null, voices: null, audioFailed: false, picked: null, sheet: null, errors: null });
            let detail;
            try {
                detail = await api.admin.beta.submissions.show(id);
            } catch (error) {
                if (id !== this.id || refusedHere(error, this)) return;
                return;
            }
            if (id !== this.id) return;
            this.item = detail.data;
            this.adjust = { ...detail.data.adjust };
            if (detail.data.status === 'submitted') this.markOpened(id);
            if (detail.data.status === 'accepted' && detail.data.publish === 'pending') this.watchPublish();
            let template = null;
            // A course clip has no song: no chart, no mix of the other parts.
            if (detail.data.template) {
                try {
                    template = await loadTemplate(detail.data.template.id);
                } catch (error) {
                    console.error('The template failed to load', error);
                }
            }
            if (id !== this.id) return;
            this.template = template;
            this.$nextTick(() => this.$refs.heading?.focus()); // J and K: the new take is announced
            this.loadAudio(id, detail);
        },
        async loadAudio(id, detail) {
            if (!detail.master) {
                this.audioFailed = !['uploading', 'processing'].includes(detail.data.status);
                return;
            }
            try {
                const [master, voices] = await Promise.all([
                    mix.loadMaster(detail.data, detail.master.url),
                    this.template ? mix.loadVoices({ template: this.template, otherParts: detail.otherParts ?? [], version: detail.data.template.version, transpose: detail.data.transpose ?? 0 }) : { real: new Map(), synth: new Map(), failed: [] },
                ]);
                if (id !== this.id) return;
                this.master = master;
                this.voices = voices;
                const track = await trackInWorker(master.samples, master.sampleRate);
                if (id === this.id) this.track = track;
            } catch (error) {
                console.error('The take failed to load', error);
                if (id === this.id) this.audioFailed = true;
            }
        },
        async markOpened(id) {
            try {
                const { data } = await api.admin.beta.submissions.open(id);
                if (id === this.id && this.item) this.item.status = data.status;
            } catch (error) {
                console.warn('Marking the take as opened failed', error);
            }
        },
        /** While a guide is published (moments), checks every few seconds, for a minute. */
        watchPublish(checks = 0) {
            clearTimeout(this.publishTimer);
            if (checks >= PUBLISH_CHECKS) return;
            this.publishTimer = setTimeout(async () => {
                try {
                    const { data } = await api.admin.beta.submissions.show(this.id);
                    if (data.id !== this.item?.id) return;
                    this.item = { ...this.item, publish: data.publish, guide: data.guide, status: data.status };
                    if (data.publish === 'pending') this.watchPublish(checks + 1);
                } catch (error) {
                    console.warn('Checking the publish failed', error);
                    this.watchPublish(checks + 1);
                }
            }, 3000);
        },

        // ---- Listening ----

        arrange() {
            mix.arrange({ take: this.master.samples, sampleRate: this.master.sampleRate, adjust: this.adjust, loudnessDbfs: this.item.loudnessDbfs, peak: this.peak, partKey: this.item.partKey, voices: this.voices, others: this.others, hear: this.hear });
        },
        async toggle() {
            if (this.playing) {
                this.stopPlaying();
                return;
            }
            await this.play(this.picked !== null ? this.phrases[this.picked][0] * this.beatSeconds : 0);
        },
        async play(fromSeconds) {
            if (!this.ready) return;
            cancelAnimationFrame(this.frame);
            const ticket = (this.playTicket = (this.playTicket ?? 0) + 1); // a Stop, or another take, meanwhile wins
            try {
                await unlockAudio(); // from the tap, before anything is built
                await mix.stop();
                if (ticket !== this.playTicket || !this.ready) return;
                this.arrange();
                await mix.playFrom(fromSeconds);
            } catch (error) {
                if (ticket !== this.playTicket) return;
                console.error('Playing failed', error);
                toast(t('admin.review.playFailed'), { tone: 'error', seconds: 8 });
                return;
            }
            if (ticket !== this.playTicket) return;
            this.playing = true;
            const tick = () => {
                const at = mix.position();
                this.position = at?.seconds ?? null;
                if (!at || at.seconds >= this.length) {
                    this.stopPlaying();
                    return;
                }
                this.frame = requestAnimationFrame(tick);
            };
            this.frame = requestAnimationFrame(tick);
        },
        stopPlaying() {
            this.playTicket = (this.playTicket ?? 0) + 1;
            cancelAnimationFrame(this.frame);
            mix.stop();
            this.playing = false;
        },
        /** A change that needs the voices placed again: carries on from where it was. */
        async rearrange() {
            if (this.playing) await this.play(this.position ?? 0);
        },
        setHear(hear) {
            this.hear = hear;
            this.rearrange();
        },
        liveGain() {
            if (this.playing && this.hear === 'take') mix.setTakeLevel(mix.takeGain(this.item.loudnessDbfs, this.adjust.gainDb, this.peak));
        },
        /** A trim can't go past the take's length less the second the server keeps. */
        maxOf(a) {
            if (!a.field.startsWith('trim') || !this.item) return a.max;
            const room = Math.max(0, Math.floor((this.item.durationSeconds - 1) * 1000) - (a.field === 'trimStartMs' ? this.adjust.trimEndMs : this.adjust.trimStartMs));
            return Math.min(a.max, room);
        },
        pickPhrase(index) {
            this.picked = this.picked === index ? null : index;
            if (this.playing && this.picked !== null) this.play(this.phrases[index][0] * this.beatSeconds);
        },
        resetAdjust() {
            this.adjust = { ...this.item.adjust };
            this.rearrange();
        },

        // ---- Deciding ----

        ask(kind) {
            this.errors = null;
            this.sheet = kind;
            if (kind === 'accept') this.countWaiting();
        },
        /** The part's other waiting takes, for the accept sheet's "not chosen" line (the same version's, this one left out). */
        async countWaiting() {
            this.waitingOthers = 0;
            const it = this.item;
            if (!it?.template?.id || !it.partKey || it.transpose) return; // in another key it's never published: nobody is passed over
            try {
                const page = await api.admin.beta.submissions.list({ status: 'waiting', template: it.template.id, part: it.partKey, groupBy: 'part' });
                const group = (page.meta?.groups ?? []).find((g) => g.takes.includes(it.id));
                this.waitingOthers = group ? group.takes.filter((id) => id !== it.id).length : 0;
            } catch (error) {
                console.info('The part\'s other takes were not counted', error?.message ?? error);
            }
        },
        askNewTake() {
            this.newTakeNote = this.item.kind === 'clip' ? t('admin.newTake.clipNote') : t('admin.newTake.note');
            this.ask('newTake');
        },
        /** The same singer records this part again; this take stays the live guide until a new one is accepted. */
        async newTake() {
            this.busy = true;
            this.errors = null;
            try {
                await api.admin.beta.assignments.again(this.item.assignmentId, { note: this.newTakeNote.trim() });
                this.sheet = null;
                toast(t('admin.newTake.done', { name: singerName(this.item.singer) }));
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) this.refusal(error);
            } finally {
                this.busy = false;
            }
        },
        /** Takes this take down now (admin.beta.guides.delete, by the guide made from it): another accepted voice, or the synth. */
        async withdraw() {
            this.busy = true;
            this.errors = null;
            try {
                const songs = (await api.admin.beta.guides.list()).data ?? [];
                const guide = songs.flatMap((song) => song.parts.flatMap((part) => part.guides)).find((g) => g.submissionId === this.item.id);
                if (guide) await api.admin.beta.guides.delete(guide.id, {});
                this.sheet = null;
                toast(guide ? t('admin.withdraw.done') : t('admin.withdraw.gone'));
                await this.load();
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) this.refusal(error);
            } finally {
                this.busy = false;
            }
        },
        /** Saves the fixes being tried; false if they were refused. */
        async saveAdjust() {
            if (!this.dirty) return true;
            this.busy = true;
            this.errors = null;
            try {
                const changed = Object.fromEntries(ADJUST.filter((a) => this.adjust[a.field] !== this.item.adjust[a.field]).map((a) => [a.field, this.adjust[a.field]]));
                const { data } = await api.admin.beta.submissions.adjust(this.item.id, changed);
                this.item = data;
                this.adjust = { ...data.adjust };
                toast(data.status === 'accepted' ? t('admin.review.fixesSavedPublish') : t('admin.review.fixesSaved'));
                return true;
            } catch (error) {
                this.errors = errorsFrom(error);
                if (this.errors) toast(t('admin.review.fixesRefused'), { tone: 'error', seconds: 8 });
                else this.refusal(error);
                return false;
            } finally {
                this.busy = false;
            }
        },
        async run(request, done) {
            this.busy = true;
            this.errors = null;
            try {
                const { data } = await request();
                this.item = data;
                this.sheet = null;
                toast(done);
                if (data.status === 'accepted' && data.publish === 'pending') this.watchPublish();
                return true;
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) this.refusal(error);
                return false;
            } finally {
                this.busy = false;
            }
        },
        async decide(choice) {
            if (this.sheet === 'accept') {
                if (!(await this.saveAdjust())) return;
                await this.run(() => api.admin.beta.submissions.accept(this.item.id, choice), this.otherKey ? t('admin.review.acceptedKept') : t('admin.review.accepted'));
            } else {
                await this.run(() => api.admin.beta.submissions.reject(this.item.id, choice), t('admin.review.rejected'));
            }
        },
        async retake({ note, beat }) {
            await this.run(() => api.admin.beta.submissions.retake(this.item.id, { note, beat }), t('admin.review.retakeSent'));
        },
        /** The WAV as it was sent, saved as a file: its link lasts 15 minutes, so it's asked for at the press. */
        async download() {
            this.busy = true;
            try {
                const { master } = await api.admin.beta.submissions.show(this.item.id);
                if (master) location.assign(master.downloadUrl);
                else this.audioFailed = true;
            } catch (error) {
                this.refusal(error);
            } finally {
                this.busy = false;
            }
        },
        async publish() {
            if (!(await this.saveAdjust())) return;
            await this.run(() => api.admin.beta.submissions.publish(this.item.id), t('admin.review.publishingAgain'));
        },
        /** The voice under a singer in Fly the Song, in this key (docs/fly-easy-plan.md): put there, and taken out again. */
        async useInFlight() {
            await this.run(() => api.admin.beta.submissions.useInFlight(this.item.id), t('admin.review.usingInFlight'));
        },
        async removeFromFlight() {
            await this.run(() => api.admin.beta.submissions.removeFromFlight(this.item.id), t('admin.review.removedFromFlight'));
        },
        /** Someone else decided first, or it can't be published: the take is shown as it is now. */
        refusal(error) {
            if (error instanceof ApiError && ['not_reviewable', 'not_publishable'].includes(error.code)) {
                toast(t(error.code === 'not_reviewable' ? tk('admin.review.notReviewable') : tk('admin.review.notPublishable')), { tone: 'error', seconds: 10 });
                this.sheet = null;
                this.load();
                return;
            }
            refused(error);
        },

        // ---- Moving around ----

        /** Leaves for another take or the queue, saving fixes being tried first (or staying if refused). */
        async leave(path) {
            if (this.canFix && this.dirty && !(await this.saveAdjust())) return;
            navigate(path);
        },
        go(id) {
            if (id) this.leave(`/admin/review/${id}${queue.query ? `?${queue.query}` : ''}`);
        },
        back() {
            this.leave(this.backHref);
        },
        key(event) {
            const target = event.target instanceof Element ? event.target : null;
            if (!shortcuts.on || this.sheet || event.metaKey || event.ctrlKey || event.altKey || target?.closest('input, textarea, select, [role=dialog]')) return;
            const key = event.key.toLowerCase();
            if (key === 'j') this.go(this.nextId);
            else if (key === 'k') this.go(this.previousId);
            else if (key === ' ' && !target?.closest('button, a')) {
                event.preventDefault();
                this.toggle();
            } else if (key === 'b') this.setHear(this.hear === 'take' ? 'synth' : 'take');
            else if (key === 'a' && this.decidable && this.isAdmin) this.ask('accept');
            else return;
        },
    },
};

/** Says what a failed load means on the take's page (or goes to sign in); true when handled. */
function refusedHere(error, vm) {
    if (error instanceof ApiError && error.code === 'not_found') {
        vm.failed = t('admin.review.notFound');
        return true;
    }
    refused(error);
    vm.failed = t('admin.requestFailed');
    return true;
}

export const ReviewSection = {
    components: { QueueList, ReviewTake },
    props: { me: { type: Object, required: true } },
    data: () => ({ templates: [] }),
    setup: () => ({ route }),
    template: `
        <ReviewTake v-if="route.params.id" :id="route.params.id" :me="me" />
        <QueueList v-else :templates="templates" />`,
    created() {
        import('../templates.js').then(({ listTemplates }) => listTemplates({ drafts: true })).then(
            (list) => (this.templates = list),
            (error) => console.error('Templates failed to load', error),
        );
    },
};
