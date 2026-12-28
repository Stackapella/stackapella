import { firstUsable } from './first-screen.js';
import { createApp, defineAsyncComponent, reactive, watch } from 'vue';
import { watchErrors } from './errors.js';
import { setDraftsFor } from './templates.js';
import { api, apiEvents } from './api.js';
import { storageEvents } from './db.js';
import { allWords, chooseLanguage, firstWordsFor, wordsFor, formatDate, formatNumber, isLive, loadLanguage, locale, localized, setLiveLanguages, t, timeAgo, tk } from './i18n.js';
import { local, session } from './storage.js';
import './unit1-voices.js'; // its preview address (?hello=1), read as the app starts
import { loadWelcomeBack } from './welcome-back.js'; // and its preview address (?welcomeback=1), read as the app starts
import './words-mic.js'; // its preview address (?wordsmic=1), read as the app starts
import './note-names.js'; // every note name by the person's naming (C4, Do4, H3): dsp.js midiName asks it
import { navigate, route } from './router.js';
import { liveSession, mayReload, sessionBusy } from './stores/session-live.js';
import { dismissSaidBy, toast, Toasts } from './components/ui.js';
import { watchPlan } from './stores/plan.js';
import { LaunchCredit } from './components/credit.js';
import { NewVersion } from './components/version.js';
import { checkVersion, GIVE_UP_MS, newVersionFound, version, watchVersion } from './version.js';
import { flightSettled, servedBuild, updateAtLaunch } from './sw-update.js';
import { askToKeep, listenForInstall } from './install-prompt.js';
import { fill, fitSegments, radioArrows } from './components/controls.js';
import { noteAiArrival, syncDeviceAi } from './ai-choice.js';
import { account, keepLinkToken, loadAccount, loadAuthConfig, lookWhosHere, rememberRef } from './stores/account.js';
import { showDeleted, signedInSync, startSync } from './stores/cloud.js';
import { adoptAccountAppearance, appearance } from './stores/appearance.js';
import { paint, paintInk, paintText } from './colors.js';
import { count, countReach } from './usage.js';
import { takeToolRange } from './tool-range.js';
import { arrive, first } from './funnel.js';
import { daysAway } from './asks.js';
import { lazyView } from './lazy.js';
import { cameBackFromSignIn } from './components/account.js';
import { prefetchResults } from './components/lazy-results.js';
import { prefetchStores } from './lazy-stores.js';
import { PaperOpening } from './components/paper-opening.js';
import { LOADING_DELAY_MS, screenLoading } from './components/screen-loading.js';
import { learning, loadLearning, loadPlusCourses } from './stores/learning.js';
import { courseVisible } from './courses.js';
import { nameScreens } from './screen-name.js';
import { COOL_DOWN } from './stores/learning.js';
import { noteArrival } from './page-lesson.js';

window.stackapellaStarted = true; // every import loaded (Vue from the CDN too): js/boot-watch.js stays quiet

