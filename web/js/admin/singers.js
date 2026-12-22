// The beta singers (docs/beta-singers-plan.md, "Hillel's side"): invite someone with the parts to
// sing, and the link, shown once, to copy or share himself (the app sends nothing); a new link for
// a lost or forwarded one; revoke; a status message to copy; what's owed, marked paid in sudo; and
// removal on request ("forget", in sudo, which can't be undone).

import { api, ApiError } from '../api.js';
import { formatDate, formatNumber, locale, t, tk } from '../i18n.js';
import { listTemplates, templatePartName } from '../templates.js';
import { EmptyState, Field, Notice, StatusChip } from '../components/form.js';
import { Icon } from '../components/icon.js';
import { Modal, toast } from '../components/ui.js';
import { ChangeSheet, errorsFrom, LoadFailed, loadInto, refused, when } from './common.js';
import { navigate } from '../router.js';
import { Segmented } from '../components/controls.js';
import { keyLabel, transposeKey } from '../theme.js';

const LINK = {
    active: { tone: 'good', label: tk('admin.singers.link.active') },
    expired: { tone: 'warn', label: tk('admin.singers.link.expired') },
    revoked: { tone: 'muted', label: tk('admin.singers.link.revoked') },
    accepted: { tone: 'good', label: tk('admin.singers.link.accepted') },
};
export const ASSIGNMENT = {
    to_record: { tone: 'muted', label: tk('admin.assignment.to_record') },
    held: { tone: 'muted', label: tk('admin.assignment.held') }, // shared before the email was confirmed: it comes on its own
    submitted: { tone: 'info', label: tk('admin.assignment.submitted') },
    in_review: { tone: 'info', label: tk('admin.assignment.in_review') },
    retake: { tone: 'warn', label: tk('admin.assignment.retake') },
    guide: { tone: 'good', label: tk('admin.assignment.guide') },
    accepted: { tone: 'good', label: tk('admin.assignment.accepted') },
    rejected: { tone: 'muted', label: tk('admin.assignment.rejected') },
};
const KEPT = { tone: 'good', label: tk('admin.assignment.kept') };
/** What Hillel can send a singer about a part, since the app sends nothing itself. */
const STATUS_MESSAGE = {
    to_record: tk('admin.statusMessage.to_record'),
    submitted: tk('admin.statusMessage.submitted'),
    in_review: tk('admin.statusMessage.submitted'),
    retake: tk('admin.statusMessage.retake'),
    guide: tk('admin.statusMessage.guide'),
    accepted: tk('admin.statusMessage.accepted'),
    rejected: tk('admin.statusMessage.rejected'),
};
/** The same for a course clip: no song or part, the clip's brief in their place. */
const CLIP_MESSAGE = {
    to_record: tk('admin.clipMessage.to_record'),
    submitted: tk('admin.clipMessage.submitted'),
    in_review: tk('admin.clipMessage.submitted'),
    retake: tk('admin.clipMessage.retake'),
    guide: tk('admin.clipMessage.accepted'),
    accepted: tk('admin.clipMessage.accepted'),
    rejected: tk('admin.clipMessage.rejected'),
};
/**
 * A recording session (admin.beta.clips.list's `sessions`, from the content): one singer records it in one sitting, on one
 * mic. With where each of its clips stands, and the ones that can be asked for now: `open` nobody has, `all` whoever has
 * them (a better take replaces the one before).
 */
export function sessionState(session, clips) {
    const byId = new Map(clips.map((c) => [c.id, c]));
    const its = session.clips.map((id) => byId.get(id)).filter((c) => c && !c.retired);
    return {
        ...session,
        count: its.length,
        recorded: its.filter((c) => c.published).length,
        toReview: its.filter((c) => c.state === 'review').length,
        open: its.filter((c) => c.state === 'needs').map((c) => c.id),
        all: its.map((c) => c.id),
    };
}

/** Who a session's clips were asked of: `[{ singer, sent, left }]`, `left` the assignments nothing was sent for. */
export function sessionAsked(session, singers) {
    const its = new Set(session.clips);
    return singers.map((singer) => ({ singer, its: singer.assignments.filter((a) => its.has(a.clipId)) })).filter((x) => x.its.length)
        .map(({ singer, its: mine }) => ({ singer, count: mine.length, sent: mine.filter((a) => a.status !== 'to_record').length, left: mine.filter((a) => a.status === 'to_record') }));
}

/** A session's minutes, shared between its clips. */
const minutesEach = (minutes, count) => Math.max(5, Math.round(minutes / Math.max(1, count)));
const CLIP_MINUTES = 5; // a clip's that's in no session

/** About how long these clips take, by the estimates of the sessions they're in (`[{ minutes, clips }]`). */
export function clipMinutes(ids, sessions) {
    const each = new Map(sessions.flatMap((sn) => sn.clips.map((id) => [id, sn.minutes / sn.clips.length])));
    return Math.round(ids.reduce((sum, id) => sum + (each.get(id) ?? CLIP_MINUTES), 0));
}

/** Those minutes shared between the clips, adding up to exactly them: `[{ clipId, minutes }]` (null: none, for that one). */
export function shareMinutes(ids, minutes) {
    const left = Math.max(0, Math.round(minutes) || 0);
    const each = Math.floor(left / Math.max(1, ids.length));
    const over = left - each * ids.length;
    return ids.map((clipId, i) => ({ clipId, minutes: each + (i < over ? 1 : 0) || null }));
}

/** Singers who can be asked: not ended, not forgotten. */
const askable = (singers) => singers.filter((s) => s.name && s.link !== 'revoked');
/** Where a singer who has joined finds what they're asked for. */
const singerPage = () => `${location.origin}/record`;

/**
 * Asks a singer for clips (`[{ clipId, minutes }]`), one at a time; one that's theirs already or gone since the list loaded (a 422 on clipId) is
 * skipped. Answers the ids added; what was added stays if a later one fails.
 */
async function askForClips(singerId, asks) {
    const added = [];
    for (const { clipId, minutes } of asks) {
        try {
            await api.admin.beta.assignments.create(singerId, { clipId, minutes });
            added.push(clipId);
        } catch (error) {
            if (!(error instanceof ApiError && error.status === 422 && error.errors?.clipId)) throw error;
        }
    }
    return added;
}

/** An assignment's name: the song and part (and its key, when it isn't the song's own), or a course clip's slot. */
function assignmentTitle(a) {
    if (a.kind === 'clip') return t('admin.review.clipTitle', { slot: a.clipId });
    const name = `${a.templateTitle ?? ''}, ${templatePartName({ key: a.partKey })}`;
    return a.transpose ? t('admin.singers.inKey', { name, key: keyLabel(a.key) }) : name;
}

const MOST_STEPS = 7; // as far as the server, and Sing's Lower and Higher, go

/** The keys a part may be asked for in: the song's own first, then lower and higher, each by its name and how far it is. */
export function keyChoices(songKey) {
    if (!songKey) return [];
    const named = (steps) => keyLabel(transposeKey(songKey, steps));
    const steps = Array.from({ length: MOST_STEPS }, (_, i) => i + 1);
    return [
        { value: 0, label: t('admin.singers.ownKey', { key: named(0) }) },
        ...steps.map((count) => ({ value: -count, label: t('admin.singers.lowerKey', { key: named(-count), count }) })),
        ...steps.map((count) => ({ value: count, label: t('admin.singers.higherKey', { key: named(count), count }) })),
    ];
}

/** An assignment's status: accepted in another key than the song's, it's kept, not an alternate voice. */
const assignmentStatus = (a) => (a.status === 'accepted' && a.transpose ? KEPT : ASSIGNMENT[a.status] ?? ASSIGNMENT.to_record);

const CURRENCIES = ['USD', 'EUR', 'GBP', 'ILS', 'CAD', 'AUD'];

