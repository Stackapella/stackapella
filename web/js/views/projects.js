// The home (docs/decisions.md, "the home page", direction C: the stack). The course leads; under
// it, bands in the order js/home.js gives: beta parts or the workout, Your songs (New song first,
// each card with Play and a More menu), then the song library (Preview and Info on each, a tap
// starts it). On a wide screen, the week and level, and the install card, sit at the side.

import { PlusHighCard, choirFirstDue, choirFirstOnHome } from '../components/plus-high.js';
import { firstUsable, markUsable } from '../first-screen.js';
import { arrivalPart, keepArrivalPart, keepArrivalSong, offered } from '../already-sing.js';
import { drawPart1, PART1_REFS } from '../experiments/part1.js';
import { aiOn } from '../ai-choice.js';
import { askHold, askSeen, offerRoom } from '../asks.js';
import { lineAddress, lineSung, offerAllowed, offerRecord, offerShown, tuneKept } from '../harmony-line.js';
import { nextPart } from '../next-part.js';
import { tomorrowFor } from '../two-phrases.js';
import { closeMic, engine, unlock } from '../audio.js';
import { CreditLine } from '../components/credit.js';
import { api } from '../api.js';
import { StorageMeter } from '../components/cloud.js';
import { allWords, formatNumber, locale, t, timeAgo, tk, wordsFor } from '../i18n.js';
import { siteHomeUrl } from '../hosts.js';
import { navigate, route } from '../router.js';
import { askedToRecord, betaWaiting, homeBands, saysKey, sangThisWeek } from '../home.js';
import { aiPartsOf, creditsFor, loadCatalogue, recordingFor } from '../stores/catalogue.js';
import { AiVoiceLabel } from '../ai-voices.js';
import { choirOf, loadOwnChoir, madeChoirFor, ownChoirOn } from '../own-choir-state.js';
import { ChoirPanel, choirPanelShown } from '../components/choir-panel.js';
import { defineAsyncComponent, markRaw, reactive, toRaw } from 'vue';
import { createProject, deleteProject, loadProjects, projects, saveProject, shownTitle, startFromTemplate } from '../stores/projects.js';
import { ideas, ideasOpen } from '../stores/ideas.js';
import { learning, loadLearning } from '../stores/learning.js';
import { account, loadAccount, loadAuthConfig } from '../stores/account.js';
import { cameToPlay, PLAY_INTENT, playAlongOffered } from '../play-along-offered.js';
import { canStart, lengthBeats, linkedTemplate, listTemplates, loadTemplate, onDraftsChange, partsFor, singerOptions, templatePartName } from '../templates.js';
import { asVersion, entryFor, keepVersion, startingVersion, versionsOf } from '../song-versions.js';
import { formatTime, keyLabel, PART_COLORS } from '../theme.js';
import { HomeSong } from '../components/home-song.js';
import { BACK, welcomeBackOn, welcomeBackRow } from '../welcome-back.js';
import { songLeads, songThread } from '../song-thread.js';
import { yourSongOn } from '../your-song-on.js';
import { HomeBand, HomeCourses, HomeLead, PLAN_WIDE, SongCover, VoiceStrip, WeekCard, WorkoutStrip, welcomeBefore } from '../components/home.js';
import { HomeExplore } from '../components/home-explore.js';
import { ONE_PATH_ASK, onePathOn } from '../one-path-on.js';
import { YourChoir, directed } from '../components/director-choir.js';


import { dailyOpen, loadPick } from '../daily-pick.js';
import { inFirstWeek } from '../components/voice-care.js';
import { InstallCard } from '../components/install.js';
import { ArcadeRetired } from '../components/new-here.js';
import { retiredDue } from '../new-here.js';
import { signUpFor } from '../components/account-wall.js';
import { betaStatus } from '../beta-status.js';
import { Notice, StatusChip } from '../components/form.js';
import { Modal } from '../components/ui.js';
import { LOADING_DELAY_MS, LoadingBlock } from '../components/screen-loading.js';
import { ThemeSwitch } from '../components/theme-switch.js';
import { local, session as tabStorage } from '../storage.js';
import { workoutPicked } from '../home-today.js';
import { homeToday } from '../home-today-store.js';
import { deleteTemplate, discardDraft, loadMine, mine, ownRecord, saveTemplate } from '../stores/templates.js';
import { count, tried } from '../usage.js';
import { lastLooked, lookedNow, newsPick } from '../song-news.js';
import { leftProject, loadShared } from '../stores/cloud.js';
import { lazyView } from '../lazy.js';

// One path's Home (components/one-path.js), loaded only while its switch is on: Home's first screen doesn't carry it (the
// app prefetch budget, 2026-12-11), its words with it: Home draws it once it's all here, with nothing empty in between.
const onePath = () => Promise.all([import('../components/one-path.js'), allWords()]).then(([module]) => module);
import { Icon, Logo } from '../components/icon.js';
import { toast } from '../components/ui.js';
import { earlierVersion, learnGroupSong, myGroupParts, ownCopy } from '../group-songs.js';
import { daysUntil, rehearsalDates } from '../rehearsal.js';
import { confirmAction, deleteSong, UNDO_SECONDS } from '../components/confirm.js';
import { CardMenu } from '../components/card-menu.js';
import { songTitle } from '../song-titles.js';
import { GROUP_WORDS, LibraryFilters } from '../components/library-filters.js';
import { groupCounts, librarySections } from '../library-filter.js';
import { notHereLine } from '../withheld.js';
import { teams } from '../teams.js';
import { countVoice, voicelessParts } from '../be-the-voice.js';
import { sungYet } from '../first-song.js';
import { flyCardShown } from '../fly-song.js';
import { PaintedBand, VoiceLanes } from '../components/painted.js';
import { FlyCard } from '../components/fly-card.js'; // on Home's first screen, so it comes with the view
import { FlyNews } from '../components/fly-news.js'; // and so does its announcement
import { NewsAsk } from '../components/news-ask.js';
import { flyNewsShown, hereBefore } from '../fly-news.js';
import { cardTurn, lateHomeCard } from '../home-card-slot.js';

const DIFFICULTY = { beginner: tk('templates.difficulty.beginner'), intermediate: tk('templates.difficulty.intermediate'), advanced: tk('templates.difficulty.advanced') };
// The bands' marks are the accent: nothing on the home that isn't a part wears a part's colour (Hillel's call).
const BAND_COLORS = { beta: 'var(--color-accent)', projects: 'var(--color-accent)', songs: 'var(--color-accent)', workout: 'var(--color-accent)' };
const PHONE_SONGS = 8; // cards in a phone's sideways band before See all: the seven the app carries (FREE_SONGS), then one of the library's
// The library's filters while it's open (components/library-filters.js), kept for this tab like the open library itself.
const FILTERS_KEY = 'stackapella.libraryFilters';
function keptFilters() {
    try {
        const kept = JSON.parse(tabStorage.get(FILTERS_KEY) || 'null');
        return { group: typeof kept?.group === 'string' ? kept.group : null, query: typeof kept?.query === 'string' ? kept.query : '' };
    } catch (error) {
        console.info('The library filters kept for this tab were unreadable', error?.message ?? error);
        return { group: null, query: '' };
    }
}
/** The songs grid's columns (as its classes: 3 from md, 4 from xl), or 0 on a phone, where the band scrolls. */
// Hillel: three songs a row from a tablet up (Your songs and the library alike); a phone's band scrolls.
/** A wide screen (the plan's rail, and the course card's side column, show from here: HomeLead's PLAN_WIDE). */
const WIDE = window.matchMedia(PLAN_WIDE);
/** The words function, by another name where a method's local `t` (a template) hides it. */
const say = (key, values) => t(key, values);
const songColumns = () => (window.matchMedia('(min-width: 1024px)').matches ? 4 : window.matchMedia('(min-width: 768px)').matches ? 3 : 0);
// Learn a harmony's filters (42.png): every song, yours, drafts (not yet checked), on Plus.
// The library is the catalogue only (docs/home-create-plan.md): your own songs and drafts are in Your songs.

/** A draft's template when it has a tune to play (a tempo and notes in a part), else null. */
const playableDraft = (draft) => (draft.template?.tempo && draft.template.parts?.some((p) => p.guide?.notes?.length) ? draft.template : null);

// A collection in season, said on its pick (song-news.js): its words by the server's season key.
const SEASON_WORDS = { carols: tk('home.songs.news.carols') };

/** Sing's code, asked for before it opens. */
const singAhead = () => import('./sing.js').catch((error) => console.warn('Sing could not be fetched ahead', error));

// A song's sheet (components/song-sheet.js): loaded once Home is up or a song is first opened, not with Home.
// On a first visit it waits for its own few words (locales/song1/), not for all of en.json.
const sheetWords = wordsFor('song');
const dialogLoader = lazyView(() => import('../components/song-sheet.js').then((m) => m.TemplateDialog), { words: sheetWords });
// Home's parts that only some singers see (the first week's card, the reminders' ask, the choirs joined): each loaded when
// first drawn, so they aren't on the first screen's list nor in what a song page prefetches (site_integration's budget).
// Their words are all of the app's: asked for once the first screen can be used, on a link to a song its sheet.
const later = { words: () => firstUsable.then(allWords) };
const wrapPart = (name, key) => lateHomeCard(key, lazyView(() => import('../components/session-wrap.js').then((m) => m[name]), later));
const FirstWeek = wrapPart('FirstWeek', 'first_week');
const RemindAsk = wrapPart('RemindAsk', 'remind');
const JoinedChoirs = defineAsyncComponent(lazyView(() => import('../components/joined-choirs.js').then((m) => m.JoinedChoirs), later));
// Tapped before its code is in (a slow line, the first moments): the sheet itself at once, with the song's name and that it's
// loading, then whole in its place; if it doesn't come, that too, with Try again. A quick open never flashes it.
const sheet = reactive({ coming: false, failed: false, tries: 0 });
const TemplateDialog = defineAsyncComponent(async () => {
    sheet.failed = false;
    const late = setTimeout(() => (sheet.coming = true), LOADING_DELAY_MS); // for the words only, never audio
    try {
        const dialog = await dialogLoader();
        sheet.coming = false;
        return dialog;
    } catch (error) {
        sheet.failed = sheet.coming = true;
        throw error;
    } finally {
        clearTimeout(late);
    }
});
// "I already sing" on Home's first sheet, at /learn/already: fetched while the page is idle, once it's offered.
const CheckComing = {
    components: { VoiceLanes },
    template: '<section class="relative" aria-busy="true" data-lead data-ias data-loading><div data-ias-title></div><div data-lead-sheet><VoiceLanes /></div></section>',
};
const checkLoader = lazyView(() => import('../components/already-sing-card.js').then((m) => m.AlreadySingCard));
const AlreadySingCard = defineAsyncComponent({ loader: checkLoader, loadingComponent: CheckComing, delay: 0 });
// Ready by rehearsal's line (components/rehearsal-plans.js): loaded only for someone with a plan, so a first visit carries none of it.
const RehearsalPlans = defineAsyncComponent(() => import('../components/rehearsal-plans.js').then((m) => m.RehearsalPlans));

const NEXT_SHOWN = 'stackapella.nextPartShown'; // the day the next part's line was last counted as shown

