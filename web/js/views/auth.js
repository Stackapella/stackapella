// Signing in (docs/backend-plan.md, "UX notes": one screen with Apple, Google and email, the last
// method used first) and the links in our emails: /signin (and ?mode=signup or forgot), /verify,
// /reset, /email/confirm and /email/revert. An account is never needed to learn or record, so
// every screen has a way back. `?next=` is where to go afterwards (a path in the app), `?invite=` a
// beta invite carried through a sign-up.

import { ContactLink } from '../components/contact-link.js';
import { markUsable } from '../first-screen.js';
import { appBrowser } from '../mic-help.js';
import { afterVerify, codeDigits, intendedField, safeNext } from '../auth-next.js';
import { count } from '../usage.js';
import { registerAi } from '../ai-choice.js';
import { CreditLine } from '../components/credit.js';
import { api, ApiError } from '../api.js';
import { formatWait, t, tk } from '../i18n.js';
import { goBack, navigate, route } from '../router.js';
import { account, deviceZone, lastMethod, linkToken, loadAuthConfig, providerSignIn, signedIn, signUpRef } from '../stores/account.js';
import { local, session as tabStorage } from '../storage.js';
import { doneLessons, learning } from '../stores/learning.js';

// What an ask was for (`?for=`), as sign-up's title: the reason in the person's words.
const SIGN_UP = tk('auth.signUpTitle');
/** Where an account is the feature itself, the line under the title says so ("Optional" would be untrue there). */
const INTROS = { groups: tk('auth.introGroups'), groupsStart: tk('auth.introGroups'), library: tk('auth.introLibrary'), phrase: tk('auth.introPhrase'), score: tk('auth.introScore'), choir: tk('auth.introChoir'), flight: tk('auth.introFlight'), layer: tk('auth.introLayer') }; // course: courseIntro. library: a library song's Make a free account, where an account is needed, never "optional"
const INTRO = tk('auth.intro');
/** From a lesson that needs the account (components/course-wall.js), which is never optional there: what comes with them, their note only where it's known. */
const courseIntro = () => (learning.progress?.home == null ? tk('auth.introCoursePlace') : tk('auth.introCourse'));
const REASONS = { flight: tk('auth.reason.flight'), layer: tk('auth.reason.layer'), progress: tk('auth.reason.progress'), reminders: tk('auth.reason.reminders'), share: tk('auth.reason.share'), boards: tk('auth.reason.boards'), songs: tk('auth.reason.songs'), library: tk('auth.reason.library'), phrase: tk('auth.reason.phrase'), daily: tk('auth.reason.daily'), friends: tk('auth.reason.friends'), groups: tk('auth.reason.groups'), groupsStart: tk('auth.reason.groupsStart'), voice: tk('auth.reason.voice'), plus: tk('auth.reason.plus'), template: tk('auth.reason.template'), sheet: tk('auth.reason.sheet'), score: tk('auth.reason.score'), settings: tk('auth.reason.settings'), week: tk('auth.reason.week'), unit: tk('auth.reason.unit'), risk: tk('auth.reason.risk'), school: tk('auth.reason.school'), requests: tk('auth.reason.requests'), course: tk('auth.reason.course'), choir: tk('auth.reason.choir') };
import { TurnstileBox } from '../turnstile.js';
import { Field, Notice } from '../components/form.js';
import { Icon, Logo } from '../components/icon.js';
import { RedEnd } from '../components/painted.js';
import { toast } from '../components/ui.js';
import { InviteAccept } from '../components/invite-card.js';
import { BirthDate } from '../components/birth.js';

/** On the way to where one of the account's emails points (router.js, emailedTo): what signing in is for there, never "optional". */
const EMAILED = {
    '/account/password': { title: tk('auth.emailed.password'), end: tk('auth.emailed.passwordEnd'), line: tk('auth.emailed.passwordThen') },
    '/account/export': { title: tk('auth.emailed.export'), end: tk('auth.emailed.exportEnd') },
};
const PROVIDERS = { google: tk('auth.google'), apple: tk('auth.apple') };
/** What a refusal means, in plain words (contract/api.md, "Accounts and sign-in"). */
const REFUSED = {
    invalid_credentials: tk('auth.error.invalidCredentials'),
    email_unverified: tk('auth.error.emailUnverified'),
    blocked: tk('auth.error.blocked'),
    suspended: tk('auth.error.suspended'),
    turnstile_required: tk('auth.error.turnstile'),
    turnstile_failed: tk('auth.error.turnstile'),
    paused: tk('auth.error.paused'),
    link_expired: tk('auth.error.linkExpired'),
    email_taken: tk('auth.error.emailTaken'),
    too_young: tk('auth.error.tooYoung'),
    code_used: tk('auth.error.codeUsed'),
    offline: tk('common.offline'),
};
const RESEND_SECONDS = 60;
/**
 * The sign-up whose email's code is waited for, kept in this tab: a phone often reloads the page while the person is in their
 * mail, and the box must still be there. The address and when, never the code; gone once used, given up, or a day old.
 */
const WAITING = 'stackapella.signUpSent';
const CODE_HOURS = 24;

function waitingSignUp() {
    try {
        const kept = JSON.parse(tabStorage.get(WAITING) || 'null');
        return kept?.email && Date.now() - kept.at < CODE_HOURS * 3600_000 ? kept : null;
    } catch {
        return null; // unreadable: as if none
    }
}

