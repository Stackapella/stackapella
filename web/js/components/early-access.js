// Try new features early (docs/plus-value-plan.md, feature 11): Settings' row for Plus, and the mark a feature in early
// access wears. A feature is in it while its switch is at `plus` (auth.config `earlyAccess`, by the switch's name) and
// this app knows it (EARLY_FEATURES), so the row never offers what isn't there: with none, only someone who has it on
// sees the row, to turn it off. A free singer who switches it on gets the Plus sheet; nobody is asked before that.
//
// To open a feature early: `early` in server/config/flags.php, its name here (`flag: tk('earlyAccess.feature.<flag>')`), and
// <EarlyMark /> at the top of its screen. A learning feature opens to everyone when it's ready.

import { defineAsyncComponent } from 'vue';
import { ApiError, api } from '../api.js';
import { t, tk } from '../i18n.js';
import { account, selfHosted } from '../stores/account.js';
import { isPlus } from '../stores/plan.js';
import { ContactLink } from './contact-link.js';
import { Switch } from './controls.js';
import { Notice } from './form.js';
import { toast } from './ui.js';

const PlusMoment = defineAsyncComponent(() => import('./plus-moment.js').then((m) => m.PlusMoment));

/** The features this app can show early, by their switch's name, each with the words Settings calls it by. None yet. */
export const EARLY_FEATURES = {};

/** The features in early access now that this app knows. */
export const earlyFeatures = (names = account.config?.earlyAccess) => (names ?? []).filter((name) => name in EARLY_FEATURES);

/** Whether Settings shows the row: there's a feature to try, or it's on already (to turn it off). Never self-hosted. */
export const earlyOffered = () => !!account.me && !selfHosted() && (earlyFeatures().length > 0 || (isPlus() && account.me.earlyAccess === true));

/** On a feature's own screen while it's in early access: what it is, and the way to tell us what they think. */
export const EarlyMark = {
    components: { ContactLink },
    setup: () => ({ WORDS: tk('earlyAccess.tell') }),
    template: `
        <p class="flex flex-wrap items-center gap-x-3 text-sm text-muted" data-early-mark>
            <span class="chip-tag">{{ t('earlyAccess.mark') }}</span>
            <ContactLink :moment="null" topic="idea" :label="WORDS" />
        </p>`,
};

export const EarlyAccessRow = {
    components: { EarlyMark, Notice, PlusMoment, Switch },
    data: () => ({ busy: false, asking: false, failed: false }),
    setup: () => ({ EARLY_FEATURES, earlyFeatures }),
    template: `
        <div class="space-y-3 border-t border-line pt-5" data-early-access>
            <Switch :on="on" :label="t('earlyAccess.title')" :hint="earlyFeatures().length ? t('earlyAccess.hint') : t('earlyAccess.none')" :disabled="busy" @change="set" />
            <ul v-if="on && earlyFeatures().length" class="space-y-1" :aria-label="t('earlyAccess.now')" data-early-features>
                <li v-for="name in earlyFeatures()" :key="name" class="flex flex-wrap items-center justify-between gap-x-4">
                    <span class="font-semibold text-cream">{{ t(EARLY_FEATURES[name]) }}</span><EarlyMark />
                </li>
            </ul>
            <Notice v-if="failed" tone="bad">{{ t('settings.failed') }}</Notice>
            <PlusMoment v-if="asking" :title="t('earlyAccess.title')" :text="t('earlyAccess.plus')" from="early_access" next="/settings#plan" price @close="asking = false" />
        </div>`,
    computed: {
        on: () => isPlus() && account.me?.earlyAccess === true,
    },
    methods: {
        /** Saved at once. On needs Plus: the sheet, here or when the server says so (a Plus that ended while this was open). */
        async set(on) {
            this.failed = false;
            if (on && !isPlus()) {
                this.asking = true;
                return;
            }
            this.busy = true;
            try {
                account.me = (await api.account.update({ earlyAccess: on })).data;
                toast(t('settings.saved'));
                // Which features are on is auth.config's answer for this account: read again, so they come (or go) now.
                await api.auth.config().then(({ data }) => (account.config = data), (error) => console.warn('The new features show after a reload', error));
            } catch (error) {
                if (error instanceof ApiError && error.code === 'plus_required') this.asking = true;
                else {
                    console.warn('Trying new features early was not saved', error);
                    this.failed = true;
                }
            } finally {
                this.busy = false;
            }
        },
    },
};
