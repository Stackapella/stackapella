// The share sheet (Hillel's 84.png; docs/more-features-plan.md features 1, 4 and 12): sharing means a
// link. A preview card shows what listeners get (the title, edited in place); all the parts or one;
// Polished; what the link does in one line; this song's earlier link to use again; Create link. Then
// the link itself with a big Copy, and Message, Email and More, X and Bluesky; Stop sharing asks once;
// and Share as a video. Keeping a copy for yourself belongs to Export. An AI choir song's link (Hear yourself as a choir)
// also offers Add to the gallery there, its consent in place (components/choir-gallery-row.js, inline): the link just
// made is the item, as the choir page's own row would make it.

import { ApiError, api } from '../api.js';
import { formatDate, formatWait, t, timeAgo, tk } from '../i18n.js';
import { formatTime } from '../theme.js';
import { navigate } from '../router.js';
import { account, selfHosted } from '../stores/account.js';
import { prefs } from '../stores/prefs.js';
import { session } from '../stores/session.js';
import { lastShared, makeVideo, sectionOf, sharedFrom, shareProject } from '../stores/sharing.js';
import { badgeOffered, isPlus, setBadge } from '../stores/plan.js';
import { teams } from '../teams.js';
import { SNOOZE } from '../ask-ledger.js';
import { local } from '../storage.js';
import { blueskyIntent, xIntent } from '../share.js';
import { defineAsyncComponent, markRaw } from 'vue';
import { count } from '../usage.js';
import { filmAccess, filmGiven } from '../flight-given.js';
import { Switch } from './controls.js';
import { chosenFromItsStart, FlightCard, FlightFilm, FlightGuest, FlightLink, FlightMaking, FlightSend, FlightTerms, fromItsStart } from './flight-share.js';
import { Icon } from './icon.js';
import { Modal, toast } from './ui.js';
import { Notice } from './form.js';
import { confirmAction } from './confirm.js';
import { aiOn } from '../ai-choice.js';
import { galleryConfig } from '../choir-gallery.js';
import { loadOwnChoir, ownChoir } from '../own-choir-state.js';
import { firstLine, giftIntended, giftKind, GiftSection } from './gift-card.js';
import { songTitle } from '../song-titles.js';
import { VideoPreview } from './video-preview.js';

// The Plus sheet's prices and plan load when it's first shown.
const PlusMoment = defineAsyncComponent(() => import('./plus-moment.js').then((m) => m.PlusMoment));
const FlightPlus = defineAsyncComponent(() => import('./flight-plus.js').then((m) => m.FlightPlus)); // the same, asked for from a flight
// What a grid video asks Plus for, by videos.create's refusal reason: the sheet's title and its line.
const VIDEO_PLUS = {
    video_hd: { title: tk('plus.sheet.videoHd'), text: tk('plus.moment.videoHd') },
    video_mark: { title: tk('plus.sheet.videoMark'), text: tk('plus.moment.videoMark') },
    video_flight: { title: tk('plus.sheet.videoFlight'), text: tk('plus.moment.videoFlight') },
};

const ALONG_LATER = 'stackapella.flight.singAlongLater'; // when they said Not now to it: it stays away as long as any ask does (ask-ledger.js)

const STEPS = { saving: tk('share.step.saving'), mixing: tk('share.step.mixing'), sending: tk('share.step.sending'), processing: tk('share.step.processing') };
const REFUSED = {
    email_unverified: tk('share.refused.unverified'),
    storage_limit: tk('share.refused.storage'),
    project_missing: tk('share.refused.notSaved'),
    no_takes: tk('share.refused.noTakes'),
    mix_mismatch: tk('share.refused.mismatch'),
    flight_mismatch: tk('share.refused.mismatch'),
    paused: tk('share.refused.paused'),
    rate_limited: tk('share.refused.limit'),
    harmony_failed: tk('share.refused.failed'),
    share_updating: tk('share.stillProcessing'), // Update that link while an earlier new mix is still being prepared
    imported_private: tk('share.refused.imported'),
    harmony_unavailable: tk('share.refused.unavailable'),
    offline: tk('common.offline'),
    slow: tk('share.refused.slow'),
    validation_failed: tk('share.refused.title'),
};

/** A share refused for its limits: two still being mixed is a short wait (the server's `retryAfter`, a minute or two),
 * not the day's limit, so it says that. */
function limitWords(error) {
    const wait = error?.retryAfter;
    return wait && wait <= 300 ? t('share.refused.busy', { wait: formatWait(wait) }) : t('share.refused.limit');
}

