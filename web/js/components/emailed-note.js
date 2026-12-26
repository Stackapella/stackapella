// Settings opened from one of the account's emails ("Your data is ready", "A new sign-in"; router.js, emailedTo). An email is often opened on another device,
// where someone else may be signed in: it says first whose account this is. After a new sign-in it says what helps: a new password, or for someone without one
// (Google, Apple, a link by email) signing out everywhere, and looking at the account they sign in with.

import { formatList, t, tk } from '../i18n.js';
import { account } from '../stores/account.js';
import { Notice } from './form.js';

/** The address each is opened by, for the way back from signing in. */
export const EMAILED_AT = { data: '/account/export', password: '/account/password' };

const WAYS = { google: tk('settings.methods.google'), apple: tk('settings.methods.apple') };

export const EmailedNote = {
    components: { Notice },
    props: { kind: { type: String, required: true } },
    emits: ['everywhere', 'other'],
    setup: () => ({ account }),
    template: `
        <Notice :data-emailed="kind">
            <p class="font-semibold break-words" data-emailed-whose>{{ t('settings.emailed.whose', { email: account.me.email }) }}</p>
            <template v-if="kind === 'password'">
                <p v-if="account.me.methods.password" class="mt-1">{{ t('settings.emailed.password') }}</p>
                <template v-else>
                    <p class="mt-1">{{ ways ? t('settings.emailed.noPassword', { ways }) : t('settings.emailed.byLink') }}</p>
                    <button type="button" class="btn-secondary btn-sm mt-3" data-emailed-everywhere @click="$emit('everywhere')">{{ t('settings.signOutEverywhere') }}</button>
                </template>
            </template>
            <button type="button" class="link tap-44 mt-1 text-start" data-emailed-other @click="$emit('other')">{{ t('settings.emailed.other') }}</button>
        </Notice>`,
    computed: {
        ways: () => formatList(Object.keys(WAYS).filter((way) => account.me?.methods[way]).map((way) => t(WAYS[way]))),
    },
};