export const ProjectsView = {
    components: { AlreadySingCard, ArcadeRetired, FlyCard, FlyNews, NewsAsk, PaintedBand, HomeSong, PlusHighCard, AiVoiceLabel, LibraryFilters, StorageMeter, CreditLine, CardMenu, HomeCourses, HomeExplore, VoiceStrip, YourChoir, ChoirPanel, ThemeSwitch, Icon, Logo, TemplateDialog, HomeLead, HomeBand, SongCover, InstallCard, WeekCard, WorkoutStrip, StatusChip, Modal, Notice, RemindAsk, FirstWeek, JoinedChoirs, LoadingBlock, RehearsalPlans },
    setup: () => ({ sheet, welcomeBackRow: welcomeBackRow(), saysKey, homeToday, welcomeBackOn, songLeads, yourSongOn, aiOn, sungYet, GROUP_WORDS, templatePartName, ideas, mine, canStart, projects, account, learning, shownTitle, songTitle, formatTime, timeAgo, PART_COLORS, lengthBeats, partsFor, keyLabel, DIFFICULTY, creditsFor, aiPartsOf, navigate, BAND_COLORS, betaStatus, siteHomeUrl, locale }),
    data: () => ({ retired: retiredDue(), otherNews: !retiredDue(), choirFirst: false, h1Record: offerRecord(), offersRoom: offerRoom(), wide: WIDE.matches, welcomed: welcomeBefore(), storageUsage: null, locked: false, taste: false, clip: null, templates: [], openTemplate: null, singers: 4, previewing: false, preparingPreview: false, starting: false, groups: null, choirParts: [], startingChoir: null, betaParts: null, avatarFailed: false, making: false, importProblems: null, sheetScore: null, sheetSaving: false, sheetView: null, sessionStore: null, songsOpen: tabStorage.get('stackapella.songsOpen') === '1', libraryFilters: keptFilters(), lookedAt: lastLooked(), myVoice: false, choirPreview: false, newsCounted: null, yoursOpen: false, songColumns: songColumns(), directedBefore: local.get('stackapella.directsChoir') === '1', askedBefore: local.get('stackapella.askedToRecord') === '1', newing: false, showInfo: false, songLoad: null, songNotHere: null, previewOf: null, playingSong: null, renaming: null, newName: '', onePathModule: null, pathKnown: !onePathOn(), choirKnown: !choirFirstDue({ maybe: true }) }),
    template: `
        <div class="relative min-h-dvh" data-pa-home :data-pa-first="welcomeLeads ? '' : null">
            <PaintedBand :scene="welcomeLeads ? 'morning' : learning.loaded ? 'golden' : ''" />
            <!-- The app's top bar on the site header's grid (app-wrap app-top): the logo where the site's is. -->
            <header class="app-wrap app-top relative justify-between" data-pa-top>
                <!-- The logo goes to the website, in the app's language (Hillel, 2026-11-26: "remove '< Stackapella website' from
                     top of app, users can just click the app logo"); this page is the home. -->
                <div class="flex min-w-0 items-center gap-1 sm:gap-3">
                <a :href="siteHomeUrl(locale.lang)" class="-m-2 flex shrink-0 rounded-xl p-2" :aria-label="t('home.siteHome')" data-logo-site><Logo :size="36" /></a>
                </div>
                <div class="flex min-w-0 items-center gap-2 sm:gap-3">
                <ThemeSwitch v-if="account.loaded" />
                <a v-if="account.me" href="/settings" data-ui="player" class="flex min-w-0 items-center gap-2 rounded-full glass-bubble p-1 text-sm font-semibold text-cream hover:bg-raised sm:pe-3" :aria-label="plus ? t('home.accountLinkPlus', { name: account.me.name }) : t('home.accountLink', { name: account.me.name })" @click.prevent="navigate('/settings')">
                    <img v-if="account.me.avatarUrl && !avatarFailed" :src="account.me.avatarUrl" alt="" class="size-7 rounded-full object-cover" data-avatar @error="avatarFailed = true" />
                    <span v-else class="bubble bubble-sm grid size-8 place-items-center text-[11px] font-bold" aria-hidden="true" data-avatar>{{ initials }}</span>
                    <span class="hidden max-w-32 truncate sm:inline" translate="no">{{ account.me.name }}</span>
                    <!-- Game mode's title screen: you are P1, at your level (docs/game-elements-plan.md) -->
                    <span v-if="plus" class="chip-accent hidden sm:inline-flex">{{ t('home.plus') }}</span>
                </a>
                <!-- Hillel's way into admin: only when the live account.show says this account passed the full admin
                     gate (its admin field; editors and everyone else get no trace of it). The server guards /admin. -->
                <a v-if="account.me?.admin === true" href="/admin" class="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-sm text-muted hover:text-cream" :aria-label="t('home.admin')" :title="t('home.admin')" data-admin-link @click.prevent="navigate('/admin')"><Icon name="shield" :size="16" /><span class="hidden sm:inline">{{ t('home.admin') }}</span></a>
                <template v-if="!account.me && account.loaded">
                    <!-- Settings for a guest: from a phone too, so Contact us is reachable there (feedback2; docs/feedback-plan.md). -->
                    <a v-if="feedback2" href="/settings" class="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-cream" :aria-label="t('settings.title')" :title="t('settings.title')" data-guest-settings @click.prevent="navigate('/settings')"><Icon name="sliders" :size="18" /></a>
                    <a v-else href="/settings#look" class="hidden rounded-full p-1.5 text-muted hover:text-cream sm:block" :aria-label="t('appearance.title')" :title="t('appearance.title')" @click.prevent="navigate('/settings')"><Icon name="sliders" :size="18" /></a>
                    <a href="/signin" class="link-quiet inline-flex min-h-11 items-center text-sm" @click.prevent="navigate('/signin')">{{ t('auth.signIn') }}</a>
                </template>
                </div>
            </header>
            <!-- The content on the same row as the bar and the site's header (app-wrap, in px), so the logo, the controls and
                 the cards share their edges at any width and any browser text size (Hillel, 2026-11-09: "the whole header is
                 narrower"; a 72rem column grew past the 1200 px bar with Chrome's text set larger). -->
            <div class="app-wrap relative pb-16 pt-4">

                        <!-- Hillel's Home design: the course card, the workout and your songs share one width, so their edges line up. -->
            <div class="mt-2 space-y-5">
                <!-- Hear yourself as a choir (components/choir-panel.js; Hillel: "a main panel on the app page ... in the top
                     right"): in the course card's side column on a wide screen, else its own card right after the course
                     (never above the main learning entry); until the course has started, after Your songs (AI never leads,
                     the UX check, 2026-11-29). One place only, so a choir is never said twice. -->
                <!-- What you came for first (the whole-app UX review's ★1, Hillel, 2026-11-29): a choir part to learn, a rehearsal
                     plan, or the song a song link brought a member to and they kept. Its existing row moves here (a Teleport,
                     the same markup), and the course goes to its compact form. Nobody else's Home changes: a brand-new guest's
                     stays as it is (mic2). -->
                <div id="home-came-for" class="space-y-10 empty:hidden" data-came-for></div>
                <!-- A hired singer's parts are on their way: where this device last had some, their place is held. -->
                <section v-if="askedHeld" class="space-y-3" data-your-choir-skel data-asked-skel data-loading aria-busy="true"><span data-skel="eyebrow" aria-hidden="true"></span><span class="block" data-your-choir-skel-card><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span><span data-skel="button" aria-hidden="true"></span></span></section>
                <RehearsalPlans v-if="cameFor === 'rehearsal'" lead />
                <!-- A director's choir leads Home (the Home redesign, section 3 (d)); their own course follows. -->
                <YourChoir :groups="groups ?? []" />
                <!-- A director's choir card arrives with the groups: until then, where this device last had it, its skeleton holds the
                     place, so the plan isn't pushed down once it's drawn (Hillel, 2026-12-04: Home "moves too much" as it loads). Signed out, no groups are coming, so nothing waits for them. -->
                <section v-if="groups === null && directedBefore && !nobody" class="space-y-3" data-your-choir-skel data-loading aria-busy="true"><span data-skel="eyebrow" aria-hidden="true"></span><span class="block" data-your-choir-skel-card><span data-skel="title" aria-hidden="true"></span><span data-skel="line" aria-hidden="true"></span><span data-skel="button" aria-hidden="true"></span></span></section>
                <!-- Our host's welcome back, a slim row over whichever card leads (js/welcome-back.js): once a day, after a day away. -->
                <!-- Over the lead when there's no plan; with the plan it's the chip in the plan's header row (option B, 2026-12-20). -->
                <component :is="welcomeBackRow" v-if="welcomeBackRow && learning.loaded && welcomeBackOn() && !homeToday.planShown && !onPath && !checking" />
                <!-- Your first song under way leads, over the plan (docs/first-song-plan.md). -->
                <HomeSong v-if="!checking" :quiet="!!cameFor" />
                <!-- One path past week one (js/one-path.js, behind its switch): the six weeks are Home's one lead card, in the plan's
                     place, with This week and Your voice in its grid as the plan has them. -->
                <!-- "I already sing": its minute is on the welcome's own sheet, whatever leads otherwise. -->
                <AlreadySingCard v-if="checking" />
                <component :is="onePathModule.OnePathHome" v-else-if="onPath" :quiet="songLeads()"><template v-if="learning.loaded && courseStarted"><WeekCard /><VoiceStrip /></template><template #word><component :is="welcomeBackRow" v-if="welcomeBackRow && learning.loaded && welcomeBackOn()" chip /></template></component>
                <HomeLead v-else :waiting="pathWaits" :compact="order.compactCourse" :slim="!!cameFor" :quiet="songLeads()" :song-first="songLeads()">
                    <template #word><component :is="welcomeBackRow" v-if="welcomeBackRow && learning.loaded && welcomeBackOn() && homeToday.planShown" chip /></template>
                    <!-- The week and Your voice as two of the side panel's blocks, so they spread to the plan's height. -->
                    <template #week><template v-if="learning.loaded && courseStarted"><WeekCard /><VoiceStrip /></template></template>
                    <template v-if="choirInLead" #side><ChoirPanel side /></template>
                </HomeLead>
                <!-- A rehearsal within a week (own or a group's): the most time-bound thing on Home, straight under the hero
                     (the coordinator, 2026-11-24: below the install card it sat under the fold on a phone). -->
                <RehearsalPlans v-if="rehearsalSoon() && cameFor !== 'rehearsal'" />
                <!-- Your voice on a phone (the Home redesign): one row under the card; a wide screen has it in the side column. -->
                <VoiceStrip v-if="!checking && learning.progress.home !== null && learning.progress.home !== undefined" row class="-mt-2" />
                <!-- Fly the Song (js/fly-song.js): one card for everyone, straight under what leads (Hillel, 2026-12-23: "let's now show the CTA to the game in the app"). -->
                <!-- Its announcement first, for someone with an account, in the same place until they're done with it: never both (js/fly-news.js). -->
                <FlyNews v-if="flyCard && flyNews" />
                <FlyCard v-else-if="flyCard && !newsInPlace" />
                <!-- News by email, asked once (js/news-emails.js): where the announcement was for whoever had it, under the game's card for a new account. -->
                <NewsAsk v-if="learning.loaded && !pathWaits && otherNews && cameFor !== 'work' && !(flyCard && flyNews)" home-card="news" />
                <!-- The AI choir under the plan where the side slot isn't shown (a phone): part of the plan, never the one card. -->
                <ChoirPanel v-if="!choirInLead && !choirLate" />
                <!-- Install: a guest's here; a member's below their own work (★1). -->
                <!-- Once, to someone who had game mode on (js/new-here.js), in the asks' place. -->
                <ArcadeRetired v-if="retired" @seen="retired = false" />
                <InstallCard v-if="!account.me" home-card="install" :songs="songsOnlyHere" :here="songsHere" />
                <RemindAsk v-if="firstWeek" home-card="remind" />
                <FirstWeek home-card="first_week" :songs="songsOnlyHere" />
                <!-- Plus's choir_first (docs/plus-sales-plan.md, section 6): the visit after the first AI choir song played through. -->
                <PlusHighCard v-if="choirFirst" surface="choir_first" next="/" @close="choirFirst = false" />
                <JoinedChoirs v-if="aiOn()" /><!-- AI features off: the joined choirs hidden (docs/ai-optional-plan.md) -->
            </div>
            <div class="mt-10 space-y-10">
                <div class="min-w-0 space-y-10">

                    <!-- A part's rehearsal plan (docs/rehearsal-ready-plan.md), where a group's rehearsal shows: today's phrases, and Start. -->
                    <RehearsalPlans v-if="hasRehearsalPlan() && !rehearsalSoon() && cameFor !== 'rehearsal'" />
                    <!-- A choir member's parts to learn, first (docs/agents/handoff-frontend2.md, the groups review): only for someone given a part in a group, so nobody else's Home changes. -->
                    <Teleport defer to="#home-came-for" :disabled="cameFor !== 'choir'">
                    <!-- A part whose rehearsal plan already has its row on Home is left out, so a song shows once (the UX check,
                         2026-11-29); the band goes when that was its only row. -->
                    <HomeBand v-if="choirRows.length" id="band-choir" tone="green" :title="t('groups.learnTitle')" :color="paint(BAND_COLORS.beta)">
                        <template #aside><a href="/groups" class="btn-go" @click.prevent="navigate('/groups')">{{ t('home.seeAll') }}</a></template>
                        <ul class="card divide-y divide-line px-4" data-ui="rows" :data-came-for-lead="cameFor === 'choir' ? '' : null">
                            <li v-for="c in choirRows" :key="c.groupId + c.templateId" class="flex flex-wrap items-center gap-3 py-3" :data-choir-part="c.templateId + ':' + c.partKey">
                                <a :href="'/groups/' + c.groupId" class="min-w-0 flex-1" @click.prevent="navigate('/groups/' + c.groupId)">
                                    <span class="block truncate font-semibold text-cream" translate="no">{{ c.title }}</span>
                                    <span class="block truncate text-sm text-muted">{{ templatePartName({ key: c.partKey, name: c.partKey }) }} · <span :class="c.status === 'started' ? 'text-warn' : ''">{{ t(c.status === 'started' ? 'groups.status.started' : 'groups.status.none') }}</span> · <span translate="no">{{ c.groupName }}</span><span v-if="choirSoon(c)" data-rehearsal-soon> · {{ choirSoon(c) }}</span></span>
                                </a>
                                <button type="button" :class="cameFor === 'choir' && c === choirRows[0] ? 'btn-primary' : 'btn-secondary btn-sm'" :disabled="startingChoir === c.templateId" @click="learnChoirPart(c)">{{ c.status === 'started' ? t('groups.keepLearning') : t('groups.learnPart') }}</button>
                            </li>
                        </ul>
                    </HomeBand>
                    </Teleport>
                    <!-- Someone in a group with nothing to learn yet (no part given, or a director): their choir sits here too, above the library, not at the foot of Home (the choir singer's first-run walk). Nobody outside a group sees either band. -->
                    <HomeBand v-if="groups?.length && !choirParts.length && !directs" id="band-groups" tone="green" :title="t('groups.homeTitle')" :color="paint(BAND_COLORS.beta)">
                        <template #aside><a href="/groups" class="btn-go" @click.prevent="navigate('/groups')">{{ t('home.seeAll') }}</a></template>
                        <ul class="card divide-y divide-line px-4" data-ui="rows">
                            <li v-for="(g, i) in groups" :key="g.id">
                                <a :href="'/groups/' + g.id" class="flex items-center gap-3 py-3" @click.prevent="navigate('/groups/' + g.id)">
                                    <!-- The arcade screen: each choir in a coloured slot with its initial, a look only (P1 is you, in the
                                         header's chip: the UX check, 2026-11-29) -->
                                    <span class="min-w-0 flex-1 truncate font-semibold text-cream" translate="no">{{ g.name }}</span>
                                    <span class="text-sm text-muted" data-ui="rows-count">{{ t('groups.songCount', { count: g.songs }) }}</span>
                                    <span class="go-corner" aria-hidden="true"></span>
                                </a>
                            </li>
                        </ul>
                    </HomeBand>

                    <template v-for="band in bands" :key="band">
                        <!-- What a hired singer was asked to record leads Home, over the course (Hillel, 2026-12-22). -->
                        <Teleport v-if="band === 'beta' && betaParts?.length" defer to="#home-came-for" :disabled="cameFor !== 'work'">
                        <HomeBand id="band-beta" :title="t('projects.betaParts')" :color="paint(BAND_COLORS.beta)">
                            <template #aside><a href="/record" class="btn-go" @click.prevent="navigate('/record')">{{ t('home.seeAll') }}</a></template>
                            <ul class="card divide-y divide-line px-4" :data-came-for-lead="cameFor === 'work' ? '' : null">
                                <li v-for="part in betaShown" :key="part.id">
                                    <a href="/record" class="flex items-center gap-3 py-3" @click.prevent="navigate('/record')">
                                        <span class="size-2.5 shrink-0 rounded-full" :style="{ background: paint(BAND_COLORS.beta) }" aria-hidden="true"></span>
                                        <span class="min-w-0 flex-1"><span class="block font-semibold text-cream" translate="no">{{ part.clip ? part.clip.courseTitle : part.template.title }}</span><span v-if="!part.clip" class="block text-sm text-muted" data-row-part>{{ partName(part) }}<template v-if="saysKey(part, betaParts)"> · {{ t('beta.parts.detailsKey', { key: keyLabel(part.key ?? part.template.key) }) }}</template></span></span>
                                        <StatusChip :tone="betaStatus(part)?.tone ?? 'muted'" :label="betaStatus(part) ? t(betaStatus(part).label) : part.status" />
                                    </a>
                                </li>
                                <li v-if="cameFor === 'work'" class="py-3"><button type="button" class="btn-primary w-full sm:w-auto" data-asked-open @click="navigate('/record')">{{ t('beta.parts.title') }}{{ asked.length > betaShown.length ? ' (' + formatNumber(asked.length) + ')' : '' }}</button></li>
                            </ul>
                        </HomeBand>
                        </Teleport>

                        <WorkoutStrip v-else-if="band === 'workout' && workoutShown && learning.loaded && courseStarted" :compact="trimmed" :start="workoutStart" />
                        <HomeBand v-else-if="band === 'workout' && workoutShown" id="band-workout" :title="t('workout.title')" :color="paint(BAND_COLORS.workout)">
                            <a href="/workout" class="card flex items-center gap-4 p-4 hover:bg-raised/40" @click.prevent="navigate('/workout')">
                                <span class="grid size-12 shrink-0 place-items-center rounded-2xl" :style="{ color: 'var(--color-accent-ink)', background: paint(BAND_COLORS.workout) }"><Icon name="timing" :size="24" /></span>
                                <span class="min-w-0 flex-1 text-sm text-muted">{{ t('workout.card') }}</span>
                                <span class="go-corner" aria-hidden="true"></span>
                            </a>
                        </HomeBand>

                        <HomeBand v-else-if="band === 'songs' && templates.length" id="band-songs" tone="yellow" :sub="songsMerged" :title="songsMerged ? t('home.songs.library') : firstVisit ? t('home.songs.first') : t('home.songs.library')" :count="trimmed && !songsOpen ? '' : t('home.songs.count', { count: allSongs.length })" :color="paint(BAND_COLORS.songs)">
                            <template #aside>
                                <!-- Hillel (2026-10-30): after the first week, three picked for your range and Browse all; the filter only while browsing. -->
                                <!-- Hillel, 2026-12-03: "an expander that shows more can always show less": open, it reads See less. -->
                                <!-- Hillel, 2026-12-03: "change from one see all button to two, one for your songs and one for all songs": the library's
                                     own at its label, always, so its count is never read as yours (the home-top review's bug 4, 2026-12-20). -->
                                <button v-if="trimmed || songsOpen" type="button" class="btn-go" aria-controls="home-songs" :aria-expanded="songsOpen ? 'true' : 'false'" :data-browse-all="songsOpen ? null : ''" data-songs-toggle @click="songsOpen ? closeSongs() : openSongs(true)">{{ songsOpen ? t('home.songs.showFewer') : t('home.seeAllCount', { count: formatNumber(allSongs.length) }) }}</button>
                            </template>
                            <!-- The full library (Hillel, 2026-11-12: "the list is unwieldy"): find a song by its title or its category. -->
                            <LibraryFilters v-if="songsOpen" v-model:filters="libraryFilters" :groups="libraryGroups" :total="allSongs.length" />
                            <p v-if="songsOpen && !songRows.length" class="py-6 text-center text-muted" role="status" data-library-none>{{ t('home.songs.filter.none') }} <button type="button" class="link tap-44" @click="libraryFilters = { group: null, query: '' }">{{ t('home.songs.filter.clear') }}</button></p>
                            <ul id="home-songs" class="gap-3" :class="(songsOpen ? 'grid grid-cols-2 pt-2 md:grid-cols-3' : '-mx-4 flex snap-x scroll-px-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0') + (trimmed && !songsMerged ? '' : ' lg:grid-cols-4')">
                                <!-- Home v2 with no songs of your own: New song leads the library's row (one row, no labels). -->
                                <li v-if="songsMerged && !yourSongs.length && !songsOpen" class="w-40 shrink-0 snap-start md:w-auto">
                                    <button type="button" class="flex w-full flex-col gap-2 rounded-3xl p-1 text-start hover:bg-raised/50" data-new-song @click="newing = true">
                                        <span class="flex h-28 items-center justify-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line font-semibold text-cream"><span class="bubble bubble-sm grid size-8 place-items-center" style="--bubble: var(--primary); --bubble-ink: var(--primary-ink)" aria-hidden="true" data-ui="plus-disc"><Icon name="plus" :size="18" /></span>{{ t('projects.new') }}</span>
                                        <span class="t-hint px-1">{{ t('home.yours.newHint') }}</span>
                                    </button>
                                </li>
                                <template v-for="item in songRows" :key="item.key">
                                <!-- A category's heading, over its songs, while the whole library shows by category. -->
                                <li v-if="item.heading" class="col-span-full mt-8 first:mt-0" :data-library-heading="item.group"><h3 class="t-group flex items-baseline gap-2.5"><span>{{ t(GROUP_WORDS[item.group] ?? GROUP_WORDS.more) }}</span> <span class="t-group-count">{{ item.count }}</span></h3></li>
                                <li v-else class="group relative" :class="songsOpen ? '' : 'w-40 shrink-0 snap-start md:w-auto'" data-song-card>
                                    <!-- Game mode's daily challenge: today's song card wears its tag (docs/game-elements-plan.md) -->
                                    <button type="button" class="flex w-full flex-col gap-2 rounded-3xl p-1 text-start hover:bg-raised/50" data-ui="cartridge" @click="songTap(item)">
                                        <span class="relative block">
                                            <SongCover :song="item.tpl" :voices="item.tpl.parts.map((p) => p.key)" :seed="seedOf(item.tpl.id)" />
                                            <!-- The tags at the top left; the top right is the preview's Play. -->
                                            <span class="absolute end-14 start-3 top-3 flex flex-wrap gap-1">
                                                <!-- New, or Carol season (retention plan, idea 5): one pick at most, in the singer's range. -->
                                                <span v-if="!songsOpen && news?.item === item" data-ui="tag" data-tone="yellow" class="rounded-full bg-raised px-2 py-0.5 text-[10px] font-bold text-cream" data-news-tag :data-news="news.kind">{{ newsWords }}</span>
                                                <span v-if="creditsFor(item.tpl.id).length" data-ui="tag" data-tone="cyan" class="rounded-full bg-raised px-2 py-0.5 text-[10px] font-bold text-accent-strong">{{ t('home.songs.realVoices') }}</span>
                                                <span v-else-if="!item.tpl.reviewed" data-ui="tag" data-tone="pink" class="rounded-full bg-raised px-2 py-0.5 text-[10px] text-muted">{{ t('projects.draft') }}</span>
                                                <!-- The card's Play sings its AI parts too (js/ai-voices.js): the card says so, once, beside its other tags. -->
                                                <AiVoiceLabel v-if="aiPartsOf(item.tpl.id).length" tag data-card-ai />
                                            </span>
                                        </span>
                                        <span class="px-1 font-semibold leading-tight text-cream" translate="no" data-ui="cartridge-title">{{ songTitle(item.tpl) }}</span>
                                        <span class="t-hint px-1" :aria-label="singerText(item.tpl) + ' · ' + t(DIFFICULTY[item.tpl.difficulty] ?? DIFFICULTY.beginner)"><span aria-hidden="true">{{ singerCount(item.tpl) }} · {{ t(DIFFICULTY[item.tpl.difficulty] ?? DIFFICULTY.beginner) }}</span></span>
                                        <!-- Why it's here (the consultant's UX review, item 9): among Home's picks for your range, the part that fits it. -->
                                        <span v-if="!songsOpen && trimmed && fitPart(item.tpl)" class="px-1 text-[13px] text-cream/80" data-card-why>{{ t('home.songs.why.fits', { part: fitPart(item.tpl) }) }}</span>
                                    </button>
                                    <!-- Hillel: the preview's Play at the picture's top right, on hover (always on touch); a tap on the card still opens it. -->
                                    <button type="button" class="card-tools tap-44 absolute end-3 top-3 grid size-9 place-items-center rounded-full glass-bubble" :class="songOn(item.tpl.id) ? 'is-on bg-accent text-accent-ink' : 'bg-panel text-cream'" :aria-label="songOn(item.tpl.id) ? t('home.songs.stopNamed', { title: songTitle(item.tpl) }) : t('home.yours.playNamed', { title: songTitle(item.tpl) })" :aria-pressed="songOn(item.tpl.id) ? 'true' : 'false'" data-song-play @click="playLibrary(item.tpl)"><Icon :name="songOn(item.tpl.id) ? 'stop' : 'play'" :size="16" /></button>
                                </li>
                                </template>
                                <li v-if="!trimmed && !songsOpen && hiddenSongs" class="w-40 shrink-0 snap-start md:w-auto">
                                    <button type="button" class="flex w-full flex-col gap-2 rounded-3xl p-1 text-start hover:bg-raised/50" aria-controls="home-songs" :aria-expanded="'false'" data-browse-all @click="openSongs(true)">
                                        <span class="flex h-28 items-center justify-center gap-2 rounded-2xl border border-edge bg-panel px-3 text-center font-semibold text-cream"><span class="go" data-go="more">{{ t('home.songs.browseAll') }}</span></span>
                                        <span class="t-hint px-1">{{ t('home.songs.more', { count: hiddenSongs }) }}</span>
                                    </button>
                                </li>
                            </ul>
                            <!-- The end of the full library: ask for the song that isn't here (song requests, N7; while it's on, and staff before). -->
                            <p v-if="songsOpen && requestsOn" class="t-hint mt-4 text-center" data-request-song>{{ t('requests.notHere') }} <a href="/requests?ask" class="link tap-44" @click.prevent="navigate('/requests?ask')">{{ t('requests.askLink') }}</a></p>
                        </HomeBand>

                        <Teleport v-else-if="band === 'projects'" defer to="#home-came-for" :disabled="cameFor !== 'song'">
                        <!-- Home v2 (home-v2-spec.md section 4): one Songs section, your songs and the library as two rows under it,
                             each with its own See all (Hillel, 2026-12-03). -->
                        <div v-if="songsMerged" class="mb-4 space-y-2" data-home-songs>
                            <div class="flex flex-wrap items-center justify-between gap-3">
                                <h2 id="songs-title" class="text-lg font-semibold text-cream">{{ t('home.songs.title') }}</h2>
                            </div>
                            <p v-if="!yourSongs.length" class="text-sm text-muted" data-songs-empty>{{ t('home.songs.emptyMerged') }}</p>
                        </div>
                        <HomeBand v-if="!songsMerged || yourSongs.length" id="band-projects" :sub="songsMerged" :title="t('projects.title')" :color="paint(BAND_COLORS.projects)">
                            <!-- Your songs' own See all, only with more than the three shown; open in place, See less. -->
                            <template v-if="songsMerged && trimmed && yourCards.length > 3" #aside>
                                <button type="button" class="btn-go" aria-controls="home-yours" :aria-expanded="yoursOpen ? 'true' : 'false'" :data-yours-all="yoursOpen ? null : ''" data-yours-toggle @click="yoursOpen ? closeYours() : (yoursOpen = true)">{{ yoursOpen ? t('home.yours.showFewer') : t('home.seeAllCount', { count: formatNumber(yourCards.length) }) }}</button>
                            </template>
                            <!-- The free plan's limit is storage (Hillel, 2026-11-07): its meter here once it's 80% full, with the way to Plus. -->
                            <StorageMeter v-if="storageNear" :usage="storageUsage" link class="mb-4" data-storage-meter />
                            <ul id="home-yours" class="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0" :class="trimmed && !songsMerged ? '' : 'lg:grid-cols-4'">
                                <!-- Home v2: New song first, then your three latest. -->
                                <li v-if="songsMerged" class="w-40 shrink-0 snap-start md:w-auto">
                                    <button type="button" class="flex w-full flex-col gap-2 rounded-3xl p-1 text-start hover:bg-raised/50" data-new-song @click="newing = true">
                                        <span class="flex h-28 items-center justify-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line font-semibold text-cream"><span class="bubble bubble-sm grid size-8 place-items-center" style="--bubble: var(--primary); --bubble-ink: var(--primary-ink)" aria-hidden="true" data-ui="plus-disc"><Icon name="plus" :size="18" /></span>{{ t('projects.new') }}</span>
                                        <span class="t-hint px-1">{{ t('home.yours.newHint') }}</span>
                                    </button>
                                </li>
                                <li v-for="c in shownYours" :key="c.key" class="group relative w-40 shrink-0 snap-start md:w-auto" :data-kind="c.kind">
                                    <!-- Hillel: every song of yours looks the same, like a library song (the picture, its title and details underneath); only its tag differs. A tap opens it. -->
                                    <button type="button" class="flex w-full flex-col gap-2 rounded-3xl p-1 text-start hover:bg-raised/50" data-ui="cartridge" :data-came-for-lead="c.key === cameForCard ? '' : null" :aria-label="t('projects.open', { title: c.title })" :aria-describedby="c.warning || c.tag ? 'says-' + c.key : null" @click="c.open()">
                                        <span class="relative block">
                                            <SongCover :class="c.kind === 'draft' ? 'border-dashed' : ''" :song="c.song" :parts="c.parts" :mine="c.mine" :seed="seedOf(c.key)" />
                                            <!-- Never under Play, which has the picture's other corner: a longer one (a friend's name) ends in dots. -->
                                            <span v-if="c.tag" :id="'says-' + c.key" data-ui="tag" :data-tone="c.warn ? 'yellow' : 'cyan'" style="max-width: calc(100% - 4rem);" class="absolute start-3 top-3 truncate rounded-full bg-raised px-2 py-0.5 text-[10px] font-bold" :class="c.warn ? 'text-warn' : 'text-accent-strong'" translate="no">{{ c.tag }}</span>
                                        </span>
                                        <span class="truncate pe-9 ps-1 font-semibold leading-tight" data-ui="cartridge-title" :class="c.named ? 'text-cream' : 'italic text-muted'" :translate="c.named ? 'no' : null">{{ c.title }}</span>
                                        <span v-if="c.warning" :id="'says-' + c.key" class="px-1 text-[13px] font-semibold leading-tight text-warn" data-card-warning>{{ c.warning }}</span>
                                        <span v-else class="t-hint px-1" :class="c.mine ? '' : 'truncate'" :data-parts-you="c.mine ? '' : null">{{ c.meta }}</span>
                                    </button>
                                    <!-- Your concert date, at the start (retention batch 2026-11-30, item 2): the song you came for leads Home,
                                         and its one quiet line asks the day you sing it, opening Ready by rehearsal's date. Not once a plan exists
                                         (the plan leads Home then), and only for a song a part page brought, never the course's. -->
                                    <p v-if="c.key === cameForCard && cameForPlan" class="mt-4 px-1 text-sm text-muted md:mt-2" data-came-for-plan>{{ cameForPlan.name ? t('rehearse.leadAsk', { part: cameForPlan.name }) : t('rehearse.leadAskIt') }} <button type="button" class="link tap-44 text-start" data-came-for-pick @click="pickRehearsalDay">{{ t('rehearse.leadPick') }}</button> {{ t('rehearse.leadThen') }}</p>
                                    <button v-else-if="c.h1" type="button" class="link tap-44 px-1 text-start text-sm" data-h1-offer="home" @click="openHarmonyLine(c.projectId)">{{ t('course.h1.home') }}</button>
                                    <!-- The next part of your song (js/next-part.js; behind next_part): one card, the newest with parts still to sing. -->
                                    <button v-else-if="c.np" type="button" class="link tap-44 px-1 text-start text-sm" :data-next-part="c.np.key" @click="openNextPart(c.np)">{{ c.np.fits ? t('nextPart.homeFits', { part: c.np.name }) : t('nextPart.home', { part: c.np.name }) }}</button>
                                    <button type="button" class="card-tools tap-44 absolute end-3 top-3 grid size-9 place-items-center rounded-full glass-bubble disabled:opacity-50" :class="songOn(c.key) ? 'is-on bg-accent text-accent-ink' : 'bg-panel text-cream'" :disabled="!c.play" :title="c.play ? null : c.why" :aria-label="!c.play ? c.why : songOn(c.key) ? t('home.songs.stopNamed', { title: c.title }) : t('home.yours.playNamed', { title: c.title })" :aria-pressed="songOn(c.key) ? 'true' : 'false'" data-song-play @click="c.play && c.play()"><Icon :name="songOn(c.key) ? 'stop' : 'play'" :size="16" /></button>
                                    <CardMenu class="card-tools absolute end-0 top-[7.1rem]" :label="t('home.yours.moreNamed', { title: c.title })" :items="c.menu" />
                                </li>
                                <!-- Yours first, then a blank one with a plus (New song) as the last card (the UX check, 2026-11-29: the song you came
                                     for sat second); after the first week, the two latest, and See all. -->
                                <li v-if="!songsMerged" class="w-40 shrink-0 snap-start md:w-auto">
                                    <!-- Hillel's design: "+ New song" in a dashed card, how to start under it. -->
                                    <button type="button" class="flex w-full flex-col gap-2 rounded-3xl p-1 text-start hover:bg-raised/50" data-new-song @click="newing = true">
                                        <span class="flex h-28 items-center justify-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line font-semibold text-cream"><span class="bubble bubble-sm grid size-8 place-items-center" style="--bubble: var(--primary); --bubble-ink: var(--primary-ink)" aria-hidden="true" data-ui="plus-disc"><Icon name="plus" :size="18" /></span>{{ t('projects.new') }}</span>
                                        <span class="t-hint px-1">{{ t('home.yours.newHint') }}</span>
                                    </button>
                                </li>
                            </ul>
                            <p v-if="!yourSongs.length && !songsMerged" class="mt-3 text-sm text-muted">{{ t('home.yours.empty') }}</p>
                            <div v-if="trimmed && yourCards.length > 2 && !songsMerged" class="mt-3 flex justify-center">
                                <button type="button" class="btn-secondary btn-sm" :aria-expanded="yoursOpen ? 'true' : 'false'" data-yours-all @click="yoursOpen = !yoursOpen">{{ yoursOpen ? t('home.yours.showFewer') : t('home.yours.seeAll', { count: yourCards.length }) }}</button>
                            </div>
                        </HomeBand>
                        </Teleport>
                        <InstallCard v-if="band === 'projects' && account.me && firstWeek" home-card="install" :songs="songsOnlyHere" :here="songsHere" />
                        <!-- AI never leads (the UX check, 2026-11-29): until the course has started, the choir card waits here, after Your songs. -->
                        <ChoirPanel v-if="band === 'projects' && choirLate" />
                    </template>

                    <!-- Hillel: the Plus courses at the bottom of Home, below the song library; not in a new singer's first week. -->
                    <!-- Explore (the Home redesign, 2026-12-02): after week one, what there is to try, above More courses. -->
                    <HomeExplore v-if="!firstWeek" :groups="groups ?? []" @gift="openCarols" />
                    <HomeCourses v-if="!firstWeek" />
                    <!-- Past week one the one card for you sits at Home's foot (Home v2, home-v2-spec.md section 6). -->
                    <InstallCard v-if="!firstWeek && account.me" home-card="install" :songs="songsOnlyHere" :here="songsHere" />
                    <RemindAsk v-if="!firstWeek" home-card="remind" />
                    <!-- Week one's foot line (the Home redesign, (b)): behind auth.config homeWeekOne, off until after the 12-13 read. -->
                    <p v-if="firstWeek && account.config?.homeWeekOne === true" class="text-sm text-muted" data-week-one-foot>{{ t('home.weekOneFoot') }}</p>
                    <!-- A director's way in (the whole-app UX review, item 11): one quiet line for an adult account with no choir
                         group yet, never a card; Start a group opens on its sheet. -->
                    <p v-if="choirWayShown" class="text-sm text-muted" data-home-choir-way>{{ t('home.choirWay.ask') }} <a href="/groups?start=1" class="link-quiet tap-44" @click.prevent="startChoirGroup">{{ t('home.choirWay.go') }}</a></p>
                </div>

                <aside class="space-y-4">
                </aside>
            </div>

            <Modal v-if="openTemplate && showInfo && sheet.coming" :title="songTitle(openTemplate)" title-is-content wider sheet @close="closeTemplate"><LoadingBlock :failed="sheet.failed" @retry="retrySheet" /></Modal>
            <TemplateDialog v-if="openTemplate && showInfo" :key="'sheet-' + sheet.tries" :template="openTemplate" :credits="creditsFor(openTemplate.id)" :singers="singers" @singers="(n) => { singers = n; if (previewing && !locked) previewLevels(); }"
                :mine="myVoice" @mine="chooseMine" @make="navigate('/t/' + encodeURIComponent(openTemplate.id) + '/choir')" :previewing="previewing" :preparing="preparingPreview" :load="songLoad" :fresh="!sungYet()" :not-here="songNotHere" :starting="starting" @retry="pickTemplate(openTemplate)" @version="switchVersion" @copy="navigate('/create?copy=' + openTemplate.id)" @close="closeTemplate" @preview="preview" @start="start()" @voice="beTheVoice" @take="takeAway" :locked="locked" :taste="taste" @signup="navigate(signUpForSong)" />
            <Modal v-if="renaming" :title="t('home.yours.renameTitle')" @close="renaming = null">
                <form class="space-y-4" @submit.prevent="saveName">
                    <label class="block space-y-1"><span class="text-sm font-semibold text-cream">{{ t('home.yours.nameLabel') }}</span>
                        <input v-model="newName" type="text" maxlength="80" class="input w-full" data-autofocus /></label>
                    <div class="flex justify-end gap-2">
                        <button type="button" class="btn-ghost" @click="renaming = null">{{ t('common.cancel') }}</button>
                        <button type="submit" class="btn-primary" :disabled="!newName.trim()">{{ t('common.save') }}</button>
                    </div>
                </form>
            </Modal>
            <Modal v-if="newing" :title="t('projects.new')" @close="newing = false">
                <div class="space-y-3" data-new-sheet>
                    <button type="button" class="card-interactive flex w-full items-start gap-3 p-4 text-start" @click="makeOne">
                        <span class="bubble grid size-10 shrink-0 place-items-center"><Icon name="sparkle" :size="20" /></span>
                        <span><span class="block font-semibold text-cream">{{ t('home.new.make') }}</span><span class="text-sm text-muted">{{ t('home.new.makeHint') }}</span></span>
                    </button>
                    <button type="button" class="card-interactive flex w-full items-start gap-3 p-4 text-start" @click="newProject">
                        <span class="bubble grid size-10 shrink-0 place-items-center"><Icon name="mic" :size="20" /></span>
                        <span><span class="block font-semibold text-cream">{{ t('home.new.record') }}</span><span class="text-sm text-muted">{{ t('home.new.recordHint') }}</span></span>
                    </button>
                    <!-- Open a file (Hillel, 2026-12-03: "move 'open a file' from the 2nd step to the 1st step"): a third way in here. -->
                    <label class="card-interactive flex w-full cursor-pointer items-start gap-3 p-4 text-start has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--ring)" data-new-open>
                        <span class="bubble grid size-10 shrink-0 place-items-center"><Icon name="arrowDown" :size="20" /></span>
                        <span><span class="block font-semibold text-cream">{{ t('create.home.import') }}</span><span class="text-sm text-muted">{{ sheetMusic ? t('create.home.importHintSheet') : t('create.home.importHint') }}</span></span>
                        <!-- Sheet music too (docs/sheet-music-plan.md), after the first week -->
                        <input type="file" :accept="sheetMusic ? '.json,application/json,.musicxml,.mxl,.xml,.mid,.midi,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,audio/midi' : '.json,application/json'" class="sr-only" data-open-file @change="importFile($event.target.files[0]); $event.target.value = ''" />
                    </label>
                    <div v-if="importProblems" class="space-y-2">
                        <Notice tone="warn">
                            <p>{{ t('create.home.importBroken') }}</p>
                            <ul class="mt-1 list-disc ps-5 text-sm"><li v-for="(p, i) in importProblems.problems.slice(0, 5)" :key="i">{{ p }}</li></ul>
                        </Notice>
                        <button type="button" class="btn-secondary" @click="openBroken">{{ t('create.home.openAnyway') }}</button>
                    </div>
                    <!-- Ideas (docs/ideas-app-plan.md), once open: someone's tune, waiting for your voice -->
                    <a v-if="ideas.open" href="/ideas" class="card-interactive flex w-full items-start gap-3 p-4 text-start" data-new-ideas @click.prevent="navigate('/ideas')">
                        <span class="bubble grid size-10 shrink-0 place-items-center"><Icon name="note" :size="20" /></span>
                        <span><span class="block font-semibold text-cream">{{ t('home.new.ideas') }}</span><span class="text-sm text-muted">{{ t('home.new.ideasHint') }}</span></span>
                    </a>
                </div>
            </Modal>
            <!-- Make your own (Hillel's 93.png): each way in a card with its own tinted icon and a chevron; the same list, tighter. -->
            <Modal v-if="making" :title="t('create.home.make')" :subtitle="t('create.home.makeHint')" @close="making = false">
                <div class="space-y-2.5">
                    <button v-for="way in makeWays" :key="way.mode" type="button" class="card-interactive flex min-h-11 w-full items-center gap-3 p-4 text-start" data-make-option :data-new-hum="way.mode === 'hum' ? '' : null" @click="navigate('/create?mode=' + way.mode)">
                        <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent" aria-hidden="true" data-make-icon><Icon :name="way.icon" :size="20" /></span>
                        <span class="min-w-0 flex-1"><span class="block font-semibold text-cream" data-ui="option-title">{{ t(way.title) }}</span><span class="block text-sm text-muted">{{ t(way.hint) }}</span></span>
                        <Icon name="chevron" :size="18" class="shrink-0 -rotate-90 text-muted rtl:rotate-90" aria-hidden="true" />
                    </button>
                </div>
            </Modal>
            <component :is="sheetView" v-if="sheetScore && sheetView" :score="sheetScore" :busy="sheetSaving" @close="sheetScore = null" @make="makeFromSheet" />
            <CreditLine />
            </div>
        </div>`,
    computed: {
        /** The one Songs section open in full: your songs and the library (its toggle then reads See less). */
        /** The guest's Settings icon on phones too (auth.config's feedback2). */
        feedback2: () => !!account.config?.feedback2,
        h1Shown() {
            return this.yourCards.some((c) => c.h1);
        },
        /** Tomorrow's two phrases for the Today line (its pick in week one too): the newest song with some kept from an earlier day. */
        phrasesUp() {
            for (const p of [...projects.list].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))) {
                if (p.course) continue;
                const entry = tomorrowFor(p.id);
                if (entry) return { projectId: p.id, title: shownTitle(p), entry };
            }
            return null;
        },
        /**
         * The next part of your song (js/next-part.js; behind next_part): the newest song from a template with some of its parts
         * sung by you and some not, and the part to sing next, by your range at the song's key. Never a lesson's or the beta's,
         * a friend's or a choir song, nor Michael, Row while the first week's harmony line is offered on it. Like the harmony
         * line's card, it's a standing line that takes no offer slot, and shows only while the session has room for one.
         */
        /** Past the first week, Today has one pick (the UX review's item 14): the next part and the workout are its. */
        onePick: () => !inFirstWeek(),
        /** The workout's band: past the first week only when it's the day's one pick. */
        workoutShown() {
            if (this.onPath) return false; // One path's warm-up is its first piece
            return !this.onePick || workoutPicked(homeToday.pick);
        },
        /** The workout band's own Start: not past the first week, nor when week one's Today line offers the workout (one Start). */
        workoutStart() {
            return !this.onePick && homeToday.pick !== 'workout';
        },
        nextUp() {
            if (!account.config?.nextPart || !this.offersRoom) return null; // waits once the session's two offers have shown (asks.js offerRoom)
            for (const p of [...projects.list].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))) {
                if (!p.template?.id || p.course || p.beta || p.idea || p.shared || p.choir || p.readOnly || !p.yourParts?.length || p.id === songThread.song?.project) continue;
                if (tuneKept(p) && !lineSung(p)) continue;
                const parts = this.templates.find((s) => s.id === p.template.id)?.parts ?? ownRecord(p.template.id)?.template?.parts;
                if (!parts?.length) continue;
                const pick = nextPart({ parts, sung: p.yourParts, range: learning.progress.range ?? null, transpose: p.transpose ?? 0 });
                if (!pick) continue;
                const part = parts.find((x) => x.key === pick.key);
                return { projectId: p.id, key: pick.key, fits: pick.fits, name: templatePartName(part), title: shownTitle(p) };
            }
            return null;
        },
        /**
         * The choir panel in the course card: its side column on a wide screen, and once the course has started, the plan's
         * featured panel on a phone too (Hillel, 2026-12-03: "a panel under today's song"). Once the course has loaded.
         */
        choirInLead() {
            // Not while the course is one slim line (what they came for leads, ★1): the panel takes its own card then.
            return (this.wide || this.courseStarted) && learning.loaded && !learning.failed && !this.cameFor && !this.choirLate && choirPanelShown();
        },
        /** Until the course has started, the choir panel sits after Your songs, never near the top (AI never leads). */
        choirLate() {
            return !learning.loaded || !this.courseStarted;
        },
        /** Make your own's ways in, each with its own icon; Hum a tune only for staff or once the server switches it on. */
        makeWays() {
            const hum = account.me?.staff || account.config?.humTune;
            return [
                { mode: 'sing', icon: 'mic', title: tk('create.home.sing'), hint: tk('create.home.singHint') },
                { mode: 'chords', icon: 'hash', title: tk('create.home.chords'), hint: tk('create.home.chordsHint') },
                ...(hum ? [{ mode: 'hum', icon: 'wave', title: tk('create.home.hum'), hint: tk('create.home.humHint') }] : []),
                { mode: 'write', icon: 'note', title: tk('create.home.write'), hint: tk('create.home.writeHint') },
            ];
        },
        nobody: () => account.loaded && !account.me,
        plus: () => account.me?.plan === 'plus',
        /** Every library song opens with an account (2026-11-07); a guest's locked song asks for a free one. */
        signedIn: () => !!account.me,
        signUpForSong: (vm) => `/signin?mode=signup&for=library&next=${encodeURIComponent('/?song=' + (vm.openTemplate?.id ?? ''))}`,
        /** Storage 80% full on the free plan, past the first week: Home shows the meter (usage.show, read once). */
        storageNear: (vm) => !vm.plus && !vm.firstWeek && !!vm.storageUsage?.storage?.limitBytes && vm.storageUsage.storage.usedBytes / vm.storageUsage.storage.limitBytes >= 0.8,
        /** The projects that count toward the free plan's limit (the course's own don't). */
        /** Songs of your own (not the course's, nor friends', nor your first song, which lesson 1 makes): the first week reads it. */
        used: () => projects.list.filter((p) => !p.course && !p.shared && !p.yourSong).length,
        /**
         * Open a file takes sheet music after the first week (the coordinator's default for import),
         * once the server's sheetImport switch is on (it keeps imports private), and for staff before.
         */
        sheetMusic() {
            return !this.firstWeek && !!(account.me?.staff || account.config?.sheetImport);
        },
        /** Song requests (N7): while the switch is on, and for staff before. */
        requestsOn: () => !!(account.config?.songRequests || account.me?.songRequests || account.me?.staff),
        /**
         * A new singer's first week (Hillel: "Yes, hide in week one"): Plus's courses and the free-song
         * meter with Get Plus wait until a song is made, unit 4 is reached, or the week is over.
         */
        /** Directs a choir group: Your choir leads, its Open the one primary, so the course card's buttons step back. */
        directs() {
            return directed(this.groups ?? []).length > 0;
        },
        firstWeek() {
            // From when they began (a device that hasn't is new: js/first-week.js); a song made ends it too.
            if (this.used > 0 || !inFirstWeek()) return false;
            const early = (learning.course?.units ?? []).slice(0, 3).flatMap((u) => u.lessons.map((l) => l.id));
            return !early.length || !early.every((id) => learning.progress.lessons?.[id]?.stars);
        },
        /** Recordings kept only on this device: signed out, or past the plan (signed in, the rest are in the account). */
        songsOnlyHere: () => projects.all.some((p) => p.recorded && (!account.me || p.notSaved || p.beta || p.course)),
        /** A guest's own songs recorded here and their takes, for the install card's account form (N2). */
        songsHere() {
            const songs = projects.all.filter((p) => p.recorded && !p.course && !p.beta && !p.deleted);
            return { songs: songs.length, takes: songs.reduce((sum, p) => sum + (p.recordedCount ?? 0), 0) };
        },
        /** The first visit's Home, from its first frame where this device had it last (components/home.js). */
        welcomeLeads: (vm) => vm.checking || (learning.loaded ? !vm.courseStarted : vm.welcomed),
        /** "I already sing" is open (/learn/already): Home stays the first visit's while it's sung, though the course begins with their note. */
        checking: () => route.name === 'alreadySing',
        courseStarted: (vm) => !vm.checking && (Object.keys(learning.progress.lessons).length > 0 || !!learning.progress.startedAt),
        /** One path leads Home (js/one-path.js): its offer, a day of it, or week 6's end; never for someone who came for a song. */
        onPath() {
            return !this.cameFor && !this.pathWaits && !!this.onePathModule?.onePathShows();
        },
        /** One path may lead and that isn't settled yet (settlePath): Home's lead keeps its skeleton till it's known which it is. */
        pathWaits() {
            const { path } = learning.progress;
            return !this.pathKnown && !this.cameFor && learning.loaded && !inFirstWeek() && !(path?.notNowAt && !path.startedAt);
        },
        /** ... and no other ask takes the day meanwhile: Plus's choir_first goes before it, and keeps the day itself till it's known. */
        pathHolds: (vm) => vm.pathWaits && vm.choirKnown,
        firstVisit() {
            return !this.courseStarted && !this.used;
        },
        /** Fly the Song's announcement: not in a visit that says the old look has gone (`otherNews`), so there's one piece of news at a time. */
        flyNews: (vm) => vm.otherNews && flyNewsShown(),
        /** The question about news stands where the announcement stood, for whoever had it. */
        newsInPlace: () => hereBefore() && cardTurn() === 'news',
        /** Fly the Song's card: while the switch is on, once a first lesson is done or a song is theirs (never in a first lesson's way). */
        flyCard() {
            // With the welcome drawn from the first frame (`welcomed`), the card is too: a moment later it pushed the songs down.
            return (learning.loaded || this.welcomed) && flyCardShown() && this.cameFor !== 'work'; // a hired singer's Home is what they were asked to record
        },
        /**
         * What this singer came for, shown first on Home (the whole-app UX review's ★1): `work` (a hired singer asked to
         * record something, still to do), `rehearsal` (a rehearsal plan still
         * on), `choir` (a part given in a choir group, with no plan yet), `song` (a member who came by a song link and kept that song), or
         * null. A guest is never `song`, so a brand-new guest's Home stays as it is (mic2).
         */
        /**
         * Lead a choir? Start a choir group: an adult account, its groups known and none, nor a part given in one. In week one
         * only: after it, Explore's Lead a choir tile says the same (the Home redesign: never both).
         */
        choirWayShown() {
            return this.firstWeek && account.me?.isAdult === true && Array.isArray(this.groups) && !this.groups.length && !this.choirParts.length;
        },
        cameFor() {
            if (this.asked.length || this.askedHeld) return 'work';
            // A rehearsal plan first: its row says the part, the song and the days left ("Tenor, Amazing Grace · 4 days to
            // rehearsal"), the review's own example; a choir member's group parts make one when the group has a date.
            if (this.hasRehearsalPlan()) return 'rehearsal';
            if (this.choirParts.length) return 'choir';
            const arrived = account.me ? arrivalPart() : null;
            if (arrived && (songThread.read ? songThread.song?.id === arrived.song : songLeads())) return null; // the song's own card leads (js/song-thread.js)
            if (arrived && projects.list.some((p) => (p.template?.id ?? p.templateId) === arrived.song && !p.course && !p.choir && !p.beta)) return 'song';
            return null;
        },
        /** A choir member's parts to learn, less those a rehearsal plan's row on Home already shows (its first two, soonest first). */
        choirRows() {
            const d = new Date();
            const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const shown = (learning.progress?.rehearsals ?? []).filter((p) => !p.removedAt && p.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2);
            return this.choirParts.filter((c) => !shown.some((p) => p.songId === c.templateId && p.partKey === c.partKey));
        },
        /** The part a song link brought them for, while Home leads with its song and no plan exists yet: Pick the day's way in. */
        cameForPlan() {
            if (this.cameFor !== 'song') return null;
            const arrived = arrivalPart();
            if (!arrived?.song || !arrived?.part) return null;
            // The part by its name, lower case mid-sentence ("Singing the alto soon?"; "la voz de contralto").
            const name = templatePartName({ key: arrived.part, name: '' }).toLocaleLowerCase();
            return { ...arrived, name };
        },
        /** The kept song's card when a song link is what they came for: the game skin frames it as Home's lead. */
        cameForCard() {
            if (this.cameFor !== 'song') return null;
            const song = arrivalPart()?.song;
            return this.yourCards.find((c) => c.kind === 'project' && c.song?.id === song)?.key ?? null;
        },
        order() {
            return homeBands({ betaSinger: !!account.me?.betaSinger, betaWaiting: betaWaiting(this.betaParts), recentProject: sangThisWeek(projects.list), features: { workout: this.courseStarted } });
        },
        /** The library's cards: the catalogue, all of it or the Plus songs. */
        allSongs() {
            return this.templates.map((tpl, n) => ({ kind: 'song', key: tpl.id, tpl, n }));
        },
        /**
         * Your songs as one kind of card (Hillel: "make all the songs look the same"): a recording, a
         * song you wrote, a draft or a friend's song, each with its title, one line, a small tag, how
         * it opens, how it plays (or why it can't) and its More menu.
         */
        yourCards() {
            return this.yourSongs.map((item) => {
                if (item.kind === 'project') {
                    const p = item.p;
                    // What a singer has to know of it takes the line under the title, whole: the tag shares its row with Play, and is for a word or two.
                    const waits = (p.readOnly === 'plus_ended' && p.shared && teams.on) || (p.readOnly === 'plus_needed' && teams.private);
                    const warning = p.notSaved && account.me ? t('cloud.notSaved') : p.readOnly && !waits ? t('cloud.readOnly') : null;
                    const tag = warning ? [null, false] : p.readOnly === 'plus_ended' && p.shared && teams.on ? [t('together.paused.tag'), true] : p.readOnly === 'plus_needed' && teams.private ? [t('together.private.tag'), true] : p.shared ? [p.shared.removed ? t('together.cardGone') : t('together.cardWith', { owner: p.shared.owner?.name ?? '' }), false] : p.course ? [t('home.projects.fromCourse'), false] : earlierVersion(p) ? [t('home.yours.earlier'), false] : [null, false];
                    // A unit's song (retention row 8) with a take kept says how much of it is you: "1 of 4 parts is you"; in game
                    // mode its cover's rows for your parts are lit, the others hollow.
                    const yours = p.course?.unitSong && p.recordedCount > 0 && p.template;
                    const meta = yours ? t('home.yours.partsYou', { mine: p.recordedCount, count: p.partCount }) : [t('studio.partCount', { count: p.partCount }), t('projects.edited', { when: timeAgo(p.updatedAt) })].join(' · ');
                    // Your first harmony line (first week, change 5): Michael, Row's tune kept, its alto's first line not yet sung.
                    const h1 = this.offersRoom && tuneKept(p) && !lineSung(p) && offerAllowed('home', { record: this.h1Record });
                    const np = !h1 && !this.onePick && this.nextUp?.projectId === p.id ? this.nextUp : null;
                    return { key: 'p-' + p.id, kind: 'project', h1, np, projectId: p.id, title: shownTitle(p), named: !!p.title?.trim(), tag: tag[0], warn: tag[1], warning, meta, mine: yours ? p.yourParts : null, parts: Math.max(1, p.partCount), song: p.template ?? null, open: () => this.open(p), play: () => this.playProject(p), menu: this.projectActions(p) };
                }
                if (item.kind === 'written') {
                    const r = item.r;
                    return { key: 'w-' + r.id, kind: 'written', title: r.template.title, named: true, tag: r.imported || r.source === 'sheet-music' ? t('home.yours.sheet') : t('home.yours.written'), warn: false, meta: r.updatedAt ? t('projects.edited', { when: timeAgo(r.updatedAt) }) : '', parts: r.template.parts.length, song: r.template, open: () => navigate('/t/' + r.id), play: () => this.playWritten(r), menu: this.writtenActions(r) };
                }
                const d = item.d;
                const playable = playableDraft(d);
                return { key: 'd-' + d.id, kind: 'draft', title: this.draftTitle(d) || t('create.home.untitled'), named: !!this.draftTitle(d), tag: t('home.yours.draftTag'), warn: false, meta: d.updatedAt ? t('projects.edited', { when: timeAgo(d.updatedAt) }) : '', parts: d.template?.parts?.length || 1, song: d.template ?? null, open: () => navigate('/create/' + d.id), play: playable ? () => this.playWritten({ id: d.id, template: { ...playable, id: 'draft-' + d.id, version: 0 } }, 'd-') : null, why: t('home.yours.nothingToPlay'), menu: this.draftActions(d) };
            });
        },
        /** Your songs: recordings, songs you wrote and unfinished drafts, newest first (one place for all of yours). */
        yourSongs() {
            const items = [
                // AI features off: an AI choir song (made from a choir request) is kept, not shown (docs/ai-optional-plan.md).
                ...projects.list.filter((p) => aiOn() || !p.choir?.requestId).map((p) => ({ kind: 'project', key: 'p-' + p.id, p, at: p.updatedAt ?? 0 })),
                ...mine.list.map((r) => ({ kind: 'written', key: 'w-' + r.id, r, at: r.updatedAt ?? 0 })),
                ...mine.drafts.map((d) => ({ kind: 'draft', key: 'd-' + d.id, d, at: d.updatedAt ?? 0 })),
            ];
            return items.sort((a, b) => b.at - a.at);
        },
        /** The account chip's initials (42.png): the first letters of the first two words. */
        initials() {
            const words = (account.me?.name || '?').trim().split(/\s+/);
            return (words[0][0] + (words[1]?.[0] ?? '')).toUpperCase();
        },
        /** Two rows from a tablet up; on a phone, where the band scrolls, the first few. Open, all of them. */
        /** After the first week Home is trimmed (Hillel, 2026-10-30): one card or one row a section. A new singer's stays as it is. */
        trimmed() {
            return !this.firstWeek;
        },
        /** Your songs, trimmed: the two latest beside New song, the rest under See all. */
        shownYours() {
            return this.trimmed && !this.yoursOpen ? this.yourCards.slice(0, this.songsMerged ? 3 : 2) : this.yourCards;
        },
        /**
         * Home v2's Songs (home-v2-spec.md section 4): your songs and the library as one section, past a guest's first visit,
         * unless your songs lead Home (a song link's came-for moves them up).
         */
        songsMerged() {
            return !this.firstVisit && this.cameFor !== 'song' && this.templates.length > 0;
        },
        /** The bands in Home's order, the library right after your songs when they're one section. */
        bands() {
            const list = this.order.bands;
            if (!this.songsMerged || !list.includes('projects') || !list.includes('songs')) return list;
            const rest = list.filter((b) => b !== 'songs');
            rest.splice(rest.indexOf('projects') + 1, 0, 'songs');
            return rest;
        },
        /**
         * Three (four under Your songs) from the library for this singer: songs you can start first, then the ones whose
         * best part sits closest to your range (how far outside it, in semitones), in the library's order.
         */
        picked() {
            const sorted = this.ranked;
            // Home v2's Songs (the coordinator, 2026-12-03, Hillel's balanced rule): under Your songs' four (New song and three),
            // the library's row is four too, so both rows close; with none of your own, New song leads its row of three.
            const n = this.songsMerged && this.yourSongs.length ? 4 : 3;
            // Game mode's daily challenge: today's song is among them (its TODAY tag is the way in), first when it wasn't.
            let picks = sorted.slice(0, n);
            // At most one Carol season song (song-news.js), last, when it isn't among them already.
            if (this.news && !picks.includes(this.news.item)) picks = [...picks.slice(0, n - 1), this.news.item];
            return picks;
        },
        /** The library in Home's order for this singer: songs you can start first, then the closest to your range. */
        ranked() {
            return [...this.allSongs].sort((a, b) => Number(!canStart(a.tpl, this.signedIn)) - Number(!canStart(b.tpl, this.signedIn)) || this.outside(a.tpl) - this.outside(b.tpl) || a.n - b.n);
        },
        /**
         * The one pick with news (retention plan, idea 5): a carol in carol season (the New tag went, 2026-11-29). Only once the picks show, only for a known range, only a song that fits it and can
         * be started.
         */
        news() {
            if (!this.trimmed || !learning.progress.range) return null;
            const fits = (tpl) => this.outside(tpl) === 0 && canStart(tpl, this.signedIn);
            return newsPick(this.ranked, { fits });
        },
        newsWords() {
            if (!this.news) return '';
            return t(SEASON_WORDS[this.news.season] ?? SEASON_WORDS.carols);
        },
        shownSongs() {
            if (this.songsOpen) return this.allSongs;
            if (this.trimmed) return this.picked;
            const cols = this.songColumns;
            if (!cols) return this.allSongs.slice(0, PHONE_SONGS);
            // Hillel: whole rows only. Up to two rows, See all taking a cell when some are left over.
            const n = this.allSongs.length;
            // Hillel: everything that fits in two rows shows (one short row is fine); whole rows only when some are hidden.
            if (n <= cols * 2) return this.allSongs;
            // The most rows (two at most) whose cells, See all among them, leave some songs for See all.
            for (let rows = 2; rows >= 1; rows--) if (rows * cols - 1 < n) return this.allSongs.slice(0, rows * cols - 1);
            return this.allSongs;
        },
        hiddenSongs() {
            return this.allSongs.length - this.shownSongs.length;
        },
        /** The library's categories with their counts (the chips), in season first. */
        libraryGroups() {
            return groupCounts(this.allSongs.map((item) => item.tpl));
        },
        /**
         * What the song grid draws: closed, the cards as before; open, the library through its filters, by category with a
         * heading each (in Home's order for this singer within each), or A to Z once a filter narrows it.
         */
        songRows() {
            if (!this.songsOpen) return this.shownSongs;
            const items = new Map(this.ranked.map((item) => [item.tpl, item]));
            const sections = librarySections(this.ranked.map((item) => item.tpl), this.libraryFilters, { lang: locale.lang, title: songTitle });
            return sections.flatMap((section) => [
                ...(section.key ? [{ heading: true, key: 'h-' + section.key, group: section.key, count: section.songs.length }] : []),
                ...section.songs.map((tpl) => items.get(tpl)),
            ]);
        },
        /** What a hired singer was asked to record and hasn't yet (js/home.js). */
        asked() {
            return askedToRecord(this.betaParts);
        },
        /** Their parts are still loading, and this device had some waiting last time. */
        askedHeld() {
            return this.askedBefore && this.betaParts === null && !!account.me?.betaSinger;
        },
        /** Up to three parts: what they were asked for, else those waiting on the singer first. */
        betaShown() {
            if (this.asked.length) return this.asked.slice(0, 3);
            const waiting = (part) => (['to_record', 'retake'].includes(part.status) ? 0 : 1);
            return [...(this.betaParts ?? [])].sort((a, b) => waiting(a) - waiting(b)).slice(0, 3);
        },
    },
    created() {
        // Plus's choir_first, decided once the account is known (a visit's offer, kept while Home is up); the day's ask is kept
        // for it from here, before Home's other parts are made (Hillel, 2026-12-07: first on a day it's due).
        const choirFirst = choirFirstOnHome(Promise.all([loadAccount(), loadAuthConfig()])).then((due) => {
            this.choirFirst = due;
            this.choirKnown = true;
        });
        if (onePathOn()) this.settlePath(choirFirst);
        // Today's challenge (docs/daily-challenge-plan.md): the pick, with its board's names; in the first week only once it may be offered.
        // Asked once the progress is known: on a cold start Home is made before it loads, and dailyOpen() read too early
        // said no (game_integration against a real server, 2026-11-24: no challenge on Home at all).
        loadLearning().then(() => {
            if (!dailyOpen()) return;
            loadPick();
        }).catch((error) => console.warn('Today\'s challenge was not asked for', error));
        loadProjects();
        // The storage meter's numbers, on the free plan only (one read; Plus has room to spare).
        if (account.me && account.me.plan !== 'plus') api.usage.show().then(({ data }) => (this.storageUsage = data), (error) => console.warn('Storage not read', error));
        loadMine().catch((error) => console.warn('Your templates not loaded', error));
        if (account.me) this.loadGroups();
        // Friends' projects come to this device (the projects list hears the change).
        loadShared().catch((error) => error?.code !== 'offline' && console.warn('Shared projects not loaded', error));
        loadCatalogue(); // real voices' credits on the songs
        // Hear yourself as a choir: where its songs stand, for the notice (quietly nothing while it's off).
        // Even with the switch off: someone in a friend's choir (or with friends in theirs) can always leave or remove.
        loadAuthConfig().then(() => loadOwnChoir({ force: true })).catch((error) => console.warn('Hear yourself as a choir did not load', error));
        // Drafts start or stop showing (before the launch, an admin): the library again.
        this.stopDrafts = onDraftsChange(() => listTemplates().then((list) => (this.templates = list), (error) => console.warn('Templates not loaded', error)));
        // The library (/api/templates and the bundled songs) after Home's first frame (the first-visit speed pass,
        // 2026-11-13), so it never competes with what draws it; at once when a link asked for a song (?song=).
        const linked = new URLSearchParams(location.search).get('song');
        const here = location.pathname;
        const afterFirstFrame = (run) => this.$nextTick(() => requestAnimationFrame(() => requestAnimationFrame(run)));
        // The linked song opens on its own (its file, or the library's one song), not after the whole catalogue: from a song
        // page, the sheet waited on /api/templates' server time (the first-open speed pass, 2026-11-13).
        if (linked) loadAccount().then(() => linkedTemplate(linked, { signedIn: !!account.me })).then((song) => song && location.pathname === here && this.openLinked(song));
        (linked ? (run) => run() : afterFirstFrame)(() => listTemplates()
            .then((list) => {
                this.templates = list;
                // Opened on its own before the catalogue came: its own title in other languages comes with the catalogue.
                const listed = this.openTemplate && entryFor(list, this.openTemplate.id);
                const titles = listed?.titles;
                if (titles && Object.keys(titles).length && !this.openTemplate.titles) this.openTemplate = { ...this.openTemplate, titles };
                // Its versions too (the sheet's switch), which the library's summary carries and the song's file doesn't.
                if (listed?.songVersions?.length && !this.openTemplate.songVersions) this.openTemplate = { ...this.openTemplate, songVersions: listed.songVersions };
                const wanted = new URLSearchParams(location.search).get('song'); // still asked for: not opened above
                const song = wanted && entryFor(list, wanted); // a song, or one of its versions (a song page's UK Learn)
                if (song && location.pathname === here) this.openLinked(song); // not once they've gone on: another screen's ?song= is its own (Fly the Song's)
            })
            .catch((error) => console.warn('Templates not loaded', error)));
    },
    mounted() {
        // Home's first frame: a first visit may fetch the rest of the app now (js/first-screen.js). On a link to a song it's the
        // sheet that they came for (infoSong, openLinked), so the line is its own until then, 10 s at most.
        if (new URLSearchParams(location.search).has('song')) setTimeout(markUsable, 10000);
        else markUsable();
        // The song's sheet fetched once Home is up and the page is idle, so a tap on a song opens it at once.
        const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 1500));
        // A link to a song opens its sheet straight away: its code at once, not when the page is idle.
        if (new URLSearchParams(location.search).has('song')) {
            dialogLoader.prefetch();
            sheetWords();
        }
        else idle(() => dialogLoader.prefetch(), { timeout: 5000 });
        // Our host's welcome back as it's listed now, kept for their next day here (js/welcome-back.js).
        if (welcomeBackOn()) idle(() => import('../voice-clips.js').then((m) => m.loadVoices(BACK)).catch((error) => console.info('The welcome back was not looked for', error?.message ?? error)), { timeout: 5000 });
        idle(() => learning.loaded && !learning.progress.startedAt && offered(learning.progress) && checkLoader.prefetch(), { timeout: 5000 });
        // A first look at Home's picks starts the library's clock: nothing is "new" the first time (song-news.js).
        if (!this.lookedAt) lookedNow();
        this.onResize = () => {
            this.songColumns = songColumns();
            this.wide = WIDE.matches;
        };
        window.addEventListener('resize', this.onResize);
    },
    beforeUnmount() {
        this.pathKnown = true; // Home left before it was settled: nothing is held, and no ask counts as seen
        this.stopSongs();
        closeMic();
        window.removeEventListener('resize', this.onResize);
        this.stopDrafts?.();
    },
    watch: {
        pathHolds: {
            immediate: true,
            flush: 'sync', // before anything drawn by the same change (the progress coming in) can ask
            handler: (on) => askHold(ONE_PATH_ASK, on),
        },
        /** Remembered on the device: a director's Your choir card, so the next load holds its place from the first frame. */
        directs: {
            immediate: true, // the groups may be known before Home mounts (kept from earlier in the tab)
            handler(now) {
                if (this.groups !== null) local.set('stackapella.directsChoir', now ? '1' : '');
            },
        },
        groups(now) {
            if (now !== null) local.set('stackapella.directsChoir', this.directs ? '1' : '');
        },
        /** Nobody signed in: no choir card is coming, on this load or the next, so nothing holds its place (a jump, else). */
        nobody: {
            immediate: true,
            handler(now) {
                if (now) local.set('stackapella.directsChoir', '');
            },
        },
        // The harmony line's offer on Home, counted once a day where it shows (harmony-line.js keeps the day's one place).
        h1Shown: {
            immediate: true,
            handler(shown) {
                if (shown) offerShown('home');
            },
        },
        // The next part of your song's line, counted once a day it shows (anonymous).
        // Past the first week (the UX review's item 14): the next part is the Today line's to pick, not a line on the song's card.
        nextUp: {
            immediate: true,
            handler(np) {
                homeToday.nextUp = np;
            },
        },
        // Tomorrow's phrases: the Today line's pick, in week one too, never a line on the song's card (the UX expert, 2026-12-01).
        phrasesUp: {
            immediate: true,
            handler(up) {
                homeToday.phrasesUp = up;
            },
        },
        'nextUp.projectId': {
            immediate: true,
            handler(id) {
                if (this.onePick) return; // past the first week: counted where the Today line shows it
                if (!id || local.get(NEXT_SHOWN) === new Date().toDateString()) return;
                local.set(NEXT_SHOWN, new Date().toDateString());
                count('np_shown');
            },
        },
        /** The library's filters: kept for this tab, and each one used counted (anonymous, the kind only). */
        libraryFilters(now, before) {
            tabStorage.set(FILTERS_KEY, JSON.stringify(now));
            if (now.group !== before.group) count(`library_filter:${now.group ?? 'all'}`);
            if (now.query.trim() && !before.query.trim()) count('library_filter:search');
        },
        /** A pick with news, counted once each time it shows. */
        'news.item.tpl.id': {
            handler(id) {
                if (id && !this.songsOpen && this.newsCounted !== id) {
                    this.newsCounted = id;
                    count('home_new_shown');
                }
            },
        },
        /** Ideas is asked about once the new-song sheet opens (closed, the server answers 404). */
        newing(open) {
            if (open) ideasOpen();
        },
        'account.me.betaSinger': {
            immediate: true,
            handler(singer) {
                if (singer && !this.betaParts) this.loadBetaParts();
            },
        },
        'account.me.id'(id) {
            if (id) this.loadGroups();
            if (id) loadShared().catch((error) => error?.code !== 'offline' && console.warn('Shared projects not loaded', error));
        },
        'account.loaded'(loaded) {
            if (loaded && this.linkedSong) {
                this.infoSong(this.linkedSong); // its sheet, as a tap on it opens
                this.linkedSong = null;
            }
        },
    },
    methods: {
        /** Whether One path leads: its module, the progress and what it says of their songs are in. An offer has the day from here. */
        async settlePath(choirFirst) {
            try {
                const [module] = await Promise.all([onePath(), loadLearning(), this.choirKnown || choirFirst]);
                if (this.pathWaits) await module.pathReady();
                this.onePathModule = markRaw(module);
                if (this.pathWaits && module.onePathShows() === 'offer') askSeen(ONE_PATH_ASK);
            } catch (error) {
                console.info('One path was not loaded', error?.message ?? error);
            } finally {
                this.pathKnown = true;
            }
        },
        /** A choir group's initial for its arcade slot ("T" for Thursday Singers). */
        initialOf(name) {
            return [...(name ?? '').trim()][0]?.toLocaleUpperCase() ?? '';
        },
        /** Your first harmony line: Sing on the alto's first line of this Michael, Row, part by part. */
        openHarmonyLine(projectId) {
            count('h1_open');
            navigate(lineAddress(projectId));
        },
        /** The next part of your song: Sing on that part, part by part from its first phrase, over the parts you've sung. */
        /** When do you sing it? Ready by rehearsal's date, for the part they came for (counted rr_home_pick; the plan, rr_plan_made). */
        pickRehearsalDay() {
            const { song, part } = this.cameForPlan ?? {};
            if (!song || !part) return;
            count('rr_home_pick');
            navigate(`/rehearse/${encodeURIComponent(song)}/${encodeURIComponent(part)}`);
        },
        openNextPart(np) {
            count('np_open');
            navigate(`/p/${encodeURIComponent(np.projectId)}/sing?part=${encodeURIComponent(np.key)}&phrase=0&next=1`);
        },
        /**
         * A link to a song (a shared harmony's "Learn this harmony", a song page's Start, What's next) opens it here, once.
         * A song part page's link names the part too (&part=alto): Start then gives you that part.
         */
        openLinked(song) {
            const query = new URLSearchParams(location.search);
            if (query.get('song') !== song.id) return; // opened already
            const part = query.get('part');
            if (part && song.parts?.some((p) => p.key === part)) this.linkedPart = { song: song.id, part };
            // From a part page: kept, so a pass of "I already sing" can offer that part's song course (js/already-sing.js).
            if (part && ['part-page', 'part-sung', 'part-back'].includes(query.get('ref'))) keepArrivalPart(song.id, part);
            if (['song-page', 'part-page', 'part-sung', 'part-back'].includes(query.get('ref'))) keepArrivalSong(song.id); // their song, once a part of it is kept
            // The site's "Try it with <song>" (/your-choir: ?choir=1): straight to that song's Hear yourself as a choir when it's
            // on for this account; otherwise the song's sheet, as any song link.
            if (query.get('choir') === '1' && account.me) {
                // Came from /your-choir (Hillel): its take is sent by itself once saved, and made while they listen back.
                tabStorage.set('stackapella.choirFromSite', song.id);
                const url = new URL(location.href);
                ['song', 'part', 'choir'].forEach((name) => url.searchParams.delete(name));
                history.replaceState(history.state, '', url.pathname + url.search); // Back from the page never comes here again
                loadAuthConfig().then(() => (ownChoirOn() ? navigate(`/t/${encodeURIComponent(song.id)}/choir`) : this.infoSong(song)), () => this.infoSong(song));
                return;
            }
            const url = new URL(location.href);
            url.searchParams.delete('song');
            url.searchParams.delete('part');
            url.searchParams.delete('choir');
            // A part page's links (brief A, B and C): "Take it with you" (?take=louder|without&part=) straight to its practice
            // track, "Rehearsing this soon? Pick the day" (?rehearsal=YYYY-MM-DD&part=) the plan made.
            const take = query.get('take');
            const rehearsal = query.get('rehearsal');
            url.searchParams.delete('take');
            url.searchParams.delete('rehearsal');
            history.replaceState(history.state, '', url.pathname + url.search);
            if (/^\d{4}-\d{2}-\d{2}$/.test(rehearsal ?? '') && this.linkedPart?.part) {
                markUsable();
                this.planFromLink(song, rehearsal, this.linkedPart.part);
                return;
            }
            if (take === 'louder' || take === 'without') {
                markUsable();
                this.takeFromLink(song, take, this.linkedPart?.part ?? '');
                return;
            }
            // part1 (docs/part1-test-plan.md): a song or part link's arrival is drawn here; arm b goes straight to Sing on
            // the part, and Home leads with the song from then on. Arm a, and everyone outside it, as before.
            const ref = query.get('ref');
            if (cameToPlay(song.id)) {
                this.playLinked(song, ref);
                return;
            }
            if (PART1_REFS.includes(ref)) {
                drawPart1(ref).then(
                    (arm) => {
                        if (arm !== 'b') return this.arrivalOpens(song, ref);
                        markUsable(); // Sing says every word there is, and its code comes beside them
                        singAhead();
                        return this.part1Sing(song);
                    },
                    (error) => {
                        console.info('part1 was not drawn: as before', error?.message ?? error);
                        this.arrivalOpens(song, ref);
                    },
                );
                return;
            }
            this.arrivalOpens(song, ref);
        },
        /**
         * A link to play a song (?song= with ?play=ukulele: the tuners, the chord pages, a song's page): straight to the whole song in
         * Words view, its chords over the words, with no sheet to read first. A song they can't start yet, or with no chords, opens as
         * any linked song.
         */
        async playLinked(song, ref) {
            try {
                await Promise.all([loadAccount(), loadAuthConfig()]);
                const whole = playAlongOffered() && canStart(song, !!account.me) ? await loadTemplate(song.id) : null;
                if (whole?.chords?.length) {
                    markUsable();
                    singAhead();
                    if (!projects.loaded) await loadProjects();
                    const project = ownCopy(whole.id) ?? (await startFromTemplate(whole, { renderGuides: false }));
                    tabStorage.set(PLAY_INTENT, whole.id);
                    navigate(`/p/${encodeURIComponent(project.id)}/sing`);
                    return;
                }
            } catch (error) {
                console.info('The song to play did not open; its sheet instead', error?.message ?? error);
            }
            this.arrivalOpens(song, ref);
        },
        /** A linked song as it opens for everyone outside part1's arm b. */
        arrivalOpens(song, ref) {
            // A part page's Learn after its Sing it (ref=part-sung, docs/next-batch-2026-11-30.md item 1): straight to that
            // part's Record with the other parts playing, the thing the page promised ("hear yourself with the other parts").
            if (ref === 'part-sung' && this.linkedPart?.part) {
                markUsable();
                singAhead();
                this.singFromLink(song, this.linkedPart.part);
                return;
            }
            // Once the account is known: a Plus member must never see the song as locked.
            if (account.loaded) this.infoSong(song);
            else this.linkedSong = song;
        },
        /**
         * part1's arm b: Sing on the part they came for, guide on, with no sheet. From a song page, which names no part, the
         * part that fits their range, else the tune, kept as theirs (`picked`), so Home's card says it the same way.
         */
        async part1Sing(song) {
            let part = this.linkedPart?.part ?? null;
            if (!part) {
                try {
                    const tpl = await loadTemplate(song.id);
                    part = (this.fitPartOf(tpl) ?? tpl.parts.find((p) => p.melody) ?? tpl.parts.find((p) => p.kind !== 'instrument'))?.key ?? null;
                } catch (error) {
                    console.info('part1: the song did not load; its sheet instead', error?.message ?? error);
                }
                if (!part) return this.arrivalOpens(song, null);
                keepArrivalPart(song.id, part, { picked: true });
            }
            this.singFromLink(song, part);
        },
        /** Shows every song, or two rows again; remembered for this visit only. */
        /** How far a song's best part sits outside the singer's range, in semitones (0: it fits; no range, 0). */
        /**
         * The part of a song that sits inside the singer's range (the one nearest its middle), by name, or '' with no range
         * or none that fits: why a pick is here (the UX review, item 9).
         */
        /** A rehearsal plan still on (its rehearsal today or ahead, not removed): Home's line shows. */
        /** A plan still on whose rehearsal is within 7 days: its line goes straight under the hero. */
        rehearsalSoon() {
            const d = new Date();
            const local = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
            const week = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7);
            return (learning.progress?.rehearsals ?? []).some((p) => !p.removedAt && p.date >= local(d) && p.date <= local(week));
        },
        hasRehearsalPlan() {
            const d = new Date();
            const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // local, as the plan's dates
            return (learning.progress?.rehearsals ?? []).some((p) => !p.removedAt && p.date >= today);
        },
        fitPart(tpl) {
            const best = this.fitPartOf(tpl);
            return best ? templatePartName(best).toLowerCase() : '';
        },
        /** The part that sits best in their range (its middle nearest theirs), or null without a range. */
        fitPartOf(tpl) {
            const range = learning.progress.range;
            if (!range) return null;
            const middle = (range.low + range.high) / 2;
            const fits = (tpl.parts ?? []).filter((p) => p.range && p.kind !== 'instrument' && p.range.low >= range.low && p.range.high <= range.high);
            return fits.sort((a, b) => Math.abs((a.range.low + a.range.high) / 2 - middle) - Math.abs((b.range.low + b.range.high) / 2 - middle))[0] ?? null;
        },
        /** The site's Take it with you: the song started, and the studio's export open on that part's practice track. */
        /**
         * Hear yourself with the other parts (item 1): the singer's own copy of the song, or a new one, opened in Sing on the
         * part, the whole song with the others playing (?arrival=sung). A song this visit can't open (a guest's song that
         * needs an account) shows its sheet, as any song link, with its account wall.
         */
        async singFromLink(song, part) {
            try {
                if (!projects.loaded) await loadProjects();
                const kept = ownCopy(song.id);
                const project = kept ?? (await startFromTemplate(await loadTemplate(song.id), { focusKey: part }));
                navigate(`/p/${encodeURIComponent(project.id)}/sing?part=${encodeURIComponent(part)}&arrival=sung`);
            } catch (error) {
                console.info('The song to sing did not open; its sheet instead', error?.message ?? error);
                this.infoSong(song);
            }
        },
        async takeFromLink(song, take, part) {
            try {
                const tpl = await loadTemplate(song.id);
                const key = part || this.fitPartOf(tpl)?.key || tpl.parts.find((p) => p.kind !== 'instrument')?.key || '';
                const project = await startFromTemplate(tpl, { renderGuides: false, ...(key ? { focusKey: key } : {}) });
                navigate(`/p/${project.id}?take=${take}&part=${encodeURIComponent(key)}`);
            } catch (error) {
                console.warn('The song to take away did not open', error);
                this.infoSong(song); // its sheet, as any song link
            }
        },
        /**
         * Take it with you (brief C): the song opened in the studio with its export on the practice track, their part (the
         * part page's, else the one that fits their range, else the first) louder, as MP3.
         */
        async takeAway() {
            if (this.starting) return;
            this.starting = true;
            this.stopPreview();
            try {
                const tpl = this.openTemplate;
                const linked = this.linkedPart?.song === tpl.id ? this.linkedPart.part : null;
                const part = linked ?? this.fitPartOf(tpl)?.key ?? tpl.parts.find((p) => p.kind !== 'instrument')?.key ?? '';
                const project = await startFromTemplate(tpl, { singers: this.singers, renderGuides: false, ...(part ? { focusKey: part } : {}) });
                navigate(`/p/${project.id}?take=louder&part=${encodeURIComponent(part)}`);
            } catch (error) {
                console.error('Taking a song away failed', error);
                toast(t('projects.couldNotStart'), { tone: 'error' });
            } finally {
                this.starting = false;
            }
        },
        outside(tpl) {
            const range = learning.progress.range;
            return range ? Math.min(99, ...(tpl.parts ?? []).filter((p) => p.range).map((p) => Math.max(0, range.low - p.range.low) + Math.max(0, p.range.high - range.high))) : 0;
        },
        /** A tap on a song card: its sheet; on the pick with news, counted. */
        songTap(item) {
            if (this.news?.item === item) count('home_new_tap');
            // A song with versions opens the one kept on this device, else the one sung where you are (song-versions.js).
            this.infoSong(asVersion(item.tpl, startingVersion(item.tpl)));
        },
        /** The song's sheet switched to another of its versions: that one, kept as this device's pick. */
        switchVersion(id) {
            const song = this.openTemplate;
            const version = versionsOf(song).find((v) => v.id === id);
            if (!version || id === song.id) return;
            keepVersion(song, version.name);
            const entry = this.templates.find((s) => s.id === versionsOf(song)[0].id || s.songVersions?.some((v) => v.id === id));
            this.stopPreview();
            this.pickTemplate(entry ? asVersion(entry, id) : { ...song, id, summary: true });
        },
        /** Explore's Send a carol (December, gifts on): the library open on its carols, where a song's sheet sends one. */
        openCarols() {
            this.libraryFilters = { group: 'christmas', query: '' };
            this.openSongs(true);
            this.$nextTick(() => document.getElementById('band-songs')?.scrollIntoView({ block: 'start' }));
        },
        openSongs(open) {
            if (open) lookedNow(); // looked at the library: what opens after this is new
            this.songsOpen = open;
            tabStorage.set('stackapella.songsOpen', open ? '1' : '');
        },
        /**
         * See less (Hillel, 2026-12-03: "an expander that shows more can always show less"): the library back to the first few.
         * The one at the top is the only one (Hillel, 2026-12-06). Focus stays on its toggle (a first week's, whose See less is there
         * only while it's open, goes to the Browse all tile), and the row's top comes back into view if it scrolled away.
         */
        closeSongs() {
            this.openSongs(false);
            this.$nextTick(() => this.backTo(document.querySelector('[data-songs-toggle], #home-songs [data-browse-all]')));
        },
        /** Your songs' See less: back to the three latest, the same way. */
        closeYours() {
            this.yoursOpen = false;
            this.$nextTick(() => this.backTo(document.querySelector('[data-yours-toggle]')));
        },
        backTo(toggle) {
            if (!toggle) return;
            if (document.activeElement !== toggle) toggle.focus({ preventScroll: true });
            const top = toggle.closest('[data-home-songs], section') ?? toggle;
            if (top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
        },
        /** The choir groups you sing in or direct, for their band (left out quietly if they can't load). */
        async loadGroups() {
            try {
                this.groups = (await api.groups.list()).data;
                if (account.me?.id) this.choirParts = await myGroupParts(account.me.id, this.groups);
                // Ready by rehearsal for a group's parts, from the group's date, no question asked (loaded only with parts).
                if (this.choirParts.length) import('../stores/rehearsals.js').then((m) => m.planGroupParts(this.choirParts)).catch((error) => console.warn('The group plans were not made', error));
            } catch (error) {
                if (error?.code !== 'offline') console.warn('Choir groups not loaded', error);
            }
        },
        /** The rehearsal in the week before it: "rehearsal Thursday", then "2 days to rehearsal" in the last three (never a nag). */
        choirSoon(c) {
            const next = rehearsalDates(c.rehearsal).next;
            if (!next) return '';
            const days = daysUntil(next);
            if (days < 0 || days > 6) return '';
            if (days <= 3) return t('groups.rehearsal.inDays', { days });
            return t('groups.rehearsal.onDay', { day: new Intl.DateTimeFormat(locale.lang, { weekday: 'long' }).format(next) });
        },
        /** A part a choir director gave you: your copy of the song once begun, else a new one, on Sing. */
        async learnChoirPart(c) {
            this.startingChoir = c.templateId;
            try {
                navigate(`/p/${await learnGroupSong(c)}/sing`);
            } catch (error) {
                console.error('The choir song did not start', error);
                toast(t('projects.couldNotStart'), { tone: 'error' });
            } finally {
                this.startingChoir = null;
            }
        },
        /** A beta singer's parts, for the band: quietly left out if they can't load. */
        async loadBetaParts() {
            try {
                this.betaParts = (await api.beta.parts.list()).data;
                local.set('stackapella.askedToRecord', this.asked.length ? '1' : '');
            } catch (error) {
                this.betaParts = []; // no place held for what isn't coming
                console.warn('Beta parts not loaded', error);
            }
        },
        partName: (part) => templatePartName({ key: part.partKey, name: part.partKey }),
        /**
         * A song's details. One the app doesn't carry is fetched whole when it can be started (every
         * library song with an account); a guest's is fetched too, to sing its first line (Start's taste), and one the
         * server won't give a guest opens with the way to a free account.
         */
        async pickTemplate(template) {
            // A guest's library song: its notes are asked for anyway, and sung as a taste, its first phrase (the server's
            // "open" songs whole, the rest cut by it, "phrase"); one it won't give them asks for the account as before.
            this.taste = !canStart(template, this.signedIn);
            this.locked = false;
            this.myVoice = false; // each sheet opens on the song's own voices
            // Shown at once from what the library already knows (its title, words and parts), the notes coming in behind it:
            // Start waits, busy, and says so after a few seconds, with Retry if they don't come (Hillel, 2026-11-12: "make sure
            // there is instant feedback if we need to load").
            this.singers = Math.max(...singerOptions(template));
            this.openTemplate = template;
            this.songNotHere = null;
            this.songLoad = template.summary && !this.locked ? 'loading' : null;
            if (!this.songLoad) return;
            try {
                const song = await loadTemplate(template.id);
                if (this.openTemplate?.id !== template.id) return; // another song was opened meanwhile
                this.singers = Math.max(...singerOptions(song));
                // Its versions (the switch on the sheet) come with the library's summary, not the song's file.
                this.openTemplate = template.songVersions?.length ? { ...song, songVersions: template.songVersions } : song;
                this.songLoad = null;
            } catch (error) {
                if (this.openTemplate?.id !== template.id) return;
                if (error?.code === 'account_required') {
                    this.locked = true; // a guest's song that needs a free account
                    this.taste = false;
                    this.songLoad = null;
                    return;
                }
                this.songNotHere = notHereLine(error);
                if (this.songNotHere) {
                    this.songLoad = 'withheld'; // not available where the singer is: calm, nothing to retry
                    return;
                }
                console.error('The song did not load', error);
                this.songLoad = error?.code === 'offline' ? 'offline' : 'failed';
            }
        },
        /** Each of the song's parts, heard or not for the singers chosen (a few ms' ramp, no click). */
        previewLevels() {
            const singing = new Set(partsFor(this.openTemplate, this.singers).map((part) => part.key));
            for (const part of this.openTemplate.parts) {
                engine.updatePart(`preview:${part.key}`, { volume: 1, pan: 0, audible: singing.has(part.key), offsetSeconds: 0 });
            }
        },
        /** How many parts, "2 to 4 parts" (or "4 parts"): the card's short footer (Hillel; the glossary says parts, 2026-11-29). */
        singerCount(template) {
            const options = singerOptions(template);
            return options.length > 1 ? t('projects.singersRange', { low: options[0], high: options.at(-1) }) : t('projects.singerCount', { count: options[0] });
        },
        /** "In 2 to 4 parts": the footer said in full, for a screen reader. */
        singerText(template) {
            const options = singerOptions(template);
            const range = options.length > 1 ? t('projects.singerRange', { low: options[0], high: options.at(-1) }) : formatNumber(options[0]);
            return t('projects.forSingers', { range });
        },
        /**
         * Plays the whole template from its guides, from memory: nothing is saved. Every part is
         * rendered and playing, those the chosen number of singers doesn't sing at no level, so
         * changing the number never restarts it.
         */
        async preview() {
            if (this.previewing) {
                this.stopPreview();
                return;
            }
            // One thing plays at a time: a Your songs recording stops for this.
            if (this.playingSong) {
                this.playingSong = null;
                if (this.sessionStore?.session.playing) await this.sessionStore.stopPlayback();
            }
            // My voice, made (the song sheet's choice, 2026-11-29): the song in their own AI voice, as the choir page plays it.
            const made = this.myVoice && !this.locked ? madeChoirFor(this.openTemplate) : null;
            if (made) {
                await this.previewChoir(made);
                return;
            }
            // A song a guest can't start yet: its short clip, a finished mix, when it has one. The server sends none, so
            // without one it plays from its notes as any song does: a guest may hear every song (templates.show's grant is
            // open). Before (12-03, Hillel: "when i click play ... i'm not hearing anything"), Audio(null) fetched /null and
            // failed silently while the card said Stop.
            // A clip that won't load (gone, or offline) falls back to the notes the same way.
            if (this.locked && this.openTemplate.previewUrl) {
                const clip = (this.clip = new Audio(this.openTemplate.previewUrl));
                clip.onended = () => this.stopPreview();
                this.previewing = true;
                try {
                    await clip.play();
                    return;
                } catch (error) {
                    console.warn('The preview clip did not play, so the song plays from its notes', error);
                    if (this.clip !== clip) return; // stopped, or another song, meanwhile
                    this.clip = null;
                    this.previewing = false;
                }
            }
            let t = this.openTemplate;
            await unlock();
            this.preparingPreview = true;
            // A card's Play on a library song not opened yet: the library's summary has no notes, so the song's file first
            // (Sentry JAVASCRIPT-C: a summary's part reached the guide's renderer).
            if (t.summary || t.parts.some((part) => !part.guide)) {
                try {
                    const song = await loadTemplate(t.id);
                    if (this.openTemplate !== t) return; // another song meanwhile
                    this.openTemplate = t.songVersions?.length ? { ...song, songVersions: t.songVersions } : song;
                    // Read back: Vue hands back its reactive copy, so the raw object would never match this.openTemplate below
                    // and the preview stopped quietly before it played (12-03, a summary song's Play was silent).
                    t = this.openTemplate;
                } catch (error) {
                    console.warn('The song did not load to play', error);
                    this.preparingPreview = false;
                    toast(say(error?.code === 'offline' ? 'common.offline' : 'templates.loadFailed'), { tone: 'error' }); // say: t, which the template's `t` hides here
                    return;
                }
            }
            // Each part's real voice where the song has one, as Sing and the landing play it (guide-voice.js), else the
            // synth; one after another, as decoding every real voice at once can use hundreds of MB on a phone.
            const guides = [];
            // The guides' renderer and the real voices, loaded with the first preview (off Home's first load, 2026-11-12).
            const [{ renderGuide }, { partVoice }] = await Promise.all([import('../guides.js'), import('../guide-voice.js')]);
            for (const part of t.parts) {
                guides.push(await partVoice(t, part, engine.sampleRate, () => renderGuide({ templateId: t.id, templateVersion: t.version, part, tempo: t.tempo, sampleRate: engine.sampleRate })));
                if (this.openTemplate !== t) break;
            }
            this.preparingPreview = false;
            if (this.openTemplate !== t) return; // closed while it rendered
            [...engine.parts.keys()].forEach((id) => engine.removePart(id));
            engine.projectId = null; // the studio reloads its own parts next time
            t.parts.forEach((part, i) => engine.setPart(`preview:${part.key}`, guides[i].samples, engine.sampleRate, { volume: 1, pan: 0, audible: true, offsetSeconds: guides[i].offsetSeconds }));
            this.previewLevels();
            engine.play({});
            this.previewing = true;
            // An AI part sings in this preview (js/ai-voices.js): one of the parts heard for the singers chosen.
            const heard = new Set(partsFor(t, this.singers).map((part) => part.key));
            if (t.parts.some((part, i) => guides[i]?.ai && heard.has(part.key))) count('ai_heard');
            const end = (lengthBeats(t) * 60) / t.tempo + 0.2;
            const watch = () => {
                if (!this.previewing) return;
                if ((engine.positionSeconds() ?? end) >= end) {
                    this.stopPreview();
                    return;
                }
                this.previewFrame = requestAnimationFrame(watch);
            };
            watch();
        },
        /** Hear it in their voice: the made choir's parts, decoded once and kept, played through the choir's own player. */
        async previewChoir(request) {
            const template = this.openTemplate;
            this.preparingPreview = true;
            try {
                const { loadChoir, playChoir } = await import('../own-choir-player.js');
                const voices = await loadChoir(request);
                if (this.openTemplate !== template || !this.myVoice) return; // closed, or Practice voice chosen meanwhile
                await playChoir(voices);
                this.choirPreview = true;
                this.previewing = true;
            } catch (error) {
                console.warn('Their choir did not play', error);
                toast(say('templates.loadFailed'), { tone: 'error' });
                return;
            } finally {
                this.preparingPreview = false;
            }
            const { choirPosition } = await import('../own-choir-player.js');
            const watch = () => {
                if (!this.previewing || !this.choirPreview) return;
                if (choirPosition()?.done) {
                    this.stopPreview();
                    return;
                }
                this.previewFrame = requestAnimationFrame(watch);
            };
            watch();
        },
        /** Home's director line: counted, then Start a group on its sheet. */
        startChoirGroup() {
            count('home_choir_way');
            navigate('/groups?start=1');
        },
        /** The sheet's Practice voice | My voice: what plays stops, so the next Hear it plays the one chosen. */
        chooseMine(on) {
            this.stopPreview();
            this.myVoice = on;
            if (on) count('sheet_my_voice');
        },
        stopPreview() {
            cancelAnimationFrame(this.previewFrame);
            if (this.choirPreview) {
                this.choirPreview = false;
                import('../own-choir-player.js').then(({ stopChoir }) => stopChoir()).catch((error) => console.warn('The choir did not stop', error));
            } else if (this.clip) {
                this.clip.pause();
                this.clip = null;
            } else if (this.previewing) engine.stop();
            this.previewing = false;
        },
        closeTemplate() {
            this.stopPreview();
            this.openTemplate = null;
            this.showInfo = false;
        },
        /** The sheet's own code didn't come: asked for again. */
        retrySheet() {
            sheet.failed = false;
            sheet.tries += 1;
        },
        /** Whether this card's Play is playing ('p-' a recording, 'w-' a written song, a library song's id). */
        songOn(key) {
            return key.startsWith('p-') ? this.playingSong === key && !!this.sessionStore?.session.playing : this.previewOf === key && this.previewing;
        },
        /** Anything playing on Home stops: a library preview, a written song, a recording (one at a time). */
        async stopSongs() {
            this.stopPreview();
            this.previewOf = null;
            if (this.playingSong) {
                this.playingSong = null;
                if (this.sessionStore?.session.playing) await this.sessionStore.stopPlayback();
            }
        },
        /** Play on a recording's card: its current mix (the takes, guides for the parts not sung yet). */
        async playProject(project) {
            const key = 'p-' + project.id;
            const again = this.songOn(key);
            await this.stopSongs();
            if (again) return;
            this.playingSong = key;
            try {
                // The studio's session store (Home's heaviest import): loaded on the first Play, not with Home (2026-11-12).
                this.sessionStore ??= markRaw(await import('../stores/session.js'));
                const sessionStore = this.sessionStore;
                await sessionStore.openSession(project.id);
                sessionStore.setScreen('studio');
                if (this.playingSong !== key || !(await sessionStore.ready())) return;
                sessionStore.session.position = 0;
                await sessionStore.togglePlay();
            } catch (error) {
                console.error('The song did not play', error);
                this.playingSong = null;
                toast(t('home.yours.notPlayed'), { tone: 'error' });
            }
        },
        /** Play on a library card: the song's preview, as its sheet plays it (a Plus song without Plus: its clip). */
        async playLibrary(template) {
            const again = this.songOn(template.id);
            await this.stopSongs();
            if (again) return;
            this.locked = !canStart(template, this.signedIn);
            this.openTemplate = template;
            this.previewOf = template.id;
            await this.preview();
        },
        /** Play on a song you wrote (or a draft with notes): its harmony, as a library song plays. */
        async playWritten(record, prefix = 'w-') {
            const key = prefix + record.id;
            const again = this.songOn(key);
            await this.stopSongs();
            if (again) return;
            this.locked = false;
            this.openTemplate = record.template;
            this.previewOf = key;
            await this.preview();
        },
        /** A recording's More menu: only what it can do (a friend's song is left, not deleted). */
        projectActions(project) {
            const theirs = project.shared && !project.shared.removed;
            return [
                { key: 'share', label: t('home.yours.share'), run: () => navigate(`/p/${project.id}?sheet=share`) },
                ...(!project.beta && !project.course ? [{ key: 'invite', label: t('home.yours.invite'), run: () => navigate(`/p/${project.id}?sheet=together`) }] : []),
                { key: 'studio', label: t('home.yours.openStudio'), run: () => navigate(`/p/${project.id}`) },
                ...(!theirs ? [{ key: 'rename', label: t('home.yours.rename'), run: () => this.rename(project) }] : []),
                theirs ? { key: 'leave', label: t('together.leave'), danger: true, run: () => this.remove(project) } : { key: 'delete', label: t('home.yours.delete'), danger: true, run: () => this.remove(project) },
            ];
        },
        writtenActions(record) {
            return [
                { key: 'edit', label: t('template.edit'), run: () => navigate('/create?edit=' + record.id) },
                { key: 'delete', label: t('home.yours.delete'), danger: true, run: () => this.removeWritten(record) },
            ];
        },
        draftActions(draft) {
            return [
                { key: 'resume', label: t('create.home.resume'), run: () => navigate('/create/' + draft.id) },
                { key: 'discard', label: t('create.home.discard'), danger: true, run: () => this.discard(draft) },
            ];
        },
        rename(project) {
            this.renaming = project;
            this.newName = project.title ?? '';
        },
        async saveName() {
            const project = this.renaming;
            this.renaming = null;
            try {
                await saveProject({ ...toRaw(project), title: this.newName.trim() });
            } catch (error) {
                console.error('Not renamed', error);
                toast(t('settings.failed'), { tone: 'error' });
            }
        },
        /** A written song's Delete: asked first, naming it, with Undo after. */
        async removeWritten(record) {
            const title = record.template.title;
            const sure = await confirmAction({ title: t('template.deleteTitle', { title }), body: t('template.deleteBody'), action: t('template.delete'), cancel: t('confirm.keep') });
            if (!sure) return;
            const undo = await deleteTemplate(record.id);
            toast(t('template.deleted', { title }), undo ? { seconds: UNDO_SECONDS, actions: [{ label: t('common.undo'), run: undo }] } : {});
        },
        /** A tap on a library song: its sheet (what it is, Play, Start). */
        async infoSong(template) {
            await this.stopSongs();
            this.showInfo = true;
            await this.pickTemplate(template);
            markUsable(); // the sheet is up
            // Start opens Sing: its code comes in while the sheet is read, so Sing's choice shows at once after Start (on a slow
            // phone its few levels of imports took about 2 s after the tap: the speed pass, 2026-11-12). Game mode's part select
            // follows Sing's store in (game/modules.js).
            singAhead();
            this.voiceAhead(template);
        },
        /**
         * Your part's real voice fetched while the sheet is read (the part the link named, else the melody), so Sing's first
         * note doesn't wait on the network. Not on a data saver, and not for a song this singer can't start.
         */
        voiceAhead(template) {
            if (this.locked || navigator.connection?.saveData) return;
            const linked = this.linkedPart?.song === template.id ? this.linkedPart.part : null;
            const part = linked ?? template.parts?.find((p) => p.melody)?.key ?? template.parts?.[0]?.key;
            const recording = part ? recordingFor(template.id, part)?.recording : null;
            if (!recording?.url) return;
            // What fetches and keeps a voice comes with the first one kept, never with Home (the app prefetch budget, 2026-12-26).
            import('../recorded-guides.js').then((guides) => guides.keepAhead(recording, guides.guideKey(template.id, template.version, part, recording.id))).catch((error) => console.info('Your part\'s voice was not fetched ahead', error?.message ?? error));
        },
        async start(range = null) {
            if (this.starting) return;
            this.starting = true;
            this.stopPreview();
            try {
                const linked = this.linkedPart?.song === this.openTemplate.id ? this.linkedPart.part : null; // the song part page's part
                // My voice, made: Sing it sings over their own AI choir, as the choir page's Sing along does (choirOf).
                const made = this.myVoice && !this.taste ? madeChoirFor(this.openTemplate) : null;
                const project = await startFromTemplate(this.openTemplate, { singers: this.singers, renderGuides: false, taste: this.taste, ...(made ? { choir: choirOf(made), transpose: made.keyShift ?? 0, keyChosen: true } : {}), ...(range ? { transpose: range.transpose, focusKey: range.partId, keyChosen: true } : linked ? { focusKey: linked } : {}) });
                navigate(`/p/${project.id}/sing`); // a new template project starts by asking how to sing
            } catch (error) {
                console.error('Starting a template failed', error);
                toast(t('projects.couldNotStart'), { tone: 'error' });
            } finally {
                this.starting = false;
            }
        },
        open(project) {
            navigate(`/p/${project.id}`);
        },
        /**
         * Be the voice, from the song's sheet: the song started on the first part no one has sung, ready to record in Sing,
         * a guest too (record first: an account, the agreement and sending come only if they choose to share it).
         */
        beTheVoice() {
            countVoice('bv_sheet_tap');
            const part = voicelessParts(this.openTemplate.id)[0];
            if (part) this.linkedPart = { song: this.openTemplate.id, part };
            this.start();
        },
        /** The site's Pick the day: the part's plan made for that date, then its page. */
        async planFromLink(song, date, part) {
            try {
                const { startPlan } = await import('../stores/rehearsals.js');
                count('rr_page_pick');
                await startPlan({ songId: song.id, partKey: part, date });
                navigate(`/rehearse/${encodeURIComponent(song.id)}/${encodeURIComponent(part)}`);
            } catch (error) {
                console.warn('The rehearsal plan was not made', error);
                this.infoSong(song);
            }
        },
        /** A song's cover seed, from its id: the same colours wherever it's listed. */
        seedOf: (id) => [...String(id)].reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) >>> 0, 7),
        /** A draft's name: its title, or its first line of words. */
        draftTitle(draft) {
            return draft.template?.title || draft.lines?.find((l) => !l.noWords)?.text || '';
        },
        /** Discard, asked first (unless "Don't ask again"), then Undo while the toast's countdown runs. */
        async discard(draft) {
            const sure = await confirmAction({ title: t('create.home.discardTitle'), body: t('create.home.discardBody', { seconds: UNDO_SECONDS }), action: t('create.home.discard'), skippable: 'discardDraft' });
            if (!sure) return;
            const undo = await discardDraft(draft.id);
            if (undo) toast(t('create.home.discarded'), { seconds: UNDO_SECONDS, actions: [{ label: t('common.undo'), run: undo }] });
        },
        /** A template file: saved under Your templates when it checks out; a broken one can open in the editor. */
        async importFile(file) {
            this.importProblems = null;
            if (!file) return;
            if (!account.loaded) await loadAccount(); // whether sheet music is open to you is the account's to say
            if (this.sheetMusic && /\.(musicxml|mxl|xml|midi?)$/i.test(file.name)) {
                await this.openSheet(file);
                return;
            }
            // The template reader and its problems' plain words, loaded with the first file (off Home's first load, 2026-11-12).
            const [{ readImport }, { friendlyProblem }] = await Promise.all([import('../creator.js'), import('../components/create/save.js')]);
            const result = readImport(await file.text(), { taken: (id) => this.templates.some((t) => t.id === id) || mine.list.some((r) => r.id === id) });
            if (result.unreadable) {
                toast(t('create.home.importUnreadable'), { tone: 'error' });
                return;
            }
            if (result.problems) {
                this.importProblems = { ...result, problems: result.problems.map(friendlyProblem) };
                return;
            }
            const record = await saveTemplate({ ...result.template, version: 1 });
            this.newing = false;
            toast(t('create.home.imported', { title: record.template.title }));
            navigate(`/t/${record.id}`);
        },
        /** A sheet music file: read on the device, then its lines to choose from (signed in, as the account keeps it private). */
        async openSheet(file) {
            if (!account.loaded) await loadAccount(); // still being checked: not the same as signed out
            if (!account.me) {
                toast(t('sheet.error.signIn'), { actions: [{ label: t('wrap.makeAccount'), run: () => navigate(signUpFor('sheet', '/')) }] });
                return;
            }
            // The reader and its screen, loaded with the first file (off Home's first load, 2026-11-12).
            const [{ readSheetFile }, { SheetImport }] = await Promise.all([import('../sheet-import.js'), import('../components/create/sheet-import.js')]);
            this.sheetView ??= markRaw(SheetImport);
            const score = await readSheetFile(file);
            if (score.unreadable || score.unsupported === 'timewise') toast(t('sheet.error.unreadable'), { tone: 'error' });
            else if (score.unsupported === 'metre') toast(t('sheet.error.metre', { metre: score.metre ?? '?' }), { tone: 'error' });
            else if (score.unsupported === 'metreChange') toast(t('sheet.error.metreChange', { metre: score.metre ?? '?' }), { tone: 'error' });
            else if (score.unsupported) toast(t('sheet.error.empty'), { tone: 'error' });
            else {
                this.newing = false;
                this.sheetScore = score;
            }
        },
        /** Make the song: saved as an import (kept private by the account), then opened. */
        async makeFromSheet(template) {
            this.sheetSaving = true;
            try {
                const record = await saveTemplate(template, { visibility: 'private', source: 'sheet-music' });
                count('sheet_import');
                tried('create'); // breadth: a song of your own, from sheet music
                this.sheetScore = null;
                toast(t('create.home.imported', { title: record.template.title }));
                navigate(`/t/${record.id}`);
            } catch (error) {
                console.error('The song from sheet music was not saved', error);
                toast(t('create.notSaved'), { tone: 'error' });
            } finally {
                this.sheetSaving = false;
            }
        },
        openBroken() {
            tabStorage.set('stackapella.import', JSON.stringify(this.importProblems.template));
            navigate('/create?draft=import');
        },
        /** New song's sheet: Make a harmony is the song builder's own choices. */
        makeOne() {
            this.newing = false;
            this.making = true;
        },
        newProject() {
            this.newing = false;
            this.create({}); // straight into the studio: named later, set as the last project was
        },
        async create(fields) {
            const project = await createProject(fields);
            navigate(`/p/${project.id}`);
        },
        async remove(project) {
            if (project.shared && !project.shared.removed) return this.leave(project, shownTitle(project));
            await deleteSong(project);
        },
        /** A friend's project: leaving it (your parts stay for the others) takes it off this device. */
        async leave(project, title) {
            const sure = await confirmAction({ title: t('together.leaveTitle', { title }), body: t('together.leaveBody'), action: t('together.leave') });
            if (!sure) return;
            try {
                await api.projects.members.delete(project.id, account.me.id, { keepParts: true });
                await leftProject(project.id);
                await deleteProject(project.id);
                toast(t('together.left', { title }));
            } catch (error) {
                toast(error?.code === 'offline' ? t('common.offline') : t('together.notLeft'), { tone: 'error' });
            }
        },
    },
};
