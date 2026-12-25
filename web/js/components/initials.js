// Initials on the leaderboards (docs/game-server-spec.md, section 2): three letters instead of a profile name, for those who
// choose them, typed in Settings beside Show my best scores worldwide. The server keeps them, refuses offensive combinations
// (its own list; its message shows here) and shows initials only, never a name, for anyone under 18 ("???" until they choose some).

import { api } from '../api.js';
import { t } from '../i18n.js';
import { account } from '../stores/account.js';
import { Switch } from './controls.js';
import { toast } from './ui.js';

/** How a leaderboard names an entry: its name, else its initials, else "???". */
export const boardName = (entry) => entry?.name || entry?.initials || '???';

/** Whether an entry is shown by its initials. */
export const byInitials = (entry) => !entry?.name;

/** Whether this account's own entries show initials rather than its name: always under 18, or by choice. */
export const showsInitials = (me) => !!me && (me.isAdult !== true || me.boardsName === 'initials');

/** Three letters A to Z from whatever was typed, or null. */
export function cleanInitials(text) {
    const letters = String(text ?? '').toUpperCase().replace(/[^A-Z]/g, '');
    return letters.length === 3 ? letters : null;
}

/** Saves initials (and, by default, shows them on the leaderboards); answers the server's message on a refusal. */
export async function saveInitials(initials, { show = true } = {}) {
    try {
        account.me = (await api.account.update({ initials, ...(show ? { boardsName: 'initials' } : {}) })).data;
        return null;
    } catch (error) {
        return error?.errors?.initials?.[0] ?? error?.errors?.boardsName?.[0] ?? t('boards.initials.failed');
    }
}

/** Settings' row: initials or your name (18 and over; under 18, always initials), and the three letters. Signed in only. */
export const InitialsRow = {
    components: { Switch },
    data: () => ({ letters: account.me?.initials ?? '', open: false, saving: false, refusal: '' }),
    setup: () => ({ account, showsInitials }),
    computed: {
        clean: (vm) => cleanInitials(vm.letters),
        choosing: (vm) => vm.open || showsInitials(account.me),
    },
    template: `
        <div class="space-y-2" data-initials-row>
            <Switch :on="showsInitials(account.me)" :disabled="!account.me.isAdult || saving" :label="t('boards.initials.title')"
                :hint="account.me.isAdult ? t('boards.initials.hint') : t('boards.initials.young')" @change="show" />
            <form v-if="choosing" class="flex flex-wrap items-center gap-x-3 gap-y-2 pe-2" data-initials-yours @submit.prevent="save">
                <label class="min-w-0 flex-1 text-sm text-muted" :for="'initials-' + $.uid">{{ t('boards.initials.yours') }}</label>
                <input :id="'initials-' + $.uid" ref="letters" v-model="letters" class="input w-20 uppercase" maxlength="3" autocapitalize="characters" autocomplete="off" spellcheck="false" translate="no"
                    :aria-describedby="refusal ? 'initials-refusal-' + $.uid : null" :aria-invalid="refusal ? 'true' : null" @input="refusal = ''" />
                <button type="submit" class="btn-secondary btn-sm shrink-0" :disabled="saving || !clean || clean === account.me.initials" data-initials-save>{{ t('common.save') }}</button>
                <p v-if="refusal" :id="'initials-refusal-' + $.uid" class="w-full text-sm text-bad" role="alert">{{ refusal }}</p>
            </form>
        </div>`,
    methods: {
        /** Initials or your name; with no initials yet, typing them comes first. */
        async show(on) {
            if (on && !account.me.initials) {
                this.open = true;
                await this.$nextTick();
                this.$refs.letters?.focus();
                return;
            }
            this.open = false;
            this.saving = true;
            try {
                account.me = (await api.account.update({ boardsName: on ? 'initials' : 'name' })).data;
            } catch (error) {
                console.warn('Not changed', error);
                toast(t('boards.initials.failed'));
            } finally {
                this.saving = false;
            }
        },
        async save() {
            if (!this.clean) return;
            this.saving = true;
            this.refusal = (await saveInitials(this.clean)) ?? '';
            this.saving = false;
            if (this.refusal) return;
            this.open = false;
            this.letters = account.me.initials ?? '';
            toast(t('boards.initials.saved'));
        },
    },
};
