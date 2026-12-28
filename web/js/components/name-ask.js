// What should we call you? (Hillel, 2026-12-02: "Ask once, optional"): an account with no name (signed in by an email
// link, the name ask never answered) gets one quiet line on Home with a name field, Save and Not now. Asked once on the
// account (account.update `nameAsked: true`, on Save and on Not now alike), so no device asks again; never blocking:
// it's a line among Home's, never a sheet, and singing goes on around it. The name then shows where names show (a
// choir group's members, the boards).

import { homeCardSlot } from '../home-card-slot.js';
import { api, ApiError } from '../api.js';
import { t } from '../i18n.js';
import { account } from '../stores/account.js';

const MOST = 80; // account.update's name, 1 to 80

/** Whether this account is asked: signed in, no name, and never asked before. */
export const nameAskDue = (me) => !!me && !String(me.name ?? '').trim() && me.nameAsked !== true;

export const NameAsk = {
    mixins: [homeCardSlot], // one card a visit on Home (js/home-card-slot.js)
    data: () => ({ name: '', saving: false, error: '', gone: false }),
    template: `
        <form v-if="cardShown" class="mt-4 flex max-w-md flex-col gap-2 rounded-2xl border border-edge bg-panel p-4" data-name-ask @submit.prevent="save">
            <label for="name-ask-input" class="font-semibold text-cream">{{ t('home.nameAsk.title') }}</label>
            <p class="text-sm text-muted">{{ t('home.nameAsk.hint') }}</p>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <input id="name-ask-input" v-model="name" type="text" class="input min-w-0 flex-1" autocomplete="name" :maxlength="MOST" :aria-invalid="error ? 'true' : null" :aria-describedby="error ? 'name-ask-error' : null" data-name-ask-input />
                <button type="submit" class="btn-secondary" :disabled="saving || !name.trim()" data-name-ask-save>{{ t('home.nameAsk.save') }}</button>
                <button type="button" class="link-quiet tap-44 text-sm" :disabled="saving" data-name-ask-skip @click="skip">{{ t('home.nameAsk.notNow') }}</button>
            </div>
            <p v-if="error" id="name-ask-error" class="text-sm text-bad" role="alert">{{ error }}</p>
        </form>`,
    setup: () => ({ MOST }),
    computed: {
        shown() {
            return !this.gone && nameAskDue(account.me);
        },
    },
    methods: {
        /** Their name, kept on the account; asked for good either way. */
        async save() {
            const name = this.name.trim();
            if (!name || this.saving) return;
            this.saving = true;
            this.error = '';
            try {
                const answer = await api.account.update({ name, nameAsked: true });
                account.me = answer?.data && 'methods' in answer.data ? answer.data : { ...account.me, name, nameAsked: true };
                this.gone = true;
            } catch (error) {
                this.error = error instanceof ApiError && error.code === 'validation_failed' ? (error.errors?.name?.[0] ?? t('home.nameAsk.failed')) : t('home.nameAsk.failed');
            } finally {
                this.saving = false;
            }
        },
        /** Not now: never asked again on this account (a name can still be set in Settings). */
        skip() {
            this.gone = true;
            if (account.me) account.me = { ...account.me, nameAsked: true };
            api.account.update({ nameAsked: true }, { quietly: true }).catch((error) => console.info('The name ask was not marked asked', error?.code ?? error));
        },
    },
};
