// Settings (docs/backend-plan.md, "Settings"): the profile (name, handle, bio, avatar, the X and
// Bluesky handles), the email (re-verified on change), the password, the sign-in methods, Download
// my data, signing out (here or everywhere), and deleting the account. A change that needs a
// recent sign-in says so, with the way to sign in again.

import { ThemeSwitch } from '../components/appearance.js';
import { setGlobal } from '../game/modules.js';
import { InitialsRow } from '../components/initials.js';
import { rewards, setRewards } from '../stores/appearance.js';
import { api, ApiError } from '../api.js';
import { langCookie } from '../public/lang-menu.js';
import { catalogue, loadCatalogue } from '../stores/catalogue.js';
import { songTitle } from '../song-titles.js';
import { chooseLanguage, coverage, formatDate, formatNumber, formatWait, locale, t, tk } from '../i18n.js';
import { chooseNaming, naming, NAMINGS, namingSample, nameNote, noteNames } from '../note-names.js';
import { RangeDialog } from '../components/dialogs.js';
import { navigate } from '../router.js';
import { initials } from '../initials.js';
import { account, accountGone, loadAccount, loadAuthConfig, providerSignIn, selfHosted, signOut } from '../stores/account.js';
import { mayReload, notSaved } from '../stores/session-live.js';
import { Field, Notice, StatusChip } from '../components/form.js';
import { AppScreen } from '../components/page.js';
import { Icon, Logo } from '../components/icon.js';
import { InstallRow } from '../components/install.js';
import { Modal, toast } from '../components/ui.js';
import { anySkipped, askAgain, confirmAction } from '../components/confirm.js';
import { SavedVoiceRow } from '../own-choir.js';
import { clearRange, learning, loadLearning, restartCourse, undoRestart } from '../stores/learning.js';
import { formatBytes, SyncStatus } from '../components/cloud.js';
import { appearanceSummary } from '../components/appearance.js';
import { Switch } from '../components/controls.js';
import { answerNews, newsEmails } from '../news-emails.js';
import { playAlongOffered, setPlay } from '../play-along.js';
import { prefs } from '../stores/prefs.js';
import { chooseVoices, spokenKnown } from '../voice-clips.js';

import { deleteEverythingHere, deviceSummary } from '../device.js';
import { signInTo, signUpFor } from '../components/account-wall.js';
import { ideas, ideasOpen } from '../stores/ideas.js';
import { setNotes, voiceCare } from '../voice-day.js';
import { local, session } from '../storage.js';
import { publicSiteUrl, siteHomeUrl } from '../hosts.js';
import { aiOn, aiOptional } from '../ai-choice.js';
import { loadOwnChoir, ownChoir, ownChoirOn, savedVoice } from '../own-choir-state.js';
import { count } from '../usage.js';
import { contactPath } from '../feedback.js';
import { badgeOffered, loadBilling, plan, setBadge } from '../stores/plan.js';
import { EarlyAccessRow, earlyOffered } from '../components/early-access.js';
import { EMAILED_AT, EmailedNote } from '../components/emailed-note.js';
import { forgetTyped, keepTyped, typedIn } from '../typed.js';

const AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_SIDE = 3000;
const METHODS = { google: tk('settings.methods.google'), apple: tk('settings.methods.apple'), password: tk('settings.methods.password') };
const HANDLE_REASONS = { taken: tk('settings.handle.taken'), reserved: tk('settings.handle.reserved'), invalid: tk('settings.handle.invalid') };
// The legal pages on our site, as its footer lists them (the finish-line audit, 2026-11-13: the app linked to none).
const LEGAL = [
    { word: tk('settings.legal.terms'), path: '/legal/terms' },
    { word: tk('settings.legal.privacy'), path: '/legal/privacy' },
    { word: tk('settings.legal.guidelines'), path: '/legal/community-guidelines' },
    { word: tk('settings.legal.accessibility'), path: '/legal/accessibility' },
];
const EXPORT = { none: null, preparing: tk('settings.export.preparing'), ready: tk('settings.export.ready'), failed: tk('settings.export.failed') };

/** A photo's size from an image element (it reads the size without keeping a decoded copy). */
function imageSize(file) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            resolve({ width: image.naturalWidth, height: image.naturalHeight });
            URL.revokeObjectURL(url);
        };
        image.onerror = () => {
            resolve(null);
            URL.revokeObjectURL(url);
        };
        image.src = url;
    });
}

/** What a refusal means here; null when the screen shows it on its fields. */
function refusalText(error) {
    if (!(error instanceof ApiError)) return t('settings.failed');
    if (error.code === 'validation_failed') return null;
    if (error.code === 'recent_sign_in_required') return t('settings.signInAgainFirst');
    if (error.code === 'last_method') return t('settings.methods.last');
    if (error.code === 'offline') return t('common.offline');
    // A limit with its wait (a new name or a hidden profile: ten a day) says how long; else a moment.
    if (error.code === 'rate_limited') return error.retryAfter ? t('auth.error.waitFor', { wait: formatWait(error.retryAfter) }) : t('auth.error.wait');
    return t('settings.failed');
}

// The licence's credit names the site as written, in every language.
const RESTORED = 'stackapella.restored'; // a restore's counts, shown once the app has reloaded with them
const CREDIT_SITE = 'stackapella.com'; // i18n-ignore: an address

// The sections, in order (87.png), and their names.
/** Settings' email switches, in the server's order (MailKinds::OFFABLE): each [title, one line]. */
const EMAIL_KINDS = ['signIn', 'lessons', 'choir', 'ideas', 'requests', 'billing', 'notices'];
const EMAIL_WORDS = {
    signIn: [tk('settings.emails.signIn.title'), tk('settings.emails.signIn.hint')],
    lessons: [tk('settings.emails.lessons.title'), tk('settings.emails.lessons.hint')],
    choir: [tk('settings.emails.choir.title'), tk('settings.emails.choir.hint')],
    ideas: [tk('settings.emails.ideas.title'), tk('settings.emails.ideas.hint')],
    requests: [tk('settings.emails.requests.title'), tk('settings.emails.requests.hint')],
    billing: [tk('settings.emails.billing.title'), tk('settings.emails.billing.hint')],
    notices: [tk('settings.emails.notices.title'), tk('settings.emails.notices.hint')],
};
const SECTIONS = ['learning', 'choir', 'ai', 'sound', 'settings-account'];
const SECTION_WORDS = { learning: tk('settings.nav.learning'), choir: tk('settings.nav.choir'), ai: tk('settings.nav.ai'), sound: tk('settings.nav.sound'), 'settings-account': tk('settings.nav.accountDevice') };