/** "$12.50" in the singer's currency (or a plain number when none is set). */
export function money(cents, currency) {
    if (cents === null || cents === undefined) return '';
    if (!currency) return formatNumber(cents / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    try {
        return formatNumber(cents / 100, { style: 'currency', currency });
    } catch {
        return `${formatNumber(cents / 100)} ${currency}`;
    }
}

/** A singer's name, or how a forgotten one is shown (their name is cleared). */
export function singerName(singer) {
    return singer?.name || t('admin.singers.forgotten');
}

/** An expiry that hasn't passed, else none (a new link for an expired one shouldn't start expired). */
function stillAhead(time) {
    return time && new Date(time) > new Date() ? time : null;
}

/** Copies `text`, and says so (or says to copy it by hand). True when it was copied. */
export async function copyText(text, done = t('admin.copied')) {
    try {
        await navigator.clipboard.writeText(text);
        toast(done);
        return true;
    } catch (error) {
        console.warn('Copy failed', error);
        toast(t('admin.copyFailed'), { tone: 'error', seconds: 8 });
        return false;
    }
}

/** "2026-10-31" for a time, as the date where Hillel is (what a date field shows). */
function localDate(time) {
    const d = new Date(time);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The link, shown once: copy it or share it (Messages, WhatsApp) before closing. */
export const LinkSheet = {
    components: { Modal, Notice, Icon },
    props: { link: { type: String, required: true }, name: { type: String, required: true } },
    emits: ['close'],
    data: () => ({ copied: false, canShare: typeof navigator.share === 'function' }),
    template: `
        <Modal :title="t('admin.singers.linkTitle', { name })" @close="$emit('close')">
            <div class="space-y-4">
                <Notice tone="warn">{{ t('admin.singers.linkOnce') }}</Notice>
                <label class="sr-only" for="singer-link">{{ t('admin.singers.linkLabel') }}</label>
                <input id="singer-link" class="input tabular-nums text-xs" readonly :value="link" translate="no" @focus="$event.target.select()" />
                <div class="flex flex-wrap justify-end gap-3">
                    <button v-if="canShare" type="button" class="btn-secondary" @click="share">{{ t('admin.singers.share') }}</button>
                    <button type="button" class="btn-primary" @click="copy"><Icon :name="copied ? 'check' : 'list'" :size="16" /> {{ copied ? t('admin.copied') : t('admin.singers.copyLink') }}</button>
                </div>
                <p class="help">{{ t('admin.singers.linkHelp') }}</p>
            </div>
        </Modal>`,
    methods: {
        async copy() {
            this.copied = await copyText(this.link);
        },
        async share() {
            try {
                await navigator.share({ title: t('admin.singers.shareTitle'), text: t('admin.singers.shareText', { name: this.name }), url: this.link });
            } catch (error) {
                if (error?.name !== 'AbortError') console.warn('Share failed', error);
            }
        },
    },
};

/** Inviting a singer, or changing their details (`singer`): parts only when inviting. */
export const SingerForm = {
    components: { Modal, Field, Notice, Icon, Segmented },
    // `clips` and `sessions` (with what's open); `ask`: clips already chosen as their first job, { name, clips, minutes }.
    props: { singer: Object, templates: { type: Array, required: true }, clips: { type: Array, default: () => [] }, sessions: { type: Array, default: () => [] }, ask: { type: Object, default: null }, blanks: { type: Number, default: 0 } },
    emits: ['close', 'saved'],
    data() {
        const s = this.singer;
        return {
            kind: this.ask ? 'session' : 'part',
            clipId: '',
            session: null,
            form: {
                name: s?.name ?? '',
                email: s?.email ?? '',
                note: s?.note ?? '',
                expires: s?.expiresAt ? localDate(s.expiresAt) : '',
                rate: s ? (s.hourlyRateCents === null ? '' : String(s.hourlyRateCents / 100)) : '30',
                currency: s?.currency ?? 'USD',
            },
            parts: s ? [] : [{ templateId: this.templates[0]?.id ?? '', partKey: this.templates[0]?.parts[0]?.key ?? '', transpose: 0, minutes: 30 }],
            busy: false,
            errors: null,
        };
    },
    setup: () => ({ CURRENCIES, templatePartName }),
    template: `
        <Modal :title="singer ? t('admin.singers.editTitle') : t('admin.singers.inviteTitle')" wide :dismissable="!busy" @close="$emit('close')">
            <form class="space-y-5" @submit.prevent="save">
                <Notice v-if="!singer && blanks" tone="warn">{{ t('admin.singers.blanks', { count: blanks }) }}</Notice>
                <Field :label="t('admin.singers.name')" :error="errors?.name" required v-slot="f">
                    <input :id="f.id" v-model="form.name" class="input" maxlength="120" required autocomplete="off" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                </Field>
                <Field :label="t('admin.singers.email')" :help="t('admin.singers.emailHelp')" :error="errors?.email" v-slot="f">
                    <input :id="f.id" v-model="form.email" type="email" class="input" autocomplete="off" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                </Field>
                <Field :label="t('admin.singers.note')" :help="t('admin.singers.noteHelp')" :error="errors?.note" v-slot="f">
                    <textarea :id="f.id" v-model="form.note" rows="2" maxlength="1000" class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid"></textarea>
                </Field>
                <div class="grid gap-4 sm:grid-cols-3">
                    <Field :label="t('admin.singers.rate')" :error="errors?.hourlyRateCents" v-slot="f">
                        <input :id="f.id" v-model="form.rate" type="number" min="0" step="0.5" inputmode="decimal" class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                    </Field>
                    <Field :label="t('admin.singers.currency')" :error="errors?.currency" required v-slot="f">
                        <select :id="f.id" v-model="form.currency" class="input" :aria-describedby="f.describedby"><option v-for="c in CURRENCIES" :key="c" :value="c" translate="no">{{ c }}</option></select>
                    </Field>
                    <Field :label="t('admin.singers.expires')" :help="t('admin.singers.expiresHelp')" :error="errors?.expiresAt" v-slot="f">
                        <input :id="f.id" v-model="form.expires" type="date" class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                    </Field>
                </div>
                <p v-if="ask" class="text-cream" data-invite-job>{{ t('admin.singers.ask.firstJob', { job: ask.name }) }}</p>
                <div v-if="!singer && !ask" class="space-y-1.5">
                    <p id="invite-kind" class="label">{{ t('admin.clips.what') }}</p>
                    <Segmented v-model="kind" :options="kinds" labelledby="invite-kind" full />
                </div>
                <Field v-if="!singer && !ask && kind === 'clip'" :label="t('admin.clips.clip')" :help="chosenClip?.say || chosenClip?.sing" :error="errors?.clips" required v-slot="f">
                    <select :id="f.id" v-model="clipId" class="input" required :aria-describedby="f.describedby" data-invite-clip>
                        <option value="" disabled>{{ t('admin.clips.pick') }}</option>
                        <option v-for="c in clips" :key="c.id" :value="c.id" translate="no">{{ c.id }}</option>
                    </select>
                </Field>
                <Field v-if="!singer && !ask && kind === 'session'" :label="t('admin.clips.sessionLabel')" :help="t('admin.clips.sessionWhy')" :error="errors?.clips" required v-slot="f">
                    <select :id="f.id" v-model="session" class="input" required :aria-describedby="f.describedby" data-invite-session>
                        <option :value="null" disabled>{{ t('admin.clips.pickSession') }}</option>
                        <option v-for="sn in sessions" :key="sn.id" translate="no" :value="sn.id" :disabled="!idsOf(sn).length">{{ sn.name }} ({{ t('admin.clips.clipCount', { count: idsOf(sn).length }) }})</option>
                    </select>
                </Field>
                <fieldset v-if="!singer && kind === 'part'" class="space-y-3">
                    <legend class="label">{{ t('admin.singers.parts') }}</legend>
                    <div v-for="(part, i) in parts" :key="i" class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2" data-invite-part>
                        <!-- Every name shows whole: the song and part, then the key, the minutes and the way out (a phone stacks them). -->
                        <div class="max-sm:col-span-3">
                            <label class="sr-only" :for="'song-' + i">{{ t('admin.singers.song') }}</label>
                            <select :id="'song-' + i" v-model="part.templateId" class="input" @change="part.partKey = partsOf(part.templateId)[0]?.key ?? ''; part.transpose = 0">
                                <option v-for="tpl in templates" :key="tpl.id" :value="tpl.id" translate="no">{{ tpl.title }}{{ tpl.reviewed ? '' : ' (' + t('admin.singers.draft') + ')' }}</option>
                            </select>
                        </div>
                        <div class="col-span-2 max-sm:col-span-3">
                            <label class="sr-only" :for="'part-' + i">{{ t('admin.singers.part') }}</label>
                            <select :id="'part-' + i" v-model="part.partKey" class="input">
                                <option v-for="p in partsOf(part.templateId)" :key="p.key" :value="p.key">{{ templatePartName(p) }}</option>
                            </select>
                        </div>
                        <div class="max-sm:col-span-3">
                            <label class="sr-only" :for="'key-' + i">{{ t('admin.singers.key') }}</label>
                            <select :id="'key-' + i" v-model="part.transpose" class="input" data-part-key>
                                <option v-for="k in keysOf(part.templateId)" :key="k.value" :value="k.value">{{ k.label }}</option>
                            </select>
                        </div>
                        <div class="max-sm:col-span-2">
                            <label class="sr-only" :for="'minutes-' + i">{{ t('admin.singers.minutes') }}</label>
                            <input :id="'minutes-' + i" v-model.number="part.minutes" type="number" min="5" max="600" class="input" :title="t('admin.singers.minutes')" />
                        </div>
                        <button type="button" class="btn-ghost btn-sm" :disabled="parts.length === 1" :aria-label="t('admin.singers.removePartRow')" @click="parts.splice(i, 1)"><Icon name="trash" :size="16" /></button>
                    </div>
                    <p class="help">{{ t('admin.singers.minutesHelp') }}<template v-if="parts.some((p) => p.transpose)"> {{ t('admin.singers.keyHelp') }}</template></p>
                    <button type="button" class="btn-secondary btn-sm" @click="addRow"><Icon name="plus" :size="14" /> {{ t('admin.singers.addPartRow') }}</button>
                </fieldset>
                <Notice v-if="otherErrors.length" tone="bad">{{ otherErrors.join(' ') }}</Notice>
                <div class="flex justify-end gap-3">
                    <button type="button" class="btn-secondary" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" class="btn-primary" :disabled="busy || !form.name.trim() || (!singer && !ask && ((kind === 'clip' && !clipId) || (kind === 'session' && !session)))">{{ busy ? t('common.saving') : singer ? t('common.save') : t('admin.singers.invite') }}</button>
                </div>
            </form>
        </Modal>`,
    computed: {
        kinds: () => jobKinds(),
        chosenClip() {
            return this.clips.find((c) => c.id === this.clipId) ?? null;
        },
        otherErrors() {
            const shown = ['name', 'email', 'note', 'hourlyRateCents', 'currency', 'expiresAt', ...(this.kind === 'part' ? [] : ['clips'])];
            return Object.entries(this.errors ?? {}).filter(([field]) => !shown.includes(field)).flatMap(([, messages]) => messages);
        },
    },
    methods: {
        /** A session's clips to ask for: the ones nobody has (all of them once none is open). */
        idsOf(sn) {
            return sn.open.length ? sn.open : sn.all;
        },
        /** The first job, as admin.beta.singers.create takes it. */
        job() {
            if (this.ask) return { parts: [], clips: this.ask.clips };
            if (this.kind === 'part') return { parts: this.parts.map((p) => ({ templateId: p.templateId, partKey: p.partKey, transpose: p.transpose, minutes: Number(p.minutes) || 30 })) };
            if (this.kind === 'clip') return { parts: [], clips: [{ clipId: this.clipId, minutes: 10 }] };
            const sn = this.sessions.find((x) => x.id === this.session);
            const ids = this.idsOf(sn);
            return { parts: [], clips: ids.map((clipId) => ({ clipId, minutes: minutesEach(sn.minutes, ids.length) })) };
        },
        partsOf(templateId) {
            return this.templates.find((tpl) => tpl.id === templateId)?.parts ?? [];
        },
        keysOf(templateId) {
            return keyChoices(this.templates.find((tpl) => tpl.id === templateId)?.key);
        },
        addRow() {
            const last = this.parts[this.parts.length - 1];
            const templateId = last?.templateId ?? this.templates[0]?.id ?? '';
            this.parts.push({ templateId, partKey: this.partsOf(templateId)[0]?.key ?? '', transpose: last?.transpose ?? 0, minutes: last?.minutes ?? 30 });
        },
        fields() {
            const f = this.form;
            return {
                name: f.name.trim(),
                email: f.email.trim() || null,
                note: f.note.trim() || null,
                // The end of that day where Hillel is.
                expiresAt: f.expires ? new Date(`${f.expires}T23:59:59`).toISOString().replace(/\.\d+Z$/, 'Z') : null,
                hourlyRateCents: f.rate === '' ? null : Math.round(Number(f.rate) * 100),
                currency: f.currency,
            };
        },
        async save() {
            this.busy = true;
            this.errors = null;
            try {
                const answer = this.singer
                    ? await api.admin.beta.singers.update(this.singer.id, this.fields())
                    : await api.admin.beta.singers.create({ ...this.fields(), ...this.job() });
                this.$emit('saved', answer);
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) refused(error);
            } finally {
                this.busy = false;
            }
        },
    },
};

/** What can be asked for: a song's part, one clip, or a whole session. */
const jobKinds = () => [
    { value: 'part', label: t('admin.clips.kind.part') },
    { value: 'clip', label: t('admin.clips.kind.clip') },
    { value: 'session', label: t('admin.clips.kind.session') },
];

/**
 * Ask a singer, from a session (Hillel, 2026-12-07: "I should be able to ask anyone through the app"): someone already
 * here, or someone else by a link; and, once some of it is taken, only what nobody has or all of it again. From Admin >
 * Recordings (`session.id` null) it's what was ticked. Before it's asked: how many, of whom, the paid minutes (theirs to
 * change), what needs a special voice (to leave out), and what they have already.
 */
export const AskSheet = {
    components: { Modal, Field, Notice },
    props: { session: { type: Object, required: true }, singers: { type: Array, required: true }, clips: { type: Array, default: () => [] }, sessions: { type: Array, default: () => [] } }, // sessions: the content's own, for how long each takes
    emits: ['close', 'asked', 'invite'],
    data() {
        return { who: '', which: this.session.id && this.session.open.length ? 'open' : 'all', skillsOff: [], typed: null, busy: false, error: null }; // typed: the minutes, once Hillel changes them
    },
    created() {
        // Another language starts left out: it needs someone who speaks it (unless that's all there is).
        if (this.skills.some((k) => !k.language) || this.kept.some((id) => !this.kindOf(id))) this.skillsOff = this.skills.filter((k) => k.language).map((k) => k.skill);
    },
    setup: () => ({ singerName }),
    template: `
        <Modal :title="t('admin.singers.ask.title')" :dismissable="!busy" @close="$emit('close')">
            <form class="space-y-5" data-ask-singer @submit.prevent="save">
                <p class="text-cream" translate="no">{{ name }}</p>
                <Field :label="t('admin.singers.ask.who')" :help="t('admin.singers.ask.whoHelp')" required v-slot="f">
                    <select :id="f.id" v-model="who" class="input" required :aria-describedby="f.describedby" data-ask-who>
                        <option value="" disabled>{{ t('admin.singers.ask.pick') }}</option>
                        <option v-for="s in people" :key="s.id" :value="s.id" translate="no">{{ singerName(s) }}{{ s.volunteer ? ' (' + t('admin.singers.volunteer') + ')' : '' }}</option>
                        <option value="new">{{ t('admin.singers.ask.someoneNew') }}</option>
                    </select>
                </Field>
                <fieldset v-if="session.id && session.open.length && session.open.length < session.all.length" class="space-y-2">
                    <legend class="label">{{ t('admin.singers.ask.which') }}</legend>
                    <label class="check-row"><input v-model="which" type="radio" value="open" class="radio" /> {{ t('admin.singers.ask.whichOpen', { count: session.open.length }) }}</label>
                    <label class="check-row"><input v-model="which" type="radio" value="all" class="radio" /> {{ t('admin.singers.ask.whichAll', { count: session.all.length }) }}</label>
                </fieldset>
                <p v-else-if="!session.open.length" class="help">{{ t('admin.singers.ask.again') }}</p>
                <p v-else-if="session.open.length < session.all.length" class="help" data-ask-again>{{ t('admin.singers.ask.someAgain', { count: session.all.length - session.open.length }) }}</p>
                <!-- What not everyone can sing: left in or out, a kind at a time. -->
                <fieldset v-if="skills.length" class="space-y-2" data-ask-skills>
                    <legend class="label">{{ t('admin.singers.ask.skills') }}</legend>
                    <label v-for="k in skills" :key="k.skill" class="check-row items-start"><input type="checkbox" class="checkbox" :checked="!skillsOff.includes(k.skill)" @change="toggleSkill(k.skill)" /> <span><span class="font-semibold">{{ t('admin.recordings.chosen', { count: k.ids.length }) }}:</span> <span translate="no">{{ k.skill }}</span></span></label>
                </fieldset>
                <details v-if="theirs.length" class="text-sm text-muted" data-ask-theirs>
                    <summary class="tap-44 cursor-pointer">{{ t('admin.singers.ask.has', { name: whoName, count: theirs.length }) }}</summary>
                    <ul class="mt-1 list-disc space-y-1 ps-5"><li v-for="id in theirs" :key="id" translate="no">{{ clipName(id) }}</li></ul>
                </details>
                <label v-if="paid" class="flex flex-wrap items-center gap-2 text-cream"><span>{{ t('admin.singers.ask.about') }}</span> <input v-model="minutes" type="number" min="0" max="600" step="1" inputmode="numeric" class="input w-24" data-ask-minutes /> <span>{{ t('admin.singers.ask.paidMinutes') }}</span></label>
                <p v-if="who" class="font-semibold text-cream" role="status" data-ask-summary>{{ summary }}</p>
                <Notice v-if="error" tone="bad">{{ error }}</Notice>
                <div class="flex justify-end gap-3">
                    <button type="button" class="btn-secondary" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" class="btn-primary" :disabled="busy || !who || !asking.length">{{ busy ? t('common.saving') : who === 'new' ? t('admin.singers.ask.next') : t('admin.singers.ask.do') }}</button>
                </div>
            </form>
        </Modal>`,
    computed: {
        people() {
            return askable(this.singers);
        },
        byId() {
            return new Map(this.clips.map((c) => [c.id, c]));
        },
        picked() {
            return this.which === 'open' ? this.session.open : this.session.all;
        },
        /** The kinds of special voice among them, a language other than English too: `[{ skill, language, ids }]`. */
        skills() {
            const kinds = new Map();
            for (const id of this.picked) {
                const kind = this.kindOf(id);
                if (kind) kinds.set(kind.skill, { ...kind, ids: [...(kinds.get(kind.skill)?.ids ?? []), id] });
            }
            return [...kinds.values()];
        },
        /** What's left in. */
        kept() {
            return this.picked.filter((id) => !this.skillsOff.includes(this.kindOf(id)?.skill));
        },
        singer() {
            return this.people.find((s) => s.id === this.who) ?? null;
        },
        /** Theirs already, so not asked twice (one they chose themselves is asked for properly). */
        theirs() {
            const has = new Set((this.singer?.assignments ?? []).filter((a) => !a.chosen).map((a) => a.clipId));
            return this.kept.filter((id) => has.has(id));
        },
        asking() {
            return this.kept.filter((id) => !this.theirs.includes(id));
        },
        /** Whether there's a rate to pay at: not someone with none (a friend, for free); someone new's isn't known yet. */
        paid() {
            return this.who === 'new' || !!this.singer?.hourlyRateCents;
        },
        minutes: {
            get() {
                return this.typed ?? clipMinutes(this.asking, this.sessions);
            },
            set(value) {
                this.typed = value;
            },
        },
        /** The session's name, or how many of what was ticked (one alone says itself). */
        name() {
            return this.session.id || this.session.all.length === 1 ? this.session.name : t('admin.recordings.chosen', { count: this.asking.length });
        },
        whoName() {
            return this.singer ? singerName(this.singer) : '';
        },
        summary() {
            const count = this.asking.length;
            if (!count) return this.theirs.length ? t('admin.singers.ask.theirs') : t('admin.singers.ask.nothing');
            const spoken = this.asking.filter((id) => this.byId.get(id)?.say).length;
            const said = this.singer ? t('admin.singers.ask.summary', { name: this.whoName, count }) : t('admin.singers.ask.summaryNew', { count });
            return spoken && spoken < count ? t('admin.singers.ask.summaryKinds', { said, spoken, sung: count - spoken }) : said;
        },
    },
    methods: {
        /** What a clip needs beyond any English-speaking singer: `{ skill, language }`, or null. */
        kindOf(id) {
            const c = this.byId.get(id);
            if (c?.say && !['en', 'any'].includes(c.language)) return { skill: t('admin.singers.ask.native', { language: new Intl.DisplayNames([locale.lang], { type: 'language' }).of(c.language) ?? c.language }), language: c.language };
            return c?.skill ? { skill: c.skill, language: null } : null;
        },
        clipName(id) {
            const c = this.byId.get(id);
            return c?.say || c?.sing || id;
        },
        toggleSkill(skill) {
            this.skillsOff = this.skillsOff.includes(skill) ? this.skillsOff.filter((s) => s !== skill) : [...this.skillsOff, skill];
        },
        async save() {
            if (this.who === 'new') return this.$emit('invite', { name: this.name, clips: shareMinutes(this.asking, this.minutes) });
            this.busy = true;
            this.error = null;
            try {
                const asking = this.asking;
                const added = await askForClips(this.who, shareMinutes(asking, this.minutes));
                const not = asking.filter((id) => !added.includes(id)).map((id) => this.clipName(id));
                if (!added.length) this.error = t('admin.singers.ask.theirs');
                else this.$emit('asked', { singer: this.singer, session: { ...this.session, asked: added.length, not } });
            } catch (error) {
                const errors = errorsFrom(error);
                if (errors) this.error = Object.values(errors).flat().join(' ') || t('admin.requestFailed');
                else refused(error);
            } finally {
                this.busy = false;
            }
        },
    },
};

/** Asked: what to send them, since the app sends nothing. Someone who hasn't joined yet needs a link made for it. */
export const AskedSheet = {
    components: { Modal, Notice, Icon },
    props: { singer: { type: Object, required: true }, session: { type: Object, required: true } },
    emits: ['close', 'link'],
    data: () => ({ copied: false }),
    template: `
        <Modal :title="t('admin.singers.ask.askedTitle', { name })" @close="$emit('close')">
            <div class="space-y-4" data-asked>
                <!-- Any that couldn't be asked for, and why. -->
                <Notice v-if="session.not?.length" tone="warn" data-not-asked>
                    <p>{{ t('admin.singers.ask.notAsked', { count: session.not.length }) }}</p>
                    <ul class="mt-1 list-disc ps-5"><li v-for="n in session.not" :key="n" translate="no">{{ n }}</li></ul>
                </Notice>
                <template v-if="singer.link === 'accepted'">
                    <p class="text-cream">{{ t('admin.singers.ask.sendThis') }}</p>
                    <textarea class="input" rows="8" readonly :value="message" :aria-label="t('admin.singers.ask.messageLabel')" data-asked-message @focus="$event.target.select()"></textarea>
                    <p class="help">{{ singer.volunteer ? t('admin.singers.ask.volunteerHelp') : t('admin.singers.ask.signInHelp') }}</p>
                    <div class="flex justify-end"><button type="button" class="btn-primary" @click="copy"><Icon :name="copied ? 'check' : 'list'" :size="16" /> {{ copied ? t('admin.copied') : t('admin.singers.ask.copyMessage') }}</button></div>
                </template>
                <template v-else>
                    <p class="text-cream">{{ t('admin.singers.ask.notJoined', { name }) }}</p>
                    <div class="flex justify-end"><button type="button" class="btn-primary" @click="$emit('link')">{{ t('admin.singers.newLink') }}</button></div>
                </template>
            </div>
        </Modal>`,
    computed: {
        name: (vm) => singerName(vm.singer),
        message() {
            const name = (this.singer.credit?.name || this.name).split(' ')[0];
            const message = t('admin.singers.ask.message', { name, count: this.session.asked ?? this.session.all.length, link: singerPage() });
            return this.singer.consent?.current ? message : `${message}\n\n${t('admin.singers.ask.messageAgree')}`;
        },
    },
    methods: {
        async copy() {
            this.copied = await copyText(this.message, t('admin.singers.messageCopied'));
        },
    },
};

/** What's still to be recorded, session by session, with Ask a singer, and taking back what someone didn't get to. */
export const SessionsCard = {
    components: { Notice, Icon },
    props: { sessions: { type: Array, required: true }, singers: { type: Array, default: () => [] } },
    emits: ['ask', 'takeBack'],
    setup: () => ({ sessionAsked, singerName, navigate }),
    template: `
        <section class="card space-y-4 p-5" aria-labelledby="sessions-heading" data-sessions>
            <div>
                <h2 id="sessions-heading" class="text-lg font-bold text-cream">{{ t('admin.singers.sessions.title') }}</h2>
                <p class="text-sm text-muted">{{ t('admin.singers.sessions.sub') }} <a href="/admin/recordings" class="link" data-all-recordings @click.prevent="navigate('/admin/recordings')">{{ t('admin.singers.sessions.all') }}</a></p>
            </div>
            <ul class="divide-y divide-line rounded-2xl border border-line">
                <li v-for="sn in sessions" :key="sn.id" class="space-y-2 px-4 py-3" :data-session="sn.id">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="min-w-0">
                            <h3 class="font-semibold text-cream" translate="no">{{ sn.name }}</h3>
                            <p class="text-sm text-muted"><span data-session-count>{{ t('admin.singers.sessions.recorded', { recorded: sn.recorded, count: sn.count }) }}</span><template v-if="sn.toReview"> · {{ t('admin.singers.sessions.toReview', { count: sn.toReview }) }}</template></p>
                        </div>
                        <button type="button" class="btn-sm" :class="sn.recorded < sn.count ? 'btn-primary' : 'btn-secondary'" :disabled="!sn.all.length" :data-ask="sn.id" @click="$emit('ask', sn)">{{ t('admin.singers.ask.title') }}</button>
                    </div>
                    <div class="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div class="h-full rounded-full bg-good" :style="{ width: (sn.recorded / Math.max(1, sn.count)) * 100 + '%' }"></div></div>
                    <ul v-if="sessionAsked(sn, singers).length" class="space-y-1 text-sm">
                        <li v-for="x in sessionAsked(sn, singers)" :key="x.singer.id" class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-muted"><span class="text-cream" translate="no">{{ singerName(x.singer) }}</span>: {{ t('admin.singers.sessions.sent', { sent: x.sent, count: x.count }) }}</span>
                            <button v-if="x.left.length" type="button" class="btn-ghost btn-sm" data-take-back @click="$emit('takeBack', { session: sn, singer: x.singer, left: x.left })">{{ t('admin.singers.sessions.takeBack') }}</button>
                        </li>
                    </ul>
                </li>
            </ul>
        </section>`,
};

/** Asking a singer for another part, a course clip, or a whole session of clips. */
const PartSheet = {
    components: { Modal, Field, Notice, Segmented },
    props: { singer: { type: Object, required: true }, templates: { type: Array, required: true }, clips: { type: Array, default: () => [] }, sessions: { type: Array, default: () => [] } },
    emits: ['close', 'saved'],
    data() {
        return { kind: 'part', templateId: this.templates[0]?.id ?? '', partKey: this.templates[0]?.parts[0]?.key ?? '', transpose: 0, clipId: '', session: null, minutes: 30, busy: false, errors: null };
    },
    setup: () => ({ templatePartName, formatNumber }),
    template: `
        <Modal :title="t('admin.singers.addPartTitle', { name: singerName })" :dismissable="!busy" @close="$emit('close')">
            <form class="space-y-5" data-add-part @submit.prevent="save">
                <div class="space-y-1.5">
                    <p id="add-kind" class="label">{{ t('admin.clips.what') }}</p>
                    <Segmented v-model="kind" :options="kinds" labelledby="add-kind" full />
                </div>
                <template v-if="kind === 'part'">
                    <Field :label="t('admin.singers.song')" :error="errors?.templateId" required v-slot="f">
                        <select :id="f.id" v-model="templateId" class="input" @change="partKey = parts[0]?.key ?? ''; transpose = 0">
                            <option v-for="tpl in templates" :key="tpl.id" :value="tpl.id" translate="no">{{ tpl.title }}{{ tpl.reviewed ? '' : ' (' + t('admin.singers.draft') + ')' }}</option>
                        </select>
                    </Field>
                    <Field :label="t('admin.singers.part')" :error="errors?.partKey" required v-slot="f">
                        <select :id="f.id" v-model="partKey" class="input"><option v-for="p in parts" :key="p.key" :value="p.key">{{ templatePartName(p) }}</option></select>
                    </Field>
                    <Field :label="t('admin.singers.key')" :help="transpose ? t('admin.singers.keyHelp') : null" :error="errors?.transpose" required v-slot="f">
                        <select :id="f.id" v-model="transpose" class="input" :aria-describedby="f.describedby" data-part-key><option v-for="k in keys" :key="k.value" :value="k.value">{{ k.label }}</option></select>
                    </Field>
                </template>
                <template v-else-if="kind === 'clip'">
                    <Field :label="t('admin.clips.clip')" :help="chosenClip?.say || chosenClip?.sing" :error="errors?.clipId" required v-slot="f">
                        <select :id="f.id" v-model="clipId" class="input" required :aria-describedby="f.describedby" data-clip-choice>
                            <option value="" disabled>{{ open.length ? t('admin.clips.pick') : t('admin.clips.noneOpen') }}</option>
                            <option v-for="c in open" :key="c.id" :value="c.id" translate="no">{{ c.id }}</option>
                        </select>
                    </Field>
                </template>
                <template v-else>
                    <Field :label="t('admin.clips.sessionLabel')" :help="sessionHelp" :error="errors?.clipId" required v-slot="f">
                        <select :id="f.id" v-model="session" class="input" required :aria-describedby="f.describedby" data-session-choice>
                            <option :value="null" disabled>{{ t('admin.clips.pickSession') }}</option>
                            <option v-for="sn in theirSessions" :key="sn.id" translate="no" :value="sn.id" :disabled="!sn.open.length">{{ sn.name }} ({{ t('admin.clips.openCount', { count: sn.open.length }) }})</option>
                        </select>
                    </Field>
                </template>
                <Field v-if="kind !== 'session'" :label="t('admin.singers.minutes')" :help="t('admin.singers.minutesHelp')" :error="errors?.minutes" required v-slot="f">
                    <input :id="f.id" v-model.number="minutes" type="number" min="5" max="600" class="input" required :aria-describedby="f.describedby" />
                </Field>
                <Notice v-if="errors && !Object.keys(errors).length" tone="bad">{{ t('admin.requestFailed') }}</Notice>
                <div class="flex justify-end gap-3">
                    <button type="button" class="btn-secondary" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" class="btn-primary" :disabled="busy || (kind === 'clip' && !clipId) || (kind === 'session' && !session)">{{ busy ? t('common.saving') : kind === 'session' ? t('admin.clips.addSession') : t('admin.singers.addPart') }}</button>
                </div>
            </form>
        </Modal>`,
    computed: {
        parts() {
            return this.templates.find((tpl) => tpl.id === this.templateId)?.parts ?? [];
        },
        keys() {
            return keyChoices(this.templates.find((tpl) => tpl.id === this.templateId)?.key);
        },
        singerName: (vm) => singerName(vm.singer),
        kinds: () => jobKinds(),
        /** The clips that can be asked for, not already this singer's: the ones nobody has first. */
        open() {
            const theirs = new Set(this.singer.assignments.map((a) => a.clipId).filter(Boolean));
            return this.clips.filter((c) => !c.retired && !theirs.has(c.id)).sort((a, b) => (a.state === 'needs' ? 0 : 1) - (b.state === 'needs' ? 0 : 1));
        },
        chosenClip() {
            return this.clips.find((c) => c.id === this.clipId) ?? null;
        },
        /** Each session, with the clips this singer can be asked for (the ones nobody has; all of them once none is open). */
        theirSessions() {
            const can = new Set(this.open.map((c) => c.id));
            return this.sessions.map((sn) => ({ ...sn, open: (sn.open.length ? sn.open : sn.all).filter((id) => can.has(id)) }));
        },
        sessionHelp() {
            const sn = this.theirSessions.find((x) => x.id === this.session);
            return sn ? t('admin.clips.sessionHelp', { count: sn.open.length, minutes: formatNumber(sn.minutes), list: sn.open.join(', ') }) : t('admin.clips.sessionWhy');
        },
    },
    watch: {
        kind(kind) {
            this.errors = null;
            this.minutes = kind === 'clip' ? 10 : 30;
        },
    },
    methods: {
        async save() {
            this.busy = true;
            this.errors = null;
            try {
                if (this.kind === 'session') {
                    const sn = this.theirSessions.find((x) => x.id === this.session);
                    const each = minutesEach(sn.minutes, sn.open.length);
                    const added = await askForClips(this.singer.id, sn.open.map((clipId) => ({ clipId, minutes: each })));
                    if (!added.length) this.errors = { clipId: [t('admin.clips.noneAdded')] };
                    else this.$emit('saved', null);
                    return;
                }
                const ask = this.kind === 'clip' ? { clipId: this.clipId } : { templateId: this.templateId, partKey: this.partKey, transpose: this.transpose };
                const { data } = await api.admin.beta.assignments.create(this.singer.id, { ...ask, minutes: Number(this.minutes) || 30 });
                this.$emit('saved', data);
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) refused(error);
            } finally {
                this.busy = false;
            }
        },
    },
};

