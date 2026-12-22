// Sing (docs/singing-ux-plan.md): a template project sung part by part (the coach and the phrase
// path) or as the whole song (the Stage with words or the staff, or the Notes lane), over the same
// session as the studio (js/stores/session.js), which stays the mixer and editor. At /p/<id>/sing.

import { leftSong } from '../unit-song.js';
import { VoiceCareLine } from '../components/voice-care.js';
import { TimingLine } from '../components/timing-line.js';
import { game } from '../skin.js';
import { defineAsyncComponent, markRaw, toRefs } from 'vue';
import { audio, chooseRoute, closeMic, engine, latencyNow, openMic } from '../audio.js';
import { follow, hintStep, voiceFollower } from '../livevoice.js';
import { formatDate, formatList, formatNumber, t, tk } from '../i18n.js';
import { screenLoading } from '../components/screen-loading.js';
import { BACKING, DRONE, GUIDE_LEVELS, guideId, hasTake } from '../practice.js';
import { RecordSetup } from '../record-setup.js';
import { goBack, navigate } from '../router.js';
import { clefFor, currentPhrase, direction, HEART_PASSES, heartDone, nextStep, nowText, partSaying, practised, progressOf, staffLayout, stepDone, timelineAt, toStep } from '../sing.js';
import { scoreTake } from '../scoring.js';
import { trackFrame, trackInWorker, VOICED_CLARITY } from '../pitchtrack.js';
import * as sessionStore from '../stores/session.js';
import { account, loadAuthConfig } from '../stores/account.js';
import { claimInvitation, countVoice, later, needsVoice, saidLater, usableTake, voiceAskOpen } from '../be-the-voice.js';
import { aiCredit, aiCtaOpen } from '../ai-voices.js';
import { choirAskedFrom, choirKey } from '../flight-choir.js';
import { checkKey, choirRefusal, CLIP_TEMPLATE, clipPick, clipSecondsFor, clipSongs, clipTemplate, joinFor, keepJoinClip, loadClipTitles, loadOwnChoir, ownChoir, ownChoirOn, partMinutes, sendClip, takeChecks, tunePart } from '../own-choir.js';
import { isChoirTake, keptTake } from '../choir-take-state.js';
import { stepShown } from '../choir-steps.js';
import { choirColor } from '../components/choir-head.js';
import { ChoirReview } from '../components/sing/choir-review.js';
import { CHOIR_FIX } from '../own-choir-state.js';
import { youChoirOn } from '../you-choir-on.js';
import { rememberHeadphones } from '../components/first-note.js';
import { session as tabStorage } from '../storage.js';
import { aiPartsOf } from '../stores/catalogue.js';
import { sendVoiceTake } from '../voice-take.js';
import { signUpFor } from '../components/account-wall.js';
import { askDue, askNotNow, askSeen } from '../asks.js';
import { askNot, askShown, askYes, first } from '../funnel.js';
import { count, tried } from '../usage.js';
import { badgeHold } from '../game/badge-news.js';
import { local } from '../storage.js';
import { micRefused, refuseMic, wordsMicOn } from '../words-mic.js';
import { songSung } from '../left-off.js';
import { nextPhrase } from '../home-today.js';
import { H1 } from '../harmony-line.js';
import { partsCountKind } from '../next-part.js';
import { countInText } from '../components/count-in.js';
import { session } from '../stores/session.js';
import { songTitle } from '../song-titles.js';
import { loadTemplate, partsFor, sectionName, slotName, templatePartName } from '../templates.js';
import { newSinger, shownTitle } from '../stores/projects.js';
import { beatsPerBar, formatTime, keyLabel } from '../theme.js';
import { midiName, octaveFit, suggestPart, suggestTranspose } from '../dsp.js';
import { realKeyFit } from '../real-key.js';
import { HeadphonesDialog, PlayedDialog, RangeDialog, TimingDialog } from '../components/dialogs.js';
import { Icon } from '../components/icon.js';
import { Lane, NowCard } from '../components/sing/lane.js';
import { toast } from '../components/ui.js';
import { api } from '../api.js';
import { joinSyllables } from '../components/practice.js';
import { Chooser } from '../components/sing/chooser.js';
import { Stage, placeChords } from '../components/sing/stage.js';
import { ChordStrip, playedChord } from '../components/sing/chord-strip.js';
import { RecordingStage } from '../components/sing/recording.js';
import { ChoirReady, ChoirRecording } from '../components/sing/choir-take.js';
import { Coach, HeartDone, PhraseStage, StepDone } from '../components/sing/coach.js';
import { JustRecorded } from '../components/sing/recorded.js';
import { IdeaVoice } from '../components/idea-voice.js';
import { LineBar, ModeBar, SingHeader, Transport, TurnBand } from '../components/sing/frame.js';
import { PopupSlot } from '../game/hud.js';
import { effect } from '../game/effects.js';
import { comboMilestone, heldToEnd, popupQueue } from '../game/popups.js';
import { crtOnce } from '../game/crt.js';
import { ghost, ghostModule, lazyComponent, stampDaily } from '../game/modules.js';
import { countSung } from '../daily-pick.js';
import { DailyShare } from '../components/daily-share.js';
import { SCORING_VERSION } from '../scoring.js';
import { run } from '../game/motion.js';
import { PartSheet, SettingsSheet } from '../components/sing/sheets.js';
import { chordName, noteLabel } from '../notes.js';
import { chordAt, ringReading } from '../tuning.js';
import { RING } from '../ring.js';
import { RingMeter } from '../components/sing/ring-meter.js';
import { prefs } from '../stores/prefs.js';
import { easyKey as easiestKey, leftHanded, PLAY_INTENT, playerChords, playing, suggestCapo } from '../play-along.js';
import { parseKey } from '../notes.js';
import { barLines, meterAt } from '../theory.js';
import { voiceNote, VoiceNote } from '../components/voice-note.js';
import { ResingSheet, ResungCard } from '../components/sing/resing.js';
import { WhatsNext } from '../components/whatsnext.js';
import { LockedBanner } from '../components/cloud.js';
import { ShareSheet } from '../components/share.js';
import { lockReason } from '../stores/plan.js';
import { paint } from '../colors.js';
import { appearance } from '../stores/appearance.js';
import { phraseBests, phraseReview, scoreSummary, sinceLast } from '../report.js';
import { keepTomorrow, pickPhrases, tomorrowLine } from '../two-phrases.js';
import { dayAfter, dayNow, daysLeft, livePlans, readyVerdict } from '../rehearsal-plan.js';
import { arrivalPart, arrivalSong } from '../already-sing.js';
import { arrivedSong } from '../arrived-song.js';
import { SongEmail } from '../components/song-email.js';
import { yourSongOn } from '../your-song-on.js';
import { localDate } from '../rehearsal.js';
import { bleedCheck } from '../quality.js';
import * as db from '../db.js';
import { SONG_USED_SECONDS, counted as countDone, findLesson, learning, loadLearning, loadPlusCourses, pickRange, remember } from '../stores/learning.js';
import { TrimSheet } from '../components/trim.js';
import { heardSpan } from '../trim.js';
import { partWords } from '../part-words.js';
// The part's board after a take: game mode's only, loaded with game mode.
const TakeBest = lazyComponent('boards', 'TakeBest');

const LADDER_CLEAN = 0.8; // Build up to speed: a round is clean with this share of its notes lit
const PHASE = {
    listening: tk('sing.phase.listening'),
    getReady: tk('sing.phase.getReady'),
    turn: tk('sing.phase.turn'),
    paused: tk('sing.phase.ready'),
    pausedMid: tk('sing.phase.paused'), // stopped part of the way through
};

const HEAR_RECORDING = { headphones: tk('sing.hear.recording'), softer: tk('sing.hear.recordingSofter') };
const CLARITY_HOLD = 0.15; // how far under the voiced clarity a showing voice may dip and stay
const TEMPO_STEPS = [0.7, 0.85, 1]; // Tempo's - and + (98.png), as Session settings' speeds
const KEY_STEPS = 7; // Lower and Higher reach this many semitones from the song's own key
const KEY_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']; // Easy key's name
const PA_SONG = 'stackapella.paSong'; // Play along's pa_song: { day, songs } played along today, nothing else
const FIT_SPAN = 7; // a range narrower than a fifth (one note found, say) doesn't choose a key

/** What's said when a song opens on the part that suits your range: in your octave, or an octave off. */
const FIT_WORDS = { real: tk('sing.realKey'), fits: tk('sing.fitsYourRange'), lower: tk('sing.fitsYourRangeLower'), higher: tk('sing.fitsYourRangeHigher'), closest: tk('sing.closestPart') };

const H1_DONE = 'stackapella.h1Done'; // the first harmony line's take, counted once a device

