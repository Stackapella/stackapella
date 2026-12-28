// A challenge link (contract: boards.challenges.*; docs/leaderboards-plan.md), at /challenge/<token>:
// who set it and their score for one part of a song ("someone", to a guest or anyone under 18), and
// Sing it, which starts that song on that part. Signed in, it's accepted first, which connects two
// adults on each other's friends' boards (the server never connects anyone under 18).

import { LoadingBlock } from '../components/screen-loading.js';
import { call } from '../api.js';
import { formatNumber, t } from '../i18n.js';
import { goBack, navigate } from '../router.js';
import { account, loadAccount } from '../stores/account.js';
import { startFromTemplate } from '../stores/projects.js';
import { loadTemplate, templatePartName } from '../templates.js';
import { count } from '../usage.js';

export const ChallengeView = {
    components: { LoadingBlock },
    props: { token: { type: String, required: true } },
    data: () => ({ challenge: null, template: null, failed: null, lost: false, busy: false }),
    setup: () => ({ formatNumber }),
    template: `
        <main class="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-4 py-10" data-challenge>
            <LoadingBlock v-if="lost" failed @retry="load" />
            <p v-else-if="failed" class="alert-inline text-[15px]" style="--alert-c: var(--color-bad)" role="alert"><span>{{ failed }}</span></p>
            <p v-else-if="!challenge || !template" class="text-muted" role="status">{{ t('boards.loading') }}</p>
            <template v-else>
                <p class="eyebrow-step" style="--step-c: var(--color-accent)">{{ hasScore ? t('boards.challenge.eyebrow') : t('boards.challenge.eyebrowSerious') }}</p>
                <h1 class="text-3xl font-bold tracking-tight text-cream">{{ heading }}</h1>
                <dl class="card grid gap-4 p-5 sm:grid-cols-2" data-challenge-card>
                    <div><dt class="t-section">{{ t('game.versus.song') }}</dt><dd class="mt-1 text-xl font-bold text-cream" translate="no">{{ template.title }}</dd><dd class="mt-2"><span class="chip" translate="no">{{ partName }}</span></dd></div>
                    <div v-if="hasScore"><dt class="t-section">{{ t('game.versus.toBeat') }}</dt><dd class="mt-1 text-3xl font-bold tabular-nums text-cream" data-to-beat>{{ formatNumber(challenge.score) }}</dd></div>
                </dl>
                <p v-if="hasScore" class="text-muted">{{ t('boards.challenge.how') }}</p>
                <div class="flex flex-wrap items-center gap-4">
                    <button type="button" class="btn-primary btn-lg" :disabled="busy" data-challenge-accept @click="sing">{{ t('boards.challenge.sing', { part: partName }) }}</button>
                    <a href="/" class="link-quiet tap-44" data-challenge-later @click.prevent="later">{{ t('game.versus.notNow') }}</a>
                </div>
            </template>
        </main>`,
    computed: {
        part() {
            return this.template?.parts.find((p) => p.key === this.challenge?.partKey) ?? null;
        },
        partName() {
            return this.part ? templatePartName(this.part) : '';
        },
        /** A score still stands to be beaten: taken off since, the link is a song sent to you. */
        hasScore() {
            return this.challenge?.score != null;
        },
        heading() {
            const values = { score: this.challenge.score, part: this.partName, song: this.template.title };
            if (!this.hasScore) return this.challenge.by ? t('boards.challenge.sentFrom', { ...values, name: this.challenge.by }) : t('boards.challenge.sentFromSomeone', values);
            return this.challenge.by ? t('boards.challenge.from', { ...values, name: this.challenge.by }) : t('boards.challenge.fromSomeone', values);
        },
    },
    created() {
        this.load();
    },
    methods: {
        async load() {
            this.lost = false;
            try {
                // Signed in or not, the challenge shows: both asked at once.
                this.challenge = (await Promise.all([call('boards.challenges.show', { params: { token: this.token } }), loadAccount()]))[0].data;
                this.template = await loadTemplate(this.challenge.templateId);
                if (!this.part) throw new Error('no such part');
            } catch (error) {
                console.warn('The challenge did not open', error);
                if (error?.code === 'not_found') this.failed = t('boards.challenge.gone');
                else this.lost = true; // it didn't load: "couldn't be made" is for the one who makes it
            }
        },
        /** Not now: back where the link was opened from (Home when opened cold), never the intro again. */
        later() {
            goBack('/');
        },
        /** Accepted (signed in), then the song starts on that part. */
        async sing() {
            this.busy = true;
            try {
                if (account.me) {
                    call('boards.challenges.accept', { params: { token: this.token } }).catch((error) => console.warn('The challenge was not accepted', error));
                    count('challenge_accepted');
                }
                const project = await startFromTemplate(this.template, { focusKey: this.challenge.partKey });
                navigate(`/p/${project.id}/sing`);
            } catch (error) {
                console.warn('The challenge could not start the song', error);
                this.failed = t('boards.challenge.failed');
                this.busy = false;
            }
        },
    },
};