/** A video being made, made, or stopped: a flight's is flown again as it's recorded, on this device. `state`: 'filming', 'ready' or 'failed'; `percent` how far. */
const VideoMade = {
    components: { Icon, Notice },
    props: { state: { type: String, required: true }, percent: { type: Number, default: 0 }, video: { type: Object, default: null }, canShare: Boolean, free: Boolean, fileName: { type: String, required: true }, seen: { type: String, default: null }, paper: Boolean }, // free: their first one, to say so; seen: a still of the flight; paper: a flight's, on the game's own
    emits: ['stop', 'share', 'saved', 'leave', 'retry'],
    computed: {
        ways() {
            return this.paper ? { main: 'fly-btn is-small', beside: 'fly-btn is-line is-small', quiet: 'fly-link', bar: 'fly-done w-full', done: '' } : { main: 'btn-primary btn-sm', beside: 'btn-secondary btn-sm', quiet: 'btn-ghost btn-sm', bar: 'h-1.5 w-full overflow-hidden rounded-full bg-raised', done: 'h-full rounded-full bg-part-4' };
        },
    },
    methods: {
        /** The picture it's made on, seen while it is, over the still: only once there's something on it, as it's black until then. */
        show(canvas) {
            this.$refs.host?.append(Object.assign(canvas, { className: 'absolute inset-0 block h-full w-full' }));
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches) canvas.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease' });
        },
    },
    template: `
        <div v-if="state === 'filming'" class="fly-made" data-flight-filming>
            <div ref="host" class="fly-made-seen relative" style="background: linear-gradient(#1b2a6b, #3f6fb0 60%, #22315e);" aria-hidden="true"><img v-if="seen" :src="seen" alt="" class="absolute inset-0 h-full w-full" style="object-fit: cover;" /></div>
            <div class="flex min-w-0 flex-1 flex-col items-center gap-4 self-stretch">
            <p class="text-center text-sm text-cream" role="status">{{ t('kite.video.making') }}</p>
            <div :class="ways.bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="percent" :aria-label="t('share.video.title')"><div :class="ways.done" :style="{ width: percent + '%' }"></div></div>
            <button type="button" :class="ways.beside" data-flight-film-stop @click="$emit('stop')">{{ t('common.cancel') }}</button>
            </div>
        </div>
        <!-- A flight's, made: to be seen and heard before it's sent. Nothing about it can be chosen, so there's no other to make. -->
        <div v-else-if="state === 'ready' && paper" class="fly-made" data-flight-filmed>
            <video :src="video.url" :poster="seen" class="fly-made-seen" controls playsinline preload="metadata" :aria-label="t('share.video.title')"></video>
            <div class="flex min-w-0 flex-1 flex-col gap-4 self-stretch">
                <p class="flex items-center justify-center gap-2 text-[1.0625rem] font-bold text-cream" role="status"><Icon name="check" :size="22" class="shrink-0" style="color: var(--fly-green);" />{{ t('kite.video.ready') }}</p>
                <span v-if="free" class="fly-plus is-tag self-center" data-film-free>{{ t('kite.video.first') }}</span>
                <div class="fly-pair">
                    <button v-if="canShare" type="button" class="fly-btn" @click="$emit('share')">{{ t('share.video.share') }}</button>
                    <a :href="video.url" class="fly-btn" :class="{ 'is-line': canShare }" :download="fileName" @click="$emit('saved')">{{ t('share.video.download') }}</a>
                </div>
            </div>
        </div>
        <div v-else-if="state === 'ready'" class="flex flex-wrap gap-3">
            <button v-if="canShare" type="button" :class="ways.main" @click="$emit('share')">{{ t('share.video.share') }}</button>
            <a :href="video.url" :class="ways.beside" :download="video.blob ? fileName : ''" @click="$emit('saved')">{{ t('share.video.download') }}</a>
            <button type="button" :class="ways.quiet" data-another-video @click="$emit('leave')">{{ t('share.video.another') }}</button>
        </div>
        <div v-else class="space-y-3" data-flight-film-failed>
            <Notice tone="bad">{{ t('kite.video.failed') }}</Notice>
            <div class="flex flex-wrap gap-3"><button type="button" :class="ways.main" data-flight-film-retry @click="$emit('retry')">{{ t('common.tryAgain') }}</button><button type="button" :class="ways.quiet" @click="$emit('leave')">{{ t('common.back') }}</button></div>
        </div>`,
};