// A path inside the app, else Home (never somewhere else): js/auth-next.js, kept exported here for its callers.
export { safeNext };

/** A password field with Show and Hide inside it, at its end (one control instead of a checkbox). */
const PasswordInput = {
    props: { modelValue: { type: String, default: '' }, id: { type: String, required: true }, autocomplete: { type: String, required: true }, describedby: { type: String, default: null }, invalid: { type: [Boolean, String], default: null }, minlength: { type: Number, default: null } },
    emits: ['update:modelValue'],
    data: () => ({ show: false }),
    template: `
        <div class="relative">
            <input :id="id" :value="modelValue" :type="show ? 'text' : 'password'" :autocomplete="autocomplete" required :minlength="minlength" class="input pe-20" :aria-describedby="describedby" :aria-invalid="invalid" @input="$emit('update:modelValue', $event.target.value)" />
            <button type="button" class="btn-ghost btn-sm absolute end-1.5 top-1/2 min-h-9 -translate-y-1/2" :aria-pressed="show ? 'true' : 'false'" :aria-label="t('auth.showPassword')" :aria-controls="id" @click="show = !show">{{ show ? t('auth.hide') : t('auth.show') }}</button>
        </div>`,
};

export const AuthView = {
    components: { ContactLink, CreditLine, BirthDate, Field, InviteAccept, Notice, Icon, Logo, PasswordInput, RedEnd, TurnstileBox },
    data() {
        const q = new URLSearchParams(location.search);
        // A beta invite waits in the tab (the beta page put it there); never in the address bar.
        const invite = tabStorage.get('stackapella.invite') || null;
        // mudeo's early-access link (/early/<code>) waits in the tab the same way.
        const early = tabStorage.get('stackapella.early') || null;
        const link = linkToken(); // the email link's token, already out of the address bar (main.js)
        return {
            mode: q.get('mode') === 'signup' ? 'signup' : q.get('mode') === 'forgot' ? 'forgot' : 'signin',
            // Why an ask sent them here (onboarding step 7): sign-up says so in its title.
            reason: REASONS[q.get('for')] ? q.get('for') : null,
            // Be the voice's sign-up names the take's part: "Save your alto and share it" (the engagement review).
            forPart: q.get('for') === 'voice' && q.get('part') ? q.get('part').slice(0, 40) : null,
            next: safeNext(q.get('next') ?? tabStorage.get('stackapella.next')),
            invite,
            early,
            token: link?.token ?? null,
            linkEmail: link?.email ?? '',
            config: null,
            form: { name: local.get('stackapella.shareName') ?? '', email: q.get('email') ?? '', password: '', birthMonth: null, birthYear: null, nickname: '' },
            step: 'email', // sign in: the email first, then the password
            busy: false,
            errors: null,
            refusal: null,
            refusalError: null,
            turnstile: null,
            turnstileKey: 0, // a new check after every submit: a token works once
            sentTo: null, // the address a link went to (check your email)
            sentKind: null, // verify | reset
            canCode: false, // whether this browser can type the email's code (the server's `code`)
            code: '',
            codeError: null,
            codeTried: null, // the last one refused: sent again it would only cost a try
            wait: 0,
            done: null, // a link's outcome: verified | reset | confirmed | reverted
            profile: false, // sign in by email made a new account: a bit about you first
            intended: '/', // where sign in by email goes next
            linkProblem: null, // used | expired
            confirming: null, // { email, again }: a sign-in to confirm first (409 confirm_sign_in)
            revertedEmail: null,
            startedAt: performance.now(),
        };
    },
    template: `
        <div data-ui="screen" class="min-h-dvh bg-ink" data-pa-meadow>
            <!-- The app's top bar on the site header's grid (app-wrap app-top): the logo where the site's is. -->
            <header class="app-wrap app-top justify-between">
                    <a href="/" class="flex" @click.prevent="navigate('/')"><Logo :size="36" /></a>
                    <button v-if="!toRecord" type="button" class="btn-secondary btn-sm min-h-11" @click="notNow">{{ t('auth.notNow') }}</button>
            </header>
            <div class="px-4 pb-8 pt-2 md:pb-16 md:pt-8">
            <div class="mx-auto flex w-full max-w-md flex-col gap-6" data-pa-paper>

                <!-- Check your email -->
                <template v-if="sentTo">
                    <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.sent.title') }}</h1>
                    <p class="text-cream">{{ t(sentText, { email: sentTo }) }}</p>
                    <form v-if="canCode" class="flex flex-col gap-4" novalidate data-auth-code @submit.prevent="checkCode">
                        <Field :label="t('auth.code.label')" :error="codeError" required v-slot="f">
                            <input :id="f.id" ref="code" :value="code" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" enterkeyhint="done" required class="input text-center text-2xl font-semibold tabular-nums tracking-widest" :aria-describedby="f.describedby" :aria-invalid="f.invalid" @input="typeCode" />
                        </Field>
                        <button type="submit" class="btn-primary btn-lg w-full" :disabled="busy || code.length !== 6" :aria-busy="busy ? 'true' : 'false'">{{ busy ? t('auth.working') : t('auth.continue') }}</button>
                    </form>
                    <p v-if="canCode" class="text-cream" data-auth-or-link>{{ fromFlight ? t('auth.sent.orLinkFlight') : t('auth.sent.orLink') }}</p>
                    <p v-else-if="fromFlight && sentKind === 'verify'" class="text-cream" data-auth-same-browser>{{ t('auth.sent.sameBrowser') }}</p>
                    <p class="text-sm text-muted">{{ canCode ? t('auth.sent.spamCode') : t('auth.sent.spam') }}</p>
                    <TurnstileBox v-if="config?.turnstileSiteKey" :key="turnstileKey" :site-key="config.turnstileSiteKey" @token="turnstile = $event" @failed="turnstileFailed" />
                    <Notice v-if="refusal" tone="bad">{{ refusal }} <button v-if="refusalCode === 'code_used'" type="button" class="link" data-auth-code-signin @click="signInInstead">{{ t('auth.signIn') }}</button></Notice>
                    <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                    <div class="flex flex-wrap gap-3">
                        <button type="button" class="btn-secondary" :disabled="wait > 0 || busy" @click="resend()">{{ wait > 0 ? t('auth.sent.resendIn', { wait: formatWait(wait) }) : t('auth.sent.resend') }}</button>
                        <button type="button" class="btn-ghost btn-sm" @click="stopWaiting">{{ t('auth.sent.wrongAddress') }}</button>
                    </div>
                </template>

                <!-- A sign-in link for another account than this browser's, or asked for elsewhere (login CSRF): ask first. -->
                <section v-else-if="confirming" class="flex flex-col gap-5" data-confirm-sign-in>
                    <div>
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.confirm.title', { email: confirming.email }) }}</h1>
                        <p class="mt-2 text-muted">{{ account.me ? t('auth.confirm.switch', { current: account.me.email ?? account.me.name, email: confirming.email }) : t('auth.confirm.elsewhere') }}</p>
                    </div>
                    <div class="flex flex-col gap-3 sm:flex-row">
                        <button type="button" class="btn-primary btn-lg" :disabled="busy" data-confirm-yes @click="confirmSignIn">{{ busy ? t('auth.working') : t('auth.confirm.yes') }}</button>
                        <button type="button" class="btn-secondary btn-lg" :disabled="busy" data-confirm-no @click="navigate('/')">{{ account.me ? t('auth.confirm.stay', { current: account.me.email ?? account.me.name }) : t('auth.confirm.no') }}</button>
                    </div>
                </section>
                <!-- A bit about you: a new account from a link (or one that started fresh in another browser) -->
                <form v-else-if="profile && (page === 'signin/link' || page === 'verify')" class="flex flex-col gap-5" novalidate @submit.prevent="saveProfile">
                    <div>
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.profile.title') }}</h1>
                        <p class="mt-2 text-muted">{{ t('auth.profile.intro') }}</p>
                    </div>
                    <Field :label="t('auth.name')" :help="t('auth.nameHelp')" :error="errors?.name" required v-slot="f">
                        <input :id="f.id" v-model="form.name" autocomplete="name" required maxlength="80" class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                    </Field>
                    <BirthDate v-model:month="form.birthMonth" v-model:year="form.birthYear" :hint="t('auth.born.why')" :error="bornError || ''" />
                    <Notice v-if="refusal && refusalCode !== 'too_young'" tone="bad">{{ refusal }}</Notice>
                    <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                    <button type="submit" class="btn-primary btn-lg w-full" :disabled="busy || !form.name.trim() || !(form.birthMonth && form.birthYear)">{{ busy ? t('auth.working') : t('auth.continue') }}</button>
                </form>
                <!-- Sign in by email: the link from the email, then (a new account) a bit about you -->
                <template v-else-if="page === 'signin/link'">
                    <p v-if="busy" class="text-muted" role="status">{{ t('auth.checkingLink') }}</p>
                    <template v-else-if="linkProblem === 'expired'">
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.link.expiredTitle') }}</h1>
                        <p class="text-muted">{{ t('auth.link.expiredBody') }}</p>
                        <InviteAccept next="/" :button="t('auth.link.sendNew')" />
                    </template>
                    <template v-else-if="linkProblem === 'used'">
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.link.usedTitle') }}</h1>
                        <p class="text-muted">{{ t('auth.link.usedBody') }}</p>
                        <button type="button" class="btn-primary btn-lg w-full" @click="navigate('/signin')">{{ t('auth.signIn') }}</button>
                    </template>
                    <template v-else-if="refusal">
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.linkProblem') }}</h1>
                        <Notice tone="bad">{{ refusal }}</Notice>
                        <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                        <button type="button" class="btn-secondary" @click="navigate('/signin')">{{ t('auth.signIn') }}</button>
                    </template>
                </template>

                <!-- The links in our emails -->
                <template v-else-if="page === 'verify' || page === 'email/confirm' || page === 'email/revert'">
                    <p v-if="busy" class="text-muted" role="status">{{ t('auth.checkingLink') }}</p>
                    <template v-else-if="done">
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t(DONE[done].title) }}</h1>
                        <p class="text-muted">{{ t(DONE[done].body, { email: revertedEmail ?? '' }) }}</p>
                        <TurnstileBox v-if="done === 'reverted' && config?.turnstileSiteKey" :key="turnstileKey" :site-key="config.turnstileSiteKey" @token="turnstile = $event" @failed="turnstileFailed" />
                        <Notice v-if="done === 'reverted' && refusal" tone="bad">{{ refusal }}</Notice>
                        <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                        <button v-if="done === 'reverted'" type="button" class="btn-primary" :disabled="!revertedEmail || busy" @click="choosePassword">{{ t('auth.revert.choosePassword') }}</button>
                        <a v-else :href="onward" class="btn-primary" @click.exact.prevent="go">{{ t('auth.continue') }}</a>
                    </template>
                    <template v-else-if="refusal">
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.linkProblem') }}</h1>
                        <Notice tone="bad">{{ refusal }}</Notice>
                        <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                        <button type="button" class="btn-secondary" @click="navigate('/signin')">{{ t('auth.signIn') }}</button>
                    </template>
                </template>

                <!-- A new password, from the reset link -->
                <form v-else-if="page === 'reset'" class="flex flex-col gap-5" @submit.prevent="reset">
                    <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.reset.title') }}</h1>
                    <p class="text-muted" translate="no">{{ linkEmail }}</p>
                    <Field :label="t('auth.newPassword')" :help="t('auth.passwordHelp', { count: config?.passwordMinLength ?? 10 })" :error="errors?.password" required v-slot="f">
                        <PasswordInput :id="f.id" v-model="form.password" autocomplete="new-password" :minlength="config?.passwordMinLength ?? 10" :describedby="f.describedby" :invalid="f.invalid" />
                    </Field>
                    <Notice v-if="refusal" tone="bad">{{ refusal }} <a v-if="refusalCode === 'link_expired'" href="/signin?mode=forgot" class="link" @click.prevent="mode = 'forgot'; navigate('/signin?mode=forgot')">{{ t('auth.forgot.again') }}</a></Notice>
                    <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                    <button type="submit" class="btn-primary" :disabled="busy">{{ busy ? t('common.saving') : t('auth.reset.save') }}</button>
                </form>

                <!-- Forgot the password -->
                <form v-else-if="mode === 'forgot'" class="flex flex-col gap-5" @submit.prevent="forgot">
                    <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ t('auth.forgot.title') }}</h1>
                    <p class="text-muted">{{ t('auth.forgot.intro') }}</p>
                    <Field :label="t('auth.email')" :error="errors?.email" required v-slot="f">
                        <input :id="f.id" v-model="form.email" type="email" inputmode="email" autocomplete="email" required class="input" :placeholder="t('auth.emailPlaceholder')" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                    </Field>
                    <TurnstileBox v-if="config?.turnstileSiteKey" :key="turnstileKey" :site-key="config.turnstileSiteKey" @token="turnstile = $event" @failed="turnstileFailed" />
                    <Notice v-if="refusal" tone="bad">{{ refusal }}</Notice>
                    <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                    <button type="submit" class="btn-primary btn-lg w-full" :disabled="busy">{{ busy ? t('auth.working') : t('auth.forgot.send') }}</button>
                    <button type="button" class="link-quiet self-center text-sm" @click="setMode('signin')">{{ t('auth.backToSignIn') }}</button>
                </form>

                <!-- Sign in, or sign up -->
                <template v-else>
                    <div v-if="emailed" data-auth-emailed>
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none"><RedEnd :title="t(emailed.title)" :end="t(emailed.end)" /></h1>
                        <p v-if="emailed.line" class="mt-2 text-muted">{{ t(emailed.line) }}</p>
                    </div>
                    <div v-else>
                        <h1 ref="heading" tabindex="-1" class="t-title text-cream outline-none">{{ mode === 'signup' ? (forPart ? t('auth.reason.voicePart', { part: forPart }) : t(REASONS[reason] ?? SIGN_UP)) : toRecord ? t('auth.singer.title') : '' }}<RedEnd v-if="mode !== 'signup' && !toRecord" :title="t('auth.signInTitle')" :end="t('auth.signInEnd')" /></h1>
                        <p class="mt-2 text-muted">{{ invite ? t('auth.inviteIntro') : early ? t('auth.earlyIntro') : toRecord && mode === 'signin' ? t('auth.singer.intro') : t((fromFlight && reason !== 'layer' && INTROS.flight) || (reason === 'course' && courseIntro()) || INTROS[reason] || INTRO) }}</p>
                    </div>
                    <Notice v-if="config?.signups === 'paused' && mode === 'signup' && !invite && !early" tone="warn">{{ t('auth.error.paused') }}</Notice>
                    <div v-if="mode === 'signup' || step === 'email'" class="flex flex-col gap-3">
                        <button v-for="p in providers" :key="p" type="button" class="btn-secondary btn-lg w-full justify-center" @click="provider(p)">
                            {{ t(PROVIDERS[p]) }}<span v-if="p === last" class="t-hint ms-2 font-normal">{{ t('auth.lastUsed') }}</span>
                        </button>
                    </div>
                    <p v-if="noGoogle && (mode === 'signup' || step === 'email')" class="text-sm text-muted" data-auth-no-google>{{ t('auth.googleElsewhere', { app: noGoogle.app ?? t('kite.inApp.thisApp'), browser: noGoogle.browser }) }}</p>
                    <p v-if="hasPassword && providers.length && (mode === 'signup' || step === 'email')" data-ui="facts" class="flex items-center gap-3 text-sm text-muted"><span class="h-px flex-1 bg-line"></span>{{ t('auth.orEmail') }}<span class="h-px flex-1 bg-line"></span></p>
                    <form v-if="hasPassword" class="flex flex-col gap-5" novalidate @submit.prevent="submit">
                        <Field v-if="mode === 'signup'" :label="t('auth.name')" :help="t('auth.nameHelp')" :error="errors?.name" required v-slot="f">
                            <input :id="f.id" v-model="form.name" autocomplete="name" required maxlength="80" class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                        </Field>
                        <Field v-if="mode === 'signup' || step === 'email'" :label="t('auth.email')" :error="errors?.email" required v-slot="f">
                            <input :id="f.id" ref="email" v-model="form.email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required class="input" :placeholder="t('auth.emailPlaceholder')" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                        </Field>
                        <!-- The password step: the email above it, with Change. -->
                        <p v-else class="flex items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-3">
                            <span class="min-w-0 truncate text-cream" translate="no">{{ form.email }}</span>
                            <button type="button" class="link-quiet min-h-11 shrink-0 text-sm" @click="changeEmail">{{ t('auth.change') }}</button>
                        </p>
                        <!-- The email again for password managers, on the password step. -->
                        <input v-if="mode === 'signin' && step === 'password'" type="email" :value="form.email" autocomplete="username" class="sr-only" tabindex="-1" aria-hidden="true" />
                        <Field v-if="mode === 'signup' || step === 'password'" :label="t('auth.password')" :help="mode === 'signup' ? t('auth.passwordHelp', { count: config?.passwordMinLength ?? 10 }) : null" :error="errors?.password" required>
                            <template #aside><button v-if="mode === 'signin'" type="button" class="min-h-11 text-sm text-muted underline decoration-transparent underline-offset-4 transition hover:text-cream hover:decoration-accent focus-visible:decoration-accent" @click="setMode('forgot')">{{ t('auth.forgot.link') }}</button></template>
                            <template #default="f"><PasswordInput :id="f.id" ref="password" v-model="form.password" :autocomplete="mode === 'signup' ? 'new-password' : 'current-password'" :describedby="f.describedby" :invalid="f.invalid" /></template>
                        </Field>
                        <!-- Left empty by people; bots fill it in. -->
                        <div class="absolute -start-[9999px]" aria-hidden="true"><label>{{ t('auth.nickname') }}<input v-model="form.nickname" tabindex="-1" autocomplete="off" /></label></div>
                        <!-- When you were born, month and year only: 13 and over can make an account, 18 opens the adult features. -->
                        <BirthDate v-if="mode === 'signup'" v-model:month="form.birthMonth" v-model:year="form.birthYear" :hint="t('auth.born.why')" :error="bornError || ''" />
                        <TurnstileBox v-if="config?.turnstileSiteKey && (mode === 'signup' || step === 'password')" :key="turnstileKey" :site-key="config.turnstileSiteKey" @token="turnstile = $event" @failed="turnstileFailed" />
                        <Notice v-if="refusal && refusalCode !== 'too_young'" tone="bad">{{ refusal }} <button v-if="refusalCode === 'email_unverified'" type="button" class="link" @click="resendVerification">{{ t('auth.sent.resend') }}</button></Notice>
                        <ContactLink v-if="writeToUs" :code="refusalCode" topic="account" :label="'contact.title'" />
                        <button type="submit" class="btn-primary btn-lg w-full" :disabled="busy || (mode === 'signup' && !(form.birthMonth && form.birthYear))" :aria-busy="busy ? 'true' : 'false'">{{ busy ? t('auth.working') : mode === 'signup' ? t('auth.createAccount') : step === 'email' ? t('auth.continue') : t('auth.signIn') }}</button>
                    </form>
                    <p v-if="mode === 'signup'" class="text-center text-sm text-muted">{{ t('auth.haveAccountQ') }} <button type="button" class="link-quiet min-h-11 font-semibold text-cream underline underline-offset-4" @click="setMode('signin')">{{ t('auth.signIn') }}</button></p>
                    <p v-else-if="signupsOpen" class="text-center text-sm text-muted">{{ t('auth.newHere') }} <button type="button" class="link-quiet min-h-11 font-semibold text-cream underline underline-offset-4" @click="setMode('signup')">{{ t('auth.createLink') }}</button></p>
                    <p v-else class="text-center text-sm text-muted">{{ t('auth.signupsSoon') }}</p>
                </template>
            </div>
            </div>
            <CreditLine />
        </div>`,
    setup: () => ({ REASONS, INTROS, INTRO, courseIntro, SIGN_UP, PROVIDERS, DONE: {
        verified: { title: tk('auth.verified.title'), body: tk('auth.verified.body') },
        reset: { title: tk('auth.reset.done'), body: tk('auth.reset.doneBody') },
        confirmed: { title: tk('auth.confirmed.title'), body: tk('auth.confirmed.body') },
        reverted: { title: tk('auth.revert.title'), body: tk('auth.revert.body') },
    }, formatWait, account }),
    computed: {
        /** Someone we asked to record, on their way to My parts. */
        toRecord: (vm) => /^\/(?:record|beta)(?:$|[/?])/.test(vm.next ?? ''),
        page: () => route.params.page ?? 'signin',
        /** From a flight just flown (Fly the Song's end card, or Share there), which is kept in this browser alone. */
        fromFlight: (vm) => /^\/fly-the-song\?(?:.*&)?flown=/.test(vm.next ?? ''),
        emailed: (vm) => (vm.mode === 'signin' && !vm.invite && !vm.early && EMAILED[vm.next?.split('?')[0]]) || null,
        last: () => lastMethod(),
        /** Where the person was going: a beta singer to their parts, or to accept their invite. */
        onward() {
            const { betaSinger } = account.me ?? {};
            return betaSinger ? (this.next === '/' || this.toRecord ? '/record' : this.next) : this.invite ? '/record' : this.next;
        },
        /** Google and Apple, the last used first, as the server offers them (a method this app doesn't know yet isn't shown). */
        providers() {
            const offered = (this.config?.methods ?? ['google', 'apple', 'password']).filter((m) => m in PROVIDERS && !(m === 'google' && this.noGoogle));
            return offered.sort((a, b) => (b === this.last) - (a === this.last));
        },
        /** Google refuses to sign anyone in inside an app's own browser (its "disallowed_useragent" page), so its button isn't offered there: `{ app, browser }`, else null. The Google app's is Google's own. */
        noGoogle() {
            const here = appBrowser();
            return here && here.app !== 'Google' && (this.config?.methods ?? ['google']).includes('google') ? here : null; // i18n-ignore: an app's name
        },
        /** Whether someone can make an account here now (paused sign-ups still open for an invite or early link). */
        signupsOpen() {
            return this.config?.signups !== 'paused' || !!this.invite || !!this.early;
        },
        hasPassword() {
            return (this.config?.methods ?? ['password']).includes('password');
        },
        sentText: (vm) => (vm.sentKind === 'reset' ? tk('auth.sent.reset') : vm.canCode ? tk('auth.sent.code') : tk('auth.sent.verify')),
        refusalCode() {
            return this.refusalError?.code ?? null;
        },
        /** A refusal that says to write to us (a blocked or suspended account, maybe signed out): Contact us beside it. */
        writeToUs() {
            return ['blocked', 'suspended'].includes(this.refusalCode);
        },
        bornError() {
            const e = this.errors ?? {};
            return [...(e.birthMonth ?? []), ...(e.birthYear ?? [])].join(' ') || (this.refusalCode === 'too_young' ? this.refusal : '');
        },
    },
    async created() {
        loadAuthConfig().then(
            (config) => (this.config = config),
            (error) => console.warn('The sign-in settings did not load', error),
        );
        const waiting = this.page === 'signin' && !account.me ? waitingSignUp() : null;
        if (waiting && waiting.mode === this.mode) {
            this.sent(waiting.email, 'verify', true, Math.max(0, RESEND_SECONDS - Math.floor((Date.now() - waiting.at) / 1000)));
        }
        if (this.page === 'signin/link') await this.openLink();
        else if (this.page === 'verify') await this.useLink((extra) => api.auth.verify(this.token, extra), 'verified');
        else if (this.page === 'email/confirm') await this.useLink(() => api.account.email.confirm(this.token), 'confirmed');
        else if (this.page === 'email/revert') await this.useLink(() => api.account.email.revert(this.token), 'reverted');
    },
    mounted() {
        markUsable(); // a first visit may fetch the rest of the app now (js/first-screen.js)
        this.$nextTick(() => this.$refs.heading?.focus());
    },
    unmounted() {
        clearInterval(this.waitTimer);
        if (this.toRecord) window.stackapellaTheme?.apply?.(); // calm for My recordings (theme-boot.js): the look they had, back
    },
    watch: {
        mode() {
            this.$nextTick(() => this.$refs.heading?.focus());
        },
        sentTo() {
            this.$nextTick(() => this.$refs.heading?.focus());
        },
    },
    methods: {
        navigate,
        setMode(mode) {
            this.mode = mode;
            this.step = 'email';
            this.errors = null;
            this.refusal = null;
            this.refusalError = null;
            history.replaceState({}, '', mode === 'signin' ? '/signin' : `/signin?mode=${mode}`);
        },
        /** Each Turnstile token works once: after a request, the check starts again. */
        newCheck() {
            if (!this.config?.turnstileSiteKey) return;
            this.turnstile = null;
            this.turnstileKey++;
        },
        turnstileFailed() {
            this.refusal = t('auth.error.turnstileLoad');
        },
        /** Says what went wrong: field messages on their fields, everything else in words. */
        refuse(error) {
            this.refusalError = error instanceof ApiError ? error : null;
            if (error instanceof ApiError && error.code === 'validation_failed') {
                this.errors = error.errors ?? {};
                this.refusal = Object.keys(this.errors).length ? null : t('auth.error.generic');
                return;
            }
            if (error instanceof ApiError && error.code === 'rate_limited') {
                this.refusal = error.retryAfter ? t('auth.error.waitFor', { wait: formatWait(error.retryAfter) }) : t('auth.error.wait');
                return;
            }
            if (!(error instanceof ApiError) || !REFUSED[error.code]) console.error('Sign-in failed', error);
            this.refusal = t(REFUSED[error?.code] ?? tk('auth.error.generic'));
        },
        /** Not now: back to where they were, or the songs. */
        notNow() {
            goBack('/');
        },
        submit() {
            if (this.mode === 'signup') return this.signUp();
            if (this.step === 'email') return this.toPassword();
            return this.signIn();
        },
        /** Sign in's first step: the address only needs to look like one (nothing is looked up, so no one can learn who has an account). */
        toPassword() {
            this.refusal = null;
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.form.email.trim())) {
                this.errors = { email: [t('auth.error.emailShape')] };
                return;
            }
            this.errors = null;
            this.step = 'password';
            this.$nextTick(() => this.$el.querySelector('input[type=password], input[autocomplete=current-password]')?.focus());
        },
        changeEmail() {
            this.step = 'email';
            this.errors = null;
            this.refusal = null;
            this.$nextTick(() => this.$refs.email?.focus());
        },
        provider(name) {
            providerSignIn(name, { intended: this.next, invite: this.invite, early: this.early });
        },
        async signIn() {
            this.busy = true;
            this.errors = null;
            this.refusal = null;
            try {
                const { data } = await api.auth.signin({ email: this.form.email.trim(), password: this.form.password, remember: true, turnstileToken: this.turnstile }); // every web sign-in is remembered (the server keeps it 5 years)
                signedIn(data, 'password');
                this.go();
            } catch (error) {
                this.refuse(error);
                if (this.errors?.email) this.step = 'email';
            } finally {
                this.busy = false;
                this.newCheck();
            }
        },
        async signUp() {
            this.busy = true;
            this.errors = null;
            this.refusal = null;
            try {
                const { data } = await api.auth.register({
                    name: this.form.name.trim(),
                    email: this.form.email.trim(),
                    password: this.form.password,
                    birthMonth: this.form.birthMonth,
                    birthYear: this.form.birthYear,
                    ref: signUpRef(),
                    elapsedMs: Math.round(performance.now() - this.startedAt),
                    nickname: this.form.nickname,
                    turnstileToken: this.turnstile,
                    doneLessons: await doneLessons(),
                    // The singer's own zone, so the emails' calendar links are in their time (ai-backend, 2026-12-01).
                    ...(deviceZone() ? { timezone: deviceZone() } : {}),
                    // Where to go once verified, kept by the server with the link: the email may open in a new tab.
                    ...intendedField(this.next),
                    ...(this.invite ? { invite: this.invite } : {}),
                    ...(this.early ? { early: this.early } : {}),
                    ...registerAi(), // AI optional: this device's choice (the card, or an /ai-singing arrival), else left out
                });
                tabStorage.set('stackapella.next', this.next);
                // An account made from an ask, by its reason (no one's details; the AI choir's is its own oc_step:signed_in); a library song's ask counts as songs, as it always has.
                if (this.reason && this.reason !== 'choir') count(`su_${this.reason === 'library' || this.reason === 'phrase' ? 'songs' : this.reason === 'layer' ? 'flight' : this.reason}`);
                this.sent(this.form.email.trim(), 'verify', data?.code === true);
                this.keepWaiting();
            } catch (error) {
                this.refuse(error);
            } finally {
                this.busy = false;
                this.newCheck();
            }
        },
        async forgot() {
            this.busy = true;
            this.refusal = null;
            try {
                await api.auth.password.forgot({ email: this.form.email.trim(), turnstileToken: this.turnstile });
                this.sent(this.form.email.trim(), 'reset');
            } catch (error) {
                this.refuse(error);
            } finally {
                this.busy = false;
                this.newCheck();
            }
        },
        async resendVerification() {
            await this.resend('verify', this.form.email.trim());
        },
        /** The link again, after the wait (a minute). */
        async resend(kind = this.sentKind, email = this.sentTo) {
            this.busy = true;
            try {
                const { data } = kind === 'reset'
                    ? await api.auth.password.forgot({ email, turnstileToken: this.turnstile })
                    : await api.auth.verification.resend({ email, turnstileToken: this.turnstile, doneLessons: await doneLessons(), ...intendedField(this.next) });
                this.refusal = null;
                this.refusalError = null;
                this.sent(email, kind, kind === 'verify' && data?.code === true);
                this.keepWaiting();
                toast(t('auth.sent.again'));
            } catch (error) {
                this.refuse(error);
            } finally {
                this.busy = false;
                this.newCheck();
            }
        },
        /** The sign-up's code, to be asked for again if the page is loaded again. */
        keepWaiting() {
            tabStorage.set('stackapella.next', this.next);
            tabStorage.set(WAITING, this.canCode ? JSON.stringify({ email: this.sentTo, at: Date.now(), mode: this.mode }) : '');
        },
        stopWaiting() {
            tabStorage.set(WAITING, '');
            this.sentTo = null;
            this.refusal = null;
            this.refusalError = null;
        },
        /** The code was used already (its link, opened somewhere): the account is there to sign in to. */
        signInInstead() {
            const email = this.sentTo;
            this.stopWaiting();
            this.form.email = email;
            this.form.password = '';
            this.setMode('signin');
        },
        /** Only digits stay in the box, "123 456" pasted too; the sixth checks it. */
        typeCode(event) {
            const digits = this.busy ? this.code : codeDigits(event.target.value); // one check at a time
            event.target.value = digits;
            if (digits === this.code) return;
            this.code = digits;
            if (digits.length < 6) this.codeError = null;
            else this.checkCode();
        },
        /** The email's code: signed in here, and straight back to where the sign-up was for, with no page between. */
        async checkCode() {
            if (this.busy || this.code.length !== 6 || this.code === this.codeTried) return;
            this.busy = true;
            this.codeError = null;
            this.refusal = null;
            this.refusalError = null;
            try {
                const answer = await api.auth.verifyCode(this.code);
                signedIn(answer.data);
                this.next = afterVerify(this.next, answer.intended);
                if (!this.fromFlight && !this.next?.startsWith('/learn/')) toast(t('auth.verified.body')); // a flight says itself that it's in their account; the lesson that needed one opens, and the message lay over its title
                this.go();
            } catch (error) {
                if (error instanceof ApiError && error.code === 'code_used' && (await this.signedInAlready())) return;
                const left = error instanceof ApiError && error.code === 'code_wrong' ? error.body?.triesLeft ?? 0 : null;
                if (left !== null) this.codeError = left <= 2 ? t('auth.code.wrongFew', { count: left }) : t('auth.code.wrong');
                else if (error instanceof ApiError && error.code === 'code_ended') this.codeError = t('auth.code.ended');
                else this.refuse(error);
                if (error instanceof ApiError && ['code_wrong', 'code_ended', 'code_used'].includes(error.code)) this.codeTried = this.code;
                if (this.codeError) this.$nextTick(() => {
                    this.$refs.code?.focus();
                    this.$refs.code?.select();
                });
            } finally {
                this.busy = false;
            }
        },
        /** The email's link, opened in this same browser first, signed them in: on they go. */
        async signedInAlready() {
            const me = await api.account.show().then((answer) => answer.data, () => null); // signed out here: the usual case, said on the page
            if (!me || me.email?.toLowerCase() !== this.sentTo.toLowerCase()) return false;
            signedIn(me);
            this.go();
            return true;
        },
        sent(email, kind, canCode = false, wait = RESEND_SECONDS) {
            this.sentTo = email;
            this.sentKind = kind;
            this.canCode = canCode;
            this.code = '';
            this.codeError = null;
            this.codeTried = null;
            this.wait = wait;
            clearInterval(this.waitTimer);
            this.waitTimer = setInterval(() => {
                this.wait = Math.max(0, this.wait - 1);
                if (!this.wait) clearInterval(this.waitTimer);
            }, 1000);
        },
        async reset() {
            this.busy = true;
            this.errors = null;
            this.refusal = null;
            try {
                const { data } = await api.auth.password.reset({ token: this.token, email: this.linkEmail, password: this.form.password });
                signedIn(data, 'password');
                toast(t('auth.reset.done'));
                this.go();
            } catch (error) {
                this.refuse(error);
            } finally {
                this.busy = false;
                this.newCheck();
            }
        },
        async useLink(request, done, extra = {}) {
            if (!this.token) {
                this.refusal = t(REFUSED.link_expired);
                return;
            }
            this.busy = true;
            try {
                const answer = await request(extra);
                const { data } = answer;
                this.confirming = null;
                if (done === 'reverted') {
                    this.revertedEmail = data.email;
                    account.me = null; // every session ended, this one too
                } else {
                    signedIn(data);
                }
                // On to the page the sign-up was for (the course wall's lesson): this tab's own next, else the path the
                // server kept with the link, as the email's link opens in a new tab (auth.verify's `intended`).
                if (done === 'verified') this.next = afterVerify(this.next, answer.intended);
                // Verified in another browser than the one that signed up: the account starts fresh, so
                // its name and age are asked again (contract/api.md, auth.verify).
                if (done === 'verified' && !data.name) {
                    this.intended = this.next;
                    this.profile = true;
                    return;
                }
                this.done = done;
            } catch (error) {
                if (this.askFirst(error, () => this.useLink(request, done, { confirm: true }))) return;
                this.refuse(error);
            } finally {
                this.busy = false;
                this.$nextTick(() => this.$refs.heading?.focus());
            }
        },
        /**
         * A link for another account than this browser's, or asked for in another browser: the server
         * answers 409 confirm_sign_in without using it up, and the person says yes first. True when asked.
         */
        askFirst(error, again) {
            if (!(error instanceof ApiError && error.code === 'confirm_sign_in')) return false;
            this.confirming = { email: error.body?.email ?? '', again };
            return true;
        },
        async confirmSignIn() {
            const again = this.confirming?.again;
            if (again) await again();
        },
        /** Sign in by email: the link signs in (or makes the account), then on to where it was for. */
        async openLink(extra = {}) {
            if (!this.token) {
                this.linkProblem = 'expired';
                return;
            }
            this.busy = true;
            try {
                const answer = await api.auth.link.open(this.token, extra);
                this.confirming = null;
                signedIn(answer.data, 'email');
                this.intended = safeNext(answer.intended);
                if (answer.needsProfile) {
                    this.form.name = answer.data.name ?? '';
                    this.profile = true;
                } else {
                    navigate(this.intended, { replace: true });
                }
            } catch (error) {
                if (this.askFirst(error, () => this.openLink({ confirm: true }))) return;
                if (error instanceof ApiError && error.code === 'link_used') this.linkProblem = 'used';
                else if (error instanceof ApiError && error.code === 'link_expired') this.linkProblem = 'expired';
                else this.refuse(error);
            } finally {
                this.busy = false;
                this.$nextTick(() => this.$refs.heading?.focus());
            }
        },
        /** A new account from a link: its name and when they were born, then on. */
        async saveProfile() {
            this.busy = true;
            this.errors = null;
            this.refusal = null;
            this.refusalError = null;
            try {
                const { data } = await api.account.update({ name: this.form.name.trim(), birthMonth: this.form.birthMonth, birthYear: this.form.birthYear });
                signedIn(data);
                navigate(this.intended, { replace: true });
            } catch (error) {
                this.refuse(error);
            } finally {
                this.busy = false;
            }
        },
        /** After the undo link: a reset link to the restored address, in one tap. */
        async choosePassword() {
            this.form.email = this.revertedEmail;
            this.done = null;
            await this.forgot();
        },
        /** On to where the person was going (onward). */
        go() {
            const to = this.onward;
            tabStorage.set('stackapella.next', '');
            tabStorage.set('stackapella.early', ''); // used: the account is made
            tabStorage.set(WAITING, '');
            navigate(to); // a beta invite stays in the tab until the beta page has accepted it
        },
    },
};