// Views load when they're opened, from the same version as the page (js/lazy.js reloads otherwise).
// While one loads, its frame shows after a moment (components/screen-loading.js), never a blank page.
const ahead = new Map(); // each view's loader, for fetching it ahead (below)
function screen(load, frame = {}, words = allWords, { loading = screenLoading(frame), delay = LOADING_DELAY_MS } = {}) {
    const loader = lazyView(load, { words });
    const view = defineAsyncComponent({ loader, loadingComponent: loading, delay });
    ahead.set(view, loader);
    return view;
}
const plusCourseTitle = () => (route.name === 'songCourse' ? localized(learning.courses[`song-${route.params.id}`]?.title) || t('songCourse.eyebrow') : localized(learning.catalogue.find((c) => c.id === route.params.id)?.title) || t('courses.title'));
// The admin and the styleguide load only when opened (and are never precached for singers).
// The dialog hosts (Confirm, the mic's help and check, When were you born?, the cloud's conflicts) draw nothing until
// something asks, so none is in the first screen's code (the app prefetch budget, 2026-12-11): they mount once the page
// is idle or at the first tap or key, whichever comes first, and their words come with the rest (js/lazy.js).
const host = (load) => defineAsyncComponent(lazyView(load));
const ConfirmHost = host(() => import('./components/confirm.js').then((m) => m.ConfirmHost));
const CloudConflicts = host(() => import('./components/cloud.js').then((m) => m.CloudConflicts));
const BirthHost = host(() => import('./components/birth.js').then((m) => m.BirthHost));
const MicHelpHost = host(() => import('./components/mic-help.js').then((m) => m.MicHelpHost));
const MicCheckHost = host(() => import('./components/mic-check.js').then((m) => m.MicCheckHost));
const hosts = reactive({ on: false });
const hostsOn = () => {
    hosts.on = true;
};
for (const kind of ['pointerdown', 'click', 'keydown']) addEventListener(kind, hostsOn, { once: true, capture: true });
const AdminView = defineAsyncComponent(lazyView(() => import('./admin/shell.js').then((m) => m.AdminView)));
const StyleguideView = defineAsyncComponent(lazyView(() => import('./admin/styleguide.js').then((m) => m.StyleguideView)));
// The views a first visit's lesson never needs load when they're opened (a phone on a slow line gets to
// its first note sooner).
// The home and sign-in too (the coordinator's first-load step): lesson 1, the landing's Start, needs neither.
// Home comes with our host's welcome back when this tab may have one (js/welcome-back.js), so the row never arrives late.
const ProjectsView = screen(() => Promise.all([import('./views/projects.js'), loadWelcomeBack()]).then(([m]) => m.ProjectsView), { home: true }, wordsFor('home'));
// A lesson too (2026-11-12, main.js's split): a first visit at "/" draws Home before the lesson's code arrives, and one
// opening a lesson has it preloaded (js/preload.js's learn list), with lesson 1's own words.
const LearnView = screen(() => import('./views/learn.js').then((m) => m.LearnView), {}, wordsFor('lesson'));
const AuthView = screen(() => import('./views/auth.js').then((m) => m.AuthView), {}, wordsFor('open'));
const StudioView = screen(() => import('./views/studio.js').then((m) => m.StudioView));
const SingView = screen(() => import('./views/sing.js').then((m) => m.SingView));
const PrintView = screen(() => import('./views/print.js').then((m) => m.PrintView));
const ScoreSheetView = screen(() => import('./views/score-sheet.js').then((m) => m.ScoreSheetView));
const OwnChoirView = screen(() => import('./views/own-choir.js').then((m) => m.OwnChoirView));
const ChoirTogetherJoinView = screen(() => import('./views/choir-together.js').then((m) => m.ChoirTogetherJoinView));
const SettingsView = screen(() => import('./views/settings.js').then((m) => m.SettingsView), { title: tk('settings.title') });
const StorageView = screen(() => import('./views/storage.js').then((m) => m.StorageView), { title: tk('cloud.storage.title') });
const VoiceView = screen(() => import('./views/voice.js').then((m) => m.VoiceView), { title: tk('voice.title') });
const SingingTestView = screen(() => import('./views/singing-test.js').then((m) => m.SingingTestView), { title: tk('singingTest.title') });
const SingingTestHowView = screen(() => import('./views/singing-test.js').then((m) => m.SingingTestHowView), { title: tk('singingTest.howPage.title') });
const WorkoutView = screen(() => import('./views/workout.js').then((m) => m.WorkoutView));
const RehearseView = screen(() => import('./views/rehearse.js').then((m) => m.RehearseView));
const PlusView = screen(() => import('./views/plus.js').then((m) => m.PlusView), { title: tk('plus.title') });
const RemindersView = screen(() => import('./views/reminders.js').then((m) => m.RemindersView), { title: tk('reminders.title') });
const ClassesView = screen(() => import('./views/school.js').then((m) => m.ClassesView), { title: tk('school.classes.title') });
const ClassJoinView = screen(() => import('./views/school.js').then((m) => m.ClassJoinView), { title: tk('school.join.title') });
const CourseView = screen(() => import('./views/course.js').then((m) => m.CourseView), { title: tk('course.hub.title') });
const PlusCourseView = screen(() => import('./views/plus-course.js').then((m) => m.PlusCourseView), { title: plusCourseTitle });
const ReadLinesView = screen(() => import('./views/read-lines.js').then((m) => m.ReadLinesView));
const BetaView = screen(() => import('./views/beta.js').then((m) => m.BetaView));
// The creator and a template's page load when they're opened (most visits never need them).
const CreateView = screen(() => import('./views/create.js').then((m) => m.CreateView));
const TemplateView = screen(() => import('./views/template.js').then((m) => m.TemplateView), {}, wordsFor('open'));
const JoinView = screen(() => import('./views/join.js').then((m) => m.JoinView));
const EarlyView = screen(() => import('./views/early.js').then((m) => m.EarlyView));
const GroupsView = screen(() => import('./views/groups.js').then((m) => m.GroupsView));
const ChallengeView = screen(() => import('./views/challenge.js').then((m) => m.ChallengeView));
const GroupView = screen(() => import('./views/groups.js').then((m) => m.GroupView));
const ChoirJoinView = screen(() => import('./views/groups.js').then((m) => m.ChoirJoinView));
const PracticeSetView = screen(() => import('./views/practice-set.js').then((m) => m.PracticeSetView));
const PractiseAwayView = screen(() => import('./views/practise-away.js').then((m) => m.PractiseAwayView));
// Songs arriving from the old address (docs/app-subdomain-plan.md).
const MovedView = screen(() => import('./views/moved.js').then((m) => m.MovedView));
const NoticesView = screen(() => import('./views/notices.js').then((m) => m.NoticesView), { title: tk('notices.title') });
const NoticeView = screen(() => import('./views/notices.js').then((m) => m.NoticeView), { title: tk('notices.oneTitle') });
const ContactView = screen(() => import('./views/contact.js').then((m) => m.ContactView), { title: tk('contact.title') });
// A teacher's warm-up from a link (docs/warmup-builder-plan.md): only a link opens it.
const WarmupView = screen(() => import('./views/warmup.js').then((m) => m.WarmupView), { title: tk('warmup.title') });
// Ideas (docs/ideas-app-plan.md), behind the server's flag: the shelf and one tune.
// Start fresh on this device (/start-fresh): for testing on a phone, linked from nowhere (/reset is the password reset's).
const ResetView = screen(() => import('./views/reset.js').then((m) => m.ResetView));
const IdeasView = screen(() => import('./views/ideas.js').then((m) => m.IdeasView));
const RequestsView = screen(() => import('./views/requests.js').then((m) => m.RequestsView));
const VoicesView = screen(() => import('./views/voices.js').then((m) => m.VoicesView));
const IdeaView = screen(() => import('./views/ideas.js').then((m) => m.IdeaView));
// Fly the Song (docs/kite-game-plan.md), the singing game: staff only until the fly_song switch is on.
// Fly the Song opens on its own paper, never a loading frame (js/fly-boot.js): laid as its route opens, from inside the app too, and
// lifted as it's left. An address that opens it asks for it at once, beside the words and who's here, not after them.
const KiteView = screen(() => import('./views/kite.js').then((m) => m.KiteView), {}, wordsFor('fly'), { loading: PaperOpening, delay: 0 });
watch(() => route.name === 'kite', (flying) => window.stackapellaPaper?.[flying ? 'lay' : 'lift'](), { immediate: true, flush: 'sync' });
if (route.name === 'kite') ahead.get(KiteView).prefetch();
const FIRST_INSTALL_WAIT_MS = 15000; // a timer for when to install, never for audio