export const SingView = {
    mixins: [RecordSetup],
    components: { SingShell: screenLoading(), ShareVoice: defineAsyncComponent(() => import('../components/share-voice.js').then((m) => m.ShareVoice)), DailyShare, RingMeter, SongEmail, VoiceCareLine, TimingLine, PopupSlot, TakeBest, IdeaVoice, PhraseStage, Chooser, Stage, ChordStrip, ChoirReady, ChoirRecording, ChoirReview, RecordingStage, Lane, NowCard, Coach, StepDone, HeartDone, JustRecorded, LineBar, ModeBar, SingHeader, Transport, TurnBand, PartSheet, SettingsSheet, HeadphonesDialog, PlayedDialog, TimingDialog, RangeDialog, Icon, VoiceNote, ResingSheet, ResungCard, TrimSheet, WhatsNext, LockedBanner, ShareSheet },
    props: { id: { type: String, required: true } },
    setup: () => ({ ...toRefs(session), audio, formatTime, shownTitle, prefs, game, effect, aiCtaOpen }),
    // playedNow: this take is played and sung (Play along's Playing while you sing?).
    data: () => ({ takeNote: '', playedNow: false, arrivalSung: null, cameCountedFor: null, heartRun: null, heartCard: null, h1: false, h1Heard: false, nextIntro: null, readyCountedFor: null, clipReady: false, tasteAsked: false, crt: false, ghostTake: null, pendingGhost: null, hud: popupQueue(), viewPicked: false, readied: null, combo: 0, hintState: { hint: null }, voice: voiceFollower(), dialog: null, choosing: false, recorded: null, said: '', suggested: null, celebrated: null, lining: false, lined: null, resingPlanned: null, resung: null, takeNumbers: {}, fitSuggestion: null, ring: null, ringChord: '', lessonStep: null, lessonOpening: false, voiceAt: 0, voicePartId: null, choirSending: false, choirError: '', choirChecks: null, choirFor: null,  }),
    template: `
        <div class="flex h-dvh flex-col bg-ink" :data-paused="paused ? '' : null">
            <p class="sr-only" aria-live="polite">{{ said }}</p>
            <div v-if="missing" class="m-auto text-center">
                <p class="text-cream">{{ t('studio.missing') }}</p>
                <button type="button" class="btn-primary mt-4" @click="navigate('/')">{{ t('common.backToProjects') }}</button>
            </div>
            <!-- Opening: the screen's frame at once (Back, a skeleton, a spinner, the slow line after a few seconds), never a bare line. -->
            <SingShell v-else-if="!project" />
            <div v-else-if="!isTemplate" class="m-auto max-w-sm px-4 text-center">
                <p class="text-cream">{{ t('sing.notTemplate') }}</p>
                <button type="button" class="btn-primary mt-4" @click="navigate('/')">{{ t('common.backToProjects') }}</button>
            </div>
            <!-- A lesson's song (Hillel agreed, 2026-11-11): no chooser and no part picker, the step's part and way set while its lesson is read. -->
            <SingShell v-else-if="lessonOpening" />
            <!-- Hear yourself as a choir's take (Hillel's bug, 2026-11-23): the opening frame until its way and part are set,
                 so its first screen is the take, never a flash of the chooser. -->
            <SingShell v-else-if="clipTake && !clipReady" />
            <Chooser v-else-if="choosing || !way || !focusPart" :parts="partChoices" :transpose="project.transpose || 0" :way="choosing ? null : way" :suggested="suggested"
                :title="shownTitle(project)" :focus="focusPart ? { slot: focusPart, name: partName, range: templatePart(focusPart)?.range ?? null } : null" :bpm="project.bpm" :phrases="phraseRows.length" :length="lengthSeconds" :auto="!choosing" :no-voice="noVoiceSlots" :ai-voice="aiVoiceSlots"
                :rehearsable="isTemplate && !project.course && !project.choir && !project.beta && !project.shared" @rehearse="rehearse"
                @choose="choose" @range="dialog = 'range'" @back="leave" @studio="openStudio" />
            <!-- The AI choir's take (Hillel, 2026-12-08): a screen that does one thing, before it and while it records. -->
            <ChoirRecording v-else-if="recording && clipTake" :song="choirSong" :count-in="countIn" :count-beats="countInBeats || choirCount" :position="position" :length="lengthSeconds" :busy="busy"
                :line="hasWords ? currentLine : null" :next="hasWords ? nextLine : null" :line-of="choirLineOf" :tip="choirTip" :lane="choirLane" :hint="hintState.hint" :cents="stageTuning?.cents ?? null" @stop="recordOrStop" @again="startOver" @cancel="choirCancel" />
            <ChoirReady v-else-if="clipTake && !recording && !recorded && !resung" :song="choirSong" :lines="choirLines" :line-now="playing ? focusLines.indexOf(currentLine) : -1" :seconds="lengthSeconds" :position="position" :count="choirCount"
                :tune="!project.choir.noHeadphones && hearing.recordGuide" :owner="choirOwner" :problem="takeNote || choirTip" :hearing="playing" :busy="busy" :loading="starting"
                @back="leave" @record="recordPart" @hear="choirHear" @tune="choirTune" />
            <ChoirReview v-else-if="choirTake && !resung" :take="choirTake" :song="choirSong" :playing="playing" :position="position" @back="leave" @hear="choirListen" @seek="choirSeek" @again="recordPart" @make="makeChoir($event)" @force="makeChoir($event, { force: true })" />
            <!-- Recording strips everything else away (113.png): the lane, the words, Stop -->
            <RecordingStage v-else-if="recording" :title="shownTitle(project)" :named="!!project.title?.trim()" :part-name="clipTake ? '' : partName" :big-count="60 / (project.bpm || 90)" :color="paint(focusPart.color)" :take="takeNumbers[rerecordId] ?? 1" :hearing="hearLine"
                :count-in="countIn" :tip="choirTip" :position="position" :length="lengthSeconds" :busy="busy" :on-pitch="clipTake ? null : onPitch" :line="hasWords ? currentLine : null" :next="hasWords ? nextLine : null" :line-chords="playAlong && playedNow ? chordPlaces?.get(currentLine) ?? null : null" @stop="recordOrStop" @again="startOver">
                <template v-if="playAlong && playedNow" #play><ChordStrip :play="playAlong" :beat="playBeat" :playing="true" :meter="playMeter" :key-of="playKey" :part-color="paint(focusPart.color)" :line-start="playLine?.startBeat ?? 0" :line-end="playLine?.endBeat ?? 0" /></template>
                <template #hearing><span class="relative block"><button type="button" class="relative grid size-11 shrink-0 place-items-center rounded-full glass-bubble text-cream" :aria-label="t('sing.settings.open')" data-settings-open @click="dialog = 'settings'"><Icon name="sliders" :size="20" /><span v-if="hearingChanged" class="absolute end-0 top-0 size-3 rounded-full bg-accent ring-2 ring-ink" data-hearing-changed aria-hidden="true"></span></button>
                    <!-- Game mode's bonus pop-ups (docs/game-elements-plan.md): under the header's end, never on the lane -->
                    <PopupSlot v-if="effect('popups')" class="ge-slot--float" :queue="hud" /></span></template>
                <Lane flat :bar-lines="laneBars" :notes="notes" :words="hasWords ? [] : laneWords" :transpose="project.transpose || 0" :beat-seconds="beatSeconds" :position="position" :color="paint(focusPart.color)" state="recording" :note-name="laneName"
                    :keyboard="prefs.keyboard" :voice="voice.points" :lit="voice.lit" :hits="voice.hits" :trail="onFire ? 'var(--ge-fire)' : null" :ghost="ghostLine" :hint="hintState.hint" :hint-text="hintChip" :data-voice="voice.points.length" :data-lit="voice.lit.size" />
            </RecordingStage>
            <template v-else>
                <!-- Your turn is a band in your colour; otherwise the song, and your part with what's happening -->
                <TurnBand v-if="bandShown" :color="paint(focusPart.color)" :others="otherNames" :marked="hearingChanged" @settings="dialog = 'settings'" />
                <SingHeader v-else :banner-quiet="recording || countIn !== null || playing" :title="shownTitle(project)" :named="!!project.title?.trim()" :info="songInfo" :part-name="partName" :color="paint(focusPart.color)" :chip="chip"
                    :recording="recording" :recorded-seconds="recordedSeconds" :count-in="countIn" :about="about" :badge="settingsBadge"
                    @back="leave" @part="dialog = 'part'" @settings="dialog = 'settings'" :marked="hearingChanged" :view="recorded && clipTake ? '' : view" @view="setView" :any-part="clipTake" :no-settings="clipTake" />
                <LockedBanner v-if="locked" :reason="locked" :owner="project?.shared?.owner?.name ?? ''" class="mx-4 mt-2 md:mx-6" />
                <PrivatePlus v-if="plusSheet" :kind="project?.shared ? 'other' : 'own'" :name="project?.shared?.owner?.name ?? ''" @close="plusSheet = false" />
                <PartLimitPlus v-if="partSheet" :used="partSheet.used" :limit="partSheet.limit" @close="partSheet = null" />
                <!-- A lesson's step done here (sung long enough, or recorded): the way back, where its Finish now waits. Secondary: the coach keeps the one primary. -->
                <div v-if="lessonDone && !recording" class="mx-4 mt-2 flex justify-end md:mx-6" data-lesson-back>
                    <button type="button" class="btn-secondary btn-sm max-sm:w-full" @click="backToLesson"><Icon name="back" :size="16" /> {{ t('sing.lessonBack') }}</button>
                </div>
                <ModeBar v-if="!clipTake && !recording && !bandShown && !recorded && !resung && (way === 'whole' || coach.step === 'record')" :class="coaching && !playing ? 'hidden md:flex' : ''" :mode="practice.mode" @mode="setMode" />
                <VoiceNote v-if="!recording" @use-range="useRange" />
                <!-- Your first harmony line (first week, change 5; ?h1=1): what it is, and Hear it first (the tune and the alto's
                     line, nothing else), before Coach's own steps. One quiet line, gone once heard or recorded. -->
                <div v-if="h1 && !recording && !recorded && !h1Heard" class="mx-4 mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line p-3 md:mx-6" data-h1-intro>
                    <p class="min-w-0 flex-1 text-sm text-cream">{{ h1TuneKept ? t('course.h1.intro') : t('course.h1.introGuide') }}</p>
                    <button type="button" class="btn-secondary btn-sm" :disabled="playing" data-h1-hear @click="hearItFirst()">{{ t('course.h1.hear') }}</button>
                </div>
                <!-- The next part of your song (js/next-part.js, ?next=1; behind next_part): the same line for any song, the part
                     Home named over the parts you've sung, and Hear it first plays those and its guide, the first phrase. -->
                <div v-else-if="nextIntro && !recording && !recorded && !h1Heard" class="mx-4 mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line p-3 md:mx-6" data-next-intro>
                    <p class="min-w-0 flex-1 text-sm text-cream">{{ t('nextPart.intro', { part: nextIntro.name, count: nextIntro.sung }) }}</p>
                    <button type="button" class="btn-secondary btn-sm" :disabled="playing" data-next-hear @click="hearItFirst(nextIntro.keep, 0)">{{ t('course.h1.hear') }}</button>
                </div>

                <!-- From a part page's Sing it (ref=part-sung): what this screen is for, once, until the first take. -->
                <p v-if="arrivalSung && !h1 && !nextIntro && !recording && !recorded" class="mx-4 mt-2 text-sm text-cream md:mx-6" data-arrival-sung>{{ t('sing.arrival.sung', { part: arrivalSung.name }) }}</p>

                <div class="flex min-h-0 flex-1 flex-col md:flex-row">
                    <Coach v-if="way === 'parts' && !recording" :starting="starting" class="min-h-0 flex-1 md:w-96 md:flex-none md:shrink-0 md:border-e md:border-line" :class="overlay ? 'hidden md:flex' : ''" :part-name="partName" :color="paint(focusPart.color)" :step="coach.step"
                        :phrases="phraseRows" :counts="coach.phrases" :here="here" :playing="playing"
                        :music-key="keyMovable ? project.key || project.template.key : null" :can-lower="keyLowerable" :can-higher="keyRaisable" @lower="moveKey(-1)" @higher="moveKey(1)"
                        :heart-passes="heartPasses" @action="coachAction" @phrase="playPhrase" @repeat="repeatPhrase" @first-note="firstNote" @step="setStep" @other-part="dialog = 'part'" />
                    <!-- The stage: words or staff, or the Notes lane -->
                    <div class="relative min-h-0 flex-1 flex-col overflow-y-auto text-cream" :class="way === 'parts' && !overlay && !recording ? 'hidden md:flex' : 'flex'" :data-stage-view="phraseStage ? 'phrase' : view">
                        <ResungCard v-if="resung" class="m-auto" :different="resung.different" :hearing="playing" :line="resungLine"
                            @hear="hearResung" @keep="keepResung" @again="resingAgain" @whole="resingWhole" @cancel="dropResung" />
                        <JustRecorded v-else-if="recorded" class="m-auto" :outcome="recorded" :part-name="nameOf(recorded.part)" :next-name="reviewNext ? nameOf(reviewNext) : ''" :hearing="playing"
                            :nudge-ms="nudgeMsOf(recorded.part)" :lining="lining" :lined="lined" :can-resing="phraseRows.length > 1" :color="paint(recorded.part.color)" :stack="recordedStack"
                            :score="recorded.report?.score ?? null" :notes="reportNotes" :track="recorded.report?.track ?? null" :beat-seconds="fullBeatSeconds" :offset-seconds="recorded.part.offsetSeconds + (recorded.part.nudgeSeconds || 0)"
                            :phrases="reportPhrases" :tomorrow="tomorrowWords" :phrase-labels="phraseRows.map((p) => p.label)" :position="position" :length-seconds="lengthSeconds" :bleed="!!recorded.report?.bleed" :played="!!recorded.report?.played" :sung-by="sungBy" :voice="voiceInvite" :ready-check="readyReport" :came-for="cameFor" @keep="keepCame" @ready-phrase="readyPhrase"
                            @hear="hearTake($event)" @mute="toggleHearing" @again="recordPart" @next="nextPart" @nudge="nudge" @nudged="nudged" @line-up="lineUp" @studio="openStudio" @resing="resingFrom" @trim="openTrim" :polished="prefs.hearPolished" @polish="hearPolished" @share="dialog = 'share'" @hear-phrase="hearPhrase" @voice-share="voiceShare" @voice-later="voiceLater">
                            <template #report>
                                <!-- The part's leaderboard (components/boards.js): your best, or why it didn't count; never a lesson's song -->
                                <TakeBest v-if="game() && recorded.report?.score?.percent != null && !project.course && project.template?.id" :key="'best-' + recorded.part.id" @result="ghostResult" :template-id="project.template.id" :template-version="project.template.version" :part-key="recorded.part.templatePartKey"
                                    :part-name="nameOf(recorded.part)" :song-title="shownTitle(project)" :score="recorded.report.score.percent" :key-offset="project.transpose ?? 0" :guide-muted="!guideHeard" :take-id="recorded.part.takeId ?? null" />
                                <!-- Today's challenge sung (docs/daily-challenge-plan.md): say so, and Share its card (both skins) -->
                                <DailyShare v-if="project.template?.id && recorded.part.templatePartKey" :key="'daily-' + recorded.part.id + '-' + (recorded.part.takeId ?? '')" :template-id="project.template.id" :part-key="recorded.part.templatePartKey"
                                    :title="shownTitle(project)" :part-name="nameOf(recorded.part)" :score="recorded.report?.score ?? null" :bleed="!!recorded.report?.bleed" :color="paint(recorded.part.color)" />
                                <!-- A song started from an idea's tune (docs/ideas-app-plan.md): add this take to it -->
                                <IdeaVoice v-if="project.idea && recorded.part.templatePartKey" :key="'idea-' + recorded.part.id + '-' + (recorded.part.takeId ?? '')" :idea="project.idea" :part="recorded.part" :part-name="nameOf(recorded.part)" />
                                <!-- The song they arrived at: its next part by email, if they ask (docs/first-song-plan.md) -->
                                <SongEmail v-if="songEmail" :key="'email-' + recorded.part.id + '-' + (recorded.part.takeId ?? '')" v-bind="songEmail" />
                                <!-- Voice care: one quiet line after a long day's singing (docs/voice-care-plan.md) -->
                                <VoiceCareLine :key="'care-' + recorded.part.id + '-' + (recorded.part.takeId ?? '')" />
                                <!-- A fresh timing check, offered over Bluetooth after a reconnect or many takes (components/timing-line.js) -->
                                <TimingLine :key="'timing-' + recorded.part.id + '-' + (recorded.part.takeId ?? '')" :take="recorded.part" @check="dialog = 'timing'" />
                                <WhatsNext v-if="recorded.everyPart && !project.taste" :current="{ id: project.template.id, difficulty: project.template.difficulty }" />
                                <!-- A guest's taste (the first line only): the rest of the song, one quiet line under the take. -->
                                <p v-if="project.taste && guest" class="text-sm text-muted" data-taste-quiet>{{ t('sing.taste.quiet') }} <button type="button" class="link tap-44" @click="tasteSignUp">{{ t('sing.taste.makeAccount') }}</button></p>
                            </template>
                        </JustRecorded>
                        <!-- By heart (docs/by-heart-plan.md): a pass sung through, its notes lit, then the next pass or once more. -->
                        <HeartDone v-else-if="way === 'parts' && heartCard && !playing" :pass="heartCard.pass" :lit="heartCard.lit" :total="heartCard.total" :color="paint(focusPart.color)"
                            @next="singHeart(heartCard.pass + 1)" @again="singHeart(heartCard.pass)" @record="heartCard = null; setStep('record')" />
                        <StepDone v-else-if="way === 'parts' && showDone" :step="coach.step" :part-name="partName" :color="paint(focusPart.color)" :phrases="phraseRows" :next="nextStep(coach.step)"
                            :invite="tasteInvite" :title="shownTitle(project)" @next="setStep(nextStep(coach.step))" @again="onceMore" @signup="tasteSignUp" @not-now="tasteNotNow" />
                        <PhraseStage v-else-if="phraseStage" v-bind="phraseStage" :names="pitchName" :color="paint(focusPart.color)" @first-note="firstNote" />
                        <template v-else-if="view === 'notes'">
                            <div class="flex min-h-0 flex-1" data-ui="sing-stage">
                                <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-2 pt-2">
                                    <NowCard class="mx-4 md:mx-6" :note="nowCard.note" :word="nowCard.word" :next="nowCard.next" :color="paint(focusPart.color)" :outlined="turn" :hint="turn ? hintState.hint : null" :line="hasWords ? currentLine : null" :position="position" :tuning="turn || recording ? stageTuning : null" :live="turn || recording" />
                                    <!-- Tune the chord (docs/tune-chord-plan.md): a held chord note against its pure tuning, when Sing's settings turn it on -->
                                    <RingMeter v-if="shownRing" class="mx-4 md:mx-6" :reading="shownRing" :chord="ringChord" :color="paint(focusPart.color)" />
                                    <!-- The combo, and in game mode the bonus pop-ups beside it (docs/game-elements-plan.md) -->
                                    <div v-if="turn && game() && (combo >= 3 || (effect('popups') && hud.now))" class="mx-4 flex min-h-8 items-center gap-3 md:mx-6">
                                        <p v-if="combo >= 3" class="self-start rounded-full bg-raised px-3 py-1 text-sm font-semibold text-cream" data-combo>{{ t('course.combo', { count: combo }) }}</p>
                                        <PopupSlot v-if="effect('popups')" :queue="hud" />
                                    </div>
                                    <Lane class="min-h-0 flex-1" :class="crt ? 'ge-crt' : ''" flat :bar-lines="laneBars" :notes="notes" :words="wordsHidden ? [] : laneWords" :others="laneOthers" :transpose="project.transpose || 0" :beat-seconds="beatSeconds" :position="position"
                                        :color="paint(focusPart.color)" :state="recording ? 'recording' : turn ? 'turn' : 'listen'" :note-name="laneName"
                                        :keyboard="prefs.keyboard" :chords="laneChords" :loop="laneLoop" :voice="turn ? voice.points : []" :lit="voice.lit" :hits="voice.hits" :trail="onFire ? 'var(--ge-fire)' : null" :ghost="ghostLine" :hint="turn ? hintState.hint : null" :data-voice="turn ? voice.points.length : 0" :data-lit="voice.lit.size" />
                                </div>
                            </div>
                        </template>
                        <!-- Play along (docs/play-along-plan.md, item 3): the chord strip over the words on a phone, the right-hand panel from 900 px. -->
                        <div v-else class="flex min-h-0 flex-1 flex-col min-[900px]:flex-row" data-stage-wrap>
                            <ChordStrip v-if="stripShown" class="min-[900px]:order-last" :play="playAlong" :beat="playBeat" :playing="playing || recording" :meter="playMeter" :key-of="playKey" :part-color="paint(focusPart.color)" :line-start="playLine?.startBeat ?? 0" :line-end="playLine?.endBeat ?? 0" />
                            <Stage :chips="staffChips" :line="currentLine" :next="nextLine" :position="position" :color="paint(focusPart.color)" :turn="turn" :recording="recording" :now-text="now.state === 'singing' ? nowLine : ''" :sings="sings" :coming-up="comingUp" :line-of="way === 'whole' && !recording ? lineOf : ''"  :start="firstNoteShown ? firstNoteInfo : null" @hear-note="firstNote"
                                :get-ready="getReady ? { beatsLeft: getReady.beatsLeft, beatsPerBar: getReady.beatsPerBar } : null"
                                :staff="view === 'staff' || !hasWords ? staffNow : null" :current="staffCurrent" :words="hasWords && !wordsHidden" :line-chords="stripShown ? chordPlaces?.get(currentLine) ?? null : null" :tuning="stageTuning" :hint="turn ? hintState.hint : null">
                                <RingMeter v-if="shownRing" class="w-full max-w-md" :reading="shownRing" :chord="ringChord" :color="paint(focusPart.color)" />
                                <!-- Option D: a slim strip of the same lane over the big words, on your turn. -->
                                <div v-if="turn" class="h-32 w-full shrink-0"><Lane :notes="notes" :words="[]" :others="[]" :transpose="project.transpose || 0" :beat-seconds="beatSeconds" :position="position"
                                    :color="paint(focusPart.color)" :state="recording ? 'recording' : 'turn'" :note-name="laneName" :keyboard="false" :voice="voice.points" :lit="voice.lit" :hits="voice.hits" :trail="onFire ? 'var(--ge-fire)' : null" :ghost="ghostLine" :hint="hintState.hint" /></div>
                            </Stage>
                        </div>
                    </div>
                </div>

                <!-- After a take with no reference pitch: the starting note, a tap away before the count-in (with headphones the
                     guide sings along too; without them nothing may play during the take). -->
                <div v-if="guideFix && !recording && !recorded" class="flex justify-center pb-2" data-guide-fix><button type="button" class="btn-secondary btn-sm" @click="firstNote"><Icon name="note" :size="16" /> {{ t('sing.firstNoteCard.playMine') }}</button></div>
                <div v-if="getReady && !recording" class="flex justify-center pb-2"><button type="button" class="btn-secondary btn-sm" @click="firstNote"><Icon name="note" :size="16" /> {{ t('sing.firstNoteCard.playMine') }}</button></div>
                <LineBar v-if="way === 'whole' && !recording && !recorded && phraseRows.length > 1" class="hidden bg-panel md:grid" :lines="phraseRows" :position="position" :color="paint(focusPart.color)" @seek="seekLine" />
                <Transport v-if="!recorded && !resung" :starting="starting" :class="coaching && !playing ? 'hidden md:flex' : ''" :position="position" :length="lengthSeconds" :playing="playing && !recording" :recording="recording" :busy="busy" :loop="!!practice.loop" :part-name="partName"
                    :turn="way === 'parts' && phase === 'turn' && !recording" :bpm="way === 'whole' ? Math.round((project.bpm || project.template.tempo) * (practice.speed ?? 1)) : 0" :slower="canSlower" :faster="canFaster" @tempo="stepTempo" @play="transportPlay" @record="recordPart" @loop="loop" @again="repeatPhrase(here)" />
            </template>

            <SettingsSheet v-if="dialog === 'settings'" :hearing="{ rows: hearingRows, guideLevel: hearingLevel, speakers, voices: voicesLabel, split: !!practice.split }" :part-name="partName" :part-color="paint(focusPart.color)" @part="dialog = 'part'" :recording="recording" @toggle="toggleHearing" @level="setGuideLevel" :speed="practice.speed ?? 1" :speed-note="speedNote" :has-chords="!!project.template.chords?.length" :chords="!!practice.chords" :drone="practice.drone ?? 'off'" :drone-level="practice.droneLevel ?? 0.4" @drone="setDrone" @drone-level="(v) => setPracticeValue('droneLevel', v)"
                :chords-level="practice.chordsLevel ?? 0.5" :chords-sound="practice.chordsSound ?? 'gentle'" :color="paint(focusPart.color)" :bpm="project.bpm || project.template.tempo" :sample="noteSample"
                @reset="resetSettings" @speed="setSpeed" @chords="setChords" @chords-level="(v) => setPracticeValue('chordsLevel', v)" @split="(v) => setPracticeValue('split', v)" :ladder="!!practice.ladder" @ladder="setLadder" @chords-sound="setChordsSound" @voices="dialog = 'part'" @close="dialog = null"
                :play="playAlong" @play-easy="setPlayEasy" @play-capo="setPlayCapo" @play-key="setPlayKey" @play-count="(v) => setPracticeValue('playCount', v)" @play-while="(v) => setPracticeValue('played', v)" />
            <PartSheet v-if="dialog === 'part'" :parts="partSheet" :focus-id="focusPart?.id" :voice="focusPart ? guideVoices[focusPart.id] ?? null : null" :key-note="keyNote" :way="way" :disabled="recording" :lend="lendLine" :ai-cta="aiCtaOpen(project)" @be-voice="dialog = null; recordPart()"
                @select="selectPart" @voice="chooseVoice" @range="dialog = 'range'" @way="switchWay" @close="dialog = null" @lend="openVoices" />
            <ShareSheet v-if="dialog === 'share'" :title="project.title || ''" :parts="sharedParts" @close="dialog = null" />
            <ShareVoice v-if="dialog === 'voice' && voicePart" :part="nameOf(voicePart)" :song="shownTitle(project)" :part-key="voicePart.templatePartKey" :saved="voiceSaved" :send="sendVoice" @close="dialog = null" />
            <TrimSheet v-if="dialog === 'trim' && recorded" :part="recorded.part" :name="nameOf(recorded.part)" :color="paint(recorded.part.color)" :beat-seconds="60 / (project.bpm || 90)" :playing="playing"
                @trim="trim" @play-start="hearEdge('start')" @play-end="hearEdge('end')" @play-trimmed="hearTrimmed" @stop="stopHearing" @close="closeTrim" />
            <ResingSheet v-if="dialog === 'resing'" :phrases="phraseRows" :plan="resingPlanned" @pick="pickResing" @start="startResing" @close="closeResing" />
            <HeadphonesDialog v-if="dialog === 'headphones'" speaker-option :player="playedNow ? playAlong?.instrument ?? '' : ''" @close="dialog = null" @ok="headphonesOn" @speaker="headphonesNone" />
            <PlayedDialog v-if="dialog === 'played'" @close="dialog = null" @answer="playedAnswer" />
            <TimingDialog v-if="dialog === 'timing' || dialog === 'timing-record'" :before-recording="dialog === 'timing-record'" @close="dialog = null" @done="timingDone" @skip="timingSkipped" />
            <RangeDialog v-if="dialog === 'range' && project" :template="project.template" :transpose="project.transpose || 0" @close="dialog = null" @use="useRange" />
        </div>`,
    computed: {
        /**
         * Play along (docs/play-along-plan.md): for a player on a song with chords, what the chord strip and the chords over
         * the words show (components/sing/chord-strip.js), and Session settings' Playing along. `chords` are in the song's
         * written key; each sounds at root + transpose and is played as the shape root + transpose - capo. Null otherwise.
         */
        playAlong() {
            const instrument = playing();
            const template = this.project?.template;
            if (!instrument || !template?.chords?.length) return null;
            const easy = this.practice.playEasy !== false;
            const chords = playerChords(template, easy);
            const transpose = this.project.transpose || 0;
            const suggested = suggestCapo(chords, { transpose, instrument }).capo;
            const capo = Number.isInteger(this.practice.playCapo) ? this.practice.playCapo : suggested;
            return { instrument, leftHanded: leftHanded(), easy, capo, suggested, transpose, chords, countIn: this.practice.playCount !== false, played: this.practice.played === true, easyKey: this.playEasyKey(chords, instrument, transpose) };
        },
        /**
         * Play along's chords over the words (item 2): the whole song's, each named as fingered (capo applied, the strip's
         * names), with its time, so the Stage places them and lights the one sounding. Follows Easy, capo and key live.
         */
        /** The chord strip and the chords over the words show: Play along on, in the Words view, on a part with words. */
        stripShown() {
            return !!this.playAlong && this.view === 'words' && this.hasWords;
        },
        /** Play along's chords placed over every line of your part's words (stage.js placeChords: the chord pages' rule). */
        chordPlaces() {
            return this.playChordsOver ? placeChords(this.focusLines, this.playChordsOver) : null;
        },
        playChordsOver() {
            const play = this.playAlong;
            if (!play) return null;
            const opts = { instrument: play.instrument, transpose: play.transpose || 0, capo: play.capo || 0, keyOf: this.playKey };
            return play.chords.map((c) => ({ beat: c.beat, seconds: c.beat * this.beatSeconds, name: playedChord(c, opts).name }));
        },
        // The chord strip's other props (ai-design's ChordStrip, agreed 2026-12-01): beats per bar where the playhead is
        // (6/8 counts 2), the written key as { tonic, mode }, and the line the playhead is in (the first before Play).
        playMeter() {
            return beatsPerBar(meterAt(this.project?.template, this.position / this.beatSeconds));
        },
        playKey() {
            const { tonic, minor } = parseKey(this.project?.template?.key);
            return { tonic, mode: minor ? 'minor' : 'major' };
        },
        playLine() {
            const list = this.phraseList;
            const at = this.position;
            return list[Math.max(0, list.findLastIndex((p) => p.startSeconds <= at + 0.05))] ?? null;
        },
        /** Recording the choir's 30 seconds (an own choir's or a join's take, any octave): no voice type to show or pick. */
        clipTake() {
            return isChoirTake(this.project);
        },
        /** After a take that couldn't make a voice: its one fix, over the next take's count-in (views/own-choir.js keeps it). */
        /** The last choir take had no reference pitch (own-choir.js NOTES_GUIDE): this one starts from the guide's note. */
        guideFix() {
            return this.clipTake && tabStorage.get(CHOIR_FIX) === 'ownChoir.failed.detail.notesGuide';
        },
        /** The choir take's song as it's said (the quick tune's own title isn't for people). */
        choirSong() {
            const id = this.project?.template?.id;
            return (id === CLIP_TEMPLATE && clipPick.titles[id]) || shownTitle(this.project);
        },
        /** The choir take's words, a line each; the last without the comma that led on to a line they don't sing. */
        choirLines() {
            if (!this.hasWords) return [];
            return this.focusLines.map((l, i, all) => (i === all.length - 1 ? joinSyllables(l.syllables).trim().replace(/[,;:]$/, '') : joinSyllables(l.syllables)));
        },
        /** The beats counted in before the choir's take: one bar (two of a two-beat one), as startRecording counts them. */
        choirCount: (vm) => (vm.perBar === 2 ? 4 : vm.perBar || 4),
        /** What the choir take's melody lane draws (components/sing/choir-take.js): Sing's own notes and voice. */
        choirLane() {
            return { notes: this.notes, words: this.laneWords, transpose: this.project.transpose || 0, beatSeconds: this.beatSeconds, noteName: () => '', voice: this.voice.points, lit: this.voice.lit, hits: this.voice.hits };
        },
        /** The friend whose choir this take joins, or ''. */
        choirOwner() {
            return this.clipTake ? joinFor(this.project.id)?.owner ?? '' : '';
        },
        /** "Line 2 of 4", through the take (Sing's own counts it before one). */
        choirLineOf() {
            const at = this.focusLines.indexOf(this.currentLine);
            return this.focusLines.length > 1 && at >= 0 ? t('sing.lineOf', { line: at + 1, total: this.focusLines.length }) : '';
        },
        choirTip() {
            const key = this.clipTake ? tabStorage.get(CHOIR_FIX) : null;
            return key && key.startsWith('ownChoir.failed.') ? t(key) : '';
        },
        /** Build up to speed applies: on your own, on a looped phrase, playing (not recording). */
        onLadder() {
            return !!this.practice?.ladder && this.way === 'parts' && this.coach.step === 'own' && this.practice.phrase !== null && this.playing && !this.recording;
        },
        /** Game mode's on-fire run (docs/game-elements-plan.md, idea 19): 10 or more in a row, your voice's trail turns pink. */
        ghostKeyNow() {
            return this.ghostWhere ? Object.values(this.ghostWhere).join(':') : null;
        },
        onFire() {
            return this.turn && this.combo >= 10 && effect('popups');
        },
        /** Where your ghost is kept: this song's version, your part and the scorer. */
        ghostWhere() {
            const template = this.project?.template;
            const key = this.focusPart?.templatePartKey;
            return template?.id && key ? { templateId: template.id, templateVersion: template.version, partKey: key, scoringVersion: SCORING_VERSION } : null;
        },
        /** Game mode's ghost (game/ghost.js): your best take's line, on your turn and while recording, where the part sits now. */
        ghostLine() {
            const g = ghost(); // game/ghost.js, loaded with game mode
            if (!g || !this.ghostTake || !this.turn || !effect('ghost')) return [];
            return g.placeGhost(g.decodeGhost(this.ghostTake), this.notes, { keyOffset: this.ghostTake.keyOffset ?? 0, transpose: this.project.transpose || 0 });
        },
        /** The key moves while nothing's recorded in the song (a take would be left in the old key). */
        keyMovable: (vm) => !!vm.project?.template && !vm.parts.some(hasTake),
        keyLowerable: (vm) => (vm.project.transpose || 0) > -KEY_STEPS,
        keyRaisable: (vm) => (vm.project.transpose || 0) < KEY_STEPS,
        /** What you hear: every part but yours, on or off for this visit; the melody's says so. */
        /** Every part: yours first (your guide: off while recording unless turned on), then the others. */
        hearingRows() {
            const melody = sessionStore.melodyKey();
            const yours = this.focusPart;
            const rows = this.parts.filter((p) => p.templatePartKey && p.id !== yours?.id).map((p) => ({ id: p.id, name: this.nameOf(p), off: session.hearing.off.includes(p.id), melody: p.templatePartKey === melody }));
            if (!yours) return rows;
            // Your guide: on as the mode plays it (On your own has it off), or while recording when turned on.
            const off = this.recording ? !session.hearing.recordGuide : session.hearing.off.includes(yours.id) || this.practice.mode === 'own';
            return [{ id: yours.id, name: this.nameOf(yours), off, yours: true }, ...rows];
        },
        hearingLevel: () => session.hearing.guideLevel,
        guideHeard: () => session.guideHeard,
        hearingChanged: () => session.hearing.off.length > 0 || session.hearing.recordGuide || session.hearing.guideLevel !== GUIDE_LEVELS.medium,
        speakers: () => audio.route === 'speakers',
        /** The ring meter's reading on your turn (never over the speakers: the guides would reach the mic). */
        shownRing() {
            return this.turn && prefs.tuningMeter && !this.speakers ? this.ring : null;
        },
        way: (vm) => vm.practice?.sing?.way ?? null,
        view: (vm) => vm.practice?.sing?.view ?? 'words',
        partName: (vm) => (vm.focusPart ? vm.nameOf(vm.focusPart) : ''),
        perBar: (vm) => beatsPerBar(vm.project?.timeSignature),
        /** The Notes view's bar lines, where the song's bars fall: after its pickup, and as its metre changes. */
        laneBars: (vm) => (vm.project ? barLines({ timeSignature: vm.project.timeSignature, pickupBeats: vm.pickup, meters: vm.project.template?.meters, barNumbers: vm.project.template?.barNumbers }, vm.lengthSeconds / vm.beatSeconds) : []),
        beat: (vm) => vm.position / vm.beatSeconds,
        songInfo() {
            const p = this.project;
            const section = this.sections.find((s) => this.position >= s.startSeconds && this.position < s.endSeconds);
            // No key for the choir's clip take (its tune may change key: voice-capture goes from F to A-flat).
            return [sectionName(section?.name), p.key && !this.clipTake ? t('studio.meta.key', { key: keyLabel(p.key) }) : null].filter(Boolean) /* the tempo lives in the transport (and Session settings), said once (the coordinator) */.join(' · ');
        },
        notes() {
            return this.focusPart ? sessionStore.templatePart(this.focusPart)?.guide.notes ?? [] : [];
        },
        /** The Stage's tuning meter: your voice now against the note (a reading from the last 0.2 s), or null. */
        stageTuning() {
            const last = this.voice.points.at(-1);
            const latency = (latencyNow()) / (engine.sampleRate || 48000);
            const note = this.notes.find((n) => this.position - latency >= n.beat * this.beatSeconds && this.position - latency < (n.beat + n.length) * this.beatSeconds);
            if (!last || !note || this.position - latency - last.seconds > 0.2) return null;
            const cents = (last.midi - (note.pitch + (this.project.transpose || 0))) * 100;
            return { cents, lit: this.voice.lit.has(note.beat) };
        },
        /** The parts with a take, for Share just my part. */
        sharedParts() {
            return this.parts.filter(hasTake).map((p) => ({ id: p.id, name: this.nameOf(p), color: paint(p.color) }));
        },
        /** Why the project can't take a new recording (a downgrade, a Plus song), or null. */
        locked() {
            return lockReason(this.project);
        },
        /** A beat at full speed: takes are recorded at full speed, whatever the practice speed. */
        fullBeatSeconds() {
            return 60 / (this.project.bpm || 90);
        },
        /** How it went's chart: the recorded part's notes in the key sung, and the phrases. */
        /**
         * A rehearsal plan's ready check (docs/rehearsal-ready-plan.md, "The ready check"; Sing opened with ?ready=): under the
         * whole part's take, "Ready for Thursday." or "Nearly: go over phrases 5 and 8", each one tap into Coach. Only for
         * the plan's song and part, a whole take that was heard. Never a score, never "not ready".
         */
        /** Your first harmony line: the singer's own tune kept in this song (else the guide's tune sings it). */
        h1TuneKept() {
            return this.parts.some((p) => p.templatePartKey === H1.tuneKey && hasTake(p));
        },
        readyReport() {
            const rec = this.recorded;
            if (!rec?.report?.score || rec.report.score.status !== 'scored' || this.way !== 'whole') return null;
            let check = null;
            try {
                check = JSON.parse(tabStorage.get('stackapella.readyCheck') || 'null');
            } catch (error) {
                console.info('The ready check was unreadable', error?.message ?? error);
            }
            if (!check || check.songId !== this.project?.template?.id || check.partKey !== rec.part?.templatePartKey) return null;
            const verdict = readyVerdict(phraseReview(rec.report.score, this.reportNotes, this.reportPhrases));
            return { ...verdict, day: formatDate(localDate(check.date), { weekday: 'long' }) };
        },
        /**
         * The take review knows what you came for (docs/ux-coherence-2026-11-29.md item 10): this part came with the song (a
         * rehearsal plan for it, the song opened from a choir group, or the part page they arrived from), so Keep it is the
         * primary, with the plan's next day under it, and recording the next part the secondary. { why, next } or null.
         */
        cameFor() {
            const rec = this.recorded;
            const key = rec?.part?.templatePartKey;
            const song = this.project?.template?.id;
            if (!key || !song || this.project.choir || this.project.course || this.project.beta || rec.everyPart) return null;
            const plan = livePlans(learning.progress?.rehearsals ?? []).find((p) => p.songId === song && p.partKey === key); // stores/rehearsals.js planFor, without loading the store
            if (plan) return { why: 'plan', next: this.planNextLine(plan, !!plan.readyAt || !!this.readyReport?.ready) };
            if (tabStorage.get(`stackapella.fromGroup.${this.project.id}`)) return { why: 'group', next: '' };
            const arrived = arrivalPart();
            return arrived?.song === song && arrived.part === key ? { why: 'page', next: '' } : null;
        },
        /** A take of the song they arrived at (js/arrived-song.js): where they've got to in it; null for any other song. */
        arrivedMine() {
            const p = this.project;
            if (!yourSongOn() || !this.recorded?.part?.templatePartKey || !p?.template?.id || p.template.id !== arrivalSong()) return null;
            const yourParts = session.parts.filter((x) => x.templatePartKey && hasTake(x) && sessionStore.mine(x)).map((x) => x.templatePartKey);
            return arrivedSong(p.template.id, [{ ...p, yourParts }], learning.progress?.range ?? null);
        },
        /** Its next part by email (components/song-email.js), with a confirmed address to send it to. */
        songEmail() {
            const mine = account.me?.emailVerified ? this.arrivedMine : null;
            return mine && { song: mine.id, sung: mine.sung.length, next: mine.next };
        },
        /** The part the review offers next: for the song they arrived at, the one Home and its email name. */
        reviewNext() {
            const next = this.recorded?.next ?? null;
            return (next && this.arrivedMine && session.parts.find((p) => p.templatePartKey === this.arrivedMine.next)) || next;
        },
        /**
         * Tomorrow's two phrases (docs/next-features-2026-11-29.md item 4): a song's scored take, the one or two phrases sung
         * least well, or null (a lesson, a choir clip, not a song's part, or it all went well).
         */
        tomorrowPick() {
            const rec = this.recorded;
            if (!rec?.report?.score || rec.report.score.status !== 'scored' || !rec.part?.templatePartKey) return null;
            if (!this.project?.template?.id || this.project.course || this.clipTake || this.phraseList.length < 2) return null;
            return pickPhrases(phraseReview(rec.report.score, this.reportNotes, this.reportPhrases), this.phraseList);
        },
        tomorrowWords() {
            return tomorrowLine(this.tomorrowPick);
        },
        reportNotes() {
            const notes = this.recorded ? sessionStore.templatePart(this.recorded.part)?.guide.notes ?? [] : [];
            return notes.map((n) => ({ ...n, pitch: n.pitch + (this.project.transpose || 0) }));
        },
        reportPhrases() {
            return this.phraseList.map((p) => [p.startBeat, p.endBeat]);
        },
        now() {
            return timelineAt(this.notes, this.beat, { beatsPerBar: this.perBar });
        },
        /** The Staff view's chips (Hillel's design): the note now, the next and the one after, each with which way it goes. */
        staffChips() {
            if (this.now.state !== 'singing') return [];
            const [next, then] = this.now.next;
            const chips = [{ key: 'now', name: this.noteName(this.now.note), dir: null }];
            if (next) chips.push({ key: 'next', name: this.noteName(next), dir: direction(this.now.note.pitch, next.pitch) });
            if (next && then) chips.push({ key: 'then', name: this.noteName(then), dir: direction(next.pitch, then.pitch) });
            return chips;
        },
        nowLine() {
            const [key, values] = nowText(this.now, { name: (note) => this.noteName(note) });
            return t(key, { ...values, direction: values.direction });
        },
        /** The lane's words: your syllables by beat. */
        laneWords() {
            return this.focusLines.flatMap((l) => l.syllables).filter((s) => !s.borrowed).map((s) => ({ beat: s.beat, text: s.text }));
        },
        /** The parts either side of yours, faint on the lane (Settings can hide them). */
        laneOthers() {
            if (!prefs.showOthers || !this.focusPart) return [];
            const mean = (slot) => {
                const notes = sessionStore.templatePart(slot)?.guide.notes ?? [];
                return notes.reduce((sum, n) => sum + n.pitch, 0) / Math.max(1, notes.length);
            };
            const mine = mean(this.focusPart);
            const others = this.parts.filter((p) => p.templatePartKey && p.id !== this.focusPart.id).map((slot) => ({ slot, mean: mean(slot) }));
            const above = others.filter((o) => o.mean >= mine).sort((a, b) => a.mean - b.mean)[0];
            const below = others.filter((o) => o.mean < mine).sort((a, b) => b.mean - a.mean)[0];
            return [above && { ...above, above: true }, below && { ...below, above: false }].filter(Boolean)
                .map((o) => ({ name: this.nameOf(o.slot), color: (appearance.version, paint(o.slot.color)), notes: sessionStore.templatePart(o.slot).guide.notes, above: o.above }));
        },
        /** The chord names along the lane's top, while the chords play. */
        laneChords() {
            // Playing along, the player's chords (Easy or As written) show on the lane, Chords underneath on or off.
            const chords = this.playAlong ? this.playAlong.chords : this.project.template.chords;
            if ((!this.practice.chords && !this.playAlong) || !chords?.length) return null;
            return chords.map((c) => ({ seconds: c.beat * this.beatSeconds, name: chordName(c, this.project.transpose || 0, this.project.key || this.project.template.key) }));
        },
        laneLoop() {
            const phrase = this.practice.loop ? this.phraseList[this.practice.phrase] : null;
            return phrase ? { startSeconds: phrase.startSeconds, endSeconds: phrase.endSeconds } : null;
        },
        /** The now card: the note now (or your next), its word, and what comes after. */
        nowCard() {
            const word = (note) => this.laneWords.find((w) => Math.abs(w.beat - note.beat) < 1e-6)?.text.replace(/-$/, '') ?? '';
            if (this.now.state === 'singing') {
                const [next, then] = this.now.next;
                const say = (n) => (word(n) ? t('sing.card.noteOn', { note: this.noteName(n), word: word(n) }) : this.noteName(n));
                const text = !next ? t('sing.card.last') : !then ? t('sing.card.next', { next: say(next) }) : t('sing.card.nextThen', { next: say(next), then: say(then) });
                return { note: this.noteName(this.now.note), word: word(this.now.note), next: text };
            }
            const coming = this.notes.find((n) => n.beat >= this.beat - 1e-6);
            return { note: coming ? this.noteName(coming) : '', word: coming ? word(coming) : '', next: this.comingUp };
        },
        /** Part by part on a phone, between phrases: the coach has the screen (the transport comes back while a phrase plays). */
        coaching() {
            return this.way === 'parts' && !this.overlay && !this.recording;
        },
        recordedSeconds() {
            return Math.max(0, this.position - this.recordFrom);
        },
        /** The recording stage: the share of your notes sung so far that were on pitch (lit), or null before the first. */
        onPitch() {
            if (!this.recording || this.countIn !== null || this.playedNow) return null; // a played take: no live pitch
            const latency = (latencyNow()) / (engine.sampleRate || 48000);
            const now = this.position - latency;
            // Said once the first phrase sung is over (the UX check: a zero in the first seconds discourages).
            const first = this.phraseList.find((p) => p.endBeat * this.beatSeconds > this.recordFrom + 1e-6);
            if (first && now < first.endBeat * this.beatSeconds) return null;
            const sung = this.notes.filter((n) => n.beat * this.beatSeconds >= this.recordFrom - 1e-6 && (n.beat + n.length) * this.beatSeconds <= now);
            return sung.length ? Math.round((100 * sung.filter((n) => this.voice.lit.has(n.beat)).length) / sung.length) : null;
        },
        /** The hint in words beside your voice on the recording stage's lane. */
        hintChip() {
            if (!this.hintState.hint) return '';
            return this.hintState.hint === 'higher' ? t('sing.hint.lowChip') : t('sing.hint.highChip');
        },
        /** Your turn (on your own, part by part or recording): the band in your colour, not the header. */
        bandShown() {
            return this.turn && !this.recording;
        },
        /** Your turn, with a lane on screen that draws your voice. */
        turnLane() {
            return this.bandShown && (this.view === 'notes' || this.wordsLane);
        },
        /** The words and the staff have a lane over them on your turn: the whole song's, never a lesson's, an AI choir's take, or a take heard back. */
        wordsLane() {
            return this.way === 'whole' && !this.recorded && !this.resung && !this.clipTake && !this.lessonStep && !this.project?.course;
        },
        /** "Alto sings G4 on 'grace'", while your guide sings it. */
        sings() {
            if (!this.playing || this.turn || this.now.state !== 'singing') return '';
            const [key, values] = partSaying(this.partName, { note: this.now.note, name: this.noteName(this.now.note), syllable: this.now.syllable });
            return t(key, values);
        },
        /** "Coming up, you start on D4", before your part comes in. */
        comingUp() {
            if (this.now.state === 'singing' || this.recording) return '';
            const next = this.notes.find((n) => n.beat >= this.beat - 1e-6);
            return next ? t('sing.comingUpOn', { note: this.noteName(next) }) : '';
        },
        /** Your next note and its word, for the first-note card while nothing plays. */
        firstNoteInfo() {
            const next = this.notes.find((n) => n.beat >= this.beat - 1e-6) ?? this.notes[0];
            if (!next) return null;
            const syllable = this.focusLines.flatMap((l) => l.syllables).find((s) => Math.abs(s.beat - next.beat) < 1e-6);
            return { note: this.noteName(next) || midiName(next.pitch + (this.project.transpose || 0)), word: syllable?.text ?? '' };
        },
        firstNoteShown() {
            return !this.playing && !this.recording && !this.recorded && !this.resung && !this.overlay && this.way === 'whole' && this.view !== 'notes' && !!this.firstNoteInfo;
        },
        /** Your part's range (in this key) and who sings its guide, beside the modes. */
        about() {
            const range = this.focusPart && sessionStore.templatePart(this.focusPart)?.range;
            const span = range ? t('sing.about.rangeInline', { low: this.noteName({ pitch: range.low }), high: this.noteName({ pitch: range.high }) }) : '';
            const voice = this.focusPart && this.guideVoices[this.focusPart.id];
            // An AI voice says so (js/ai-voices.js), never a singer's name.
            const who = voice?.kind === 'real' && voice.ai ? aiCredit(voice.aiBasedOn, voice.choir) : voice?.kind === 'real' && voice.credit ? t('part.sungBy', { name: voice.credit }) : '';
            return [span, who].filter(Boolean).join(' · ');
        },
        settingsBadge() {
            const speed = this.practice.speed ?? 1;
            return speed !== 1 ? t('sing.speedPercent', { percent: Math.round(speed * 100) }) : '';
        },
        /** Under the speed control, plainly, when a part has a real voice (Hillel: "Full speed only, said plainly"). */
        speedNote() {
            // Only a real voice is called one; an AI voice's own speed note is voice-note.js's.
            return Object.values(this.guideVoices).some((v) => !v.ai && (v.kind === 'real' || v.why === 'speed')) ? t('sing.settings.realFullSpeed') : '';
        },
        /** Settings' Voices row: who sings your part's guide. */
        /** Settings' Guide voices, or '' (hidden) when no part has a real voice to choose (Hillel). */
        voicesLabel() {
            if (!Object.values(this.guideVoices).some((v) => v?.versions?.length)) return '';
            const voice = this.focusPart && this.guideVoices[this.focusPart.id];
            const yours = voice?.kind === 'real' && voice.ai ? aiCredit(voice.aiBasedOn, voice.choir) : voice?.kind === 'real' && voice.credit ? t('part.sungBy', { name: voice.credit }) : t('part.practiceVoice');
            return t('sing.settings.voicesOf', { part: this.partName, voice: yours });
        },
        /**
         * Lend your voice (docs/lend-your-voice-plan.md, "Where"): your part of a library song still sung by
         * the practice voice says so quietly in Your part, behind the switch, signed in, never in the account's first week.
         */
        lendLine() {
            const me = account.me;
            // The claim's own rule: an account a week old or more, and never someone under 18.
            const weekOld = me?.createdAt && Date.now() - Date.parse(me.createdAt) >= 7 * 86400000;
            if (!account.config?.lendVoice || !weekOld || !me.isAdult || this.project?.beta || this.project?.course || !this.project?.template?.id || !this.focusPart?.templatePartKey) return false;
            return !this.guideVoices[this.focusPart.id]?.versions?.length;
        },
        /**
         * Be the voice's invitation under this take's review (be-the-voice.js): { part, guest } for a usable take of a library
         * song's part no one has given a real voice, once a session, not after a Not now in the last 14 days. Never in a
         * lesson's song, a beta take or a friend's project. `voiceAt` redraws it after a Not now.
         */
        voiceInvite() {
            void this.voiceAt;
            const part = this.recorded?.part;
            if (!this.voiceTake(part)) return null;
            if (saidLater(this.project.template.id, part.templatePartKey) || !claimInvitation(this.project.template.id, part.templatePartKey)) return null;
            return { part: this.nameOf(part), guest: !account.me };
        },
        /** A choir project's take, waiting to become the song in a voice like theirs: what its review shows (choir-review.js), or null. */
        choirTake() {
            const part = this.recorded?.part;
            if (!this.clipTake || !part?.templatePartKey || !ownChoirOn()) return null;
            const join = !!joinFor(this.project.id);
            const q = ownChoir.data?.quota;
            const song = this.choirFor;
            const minutes = Math.max(1, Math.round(partMinutes(song) || 4));
            const uses = !q || join ? '' : q.plus ? t('choirWait.hold.costMinutes', { m: formatNumber(minutes), left: formatNumber(Math.floor(q.minutesLeft ?? 0)) }) : q.freeLeft > 0 ? t('ownChoir.review.usesFree') : '';
            // Only while the server sends it (auth.config's choirEmail, the choir_email switch): never a promise it won't keep.
            const email = !join && account.config?.choirEmail === true && account.me?.choirEmail !== false;
            return {
                seconds: part.offsetSeconds + (part.frames || 0) / (part.sampleRate || 48000),
                peaks: part.peaks,
                busy: this.choirSending,
                error: this.choirError,
                siteKey: checkKey(),
                join,
                checks: this.choirChecks,
                lines: this.focusLines.length,
                song: song && song.id !== this.project.template.id ? songTitle(song) : '',
                parts: song && !join ? partsFor(song).filter((p) => p.kind !== 'instrument').map((p, i) => ({ key: p.key, name: templatePartName(p), color: (appearance.version, paint(choirColor(p.key, i))) })) : [],
                tomorrow: !!ownChoir.data?.busyToday,
                foot: [uses, email ? t('ownChoir.review.email') : ''].filter(Boolean),
            };
        },
        /** The part Be the voice's sheet is for: the review's, or the one a sign-up came back to (?voice=<partId>). */
        voicePart() {
            return this.parts.find((p) => p.id === this.voicePartId) ?? null;
        },
        /** Whether that part's take is saved to the account (the sheet waits for it before Share it). */
        voiceSaved() {
            const part = this.voicePart;
            return !!part?.takeId && part.syncedTakeId === part.takeId;
        },
        /**
         * The parts no one has sung yet (Be the voice's tag in the part picker), of a library song: from day one, as it says
         * why that part sounds like a synth (the coordinator for Hillel, 2026-11-12: information, not clutter).
         */
        /** The parts an AI voice sings (js/ai-voices.js): always marked, whether or not Be the voice is open. */
        aiVoiceSlots() {
            if (this.project?.beta || this.project?.choir || !this.project?.template?.id) return [];
            const ai = aiPartsOf(this.project.template.id);
            return this.partChoices.filter((c) => ai.includes(c.slot.templatePartKey)).map((c) => c.slot.id);
        },
        noVoiceSlots() {
            if (!voiceAskOpen() || this.project?.beta || this.project?.course || this.project?.choir || !this.project?.template?.id) return [];
            return this.partChoices.filter((c) => needsVoice(this.project.template.id, c.slot.templatePartKey)).map((c) => c.slot.id);
        },
        /** Your part's sheet: each part with its range and its guide's voice. */
        partSheet() {
            return this.partChoices.map((c) => {
                const voice = this.guideVoices[c.slot.id];
                return {
                    slot: c.slot,
                    name: c.name,
                    range: c.range ? t('sing.about.range', { low: this.noteName({ pitch: c.range.low }), high: this.noteName({ pitch: c.range.high }) }) : '',
                    voiceLabel: c.recorded ? t('sing.status.recorded') : voice?.kind === 'real' && voice.ai ? t('aiVoice.tag') : voice?.kind === 'real' && voice.credit ? t('part.sungBy', { name: voice.credit }) : t('part.practiceVoice'),
                };
            });
        },
        /** The kind note about the real voice and your key, inside Your part. */
        keyNote() {
            return voiceNote((range) => this.useRange(range));
        },

        getReady() {
            if (!this.playing || this.now.state !== 'getReady') return null;
            const line = this.focusLines.find((l) => l.startBeat >= this.now.entry.beat - 1e-6);
            return { beatsLeft: this.now.beatsLeft, beatsPerBar: this.perBar, note: this.noteName(this.now.entry), line: line ? joinSyllables(line.syllables) : '' };
        },
        /** Your turn: the stage takes your colour while you sing alone or record. */
        turn() {
            return this.recording || this.phase === 'turn' || (this.playing && this.way === 'whole' && this.practice.mode === 'own');
        },
        /** Stopped part of the way through the song (not at its start or end, nor recording): game mode's pause reskin hooks on it. */
        paused() {
            return !this.playing && !this.recording && !this.recorded && !!this.way && !!this.focusPart && this.position > 0.5 && this.position < this.lengthSeconds - 0.5;
        },
        chip() {
            if (this.recording && this.countIn !== null) return this.countIn ? countInText(this.countIn) : '';
            if (this.recording) return t('sing.phase.recording', { time: formatTime(Math.max(0, this.position - this.recordFrom)) });
            if (!this.playing) return t(this.paused ? PHASE.pausedMid : PHASE.paused);
            if (this.getReady) return t(PHASE.getReady);
            return t(this.turn ? PHASE.turn : PHASE.listening);
        },
        hasWords() {
            return this.focusLines.length > 0;
        },
        currentLine() {
            const lines = this.focusLines;
            return lines.find((l) => this.position >= l.startSeconds - 0.3 && this.position < l.endSeconds) ?? lines.find((l) => l.startSeconds > this.position) ?? null;
        },
        nextLine() {
            const i = this.focusLines.indexOf(this.currentLine);
            return i >= 0 ? this.focusLines[i + 1] ?? null : null;
        },
        /** The staff pages by phrase (a part with no words has no lines). */
        /** The phrase on the staff: the one being sung, or, while your part rests, your next notes. */
        staffPhrase() {
            const at = this.beat;
            const notes = this.focusPart ? sessionStore.templatePart(this.focusPart)?.guide.notes ?? [] : [];
            const yours = this.phraseList.filter((p) => notes.some((n) => n.beat >= p.startBeat - 1e-6 && n.beat < p.endBeat));
            const list = yours.length ? yours : this.phraseList;
            return list.find((p) => at >= p.startBeat - 0.5 && at < p.endBeat) ?? list.find((p) => p.startBeat > at) ?? list[0] ?? null;
        },
        staffNotes() {
            const p = this.staffPhrase;
            return p ? this.notes.filter((n) => n.beat >= p.startBeat - 1e-6 && n.beat < p.endBeat) : [];
        },
        staffNow() {
            if (!this.focusPart || !this.staffNotes.length) return null;
            return staffLayout(this.staffNotes, { key: this.project.key || this.project.template.key, transpose: this.project.transpose || 0, clef: clefFor(this.focusPart.templatePartKey), beatsPerBar: this.perBar, pickupBeats: this.pickup, timeSignature: this.project.timeSignature, meters: this.project.template?.meters ?? null });
        },
        staffCurrent() {
            return this.now.state === 'singing' ? this.staffNotes.indexOf(this.now.note) : -1;
        },
        lengthSeconds() {
            return Math.max(this.contentLength, ...this.phraseList.map((p) => p.endSeconds));
        },
        coach() {
            return progressOf(this.practice, this.focusPart?.templatePartKey);
        },
        /** By heart's passes sung through for your part (0 to 3). */
        heartPasses() {
            return heartDone(this.coach);
        },
        /** By heart's last pass: no words anywhere (the lyric line, the lane's words), only the notes. */
        wordsHidden() {
            return this.heartRun?.pass === HEART_PASSES;
        },
        /** The phrase you're on: the one chosen, else the first not yet practised in this step. */
        here() {
            const chosen = this.practice.phrase;
            if (this.playing && chosen !== null && chosen !== undefined) return chosen;
            if (this.readied !== null) return this.readied; // N readied it, part by part: Play plays it
            return currentPhrase(this.coach, this.phraseList.length);
        },
        /** Part by part on a phone: these take over the screen from the coach. */
        overlay() {
            return !!this.recorded || !!this.resung || (this.way === 'parts' && (this.phase === 'turn' || this.showDone));
        },
        showDone() {
            return this.coach.step !== 'record' && this.coach.step !== 'heart' && stepDone(this.coach, this.phraseList.length) && this.celebrated !== `${this.focusPart.id}:${this.coach.step}` && !this.playing;
        },
        /**
         * A guest's taste of a library song (Hillel, 2026-11-15: "Sing the first phrase, then ask"), its phrase sung along:
         * the free account's invitation to keep going ('ask'), or one quiet line once it's been put off (the ask ledger,
         * asks.js). The rest of the song needs the account; the phrase goes on (on your own, record) with Not now.
         */
        tasteInvite() {
            if (!this.project?.taste || account.me || this.coach.step !== 'singAlong' || !this.showDone) return null;
            return this.tasteAsked || askDue('acct_phrase') ? 'ask' : 'quiet';
        },
        guest: () => !account.me,
        otherNames() {
            return this.parts.filter((p) => p.templatePartKey && p.id !== this.focusPart?.id).map((p) => this.nameOf(p)).join(', ');
        },
        /** A lesson's step is done in Sing: the lesson's own rule (its checkUse), live while you sing. */
        lessonDone() {
            if (!this.lessonStep || !this.focusPart) return false;
            if (this.lessonStep.kind === 'record') return hasTake(this.focusPart);
            void this.position; // read as it moves, so the run going on now counts
            return sessionStore.sungSeconds() >= SONG_USED_SECONDS;
        },
        partChoices() {
            // Each part in words before its notes ("Just under the tune"): the first-session review's proposal 2 (Hillel: yes).
            const template = this.project?.template;
            return this.parts.filter((p) => p.templatePartKey).map((slot) => ({ slot, name: this.nameOf(slot), words: partWords(template, slot.templatePartKey), range: sessionStore.templatePart(slot)?.range ?? null, recorded: hasTake(slot) }));
        },
        /** Just recorded's stack: each part's waveform (its take, or its guide), yours marked. */
        /**
         * Your own harmony (onboarding step 10): once two or more of the song's parts are your takes,
         * "Are You Sleeping, sung by Maya and Maya" (the name you put on a card, an adult's account
         * name), else "sung by you and you".
         */
        sungBy() {
            const yours = this.parts.filter((p) => p.templatePartKey && hasTake(p) && sessionStore.mine(p)).length;
            if (yours < 2) return '';
            const name = (account.me?.isAdult ? account.me.name : null) ?? local.get('stackapella.shareName') ?? null;
            const names = formatList(Array.from({ length: yours }, () => name || t('sing.recorded.you')));
            return t('sing.recorded.sungBy', { song: shownTitle(this.project), names });
        },
        recordedStack() {
            return this.parts.filter((p) => p.templatePartKey).map((p) => ({ id: p.id, key: p.templatePartKey, name: this.nameOf(p), color: (appearance.version, paint(p.color)), peaks: hasTake(p) ? p.peaks : p.guidePeaks, you: p.id === this.recorded?.part.id, done: hasTake(p), muted: session.hearing.off.includes(p.id) }));
        },
        /** The re-sung phrase's words, on its card. */
        resungLine() {
            return this.resung ? this.phraseRows[this.resung.outcome.plan.phraseIndex]?.label ?? '' : '';
        },
        /** Part by part, between plays (66.png): the phrase you're on, its notes and the others close to them. */
        phraseStage() {
            if (this.way !== 'parts' || this.viewPicked || this.playing || this.turn || this.coach.step === 'record' || !this.focusPart) return null;
            const p = this.phraseRows[this.here];
            if (!p) return null;
            const transpose = this.project.transpose || 0;
            const within = (n) => n.beat >= p.startBeat - 1e-6 && n.beat < p.endBeat;
            const notes = this.notes.filter(within).map((n) => ({ beat: n.beat, length: n.length, pitch: n.pitch + transpose, name: this.noteName(n) || this.syllableAt(n.beat) }));
            if (!notes.length) return null;
            const low = Math.min(...notes.map((n) => n.pitch)) - 1;
            const high = Math.max(...notes.map((n) => n.pitch)) + 1;
            const others = this.parts.filter((slot) => slot.templatePartKey && slot.id !== this.focusPart.id)
                .flatMap((slot) => (sessionStore.templatePart(slot)?.guide.notes ?? []).filter(within).map((n) => ({ beat: n.beat, length: n.length, pitch: n.pitch + transpose })))
                .filter((n) => n.pitch >= low && n.pitch <= high);
            return { number: p.index + 1, start: p.start, notes, others, from: p.startBeat, to: p.endBeat };
        },
        /** Your part's first three notes, named as chosen (Session settings' sample). */
        /** "Line 1 of 4": the line the playhead is in (or the next). */
        lineOf() {
            const rows = this.phraseRows;
            if (rows.length < 2) return '';
            const at = rows.findIndex((p) => this.position < p.endSeconds);
            return t('sing.lineOf', { line: (at < 0 ? rows.length - 1 : at) + 1, total: rows.length });
        },
        /**
         * Who you hear while recording, worked out from the mix the engine plays (so the words can't
         * drift from the sound): your guide if it's on, each other part that plays, the chords.
         */
        hearLine() {
            if (!this.focusPart || !this.recording) return '';
            void session.hearing.off.length; // the mix reads it; so does this line
            const all = sessionStore.levels();
            const items = [];
            const mine = all.get(guideId(this.focusPart.id));
            if (mine?.audible) items.push(t('sing.hear.yourGuide'));
            const others = this.parts.filter((p) => p.templatePartKey && p.id !== this.focusPart.id);
            const heard = others.filter((p) => [p.id, guideId(p.id)].some((id) => all.get(id)?.audible));
            if (heard.length > 1 && heard.length === others.length) items.push(t('sing.hear.everyOther'));
            else items.push(...heard.map((p) => this.nameOf(p)));
            if (all.get(BACKING)?.audible) items.push(t('sing.hear.chords'));
            if (all.get(DRONE)?.audible) items.push(t('sing.hear.drone'));
            if (!items.length) return t('sing.hear.recordingNone');
            const line = t(this.speakers ? HEAR_RECORDING.softer : HEAR_RECORDING.headphones, { list: formatList(items) });
            return mine?.audible ? line : `${line} ${t('sing.hear.guideOffRecording')}`;
        },
        canSlower: (vm) => vm.speedIndex !== 0,
        canFaster: (vm) => vm.speedIndex !== TEMPO_STEPS.length - 1,
        speedIndex() {
            const i = TEMPO_STEPS.indexOf(this.practice.speed ?? 1);
            return i < 0 ? TEMPO_STEPS.length - 1 : i;
        },
        noteSample() {
            return this.notes.slice(0, 3).map((n) => this.noteName(n)).join(' ');
        },
        phraseRows() {
            return this.phraseList.map((p, index) => {
                const words = joinSyllables(this.focusLines.flatMap((l) => l.syllables).filter((s) => s.beat >= p.startBeat - 1e-6 && s.beat < p.endBeat));
                const first = this.notes.find((n) => n.beat >= p.startBeat - 1e-6 && n.beat < p.endBeat);
                return { ...p, index, label: words || t('studio.phraseNumber', { number: index + 1 }), start: first ? this.noteName(first) || this.syllableAt(first.beat) : '' };
            });
        },
    },
    watch: {
        // The take review's Keep it for a part that came with the song, counted once a take (anonymous: why, never who).
        cameFor(now) {
            if (!now || this.cameCountedFor === this.recorded) return;
            this.cameCountedFor = this.recorded;
            count(`came_shown:${now.why}`);
        },
        // A song's take scored: tomorrow's phrases kept on this device (or that part's dropped once it went well).
        tomorrowPick(pick) {
            const rec = this.recorded;
            if (!rec?.report?.score || rec.report.score.status !== 'scored' || !this.project?.template?.id || this.project.course || this.clipTake) return;
            keepTomorrow({ projectId: this.project.id, title: shownTitle(this.project), partKey: rec.part.templatePartKey, pick });
        },
        // The ready check done (counted once a take); the plan follows its verdict (readyAt, or nearlyAt back to its days).
        readyReport(report) {
            if (!report || this.readyCountedFor === this.recorded) return;
            this.readyCountedFor = this.recorded;
            count('rr_ready_check');
            import('../stores/rehearsals.js').then((m) => m.markReady(this.project.template.id, this.recorded.part.templatePartKey, report.ready)).catch((error) => console.warn('The plan was not marked', error));
        },
        clipTake: {
            immediate: true,
            handler(on) {
                badgeHold.on = !!on; // badges wait while the choir's clip is sung and reviewed
            },
        },
        /** A guest's taste: its first phrase sung along, the invitation shown (counted once a device). */
        tasteInvite(invite) {
            if (!invite || !this.showDone) return;
            count('phrase_sung');
            if (invite !== 'ask') return;
            this.tasteAsked = true; // stays the invitation while it's on screen, though seen now
            askSeen('acct_phrase');
            askShown('acct_phrase');
        },
        /** Be the voice's pool and its invitation shown (anonymous daily counts, the review's section 5). */
        'recorded.part.takeId'(takeId, before) {
            if (takeId && takeId !== before && this.voiceTake(this.recorded?.part)) countVoice('bv_sung');
        },
        voiceInvite(now, before) {
            if (now && !before) countVoice('bv_shown');
        },
        // Game mode's ghost: your best take of this part, loaded as the part is chosen (or the song's version changes).
        ghostKeyNow: {
            async handler(now) {
                this.ghostTake = null;
                this.pendingGhost = null;
                if (!now || !game()) return;
                const kept = await (await ghostModule()).loadGhost(this.ghostWhere);
                if (this.ghostKeyNow === now) this.ghostTake = kept;
            },
            immediate: true,
        },
        // Opened again with another device's change: Just recorded holds the part as it now is.
        reloads() {
            if (!this.recorded) return;
            const part = session.parts.find((p) => p.id === this.recorded.part.id);
            if (part) this.recorded = { ...this.recorded, part };
            else this.recorded = null;
        },
        /** Just recorded's mixer mutes for its review only: leaving it, every part plays again. */
        recorded(now, before) {
            // Your first harmony line sung and kept (first week, change 5): Michael, Row's alto, once a device.
            if (now?.part?.templatePartKey === H1.partKey && this.project?.template?.id === H1.templateId && local.get(H1_DONE) !== '1') {
                local.set(H1_DONE, '1');
                count('h1_done');
            }
            // The next part of your song, sung and kept (np_done, once a visit); and any song reaching n parts sung (parts_n).
            if (now?.part?.templatePartKey && this.nextIntro?.part === now.part.templatePartKey && !this.nextIntro.done) {
                this.nextIntro = { ...this.nextIntro, done: true };
                count('np_done');
            }
            if (now && !now.waiting) this.countPartsSung();
            sessionStore.setInReview(!!now);
            if (!now) sessionStore.clearReview();
            if (now && !before && this.clipTake) this.checkChoirTake(now);
        },
        /** A phrase played through to its end counts once (each round of a loop too). */
        position(now, before) {
            this.hearVoice(now);
            if (this.heartRun && now >= this.lengthSeconds - 0.3) this.heartRun.reachedEnd = true; // By heart: sung through
            if (this.playAlong && this.playing && !this.recording && now >= 30 && before < 30) this.countPlayedSong();
            // The ladder: once the turn's last note has passed, the round is judged (once).
            if (this.onLadder && this.phase === 'turn' && !this.rungJudged) {
                const phrase = this.phraseList[this.practice.phrase];
                const last = Math.max(...this.notes.filter((n) => n.beat >= phrase.startBeat - 1e-6 && n.beat < phrase.endBeat - 1e-6).map((n) => n.beat + n.length));
                if (Number.isFinite(last) && now >= last * this.beatSeconds) {
                    this.rungJudged = true;
                    this.judgeRung();
                }
            }
            // Re-singing stops by itself a moment after the join.
            if (this.recording && session.patching && now >= session.patching.plan.to + 0.3 && !this.busy) {
                this.finishRecording();
                return;
            }
            // Hillel: the recording went on after the song ended. It stops by itself a moment after
            // the song's end and goes to the review, as Stop and keep does (the engine ends playback
            // at the end, never a recording, which has no end of its own).
            if (this.recording && !session.patching && now >= this.lengthSeconds + 0.5 && !this.busy) {
                this.finishRecording();
                return;
            }
            if (this.way !== 'parts' || !this.playing || this.recording || this.coach.step === 'own') return;
            const index = this.practice.phrase;
            const phrase = this.phraseList[index ?? -1];
            // A jump (another phrase chosen, or a seek) isn't a round heard.
            if (!phrase || index !== this.countingPhrase) {
                this.countingPhrase = index;
                this.counted = false;
                return;
            }
            const end = phrase.endSeconds - 0.08;
            if (now >= end && !this.counted) {
                this.counted = true; // once per round: the loop going round arms the next
                this.count(index);
            } else if (now < before - 0.5) {
                this.counted = false;
            }
        },
        /** On your own: a turn sung through to its end counts (Guide back on, Again or Pause don't). */
        phase(now, before) {
            if (this.way === 'parts' && before === 'turn' && now === 'listen' && this.coach.step === 'own' && this.practice.phrase !== null) this.count(this.practice.phrase);
            // The ladder judges each turn on its own: the phrase's notes start it unlit.
            if (now === 'turn' && this.onLadder) {
                const phrase = this.phraseList[this.practice.phrase];
                for (const n of this.notes) if (n.beat >= phrase.startBeat - 1e-6 && n.beat < phrase.endBeat - 1e-6) this.voice.lit.delete(n.beat);
                this.rungJudged = false;
            }
        },
        turn(now) {
            if (now && this.playing) this.say(t('sing.say.turn'));
        },
        /** Each recording of a part in this visit is the next take ("Take 2"); a part with a take starts at 2. */
        recording(now) {
            const part = now && this.parts.find((p) => p.id === this.rerecordId);
            if (part) this.takeNumbers = { ...this.takeNumbers, [part.id]: (this.takeNumbers[part.id] ?? (hasTake(part) ? 1 : 0)) + 1 };
        },
        /**
         * Said to a screen reader: the count-in starting (when there is one), then the recording,
         * never each beat. countIn is 0 through the engine's lead even without a count-in, and null
         * once the recording itself has begun.
         */
        countIn(now, before) {
            if (!this.recording) return;
            if (now !== null && before === null && this.countInBeats > 0) this.say(t('sing.say.countIn'));
            else if (now === null && before !== null) this.say(t('sing.say.recording'));
        },
        getReady(now, before) {
            if (now && !before) this.say(t('sing.say.getReady', { note: now.note }));
        },
        playing(now) {
            this.keepAwake(now);
            if (!now && this.heartRun) this.heartEnded();
            if (now) {
                this.voice = voiceFollower(); // a new run: a fresh line, nothing lit
                this.combo = 0;
                this.comboCounted = new Set();
                this.hud.clear(this.position);
            } else this.hud.clear();
        },
        /** Your turn on the lane: the mic opens (if it isn't already) so your voice can be drawn. */
        bandShown(now) {
            if (now && this.view === 'notes' && !wordsMicOn()) this.openTurnMic();
        },
        /** The same over the words and the staff (js/words-mic.js), or the view or the mode changed as it plays. */
        turnLane(now) {
            if (now && wordsMicOn()) this.hearTurn();
        },
    },
    async created() {
        // Back from making an account to share a take (Be the voice): the same take, its sheet open.
        const query = new URLSearchParams(location.search);
        const back = query.get('voice');
        // Learn the alto part (Hear yourself as a choir's page): Sing opens on that part (?part=<key>).
        const wantedPart = query.get('part');
        // A rehearsal plan's Start (js/rehearsal-plan.js, ?phrase=N with ?part=): part by part, Coach on that day's first phrase.
        const wantedPhrase = query.get('phrase');
        // Its last day, the ready check (?ready=YYYY-MM-DD): the whole part with the others, as the whole song's way.
        const readyFor = query.get('ready');
        // Your first harmony line (js/harmony-line.js): Sing opened on its alto line, with its intro.
        this.h1 = query.get('h1') === '1';
        // The next part of your song (js/next-part.js): Sing opened on the part Home named, with its intro.
        const nextFor = query.get('next') === '1' && account.config?.nextPart ? wantedPart : null;
        // A part page's Learn after its Sing it (ref=part-sung, Home's singFromLink): the whole song with the others playing.
        const sungArrival = query.get('arrival') === 'sung';
        if (back || wantedPart || wantedPhrase !== null || readyFor || sungArrival) {
            query.delete('arrival');
            query.delete('voice');
            query.delete('part');
            query.delete('phrase');
            query.delete('ready');
            query.delete('h1');
            query.delete('next');
            history.replaceState(history.state, '', location.pathname + (query.size ? `?${query}` : ''));
        }
        // The studio may have it open already (Sing from the studio): no need to load it again.
        if (session.openedId !== this.id || !session.project) await sessionStore.openSession(this.id);
        const wanted = wantedPart && session.parts.find((p) => p.templatePartKey === wantedPart);
        if (wanted && session.practice?.focus !== wanted.id) sessionStore.practise(wanted);
        const phrase = wantedPhrase === null ? null : Number(wantedPhrase);
        if (wanted && Number.isInteger(phrase) && session.phraseList[phrase]) {
            this.choose({ way: 'parts', slotId: wanted.id });
            sessionStore.selectPhrase(phrase);
        }
        if (wanted && nextFor) {
            // Over your own kept parts: the ones with your takes play, the new part's guide with them.
            const sung = session.parts.filter((p) => p.templatePartKey && p.id !== wanted.id && hasTake(p) && sessionStore.mine(p)).map((p) => p.templatePartKey);
            if (sung.length) this.nextIntro = { part: nextFor, name: this.nameOf(wanted), sung: sung.length, keep: [...sung, nextFor] };
        }
        // The song sheet's Play along: the whole song, Words view, where the chords sit over the words.
        if (tabStorage.get(PLAY_INTENT) && tabStorage.get(PLAY_INTENT) === this.project?.template?.id) {
            tabStorage.remove(PLAY_INTENT);
            this.viewPicked = true;
            this.sing({ way: 'whole', view: 'words' });
        }
        if (wanted && sungArrival) {
            this.choose({ way: 'whole', slotId: wanted.id });
            // Sing along: the others playing, your guide with you, ready to record (Listen would only play it to them).
            if (this.practice?.mode !== 'own') sessionStore.setMode('singAlong');
            this.arrivalSung = { name: this.nameOf(wanted) };
        }
        if (wanted && /^\d{4}-\d{2}-\d{2}$/.test(readyFor ?? '')) {
            this.choose({ way: 'whole', slotId: wanted.id });
            tabStorage.set('stackapella.readyCheck', JSON.stringify({ songId: session.project.template?.id, partKey: wantedPart, date: readyFor }));
        }
        // Hear yourself as a choir's 30 seconds: always the tune, with its words, in whatever octave suits them (Hillel,
        // 2026-11-22: a bass part all on "oo" left too little to hear). No chooser and no key fitting: the clip is sung
        // against the tune as written, in their own octave.
        const choirClip = session.project?.choir && !session.project.choir.requestId; // their own song's, or a join's
        const tune = choirClip && session.parts.find((p) => p.templatePartKey === tunePart(session.project.template));
        if (tune) {
            this.sing({ way: 'whole' });
            sessionStore.practise(tune);
            if (this.practice?.mode === 'own' && !hasTake(tune)) sessionStore.setMode('singAlong');
            this.choosing = false;
        }
        if (choirClip && session.project.template?.id === CLIP_TEMPLATE) loadClipTitles();
        if (choirClip) this.showWaitingTake();
        this.clipReady = true; // a choir take's way and part are set (or it has none): Sing may show it now
        // After a take with no reference pitch, with headphones: the guide sings along this time (it gives the starting note).
        // A choir take's first time sings with the guide too (ai-voice, 2026-12-03, from the funnel: failed takes outnumbered
        // songs made 4 to 1, most "We couldn't follow the tune", and takes with the guide off failed far more); once this
        // song's What you hear is kept, the singer's own choice stands.
        if (!session.project?.choir?.noHeadphones && (this.guideFix || (choirClip && !sessionStore.hearingKept()))) sessionStore.setRecordGuide(true);
        // A beta take is recorded in the studio's beta mode (the sound check, Check and send).
        if (session.project?.beta) {
            navigate(`/p/${this.id}`, { replace: true });
            return;
        }
        sessionStore.setScreen('sing');
        // Signed in to share a take (Be the voice): straight to its sheet, the take found by its part.
        const backPart = back && this.parts.find((p) => p.id === back || p.templatePartKey === back);
        if (backPart && account.me) {
            this.voicePartId = backPart.id;
            this.dialog = 'voice';
            countVoice('bv_resume');
        }
        if (this.isTemplate) sessionStore.refreshVoices();
        if (session.project?.course?.lessonId && this.isTemplate) await this.openForLesson();
        this.pickFitting().catch((error) => console.warn('The part that fits was not picked', error));
    },
    mounted() {
        // Game mode's CRT boot, once a session (game/crt.js): the class only for the boot's moment.
        if (crtOnce()) {
            this.crt = true;
            run(600, () => {}).done.then(() => (this.crt = false));
        }
        this.onKey = (event) => this.key(event);
        document.addEventListener('keydown', this.onKey);
        this.onInterrupt = () => this.interrupted();
        engine.onInterrupt = this.onInterrupt;
    },
    beforeUnmount() {
        badgeHold.on = false;
        if (this.practice?.heartPass) sessionStore.setPractice('heartPass', 0); // By heart's pass never outlives Sing
        if (this.project?.id) leftSong(this.project.id); // a unit song's visit ends when Sing does (unit-song.js)
        // A re-sung phrase on trial wasn't kept: the take goes back as it was.
        if (this.resung) sessionStore.tryTake(this.resung.outcome.part, this.resung.before);
        sessionStore.cancelResing();
        sessionStore.setInReview(false);
        document.removeEventListener('keydown', this.onKey);
        this.keepAwake(false);
        this.leaving = true;
        if (engine.onInterrupt === this.onInterrupt) engine.onInterrupt = null;
        // Back to the studio keeps the session open; anywhere else closes it.
        if (session.openedId === this.id && !(location.pathname === `/p/${this.id}`)) {
            sessionStore.closeSession();
            closeMic();
        } else if (this.playing && !this.recording) {
            sessionStore.stopPlayback();
        }
    },
    methods: {
        navigate,
        joinSyllables,
        templatePart: (slot) => sessionStore.templatePart(slot),
        setMode: (mode) => sessionStore.setMode(mode),
        nameOf(slot) {
            return slotName(slot, this.project?.template);
        },
        /** A note's name, your way (Settings: letters, solfège, numbers or none), in this song's key. */
        /** The tempo's - and +: a step slower or faster (70%, 85%, full). */
        stepTempo(direction) {
            const next = TEMPO_STEPS[Math.max(0, Math.min(TEMPO_STEPS.length - 1, this.speedIndex + direction))];
            if (next !== (this.practice.speed ?? 1)) this.setSpeed(next);
        },
        /** The line bar: to the start of a line. */
        seekLine(seconds) {
            sessionStore.seek(seconds);
        },
        /** A pitch (in the key sung) named as notes are named here. */
        pitchName(pitch) {
            return noteLabel(pitch, prefs.noteNames, this.project.key || this.project.template.key);
        },
        /** The transport's Play: part by part, the step's action on the phrase you're on (66.png). */
        transportPlay() {
            if (this.way === 'parts' && !this.playing && this.coach.step !== 'record' && !this.recorded) this.coachAction();
            else this.play();
        },
        noteName(note) {
            return noteLabel(note.pitch + (this.project.transpose || 0), prefs.noteNames, this.project.key || this.project.template.key);
        },
        /**
         * Your voice, live, on your turn and while recording (the Notes view): a reading about 30
         * times a second from the mic, at song time less the measured latency, judged as the score
         * judges it (js/livevoice.js). Nothing is scheduled here: it only reads.
         */
        hearVoice(now) {
            if (!this.turn || !engine.mic) return;
            const at = performance.now();
            if (at - (this.heardAt ?? 0) < 20) return; // about 50 readings a second, on the frame loop
            this.heardAt = at;
            const frame = engine.inputFrame();
            if (!frame) return;
            const latency = (latencyNow()) / engine.sampleRate;
            const seconds = now - latency;
            const note = this.notes.find((n) => seconds >= n.beat * this.beatSeconds && seconds < (n.beat + n.length) * this.beatSeconds);
            // Clarity hysteresis: a voice already showing stays through a borderline reading (it was
            // flashing); a new one needs a clear one. The light and the score take only clear ones.
            const reading = trackFrame(frame, engine.sampleRate, { minClarity: 0 });
            const clear = reading.hz > 0 && reading.clarity >= VOICED_CLARITY;
            this.voiced = clear || (this.voiced && reading.hz > 0 && reading.clarity >= VOICED_CLARITY - CLARITY_HOLD);
            const before = this.voice.offset ?? null;
            this.voice = follow(this.voice, { seconds, hz: clear ? reading.hz : 0, shownHz: this.voiced ? reading.hz : 0, loudness: reading.loudness }, note ? { beat: note.beat, pitch: note.pitch + (this.project.transpose || 0) } : null);
            // The words' hint, from the line's centre over the last 0.3 s (never on a vibrato).
            this.readRing(note, seconds);
            // Only this note's own readings (the last note's pitch at a step once said "a little high" on a note
            // sung true), and never on a note already lit: the hint and the lit notes judge alike.
            const from = note ? Math.max(seconds - 0.3, note.beat * this.beatSeconds) : seconds - 0.3;
            const recent = this.voice.points.filter((p) => p.seconds > from && p.alpha === 1);
            const centre = recent.length ? recent.reduce((sum, p) => sum + p.midi, 0) / recent.length : null;
            const lit = note && this.voice.lit.has(note.beat);
            const cents = note && !lit && centre !== null && seconds - recent.at(-1).seconds < 0.1 ? (centre - (note.pitch + (this.project.transpose || 0))) * 100 : null;
            this.hintState = hintStep(this.hintState, { cents, dt: 0.02 });
            // Singing in another octave is fine: said once, kindly.
            if (this.voice.offset && this.voice.offset !== before && !this.octaveSaid) {
                this.octaveSaid = true;
                this.say(this.voice.offset < 0 ? t('sing.octaveLower') : t('sing.octaveHigher'));
            }
            // The combo: notes in a row lit, starting again quietly when one goes by unlit.
            this.comboCounted ??= new Set();
            for (const n of this.notes) {
                if (this.comboCounted.has(n.beat) || seconds < (n.beat + n.length) * this.beatSeconds || seconds > (n.beat + n.length) * this.beatSeconds + 1) continue;
                this.comboCounted.add(n.beat);
                this.combo = this.voice.lit.has(n.beat) ? this.combo + 1 : 0;
                if (!effect('popups')) continue;
                const index = this.phraseOf(n)?.index ?? null;
                const milestone = comboMilestone(this.combo);
                if (milestone) this.hud.offer({ kind: 'combo', count: this.combo, phrase: index }, seconds);
                const phrase = this.phraseCleared(n);
                if (phrase !== null) this.hud.offer({ kind: 'phrase', phrase }, seconds);
                // A long note held in tune to its end, when nothing bigger was just said for it.
                const bs = this.beatSeconds;
                if (!milestone && phrase === null && this.voice.lit.has(n.beat) && heldToEnd(this.voice.points, { start: n.beat * bs, end: (n.beat + n.length) * bs, pitch: n.pitch + (this.project.transpose || 0) })) {
                    this.hud.offer({ kind: 'hold', phrase: index }, seconds);
                }
            }
            this.hud.tick(seconds);
        },
        /**
         * Tune the chord: on a note held a beat or more inside a chord, your voice against its pure
         * tuning (js/tuning.js). Read only when Sing's settings show it, and never over the speakers.
         */
        readRing(note, seconds) {
            if (!prefs.tuningMeter || this.speakers || !note || note.length < RING.held) {
                this.ring = null;
                return;
            }
            const transpose = this.project.transpose || 0;
            const chord = chordAt(this.project.template, note.beat, { focusKey: this.focusPart?.templatePartKey });
            const bs = this.beatSeconds;
            this.ring = chord ? ringReading(this.voice.points, { now: seconds, note: { start: note.beat * bs, end: (note.beat + note.length) * bs, pitch: note.pitch + transpose }, chord, transpose }) : null;
            this.ringChord = this.ring ? chordName(chord, transpose, this.project.key || this.project.template.key) : '';
        },
        /** Game mode's "Phrase clear": `n` was its phrase's last note and every note of the phrase lit; its index, else null. */
        phraseCleared(n) {
            const p = this.phraseOf(n);
            if (!p) return null;
            const notes = this.notes.filter((m) => m.beat >= p.startBeat - 1e-6 && m.beat < p.endBeat);
            if (notes.at(-1)?.beat !== n.beat) return null;
            return notes.length > 1 && notes.every((m) => this.voice.lit.has(m.beat)) ? p.index : null;
        },
        /**
         * A scored take as your ghost (game/ghost.js): a guest's is kept on the device when it beats the
         * one kept; signed in, it waits for the board to say it's your new best (ghostResult).
         */
        offerGhost(track, percent, startSeconds) {
            const where = this.ghostWhere;
            const g = ghost(); // game/ghost.js, loaded with game mode
            if (!where || !track?.hz || !game() || !g) return;
            const line = { ...g.encodeGhost(track, { startSeconds }), score: Math.round(percent), keyOffset: this.project.transpose || 0 };
            if (account.me) {
                this.pendingGhost = { where, ghost: line };
                return;
            }
            if (g.keepDeviceGhost(where, line)) this.ghostTake = line;
        },
        /** The board's answer to a take: a new best keeps its line as your ghost, with your account. */
        async ghostResult(result) {
            const pending = this.pendingGhost;
            this.pendingGhost = null;
            if (!pending || !result?.counted || !result.improved) return;
            const line = { ...pending.ghost, score: result.best };
            try {
                await (await ghostModule()).saveGhost(pending.where, line);
                if (this.ghostKeyNow === Object.values(pending.where).join(':')) this.ghostTake = line;
            } catch (error) {
                console.warn('The ghost was not kept', error);
            }
        },
        /** The phrase a note is in (its row), or null. */
        phraseOf(n) {
            return this.phraseRows.find((row) => n.beat >= row.startBeat - 1e-6 && n.beat < row.endBeat) ?? null;
        },
        /** The lane names sounding pitches (transposed already), your way. */
        laneName(midi) {
            return this.noteName({ pitch: midi - (this.project.transpose || 0) });
        },
        /** Your part sheet's Lend yours?: the Wanted voices list (Settings' Lend your voice). */
        openVoices() {
            this.dialog = null;
            navigate('/voices');
        },
        /** Whether `part`'s take could be the guide (be-the-voice.js usableTake): the call open, a library song, no voice yet. */
        voiceTake(part) {
            if (!part?.templatePartKey || !voiceAskOpen() || this.project?.beta || this.project?.course || this.project?.shared || this.project?.choir || !this.project?.template?.id) return false;
            if (!needsVoice(this.project.template.id, part.templatePartKey)) return false;
            return usableTake({
                seconds: (part.frames || 0) / (part.sampleRate || 48000),
                partSeconds: part.guideSeconds ?? 0,
                transpose: this.project.transpose || 0,
                score: this.recorded?.part?.id === part.id ? this.recorded.report?.score : null,
                bleed: !!this.recorded?.report?.bleed,
                speakers: sessionStore.onSpeakers(),
            });
        },
        /** Share it: a guest makes a free account first ("Save your alto and share it") and comes straight back to this take. */
        /** A take sung before and not sent (js/choir-take-state.js), or the one they had when they cancelled singing it again: its review. */
        showWaitingTake() {
            const part = session.parts.find((p) => p.templatePartKey === tunePart(this.project?.template) && hasTake(p));
            if (!this.clipTake || !part || !sessionStore.takeOf(part)) return;
            sessionStore.seek(0);
            this.recorded = { kind: 'slot', part, first: false, next: null, waiting: true };
        },
        /** A choir take's review opened: what's measured in the take, and what its choir will be. */
        checkChoirTake({ part, waiting }) {
            this.choirChecks = null;
            this.choirError = '';
            const samples = part ? sessionStore.takeOf(part) : null;
            if (!samples) return;
            const phrases = (this.project.template.sections ?? []).flatMap((section) => section.phrases ?? []);
            this.choirChecks = takeChecks(samples, part.sampleRate, { startSeconds: part.offsetSeconds + (part.nudgeSeconds || 0), beatSeconds: this.fullBeatSeconds, phrases });
            if (this.choirChecks.problem && !waiting) count(`choir_take_warned_${this.choirChecks.problem}`);
            stepShown('review');
            loadTemplate(this.project.choir.forTemplateId ?? this.project.template.id).then((template) => (this.choirFor = markRaw(template)), (error) => console.info("The choir's song was not read", error?.message ?? error));
            if (!account.config) loadAuthConfig().catch((error) => console.info('The settings were not loaded', error?.message ?? error));
            if (!ownChoir.data) loadOwnChoir().catch((error) => console.info('The choir was not loaded', error?.message ?? error));
        },
        /** The choir take's review: their singing alone, from where they are in it (or stopped). */
        async choirListen() {
            if (this.playing) {
                const at = this.position;
                await sessionStore.stopPlayback();
                sessionStore.seek(at);
                return;
            }
            await this.choirSeek(this.position >= this.choirTake.seconds - 0.3 ? 0 : this.position, { play: true });
        },
        async choirSeek(seconds, { play = this.playing } = {}) {
            if (!play) {
                sessionStore.seek(seconds);
                return;
            }
            sessionStore.reviewListen({ only: this.recorded?.part.id ?? null });
            await sessionStore.playFrom(seconds, { to: this.choirTake.seconds });
        },
        /** A whole-song take's clip end (the tune's stop) and its lead flag, for sendClip; nothing for a 30 seconds' take. */
        wholeTake() {
            if (!this.project.choir?.whole) return {};
            const stopBeat = clipSongs().find((song) => song.templateId === this.project.template.id)?.stopBeat ?? null;
            return { whole: true, clipSeconds: clipSecondsFor(this.project.template, stopBeat, this.fullBeatSeconds) };
        },
        /**
         * Make my choir: the take's first 30 seconds from the song's start go as this song's clip (js/own-choir.js), and the
         * choir page says what happens next. A refusal is said on the review. A take the renderer would refuse (choirChecks'
         * problem) goes only by Send it anyway.
         */
        async makeChoir(turnstileToken = null, { force = false } = {}) {
            const part = this.recorded?.part;
            const samples = part && sessionStore.takeOf(part);
            if (!samples || this.choirSending || (this.choirChecks?.problem && !force)) return;
            if (this.playing) await sessionStore.stopPlayback();
            this.choirSending = true;
            this.choirError = '';
            try {
                // Joining a friend's choir (views/choir-together.js): the 30 seconds go to the invite, and the join page says
                // what happens next; the take isn't kept, as for their own song.
                const join = joinFor(this.project.id);
                // The octave they sang in against the tune as played here (-12, 0 or +12; the server reckons their range and,
                // for an own song, a low voice's arrangement from it), and the semitones the tune was moved to start on
                // their note (the first-note step).
                const clipTranspose = this.project.choir && !this.project.choir.requestId ? this.project.transpose || 0 : 0;
                let octave = 0;
                let late = 0; // You + choir: how late the take reads against the tune, where its delay was only estimated
                try {
                    const notes = sessionStore.templatePart(part)?.guide.notes;
                    const track = notes && (await trackInWorker(samples, part.sampleRate));
                    if (track) {
                        const score = scoreTake(track, notes, { beatSeconds: this.fullBeatSeconds, startSeconds: part.offsetSeconds, transpose: this.project.transpose || 0 });
                        octave = 12 * (score.octave || 0);
                        if (this.project.choir?.whole && youChoirOn() && audio.latencyEstimated && Math.abs(score.entryMs ?? 0) > 20) late = Math.max(-150, Math.min(150, score.entryMs)) / 1000;
                    }
                } catch (error) {
                    console.warn('The octave sung was not read; the written one stands', error);
                }
                if (join) {
                    // Tune first (the coordinator, 2026-11-22): the take stays on this device, and the yes comes next with
                    // exactly the parts a voice like theirs sings.
                    keepJoinClip(join.token, { samples: samples.slice(), sampleRate: part.sampleRate, startSeconds: part.offsetSeconds + (part.nudgeSeconds || 0), partKey: part.templatePartKey, clipTemplateId: this.project.template.id, clipTranspose, guide: !this.project.choir?.noHeadphones, octave, projectId: this.project.id });
                    navigate(`/choir/join/${encodeURIComponent(join.token)}?sung=1`);
                    return;
                }
                // The voice-capture take for another song's choir (`forTemplateId`): the clip names its template; the
                // project was only for the take, so it goes once sent (the server keeps only the voice made from it).
                const forId = this.project.choir?.forTemplateId ?? null;
                const request = await sendClip({ templateId: forId ?? this.project.template.id, clipTemplateId: forId ? this.project.template.id : null, clipTranspose: forId ? clipTranspose : 0, transpose: this.project.choir?.flown ? choirKey(clipTranspose) : 0, guide: !this.project.choir?.noHeadphones, octave: forId ? octave : null, ...this.wholeTake(), partKey: part.templatePartKey, samples, sampleRate: part.sampleRate, startSeconds: part.offsetSeconds + (part.nudgeSeconds || 0) - late, turnstileToken });
                if (forId) count('choir_take_sent');
                if (this.project.choir?.flown) choirAskedFrom(request.id, this.project.choir.flown); // a flight of Fly the Song: its notice goes back there
                tabStorage.remove(CHOIR_FIX); // sent: the fix was for this take
                tabStorage.remove('stackapella.choirFromSite');
                if (forId) {
                    const projectId = keptTake(this.project) ? this.project.id : null; // an older one is a song of theirs: it stays
                    navigate(`/t/${encodeURIComponent(forId)}/choir`);
                    const { deleteProject } = await import('../stores/projects.js');
                    if (projectId) await deleteProject(projectId).catch((error) => console.warn('The take was not removed', error));
                    return;
                }
                this.project.choir = { ...this.project.choir, requestId: request.id };
                await sessionStore.persist(async () => {});
                // The take was only for making the choir (the server keeps only the voice made from it): it isn't kept here
                // either, once the project has the request saved (persist only warns when a save fails).
                const db = await import('../db.js');
                if ((await db.get('projects', this.project.id))?.choir?.requestId === request.id) await sessionStore.clearTakeOf(part);
                navigate(`/t/${encodeURIComponent(this.project.template.id)}/choir`);
            } catch (error) {
                console.warn('The choir clip did not send', error);
                // One of their own songs not in the account yet answers not_found: it's still saving.
                this.choirError = choirRefusal(error, { own: true });
            } finally {
                this.choirSending = false;
            }
        },
        voiceShare() {
            const part = this.recorded?.part;
            if (!part) return;
            countVoice(`bv_share_tap:${account.me ? 'member' : 'guest'}`);
            if (!account.me) {
                navigate(`${signUpFor('voice', `/p/${this.id}/sing?voice=${encodeURIComponent(part.id)}`)}&part=${encodeURIComponent(this.nameOf(part))}`);
                return;
            }
            this.voicePartId = part.id;
            this.dialog = 'voice';
        },
        /** Not now: that part, 14 days. */
        voiceLater() {
            const part = this.recorded?.part;
            if (!part) return;
            later(this.project.template.id, part.templatePartKey);
            this.voiceAt++;
        },
        /** The take as the part's guide (Share it in Be the voice's sheet): sent with the agreement's version and the credit. */
        async sendVoice({ credit, agreementVersion, adult }) {
            return sendVoiceTake(this.voicePart, { project: this.project, credit, agreementVersion, adult });
        },
        async chooseVoice(voice) {
            if (this.focusPart) await sessionStore.setVoice(this.focusPart, voice);
        },
        /**
         * Back to where Sing was opened from: the home, the studio or a lesson. Opened cold (a link,
         * a reload), a lesson's song goes to its lesson and any other to the home.
         */
        leave() {
            if (this.recording) return;
            if (this.clipTake) {
                // A choir's take: the choir's page (or the invite's) it was started from.
                const join = joinFor(this.project.id);
                goBack(join ? `/choir/join/${encodeURIComponent(join.token)}` : `/t/${encodeURIComponent(this.project.choir.forTemplateId ?? this.project.template.id)}/choir`);
                return;
            }
            goBack(this.project?.course ? `/learn/${this.project.course.lessonId}` : '/');
        },
        /**
         * Opened from a lesson's song step (Hillel's "Both", 2026-11-11; the free course's 4-words had 12 starts and 1
         * finish): no chooser and no part picker. The step's part, part by part, on Sing along with its first phrase
         * ready to play (a use step), or on Record (a record step). A step that can't be found opens Sing as usual.
         */
        async openForLesson() {
            const lessonId = this.project.course.lessonId;
            this.lessonOpening = true;
            try {
                // A unit's song (unit-song.js), opened from the unit's end: its part, straight in Sing along.
                if (this.project.course.unitSong) {
                    const slot = this.parts.find((p) => p.templatePartKey && p.templatePartKey === this.project.course.partKey) ?? this.focusPart;
                    if (!slot) return;
                    if (this.focusPart?.id !== slot.id) sessionStore.practise(slot);
                    this.sing({ way: 'parts', fitSaid: true, keyChosen: true }); // fitted to the singer when it was made
                    this.lessonStep = { kind: 'use', unitSong: true };
                    await this.setStep('singAlong');
                    this.readied = 0;
                    return;
                }
                await loadLearning();
                let entry = findLesson(lessonId);
                if (!entry) {
                    await loadPlusCourses();
                    entry = findLesson(lessonId);
                }
                const songId = this.project.template?.id;
                const step = (entry?.lesson.steps ?? []).find((s) => (s.kind === 'use' || s.kind === 'record') && (s.template ?? s.courseSong?.replace(/^.*\/|\.json$/g, '')) === songId);
                if (!step) return;
                const key = step.part === 'all' ? null : [step.part].flat()[0];
                const slot = this.parts.find((p) => p.templatePartKey && p.templatePartKey === key) ?? this.focusPart ?? this.parts.find((p) => p.templatePartKey);
                if (!slot) return;
                if (this.focusPart?.id !== slot.id) sessionStore.practise(slot);
                this.sing({ way: 'parts', fitSaid: true, keyChosen: true }); // the lesson fitted the key when it made the song
                this.lessonStep = step;
                await this.setStep(step.kind === 'record' ? 'record' : 'singAlong');
                if (step.kind !== 'record') this.readied = step.phrases?.[0] ?? 0;
            } catch (error) {
                console.warn("The lesson's step was not read: Sing opens as usual", error);
            } finally {
                this.lessonOpening = false;
            }
        },
        /** Back to the lesson, its step done: what was sung saved first, so the lesson's Finish is ready when it opens. */
        async backToLesson() {
            if (this.playing) await sessionStore.stopPlayback();
            await sessionStore.persist(async () => {});
            goBack(`/learn/${this.project.course.lessonId}`);
        },
        /** The studio, to mix, edit and export: one tap from Sing, never where leaving Sing lands by itself. */
        openStudio() {
            if (this.recording) return;
            navigate(`/p/${this.id}`);
        },
        /**
         * Under Done for today, the plan's next day: "Next in your plan: Thursday · Phrases 3 to 4" ("· one run-through" once
         * it's ready), or with only the rehearsal left, its day ("Thursday, 4 days to rehearsal").
         */
        planNextLine(plan, ready = false) {
            const day = dayAfter(plan);
            const weekday = (date) => formatDate(localDate(date), { weekday: 'long' });
            // Ready already (the ready check said so): no phrases to list, one run-through before the rehearsal.
            if (ready && day) return t('sing.review.planNext', { line: t('rehearse.homeLine', { when: weekday(day.date), what: t('sing.review.runThrough') }) });
            if (day) {
                const what = day.whole ? t('rehearse.whole') : day.phrases[0] === day.phrases[1] ? t('rehearse.phrase', { n: formatNumber(day.phrases[0] + 1) }) : t('rehearse.phrases', { from: formatNumber(day.phrases[0] + 1), to: formatNumber(day.phrases[1] + 1) });
                return t('sing.review.planNext', { line: t('rehearse.homeLine', { when: weekday(day.date), what }) });
            }
            const left = daysLeft(plan);
            if (left <= 0) return t('rehearse.whenToday');
            return left === 1 ? t('rehearse.whenTomorrow', { day: weekday(plan.date) }) : t('rehearse.when', { day: weekday(plan.date), days: formatNumber(left) });
        },
        /** Keep it (the part came with the song): back to the plan, or to where they came from (the group, Home). */
        keepCame() {
            if (this.recording || !this.cameFor) return;
            count(`came_keep:${this.cameFor.why}`);
            if (this.cameFor.why === 'plan') navigate(`/rehearse/${encodeURIComponent(this.project.template.id)}/${encodeURIComponent(this.recorded.part.templatePartKey)}`);
            else this.leave();
        },
        /** Rehearsing this soon? The part's rehearsal plan (asks the day when there's none yet). */
        rehearse() {
            navigate(`/rehearse/${encodeURIComponent(this.project.template.id)}/${encodeURIComponent(this.focusPart?.templatePartKey ?? '')}`);
        },
        sing(fields) {
            this.practice.sing = { ...(this.practice.sing ?? {}), ...fields };
            sessionStore.savePractice();
        },
        /** A part picked while your range isn't known: its range (in the key sung) is kept as yours, so nothing asks again. */
        keepPicked(slot) {
            const range = sessionStore.templatePart(slot)?.range;
            const transpose = this.project.transpose || 0;
            if (range) pickRange(range.low + transpose, range.high + transpose).catch((error) => console.error('The part picked was not kept as your range', error));
        },
        choose({ way, slotId }) {
            const slot = this.parts.find((p) => p.id === slotId);
            this.sing({ way });
            sessionStore.practise(slot);
            this.fitKey(slot).then((real) => {
                if (real) toast(t(FIT_WORDS.real, { part: this.nameOf(slot) }), { seconds: 3 });
                this.keepPicked(slot);
            }).catch((error) => console.error('The key that fits was not found', error));
            if (way === 'whole' && this.practice.mode === 'own' && !hasTake(slot)) sessionStore.setMode('singAlong');
            this.choosing = false;
            this.recorded = null;
        },
        /**
         * Hillel: once your range is known, a song opens on the part that fits it (with the key that
         * fits, when it may move), said once; the header's chip changes it. The part picker only asks
         * when the range isn't known, or no part fits even with the key moved (said why). A new singer
         * gets the melody first, in their own octave (dsp.js suggestPart; "Melody first").
         */
        async pickFitting() {
            if (!this.isTemplate || this.focusPart || this.practice.sing?.fitSaid) return;
            await loadLearning();
            const range = learning.progress.range;
            if (!range || range.high - range.low < FIT_SPAN || this.focusPart) return;
            const choices = this.partChoices.filter((c) => c.range);
            const melodyFirst = await newSinger({ projectId: this.project.id, templateId: this.project.template?.id, me: account.me?.id ?? null }).catch(() => false);
            if (this.focusPart) return; // chosen while it was worked out
            const parts = choices.map((c) => {
                const part = sessionStore.templatePart(c.slot);
                return { key: c.slot.id, range: c.range, melody: !!part?.melody, notes: part?.guide?.notes };
            });
            const best = suggestPart(range, parts, { melodyFirst });
            this.sing({ fitSaid: true });
            if (!best) return;
            // Never asked again once the range is known: the closest part when none fits (said so).
            const slot = choices.find((c) => c.slot.id === best.part.key).slot;
            sessionStore.practise(slot);
            // Melody first, counted: how often the part suggested is the melody, and (selectPart) changed.
            count(best.part.melody ? 'sug_melody' : 'sug_part');
            this.fitSuggestion = { id: slot.id, switched: false };
            const real = await this.fitKey(slot);
            const words = real ? FIT_WORDS.real : !best.fits ? FIT_WORDS.closest : best.octave < 0 ? FIT_WORDS.lower : best.octave > 0 ? FIT_WORDS.higher : FIT_WORDS.fits;
            toast(t(words, { part: this.nameOf(slot) }), { seconds: best.fits || real ? 3 : 6 }); // a passing word: gone before the next screen
        },
        /** Lower or Higher (128.png): the whole song a semitone, guides, chords and scoring with it. */
        moveKey(direction) {
            const transpose = Math.max(-KEY_STEPS, Math.min(KEY_STEPS, (this.project.transpose || 0) + direction));
            this.sing({ keyChosen: true });
            if (transpose === (this.project.transpose || 0)) return;
            this.project.transpose = transpose;
            sessionStore.changeKey();
        },
        /**
         * Learning a part starts in the key that fits your range (the course's, or a range check's),
         * once per song and only before anything's recorded in it; Lower and Higher move it from there.
         */
        async fitKey(slot) {
            if (this.practice.sing?.keyChosen || !this.keyMovable) return false;
            this.sing({ keyChosen: true });
            await loadLearning();
            const range = learning.progress.range;
            const part = sessionStore.templatePart(slot)?.range;
            if (!range || !part || range.high - range.low < FIT_SPAN) return false;
            // A part with a real voice keeps the song's own key when the range covers all of it (real-key.js);
            // true, so the line says so.
            if (await realKeyFit(this.project.template, slot.templatePartKey, range)) {
                if ((this.project.transpose || 0) !== 0) {
                    this.project.transpose = 0;
                    sessionStore.changeKey();
                }
                return true;
            }
            // In the octave the part fits (an octave down, say), else the closest key.
            const { transpose } = octaveFit(range, part) ?? suggestTranspose(range, part);
            if (transpose === (this.project.transpose || 0)) return false;
            this.project.transpose = transpose;
            sessionStore.changeKey();
            return false;
        },
        useRange({ transpose, partId }) {
            this.sing({ keyChosen: true });
            this.dialog = null;
            if ((this.project.transpose || 0) !== transpose) {
                this.project.transpose = transpose;
                sessionStore.changeKey();
            }
            this.suggested = this.parts.find((p) => p.templatePartKey === partId)?.id ?? null;
        },
        /** The part sheet's Phrase by phrase or Whole song; a way kept for every time (Settings) follows it. */
        switchWay(way) {
            this.dialog = null;
            this.sing({ way });
            if (prefs.singWay) prefs.singWay = way;
        },
        setView(view) {
            // Chosen here: the stage shows it at once, playing or not (Hillel), in place of the phrase picture.
            this.viewPicked = true;
            this.sing({ view });
        },
        selectPart(slotId) {
            if (this.recording) return;
            const slot = this.parts.find((p) => p.id === slotId);
            if (this.fitSuggestion && !this.fitSuggestion.switched && slotId !== this.fitSuggestion.id) {
                this.fitSuggestion.switched = true;
                count('sug_switch');
            }
            sessionStore.practise(slot);
            // This song's part only: a known range stays as it is.
            if (slot) this.keepPicked(slot);
            this.recorded = null;
        },
        /** Hear it first: the line's phrase with only the tune and the alto sounding (their take, else the guide). */
        /** Hear it first: only the parts in `keep` (change 5's tune and alto by default) over the phrase at `phraseIndex`. */
        async hearItFirst(keepKeys = [H1.tuneKey, H1.partKey], phraseIndex = H1.phrase) {
            const keep = new Set(keepKeys);
            for (const part of session.parts) {
                const off = session.hearing.off.includes(part.id);
                if (off !== !keep.has(part.templatePartKey)) sessionStore.toggleHearing(part.id);
            }
            const phrase = session.phraseList[phraseIndex];
            if (phrase) await sessionStore.playFrom(phrase.startSeconds, { to: phrase.endSeconds });
            this.h1Heard = true;
        },
        /** A song reaching 2 to 8 of its parts sung by you, counted once a song at each number (parts_n:<n>). */
        countPartsSung() {
            const id = this.project?.id;
            if (!id || !this.project.template?.id) return;
            const sung = new Set(session.parts.filter((p) => p.templatePartKey && hasTake(p) && sessionStore.mine(p)).map((p) => p.templatePartKey)).size;
            const key = `stackapella.partsSung.${id}`;
            const counted = Number(local.get(key) || 0);
            const kind = partsCountKind(sung);
            if (!kind || sung <= counted) return;
            local.set(key, String(sung));
            count(kind);
        },
        /** The ready check's phrase to go over: Coach on it, part by part (the review closes). */
        readyPhrase(index) {
            const part = this.recorded?.part;
            if (!part) return;
            this.choose({ way: 'parts', slotId: part.id });
            sessionStore.selectPhrase(index);
        },
        async play() {
            this.recorded = null;
            // On your own: the mic before the song, never over it (on an iPhone it can stop what's playing a moment).
            if (wordsMicOn() && !this.playing && this.practice.mode === 'own' && this.wordsLane) {
                if (this.micAsking) return;
                this.micAsking = true;
                await this.hearTurn().finally(() => (this.micAsking = false));
                if (this.leaving || this.playing) return;
            }
            await sessionStore.togglePlay();
        },
        /** The mic for your turn, unless this tab has said no; a no is kept, and the song goes on without it. */
        async hearTurn() {
            if (engine.mic || micRefused()) return;
            if (!(await this.openTurnMic()) && !this.leaving) refuseMic();
        },
        /** Opens the mic for the live line: whether it opened. */
        async openTurnMic() {
            if (engine.mic) return true;
            try {
                return !!(await openMic());
            } catch (error) {
                console.warn('No mic for the live line', error);
                return false;
            }
        },
        async loop() {
            // Your choice from now on, for this song: a phrase played never turns it back on (Hillel).
            this.practice.loopChosen = true;
            first('f_practice');
            if (this.practice.phrase === null || this.practice.phrase === undefined) {
                const index = this.phraseList.findIndex((p) => this.position >= p.startSeconds && this.position < p.endSeconds);
                sessionStore.selectPhrase(Math.max(0, index));
            }
            await sessionStore.toggleLoop();
        },
        /** Session settings' Reset: Words, full speed, no chords, and the singing settings as they start. */
        async resetSettings() {
            this.setView('words');
            if ((this.practice.speed ?? 1) !== 1) await this.setSpeed(1);
            if (this.practice.chords) await this.setChords(false);
            if ((this.practice.drone ?? 'off') !== 'off') await this.setDrone('off');
            Object.assign(prefs, { noteNames: 'letters', keyboard: true, showOthers: true, shortcuts: true, tuningMeter: false });
            sessionStore.resetHearing();
        },
        /** N: the next phrase, ready (it plays with Play). */
        nextPhrase() {
            if (!this.phraseList.length) return;
            // The last phrase that has started (in a rest, the one just sung), then the one after it.
            const now = this.way === 'parts' && !this.playing ? this.here : this.phraseList.findLastIndex((p) => this.position >= p.startSeconds - 1e-6);
            const next = Math.min(this.phraseList.length - 1, now + 1);
            if (this.way === 'parts' && !this.playing) this.readied = next;
            sessionStore.selectPhrase(next);
        },
        /** Your syllable at a beat ("maz"), for naming a note when note names are off. */
        syllableAt(beat) {
            const s = this.focusLines.flatMap((l) => l.syllables).find((x) => !x.borrowed && Math.abs(x.beat - beat) < 1e-6);
            return s ? s.text.replace(/-$/, '') : '';
        },
        /** M: your guide off (on your own) or back on (sing along). */
        muteGuide() {
            sessionStore.setMode(this.practice.mode === 'own' ? 'singAlong' : 'own');
        },
        async setChords(on) {
            if (on) await sessionStore.ensureChords(); // rendered now, the first time they're wanted
            sessionStore.setPractice('chords', on);
        },
        /** A drone to tune against (docs/tune-chord-plan.md): Off, Key note or The chord. */
        async setDrone(mode) {
            if (mode !== 'off') await sessionStore.ready();
            await sessionStore.setDrone(mode);
        },
        /** What you hear's toggles. Yours is your guide: on in On your own means Sing along (as Guide back on was). */
        async toggleHearing(id) {
            if (id !== this.focusPart?.id) return sessionStore.toggleHearing(id);
            if (this.recording) return sessionStore.setRecordGuide(!session.hearing.recordGuide);
            if (this.practice.mode !== 'own') return sessionStore.toggleHearing(id);
            if (session.hearing.off.includes(id)) sessionStore.toggleHearing(id);
            // The coach's turn mutes your guide in the engine: the phrase starts again with it.
            const replay = this.way === 'parts' && this.playing;
            if (replay) await sessionStore.stopPlayback();
            sessionStore.setMode('singAlong');
            if (replay) await this.playPhrase(this.here);
        },
        setGuideLevel(level) {
            sessionStore.setGuideLevel(level);
        },
        setPracticeValue(field, value) {
            sessionStore.setPractice(field, value);
        },
        async setChordsSound(sound) {
            await sessionStore.setChordsSound(sound);
        },
        async setSpeed(speed) {
            if (speed < 1) first('f_practice');
            if (this.practice.ladder) sessionStore.setPractice('ladder', false); // a speed chosen by hand ends the ladder
            await sessionStore.setSpeed(speed);
        },
        /**
         * Build up to speed (the tempo ladder): it starts at 70%, and on your own, on a looped phrase,
         * each round you sing cleanly (80% of its notes lit) goes up 5% at the round's end, to full
         * speed; a round that isn't clean stays where it is, never lower. The next speed renders ahead.
         */
        async setLadder(on) {
            sessionStore.setPractice('ladder', on);
            if (!on) return;
            first('f_practice');
            await sessionStore.setSpeed(sessionStore.LADDER.start);
            this.readyNextRung();
        },
        readyNextRung() {
            const next = sessionStore.nextRung(this.practice.speed ?? 1);
            if (next) sessionStore.renderAtSpeed(next);
        },
        /** Your turn on the ladder is over (its last note passed): clean, and the next speed starts at the turn's end. */
        judgeRung() {
            const phrase = this.phraseList[this.practice.phrase];
            const notes = this.notes.filter((n) => n.beat >= phrase.startBeat - 1e-6 && n.beat < phrase.endBeat - 1e-6);
            if (!notes.length) return;
            const lit = notes.filter((n) => this.voice.lit.has(n.beat)).length / notes.length;
            if (lit < LADDER_CLEAN || !sessionStore.nextRung(this.practice.speed ?? 1)) return;
            const end = engine.passEnd();
            if (end === null || !sessionStore.climb(end)) return; // not ready, or too late: the next round tries again
            const percent = Math.round((this.practice.speed ?? 1) * 100);
            const words = percent >= 100 ? t('sing.ladder.upToSpeed') : t('sing.ladder.up', { percent });
            toast(words);
            this.say(words);
            this.readyNextRung();
        },
        firstNote() {
            sessionStore.startingNote();
        },
        async playPhrase(index) {
            this.readied = null;
            if (this.way === 'parts') {
                const step = this.coach.step;
                sessionStore.setMode(step === 'singAlong' ? 'singAlong' : 'listen');
            }
            sessionStore.selectPhrase(index);
            // A phrase loops until you turn Loop off; after that it plays once, and Loop stays off.
            const phrase = this.phraseList[index];
            if (!phrase) console.info('Play phrase: no such phrase'); // each way that plays nothing says why (console only)
            else if (this.practice.loopChosen && !this.practice.loop) await sessionStore.playFrom(phrase.startSeconds, { to: phrase.endSeconds });
            else if (!this.practice.loop) await sessionStore.toggleLoop();
            else if (!this.playing) await sessionStore.togglePlay();
            else console.info('Play phrase: already playing');
        },
        async repeatPhrase(index) {
            // On your own: back to your own mode first (Hear it or Guide back on may have left another).
            if (this.way === 'parts' && this.coach.step === 'own') sessionStore.setMode('own');
            sessionStore.selectPhrase(index);
            await sessionStore.listenThenRepeat();
        },
        nextStep,
        count(index) {
            const key = this.focusPart.templatePartKey;
            this.practice.progress = { ...(this.practice.progress ?? {}), [key]: practised(this.coach, index) };
            sessionStore.savePractice();
        },
        /** A step: its mode for your part, and its counts afresh. Record hands over to recording. */
        async setStep(step) {
            if (!step) return;
            this.readied = null;
            if (this.playing) await sessionStore.stopPlayback();
            const key = this.focusPart.templatePartKey;
            this.practice.progress = { ...(this.practice.progress ?? {}), [key]: toStep(this.coach, step) };
            sessionStore.savePractice();
            this.celebrated = null;
            this.heartCard = null;
            if (this.practice.heartPass) sessionStore.setPractice('heartPass', 0);
            sessionStore.selectPhrase(null);
            if (step === 'listen') sessionStore.setMode('listen');
            else if (step === 'singAlong') sessionStore.setMode('singAlong');
            else if (step === 'own') sessionStore.setMode('own');
            this.say(t('sing.say.step', { step: t(`sing.coach.step.${step}`) }));
        },
        /** The step's big action, on the phrase you're on. */
        coachAction() {
            const step = this.coach.step;
            this.readied = null; // played now: from here the path goes on by itself
            if (step === 'record') this.recordPart();
            else if (step === 'heart') this.singHeart(Math.min(HEART_PASSES, this.heartPasses + 1));
            else if (step === 'own') this.repeatPhrase(this.here);
            else this.playPhrase(this.here);
        },
        /** The taste's Keep going: a free account, then back here on the whole song (projects.js wholeSong). */
        tasteSignUp() {
            if (this.tasteInvite === 'ask') askYes('acct_phrase');
            navigate(signUpFor('phrase', `/p/${this.id}/sing`));
        },
        /** Not now: put away (the ledger), and the phrase goes on to the next step. */
        tasteNotNow() {
            askNotNow('acct_phrase');
            askNot('acct_phrase');
            this.tasteAsked = false;
            this.setStep(nextStep(this.coach.step));
        },
        /**
         * A By heart pass (docs/by-heart-plan.md): the whole part with the other parts singing, your guide at Sing along's mode
         * as the pass has it (practice.heartPass: quieter, first notes only, off), from the start. Pass 2's first notes are set
         * on the audio clock (engine.gainWindows) once the play is placed.
         */
        async singHeart(pass) {
            this.heartCard = null;
            if (pass === 1 && !this.heartPasses) count('bh_start');
            first('f_practice'); // the experiments' features used: a practice tool (By heart, a loop, slower, the tempo ladder)
            if (this.playing) await sessionStore.stopPlayback();
            sessionStore.selectPhrase(null);
            sessionStore.setMode('singAlong');
            sessionStore.setPractice('heartPass', pass);
            this.heartRun = { pass, reachedEnd: false };
            this.say(t('sing.heart.pass', { n: pass, total: HEART_PASSES }) + '. ' + t(['sing.heart.hint1', 'sing.heart.hint2', 'sing.heart.hint3'][pass - 1]));
            await sessionStore.playFrom(0);
            if (pass === 2 && this.playing) engine.gainWindows(guideId(this.focusPart.id), this.firstNoteWindows());
        },
        /** Each phrase's first note of your part, in project seconds, a little either side (a recorded guide breathes in). */
        firstNoteWindows() {
            const margin = 0.06;
            return this.phraseList
                .map((p) => this.notes.find((n) => n.beat >= p.startBeat - 1e-6 && n.beat < p.endBeat - 1e-6))
                .filter(Boolean)
                .map((n) => ({ from: Math.max(0, n.beat * this.beatSeconds - margin), to: (n.beat + n.length) * this.beatSeconds + margin }));
        },
        /** A pass stopped: sung through to the end, it's kept and counted, and its card says how many notes lit. */
        heartEnded() {
            const run = this.heartRun;
            this.heartRun = null;
            sessionStore.setPractice('heartPass', 0);
            if (!run.reachedEnd) return;
            const total = this.notes.length;
            const lit = this.notes.filter((n) => this.voice.lit.has(n.beat)).length;
            count(`bh_pass:${run.pass}`);
            if (run.pass === HEART_PASSES) count('bh_done');
            const key = this.focusPart.templatePartKey;
            const heart = { pass: Math.max(this.heartPasses, run.pass), ...(run.pass === HEART_PASSES ? { doneAt: Date.now() } : this.coach.heart?.doneAt ? { doneAt: this.coach.heart.doneAt } : {}) };
            this.practice.progress = { ...(this.practice.progress ?? {}), [key]: { ...this.coach, heart } };
            sessionStore.savePractice();
            this.heartCard = { pass: run.pass, lit, total };
            this.say(run.pass === HEART_PASSES ? t('sing.heart.done') : t('sing.heart.lit', { lit, total }));
        },
        onceMore() {
            this.celebrated = `${this.focusPart.id}:${this.coach.step}`;
            // Once more, as the step does it: on your own that's listen then repeat.
            if (this.coach.step === 'own') this.repeatPhrase(0);
            else this.playPhrase(0);
        },

        // ---- Recording ----

        /**
         * An AI choir's take: headphones or not was chosen on its start screen, so Record doesn't ask again. That answer is
         * this take's only (kept with its project): No plays nothing, and leaves the device's own setting as it was.
         */
        headphonesAnswered() {
            const none = this.clipTake ? this.project.choir.noHeadphones : undefined;
            if (typeof none !== 'boolean') return false;
            if (!none && audio.route === 'speakers') chooseRoute('wired'); // they've just said they're wearing some
            return true;
        },

        /** Records your part from the start (the pickup included), after the usual setup. */
        recordPart() {
            if (this.recording) {
                this.recordOrStop();
                return;
            }
            if (!this.focusPart) return;
            this.takeNote = '';
            this.recorded = null;
            this.rerecordId = this.focusPart.id;
            this.position = 0;
            this.recordOrStop();
        },
        /** The recording stage's Start over: this take goes (nothing kept) and the same part records again, counted in. */
        async startOver() {
            if (!this.recording || this.busy) return;
            await sessionStore.dropRecording();
            await this.recordOrStop();
        },
        /** The choir take's Cancel: this take goes (nothing kept), back to the screen it started from. */
        async choirCancel() {
            if (!this.recording || this.busy) return;
            await sessionStore.dropRecording();
            this.rerecordId = null;
            sessionStore.seek(0);
            this.showWaitingTake(); // singing it again, given up: the take they had is still theirs
        },
        /** The choir take's quiet other way: the tune from its start, or stopped. */
        async choirHear() {
            if (this.playing) {
                await sessionStore.stopPlayback();
                sessionStore.seek(0);
                return;
            }
            sessionStore.setMode('singAlong');
            await sessionStore.playFrom(0);
        },
        /**
         * The tune in their headphones while they sing (screen 2a's one switch), or nothing at all: this take's answer, kept as
         * the start screen keeps it. With nothing playing the whole song isn't sung (a take sung by eye drifts from the choir
         * made around it): its opening, in the same key, takes its place.
         */
        async choirTune(on) {
            const none = !on;
            rememberHeadphones(none ? 'no' : 'yes');
            clipPick.noHeadphones = none;
            if (this.playing) await sessionStore.stopPlayback();
            const old = this.project;
            if (none && old.choir.whole) {
                const { deleteProject, startFromTemplate } = await import('../stores/projects.js');
                const song = clipSongs().find((clip) => clip.templateId === old.template.id);
                const focusKey = tunePart(old.template);
                const next = await startFromTemplate(await clipTemplate(song ?? { templateId: old.template.id, stopBeat: null }), { transpose: old.transpose || 0, keyChosen: true, focusKey, choir: { ...old.choir, whole: false, noHeadphones: true } });
                const id = old.id;
                navigate(`/p/${next.id}/sing?part=${encodeURIComponent(focusKey)}`, { replace: true });
                await deleteProject(id).catch((error) => console.warn('The earlier take was not removed', error));
                return;
            }
            this.project.choir = { ...old.choir, noHeadphones: none };
            if (!none) sessionStore.setRecordGuide(true);
            await sessionStore.persist(async () => {});
        },
        async interrupted() {
            if (this.recording && !this.busy) await this.finishRecording({ interrupted: true });
            else if (this.playing && !this.recording) await sessionStore.stopPlayback();
        },
        /** Stops recording; Just recorded shows what's next (or a re-sung phrase, on trial). */
        async finishRecording(options) {
            const outcome = await sessionStore.finishRecording(options);
            if (outcome.kind === 'patch') {
                this.showResung(outcome);
                return;
            }
            if (outcome.kind === 'short') {
                if (this.clipTake) this.takeNote = t('ownChoir.take.stopped');
                else if (outcome.interrupted) toast(t('studio.stoppedBeforeStart'));
                return;
            }
            if (outcome.kind === 'silent') {
                if (this.clipTake) this.takeNote = t('ownChoir.take.silent');
                else toast(t('studio.silentTake'), { tone: 'error', seconds: 12 });
                return;
            }
            if (outcome.interrupted) toast(t('studio.takeKept', { time: formatTime(outcome.upTo) }), { seconds: 12 });
            this.lined = null;
            this.recorded = outcome;
            // A take from a part page's Sing it arrival (item 1's measure), counted once, anonymous.
            if (this.arrivalSung && !this.arrivalSung.counted) {
                this.arrivalSung = { ...this.arrivalSung, counted: true };
                count('ps_take');
            }
            if (outcome.kind === 'slot' && sessionStore.templatePart(outcome.part)) this.keepLeftOff(outcome);
            // Played and sung (Play along): stars, the bleed check and the score are off, since a voice can't be told from
            // strings; the take is marked played and goes up with no scores.
            if (this.playedNow && outcome.part) {
                sessionStore.updatePart(outcome.part, { playedTakes: [...(outcome.part.playedTakes ?? []), outcome.part.takeId].filter(Boolean).slice(-20), scoring: null });
                this.recorded = { ...outcome, report: { played: true } };
                count('pa_take');
                this.playedNow = false;
                return;
            }
            if (outcome.kind === 'slot' && sessionStore.templatePart(outcome.part)) this.scoreRecorded(outcome.part, outcome.previousScore);
            else if (outcome.part) sessionStore.updatePart(outcome.part, { scoring: null }); // nothing to work out: it goes up now
        },
        /** A song part's take (not a lesson's song): its next phrase, for week one's Today line on a later day (js/left-off.js). */
        keepLeftOff(outcome) {
            const key = outcome.part.templatePartKey;
            if (!key || this.project?.course || this.project?.beta) return;
            const ends = session.phraseList.map((p) => p.endSeconds);
            songSung(this.project.id, key, nextPhrase({ phrase: session.practice?.phrase ?? null, ends, upTo: outcome.upTo ?? 0 }));
        },
        /**
         * How it went: the take scored in the background (the pitch tracked in a worker), against
         * last time and the phrases' bests; the summary is kept with the part (and goes up with it).
         */
        async scoreRecorded(part, previous = null) {
            this.recorded = { ...this.recorded, report: { score: null, track: null, change: null, improved: [] } };
            const samples = sessionStore.takeOf(part);
            const notes = sessionStore.templatePart(part)?.guide.notes;
            if (!samples || !notes) return;
            // What the score needs from the open song, read now: the singer can leave Sing (back to a lesson) while the
            // pitch is tracked, and the song closes behind them (Sentry, 2026-11-16).
            const project = this.project;
            const practice = session.practice;
            const where = this.ghostWhere;
            const beatSeconds = this.fullBeatSeconds;
            const phrases = this.reportPhrases;
            const startSeconds = part.offsetSeconds + (part.nudgeSeconds || 0);
            const key = part.templatePartKey;
            const takeId = (await db.get('parts', part.id))?.takeId ?? null; // the take this report is about
            try {
                const track = await trackInWorker(samples, part.sampleRate);
                const score = scoreTake(track, notes, { beatSeconds, startSeconds, transpose: project.transpose || 0, phrases, timing: audio.latencyEstimated ? 'estimated' : 'measured' });
                // The other parts heard in the mic (no headphones): said calmly, and the take doesn't count.
                const bleed = bleedCheck(samples, part.sampleRate, { notes, beatSeconds, startSeconds, track });
                const summary = scoreSummary(score);
                const change = bleed ? null : sinceLast(previous, summary);
                const { bests, improved } = phraseBests(practice?.bests?.[key] ?? {}, summary.phrases);
                // Recorded again meanwhile: this report is about a take that's gone.
                if ((await db.get('parts', part.id))?.takeId !== takeId) return;
                // Left meanwhile: the song closed, so no report to show; the score is still kept with its take below.
                const open = session.project === project;
                if (open && this.recorded?.part.id !== part.id) {
                    sessionStore.updatePart(part, { scoring: null });
                    return;
                }
                if (open) this.recorded = { ...this.recorded, report: { score, track, change, improved: bleed ? [] : improved, bleed } };
                if (open && score.status === 'scored' && !bleed) this.offerGhost(track, score.percent, startSeconds);
                if (score.status === 'scored' && !bleed && where) stampDaily(where.templateId, where.partKey); // today's challenge taken
                if (score.status === 'scored' && !bleed && project.template?.id) countSung(project.template.id, key); // the challenge sung (any skin)
                if (score.status === 'scored' && !bleed) {
                    remember({ percent: score.percent, insights: score.insights, tendency: score.tendency }).catch((error) => console.error('Not remembered', error));
                    if (project.template?.id && !project.course) tried('singalong'); // breadth: a library song's part scored in Sing
                    if (score.percent >= 90) countDone('excellentTakes', { add: 1 }).catch((error) => console.error('Not counted', error));
                    // Kept with the take it's about, so it goes up with that take (js/sync.js), open or not.
                    sessionStore.updatePart(part, { score: { ...summary, takeId }, scoring: null });
                    // The phrases' bests are the song's own: kept only while it's open (a closed one is saved and gone).
                    if (open) {
                        practice.bests = { ...(practice.bests ?? {}), [key]: bests };
                        sessionStore.savePractice();
                    }
                } else {
                    sessionStore.updatePart(part, { scoring: null }); // nothing to keep: the take goes up now
                }
            } catch (error) {
                console.error('How it went could not be worked out', error);
                sessionStore.updatePart(part, { scoring: null });
                if (this.recorded?.part.id === part.id) this.recorded = { ...this.recorded, report: null };
            }
        },
        // ---- Re-sing a phrase ----

        /** A phrase picked: where it will join, and what to sing so it joins smoothly. */
        pickResing(index) {
            this.resingPlanned = sessionStore.resingPlan(this.recorded.part, index);
            if (!this.resingPlanned) {
                this.closeResing();
                toast(t('sing.resing.cantJoin'), { tone: 'error' });
            }
        },
        closeResing() {
            this.dialog = null;
            this.resingPlanned = null;
        },
        /** Records just that stretch, with the others, after the usual setup; it stops by itself after the join. */
        startResing() {
            const part = this.recorded?.part ?? this.resung?.outcome.part;
            const plan = this.resingPlanned ?? this.resung?.outcome.plan;
            this.dialog = null;
            this.resingPlanned = null;
            if (!part || !plan) return;
            this.resung = null;
            this.recorded = null;
            sessionStore.prepareResing(part, plan);
            this.recordOrStop();
        },
        showResung(outcome) {
            const result = sessionStore.patchedTake(outcome);
            if (!result) {
                toast(t('sing.resing.cantJoin'), { tone: 'error', seconds: 12 });
                this.recorded = { kind: 'slot', part: outcome.part, first: false, next: null };
                return;
            }
            this.resung = { outcome, before: sessionStore.takeOf(outcome.part), ...result };
            sessionStore.tryTake(outcome.part, result.samples);
        },
        /** Plays the stretch around the new phrase, with it in place (nothing saved yet). */
        async hearResung() {
            if (this.playing) {
                await sessionStore.stopPlayback();
                return;
            }
            sessionStore.reviewListen();
            this.position = Math.max(0, this.resung.outcome.plan.from - 2);
            await sessionStore.togglePlay();
        },
        async keepResung() {
            const { outcome, samples, before } = this.resung;
            if (this.playing) await sessionStore.stopPlayback();
            this.resung = null;
            const undo = await sessionStore.keepTake(outcome.part, samples, before);
            toast(t('sing.resing.kept'), { seconds: 10, actions: [{ label: t('common.undo'), run: undo }] });
            this.recorded = { kind: 'slot', part: outcome.part, first: false, next: null };
        },
        /** Puts the take back as it was. */
        async dropResung() {
            const { outcome, before } = this.resung;
            if (this.playing) await sessionStore.stopPlayback();
            sessionStore.tryTake(outcome.part, before);
            this.resung = null;
            this.recorded = { kind: 'slot', part: outcome.part, first: false, next: null };
        },
        async resingAgain() {
            const { outcome, before } = this.resung;
            if (this.playing) await sessionStore.stopPlayback();
            sessionStore.tryTake(outcome.part, before);
            this.resingPlanned = outcome.plan;
            this.startResing();
        },
        async resingWhole() {
            await this.dropResung();
            this.recordPart();
        },
        /** Just recorded: hear your take with the others, from the start. */
        /** The review's Play: your take with the others, or alone (`alone`: a choir clip's Listen to your take). */
        async hearTake({ alone = false } = {}) {
            if (this.playing) {
                await sessionStore.stopPlayback();
                return;
            }
            sessionStore.reviewListen({ only: alone ? this.recorded?.part.id ?? null : null });
            this.position = 0;
            await sessionStore.togglePlay();
        },
        /** The review's Play phrase N: from the phrase's start, with the others. */
        async hearPhrase(index) {
            const phrase = this.phraseList[index];
            if (!phrase) return;
            if (this.playing) await sessionStore.stopPlayback();
            sessionStore.reviewListen();
            await sessionStore.playFrom(phrase.startBeat * this.fullBeatSeconds, { to: phrase.endBeat * this.fullBeatSeconds });
        },
        /** The review's Re-sing phrase N: the re-sing sheet with that phrase picked. */
        resingFrom(index) {
            this.dialog = 'resing';
            if (Number.isInteger(index)) this.pickResing(index);
        },
        nextPart() {
            const next = this.reviewNext;
            this.recorded = null;
            if (next) {
                sessionStore.practise(next);
                sessionStore.setMode('listen');
            }
        },
        nudgeMsOf(part) {
            return Math.round((part.nudgeSeconds || 0) * 1000);
        },
        /** Just recorded's nudge, in ms: saved as the part's offset, heard at once. */
        async hearPolished(on) {
            await sessionStore.setHearPolished(on);
        },
        // ---- Trim the ends (feature 17), as in the studio: live, with one Undo on closing ----
        openTrim() {
            const part = this.recorded.part;
            this.trimBefore = { start: part.trimStartFrames ?? 0, end: part.trimEndFrames ?? 0 };
            this.dialog = 'trim';
        },
        trim(trims) {
            sessionStore.setTrims(this.recorded.part, trims).catch((error) => console.error('The trim was not saved', error));
        },
        hearEdge(edge) {
            const span = heardSpan(this.recorded.part);
            sessionStore.playFrom(edge === 'start' ? span.from - 1 : span.to - 3);
        },
        /** Trim's Play trimmed part: the kept stretch, start to end, with the others. */
        hearTrimmed() {
            const span = heardSpan(this.recorded.part);
            sessionStore.playFrom(span.from, { to: span.to });
        },
        stopHearing() {
            sessionStore.stopPlayback();
        },
        closeTrim() {
            this.dialog = null;
            if (session.playing) sessionStore.stopPlayback();
            const part = this.recorded?.part;
            const before = this.trimBefore;
            if (!part || !before || (before.start === (part.trimStartFrames ?? 0) && before.end === (part.trimEndFrames ?? 0))) return;
            toast(t('trim.done', { part: this.nameOf(part) }), { seconds: 10, actions: [{ label: t('common.undo'), run: () => sessionStore.setTrims(part, before) }] });
        },
        nudge(ms) {
            const part = this.recorded?.part;
            if (!part) return;
            sessionStore.updatePart(part, { nudgeSeconds: ms / 1000 });
        },
        /** The nudge let go: playing, it carries on from here with the take in its new place. */
        nudged() {
            if (this.playing) sessionStore.startPlayback();
        },
        /** "Line it up for me": the median entry against the notes, as a nudge (only past 20 ms). */
        async lineUp() {
            const part = this.recorded?.part;
            const samples = part && sessionStore.takeOf(part);
            const notes = part && sessionStore.templatePart(part)?.guide.notes;
            if (!samples || !notes) return;
            this.lining = true;
            try {
                const track = await trackInWorker(samples, part.sampleRate);
                const score = scoreTake(track, notes, { beatSeconds: this.fullBeatSeconds, startSeconds: part.offsetSeconds, transpose: this.project.transpose || 0 });
                const late = score.entryMs ?? 0;
                this.lined = Math.abs(late) > 20 ? Math.max(-150, Math.min(150, -Math.round(late / 5) * 5)) : 0;
                if (this.lined) {
                    this.nudge(this.lined);
                    this.nudged();
                }
            } catch (error) {
                console.error('Lining up failed', error);
                this.lined = null;
            } finally {
                this.lining = false;
            }
        },

        // ---- Around the screen ----

        say(text) {
            this.said = '';
            this.$nextTick(() => (this.said = text));
        },
        /** The screen stays on while practising (recording keeps it on itself). */
        async keepAwake(on) {
            this.awake = on;
            if (on && !this.wakeLock && navigator.wakeLock) {
                const lock = await navigator.wakeLock.request('screen').catch(() => null);
                if (this.awake && !this.wakeLock) this.wakeLock = lock;
                else lock?.release().catch((error) => console.info('The wake lock was already gone', error)); // stopped meanwhile
                lock?.addEventListener?.('release', () => this.wakeLock === lock && (this.wakeLock = null));
            } else if (!on && this.wakeLock) {
                this.wakeLock.release().catch((error) => console.info('The wake lock was already gone', error));
                this.wakeLock = null;
            }
        },
        /**
         * The next line (`step` 1) or this line again (0; from its first second, the line before): the playhead moves to
         * that phrase's start, playing on if it was playing.
         */
        lineStep(step) {
            const list = this.phraseList;
            if (!list.length) return;
            const at = this.position;
            let now = list.findLastIndex((p) => p.startSeconds <= at + 0.05);
            if (now < 0) now = 0;
            let to = now + step;
            if (step === 0 && at - list[now].startSeconds < 1) to = now - 1;
            const phrase = list[Math.max(0, Math.min(list.length - 1, to))];
            sessionStore.seek(phrase.startSeconds);
        },
        /**
         * Easy key, only when asked (docs/play-along-plan.md item 5): of the keys this part fits the singer in (their range, a
         * semitone's give; any key Lower and Higher reach when the range isn't known), the one whose chords are easiest with
         * no capo, when it beats the key sung now. `{ shift, name }` or null.
         */
        playEasyKey(chords, instrument, transpose) {
            if (!this.keyMovable) return null;
            const range = learning.progress?.range;
            const part = this.focusPart ? sessionStore.templatePart(this.focusPart)?.range : null;
            const allowed = [];
            for (let shift = -KEY_STEPS; shift <= KEY_STEPS; shift++) if (!range || !part || (part.low + shift >= range.low - 1 && part.high + shift <= range.high + 1)) allowed.push(shift);
            const best = easiestKey(chords, { allowed, instrument });
            const now = easiestKey(chords, { allowed: [transpose], instrument });
            if (!best || best.shift === transpose || best.cost >= now.cost) return null;
            const { tonic, minor } = parseKey(this.project.template.key);
            return { shift: best.shift, name: KEY_NAMES[(((tonic + best.shift) % 12) + 12) % 12] + (minor ? 'm' : '') };
        },
        setPlayEasy(easy) {
            sessionStore.setPractice('playEasy', easy);
            sessionStore.setPractice('playCapo', null); // the suggestion follows the chords
            count('pa_easy');
        },
        setPlayCapo(capo) {
            sessionStore.setPractice('playCapo', Math.max(0, Math.min(7, capo)));
            count('pa_capo');
        },
        /** Easy key: the key the singer sings in moves (so the practice voice sings), the capo follows. */
        setPlayKey(shift) {
            this.sing({ keyChosen: true });
            sessionStore.setPractice('playCapo', null);
            count('pa_key');
            if (shift === (this.project.transpose || 0)) return;
            this.project.transpose = shift;
            sessionStore.changeKey();
        },
        /** The playhead in beats, read on the strip's own frame (no re-render per frame), or null while stopped. */
        playBeat() {
            return this.playing || this.recording ? session.position / this.beatSeconds : null;
        },
        /**
         * Playing while you sing? (Play along, item 7), for RecordSetup: asked once per song, a player's first take on a song
         * with chords. With another part's take already played, this one is sung without the guitar (said so). Sets
         * playedNow, whether this take is played. True when the question should open.
         */
        askPlayed() {
            this.playedNow = false;
            if (!this.playAlong) return false;
            const other = this.parts.find((p) => p.id !== this.focusPart?.id && p.takeId && p.playedTakes?.includes(p.takeId));
            if (other) {
                const part = this.nameOf(other);
                const said = { guitar: t('sing.play.alreadyInGuitar', { part }), ukulele: t('sing.play.alreadyInUkulele', { part }), baritone: t('sing.play.alreadyInBaritone', { part }) }[this.playAlong.instrument];
                toast(said, { seconds: 8 });
                return false;
            }
            if (typeof this.practice.played === 'boolean') {
                this.playedNow = this.practice.played;
                return false;
            }
            return true;
        },
        async playedAnswer(yes) {
            sessionStore.setPractice('played', yes);
            this.playedNow = yes;
            this.dialog = null;
            await this.afterPlayed();
        },
        /** pa_song: once per device, song and day, after 30 seconds of playback with the chords shown. */
        countPlayedSong() {
            const id = this.project?.template?.id;
            const day = new Date().toDateString();
            let kept = {};
            try {
                kept = JSON.parse(local.get(PA_SONG) || '{}');
            } catch (error) {
                console.info('The songs played along today were unreadable', error?.message ?? error);
            }
            const songs = kept.day === day ? kept.songs ?? [] : [];
            if (!id || songs.includes(id)) return;
            local.set(PA_SONG, JSON.stringify({ day, songs: [...songs, id] }));
            count('pa_song');
        },
        key(event) {
            const target = event.target instanceof Element ? event.target : null;
            if (this.dialog || this.choosing || !this.way || !this.focusPart || this.recorded || event.metaKey || event.ctrlKey || event.altKey) return;
            if (this.recording && event.key === 'Escape') {
                event.preventDefault();
                this.recordOrStop(); // Esc stops and keeps, as Space does
                return;
            }
            if (target?.closest('input, select, textarea, button, a, [role=dialog]')) return; // Space presses a focused button
            const key = event.key.toLowerCase();
            if (event.code === 'Space') {
                event.preventDefault();
                this.recording ? this.recordOrStop() : this.clipTake ? this.recordPart() : this.play();
            } else if (this.clipTake) {
                if (key === 'r' && !this.recording && prefs.shortcuts) this.recordPart(); // the choir take's screen does one thing
            } else if (!this.recording && ['ArrowRight', 'PageDown', 'ArrowLeft', 'PageUp'].includes(event.key)) {
                // The next line, or this line again (Play along's hands-free, docs/play-along-plan.md item 6): page-turner
                // pedals send PageDown and PageUp. Not character keys, so on with shortcuts off too.
                event.preventDefault();
                this.lineStep(['ArrowRight', 'PageDown'].includes(event.key) ? 1 : 0);
                if (playing()) count('pa_pedal');
            } else if (this.recording || !prefs.shortcuts) {
                return; // single-letter shortcuts can be turned off (WCAG 2.1.4); Space always plays
            } else if (key === 'r') {
                this.recordPart();
            } else if (['1', '2', '3'].includes(key) && this.way === 'whole') {
                this.setMode(['listen', 'singAlong', 'own'][Number(key) - 1]);
            } else if (key === 'l') {
                this.loop();
            } else if (key === 'n') {
                this.nextPhrase();
            } else if (key === 'm') {
                this.muteGuide();
            } else if (key === 'v') {
                this.setView(this.view === 'words' ? 'staff' : this.view === 'staff' ? 'notes' : 'words');
            }
        },
    },
};