export const ShareSheet = {
    directives: { fromItsStart },
    components: { FlightCard, FlightFilm, FlightGuest, FlightLink, FlightMaking, FlightPlus, FlightSend, FlightTerms, GiftSection, Modal, Icon, Notice, PlusMoment, Switch, VideoMade, VideoPreview, ChoirGalleryRow: defineAsyncComponent(() => import('./choir-gallery-row.js').then((m) => m.ChoirGalleryRow)) },
    // parts: [{ id, name, color }] with a take. flight: a flight of Fly the Song, shared as it was watched ({ mix(), data, stars, rings, choir, film, guests }, flight-share.js; `guests`: its song opens with no account; `choir`: their AI choir is behind them; `film` null until, and unless, the browser has shown it can make a video, `filmSeconds` long; `seen` a picture of it, or null).
    props: { title: { type: String, default: '' }, parts: { type: Array, required: true }, flight: { type: Object, default: null } },
    emits: ['close', 'linked'], // `linked`: whether there's a link now (and its id), as one is made or stopped
    data() {
        return { stage: this.flight?.toVideo ? 'video' : 'choose', name: this.title, by: null, copied: false, what: 'all', partId: this.parts[0]?.id ?? null, polish: prefs.polish, filming: null, quiet: null, shortVideo: this.flight?.made?.blob ? { url: URL.createObjectURL(this.flight.made.blob), blob: this.flight.made.blob } : null, step: null, error: null, harmony: null, earlier: [], looked: false, trying: null, video: null, videoState: null, look: 'dark', words: true, layout: 'strip', hd: false, endCard: true, videoPlus: null, askAlong: false, alongLater: Date.now() - Number(local.get(ALONG_LATER) ?? 0) < SNOOZE, giftOpen: giftIntended(session.project?.template?.id) };
    },
    setup: () => ({ badgeOffered, formatDate, account, session, STEPS, VIDEO_PLUS, navigate, timeAgo, aiOn, galleryConfig }),
    template: `
        <!-- A grid video in HD, or without our card, is Plus's: its sheet in this one's place, back to it on Not now. -->
        <FlightPlus v-if="flight && videoPlus" :title="t(VIDEO_PLUS[videoPlus].title)" :text="access === 'locked' && (!account.me || account.config?.flightVideo?.take) ? t('kite.video.plus') : t('kite.video.plusOnly')" :more="t('kite.video.sized')" :free="t('kite.video.linkFree')" :from="videoPlus" :next="backWith(videoPlus)" picture :seen="flight.seen" @close="videoPlus = null" />
        <PlusMoment v-else-if="videoPlus" :title="t(VIDEO_PLUS[videoPlus].title)" :text="t(VIDEO_PLUS[videoPlus].text)" :from="videoPlus" :next="here" price @close="videoPlus = null" />
        <!-- Friends singing along with a flight is Plus on its singer's side, as inviting them to a song is; they never pay. Back from it, the flight with Share open. -->
        <FlightPlus v-else-if="askAlong" :title="t('kite.share.singAlong')" :text="flight.guests ? t('kite.share.singAlongPlus') : t('kite.share.singAlongPlusAccount')" :free="t('kite.video.linkFree')" from="flight_friends" :next="backWith('flight_friends')" picture :seen="flight.seen" @close="notAlong" />
        <Modal v-else :title="heading" :title-is-content="!!title && (!flight || stage === 'done')" :subtitle="flight && stage === 'done' && harmony.status === 'ready' ? t('kite.share.done') : ''" :wide="!flight || !account.me || stage === 'video'" :wider="!!flight && !!account.me && stage !== 'video'" :dismissable="stage !== 'working' && videoState !== 'filming'" @close="$emit('close')">
            <span v-if="flight" hidden :data-flight-share="account.me && stage !== 'video' ? 'wide' : 'narrow'"></span><!-- its sheet is torn (css/input.css) -->
            <!-- A guest: the way on is a real button, and sign-up keeps the reason (onboarding review 2, 9). -->
            <FlightGuest v-if="!account.me && flight && stage !== 'video'" :seen="flight.seen" :film="!!flight.film" @make="signIn" @film="toVideo" />
            <div v-else-if="!account.me && !flight" class="space-y-4" data-share-guest>
                <p class="text-cream">{{ t('share.signIn') }}</p>
                <a href="/signin?mode=signup&for=share" class="btn-primary" data-share-signup @click.prevent="signIn">{{ t('share.makeAccount') }}</a>
            </div>

            <!-- A flight, before its link (Hillel's own design, 2026-12-24): its title and the name on it, what the link does, and the link to make, or the earlier one to update; and what friends will see. That's first on a phone, beside the form from there up. -->
            <div v-else-if="flight && ['choose', 'working', 'error'].includes(stage)" class="grid gap-4 md:grid-cols-[1.6fr_1fr] md:gap-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-8" data-flight-new>
                <FlightCard class="md:order-2" :seen="flight.seen" :title="shownName" :name="sharerName" :badge="badgeShown" :facts="factsLine" :choir="!!flight.choir" />
                <form v-if="stage === 'choose'" class="flex min-w-0 flex-col gap-3 md:gap-4" data-share @submit.prevent="share(before?.id)">
                    <div>
                        <div class="fly-names">
                            <div class="max-lg:contents"><label class="fly-asked" for="share-title">{{ t('kite.share.name') }}</label><input id="share-title" v-model="name" v-from-its-start="name" maxlength="60" class="fly-field" :placeholder="songTitle" autocomplete="off" translate="no" aria-describedby="share-names" /></div>
                            <div class="max-lg:contents"><label class="fly-asked" for="share-by">{{ t('kite.share.by') }}</label><input id="share-by" v-model="singer" v-from-its-start="singer" maxlength="80" class="fly-field" :placeholder="ownName" autocomplete="off" translate="no" aria-describedby="share-names" data-share-by /></div>
                        </div>
                        <p id="share-names" class="fly-small mt-2"><span :class="{ 'max-md:hidden': before }">{{ t('kite.share.names') }}</span><span v-if="before" class="md:hidden" data-share-anyone>{{ t('kite.share.namesShort') }}</span></p>
                    </div>
                    <Switch v-if="badgeOffered()" :on="account.me.showPlusBadge !== false" :label="t('badge.title')" :hint="t('kite.share.badgeHint')" class="pt-2" style="border-top: var(--fly-tear);" data-share-badge @change="setPlusBadge" />
                    <FlightTerms :class="{ 'if-room': before }" /><!-- beside an earlier link a phone has room for its first line only, said with the names -->
                    <p v-if="realVoice" class="text-sm text-cream" data-share-real-voice>{{ t('ownChoir.share.realVoice') }}</p>
                    <p v-if="before" style="text-wrap: pretty;" class="text-cream" data-shared-before><strong>{{ t('kite.share.before', { date: formatDate(before.createdAt) }) }}</strong> {{ t('kite.share.beforeWhat') }}</p>
                    <!-- Until it's known whether there's an earlier link, nothing to press that would change under the finger. Their video needs no link, and makes none; not here where this browser can't make one. -->
                    <div class="mt-auto flex gap-3 md:max-lg:flex-col" :class="{ 'max-sm:flex-col': !before }">
                        <button type="submit" class="fly-btn is-half min-w-0 sm:flex-[1.3]" :class="{ 'flex-1': before }" :disabled="!looked" :aria-busy="!looked" :data-share-update="before ? '' : null" :data-share-create="before ? null : ''">{{ before ? t('share.useThat') : t('share.createLink') }}</button>
                        <button v-if="before" type="button" class="fly-btn is-line is-half min-w-0 flex-1" data-share-create @click="share()">{{ t('kite.share.newLink') }}</button>
                        <button v-else-if="flight.film" type="button" class="fly-btn is-line min-w-0 sm:flex-1" data-share-just-video @click="toVideo">{{ t('kite.share.justVideo') }}</button>
                    </div>
                    <div v-if="before" class="-mx-1 -my-2 flex flex-wrap justify-between gap-x-5 lg:justify-start">
                        <button type="button" class="fly-link" data-share-see @click="see">{{ t('kite.share.seeLink') }}</button>
                        <button v-if="flight.film" type="button" class="fly-link" data-share-just-video @click="toVideo">{{ t('kite.share.justVideo') }}</button>
                    </div>
                </form>
                <FlightMaking v-else-if="stage === 'working'" :words="t('kite.share.making')" :at="stepAt" :of="stepCount" />
                <div v-else class="flex flex-col justify-center gap-4 py-4" data-share-failed>
                    <p class="text-[1.0625rem] text-cream" role="alert">{{ error }}</p>
                    <div class="flex flex-wrap gap-3"><button type="button" class="fly-btn" data-share-retry @click="share(trying)">{{ t('common.tryAgain') }}</button><button type="button" class="fly-btn is-line" @click="stage = 'choose'">{{ t('common.back') }}</button></div>
                </div>
            </div>

            <!-- A flight's link, made, at one side; its video at the other, or its video alone when that's all they came for. Once it's made here nobody can hear it but whoever it's sent to, so it needs no link. -->
            <div v-else-if="flight && (stage === 'video' || (stage === 'done' && harmony.status === 'ready'))" class="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-6 lg:gap-8" :class="stage === 'done' && flight.film ? 'md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_380px]' : ''" ref="sides" data-flight-sides>
                <div v-if="stage === 'done'" class="flex min-w-0 flex-col gap-3" data-share-done>
                    <FlightLink :url="harmony.pageUrl" :copied="copied" :along="singAlong === 'on'" :off="videoState === 'filming'" :sheet="bySheet" @send="nativeShare" @copy="copy(harmony.pageUrl)" @stop="stop" />
                    <p v-if="harmony.titleHeld" class="fly-small">{{ t('share.titleHeld') }}</p>
                    <!-- On a phone its own share sheet has every way to send it, so it's one button, with Copy under it; elsewhere the ways by name. -->
                    <!-- Friends singing along with it takes its singer's Plus (behind plus_teams): asked for here only, never on the way to a plain link. -->
                    <button v-if="singAlong === 'plus'" type="button" class="fly-btn is-line is-small self-start" data-sing-along="plus" @click="askAlong = true">{{ t('kite.share.singAlong') }}<span class="fly-plus is-by">{{ t('home.plus') }}</span></button>
                    <FlightSend v-if="!bySheet" class="mt-auto pt-2" :sms="smsLink" :mail="mailLink" :x="xLink" :bluesky="blueskyLink" :can-share="canShare" @more="nativeShare" />
                    <GiftSection v-if="gift" :kind="gift" :title="giftSong" :url="giftUrl" :line="giftLine" :look="look" :open="giftOpen" />
                    <ChoirGalleryRow v-if="galleryRequest" inline :request="galleryRequest" :song="songTitle" :consent-version="galleryConfig(account.config)?.consentVersion ?? null" :ai="aiOn()" :share="galleryShare" @changed="(item) => (galleryRequest.gallery = item)" />
                </div>
                <!-- One video: the flight, words and all. Nothing to choose (Hillel, 2026-12-23), and nothing here where this browser can't make it. A guest has it with no account: the file is theirs. -->
                <FlightFilm v-if="flight.film" class="self-start" :seen="flight.seen" :time="filmTime" :access="access" :busy="!!videoState" :alone="stage === 'video'" :short="shortTime" :percent="shortMade" :ready="!!shortVideo && access !== 'locked'" @make="makeFilm" @whole="makeFilm">
                    <template #ready><VideoMade paper state="ready" :free="access === 'free'" :seen="flight.seen" :video="shortVideo" :can-share="canShareFile" :file-name="fileName" @share="shareVideo(shortVideo)" @saved="given(shortVideo)" /></template>
                    <VideoMade ref="film" paper :seen="flight.seen" :state="videoState" :percent="filmed" :video="video" :can-share="canShareFile" :file-name="fileName" @stop="filming.stop()" @share="shareVideo()" @saved="given()" @leave="videoState = null" @retry="makeFilm" />
                </FlightFilm>
                <button v-if="stage === 'video'" type="button" class="fly-link justify-self-start" :disabled="videoState === 'filming'" data-share-back @click="stage = 'choose'">{{ account.me ? t('kite.share.backToLink') : t('common.back') }}</button>
            </div>

            <form v-else-if="stage === 'choose'" class="space-y-5" data-share @submit.prevent="share()">
                <!-- What they'll see: the title (edit it in place), the parts, the length -->
                <div class="flex items-center gap-4 rounded-tile bg-(--fill) p-4">
                    <span class="flex size-14 shrink-0 flex-col justify-center gap-1 rounded-xl bg-raised px-2.5" aria-hidden="true"><span v-for="(p, i) in shownParts" :key="i" class="block h-1 rounded-full" :style="{ background: p.color, width: (90 - i * 15) + '%' }"></span></span>
                    <div class="min-w-0 flex-1">
                        <label class="sr-only" for="share-title">{{ t('share.name') }}</label>
                        <input id="share-title" v-model="name" v-from-its-start maxlength="120" class="w-full rounded-lg border border-transparent bg-transparent px-1 -mx-1 text-lg font-bold text-cream outline-none placeholder:text-muted hover:border-line focus:border-accent" :placeholder="t('project.untitled')" translate="no" />
                        <p class="text-sm text-muted">{{ previewLine }}</p>
                    </div>
                    <span class="self-start text-xs text-muted">{{ t('share.preview') }}</span>
                </div>
                <fieldset v-if="parts.length > 1" class="space-y-3">
                    <legend class="mb-2 text-sm font-semibold text-muted">{{ t('share.what') }}</legend>
                    <div class="seg grid grid-cols-2 rounded-2xl" role="radiogroup" :aria-label="t('share.what')">
                        <button v-for="w in ['all', 'part']" :key="w" type="button" role="radio" :aria-checked="what === w ? 'true' : 'false'" class="seg-option" @click="what = w">{{ w === 'all' ? t('share.allParts', { count: parts.length }) : t('share.onePart') }}</button>
                    </div>
                    <div v-if="what === 'part'" class="flex flex-wrap gap-2" role="radiogroup" :aria-label="t('share.onePart')">
                        <button v-for="p in parts" :key="p.id" type="button" role="radio" :aria-checked="partId === p.id ? 'true' : 'false'" class="filter-chip gap-2" @click="partId = p.id"><span class="size-2.5 rounded-full ring-1 ring-current/30" :style="{ background: p.color }" aria-hidden="true"></span><span translate="no">{{ p.name }}</span></button>
                    </div>
                </fieldset>
                <Switch :on="polish" :label="t('polish.name')" :hint="t('share.polishedHint')" class="rounded-2xl border border-line py-2 pe-2 ps-4" @change="polish = $event" />
                <!-- Show my Plus badge (docs/plus-value-plan.md, feature 11): the account's own choice, as in Settings, saved at once. -->
                <Switch v-if="badgeOffered()" :on="account.me.showPlusBadge !== false" :label="t('badge.title')" :hint="t('badge.hint')" class="rounded-2xl border border-line py-2 pe-2 ps-4" data-share-badge @change="setPlusBadge" />
                <p data-ui="facts" class="flex gap-2.5 text-sm text-muted"><Icon name="info" :size="18" class="mt-0.5 shrink-0" />{{ t('share.anyone') }}</p>
                <p v-if="realVoice" class="text-sm text-cream" data-share-real-voice>{{ t('ownChoir.share.realVoice') }}</p>
                <div v-if="before" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-cream" data-shared-before>
                    <span>{{ t('share.sharedBefore', { when: timeAgo(before.createdAt) }) }}</span>
                    <button type="button" class="btn-secondary btn-sm" data-share-update @click="useBefore">{{ t('share.useThat') }}</button>
                </div>
                <div class="flex justify-end gap-3 border-t border-line pt-4">
                    <button type="button" class="btn-secondary" @click="$emit('close')">{{ t('common.cancel') }}</button>
                    <button type="submit" class="btn-primary">{{ t('share.createLink') }}</button>
                </div>
            </form>

            <div v-else-if="stage === 'working'" class="space-y-3" role="status">
                <p class="text-cream">{{ t(STEPS[step] ?? STEPS.saving) }}</p>
                <div class="h-1.5 overflow-hidden rounded-full bg-raised"><div class="h-full w-1/3 animate-pulse rounded-full bg-part-4"></div></div>
            </div>

            <div v-else-if="stage === 'error'" class="space-y-4">
                <Notice tone="bad">{{ error }}</Notice>
                <div class="flex justify-end gap-3"><button type="button" class="btn-secondary" @click="stage = 'choose'">{{ t('common.back') }}</button></div>
            </div>

            <div v-else-if="stage === 'done' && harmony.status !== 'ready'" class="space-y-4">
                <p class="text-cream" role="status">{{ t('share.stillProcessing') }}</p>
                <div class="flex justify-end"><button type="button" class="btn-primary" @click="$emit('close')">{{ t('common.done') }}</button></div>
            </div>

            <div v-else-if="stage === 'done'" class="space-y-5" data-share-done>
                <p class="font-semibold text-cream">{{ harmony.visibility === 'private' ? t('share.donePrivate') : t('share.done') }}</p>
                <template v-if="harmony.visibility === 'unlisted'">
                    <!-- The link is the result: big Copy, then the ways to send it -->
                    <div class="flex gap-2"><div class="relative min-w-0 flex-1"><input v-from-its-start="harmony.pageUrl" :value="harmony.pageUrl" readonly class="input pe-[46px]" :aria-label="t('share.link')" @focus="chosenFromItsStart" /><Icon name="lock" :size="18" class="input-icon end-4" /></div><button type="button" class="btn-primary" @click="copy(harmony.pageUrl)">{{ t('share.copy') }}</button></div>
                    <div class="flex flex-wrap gap-2">
                        <a :href="smsLink" class="btn-secondary btn-sm">{{ t('share.message') }}</a>
                        <a :href="mailLink" class="btn-secondary btn-sm">{{ t('share.email') }}</a>
                        <button v-if="canShare" type="button" class="btn-secondary btn-sm" @click="nativeShare">{{ t('share.more') }}</button>
                        <a :href="xLink" target="_blank" rel="noopener noreferrer" class="btn-secondary btn-sm">{{ t('share.postX') }}</a>
                        <a :href="blueskyLink" target="_blank" rel="noopener noreferrer" class="btn-secondary btn-sm">{{ t('share.postBluesky') }}</a>
                    </div>
                    <p v-if="harmony.titleHeld" class="text-sm text-muted">{{ t('share.titleHeld') }}</p>
                    <div class="space-y-2">
                        <!-- Featuring is for adults (the server refuses it otherwise: 403 adult_required). -->
                        <label v-if="account.me?.isAdult" class="check-row"><input type="checkbox" class="checkbox" :checked="!!harmony.mayFeature" aria-describedby="share-guides" @change="feature($event)" /><span>{{ t('share.feature') }}<span class="block text-xs text-muted">{{ t('share.featureHint') }}</span></span></label>
                        <p id="share-guides" class="flex gap-2 rounded-2xl bg-raised p-3 text-sm text-cream"><Icon name="info" :size="18" class="mt-0.5 shrink-0 text-accent" /><span>{{ t('share.guides') }} <a href="/legal/terms" target="_blank" rel="noopener" class="link">{{ t('share.guidesTerms') }}</a></span></p>
                    </div>
                    <!-- Send it to someone (behind gifts): a birthday song, a carol or a Hanukkah song, the name only on a card made here. -->
                    <GiftSection v-if="gift" :kind="gift" :title="giftSong" :url="giftUrl" :line="giftLine" :look="look" :open="giftOpen" />
                </template>
                <!-- An AI choir song's whole link: Add to the gallery, one switch, its consent in place. -->
                <ChoirGalleryRow v-if="galleryRequest" inline :request="galleryRequest" :song="songTitle" :consent-version="galleryConfig(account.config)?.consentVersion ?? null" :ai="aiOn()" :share="galleryShare" @changed="(item) => (galleryRequest.gallery = item)" />
                <section class="space-y-3 border-t border-line pt-4" aria-labelledby="video-heading">
                    <h3 id="video-heading" class="font-semibold text-cream">{{ t('share.video.title') }}</h3>
                    <p class="text-sm text-muted">{{ t('share.video.hint') }}</p>
                    <template v-if="!videoState">
                        <div class="flex flex-col items-center gap-5 sm:flex-row-reverse sm:items-start sm:justify-between">
                            <VideoPreview v-if="sharedParts" :tracks="sharedParts" :start="videoStart" :layout="layout" :look="look" :words="words && !!session.project?.template" :corner="layout === 'grid' && !hd && endCard" :title="harmony.title" />
                            <div class="w-full min-w-0 space-y-3 sm:flex-1">
                                <div class="seg" role="radiogroup" :aria-label="t('share.video.layout')" data-video-layout>
                                    <label v-for="l in ['strip', 'grid']" :key="l" class="seg-option gap-2"><input v-model="layout" type="radio" name="share-layout" :value="l" class="sr-only" />{{ l === 'grid' ? t('share.video.grid') : t('share.video.strip') }}</label>
                                </div>
                                <div class="seg" role="radiogroup" :aria-label="t('share.video.look')">
                                    <label v-for="l in ['dark', 'light']" :key="l" class="seg-option"><input v-model="look" type="radio" name="share-look" :value="l" class="sr-only" />{{ l === 'dark' ? t('share.video.dark') : t('share.video.light') }}</label>
                                </div>
                                <!-- The grid's size and its end card (Plus's HD and no card): picking one without Plus opens the sheet and changes nothing. -->
                                <template v-if="layout === 'grid'">
                                    <div class="seg" role="radiogroup" :aria-label="t('share.video.size')" data-video-size>
                                        <label v-for="big in [false, true]" :key="String(big)" class="seg-option gap-2"><input :checked="hd === big" type="radio" name="share-size" :value="big ? 'hd' : 'standard'" class="sr-only" @change="sizeChanged(big, $event)" />{{ big ? t('share.video.hd') : t('share.video.standard') }}<span v-if="big && !plus" class="chip-accent">{{ t('home.plus') }}</span></label>
                                    </div>
                                    <p class="text-sm text-muted" data-video-size-note>{{ sizeNote }}</p>
                                </template>
                                <label class="check-row"><input v-model="words" type="checkbox" class="checkbox" /> {{ t('share.video.words') }}</label>
                                <label v-if="layout === 'grid'" class="check-row" data-end-card><input :checked="endCard" type="checkbox" class="checkbox" @change="endCardChanged" /><span>{{ t('share.video.endCard') }}<span v-if="!plus" class="chip-accent ms-2">{{ t('home.plus') }}</span><span class="block text-xs text-muted">{{ t('share.video.endCardHint') }}</span></span></label>
                                <p v-if="harmony.visibility === 'private'" class="text-sm text-muted">{{ t('share.video.private') }}</p>
                                <button type="button" class="btn-secondary btn-sm" data-make-video @click="makeTheVideo">{{ t('share.video.make') }}</button>
                            </div>
                        </div>
                    </template>
                    <div v-else-if="videoState === 'working'" class="space-y-2" role="status">
                        <p class="text-sm text-cream">{{ t('share.video.working') }}</p>
                        <div class="h-1.5 overflow-hidden rounded-full bg-raised"><div class="h-full rounded-full bg-part-4 transition-[width]" :style="{ width: Math.round((video?.progress ?? 0) * 100) + '%' }"></div></div>
                    </div>
                    <Notice v-else-if="videoState === 'failed'" tone="bad">{{ t('share.video.failed') }}</Notice>
                    <VideoMade v-else ref="film" :state="videoState" :percent="filmed" :video="video" :can-share="canShare" :file-name="fileName" @stop="filming.stop()" @share="shareVideo()" @leave="videoState = null" @retry="makeFilm" />
                </section>
                <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <button v-if="harmony.visibility === 'unlisted'" type="button" class="btn-ghost btn-sm text-bad" @click="stop">{{ t('share.stop') }}</button>
                    <button type="button" class="btn-primary ms-auto" @click="$emit('close')">{{ t('common.done') }}</button>
                </div>
            </div>
        </Modal>`,
    computed: {
        plus: () => isPlus(),
        /** Whether this flight's video may be made: 'owned', 'free' (their first) or 'locked' (js/flight-given.js). */
        access() {
            return filmAccess(this.flight?.takeId);
        },
        /** Where Plus brings them back: this page. */
        here: () => location.pathname + location.search,
        /** This share's parts as they were sent, for the video's preview; null for a link made earlier. */
        sharedParts() {
            return this.harmony && lastShared?.harmonyId === this.harmony.id ? lastShared.tracks : null;
        },
        videoStart() {
            return sectionOf(this.harmony.durationSeconds).startSeconds;
        },
        /** What the grid's size gives, in a line. */
        sizeNote() {
            if (this.hd) return t('share.video.hdNote');
            return this.plus ? (this.endCard ? t('share.video.standardNote') : t('share.video.plainNote')) : t('share.video.freeNote');
        },
        /** Whether friends may sing along from a flight's link: 'on', or 'plus' when that takes its singer's Plus (the server holds it: harmonies.flight); null for any other share, or after a Not now. */
        singAlong() {
            if (!this.flight) return null;
            if (!teams.on || selfHosted() || isPlus()) return 'on';
            return this.alongLater ? null : 'plus';
        },
        /** How long a flight's video is, and takes: "48 seconds", "3:20 minutes". */
        filmTime() {
            const seconds = Math.round(this.flight?.filmSeconds ?? 0);
            return seconds < 90 ? t('kite.video.seconds', { seconds }) : t('kite.video.minutes', { time: formatTime(seconds) });
        },
        /** The short one's length in words, while it's offered: "15 seconds". */
        shortTime() {
            return this.flight?.film && this.flight.short ? t('kite.video.seconds', { seconds: Math.round(this.flight.short) }) : null;
        },
        shortMade: (vm) => Math.round((vm.quiet?.progress ?? 0) * 100),
        /** Whether it's to be made now, with nothing asked: theirs to have, not made yet, and nothing else on its way. */
        shortWanted: (vm) => !!vm.shortTime && vm.access !== 'locked' && !vm.shortVideo && !vm.videoState && !vm.quiet,
        /** How much of a flight's video is made, 0 to 100. */
        filmed() {
            return Math.round((this.filming?.progress ?? 0) * 100);
        },
        fileName() {
            return `${(this.titled || 'harmony').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'harmony'}.mp4`;
        },
        /** The sheet's title: a flight's says what's done here, and its song once there's a link. */
        heading() {
            if (this.flight && this.stage === 'video') return t('plus.sheet.videoFlight');
            if (this.flight?.called && this.stage !== 'done') return this.flight.called; // after a flight with a friend: as the button that opened it
            if (this.flight && !account.me) return t('kite.share.guest');
            if (this.flight && this.stage !== 'done') return t('kite.share.yours');
            return this.title ? t('share.titleOf', { title: this.title }) : t('share.title');
        },
        /** What it's called: the link's title once there is one, else as typed. */
        titled: (vm) => (vm.harmony ? vm.harmony.title : vm.name.trim()),
        canShare: () => typeof navigator.share === 'function',
        /** A flight's link goes by the phone's own share sheet (friends, any app they have). */
        bySheet: (vm) => !!vm.flight && vm.canShare && matchMedia('(pointer: coarse)').matches,
        /** The video's file, by the device's own sheet: an iPhone's only way into Photos, so a guest on a phone has it too. At a computer they download it. */
        canShareFile: (vm) => vm.canShare && (!!account.me || matchMedia('(pointer: coarse)').matches),
        /** The choir song this whole, unlisted link is of (ownChoir's), when it is one: the gallery takes that link. */
        galleryRequest() {
            const id = session.project?.choir?.requestId;
            if (!id || this.what === 'part' || this.harmony?.visibility !== 'unlisted') return null;
            return ownChoir.data?.requests?.find((r) => r.id === id) ?? null;
        },
        songTitle() {
            return session.project?.template ? songTitle(session.project.template) : this.title;
        },
        /** The song's gift kind, when it's one Send it to someone offers here. */
        gift: () => giftKind(session.project?.template?.id),
        giftSong: () => (session.project?.template ? songTitle(session.project.template) : ''),
        giftLine: () => firstLine(session.project?.template),
        /** The shared song's link, tagged as a gift (never the name). */
        giftUrl() {
            const url = new URL(this.harmony.pageUrl, location.origin);
            url.searchParams.set('ref', 'gift');
            return url.toString();
        },
        /** Which step of making the link it's at, from 0, of how many. */
        stepAt() {
            return Math.max(0, Object.keys(STEPS).indexOf(this.step));
        },
        stepCount: () => Object.keys(STEPS).length,
        /** A flight's title as its page will have it: as typed, or the song's own. */
        shownName() {
            return this.name.trim() || this.songTitle || t('project.untitled');
        },
        /** Their account's name as a page shows it: with a hidden profile, what the page says then (server/lang/en/sharing.php). */
        ownName: () => (account.me?.hideProfile || !account.me?.name ? t('kite.share.anonymous') : account.me.name),
        /** "Sung by", for this link alone: as typed, else an earlier link's, else their own name (nothing with a hidden profile, whose own name is never shown). */
        singer: {
            get() {
                return this.by ?? this.before?.sungBy ?? (account.me?.hideProfile ? '' : account.me?.name ?? '');
            },
            set(typed) {
                this.by = typed;
            },
        },
        /** Who it says sang it, as its page will: their own name typed there is the account's (Harmony::sungBy). */
        sharerName() {
            const typed = this.singer.trim();
            return typed && typed !== account.me?.name?.trim() ? typed : this.ownName;
        },
        /** Whether the Plus badge stands by it there. */
        badgeShown: () => badgeOffered() && account.me.showPlusBadge !== false,
        factsLine() {
            const { stars, rings, seconds } = this.flight;
            return t('kite.share.facts', { caught: stars, rings, length: formatTime(seconds) });
        },
        shownParts() {
            return this.what === 'part' ? this.parts.filter((p) => p.id === this.partId) : this.parts;
        },
        /** "Four-part harmony · 0:37 · polished". */
        previewLine() {
            const kind = this.what === 'part' ? this.parts.find((p) => p.id === this.partId)?.name ?? '' : t('share.kind', { count: this.parts.length });
            return [kind, formatTime(session.contentLength || 0), this.polish ? t('share.polishedTag') : null].filter(Boolean).join(' · ');
        },
        /** This song's last link, to use again (the rest live where every link is managed). */
        /** Their own singing in this mix (a choir song with their whole-song take as the lead): said once, on the sheet. */
        realVoice() {
            return !!session.project?.choir?.lead;
        },
        before() {
            return this.earlier.filter((h) => h.visibility === 'unlisted' && h.pageUrl && h.status === 'ready').sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] ?? null;
        },
        smsLink() {
            return `sms:?&body=${encodeURIComponent(this.postWords)}`;
        },
        mailLink() {
            return `mailto:?subject=${encodeURIComponent(this.harmony?.title || t('project.untitled'))}&body=${encodeURIComponent(this.postWords)}`;
        },
        postLine() {
            const title = this.harmony?.title || t('project.untitled');
            return this.flight ? t('kite.share.post', { title }) : t('share.postText', { title });
        },
        postWords() {
            return `${this.postLine} ${this.harmony?.pageUrl ?? ''}`;
        },
        xLink() {
            return xIntent(this.postWords);
        },
        blueskyLink() {
            return blueskyIntent(this.postWords);
        },
    },
    beforeUnmount() {
        clearTimeout(this.copiedFor);
        this.filming?.stop();
        this.quiet?.stop();
        this.letVideoGo();
        const { url } = this.shortVideo ?? {};
        if (url) setTimeout(() => URL.revokeObjectURL(url), 2000); // its player goes first, with the sheet
    },
    watch: {
        shortWanted: {
            immediate: true,
            handler(now) {
                if (now) this.makeShort();
            },
        },
    },
    async created() {
        if (!account.me) return;
        // A choir song's: its gallery row needs the song as ownChoir has it (loaded already when Share came from its page).
        if (session.project?.choir?.requestId && !ownChoir.data) loadOwnChoir().catch((error) => console.warn('The choir songs did not load', error));
        const links = sharedFrom(session.project.id).catch(() => []);
        // A flight's window waits a moment for it, as an earlier link changes its buttons; one that comes later than that is left for the next opening.
        const known = this.flight ? await Promise.race([links, new Promise((resolve) => setTimeout(resolve, 2500, []))]) : await links;
        this.earlier = known;
        // Its link's own title to begin with, unless they've begun on one: updating it never drops the name it had.
        if (this.flight && this.before?.title && this.name === this.title) this.name = this.before.title;
        this.looked = true;
    },
    methods: {
        chosenFromItsStart,
        /** The way back to this flight once Plus is on, Share open: named, as the address may no longer say which flight it is; `reason` is what it was for, counted there. */
        backWith(reason) {
            return `${this.flight.back}&share=1&plus=${reason}`;
        },
        /** Only the video: its own panel, as beside a link, and no link made. */
        toVideo() {
            this.stage = 'video';
            // What there is to press: the short one's own button once it's there, else the panel it's being made in, for a screen reader.
            this.$nextTick(() => ['[data-save-video]', '[data-short-video] :is(button, a)', '[data-short-video]'].map((what) => this.$refs.sides?.querySelector(what)).find(Boolean)?.focus());
        },
        /** An earlier link as it is: to send again, or to stop. */
        see() {
            this.harmony = this.before;
            this.stage = 'done';
            this.$nextTick(() => this.focusLink());
        },
        /** The first thing to do with a link: send it by the phone's sheet, else copy it. */
        focusLink() {
            this.$refs.sides?.querySelector('[data-share-sheet], [data-share-copy]')?.focus();
        },
        notAlong() {
            this.askAlong = false;
            this.alongLater = true;
            local.set(ALONG_LATER, String(Date.now()));
        },
        /**
         * A new link, or `replaces` (an earlier link's id, from Update that link) sent again with the mix as it is now.
         * Only an id replaces: the form's submit event never does (2026-11-27: it did, and a first link failed on a
         * null earlier one).
         */
        async share(replaces = null) {
            const earlier = typeof replaces === 'string' && this.before?.id === replaces ? this.before : null;
            this.stage = 'working';
            this.error = null;
            this.step = null;
            this.trying = earlier?.id ?? null;
            try {
                if (!this.flight) prefs.polish = this.polish;
                // A flight is one part's take: only that part's singers are in it, whatever else the song has.
                const partId = this.flight || this.what === 'part' ? this.partId : null;
                this.harmony = await shareProject({ title: this.flight ? this.shownName : earlier ? earlier.title : this.name, visibility: 'unlisted', partId, room: this.polish ? prefs.room ?? 'small' : null, replaces: earlier?.id ?? null, flight: this.flight, sungBy: this.singer.trim() }, (step) => (this.step = step));
                if (this.flight && !earlier) count('flight_link');
                this.$emit('linked', true, this.harmony.id);
                this.stage = 'done';
                if (this.flight) this.$nextTick(() => this.focusLink()); // the button pressed is gone
                // At once while the tap on Create link still counts: a browser opens its sheet only from a tap, and forgets one in a few seconds. Later than that it's their next tap.
                if (this.bySheet && this.harmony.status === 'ready' && navigator.userActivation?.isActive) this.nativeShare()
            } catch (error) {
                const code = error?.code;
                if (code === 'offline') {
                    console.warn('Sharing waits for a connection');
                    this.error = t('common.offline');
                    this.stage = 'error';
                    return;
                }
                console.error('Sharing failed', error);
                // A 422 is about a name only when a name is what it names.
                const nameRefused = code === 'validation_failed' && !!(error?.errors?.title ?? error?.errors?.sungBy);
                this.error = code === 'rate_limited' ? limitWords(error) : code === 'validation_failed' && !nameRefused ? t('share.refused.generic') : REFUSED[code] ? t(REFUSED[code]) : t('share.refused.generic');
                this.stage = 'error';
            }
        },
        /** The badge beside their name, on every song they share: put back, and said, if it wasn't saved. */
        async setPlusBadge(on) {
            try {
                await setBadge(on);
            } catch (error) {
                console.warn('The Plus badge was not saved', error);
                toast(error?.code === 'offline' ? t('common.offline') : t('settings.failed'), { tone: 'error' });
            }
        },
        /** The gallery's item: the link just made. */
        galleryShare() {
            return Promise.resolve(this.harmony.id);
        },
        async copy(url) {
            try {
                await navigator.clipboard.writeText(url);
                if (!this.flight) return toast(t('share.copied'));
                this.copied = true; // its own button says so, for a moment
                clearTimeout(this.copiedFor);
                this.copiedFor = setTimeout(() => (this.copied = false), 4000);
            } catch {
                toast(t('share.copyFailed'));
            }
        },
        nativeShare() {
            navigator.share({ title: this.harmony.title || t('project.untitled'), text: this.postLine, url: this.harmony.pageUrl }).catch((error) => console.info('Not shared', error?.name));
        },
        /** The grid's size: HD without Plus opens the sheet, and Standard stays picked. */
        sizeChanged(hd, event) {
            if (!hd || this.plus) {
                this.hd = hd;
                return;
            }
            event.target.checked = false;
            this.videoPlus = 'video_hd';
        },
        /** End on our card: with Plus it may go; without, it stays on and the sheet opens. */
        endCardChanged(event) {
            if (event.target.checked || this.plus) {
                this.endCard = event.target.checked;
                return;
            }
            event.target.checked = true;
            this.videoPlus = 'video_mark';
        },
        /** The video is theirs now, saved or shared: a flight's may have been the free one. */
        given(video = this.video) {
            if (video === this.shortVideo && video && !this.flight.made.given) {
                this.flight.made.given = true; // it made itself: counted once it's wanted
                count('flight_video');
            }
            if (this.flight) return filmGiven(this.flight.takeId);
        },
        /** A flight's video: the first one free, then Plus's, and made here; nothing awaited before it, as its sound begins in the tap. */
        async makeFilm() {
            if (this.access === 'locked') {
                this.videoPlus = 'video_flight';
                return;
            }
            this.quiet?.stop(); // the short one gives way, and is made again after
            const film = this.flight.film({ words: true, title: this.titled || t('project.untitled'), onProgress: (progress) => this.filming && (this.filming.progress = progress) });
            this.filming = { progress: 0, stop: film.stop };
            this.videoState = 'filming';
            film.seen.then(() => this.$refs.film?.show(film.canvas));
            try {
                const blob = markRaw(await film.done);
                this.letVideoGo();
                this.video = { url: URL.createObjectURL(blob), blob };
                this.videoState = 'ready';
                count('flight_video');
            } catch (error) {
                if (error?.name !== 'AbortError') console.error('The flight\'s video was not made', error);
                this.videoState = error?.name === 'AbortError' ? null : 'failed';
            } finally {
                this.filming = null;
            }
        },
        /** The short one, quietly while they do something else: nothing waits for it. Where it can't be made well it isn't offered, and the whole one is as it always was. */
        async makeShort() {
            const film = this.flight.film({ words: true, title: this.title || t('project.untitled'), short: true, onProgress: (progress) => this.quiet && (this.quiet.progress = progress) });
            this.quiet = { progress: 0, stop: film.stop };
            try {
                const blob = markRaw(await film.done);
                this.flight.made.blob = blob;
                this.shortVideo = { url: URL.createObjectURL(blob), blob };
            } catch (error) {
                if (error?.name === 'AbortError') return;
                console.info('The short video is not offered', error?.message ?? error);
                this.flight.short = null;
            } finally {
                this.quiet = null;
            }
        },
        letVideoGo() {
            if (this.video?.blob) URL.revokeObjectURL(this.video.url);
        },
        async makeTheVideo() {
            this.videoState = 'working';
            this.video = null;
            try {
                const grid = this.layout === 'grid' ? { layout: 'grid', quality: this.hd ? 'hd' : 'standard', mark: this.endCard } : {};
                this.video = await makeVideo(this.harmony, { ...sectionOf(this.harmony.durationSeconds), look: this.look, words: this.words, ...grid }, { makeUnlisted: true, onProgress: (v) => (this.video = v) });
                if (this.harmony.visibility === 'private') this.harmony = { ...this.harmony, visibility: 'unlisted' };
                this.videoState = 'ready';
            } catch (error) {
                // Plus ended since the sheet opened: back to the free choices, and the Plus sheet says why.
                if (error instanceof ApiError && error.code === 'plus_required' && VIDEO_PLUS[error.body?.reason]) {
                    this.hd = false;
                    this.endCard = true;
                    this.videoState = null;
                    this.videoPlus = error.body.reason;
                    return;
                }
                console.error('The video was not made', error);
                this.videoState = error instanceof ApiError && error.code === 'rate_limited' ? null : 'failed';
                if (error instanceof ApiError && error.code === 'rate_limited') toast(limitWords(error));
            }
        },
        async shareVideo(video = this.video) {
            try {
                const blob = video.blob ?? (await (await fetch(video.url)).blob());
                const files = [new File([blob], this.fileName, { type: 'video/mp4' })];
                const link = this.flight && this.harmony?.pageUrl ? { text: this.postWords } : null; // beside a link they've made, it goes with it
                if (link && navigator.canShare?.({ files, ...link })) await navigator.share({ files, title: this.titled, ...link });
                else if (navigator.canShare?.({ files })) await navigator.share({ files, title: this.titled });
                else window.open(video.url, '_blank', 'noopener');
                this.given(video);
            } catch (error) {
                if (error?.name === 'AbortError') return; // they closed the share menu
                window.open(video.url, '_blank', 'noopener');
                this.given(video);
            }
        },
        /** The singer's yes (or no) to Stackapella featuring it on our own X and Bluesky. */
        async feature(event) {
            const yes = event.target.checked;
            try {
                this.harmony = (await api.harmonies.update(this.harmony.id, { mayFeature: yes })).data;
            } catch (error) {
                event.target.checked = !yes; // as it still is on the account
                toast(error?.code === 'singers_must_agree' ? t('share.refused.singersMustAgree') : t('share.refused.generic'));
            }
        },
        signIn() {
            const back = this.flight?.back;
            if (back) history.replaceState(history.state, '', back); // Not now, or Back, is the same flight at its end card
            navigate(`/signin?mode=signup&for=share&next=${encodeURIComponent(back ? `${back}&share=1` : location.pathname)}`);
        },
        /** Update that link: the same link and page, now with the mix as it sounds here (never the old one as it was). */
        useBefore() {
            if (this.before) this.share(this.before.id);
        },
        /** Stop sharing: asked once, then the link stops working for everyone. */
        async stop() {
            const title = this.harmony.title || t('project.untitled');
            const sure = await confirmAction({ title: t('share.stopTitle', { title }), body: t('share.deleteBody'), action: t('share.stop'), cancel: t('confirm.keep') });
            if (!sure) return;
            try {
                await api.harmonies.delete(this.harmony.id);
                this.earlier = this.earlier.filter((h) => h.id !== this.harmony.id);
                toast(t('share.stopped'));
                this.$emit('linked', false);
                this.$emit('close');
            } catch {
                toast(t('share.refused.generic'));
            }
        },
    },
};