/**
 * Singers in an order for picking the best: as the server sends them (newest first), best on pitch
 * (unscored last), or most accepted (then most leading their part).
 */
export function orderSingers(singers, order) {
    const list = [...singers];
    if (order === 'pitch') return list.sort((a, b) => (b.stats?.pitchPercent ?? -1) - (a.stats?.pitchPercent ?? -1));
    if (order === 'accepted') return list.sort((a, b) => (b.stats?.accepted ?? 0) - (a.stats?.accepted ?? 0) || (b.stats?.defaults ?? 0) - (a.stats?.defaults ?? 0));
    return list;
}

const SingerCard = {
    components: { StatusChip, Icon },
    props: { singer: { type: Object, required: true }, clips: { type: Object, default: () => ({}) } },
    emits: ['act'],
    setup: () => ({ LINK, assignmentStatus, money, when, templatePartName, assignmentTitle, singerName, formatDate, formatNumber, navigate }),
    computed: {
        /** The AI voice licence (phase 1b): offered when, accepted which version and how credited, or withdrawn. */
        aiLicenceLine() {
            const l = this.singer.aiLicence;
            if (!l) return '';
            if (l.withdrawnAt) return t('admin.singers.ai.withdrawn', { date: when(l.withdrawnAt) });
            if (l.acceptedAt) return t('admin.singers.ai.accepted', { version: l.version, date: when(l.acceptedAt) }) + ' · ' + (l.credited ? t('admin.singers.ai.credited') : t('admin.singers.ai.notCredited'));
            return t('admin.singers.ai.offered', { date: when(l.offeredAt) });
        },
        /** Every take of theirs, whatever its status, in the review queue. */
        takesPath() {
            return `/admin/review?status=&singer=${encodeURIComponent(this.singer.id)}`;
        },
    },
    template: `
        <li class="card p-5">
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                    <h3 class="text-lg font-bold text-cream" translate="no">{{ singerName(singer) }}</h3>
                    <p v-if="singer.email" class="text-sm text-muted" translate="no">{{ singer.email }}</p>
                    <p v-if="singer.note" class="mt-1 text-sm text-muted" translate="no">{{ singer.note }}</p>
                </div>
                <div class="flex flex-wrap gap-2">
                    <StatusChip :tone="LINK[singer.link]?.tone ?? 'muted'" :label="t((LINK[singer.link] ?? LINK.expired).label)" />
                    <StatusChip :tone="singer.consent.current ? 'good' : 'warn'" :label="singer.consent.current ? t('admin.singers.consented') : singer.consent.acceptedAt ? t('admin.singers.consentOld') : t('admin.singers.notConsented')" />
                </div>
            </div>
            <dl class="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <div class="flex gap-2"><dt class="text-muted">{{ t('admin.singers.credit') }}</dt><dd class="text-cream" translate="no">{{ singer.credit.mode === 'anonymous' ? t('admin.singers.anonymous') : singer.credit.name || t('admin.singers.noCredit') }}</dd></div>
                <div class="flex gap-2"><dt class="text-muted">{{ t('admin.singers.lastSeen') }}</dt><dd class="text-cream"><time v-if="singer.lastSeenAt" :datetime="singer.lastSeenAt">{{ when(singer.lastSeenAt) }}</time><template v-else>{{ t('admin.singers.never') }}</template></dd></div>
                <div class="flex gap-2"><dt class="text-muted">{{ t('admin.singers.owed') }}</dt><dd class="text-cream">{{ money(singer.owedCents, singer.currency) }} <span class="text-muted">{{ t('admin.singers.paidSoFar', { amount: money(singer.paidCents, singer.currency) }) }}</span></dd></div>
                <div v-if="singer.expiresAt" class="flex gap-2"><dt class="text-muted">{{ t('admin.singers.expires') }}</dt><dd class="text-cream"><time :datetime="singer.expiresAt">{{ formatDate(singer.expiresAt) }}</time></dd></div>
            </dl>
            <dl v-if="singer.stats" class="mt-4 grid grid-cols-2 gap-3 rounded-tile bg-(--fill) p-3 text-sm sm:grid-cols-5">
                <div><dt class="text-xs text-muted">{{ t('admin.singers.stat.takes') }}</dt><dd class="text-lg font-bold text-cream">{{ formatNumber(singer.stats.takes) }}</dd></div>
                <div><dt class="text-xs text-muted">{{ t('admin.singers.stat.accepted') }}</dt><dd class="text-lg font-bold text-cream">{{ formatNumber(singer.stats.accepted) }}</dd></div>
                <div><dt class="text-xs text-muted">{{ t('admin.singers.stat.retakes') }}</dt><dd class="text-lg font-bold text-cream">{{ formatNumber(singer.stats.retakes) }}</dd></div>
                <div><dt class="text-xs text-muted">{{ t('admin.singers.stat.onApp') }}</dt><dd class="text-lg font-bold text-cream">{{ t('admin.singers.stat.onAppValue', { published: singer.stats.published, defaults: singer.stats.defaults }) }}</dd></div>
                <div><dt class="text-xs text-muted">{{ t('admin.singers.stat.pitch') }}</dt><dd class="text-lg font-bold text-cream">{{ singer.stats.pitchPercent === null ? t('admin.singers.stat.noScore') : t('admin.singers.stat.pitchValue', { percent: singer.stats.pitchPercent }) }}</dd></div>
            </dl>
            <ul class="mt-4 divide-y divide-line rounded-2xl border border-line">
                <li v-for="a in singer.assignments" :key="a.id" class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm">
                    <span class="min-w-0 flex-1 text-cream"><span translate="no">{{ assignmentTitle(a) }}</span> <span class="text-muted">{{ a.chosen ? t('admin.singers.choseIt') : t('admin.singers.aboutMinutes', { minutes: a.minutes }) }}</span><span v-if="a.kind === 'clip' && clips[a.clipId]" class="block text-[0.8125rem] text-muted" data-clip-brief>{{ clips[a.clipId].sing }}</span></span>
                    <StatusChip :tone="assignmentStatus(a).tone" :label="t(assignmentStatus(a).label)" />
                    <button type="button" class="btn-ghost btn-sm" @click="$emit('act', 'message', a)">{{ t('admin.singers.copyMessage') }}</button>
                    <button v-if="a.status === 'to_record'" type="button" class="btn-ghost btn-sm" @click="$emit('act', 'removePart', a)">{{ t('admin.singers.removePart') }}</button>
                </li>
                <li v-if="!singer.assignments.length" class="px-3 py-2.5 text-sm text-muted">{{ t('admin.singers.noParts') }}</li>
            </ul>
            <p v-if="singer.aiLicence" class="mt-3 text-sm text-muted" data-singer-ai-licence>{{ aiLicenceLine }}</p>
            <div v-if="singer.name" class="mt-4 flex flex-wrap gap-2">
                <a v-if="singer.stats?.takes" :href="takesPath" class="btn-secondary btn-sm" @click.prevent="navigate(takesPath)">{{ t('admin.singers.theirTakes') }}</a>
                <button type="button" class="btn-secondary btn-sm" @click="$emit('act', 'addPart')"><Icon name="plus" :size="14" /> {{ t('admin.singers.addPart') }}</button>
                <button type="button" class="btn-secondary btn-sm" @click="$emit('act', 'link')">{{ t('admin.singers.newLink') }}</button>
                <button type="button" class="btn-secondary btn-sm" @click="$emit('act', 'edit')">{{ t('admin.singers.edit') }}</button>
                <button v-if="!singer.aiLicence" type="button" class="btn-secondary btn-sm" data-singer-ai-offer @click="$emit('act', 'offerAi')">{{ t('admin.singers.ai.offer') }}</button>
                <button v-if="singer.owedCents > 0" type="button" class="btn-secondary btn-sm" @click="$emit('act', 'paid')">{{ t('admin.singers.markPaid') }}</button>
                <button v-if="singer.link !== 'revoked'" type="button" class="btn-ghost btn-sm" @click="$emit('act', 'revoke')">{{ t('admin.singers.revoke') }}</button>
                <button type="button" class="btn-ghost btn-sm text-bad" @click="$emit('act', 'forget')">{{ t('admin.singers.forget') }}</button>
            </div>
        </li>`,
};