export const SettingsView = {
    components: { EarlyAccessRow, EmailedNote, RangeDialog, SavedVoiceRow, InstallRow, InitialsRow, AppScreen, ThemeSwitch, Field, Notice, StatusChip, Icon, Logo, Modal, SyncStatus, Switch },
    data: () => ({
        checkingRange: false, // the range check, open from Your range
        notices: 0, // statements of reasons about this account (views/notices.js): a row only when there are any
        hereSongs: null, // a guest's songs on this device (the Settings card's tally)
        backup: null, // 'making' or 'restoring' a backup file, while it runs
        restarting: false,
        avatarFailed: null, // the photo URL that wouldn't load: the letter shows instead
        profile: null,
        profileFrom: null, // the account values the form was last filled with
        handleCheck: null,
        email: { address: '', password: '' },
        password: { current: '', next: '' },
        exportState: null,
        confirmDelete: false,
        deleting: false, // it's taking more than a moment
        left: null, // before the account is deleted: { songs, unknown }, its songs that aren't all on this device, as they've been told
        deleteText: '',
        deletePassword: '',
        busy: null, // which section is saving
        errors: {},
        notice: {}, // section -> a refusal in words
        refusals: {}, // section -> the refusal itself (to offer signing in again)
        config: null,
        skipping: anySkipped(), // some confirmations turned off on this device
        usage: null, // the storage meter's
        emailed: Object.keys(EMAILED_AT).find((kind) => location.hash === `#${kind}`) ?? null, // opened from the account's email: which place it's for
        editing: null, // 'email' or 'password': its change open under its row
        section: 'learning', // the group in view, marked in the sidebar
    }),
    setup: () => ({ EMAILED_AT, newsEmails, initials, badgeOffered, earlyOffered, EMAIL_WORDS, spokenKnown, chooseVoices, playAlongOffered, setPlay, aiOn, aiOptional, ownChoirOn, siteHomeUrl, voiceCare, setNotes, ideas, learning, prefs, account, locale, noteNames, NAMINGS, LEGAL, chooseNaming, METHODS, HANDLE_REASONS, EXPORT, formatDate, formatBytes, SECTIONS, SECTION_WORDS, appearanceSummary, selfHosted, CREDIT_SITE, rewards, setRewards }),
    template: `
        <AppScreen :title="t('settings.title')" back="/" measure="" data-ui="screen" class="bg-ink" bare scene="sky" data-pa-settings>
            <!-- How it looks is the header's Theme button, here as on every screen (Hillel's call). -->
            <template #aside><ThemeSwitch /></template>
                <div class="mt-4 flex flex-col gap-6 md:mt-6 md:flex-row md:gap-8">
                    <!-- The sections (87.png): on a wide screen, beside them; the one in view marked -->
                    <div class="shrink-0 self-start md:sticky md:top-6 md:w-56" data-settings-side>
                    <h1 class="t-title-lg text-cream">{{ t('settings.title') }}</h1>
                    <nav v-if="account.me && profile" class="mt-4 hidden md:block" :aria-label="t('settings.title')">
                        <ul class="space-y-1">
                            <li v-for="key in navSections" :key="key"><a :href="'#' + key" class="block rounded-xl px-3 py-2 text-sm font-semibold transition" :class="section === key ? 'bg-raised text-cream' : 'text-muted hover:text-cream'" :aria-current="section === key ? 'true' : null" @click.prevent="jump(key)">{{ t(SECTION_WORDS[key]) }}</a></li>
                        </ul>
                    </nav>
                    </div>
                    <!-- From 900 px the sections fill the row beside their nav (Hillel's width design), not a column with the right
                         left empty; below it, as before. -->
                    <div class="flex min-w-0 max-w-2xl flex-1 flex-col gap-8 min-[900px]:max-w-none" data-settings-sections>
                <p v-if="!account.loaded" class="text-muted" role="status">{{ t('settings.loading') }}</p>
                <!-- A guest (docs/account-nudges-plan.md, card D): what's on this device, what an account adds, and the way in. -->
                <section v-else-if="!account.me" class="card space-y-4 p-5 md:p-6" aria-labelledby="guest-heading" data-guest-settings>
                    <h2 id="guest-heading" class="text-lg font-semibold text-cream">{{ t('settings.guest.title') }}</h2>
                    <p class="text-cream" data-guest-tally>{{ guestTally }}</p>
                    <p class="text-muted">{{ t('settings.guest.adds') }}</p>
                    <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
                        <a :href="signUp" class="btn-primary" data-wall-sign-up @click.prevent="navigate(signUp)">{{ t('wrap.makeAccount') }}</a>
                        <a :href="signIn" class="link tap-44 text-sm" data-wall-sign-in @click.prevent="navigate(signIn)">{{ t('wall.haveAccount') }}</a>
                    </div>
                    <!-- Hillel's answer 3: an account-free way to keep it all, quiet under the way in. -->
                    <div class="space-y-1 border-t border-line pt-4" data-backup>
                        <p class="text-sm text-muted">{{ t('settings.guest.backupWhy') }}</p>
                        <div class="flex flex-wrap items-center gap-x-5">
                            <button type="button" class="link tap-44 text-sm" :disabled="backup !== null" data-backup-download @click="downloadBackup">{{ backup === 'making' ? t('settings.guest.backupMaking') : t('settings.guest.backup') }}</button>
                            <label class="link tap-44 inline-flex cursor-pointer items-center text-sm" data-backup-restore>{{ backup === 'restoring' ? t('settings.guest.restoring') : t('settings.guest.restore') }}<input type="file" accept=".zip,application/zip" class="sr-only" :disabled="backup !== null" @change="restoreFrom"></label>
                        </div>
                    </div>
                </section>
                <!-- Grouped by goal (the consultant's UX review, item 7): Learning, Choir and groups, Sound and voice care, Account and
                     device. Each group is one stop in the side nav; the old sections keep their ids inside them. -->
                <div v-if="account.loaded" id="learning" class="scroll-mt-6 space-y-4" data-section data-group="learning" aria-labelledby="learning-heading">
                    <h2 id="learning-heading" class="t-section">{{ t('settings.nav.learning') }}</h2>
                <section id="practice" class="space-y-3" aria-labelledby="practice-heading">
                    <h3 id="practice-heading" class="sr-only">{{ t('settings.nav.practice') }}</h3>
                    <div class="card divide-y divide-line overflow-hidden">
                        <!-- Language and Note names (docs/languages-plan.md): once a language besides English is switched on
                             (Admin > Settings > Switches), or one was opened by ?lang= to check a draft. -->
                        <template v-if="languagesShown">
                            <label class="flex flex-wrap items-center justify-between gap-4 p-5" data-language><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('settings.language.title') }}</span><span class="block text-sm text-muted" data-language-hint>{{ languageHint }}</span></span>
                                <select class="input w-auto" :value="locale.lang" @change="pickLanguage($event.target.value)"><option v-for="lang in languages" :key="lang" :value="lang" :lang="lang" translate="no">{{ languageName(lang) }}</option></select>
                            </label>
                            <label class="flex flex-wrap items-center justify-between gap-4 p-5" data-note-names><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('settings.noteNames.title') }}</span><span class="block text-sm text-muted">{{ t('settings.noteNames.hint') }}</span></span>
                                <select class="input w-auto" :value="noteNames.choice" @change="chooseNaming($event.target.value)"><option v-for="n in NAMINGS" :key="n" :value="n">{{ namingLabel(n) }}</option></select>
                            </label>
                        </template>
                        <!-- Stars and badges (docs/one-look-ux.md, section 2): the one switch for stars, XP, badges and leaderboards; on
                             until turned off, signed in or not. First of the rows about singing. -->
                        <div class="p-5" data-settings-rewards><Switch :on="rewards()" :label="t('settings.rewards.title')" :hint="t('settings.rewards.hint')" @change="setRewards" /></div>
                        <!-- Your range (Hillel, 2026-11-22: "when my range is set I don't see an option to reset it"): what's kept,
                             Check my range again (the range check; its answer replaces the old), and a quiet Clear my range. -->
                        <div class="flex flex-wrap items-center justify-between gap-4 p-5" data-settings-range>
                            <div class="min-w-0 flex-1">
                                <p class="font-semibold text-cream">{{ t('settings.range.title') }}</p>
                                <p class="text-sm text-muted" data-settings-range-value>{{ rangeLine }}</p>
                                <button v-if="learning.progress.range" type="button" class="link-quiet inline-flex min-h-11 items-center text-sm" data-settings-range-clear @click="clearMyRange">{{ t('settings.range.clear') }}</button>
                            </div>
                            <button type="button" class="btn-secondary btn-sm shrink-0 rounded-full" data-settings-range-check @click="checkingRange = true">{{ learning.progress.range ? t('settings.range.again') : t('settings.range.check') }}</button>
                        </div>
                        <!-- I play (docs/play-along-plan.md, section 3 item 1): chord shapes over the words for an instrument; off
                             (Just singing) by default, and only while the play_along switch is on. Left-handed under a chosen one. -->
                        <div v-if="playAlongOffered()" class="space-y-3 p-5" data-settings-play>
                            <label class="flex flex-wrap items-center justify-between gap-4"><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('settings.play.title') }}</span><span class="block text-sm text-muted">{{ t('settings.play.hint') }}</span></span>
                                <select class="input w-auto" :value="prefs.play?.instrument ?? ''" data-settings-play-instrument @change="setPlay($event.target.value || null)">
                                    <option value="">{{ t('settings.play.none') }}</option>
                                    <option value="guitar">{{ t('settings.play.guitar') }}</option>
                                    <option value="ukulele">{{ t('settings.play.ukulele') }}</option>
                                    <option value="baritone">{{ t('settings.play.baritone') }}</option>
                                </select>
                            </label>
                            <Switch v-if="prefs.play?.instrument" row :on="!!prefs.play.leftHanded" :label="t('settings.play.leftHanded')" data-settings-play-left @change="(on) => setPlay(prefs.play.instrument, { leftHanded: on })" />
                        </div>
                        <div class="flex flex-wrap items-center justify-between gap-4 p-5" data-restart>
                            <div class="min-w-0 flex-1"><p class="font-semibold text-cream">{{ t('settings.course.restart') }}</p><p class="text-sm text-muted">{{ learning.undoUntil ? t('settings.course.restartedUntil', { date: formatDate(learning.undoUntil, { day: 'numeric', month: 'long' }) }) : (rewards() ? t('settings.course.restartHint') : t('settings.course.restartHintSerious')) }}</p></div>
                            <button v-if="learning.undoUntil" type="button" class="btn-secondary btn-sm shrink-0" :disabled="restarting" @click="undoRestartCourse">{{ t('common.undo') }}</button>
                            <button v-else type="button" class="btn-secondary btn-sm shrink-0" :disabled="restarting || !Object.keys(learning.progress.lessons ?? {}).length" @click="restartCourseAsk">{{ t('settings.course.startOver') }}</button>
                        </div>
                        <label class="flex flex-wrap items-center justify-between gap-4 p-5" data-sing-way><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('settings.device.singWay') }}</span><span class="block text-sm text-muted">{{ t('settings.device.singWayHint') }}</span></span>
                            <select v-model="prefs.singWay" class="input w-auto"><option :value="null">{{ t('settings.device.singWayAsk') }}</option><option value="parts">{{ t('settings.device.singWayParts') }}</option><option value="whole">{{ t('settings.device.singWayWhole') }}</option></select>
                        </label>
                        <div v-if="skipping" class="flex items-center justify-between gap-4 p-5"><p class="min-w-0 text-sm text-muted">{{ t('settings.device.skipping') }}</p><button type="button" class="btn-secondary btn-sm shrink-0" @click="askAgain">{{ t('settings.device.askAgain') }}</button></div>
                        <a v-if="account.me" href="/settings/reminders" class="flex items-center justify-between gap-4 p-5 hover:bg-raised/50" @click.prevent="navigate('/settings/reminders')"><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('reminders.title') }}</span><span class="block text-sm text-muted">{{ t('reminders.settingsHint') }}</span></span><Icon name="chevron" :size="18" class="shrink-0 -rotate-90 text-muted rtl:rotate-90" /></a>
                        <!-- A warm-up for students (docs/warmup-builder-plan.md): made here, shared as a link; no account needed. -->
                        <a href="/warmup" class="flex items-center justify-between gap-4 p-5 hover:bg-raised/50" data-make-warmup @click.prevent="navigate('/warmup')"><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('warmup.make.title') }}</span><span class="block text-sm text-muted">{{ t('warmup.make.settingsHint') }}</span></span><Icon name="chevron" :size="18" class="shrink-0 -rotate-90 text-muted rtl:rotate-90" /></a>
                        <!-- The free tools on our site (docs/retention-plan.md, idea 7: "the app never links to the tools"): one row. -->
                        <a :href="toolsUrl" class="flex items-center justify-between gap-4 p-5 hover:bg-raised/50" data-free-tools @click="toolsOpened"><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('settings.tools.title') }}</span><span class="block text-sm text-muted">{{ t('settings.tools.hint') }}</span></span><Icon name="chevron" :size="18" class="shrink-0 -rotate-90 text-muted rtl:rotate-90" /></a>
                        <!-- Class codes for teachers (docs/school-offer-plan.md): Plus for a year for their students; adults only. -->
                        <a v-if="config?.schools && account.me && account.me.isAdult !== false" href="/settings/classes" class="flex items-center justify-between gap-4 p-5 hover:bg-raised/50" data-class-codes @click.prevent="navigate('/settings/classes')"><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('school.classes.title') }}</span><span class="block text-sm text-muted">{{ t('school.settings.teacherHint') }}</span></span><Icon name="chevron" :size="18" class="shrink-0 -rotate-90 text-muted rtl:rotate-90" /></a>
                    </div>
                </section>
                </div>

                <!-- Choir groups, and then AI voices as a section of its own (the whole-app UX review's ★2, Hillel, 2026-11-29: one
                     name per kind of choir; the one section had mixed the AI choir with choir groups). The same rows as before. -->
                <section v-if="account.me" id="choir" class="scroll-mt-6 space-y-3" data-section data-group="choir" aria-labelledby="choir-heading">
                    <h2 id="choir-heading" class="t-section">{{ t('settings.nav.choir') }}</h2>
                    <div class="card divide-y divide-line overflow-hidden">
                        <a v-if="account.me" href="/groups" class="flex items-center justify-between gap-4 p-5 hover:bg-raised/50" @click.prevent="navigate('/groups')"><span class="min-w-0"><span class="block font-semibold text-cream">{{ t('groups.title') }}</span><span class="block text-sm text-muted">{{ t('groups.settingsHint') }}</span></span><Icon name="chevron" :size="18" class="shrink-0 -rotate-90 text-muted rtl:rotate-90" /></a>
                    </div>
                </section>

                <!-- AI voices: the AI switch, the choir email, the voice kept for an AI choir, and Lend your voice. -->
                <section v-if="aiShown" id="ai" class="scroll-mt-6 space-y-3" data-section data-group="ai" aria-labelledby="ai-heading">
                    <h2 id="ai-heading" class="t-section">{{ t('settings.nav.ai') }}</h2>
                <!-- AI features (docs/ai-optional-plan.md, decision 3): one switch for every AI feature; off, real voices and the
                     practice voice only. Not asked yet counts as on. Off with AI choir songs kept: they're kept, and it says so. -->
                <!-- Under 18 by the account's band: AI is never on (the server's AiChoice::aiOn), so the switch shows off and can't change. -->
                <div v-if="aiOptional()" class="card py-3 pe-3 ps-5" data-ai-features>
                    <Switch :on="aiOn()" :label="t('settings.ai.title')" :hint="!aiOn() ? t('settings.ai.hintOff') : account.me?.isAdult === false ? t('settings.ai.hintOnMinor') : t('settings.ai.hintOn')" :disabled="busy === 'ai' || account.me?.ageBand === 'u18'" @change="setAi" />
                    <p v-if="!aiOn() && keptAiSongs" class="t-hint mt-2 pe-2" data-ai-kept>{{ t('settings.ai.kept', { count: keptAiSongs }) }}</p>
                </div>
                <!-- Hear yourself as a choir (js/own-choir.js): the voice kept for their next songs, and Delete; only while one is kept and AI is on. -->
                <SavedVoiceRow v-if="account.me && aiOn()" />
                <!-- Lend your voice (docs/lend-your-voice-plan.md): no new tab, a row here, while its switch is on -->
                <a v-if="account.me && account.config?.lendVoice && aiOn()" href="/voices" class="card-interactive flex items-center gap-4 p-5" data-lend-voice @click.prevent="navigate('/voices')">
                    <span class="grid size-10 shrink-0 place-items-center rounded-full bg-raised text-cream" aria-hidden="true"><Icon name="mic" :size="20" /></span>
                    <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ t('voices.title') }}</span><span class="block text-sm text-muted">{{ t('voices.settingsHint') }}</span></span>
                    <Icon name="arrow" :size="18" class="text-muted" />
                </a>
                </section>

                <!-- Sound and voice care: this device's sounds and the voice care notes. -->
                <section v-if="account.loaded" id="sound" class="scroll-mt-6 space-y-3" data-section data-group="sound" aria-labelledby="sound-heading">
                    <h2 id="sound-heading" class="t-section">{{ t('settings.nav.sound') }}</h2>
                    <div class="card divide-y divide-line overflow-hidden">
                        <div class="py-3 pe-3 ps-5" data-sounds><Switch :on="prefs.sounds" :label="t('settings.device.sounds')" :hint="(rewards() ? t('settings.device.soundsHint') : t('settings.device.soundsHintSerious'))" @change="(on) => (prefs.sounds = on)" /></div>
                        <!-- A lesson's spoken lines (docs/human-voice-plan.md), once there's one to hear. -->
                        <div v-if="spokenKnown()" class="py-3 pe-3 ps-5" data-spoken-auto><Switch :on="prefs.voices !== false" :label="t('settings.device.spoken')" :hint="t('settings.device.spokenHint')" @change="(on) => chooseVoices(on, 'settings')" /></div>
                        <!-- Voice care (docs/voice-care-plan.md): the 20 and 40 minute notes, on by default; the cool-down stays either way. -->
                        <div class="py-3 pe-3 ps-5" data-voice-notes><Switch :on="voiceCare.notesOn" :label="t('voiceCare.settingsTitle')" :hint="t('voiceCare.settingsHint')" @change="setNotes" /></div>
                    </div>
                </section>

                <!-- Account and device: the profile, sign-in, plan, your data, this device; the notices and Contact us. -->
                <div v-if="account.loaded" id="settings-account" class="scroll-mt-6 space-y-6" data-section data-group="settings-account" aria-labelledby="settings-account-heading">
                    <h2 id="settings-account-heading" class="t-section">{{ t('settings.nav.accountDevice') }}</h2>
                    <!-- Contact us first in the group (feedback2; docs/feedback-plan.md): the way to us, found without a scroll. -->
                    <a v-if="feedback2" :href="contactHref" class="card-interactive flex items-center gap-4 p-5" data-contact-row data-contact-top @click.prevent="navigate(contactHref)">
                        <span class="grid size-10 shrink-0 place-items-center rounded-full bg-raised text-cream" aria-hidden="true"><Icon name="info" :size="20" /></span>
                        <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ t('contact.title') }}</span><span class="block text-sm text-muted">{{ t('contact.hint') }}</span></span>
                        <Icon name="arrow" :size="18" class="text-muted" />
                    </a>
                <template v-if="account.me && profile">
                    <!-- Profile -->
                    <form id="profile" ref="profile" class="card scroll-mt-6 space-y-5 p-5 md:p-6" @submit.prevent="saveProfile" :aria-label="t('settings.nav.profile')">
                        <div class="flex items-center gap-4">
                            <!-- A photo that won't load (offline, or gone from the store) shows the letter, as Home does. -->
                            <img v-if="account.me.avatarUrl && avatarFailed !== account.me.avatarUrl" :src="account.me.avatarUrl" alt="" class="size-14 rounded-full object-cover" data-avatar @error="avatarFailed = account.me.avatarUrl" />
                            <span v-else class="bubble bubble-lg grid size-14 place-items-center text-xl font-bold" aria-hidden="true" data-avatar>{{ initials(account.me.name) }}</span>
                            <div class="min-w-0 space-y-1.5">
                                <p class="truncate font-semibold text-cream" translate="no">{{ account.me.name }}</p>
                                <div class="flex flex-wrap gap-2">
                                    <label class="btn-secondary btn-sm cursor-pointer">{{ t('settings.avatar.choose') }}<input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" @change="avatar" /></label>
                                    <button v-if="account.me.avatarUrl" type="button" class="btn-ghost btn-sm" @click="removeAvatar">{{ t('settings.avatar.remove') }}</button>
                                </div>
                            </div>
                        </div>
                        <div class="grid gap-4 sm:grid-cols-2">
                            <Field :label="t('auth.name')" :help="account.me.betaSinger ? t('settings.nameCredit') : ''" :error="errors.name" required v-slot="f">
                                <input :id="f.id" v-model="profile.name" maxlength="80" required class="input" autocomplete="name" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                            </Field>
                            <Field :label="t('settings.handle.label')" :help="handleHelp" :error="errors.handle" v-slot="f">
                                <input :id="f.id" v-model="profile.handle" maxlength="30" class="input" autocomplete="username" spellcheck="false" :aria-describedby="f.describedby" :aria-invalid="f.invalid" @input="checkHandle" />
                            </Field>
                        </div>
                        <Field :label="t('settings.bio')" :count="t('settings.bioCount', { count: formatNumber((profile.bio || '').length), max: formatNumber(300) })" :error="errors.bio" v-slot="f">
                            <textarea :id="f.id" v-model="profile.bio" rows="3" maxlength="300" class="input" :aria-describedby="f.describedby" :aria-invalid="f.invalid"></textarea>
                        </Field>
                        <div class="grid gap-4 sm:grid-cols-2">
                            <Field :label="t('settings.bluesky')" :error="errors.blueskyHandle" v-slot="f">
                                <input :id="f.id" v-model="profile.blueskyHandle" class="input" spellcheck="false" :aria-describedby="f.describedby" />
                            </Field>
                            <Field :label="t('settings.x')" :error="errors.xHandle" v-slot="f">
                                <input :id="f.id" v-model="profile.xHandle" class="input" spellcheck="false" :aria-describedby="f.describedby" />
                            </Field>
                        </div>
                        <p class="t-hint">{{ t('settings.profileNote') }}</p>
                        <Notice v-if="notice.profile" tone="bad">{{ notice.profile }}</Notice>
                        <!-- The worldwide boards (components/boards.js): 18 and over, saved at once -->
                        <div class="divide-y divide-line rounded-2xl border border-line" data-profile-rows>
                            <!-- Hide profile (contract: account.update hideProfile): saved at once; it never stops sharing or recording. -->
                            <div class="py-2 pe-2 ps-4" data-hide-profile><Switch :on="!!account.me.hideProfile" :label="t('settings.hide.title')" :hint="t('settings.hide.hint')" :disabled="busy === 'hide'" @change="setHidden" /></div>
                            <!-- Show my Plus badge (docs/plus-value-plan.md, feature 11): on by default, saved at once; only for Plus, 18 and
                                 over, while their name shows. Share has the same switch. -->
                            <div v-if="badgeOffered()" class="py-2 pe-2 ps-4" data-plus-badge-row><Switch :on="account.me.showPlusBadge !== false" :label="t('badge.title')" :hint="t('badge.hint')" :disabled="busy === 'badge'" @change="setPlusBadge" /></div>
                            <div v-if="account.me?.isAdult && (rewards() || account.me.boardsGlobal)" class="py-2 pe-2 ps-4" data-boards-global><Switch :on="!!account.me.boardsGlobal" :label="t('boards.settings.title')" :hint="t('boards.settings.hint')" @change="setBoardsGlobal" /></div>
                            <div v-if="rewards()" class="py-2 pe-2 ps-4" data-boards-initials><InitialsRow /></div>
                        </div>
                        <Notice v-if="notice.hide || notice.badge || notice.boards" tone="bad">{{ notice.hide || notice.badge || notice.boards }}</Notice>
                        <button type="submit" class="btn-primary" :disabled="busy === 'profile'">{{ busy === 'profile' ? t('common.saving') : t('common.save') }}</button>
                    </form>

                    <!-- Account and sign-in: each a row, its change opening under it -->
                    <section id="account" class="scroll-mt-6 space-y-3" aria-labelledby="account-heading">
                        <h3 id="account-heading" class="text-lg font-semibold text-cream">{{ t('settings.nav.account') }}</h3>
                        <EmailedNote v-if="emailed === 'password'" kind="password" @everywhere="leave(true)" @other="signInAgain(EMAILED_AT.password)" />
                        <div class="card divide-y divide-line overflow-hidden">
                            <div class="p-5" data-row="email">
                                <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                                    <div class="min-w-0"><p class="t-hint">{{ t('auth.email') }}</p><p class="truncate font-semibold text-cream" translate="no">{{ account.me.email }}</p></div>
                                    <button type="button" class="btn-secondary btn-sm" :aria-expanded="editing === 'email' ? 'true' : 'false'" @click="editing = editing === 'email' ? null : 'email'">{{ t('settings.change') }}</button>
                                </div>
                                <Notice v-if="account.me.pendingEmail" tone="info" class="mt-3">{{ t('settings.email.pending', { email: account.me.pendingEmail }) }}</Notice>
                                <form v-if="editing === 'email'" class="mt-4 space-y-4" @submit.prevent="changeEmail">
                                    <Field :label="t('settings.email.new')" :error="errors.email" v-slot="f">
                                        <input :id="f.id" v-model="email.address" type="email" class="input" autocomplete="email" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                                    </Field>
                                    <Field v-if="account.me.methods.password" :label="t('settings.currentPassword')" :help="t('settings.email.passwordHelp')" :error="errors.password" v-slot="f">
                                        <input :id="f.id" v-model="email.password" type="password" class="input" autocomplete="current-password" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                                    </Field>
                                    <Notice v-if="notice.email" tone="bad">{{ notice.email }} <button v-if="needsSignIn.email" type="button" class="link" @click="signInAgain()">{{ t('settings.signInAgain') }}</button></Notice>
                                    <button type="submit" class="btn-secondary" :disabled="busy === 'email' || !email.address.trim()">{{ t('settings.email.change') }}</button>
                                </form>
                            </div>
                            <div class="p-5" data-row="password">
                                <div class="flex items-center justify-between gap-4">
                                    <div class="min-w-0"><p class="t-hint">{{ t('auth.password') }}</p><p class="font-semibold text-cream">{{ account.me.methods.password ? t('settings.password.isSet') : t('settings.password.notSet') }}</p></div>
                                    <button type="button" class="btn-secondary btn-sm" :aria-expanded="editing === 'password' ? 'true' : 'false'" @click="editing = editing === 'password' ? null : 'password'">{{ account.me.methods.password ? t('settings.change') : t('settings.methods.add') }}</button>
                                </div>
                                <form v-if="editing === 'password'" class="mt-4 space-y-4" @submit.prevent="changePassword">
                                    <p class="text-sm text-muted">{{ account.me.methods.password ? t('settings.password.change') : t('settings.password.add') }}</p>
                                    <Field v-if="account.me.methods.password" :label="t('settings.currentPassword')" :error="errors.currentPassword" v-slot="f">
                                        <input :id="f.id" v-model="password.current" type="password" class="input" autocomplete="current-password" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                                    </Field>
                                    <Field :label="t('auth.newPassword')" :help="t('auth.passwordHelp', { count: config?.passwordMinLength ?? 10 })" :error="errors.passwordNew" v-slot="f">
                                        <input :id="f.id" v-model="password.next" type="password" class="input" autocomplete="new-password" :aria-describedby="f.describedby" :aria-invalid="f.invalid" />
                                    </Field>
                                    <Notice v-if="notice.password" tone="bad">{{ notice.password }} <button v-if="needsSignIn.password" type="button" class="link" @click="signInAgain()">{{ t('settings.signInAgain') }}</button></Notice>
                                    <button type="submit" class="btn-secondary" :disabled="busy === 'password' || !password.next">{{ account.me.methods.password ? t('settings.password.save') : t('settings.password.addButton') }}</button>
                                </form>
                            </div>
                            <div class="p-5">
                                <p class="t-hint">{{ t('settings.methods.title') }}</p>
                                <ul class="mt-2 space-y-1">
                                    <li v-for="(label, method) in METHODS" :key="method" class="flex min-h-11 items-center justify-between gap-3">
                                        <span class="flex items-center gap-2.5" :class="account.me.methods[method] ? 'font-semibold text-cream' : 'text-muted'"><span v-if="account.me.methods[method]" class="pa-coin" aria-hidden="true"><Icon name="check" :size="9" /></span><span v-else class="pa-coin-off" aria-hidden="true"></span>{{ t(label) }}<span class="sr-only"> · {{ account.me.methods[method] ? t('settings.methods.on') : t('settings.methods.off') }}</span></span>
                                        <button v-if="account.me.methods[method]" type="button" class="btn-secondary btn-sm" :disabled="busy === 'methods'" @click="removeMethod(method)">{{ t('settings.methods.remove') }}</button>
                                        <button v-else-if="method !== 'password'" type="button" class="btn-secondary btn-sm" @click="addMethod(method)">{{ t('settings.methods.add') }}</button>
                                    </li>
                                </ul>
                                <Notice v-if="notice.methods" tone="bad" class="mt-3">{{ notice.methods }} <button v-if="needsSignIn.methods" type="button" class="link" @click="signInAgain()">{{ t('settings.signInAgain') }}</button></Notice>
                            </div>
                        </div>
                    </section>

                    <!-- Emails (Hillel, 2026-12-06, after a singer asked us to stop): each kind sent without being asked is a
                         switch, saved at once (account.update emails); what they ask for always comes, and every email's footer
                         has a link to stop its kind. The choir and ideas switches live here now, shown while their feature is. -->
                    <section id="emails" class="scroll-mt-6 space-y-3" aria-labelledby="emails-heading" data-emails>
                        <h3 id="emails-heading" class="text-lg font-semibold text-cream">{{ t('settings.emails.title') }}</h3>
                        <div class="card divide-y divide-line overflow-hidden">
                            <div v-for="kind in emailKinds" :key="kind" class="py-3 pe-3 ps-5" :data-email-kind="kind">
                                <Switch :on="emailOn(kind)" :label="t(EMAIL_WORDS[kind][0])" :hint="t(EMAIL_WORDS[kind][1])" :disabled="busy === 'emails'" @change="setEmail(kind, $event)" />
                            </div>
                            <!-- News, last: the one that's off until they say yes, and shown only where it may be asked (js/news-emails.js). -->
                            <div v-if="newsEmails()" class="py-3 pe-3 ps-5" data-email-kind="news">
                                <Switch :on="newsEmails().on" :label="t('newsEmails.title')" :hint="t('newsEmails.hint')" :disabled="busy === 'emails'" @change="setNews" />
                            </div>
                        </div>
                        <p class="t-hint" data-emails-asked>{{ t('settings.emails.asked') }}</p>
                        <Notice v-if="notice.emails" tone="bad">{{ notice.emails }}</Notice>
                    </section>
                </template>
                <template v-if="account.me && profile">
                    <!-- Plan and storage: the songs as slots, the space as a bar -->
                    <section id="plan" class="scroll-mt-6 space-y-3" aria-labelledby="plan-heading">
                        <h3 id="plan-heading" class="text-lg font-semibold text-cream">{{ t('settings.nav.plan') }}</h3>
                        <div class="card pa-gold space-y-5 p-5">
                            <div class="flex flex-wrap items-start justify-between gap-3">
                                <div class="min-w-0"><p class="font-semibold text-cream">{{ account.me.plan === 'plus' ? t('settings.plan.plusName') : t('settings.plan.freeName') }}</p><p class="text-sm text-muted">{{ selfHosted() ? t('settings.plan.included') : schoolUntil ? t('school.settings.plusUntil', { date: formatDate(schoolUntil) }) : account.me.plan === 'plus' ? t('settings.plan.plus') : t('settings.plan.freeLine') }}</p>
                                    <a v-if="config?.schools && account.me.plan !== 'plus' && !selfHosted()" href="/class" class="link mt-1 inline-flex min-h-6 items-center text-sm" data-have-code @click.prevent="navigate('/class')">{{ t('school.settings.haveCode') }}</a></div>
                                <a v-if="!selfHosted() && !schoolUntil" href="/plus?from=settings" class="btn-secondary btn-sm shrink-0" @click.prevent="navigate('/plus?from=settings')"><Icon v-if="account.me.plan !== 'plus'" name="starFilled" :size="16" class="pa-star" />{{ account.me.plan === 'plus' ? t('plus.manage') : t('settings.plan.seePlus') }}</a>
                            </div>
                            <!-- Try new features early (docs/plus-value-plan.md, feature 11): only while there's one to try, or to turn it off. -->
                            <EarlyAccessRow v-if="earlyOffered()" />
                            <!-- What's free (UX review ★5): one compact list of what the free plan has used and left, each row its own
                                 allowance (usage.show's allowances); Plus sheets link here. Storage stays the meter below. -->
                            <div v-if="freeRows.length" class="space-y-2" data-free-plan>
                                <h4 class="t-section">{{ t('settings.free.title') }}</h4>
                                <dl class="divide-y divide-line">
                                    <div v-for="row in freeRows" :key="row.key" class="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-2 text-sm" :data-free-row="row.key">
                                        <dt class="font-semibold text-cream">{{ row.label }}</dt>
                                        <dd class="tabular-nums text-muted"><span v-for="i in row.dots?.limit ?? 0" :key="i" class="pa-used" :data-on="i <= row.dots.used ? '' : null" aria-hidden="true"></span><span class="pa-used-words">{{ row.value }}</span></dd>
                                    </div>
                                </dl>
                            </div>
                            <div v-if="usage" class="grid gap-5 sm:grid-cols-2">
                                <div v-if="usage.projects.limit !== null && !freeRows.length" class="space-y-2">
                                    <p data-ui="facts" class="flex justify-between text-sm"><span class="font-semibold text-cream">{{ t('settings.plan.songs') }}</span><span class="tabular-nums text-muted">{{ t('settings.plan.ofLimit', { used: usage.projects.used, limit: usage.projects.limit }) }}</span></p>
                                    <div class="flex gap-1" aria-hidden="true"><span v-for="i in usage.projects.limit" :key="i" class="h-1.5 flex-1 rounded-full" :class="i <= usage.projects.used ? 'bg-good' : 'bg-raised'"></span></div>
                                    <p class="t-hint">{{ songsLeftLine }}</p>
                                </div>
                                <div class="space-y-2">
                                    <p data-ui="facts" class="flex justify-between text-sm"><span class="font-semibold text-cream">{{ t('settings.plan.storage') }}</span><span class="tabular-nums text-muted">{{ t('settings.plan.ofLimit', { used: formatBytes(usage.storage.usedBytes), limit: formatBytes(usage.storage.limitBytes) }) }}</span></p>
                                    <div class="h-1.5 overflow-hidden rounded-full bg-raised" role="meter" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="storagePercent" :aria-label="t('cloud.meter.label')"><div class="h-full rounded-full" :class="storagePercent >= 80 ? 'bg-warn' : 'bg-good'" :style="{ width: Math.max(2, storagePercent) + '%' }"></div></div>
                                    <a href="/storage" class="link text-[13px]" @click.prevent="navigate('/storage')">{{ t('cloud.meter.see') }}</a>
                                </div>
                            </div>
                            <a v-else href="/storage" class="btn-go" @click.prevent="navigate('/storage')">{{ t('cloud.meter.see') }}</a>
                            <SyncStatus :quiet-start="freeRows.length > 0" />
                        </div>
                    </section>

                    <!-- Your data: download it all; sign out; delete the account -->
                    <section id="data" class="scroll-mt-6 space-y-3" aria-labelledby="data-heading">
                        <h3 id="data-heading" class="text-lg font-semibold text-cream">{{ t('settings.nav.data') }}</h3>
                        <EmailedNote v-if="emailed === 'data'" kind="data" @everywhere="leave(true)" @other="signInAgain(EMAILED_AT.data)" />
                        <div class="card divide-y divide-line overflow-hidden">
                            <div class="flex flex-wrap items-center justify-between gap-4 p-5">
                                <div class="min-w-0"><p class="font-semibold text-cream">{{ t('settings.export.title') }}</p><p class="text-sm text-muted">{{ exportState && EXPORT[exportState.status] ? t(EXPORT[exportState.status], { date: exportState.expiresAt ? formatDate(exportState.expiresAt) : '' }) : t('settings.export.intro') }}</p></div>
                                <div class="flex min-w-0 flex-wrap gap-2"><!-- may wrap: two buttons 40% longer outgrow a phone (language_fit) -->
                                    <button v-if="exportState?.status !== 'preparing'" type="button" class="btn-secondary btn-sm" :disabled="busy === 'export'" @click="requestExport">{{ exportState?.status === 'ready' || exportState?.status === 'failed' ? t('settings.export.again') : t('settings.export.request') }}</button>
                                    <a v-if="exportState?.status === 'ready' && exportState.url" :href="exportState.url" class="btn-primary btn-sm" rel="noopener">{{ t('settings.export.download') }}</a>
                                </div>
                            </div>
                            <div class="space-y-3 p-5">
                                <p class="font-semibold text-cream">{{ t('settings.signOutTitle') }}</p>
                                <div class="flex flex-wrap gap-2">
                                    <button type="button" class="btn-secondary btn-sm" :disabled="leaving" @click="leave(false)">{{ busy === 'leave' ? t('settings.signingOut') : t('settings.signOut') }}</button>
                                    <button type="button" class="btn-secondary btn-sm" :disabled="leaving" @click="leave(true)">{{ busy === 'leaveEverywhere' ? t('settings.signingOut') : t('settings.signOutEverywhere') }}</button>
                                </div>
                                <p class="text-sm text-muted">{{ t('settings.signOutHint') }}</p>
                            </div>
                            <div class="flex items-center justify-between gap-4 p-5"><p class="min-w-0 text-sm text-muted">{{ t('settings.delete.hint') }}</p><button type="button" class="btn-ghost btn-sm shrink-0 text-bad" @click="confirmDelete = true">{{ t('settings.delete.button') }}</button></div>
                        </div>
                    </section>
                </template>
                <!-- This device: everything kept in this browser, deleted at once; signed in or not (a guest keeps the most here). -->
                <section id="device" class="scroll-mt-6 space-y-3" aria-labelledby="device-heading" data-wipe>
                    <h3 id="device-heading" class="text-lg font-semibold text-cream">{{ t('settings.nav.device') }}</h3>
                    <!-- How it looks (the header's Theme button too). -->
                    <div class="card">
                        <div class="flex items-center justify-between gap-4 p-5"><div class="min-w-0"><p class="font-semibold text-cream">{{ t('appearance.title') }}</p><p class="text-sm text-muted">{{ appearanceSummary() }}</p></div><ThemeSwitch /></div>
                    </div>
                    <InstallRow />
                    <div class="card flex flex-wrap items-center justify-between gap-4 p-5">
                        <div class="min-w-0 flex-1" data-wipe-text><p class="font-semibold text-cream">{{ t('settings.wipe.title') }}</p><p class="text-sm text-muted">{{ account.me ? t('settings.wipe.hint') : t('settings.wipe.hintGuest') }}</p></div>
                        <button type="button" class="btn-ghost btn-sm shrink-0 text-bad" :disabled="busy === 'wipe'" data-wipe-start @click="wipeDevice">{{ t('settings.wipe.button') }}</button>
                    </div>
                </section>
                <!-- Statements of reasons (views/notices.js): only for someone who has had one. -->
                <a v-if="account.me && notices" href="/notices" class="card-interactive flex items-center gap-4 p-5" data-notices-row @click.prevent="navigate('/notices')">
                    <span class="grid size-10 shrink-0 place-items-center rounded-full bg-raised text-cream" aria-hidden="true"><Icon name="alert" :size="20" /></span>
                    <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ t('notices.title') }}</span><span class="block text-sm text-muted">{{ t('notices.settingsHint', { count: notices }) }}</span></span>
                    <Icon name="arrow" :size="18" class="text-muted" />
                </a>
                <!-- Contact us: here, last, with feedback2 off; at the top of the group with it on (docs/feedback-plan.md). -->
                <a v-if="!feedback2" href="/contact?from=/settings" class="card-interactive flex items-center gap-4 p-5" data-contact-row @click.prevent="navigate('/contact?from=/settings')">
                    <span class="grid size-10 shrink-0 place-items-center rounded-full bg-raised text-cream" aria-hidden="true"><Icon name="info" :size="20" /></span>
                    <span class="min-w-0 flex-1"><span class="block font-semibold text-cream">{{ t('contact.title') }}</span><span class="block text-sm text-muted">{{ t('settings.contactHint') }}</span></span>
                    <Icon name="arrow" :size="18" class="text-muted" />
                </a>
                </div>
                <!-- The website, above the legal links (the consultant's UX review: a clear route back to the website). -->
                <p class="text-center text-sm"><a :href="siteHomeUrl(locale.lang)" class="link-quiet inline-flex min-h-11 items-center text-muted" data-settings-site-home>{{ t('home.siteHome') }}</a></p>
                <nav :aria-label="t('settings.legal.label')" class="flex flex-wrap justify-center gap-x-5 text-sm" data-legal>
                    <a v-for="page in LEGAL" :key="page.path" :href="siteUrl(page.path)" class="link-quiet inline-flex min-h-6 items-center text-muted">{{ t(page.word) }}</a>
                </nav>
                <!-- The licence's credit (the AAL): on a self-hosted install, the name, Stackapella and the address, never changed. -->
                <p v-if="selfHosted()" class="t-hint text-center" data-credit><span translate="no">{{ t('settings.credit') }}</span> · <a href="https://stackapella.com" class="link-quiet" rel="noopener" translate="no">{{ CREDIT_SITE }}</a></p>
                    </div>
                </div>
            <Modal v-if="confirmDelete" :title="t('settings.delete.title')" :dismissable="busy !== 'delete'" @close="closeDelete">
                <form class="space-y-4" @submit.prevent="deleteAccount">
                    <p class="font-semibold break-words text-cream" data-delete-whose>{{ t('settings.delete.whose', { account: account.me?.email ?? account.me?.name }) }}</p>
                    <p class="text-cream">{{ t('settings.delete.body') }}</p>
                    <Notice tone="bad">{{ t('settings.delete.cannotUndo') }}</Notice>
                    <Field v-if="account.me?.methods.password" :label="t('settings.currentPassword')" :error="errors.deletePassword" v-slot="f">
                        <input :id="f.id" v-model="deletePassword" type="password" class="input" autocomplete="current-password" :aria-describedby="f.describedby" />
                    </Field>
                    <Field :label="t('settings.delete.type', { word: t('settings.delete.word') })" required v-slot="f">
                        <input :id="f.id" v-model="deleteText" class="input" autocomplete="off" required :aria-describedby="f.describedby" />
                    </Field>
                    <Notice v-if="notice.delete" tone="bad">{{ notice.delete }} <button v-if="needsSignIn.delete" type="button" class="link" @click="signInAgain()">{{ t('settings.signInAgain') }}</button></Notice>
                    <Notice v-if="left" tone="warn" data-delete-left>
                        <template v-if="left.songs.length">
                            <p>{{ t('settings.delete.left', { count: left.songs.length }) }}</p>
                            <ul class="mt-2 max-h-40 list-disc overflow-y-auto ps-5"><li v-for="song in left.songs" :key="song.id" class="break-words" :translate="song.title.trim() ? 'no' : null">{{ song.title.trim() || t('project.untitled') }}</li></ul>
                        </template>
                        <p v-else>{{ t('settings.delete.unknown') }}</p>
                        <button type="button" class="link mt-2" :disabled="!!busy" @click="bringSongs">{{ t('common.tryAgain') }}</button>
                    </Notice>
                    <p class="text-sm text-muted" role="status" data-deleting>{{ !deleting ? '' : busy === 'bring' ? t('settings.delete.bringing') : t('settings.delete.working') }}</p>
                    <div class="flex justify-end gap-3">
                        <button type="button" class="btn-secondary" :disabled="busy === 'delete'" @click="closeDelete">{{ t('common.cancel') }}</button>
                        <button type="submit" class="btn-danger" :disabled="['bring', 'delete'].includes(busy) || deleteText.trim().toLowerCase() !== t('settings.delete.word').toLowerCase()">{{ t('settings.delete.confirm') }}</button>
                    </div>
                </form>
            </Modal>
            <RangeDialog v-if="checkingRange" :template="{ key: 'C', parts: [] }" :parts="[]" @close="checkingRange = false" />
        </AppScreen>`,
    computed: {
        leaving: (vm) => /^leave/.test(vm.busy ?? ''),
        /**
         * AI voices shows only with a row in it (the AI switch, a saved voice, or Lend your voice), so its
         * heading is never alone; the side nav leaves it out then too.
         */
        aiShown() {
            if (!account.me) return false;
            return aiOptional() || (aiOn() && (!!savedVoice() || !!account.config?.lendVoice));
        },
        choirWanted: () => !!account.me && aiOn() && ownChoirOn(),
        /** The email kinds that can reach this person: the choir's while its email is on for them, ideas once Ideas is open. */
        emailKinds() {
            return EMAIL_KINDS.filter((kind) => (kind === 'choir' ? aiOn() && ownChoirOn() && account.config?.choirEmail === true : kind === 'ideas' ? ideas.open : kind === 'requests' ? !!(account.config?.songRequests || account.me?.songRequests) : true));
        },
        navSections() {
            return SECTIONS.filter((key) => key !== 'ai' || this.aiShown);
        },
        /** The new Contact us and its place (auth.config's feedback2). */
        feedback2: () => !!account.config?.feedback2,
        contactHref: () => contactPath({ from: '/settings', moment: 'settings' }),
        /** AI choir songs kept while AI features are off (made, so they come back when it's turned on). */
        keptAiSongs: () => (ownChoir.data?.requests ?? []).filter((r) => r.status === 'ready').length,
        /** The range kept, in the naming in use, or that none is. */
        rangeLine() {
            const range = learning.progress.range;
            return range ? t('settings.range.value', { low: nameNote(range.low), high: nameNote(range.high) }) : t('settings.range.none');
        },
        /** The tools' hub on the public site (its own host, or this one's /tools). */
        toolsUrl() {
            return this.siteUrl('/tools');
        },
        languagesShown: () => locale.live.length > 1 || locale.lang !== 'en',
        languages: () => [...new Set([...locale.live, locale.lang])],
        /** Some screens still English (a key not yet translated, or its English changed since): said under the row. */
        languageHint: () => (coverage() < 1 ? t('settings.language.someEnglish') : t('settings.language.hint')),
        /** What "auto" names notes by: the language's own (Do Re Mi in Spanish), read with the choice set aside. */
        autoNaming: () => (noteNames.choice === 'auto' ? naming() : { es: 'fixed', de: 'german' }[locale.lang.split('-')[0]] ?? 'letters'),
        signUp: () => signUpFor('settings', '/settings'),
        signIn: () => signInTo('/settings'),
        /** A guest's tally: what's kept only here (or that nothing is yet). */
        /** Plus from a class code: until when (billing state's schoolUntil), else null. */
        schoolUntil: () => (plan.billing?.source === 'school' ? plan.billing.schoolUntil ?? null : null),
        guestTally() {
            const lessons = Object.keys(learning.progress.lessons ?? {}).length;
            const songs = this.hereSongs ?? 0;
            return lessons || songs ? t('settings.guest.tally', { lessons, songs }) : t('settings.guest.nothing');
        },
        storagePercent() {
            const st = this.usage?.storage;
            return st?.limitBytes ? Math.min(100, Math.round((st.usedBytes / st.limitBytes) * 100)) : 0;
        },
        /** "One more before you hit the limit." */
        /**
         * The free plan's allowances as rows (usage.show's allowances; each limit null with Plus, so a Plus account has none):
         * learning tracks' free song, mixes, a flight's video, your songs, parts on each of your own songs, the AI choir's free song (only while it's on for them), and private
         * arrangements.
         */
        freeRows() {
            const a = this.usage?.allowances;
            if (!a || account.me?.plan === 'plus' || selfHosted()) return [];
            // "1 of 3 used" (the UX check): says used, never left to be guessed.
            const of = (x) => t('settings.free.used', { used: x.used, limit: x.limit });
            const dots = (x) => (x.limit <= 5 ? { used: x.used, limit: x.limit } : null); // each one drawn, a few at most
            const rows = [];
            if (a.tracks) {
                const song = a.tracks.freeSong ? songTitle(catalogue.list.find((s) => s.id === a.tracks.freeSong) ?? { id: a.tracks.freeSong, title: a.tracks.freeSong }) : null;
                rows.push({ key: 'tracks', label: t('settings.free.tracks'), value: song ? t('settings.free.tracksSong', { song }) : t('settings.free.tracksNone') });
            }
            if (a.mixes?.limit != null) rows.push({ key: 'mixes', label: t('settings.free.mixes'), value: of(a.mixes), dots: dots(a.mixes) });
            if (a.flightVideo?.limit != null) rows.push({ key: 'flightVideo', label: t('settings.free.flightVideo'), value: of(a.flightVideo), dots: dots(a.flightVideo) });
            if (a.songs?.limit != null) rows.push({ key: 'songs', label: t('settings.free.songs'), value: of(a.songs), dots: dots(a.songs) });
            // Parts on your own songs, 2 on each (part_limit): an allowance per song, so no count of used.
            if (a.parts?.limit != null) rows.push({ key: 'parts', label: t('settings.free.parts'), value: t('settings.free.partsEach', { limit: formatNumber(a.parts.limit) }) });
            if (a.choir) rows.push({ key: 'choir', label: t('settings.free.choir'), value: a.choir.freeLeft > 0 ? t('settings.free.choirLeft', { count: a.choir.freeLeft }) : t('settings.free.choirUsed') });
            if (a.privateSongs?.limit != null) rows.push({ key: 'private', label: t('settings.free.private'), value: of(a.privateSongs), dots: dots(a.privateSongs) });
            return rows;
        },
        songsLeftLine() {
            const projects = this.usage?.projects;
            if (!projects || projects.limit === null) return '';
            return t('settings.plan.songsLeft', { count: Math.max(0, projects.limit - projects.used) });
        },
        handleHelp() {
            const check = this.handleCheck;
            if (!check || check.handle !== this.profile?.handle) return t('settings.handle.help');
            return check.available ? t('settings.handle.available') : t(HANDLE_REASONS[check.reason] ?? HANDLE_REASONS.invalid);
        },
        needsSignIn() {
            return Object.fromEntries(Object.entries(this.refusals ?? {}).map(([section, error]) => [section, error?.code === 'recent_sign_in_required']));
        },
    },
    async created() {
        const restored = session.get(RESTORED);
        if (restored) {
            session.remove(RESTORED);
            const { songs = 0, lessons = 0 } = JSON.parse(restored) ?? {};
            toast(t('settings.guest.restored', { songs, lessons }), { seconds: 8 });
        }
        if (account.me) this.reset();
        // AI features off: the AI choir songs still kept, counted for the line under the switch.
        if (account.me && !aiOn()) loadOwnChoir({ force: true }).catch((error) => console.warn('The kept AI songs were not counted', error));
        loadAuthConfig().then((config) => {
            this.config = config;
            if (config?.schools && account.me) loadBilling(); // a school year's end date, for the plan line
        }, (error) => console.warn('Sign-in settings not loaded', error));
        loadLearning().catch((error) => console.warn('Course progress not loaded', error));
        ideasOpen();
        await loadAccount({ fresh: true });
        this.reset({ keepEdits: true }); // anything typed while it loaded stays
        if (this.emailed && !account.me && location.pathname === '/settings') return navigate(signInTo(EMAILED_AT[this.emailed]), { replace: true }); // the email is often opened where no one's signed in
        this.showEmailed(); // again: what loaded meanwhile moved it down
        if (!account.me) deviceSummary().then((s) => (this.hereSongs = s.songs), (error) => console.warn('What is on this device not counted', error));
        if (account.me) this.loadExport();
        if (account.me) api.usage.show().then(({ data }) => {
            this.usage = data;
            // The free song's title, for What's free (the catalogue may not be loaded on a first visit to Settings).
            if (data.allowances?.tracks?.freeSong && !catalogue.loaded) loadCatalogue().catch((error) => console.info('The songs were not listed', error?.message ?? error));
            // A Plus sheet's What's free (/settings#plan): the plan section in view once it's drawn.
            if (location.hash === '#plan') this.$nextTick(() => document.getElementById('plan')?.scrollIntoView({ block: 'start' }));
        }, (error) => console.warn('Storage not loaded', error));
        if (account.me) api.notices.list().then(({ data }) => (this.notices = data.length), (error) => console.warn('Notices not loaded', error));
    },
    // (One watch and one unmounted: a second of each used to replace the first, so an account
    // changing never reset the page and its timers were left running.)
    watch: {
        // The kept voice decides whether AI voices shows at all (its own row loads it only once shown), so it loads here
        // as soon as the AI choir is on for them, however late the account or its switches arrive.
        choirWanted: {
            immediate: true,
            handler(wanted) {
                if (wanted && !ownChoir.data) loadOwnChoir({ force: true }).catch((error) => console.warn('Your voice did not load', error));
            },
        },
        'account.me'(now, before) {
            if (now && (!before || now.id !== before.id)) this.reset();
        },
        'profile.bio'(now) {
            if (typeof now !== 'string') return;
            if (now === (account.me?.bio ?? '')) forgetTyped('bio');
            else keepTyped('bio', { bio: now });
        },
        profile(now) {
            if (now) this.$nextTick(() => this.watchSections());
            if (now) this.showEmailed();
        },
    },
    unmounted() {
        this.bringing = null;
        clearTimeout(this.handleTimer);
        clearTimeout(this.exportTimer);
        if (!this.bioSent) forgetTyped('bio'); // left without saving it
        this.sections?.disconnect();
    },
    methods: {
        async clearMyRange() {
            const sure = await confirmAction({ title: t('settings.range.confirmTitle'), body: t('settings.range.confirmBody'), action: t('settings.range.clear') });
            if (!sure) return;
            await clearRange();
            toast(t('settings.range.cleared'));
        },
        /** The tools opened from here: counted once a week a device (use_tools, read against app_week). */
        /** A page of the public site: its own host, or this one's. */
        siteUrl(path) {
            const site = publicSiteUrl();
            return new URL(path, site.startsWith('/') ? location.origin : site).href;
        },
        toolsOpened() {
            const week = Math.floor(Date.now() / (7 * 86400000));
            if (local.get('stackapella.useTools') === String(week)) return;
            local.set('stackapella.useTools', String(week));
            count('use_tools');
        },
        /** A language in its own words, as a choice list names them: "English", "Español", "Deutsch". */
        languageName(lang) {
            const name = new Intl.DisplayNames([lang], { type: 'language' }).of(lang) ?? lang;
            return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
        },
        /** A naming as its first notes; "auto" says it follows the language ("Your language's (Do Re Mi)"). */
        namingLabel(n) {
            return n === 'auto' ? t('settings.noteNames.auto', { sample: namingSample(this.autoNaming) }) : namingSample(n);
        },
        /**
         * The language on this device, and on the account so emails follow it. A guest's goes in the site's own
         * preference cookie too (sa_lang, as its language menu sets it: the code only), so what the server words for us,
         * like the songs' descriptions in the catalogue, follows it; the catalogue is asked again in the new language.
         */
        async pickLanguage(lang) {
            await chooseLanguage(lang);
            try {
                const domain = document.querySelector('meta[name="theme-cookie-domain"]')?.getAttribute('content') || null;
                document.cookie = langCookie(lang, { domain, secure: location.protocol === 'https:' });
            } catch (error) {
                console.warn('The language choice could not be remembered for the site', error);
            }
            const saved = account.me ? api.account.update({ locale: lang }, { quietly: true }).catch((error) => console.warn('The language was not saved to the account', error)) : Promise.resolve();
            saved.then(() => loadCatalogue({ fresh: true })).catch((error) => console.warn('The songs were not listed again in the new language', error));
        },
        async downloadBackup() {
            this.backup = 'making';
            try {
                const { backupName, makeBackup } = await import('../backup.js');
                const url = URL.createObjectURL(await makeBackup());
                Object.assign(document.createElement('a'), { href: url, download: backupName() }).click();
                setTimeout(() => URL.revokeObjectURL(url), 60000);
                toast(t('settings.guest.backupMade'));
            } catch (error) {
                console.warn('The backup was not made', error);
                toast(t('settings.guest.backupFailed'), { tone: 'error' });
            } finally {
                this.backup = null;
            }
        },
        /** A backup file chosen: added to what's here, then the app reloads to show it all. */
        async restoreFrom(event) {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file || !(await mayReload())) return; // the page loads again after
            this.backup = 'restoring';
            try {
                const { readBackup, restoreBackup } = await import('../backup.js');
                const restored = await restoreBackup(await readBackup(new Uint8Array(await file.arrayBuffer())));
                session.set(RESTORED, JSON.stringify(restored));
                location.reload();
            } catch (error) {
                notSaved.agreed = false; // the page stays, and so does what would have been lost
                if (!error?.code) console.warn('The backup was not restored', error);
                toast(error?.code === 'not_backup' ? t('settings.guest.notBackup') : error?.code === 'newer_backup' ? t('settings.guest.newerBackup') : t('settings.guest.restoreFailed'), { tone: 'error' });
                this.backup = null;
            }
        },
        /** Start the course over: asked once, plainly, then undoable for 30 days (here, and in the toast). */
        async restartCourseAsk() {
            const sure = await confirmAction({ title: t('settings.course.confirmTitle'), body: (rewards() ? t('settings.course.confirmBody') : t('settings.course.confirmBodySerious')), action: t('settings.course.startOver') });
            if (!sure) return;
            this.restarting = true;
            try {
                await restartCourse();
                toast((rewards() ? t('settings.course.restarted') : t('settings.course.restartedSerious')), { seconds: 10, actions: [{ label: t('common.undo'), run: () => this.undoRestartCourse() }] });
            } catch (error) {
                console.error('The course did not start over', error);
                toast(error?.code === 'offline' ? t('common.offline') : t('settings.failed'), { tone: 'error' });
            } finally {
                this.restarting = false;
            }
        },
        async undoRestartCourse() {
            this.restarting = true;
            try {
                await undoRestart();
                toast((rewards() ? t('settings.course.undone') : t('settings.course.undoneSerious')));
            } catch (error) {
                console.error('Starting over was not undone', error);
                toast(error?.code === 'offline' ? t('common.offline') : t('settings.failed'), { tone: 'error' });
            } finally {
                this.restarting = false;
            }
        },
        /** The sidebar marks the first section on the screen, the end of the one before it left out. */
        watchSections() {
            this.sections?.disconnect();
            const all = [...(this.$el.querySelectorAll?.('[data-section]') ?? [])];
            const seen = new Set();
            this.sections = new IntersectionObserver((entries) => {
                for (const e of entries) seen[e.isIntersecting ? 'add' : 'delete'](e.target);
                this.section = all.find((el) => seen.has(el))?.id ?? this.section;
            }, { rootMargin: '-80px 0px -60% 0px' });
            all.forEach((el) => this.sections.observe(el));
        },
        /** From the email: its place in view, with the password's change open for whoever has one. */
        showEmailed() {
            if (!this.emailed || !account.me) return;
            if (this.emailed === 'password' && account.me.methods.password) this.editing = 'password';
            this.$nextTick(() => document.getElementById(this.emailed === 'password' ? 'account' : 'data')?.scrollIntoView({ block: 'start' }));
        },
        jump(key) {
            this.section = key;
            document.getElementById(key)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        },
        navigate,
        /**
         * The profile's fields from the account. With `keepEdits` (the fresh account arriving after
         * the form showed the kept one), a field the person has already changed keeps their words.
         */
        reset({ keepEdits = false } = {}) {
            const me = account.me;
            const fresh = me ? { name: me.name ?? '', handle: me.handle ?? '', bio: me.bio ?? '', xHandle: me.xHandle ?? '', blueskyHandle: me.blueskyHandle ?? '' } : null;
            const shown = this.profile;
            const from = this.profileFrom;
            this.profile = fresh && keepEdits && shown && from ? Object.fromEntries(Object.entries(fresh).map(([key, value]) => [key, shown[key] !== from[key] ? shown[key] : value])) : fresh;
            this.profileFrom = fresh && { ...fresh }; // a copy: typing changes the form, never this
            const bio = fresh && typedIn('bio')?.bio; // typed and not saved, before a reload (js/typed.js)
            if (typeof bio === 'string') this.profile.bio = bio;
        },
        /** Runs a section's change, keeping its refusal by the section. */
        async run(section, request) {
            this.busy = section;
            this.errors = {};
            this.notice = { ...this.notice, [section]: null };
            this.refusals = { ...(this.refusals ?? {}), [section]: null };
            try {
                const answer = await request();
                if (answer?.data && 'methods' in answer.data) account.me = answer.data;
                return answer ?? true;
            } catch (error) {
                if (error instanceof ApiError && error.code === 'validation_failed') this.errors = error.errors ?? {};
                this.refusals = { ...this.refusals, [section]: error };
                this.notice = { ...this.notice, [section]: refusalText(error) };
                return null;
            } finally {
                this.busy = null;
            }
        },
        /** As the person types: is this handle free? (a moment after they stop) */
        checkHandle() {
            clearTimeout(this.handleTimer);
            const handle = this.profile.handle.trim();
            if (!handle || handle === account.me.handle) {
                this.handleCheck = null;
                return;
            }
            this.handleTimer = setTimeout(async () => {
                try {
                    this.handleCheck = (await api.account.handle.check(handle)).data;
                } catch (error) {
                    console.warn('The handle check failed', error);
                }
            }, 400);
        },
        /** Show or stop showing your best scores on the worldwide boards, at once. */
        /** AI features on or off for the account (account.update `aiFeatures`; the server counts the change). */
        async setAi(on) {
            if (await this.run('ai', () => api.account.update({ aiFeatures: on }))) {
                account.me = { ...account.me, aiFeatures: on, aiFeaturesSource: 'settings' };
                toast(t('settings.saved'));
                if (!on) loadOwnChoir({ force: true }).catch((error) => console.warn('The kept AI songs were not counted', error));
            }
        },
        /** Hide profile: everyone else sees "Anonymous", with no handle, picture or profile page. */
        async setHidden(on) {
            if (await this.run('hide', () => api.account.update({ hideProfile: on }))) toast(t('settings.saved'));
        },
        /** The Plus badge beside their name on the songs they share. */
        async setPlusBadge(on) {
            if (await this.run('badge', () => setBadge(on))) toast(t('settings.saved'));
        },
        /** Whether an email kind comes (account.emails; before it, the choir and ideas switches that came first). */
        emailOn(kind) {
            const old = { choir: account.me.choirEmail, ideas: account.me.ideaEmails }[kind];
            return (account.me.emails?.[kind] ?? old) !== false;
        },
        /** One email kind on or off, saved at once; the choir and ideas switches that came first follow on the server. */
        async setEmail(kind, on) {
            if (await this.run('emails', () => api.account.update({ emails: { [kind]: on } }))) {
                const old = kind === 'choir' ? { choirEmail: on } : kind === 'ideas' ? { ideaEmails: on } : {};
                account.me = { ...account.me, ...old, emails: { ...(account.me.emails ?? {}), [kind]: on } };
                toast(t('settings.saved'));
            }
        },
        /** News by email: their yes, or no more of it. */
        async setNews(on) {
            if (await this.run('emails', () => answerNews(on, 'settings'))) toast(t('settings.saved'));
        },
        async setBoardsGlobal(on) {
            if (await this.run('boards', () => setGlobal(on))) {
                account.me.boardsGlobal = on;
                toast(t('settings.saved'));
            }
        },
        async saveProfile() {
            const p = this.profile;
            const changed = Object.fromEntries(Object.entries({ name: p.name.trim(), handle: p.handle.trim() || null, bio: p.bio.trim() || null, xHandle: p.xHandle.trim() || null, blueskyHandle: p.blueskyHandle.trim() || null }).filter(([key, value]) => value !== (account.me[key] ?? null)));
            if (!Object.keys(changed).length) return;
            this.bioSent = true;
            if (await this.run('profile', () => api.account.update(changed))) {
                this.bioSent = false;
                forgetTyped('bio');
                toast(t('settings.saved'));
            }
        },
        /** A photo: checked here first (2 MB, 3000 pixels a side), then made square by the server. */
        async avatar(event) {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                toast(t('settings.avatar.notImage'), { tone: 'error' });
                return;
            }
            if (file.size > AVATAR_BYTES) {
                toast(t('settings.avatar.tooBig'), { tone: 'error' });
                return;
            }
            const size = await imageSize(file);
            if (!size) {
                toast(t('settings.avatar.notImage'), { tone: 'error' });
                return;
            }
            if (size.width > AVATAR_SIDE || size.height > AVATAR_SIDE) {
                toast(t('settings.avatar.tooLarge'), { tone: 'error' });
                return;
            }
            if (await this.run('profile', () => api.account.avatar.update(file))) toast(t('settings.avatar.saved'));
            else if (this.errors.avatar) toast(this.errors.avatar.join(' '), { tone: 'error' });
        },
        async removeAvatar() {
            await this.run('profile', () => api.account.avatar.delete());
        },
        async changeEmail() {
            if (await this.run('email', () => api.account.email.update({ email: this.email.address.trim(), password: this.email.password || null }))) {
                toast(t('settings.email.sent', { email: this.email.address.trim() }), { seconds: 10 });
                this.email = { address: '', password: '' };
                await loadAccount({ fresh: true });
            }
        },
        async changePassword() {
            const answer = await this.run('password', () => api.account.password.update({ currentPassword: this.password.current || null, password: this.password.next }));
            if (this.errors.password) this.errors = { ...this.errors, passwordNew: this.errors.password, password: null };
            if (answer) {
                toast(t('settings.password.saved'));
                this.password = { current: '', next: '' };
            }
        },
        addMethod(method) {
            providerSignIn(method, { intended: '/settings', link: true });
        },
        askAgain() {
            askAgain();
            this.skipping = false;
            toast(t('settings.device.askingAgain'));
        },
        async removeMethod(method) {
            const name = t(METHODS[method]);
            const sure = await confirmAction({ title: t('confirm.removeMethod.title', { method: name }), body: t('confirm.removeMethod.body', { method: name }), action: t('confirm.removeMethod.action', { method: name }) });
            if (!sure) return;
            if (await this.run('methods', () => api.account.methods.delete(method))) toast(t('settings.methods.removed'));
        },
        async loadExport() {
            try {
                this.exportState = (await api.account.export.show()).data;
                if (this.exportState.status === 'preparing') this.exportTimer = setTimeout(() => this.loadExport(), 15000);
            } catch (error) {
                console.warn('The export state did not load', error);
            }
        },
        async requestExport() {
            const answer = await this.run('export', () => api.account.export.create());
            if (answer) {
                this.exportState = answer.data;
                toast(t('settings.export.requested'), { seconds: 10 });
                clearTimeout(this.exportTimer);
                this.exportTimer = setTimeout(() => this.loadExport(), 15000);
            } else if (this.notice.export) {
                toast(this.notice.export, { tone: 'error' });
            }
        },
        async leave(everywhere) {
            if (this.leaving) return;
            this.busy = everywhere ? 'leaveEverywhere' : 'leave'; // the answers under way come in first (js/request-line.js)
            try {
                const all = await signOut({ everywhere });
                toast(all ? t('settings.signedOutEverywhere') : t('settings.signedOutHere'));
                navigate('/');
            } catch (error) {
                console.error('Signing out failed', error);
                toast(refusalText(error), { tone: 'error' });
            } finally {
                this.busy = null;
            }
        },
        /** A change that needs a recent sign-in: out, then back here once signed in again. */
        async signInAgain(next = '/settings') {
            await signOut().catch((error) => console.warn('Signing out on this device failed', error));
            navigate(signInTo(next));
        },
        /** Everything on this device, after a confirm naming what goes (with counts); signed out here first. */
        async wipeDevice() {
            const summary = await deviceSummary(account.me?.id ?? null).catch((error) => {
                console.warn('What this device keeps could not be counted', error);
                return null;
            });
            const details = summary
                ? [
                      { label: t('settings.wipe.songs'), value: summary.songs },
                      account.me && summary.songs ? { label: t('settings.wipe.notBackedUp'), value: summary.notBackedUp } : null,
                      summary.away ? { label: t('settings.wipe.away'), value: summary.away } : null,
                      summary.fromDeleted ? { label: t('settings.wipe.fromDeleted'), value: summary.fromDeleted } : null,
                      summary.courseTakes ? { label: t('settings.wipe.courseTakes'), value: summary.courseTakes } : null,
                      summary.drafts ? { label: t('settings.wipe.drafts'), value: summary.drafts } : null,
                      summary.betaTakes ? { label: t('settings.wipe.betaTakes'), value: summary.betaTakes } : null,
                  ].filter(Boolean)
                : null;
            const sure = await confirmAction({
                title: t('settings.wipe.confirmTitle'),
                body: account.me ? t('settings.wipe.body') : t('settings.wipe.bodyGuest'),
                details,
                action: t('settings.wipe.action'),
                cancel: t('confirm.keep'),
            });
            if (!sure) return;
            this.busy = 'wipe';
            try {
                // Signed out here first: signed in, the account would bring its songs straight back.
                if (account.me) await signOut();
                await deleteEverythingHere();
                notSaved.agreed = true; // what's only on the screen goes too
                location.replace('/');
            } catch (error) {
                console.error('This device was not cleared', error);
                toast(t('settings.wipe.failed'), { tone: 'error' });
                this.busy = null;
            }
        },
        closeDelete() {
            this.confirmDelete = false;
            this.left = null;
            this.bringing = null; // called off: nothing is deleted once they're here
            this.deleting = false;
            if (this.busy === 'bring') this.busy = null;
        },
        /** The server's copies go with the account, so its songs that aren't all on this device come down first. Those that can't are said (`left`). Whether they're all here. */
        async bringSongs() {
            const mine = (this.bringing = {});
            this.busy = 'bring';
            const slow = setTimeout(() => this.bringing === mine && (this.deleting = true), 1000);
            const left = await import('../stores/cloud.js').then((m) => m.bringAllHere()).then((songs) => ({ songs }), (error) => {
                if (['unauthenticated', 'another_account'].includes(error?.code)) return { songs: [] }; // nor will the account be deleted: its refusal says why
                // Offline too: the next request may get through, and would take with it what nobody was told of.
                console.warn('Which songs are on this device could not be checked', error);
                return { songs: [], unknown: true };
            });
            clearTimeout(slow);
            if (this.bringing !== mine) return false;
            this.deleting = false;
            this.busy = null;
            this.left = left.songs.length || left.unknown ? left : null;
            return !this.left;
        },
        async deleteAccount() {
            if (['bring', 'delete'].includes(this.busy)) return;
            const who = account.me?.id;
            if (!this.left && !(await this.bringSongs())) return; // told of them, Delete my account goes on
            if (account.me?.id !== who) return; // someone else signed in meanwhile: never theirs
            const slow = setTimeout(() => (this.deleting = true), 1000);
            const answer = await this.run('delete', async () => {
                await api.account.delete({ password: this.deletePassword || null });
                // Still busy: a second Delete would only be refused.
                // Hear yourself as a choir's parts kept on this device go with the account: its own, whoever is here by now.
                const choir = import('../own-choir.js').then((m) => m.dropWaitingTakes(who).then(() => m.forgetAllHere({ now: account.me?.id === who ? null : account.me?.id ?? null })));
                await Promise.all([choir.catch((error) => console.warn('Choir parts not cleared', error)), import('../stores/cloud.js').then((m) => m.accountDeleted(who)).catch((error) => console.warn('Songs still the deleted account\'s', error))]);
            });
            clearTimeout(slow);
            this.deleting = false;
            if (this.errors.password) this.errors = { ...this.errors, deletePassword: this.errors.password };
            if (answer) {
                this.closeDelete();
                // Someone else may be here by now: it wasn't their account. Home, as they see it: what's filled in here is the last one's.
                if (await accountGone(who)) toast(t('settings.delete.done'), { seconds: 12 });
                navigate('/');
            }
        },
    },
};