const App = {
    components: { LaunchCredit, RequestsView, ReadLinesView, ProjectsView, StudioView, SingView, PrintView, ScoreSheetView, OwnChoirView, ChoirTogetherJoinView, AuthView, SettingsView, SingingTestView, SingingTestHowView, StorageView, VoiceView, WorkoutView, RehearseView, PlusView, RemindersView, ClassesView, ClassJoinView, CloudConflicts, LearnView, CourseView, PlusCourseView, BirthHost, NewVersion, AdminView, StyleguideView, BetaView, CreateView, TemplateView, JoinView, EarlyView, GroupsView, GroupView, PracticeSetView, PractiseAwayView, ChoirJoinView, MovedView, ContactView, NoticesView, NoticeView, WarmupView, IdeasView, IdeaView, VoicesView, ResetView, KiteView, Toasts, ConfirmHost, MicHelpHost, MicCheckHost, ChallengeView },
    setup: () => ({ route, COOL_DOWN, hosts }),
    template: `
        <!-- A self-hosted install's credit, as the licence asks, on whichever screen the app opens (components/credit.js). -->
        <LaunchCredit v-if="route.name !== 'admin'" />
        <AdminView v-if="route.name === 'admin'" />
        <!-- Every screen's one main landmark (the admin has its own shell). -->
        <main v-else id="main">
        <StudioView v-if="route.name === 'studio'" :key="route.params.id" :id="route.params.id" />
        <SingView v-else-if="route.name === 'sing'" :key="'sing-' + route.params.id" :id="route.params.id" />
        <PrintView v-else-if="route.name === 'print'" :key="'print-' + route.params.id" :id="route.params.id" />
        <ScoreSheetView v-else-if="route.name === 'scoreSheet'" :key="'score-' + route.params.id" :id="route.params.id" />
        <OwnChoirView v-else-if="route.name === 'ownChoir'" :key="'choir-' + route.params.id" :id="route.params.id" />
        <StyleguideView v-else-if="route.name === 'styleguide'" />
        <BetaView v-else-if="route.name === 'beta'" :token="route.params.token ?? null" />
        <CreateView v-else-if="route.name === 'create'" :draft-id="route.params.draft ?? null" />
        <TemplateView v-else-if="route.name === 'template'" :key="'t-' + route.params.id" :id="route.params.id" />
        <ChallengeView v-else-if="route.name === 'challenge'" :key="'c-' + route.params.token" :token="route.params.token" />
        <JoinView v-else-if="route.name === 'join'" :key="'j-' + route.params.token" :token="route.params.token" />
        <EarlyView v-else-if="route.name === 'early'" :key="'e-' + route.params.code" :code="route.params.code" />
        <EarlyView v-else-if="route.name === 'invite'" :key="'i-' + route.params.code" :code="route.params.code" kind="invite" />
        <GroupsView v-else-if="route.name === 'groups'" />
        <GroupView v-else-if="route.name === 'group'" :key="'g-' + route.params.id" :id="route.params.id" />
        <PracticeSetView v-else-if="route.name === 'groupSet'" :key="'gs-' + route.params.id" :id="route.params.id" />
        <PractiseAwayView v-else-if="route.name === 'away'" />
        <ChoirTogetherJoinView v-else-if="route.name === 'choirTogether'" :key="'ct-' + route.params.token" :token="route.params.token" />
        <ChoirJoinView v-else-if="route.name === 'choir'" :key="'c-' + route.params.token" :token="route.params.token" />
        <MovedView v-else-if="route.name === 'moved'" />
        <ContactView v-else-if="route.name === 'contact'" />
        <NoticesView v-else-if="route.name === 'notices'" />
        <NoticeView v-else-if="route.name === 'notice'" />
        <WarmupView v-else-if="route.name === 'warmup'" />
        <IdeasView v-else-if="route.name === 'ideas'" />
        <RequestsView v-else-if="route.name === 'requests'" />
        <VoicesView v-else-if="route.name === 'voices'" />
        <ResetView v-else-if="route.name === 'fresh'" />
        <KiteView v-else-if="route.name === 'kite'" />
        <IdeaView v-else-if="route.name === 'idea'" :key="'idea-' + route.params.id" :id="route.params.id" />
        <AuthView v-else-if="route.name === 'auth'" :key="route.params.page" />
        <SettingsView v-else-if="route.name === 'settings'" />
        <StorageView v-else-if="route.name === 'storage'" />
        <VoiceView v-else-if="route.name === 'voice'" />
        <SingingTestView v-else-if="route.name === 'singing-test'" />
        <SingingTestHowView v-else-if="route.name === 'singing-test-how'" />
        <WorkoutView v-else-if="route.name === 'workout'" />
        <RehearseView v-else-if="route.name === 'rehearse'" :key="route.params.song + '/' + route.params.part" :song="route.params.song" :part="route.params.part" />
        <PlusView v-else-if="route.name === 'plus'" />
        <RemindersView v-else-if="route.name === 'reminders'" />
        <ClassesView v-else-if="route.name === 'classes'" />
        <ClassJoinView v-else-if="route.name === 'classJoin'" :key="'class-' + (route.params.code ?? '')" :code="route.params.code ?? ''" />
        <CourseView v-else-if="route.name === 'course'" />
        <LearnView v-else-if="route.name === 'learn'" :key="'learn-' + route.params.id" :id="route.params.id" />
        <!-- Voice care's cool-down (docs/voice-care-plan.md): a standalone, unscored lesson. -->
        <LearnView v-else-if="route.name === 'cooldown'" key="cooldown" :id="COOL_DOWN" />
        <PlusCourseView v-else-if="route.name === 'plusCourse'" :key="'course-' + route.params.id" :id="route.params.id" />
        <ReadLinesView v-else-if="route.name === 'readLines'" />
        <PlusCourseView v-else-if="route.name === 'songCourse'" :key="'song-' + route.params.id" :id="route.params.id" song />
        <!-- Home; at /learn/already, with "I already sing" on its first sheet. -->
        <ProjectsView v-else />
        </main>
        <BirthHost v-if="hosts.on" />
        <Toasts><NewVersion /></Toasts>
        <template v-if="hosts.on">
            <ConfirmHost />
            <MicHelpHost />
            <MicCheckHost />
            <CloudConflicts />
        </template>`,
};

