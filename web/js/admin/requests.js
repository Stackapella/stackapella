// Admin > Inbox > Requests (docs/more-features-plan.md section 8, N7; contract admin.requests.*): the songs people ask for,
// as support messages are (Hillel, 2026-12-08): those nobody has dealt with first, oldest first, each with its next step in
// reach (Ready with the song it became, which tells everyone who asked or voted; Planned; Not this one), then the rest. A
// held one (words the filter held, or two people's reports) is approved or hidden. More has the other statuses, Merge (its
// votes move, one each) and Hide. Never who asked.

import { ApiError, api } from '../api.js';
import { formatNumber, t, tk } from '../i18n.js';
import { EmptyState, StatusChip } from '../components/form.js';
import { toast } from '../components/ui.js';
import { listTemplates } from '../templates.js';
import { LoadFailed, loadInto, refused, when } from './common.js';

const STATUS = {
    requested: tk('requests.status.requested'),
    checking: tk('requests.status.checking'),
    arranging: tk('requests.status.arranging'),
    ready: tk('requests.status.ready'),
    cant: tk('requests.status.cant'),
};
const TONE = { requested: 'warn', checking: 'info', arranging: 'info', ready: 'good', cant: 'muted' };

/** Nobody has dealt with it: no status set or held, not hidden, not merged (the server's count, admin.overview's `requests`). */
export const isWaiting = (r) => (r.status === 'requested' || r.held) && !r.hidden && !r.mergedInto;