/**
 * The bar a beta take must meet to be sent (admin.beta.bar.*): the app tells singers whether a take
 * is ready against it, and the server refuses one under it. Shown with the singers, changed in place.
 */
export const BarCard = {
    components: { Field, Icon },
    data: () => ({ bar: null, editing: null, busy: false, errors: null }),
    template: `
        <section v-if="bar" class="card flex flex-wrap items-center justify-between gap-3 p-4" aria-labelledby="bar-heading">
            <div v-if="!editing">
                <h2 id="bar-heading" class="font-bold text-cream">{{ t('admin.singers.bar.title') }}</h2>
                <p class="text-sm text-muted">{{ t('admin.singers.bar.now', { pitch: bar.pitchPercent, timing: bar.timingPercent }) }}</p>
            </div>
            <button v-if="!editing" type="button" class="btn-secondary btn-sm" @click="editing = { ...bar }">{{ t('admin.singers.bar.change') }}</button>
            <form v-else class="flex w-full flex-wrap items-end gap-3" @submit.prevent="save">
                <h2 id="bar-heading" class="w-full font-bold text-cream">{{ t('admin.singers.bar.title') }}</h2>
                <Field :label="t('admin.singers.bar.pitch')" :error="errors?.pitchPercent" v-slot="f">
                    <input :id="f.id" v-model.number="editing.pitchPercent" type="number" min="50" max="100" required class="input w-28" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                </Field>
                <Field :label="t('admin.singers.bar.timing')" :error="errors?.timingPercent" v-slot="f">
                    <input :id="f.id" v-model.number="editing.timingPercent" type="number" min="50" max="100" required class="input w-28" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                </Field>
                <p class="w-full text-sm text-muted">{{ t('admin.singers.bar.help') }}</p>
                <div class="flex gap-2">
                    <button type="button" class="btn-ghost btn-sm" :disabled="busy" @click="editing = null; errors = null">{{ t('common.cancel') }}</button>
                    <button type="submit" class="btn-primary btn-sm" :disabled="busy">{{ busy ? t('common.saving') : t('common.save') }}</button>
                </div>
            </form>
        </section>`,
    async created() {
        try {
            this.bar = (await api.admin.beta.bar.show()).data;
        } catch (error) {
            refused(error);
        }
    },
    methods: {
        async save() {
            this.busy = true;
            this.errors = null;
            try {
                this.bar = (await api.admin.beta.bar.update({ body: { pitchPercent: this.editing.pitchPercent, timingPercent: this.editing.timingPercent } })).data;
                this.editing = null;
                toast(t('admin.singers.bar.saved'));
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) refused(error);
            } finally {
                this.busy = false;
            }
        },
    },
};