storageEvents.blocked = () => toast(t('common.closeOtherTabs'), { seconds: 30 });
// The API says this app is too old for it (426): "A new version is ready", as after a deploy.
apiEvents.outdated = () => newVersionFound();
// This page's build is its worker's when one served it (sw.js serves a page one build's files), never just the server's
// answer: after a deploy a page can open on the build before it, and must know so (js/sw-update.js).
version.loaded = servedBuild();
watchVersion();
// Someone else signed in in another tab. What's open here is the last one's (a song, Delete account being asked): Home, as whoever is signed in now sees it.
apiEvents.anotherAccount = () => {
    lookWhosHere().then((another) => another && !sessionBusy() && navigate('/')).catch((error) => console.warn('Who is signed in was not found out', error));
};
// A change they pressed has no answer yet (js/api.js PRESSED): said once, until the answer comes. It may have gone through, so the way on is to look, not to press again.
apiEvents.unanswered = (none) => {
    if (none) toast(t('common.noAnswerYet'), { seconds: Infinity, saidBy: 'no-answer-yet', actions: [{ label: t('common.reload'), run: async () => (await mayReload()) && location.reload() }] });
    else dismissSaidBy('no-answer-yet');
};
apiEvents.ageUnconfirmed = () => {
    if (account.me) account.me = { ...account.me, birthGiven: false }; // When were you born? asks
};
storageEvents.replaced = () => toast(t('common.updatedElsewhere'), { seconds: 600, actions: [{ label: t('common.reload'), run: async () => (await mayReload()) && location.reload() }] });