/** The words two titles share, whatever their case or punctuation. */
const key = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export const RequestsSection = {
    components: { EmptyState, LoadFailed, StatusChip },
    props: { me: { type: Object, required: true } },
    emits: ['changed'], // the nav's count
    data: () => ({ requests: null, cursor: null, failed: false, loadingMore: false, busy: null, songs: [], readying: null, song: '', email: true, preview: null, merge: {} }),
    setup: () => ({ STATUS, TONE, formatNumber, isWaiting, when }),
    template: `
        <section class="space-y-6" aria-labelledby="requests-h" data-admin-requests>
            <div>
                <h1 id="requests-h" class="t-title text-cream">{{ t('admin.requests.title') }}</h1>
                <p class="mt-1 max-w-prose text-sm text-muted">{{ t('admin.requests.intro') }}</p>
            </div>
            <LoadFailed v-if="failed" :message="failed" @retry="load" />
            <p v-else-if="!requests" class="text-muted" role="status">{{ t('admin.loading') }}</p>
            <EmptyState v-else-if="!requests.length" icon="list" :title="t('admin.requests.none')" />
            <template v-else>
                <section v-for="g in groups" :key="g.key" class="space-y-3" :aria-labelledby="'requests-' + g.key" :data-requests-group="g.key">
                    <h2 :id="'requests-' + g.key" class="text-lg font-bold text-cream">{{ g.title }}</h2>
                    <p v-if="!g.items.length" class="text-muted" data-requests-clear>{{ t('admin.requests.clear') }}</p>
                    <ul v-else class="space-y-3">
                        <li v-for="r in g.items" :key="r.id" class="card space-y-4 p-5" :data-admin-request="r.id">
                            <div class="flex flex-wrap items-start justify-between gap-3">
                                <div class="min-w-0 space-y-1">
                                    <p class="text-lg font-bold text-cream" translate="no">{{ r.title }}<span v-if="r.writer" class="text-base font-normal text-muted"> · {{ r.writer }}</span></p>
                                    <p v-if="r.why" class="text-cream" translate="no">{{ r.why }}</p>
                                    <p class="text-sm text-muted" data-request-line>{{ t('admin.requests.line', { votes: formatNumber(r.votes), count: r.votes, when: when(r.createdAt) }) }}</p>
                                    <p v-if="r.template" class="text-sm text-muted">{{ t('admin.requests.became') }} <a :href="'/t/' + r.template.id" class="link" translate="no">{{ r.template.title }}</a></p>
                                </div>
                                <span class="flex flex-wrap gap-2">
                                    <StatusChip v-if="!isWaiting(r) && !r.hidden" :tone="TONE[r.status]" :label="t(STATUS[r.status])" />
                                    <StatusChip v-if="r.held" tone="warn" :label="t('admin.requests.held')" data-request-held />
                                    <StatusChip v-if="r.mergedInto" tone="muted" :label="t('admin.requests.merged')" />
                                    <StatusChip v-else-if="r.hidden" tone="muted" :label="t('admin.requests.hidden')" />
                                    <StatusChip v-if="r.reports" tone="bad" :label="t('admin.requests.reports', { count: r.reports })" />
                                </span>
                            </div>
                            <!-- The next step. -->
                            <div v-if="g.key === 'waiting' && readying !== r.id" class="flex flex-wrap gap-2">
                                <template v-if="r.held">
                                    <button type="button" class="btn-primary" :disabled="busy === r.id" data-request-approve @click="change(r, { approve: true })">{{ t('admin.requests.approve') }}</button>
                                    <button type="button" class="btn-secondary" :disabled="busy === r.id" @click="change(r, { hidden: true })">{{ t('admin.requests.hide') }}</button>
                                </template>
                                <template v-else>
                                    <button type="button" class="btn-primary" :disabled="busy === r.id" data-request-ready @click="openReady(r)">{{ t('admin.requests.ready') }}</button>
                                    <button type="button" class="btn-secondary" :disabled="busy === r.id" data-request-planned @click="change(r, { status: 'arranging' })">{{ t('admin.requests.planned') }}</button>
                                    <button type="button" class="btn-secondary" :disabled="busy === r.id" data-request-cant @click="change(r, { status: 'cant' })">{{ t('admin.requests.notThis') }}</button>
                                </template>
                            </div>
                            <form v-if="readying === r.id" class="space-y-3 rounded-xl border border-line p-4" data-request-ready-form @submit.prevent="markReady(r)">
                                <label class="block space-y-1.5"><span class="label">{{ t('admin.requests.readyAs') }}</span>
                                    <select v-model="song" class="input w-full sm:max-w-md" required data-request-song>
                                        <option value="" disabled>{{ t('admin.requests.readyPick') }}</option>
                                        <option v-for="s in songs" :key="s.id" :value="s.id" translate="no">{{ s.title }}</option>
                                    </select>
                                </label>
                                <p class="help">{{ t('admin.requests.readyTells', { count: r.votes }) }}</p>
                                <!-- The email to whoever asked (Hillel, 2026-12-08): sent only if it's ticked, once a request. -->
                                <div v-if="r.email === 'can'" class="space-y-2" data-request-email>
                                    <label class="check-row"><input v-model="email" type="checkbox" class="checkbox" data-request-email-tick /> <span>{{ t('admin.requests.email') }}</span></label>
                                    <div v-if="email && preview" class="rounded-xl bg-raised p-4 text-sm" :lang="preview.language" translate="no" data-request-preview>
                                        <p class="font-semibold text-cream">{{ preview.subject }}</p>
                                        <p class="mt-2 whitespace-pre-line break-words text-cream">{{ preview.text }}</p>
                                    </div>
                                </div>
                                <p v-else class="help" data-request-no-email>{{ r.email === 'sent' ? t('admin.requests.emailSent') : t('admin.requests.emailNo') }}</p>
                                <div class="flex flex-wrap gap-2">
                                    <button type="submit" class="btn-primary" :disabled="busy === r.id || !song">{{ r.email === 'can' && email ? t('admin.requests.readySend') : t('admin.requests.readyDo') }}</button>
                                    <button type="button" class="btn-ghost" @click="readying = null">{{ t('common.cancel') }}</button>
                                </div>
                            </form>
                            <details v-if="!r.mergedInto" class="text-sm">
                                <summary class="tap-44 inline-flex cursor-pointer items-center text-muted hover:text-cream">{{ t('admin.requests.more') }}</summary>
                                <div class="mt-3 flex flex-wrap items-end gap-3">
                                    <label class="block space-y-1.5"><span class="label">{{ t('admin.requests.status') }}</span>
                                        <select class="input !w-auto" :value="r.status" :disabled="busy === r.id" :data-request-status-select="r.id" @change="pickStatus(r, $event)">
                                            <option v-for="(label, s) in STATUS" :key="s" :value="s">{{ t(label) }}</option>
                                        </select>
                                    </label>
                                    <form v-if="others(r).length" class="flex flex-wrap items-end gap-2" @submit.prevent="mergeInto(r)">
                                        <label class="block space-y-1.5"><span class="label">{{ t('admin.requests.mergeInto') }}</span>
                                            <select v-model="merge[r.id]" class="input !w-auto max-w-full">
                                                <option :value="undefined" disabled>{{ t('admin.requests.mergePick') }}</option>
                                                <option v-for="o in others(r)" :key="o.id" :value="o.id" translate="no">{{ o.title }}</option>
                                            </select>
                                        </label>
                                        <button type="submit" class="btn-secondary" :disabled="busy === r.id || !merge[r.id]">{{ t('admin.requests.merge') }}</button>
                                    </form>
                                    <button type="button" class="btn-ghost" :class="r.hidden ? '' : 'text-bad'" :disabled="busy === r.id" data-request-hide @click="change(r, { hidden: !r.hidden })">{{ r.hidden ? t('admin.requests.show') : t('admin.requests.hide') }}</button>
                                </div>
                            </details>
                        </li>
                    </ul>
                </section>
            </template>
            <button v-if="cursor && !failed" type="button" class="btn-secondary" :disabled="loadingMore" @click="load(true)">{{ loadingMore ? t('admin.loading') : t('admin.loadMore') }}</button>
        </section>`,
    computed: {
        /** Waiting for Hillel, the longest-waiting first; then the rest, as the server orders them (by votes). */
        groups() {
            const waiting = this.requests.filter(isWaiting).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
            const rest = this.requests.filter((r) => !isWaiting(r));
            return [
                { key: 'waiting', title: t('admin.requests.waiting', { count: formatNumber(waiting.length) }), items: waiting },
                ...(rest.length ? [{ key: 'rest', title: t('admin.requests.rest'), items: rest }] : []),
            ];
        },
    },
    watch: {
        song: 'look',
    },
    created() {
        this.load();
        listTemplates({ drafts: true }).then((songs) => (this.songs = songs.map((s) => ({ id: s.id, title: s.title })).sort((a, b) => a.title.localeCompare(b.title))), (error) => console.warn('The songs did not load', error));
    },
    methods: {
        load(more = false) {
            return loadInto(this, 'requests', () => api.admin.requests.list({ cursor: more ? this.cursor : undefined }), { more });
        },
        others(r) {
            return this.requests.filter((x) => x.id !== r.id && !x.mergedInto);
        },
        async change(r, fields, done = t('admin.saved')) {
            this.busy = r.id;
            try {
                const saved = (await api.admin.requests.update(r.id, fields)).data;
                this.requests = this.requests.map((x) => (x.id === r.id ? saved : x));
                toast(done);
                this.$emit('changed');
                return true;
            } catch (error) {
                if (error instanceof ApiError && error.code === 'validation_failed') toast(Object.values(error.errors ?? {}).flat().join(' ') || t('admin.requestFailed'), { tone: 'error' });
                else refused(error);
                return false;
            } finally {
                this.busy = null;
            }
        },
        /** Ready needs its song, so it opens that; any other is set at once. */
        pickStatus(r, event) {
            const status = event.target.value;
            if (status !== 'ready') return this.change(r, { status });
            event.target.value = r.status;
            this.openReady(r);
        },
        /** The song it became: the one with its title, when there is one. */
        openReady(r) {
            this.readying = r.id;
            this.email = true;
            this.preview = null;
            this.song = r.template?.id ?? this.songs.find((s) => key(s.title) === key(r.title))?.id ?? '';
            this.look();
        },
        /** The email as it would be sent, for the song chosen. */
        async look() {
            const [id, song] = [this.readying, this.song];
            this.preview = null;
            if (!id || !song || this.requests.find((r) => r.id === id)?.email !== 'can') return;
            try {
                const { data } = await api.admin.requests.email(id, song);
                if (id === this.readying && song === this.song) this.preview = data;
            } catch (error) {
                console.warn('The email could not be shown', error);
            }
        },
        /** Everyone who asked or voted is told, once; and whoever asked by email, if it's ticked. */
        async markReady(r) {
            const email = r.email === 'can' && this.email;
            if (await this.change(r, { status: 'ready', templateId: this.song, ...(email ? { email } : {}) }, email ? t('admin.requests.readySent') : t('admin.requests.readyDone'))) this.readying = null;
        },
        async mergeInto(r) {
            if (await this.change(r, { mergeInto: this.merge[r.id] }, t('admin.requests.merged'))) await this.load();
        },
    },
};