export const SingersSection = {
    components: { BarCard, SessionsCard, AskSheet, AskedSheet, SingerCard, SingerForm, PartSheet, LinkSheet, ChangeSheet, EmptyState, LoadFailed, Modal, Field, Notice, Icon },
    props: { me: { type: Object, required: true } },
    data: () => ({ singers: null, failed: false, templates: [], clips: [], rawSessions: [], blanks: 0, sheet: null, link: null, busy: false, errors: null, typed: '', order: 'newest' }),
    setup: () => ({ singerName, money, assignmentTitle }),
    template: `
        <div class="space-y-6">
            <div class="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 class="text-2xl font-bold text-cream">{{ t('admin.nav.singers') }}</h1>
                    <p class="mt-1 max-w-prose text-sm text-muted">{{ t('admin.singers.intro') }}</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <label class="sr-only" for="singers-order">{{ t('admin.singers.order') }}</label>
                    <select v-if="singers?.length > 1" id="singers-order" v-model="order" class="input !w-auto !py-2">
                        <option value="newest">{{ t('admin.singers.orderNewest') }}</option>
                        <option value="pitch">{{ t('admin.singers.orderPitch') }}</option>
                        <option value="accepted">{{ t('admin.singers.orderAccepted') }}</option>
                    </select>
                    <button type="button" class="btn-primary" :disabled="!templates.length" @click="sheet = { kind: 'invite' }"><Icon name="plus" :size="16" /> {{ t('admin.singers.invite') }}</button>
                </div>
            </div>
            <!-- The agreement isn't finished: said by Invite, and again on it, so it isn't sent out by accident. -->
            <Notice v-if="blanks" tone="warn" data-agreement-blanks>{{ t('admin.singers.blanks', { count: blanks }) }}</Notice>
            <SessionsCard v-if="sessions.length" :sessions="sessions" :singers="singers ?? []" @ask="sheet = { kind: 'ask', session: $event }" @take-back="sheet = { kind: 'takeBack', ...$event }" />
            <BarCard v-if="me.role === 'admin'" />
            <LoadFailed v-if="failed" :message="failed" @retry="load" />
            <p v-else-if="!singers" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <EmptyState v-else-if="!singers.length" icon="mic" :title="t('admin.singers.none')" :body="t('admin.singers.noneHint')" />
            <ul v-else class="space-y-4">
                <SingerCard v-for="s in ordered" :key="s.id" :singer="s" :clips="clipsById" @act="(kind, assignment) => act(s, kind, assignment)" />
            </ul>

            <SingerForm v-if="sheet?.kind === 'invite' || sheet?.kind === 'edit'" :singer="sheet.singer" :templates="templates" :clips="askableClips" :sessions="sessions" :ask="sheet.ask ?? null" :blanks="blanks" @close="sheet = null" @saved="saved" />
            <PartSheet v-if="sheet?.kind === 'addPart'" :singer="sheet.singer" :templates="templates" :clips="clips" :sessions="sessions" @close="sheet = null" @saved="partAdded" />
            <AskSheet v-if="sheet?.kind === 'ask'" :session="sheet.session" :singers="singers ?? []" :clips="clips" :sessions="rawSessions" @close="sheet = null" @asked="asked" @invite="sheet = { kind: 'invite', ask: $event }" />
            <AskedSheet v-if="sheet?.kind === 'asked'" :singer="sheet.singer" :session="sheet.session" @close="sheet = null" @link="sheet = { kind: 'link', singer: sheet.singer }" />
            <ChangeSheet v-if="sheet?.kind === 'takeBack'" :needs-sudo="false" :title="t('admin.singers.sessions.takeBackTitle', { name: singerName(sheet.singer) })" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="takeBack">
                <p class="text-cream">{{ t('admin.singers.sessions.takeBackBody', { count: sheet.left.length, session: sheet.session.name }) }}</p>
            </ChangeSheet>
            <LinkSheet v-if="link" :link="link.url" :name="link.name" @close="link = null" />
            <ChangeSheet v-if="sheet?.kind === 'link'" :needs-sudo="false" :title="t('admin.singers.newLinkTitle', { name: singerName(sheet.singer) })" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="newLink">
                <p class="text-cream">{{ t('admin.singers.newLinkBody') }}</p>
            </ChangeSheet>
            <ChangeSheet v-if="sheet?.kind === 'revoke'" :needs-sudo="false" :title="t('admin.singers.revokeTitle', { name: singerName(sheet.singer) })" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="revoke">
                <p class="text-cream">{{ t('admin.singers.revokeBody') }}</p>
            </ChangeSheet>
            <ChangeSheet v-if="sheet?.kind === 'offerAi'" :needs-sudo="false" :title="t('admin.singers.ai.offerTitle', { name: singerName(sheet.singer) })" :confirm-label="t('admin.singers.ai.offerConfirm')" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="offerAi">
                <p class="text-cream" data-singer-ai-offer-body>{{ t('admin.singers.ai.offerBody') }}</p>
            </ChangeSheet>
            <ChangeSheet v-if="sheet?.kind === 'paid'" :title="t('admin.singers.paidTitle', { amount: money(sheet.singer.owedCents, sheet.singer.currency), name: singerName(sheet.singer) })" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="paid">
                <p class="text-cream">{{ t('admin.singers.paidBody') }}</p>
            </ChangeSheet>
            <ChangeSheet v-if="sheet?.kind === 'removePart'" :needs-sudo="false" :title="t('admin.singers.removePartTitle')" :me="me" :busy="busy" :errors="errors" :reasoned="false" @close="sheet = null" @confirm="removePart">
                <p class="text-cream" translate="no">{{ assignmentTitle(sheet.assignment) }}</p>
            </ChangeSheet>
            <Modal v-if="sheet?.kind === 'forget'" :title="t('admin.singers.forgetTitle', { name: singerName(sheet.singer) })" :dismissable="!busy" @close="sheet = null">
                <form class="space-y-4" @submit.prevent="forget">
                    <p class="text-cream">{{ t('admin.singers.forgetBody') }}</p>
                    <Notice tone="bad">{{ t('admin.singers.forgetCannotUndo') }}</Notice>
                    <Field :label="t('admin.singers.forgetType', { name: sheet.singer.name })" required v-slot="f">
                        <input :id="f.id" v-model="typed" class="input" autocomplete="off" required :aria-describedby="f.describedby" />
                    </Field>
                    <Notice v-if="!sudo" tone="info">{{ t('admin.sudoFirst') }}</Notice>
                    <div class="flex justify-end gap-3">
                        <button type="button" class="btn-secondary" :disabled="busy" @click="sheet = null">{{ t('common.cancel') }}</button>
                        <button type="submit" class="btn-danger" :disabled="busy || typed.trim() !== sheet.singer.name.trim()">{{ busy ? t('common.saving') : t('admin.singers.forget') }}</button>
                    </div>
                </form>
            </Modal>
        </div>`,
    computed: {
        ordered() {
            return orderSingers(this.singers ?? [], this.order);
        },
        sudo() {
            return !!this.me.sudoUntil && new Date(this.me.sudoUntil) > new Date();
        },
        sessions() {
            return this.rawSessions.map((sn) => sessionState(sn, this.clips));
        },
        askableClips() {
            return this.clips.filter((c) => !c.retired);
        },
        clipsById() {
            return Object.fromEntries(this.clips.map((c) => [c.id, c]));
        },
    },
    created() {
        this.load();
        // Every song, drafts included: a singer can be lined up before the musician's check.
        listTemplates({ drafts: true }).then(
            (list) => (this.templates = list),
            (error) => console.error('Templates failed to load', error),
        );
        this.loadClips();
    },
    methods: {
        load() {
            return loadInto(this, 'singers', () => api.admin.beta.singers.list());
        },
        /** The course clips, for Add part and for naming a clip on a singer's list. */
        async loadClips() {
            try {
                const answer = await api.admin.beta.clips.list();
                this.clips = answer.data;
                this.rawSessions = answer.sessions ?? [];
                this.blanks = answer.agreementBlanks ?? 0;
            } catch (error) {
                console.warn('The clips failed to load', error); // songs can still be added
            }
        },
        /** Puts the server's copy of a singer in the list. */
        replace(singer) {
            const i = this.singers.findIndex((s) => s.id === singer.id);
            if (i >= 0) this.singers.splice(i, 1, singer);
            else this.singers.unshift(singer);
        },
        act(singer, kind, assignment = null) {
            this.errors = null;
            this.typed = '';
            if (kind === 'message') {
                const first = (singer.credit.name || singer.name).split(' ')[0];
                const words = assignment.kind === 'clip'
                    ? t(CLIP_MESSAGE[assignment.status], { name: first, clip: this.clipsById[assignment.clipId]?.sing ?? assignment.clipId })
                    : t(assignment.status === 'accepted' && assignment.transpose ? tk('admin.statusMessage.kept') : STATUS_MESSAGE[assignment.status], { name: first, part: templatePartName({ key: assignment.partKey }), song: assignment.transpose ? t('admin.singers.songInKey', { song: assignment.templateTitle, key: keyLabel(assignment.key) }) : assignment.templateTitle });
                copyText(words, t('admin.singers.messageCopied'));
                return;
            }
            this.sheet = { kind, singer, assignment };
        },
        saved({ data, link }) {
            this.replace(data);
            this.sheet = null;
            this.loadClips(); // a first job may be clips
            if (link) this.link = { url: link, name: singerName(data) };
            else toast(t('admin.saved'));
        },
        /** A session asked of someone here: what to send them, and the lists as they are now. */
        async asked({ singer, session }) {
            this.sheet = { kind: 'asked', singer, session };
            this.loadClips();
            await this.load();
        },
        /** Taken back: what they haven't sent comes off their list, for someone else. */
        async takeBack() {
            const { left } = this.sheet;
            const done = await this.change(async () => {
                for (const a of left) await api.admin.beta.assignments.delete(a.id);
                return true;
            });
            if (done) {
                this.sheet = null;
                toast(t('admin.singers.sessions.takenBack'));
            }
            this.load();
            this.loadClips();
        },
        partAdded() {
            this.sheet = null;
            toast(t('admin.singers.partAdded'));
            this.load();
            this.loadClips();
        },
        /** Runs a change from a sheet, keeping it open (with the refusal) if it fails. */
        async change(request) {
            this.busy = true;
            this.errors = null;
            try {
                return await request();
            } catch (error) {
                this.errors = errorsFrom(error);
                if (!this.errors) {
                    if (error instanceof ApiError && error.code === 'has_submissions') {
                        toast(t('admin.singers.hasSubmissions'), { tone: 'error', seconds: 10 });
                        this.sheet = null;
                    } else {
                        refused(error);
                    }
                }
                return null;
            } finally {
                this.busy = false;
            }
        },
        async newLink() {
            const answer = await this.change(() => api.admin.beta.singers.link(this.sheet.singer.id, { expiresAt: stillAhead(this.sheet.singer.expiresAt) }));
            if (answer) this.saved(answer);
        },
        async revoke() {
            const answer = await this.change(() => api.admin.beta.singers.revoke(this.sheet.singer.id));
            if (answer) this.saved(answer);
        },
        async offerAi() {
            const answer = await this.change(() => api.admin.beta.singers.offerAiLicence(this.sheet.singer.id));
            if (answer) this.saved(answer);
        },
        async paid() {
            const answer = await this.change(() => api.admin.beta.singers.paid(this.sheet.singer.id));
            if (answer) this.saved(answer);
        },
        async forget() {
            const answer = await this.change(() => api.admin.beta.singers.forget(this.sheet.singer.id));
            if (answer) {
                this.replace(answer.data);
                this.sheet = null;
                toast(t('admin.singers.forgetDone'));
            }
        },
        async removePart() {
            const ok = await this.change(() => api.admin.beta.assignments.delete(this.sheet.assignment.id).then(() => true));
            if (ok) {
                this.sheet = null;
                toast(t('admin.singers.partRemoved'));
                this.load();
            }
        },
    },
};