// Someone who has used the app gets the app at "/" from now on, not the landing page the server
// shows first-time visitors (a functional cookie: no id, nothing about the person).
document.cookie = `sa_app=1; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;

// A link from an email (or an invite) carries a token: it leaves the address bar before anything is
// fetched, so no request's referrer carries it, and waits in the tab for its screen.
keepLinkToken();

// Words first: every screen reads them through t() (docs/architecture.md, "Languages"). A first
// visit (no service worker yet, as js/preload.js decides) starts with lesson 1's own words, and
// fetches the rest once the page has loaded and the browser is idle.
const lessonFirst = !navigator.serviceWorker?.controller;
// Come from a song's part page (?song=, ?song=&part=): the next screen is Sing, so it's fetched ahead first (read now,
// before Home takes the address's song away; frontend's Start-to-Sing probe, 2026-11-12).
const songArrival = new URLSearchParams(location.search).has('song');
await loadLanguage(undefined, { first: lessonFirst ? firstWordsFor(location.pathname) : null }).catch((error) => console.error('The words did not load', error));
// Then (Hillel: "when I click some pages (ie settings or a course) the screen is blank for a second"),
// the screens most often opened next are fetched ahead, one at a time while the browser is idle, so
// they open at once: after the words, once the first screen is up (timers for the page, never audio).
const whenIdle = (run) => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 8000 }) : setTimeout(run, 1000));
// The dialog hosts, once the first screen is in (above); with Fly the Song, once its first picture is, which needs the line to itself,
// and on a link to a song, once its sheet is, or signing in or a song's own page, once that can be used, 10 s at most (their words are all of the app's, which went before the song itself, 2026-12-26).
const mayGo = route.name === 'kite' ? firstUsable : songArrival || (lessonFirst && firstWordsFor(location.pathname) === 'open') ? Promise.race([firstUsable, new Promise((done) => setTimeout(done, 10000))]) : Promise.resolve();
mayGo.then(() => whenIdle(hostsOn));
async function fetchAhead() {
    // A first visit fetches nothing more until its first screen can be used (lesson 1's way on, Home's first frame), at
    // most 10 s: the words and the next screens took lesson 1's bandwidth on Slow 4G (js/first-screen.js).
    // Fly the Song's first picture takes longer on a slow line than any screen of words, and needs that line to itself.
    if (lessonFirst) await Promise.race([firstUsable, new Promise((done) => setTimeout(done, route.name === 'kite' ? 60000 : 10000))]);
    await allWords();
    const ahead1 = (view) => new Promise((done) => whenIdle(() => ahead.get(view).prefetch().then(done)));
    if (songArrival) {
        // The song's Start makes a project (the song stores) and opens Sing: those first, the lesson's pieces after.
        await prefetchStores();
        for (const view of [SingView, StudioView]) await ahead1(view);
    }
    await prefetchResults(); // what lesson 1 shows after its first take
    await prefetchStores(); // your songs, your templates and the real voices (lazy-stores.js)
    for (const view of [LearnView, ProjectsView, SettingsView, CourseView]) await ahead1(view);
    // A Plus course's page and the courses' data, when Plus courses show (asked now: the account has
    // loaded). Guests see them too once auth.config says so (courses.js courseVisible).
    const config = await loadAuthConfig().catch(() => null);
    if (courseVisible({ status: 'live' }, account.me, config)) {
        await ahead1(PlusCourseView);
        // Every Plus course's lessons (25 files, about 420 KB): not on a first visit, whose first week never shows them and
        // whose lesson 1 needs the line for its mic and guide (2026-11-12, the speed pass); the screens that show them ask.
        if (!lessonFirst) await new Promise((done) => whenIdle(() => loadPlusCourses().then(done)));
    }
    if (!songArrival) for (const view of [SingView, StudioView]) await ahead1(view);
}
const afterLoad = (run) => (document.readyState === 'complete' ? whenIdle(run) : window.addEventListener('load', () => whenIdle(run), { once: true }));
afterLoad(fetchAhead);
// The site's "Try it with <song>" (/your-choir: /?song=…&choir=1): straight to that song's choir before the first paint,
// never Home for a moment first (Hillel, 2026-11-23). Back from the choir page goes Home, as the redirect did before.
{
    const query = new URLSearchParams(location.search);
    const song = query.get('song');
    if (location.pathname === '/' && query.get('choir') === '1' && song && /^[a-z0-9-]+$/.test(song)) {
        session.set('stackapella.choirFromSite', song); // the take from it is sent by itself (views/own-choir.js)
        const ref = query.get('ref'); // the arrival's source, still counted where the app reads it
        navigate(`/t/${encodeURIComponent(song)}/choir${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`, { replace: true });
    }
}
document.documentElement.dataset.firstRoute = location.pathname; // the page the app first paints (choir_link checks it)
const app = createApp(App);
app.directive('fill', fill);
watchErrors(app); // to Sentry through /log/errors, once auth.config gives the DSN
// A part's colour as the chosen theme paints it (and the words on it, and small words in it): every screen repaints when the
// theme changes (js/colors.js's onRead, given by stores/appearance.js).
Object.assign(app.config.globalProperties, { t, formatNumber, formatDate, timeAgo, paint, paintText, paintInk });
app.mount('#app');
nameScreens(); // each screen's heading as the tab's title, and focus on it after a move
count('app_open'); // each time the app is opened (a load): anonymous, with no ID (js/usage.js)
countReach(); // and once a day, a week and a month on this device (app_day, app_week, app_month)
whenIdle(() => import('./tried-backfill.js').then((m) => m.startTried()).catch((error) => console.info('Breadth was not started', error?.message ?? error))); // breadth's tried set, filled in once, uncounted
// A range the free range test found (?range=A2-D4; docs/retention-plan.md, idea 7): the singer's range from the first screen.
takeToolRange().catch((error) => console.info('The range from the tool was not kept', error?.message ?? error));
whenIdle(() => import('./device.js').then((m) => m.clearOldTakes()).catch((error) => console.warn('Old choir recordings were not cleared', error))); // once on a device
whenIdle(() => import('./live-beat.js').then((m) => m.startBeat()).catch((error) => console.info('Live beat was not started', error?.message ?? error))); // Admin > Live's right now: an area and a screen, no ID

// Who's signed in (never needed to learn or record), and what a Google or Apple sign-in came back with.
rememberRef();
noteAiArrival(); // came through /ai-singing (?ref=ai-singing): AI features on for this device (ai-choice.js)
if (new URLSearchParams(location.search).get('ref') === 'choir-email') count('choir_email_opened'); // the choir email's Listen (its button doesn't pass the server)
noteArrival(); // a lesson page's Sing this lesson: its one lesson, granted as it opens (js/page-lesson.js)
listenForInstall();
radioArrows();
fitSegments(); // a segmented control too wide for its row becomes a grid, never a wrapped pill
loadAccount();
// AI optional's returns by choice and band (js/ai-counts.js): once the account, its settings and progress are known,
// loaded after the first screen.
Promise.all([loadAccount(), loadAuthConfig(), loadLearning()])
    .then(() => syncDeviceAi().catch((error) => console.info('The device\'s AI choice was not saved', error?.message ?? error)))
    .then(() => import('./ai-counts.js').then((m) => m.countAiReturns(learning.progress)))
    .catch((error) => console.info('The AI counts were not sent', error?.message ?? error));
// The funnel (js/funnel.js): this open counted as an arrival or a return, with the experiment's arm
// drawn on a first open while one enrols. Without the settings, no arm: the open still counts.
// Play along (js/play-along.js): a ?play= link, and the account's I play; only while its switch is on.
loadAuthConfig().then(() => import('./play-along.js').then((m) => m.startPlayAlong({ toast, t }))).catch((error) => console.info('Play along was not started', error?.message ?? error));
loadAuthConfig().then(
    (config) => arrive({ experiment: config?.experiment ?? null }),
    (error) => {
        console.warn('The sign-in settings did not load', error);
        arrive();
    },
);
daysAway(); // this visit's gap since the last, read before today replaces it (the Safari loss card, js/asks.js)
if (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true) {
    first('f_install'); // opened as the installed app
    askToKeep();
}
watch(() => account.me?.id, (id) => id && first('f_account'), { immediate: true });
watch(() => account.me?.name, (name) => name && first('f_name'), { immediate: true });
// Cloud save: signed in, the device's projects go to the account, and others' changes come back.
startSync();
watchPlan(); // back from Checkout (in another window, on a phone), the plan is read again
watch(() => account.me?.id, (id) => (id
    ? signedInSync().catch((error) => console.warn('Cloud save did not start', error))
    : showDeleted().catch((error) => console.warn('The songs of a deleted account do not all show', error))), { immediate: true });
// Before launch (coming soon), someone the server hasn't let in (no beta pass, not signed in) sees
// only signing in, the admin and the invite pages; anything else goes to sign-in. The server's gate
// covers full page loads; this covers moving around inside the app. Asked again after a sign-in.
const OPEN_BEFORE_LAUNCH = new Set(['auth', 'admin', 'early', 'invite', 'join', 'choir', 'choirTogether', 'teacher', 'moved', 'contact', 'notice', 'notices']);
const gate = reactive({ comingSoon: false });
async function readGate({ fresh = false } = {}) {
    try {
        // At the start, the settings the funnel asked for (one request, not two); after a sign-in, asked again.
        const data = fresh ? (await api.auth.config()).data : await loadAuthConfig();
        gate.comingSoon = !!data.comingSoon;
        setLiveLanguages(data.languages); // the languages switched on (docs/languages-plan.md): English alone until one is
        setDraftsFor({ prelaunch: !!data.prelaunch }); // before the launch, every song shows, drafts too
    } catch (error) {
        console.warn('Coming soon not known: the app stays open', error);
        gate.comingSoon = false;
    }
}
readGate();
// A link to a song (a song page's Learn, ?song= on Home): its sheet's code comes now, with the app's, so the sheet opens as
// Home does; asked for once Home was up, a slow phone showed Home's own Start 1.2 to 3.3 s before the song you came for
// (the first-session walk, 2026-11-14).
if (location.pathname === '/' && new URLSearchParams(location.search).has('song')) import('./components/song-sheet.js').catch((error) => console.warn("The song's sheet was not fetched ahead", error));
watch(() => account.me?.id, (id) => id && readGate({ fresh: true }));
watch(() => account.me?.staff, (staff) => setDraftsFor({ admin: staff === 'admin' }), { immediate: true });
watch([() => gate.comingSoon, () => route.name, () => route.params.token], ([closed, name, token]) => {
    if (closed && !account.me && !OPEN_BEFORE_LAUNCH.has(name) && !(name === 'beta' && token)) navigate('/signin', { replace: true });
});

// The language and the account (docs/languages-plan.md): a device that hasn't chosen one takes the account's (when it's
// another language, switched on); a device that has chosen tells the account, so emails follow it. Asked after a sign-in and once languages are known.
watch([() => account.me?.locale, () => locale.live.join()], ([theirs]) => {
    if (!theirs) return;
    const mine = local.get('stackapella.lang');
    // Every account made before languages says 'en': only another language is taken from it, and never over ?lang=.
    const asked = new URLSearchParams(location.search).get('lang');
    if (!mine && !asked && theirs !== 'en' && theirs !== locale.lang && isLive(theirs)) chooseLanguage(theirs).catch((error) => console.warn('The account\'s language did not load', error));
    else if (mine && mine !== theirs && isLive(mine)) api.account.update({ locale: mine }, { quietly: true }).catch((error) => console.warn('The language was not saved to the account', error));
}, { immediate: true });

// Signed in on a device that hasn't chosen a look: the one chosen on another device.
watch(() => account.me?.appearance, (theirs) => adoptAccountAppearance(theirs), { immediate: true });
cameBackFromSignIn().catch((error) => console.error('Reading the sign-in failed', error));

// A beta take recorded offline, or interrupted while sending, goes now that the app is open again.
import('./beta-outbox.js')
    .then(({ loadOutbox, outbox, sendAll }) => loadOutbox().then(() => outbox.takes.some((take) => take.state === 'waiting') && sendAll()))
    .catch((error) => console.error('Sending waiting takes failed', error));

// Hillel: no zooming by accident. A double tap never zooms (touch-manipulation), and a pinch on a
// canvas (the lane, the charts) doesn't zoom the page (touch-pan-y on each). Pinch-zoom elsewhere
// stays: blocking it would break the accessibility statement (and iOS ignores it anyway).
document.documentElement.classList.add('touch-manipulation');

// The service worker makes the app installable and lets it open offline.
if ('serviceWorker' in navigator) {
    // A new version's worker taking over this page: "A new version is ready" (never a reload by
    // itself, which could cut into singing or a save). A first install, with no worker before, isn't
    // one, and nor is this page's own build's worker taking over after a Refresh (Hillel had to click
    // Refresh twice: the reloaded page, already the new build, said so again).
    const hadWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        const build = new URL(navigator.serviceWorker.controller?.scriptURL ?? location.href).searchParams.get('build');
        if (hadWorker && build && build !== version.loaded) newVersionFound();
    });
    // Registered for the server's build (sw.js keeps one cache a build); with the build unknown
    // (offline), the worker in charge stays.
    // A first visit (no worker yet) installs it once the page has loaded and gone quiet, and, when it
    // opened on a lesson (the landing's Start), once that lesson is left or the page hidden: its
    // precache (the whole app, a few megabytes) never competes with a first lesson on a slow line,
    // where the mic's own files wait behind it (measured: 9 s from the tap to listening, not 0.5 s).
    const quiet = () =>
        new Promise((resolve) => {
            const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(() => resolve(), { timeout: FIRST_INSTALL_WAIT_MS }) : setTimeout(resolve, FIRST_INSTALL_WAIT_MS));
            if (document.readyState === 'complete') idle();
            else addEventListener('load', idle, { once: true });
        });
    const lessonLeft = () =>
        route.name !== 'learn'
            ? Promise.resolve()
            : new Promise((resolve) => {
                  const lesson = route.params.id;
                  const stop = watch(
                      () => route.name !== 'learn' || route.params.id !== lesson,
                      (left) => left && done(),
                  );
                  const hidden = () => document.visibilityState === 'hidden' && done();
                  function done() {
                      stop();
                      document.removeEventListener('visibilitychange', hidden);
                      resolve();
                  }
                  document.addEventListener('visibilitychange', hidden);
              });
    // Opened on Fly the Song, it waits for the first flight's end card, or for the game to be left (js/sw-update.js).
    const flown = hadWorker ? Promise.resolve() : flightSettled(() => route.name === 'kite');
    const settled = hadWorker ? flown : flown.then(lessonLeft).then(quiet);
    settled
        // Nobody waits on this one, so it hears a slow answer out: registered with no build, the worker would save the app twice.
        .then(() => checkVersion({ now: true, waitMs: GIVE_UP_MS }))
        .then(() => {
            if (!version.loaded && navigator.serviceWorker.controller) return null;
            // The server's build now (its worker installs and waits beside this page's): the app opened after a deploy, it
            // takes over before anything is tapped and the page reloads on it (js/sw-update.js); later, Refresh does.
            const build = version.now ?? version.loaded;
            return navigator.serviceWorker.register(build ? `/sw.js?build=${encodeURIComponent(build)}` : '/sw.js', { updateViaCache: 'none' });
        })
        .then((registration) => (registration && version.ready ? updateAtLaunch(registration) : null))
        .catch((error) => console.warn('Service worker not registered', error));
    // A newer build found while this page is open: its worker installs now and waits, so Refresh finds it ready.
    watch(
        () => (version.ready ? version.now : null),
        (build) => build && flown.then(() => navigator.serviceWorker.register(`/sw.js?build=${encodeURIComponent(build)}`, { updateViaCache: 'none' })).catch((error) => console.warn('The new version was not fetched ahead', error)),
    );
    // A new version that couldn't cache its files (sw.js precache) stays out; this one keeps running.
    navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data?.type === 'install-failed') console.error('A new version could not install: these files failed', event.data.failed.join(', '));
        // A reminder tapped while the app is open: go there, unless a take is being recorded.
        if (event.data?.type === 'navigate' && typeof event.data.path === 'string' && event.data.path.startsWith('/') && !event.data.path.startsWith('//') && !liveSession.value?.recording) navigate(event.data.path);
    });
}
