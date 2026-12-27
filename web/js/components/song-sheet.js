// A song's sheet: what it is, Hear it and Sing it. Apart from the studio's dialogs (dialogs.js), whose export, timing and mic
// code a link to a song would load with it (App\Support\Site\AppPrefetch).

import { ContactLink } from './contact-link.js';
import { midiName } from '../dsp.js';
import { formatList, formatNumber, t, tk } from '../i18n.js';
import { lengthBeats, partsFor, singerOptions, templatePartName } from '../templates.js';
import { formatTime, keyLabel } from '../theme.js';
import { Icon } from './icon.js';
import { Modal } from './ui.js';
import { learning, loadSongCourses } from '../stores/learning.js';
import { account } from '../stores/account.js';
import { GIFT_INTENT, giftKind } from '../gift-kind.js';
import { PLAY_INTENT, playAlongOffered, playerChords, playing, setPlay, suggestCapo } from '../play-along.js';
import { chordName } from '../notes.js';
import { session as tabStorage } from '../storage.js';
import { songCourseVisible } from '../courses.js';
import { flySongOn, songFlies } from '../fly-song.js';
import { navigate } from '../router.js';
import { inFirstWeek } from './voice-care.js';
import { isPlus, tracksSold } from '../stores/plan.js';
import { count } from '../usage.js';
import { songTitle } from '../song-titles.js';
import { aiPartsOf, catalogue, recordingFor } from '../stores/catalogue.js';
import { SLOW_MS } from './screen-loading.js';
import { pastFirstWeek, voiceAskOpen, voicelessParts } from '../be-the-voice.js';
import { AiVoiceLabel } from '../ai-voices.js';
import { madeChoirFor, ownChoirOn, savedVoice } from '../own-choir-state.js';
import { versionsOf } from '../song-versions.js';

// I play's choices on the song sheet's Play along (the same four as Settings).
const PLAY_CHOICES = [{ id: 'guitar', label: tk('settings.play.guitar') }, { id: 'ukulele', label: tk('settings.play.ukulele') }, { id: 'baritone', label: tk('settings.play.baritone') }, { id: null, label: tk('settings.play.none') }];
// A song's pace in words for a new singer (no BPM: the design rules' first-week words).
const TEMPO = { slow: tk('templates.tempo.slow'), steady: tk('templates.tempo.steady'), lively: tk('templates.tempo.lively') };
// What each part's guide is (the UX review, item 4).
const GUIDE_WORDS = { real: tk('templates.guides.real'), ai: tk('templates.guides.ai'), hummed: tk('templates.guides.hummed') };
const DIFFICULTY = { beginner: tk('templates.difficulty.beginner'), intermediate: tk('templates.difficulty.intermediate'), advanced: tk('templates.difficulty.advanced') };

/** A song version's name on its switch: where it's sung ("US / UK") or its language ("English / Deutsch"). */
const VERSION_WORDS = { us: tk('templates.versions.us'), uk: tk('templates.versions.uk'), en: tk('templates.versions.en'), de: tk('templates.versions.de') };

/**
 * A version's words on its switch: its own name where it has one, else its name in capitals, so a version this list
 * doesn't know yet never breaks the song's dialog (Sentry JAVASCRIPT-V and X: the dialog's template had no VERSION_WORDS).
 */
export const versionLabel = (name) => (VERSION_WORDS[name] ? t(VERSION_WORDS[name]) : String(name ?? '').toUpperCase());

// The shared buttons (css/input.css, the forms system).
const primary = 'primary btn-primary';
const secondary = 'btn-secondary';

/**
 * A library song's sheet (Hillel's design and the UX review he picked, 2026-11-29): what it is, how many parts and who
 * sings them, what you'll hear (a saved AI voice adds My voice), More ways (Learn it step by step, Download a practice
 * track, Edit a copy, each with its line), the credits, and Hear it and Sing it pinned at the foot. A guest's song that
 * needs an account: its clip and the way to one. A song withheld where the singer is: why, and nothing else.
 */
export const TemplateDialog = {
    components: { AiVoiceLabel, Modal, Icon, ContactLink },
    // locked: a guest on a song that needs a free account (the catalogue's summary: no notes): its clip, and the way to an account.
    // taste: a guest on a library song whose first phrase they may sing (templates.firstPhrase): Start sings that, the ask after.
    // load: the song's notes still coming ('loading'), or why they didn't ('failed', 'offline'); starting: Start was tapped.
    // mine: My voice chosen in What you'll hear (the parent plays and starts the song in their AI voice when it's made).
    props: { mine: Boolean, template: { type: Object, required: true }, previewing: Boolean, preparing: Boolean, credits: { type: Array, default: () => [] }, locked: Boolean, taste: Boolean, singers: { type: Number, default: 4 }, fresh: Boolean, load: { type: String, default: null }, notHere: { type: String, default: null }, starting: Boolean },
    emits: ['start', 'preview', 'close', 'signup', 'copy', 'singers', 'retry', 'voice', 'version', 'take', 'mine', 'make'],
    setup: () => ({ midiName, formatTime, formatNumber, primary, secondary, singerOptions, templatePartName, keyLabel, DIFFICULTY, formatList, TEMPO, songTitle, versionsOf, versionLabel, GUIDE_WORDS, PLAY_CHOICES }),
    template: `
        <!-- The song sheet (Hillel's design, 2026-11-29, and the UX review he picked, shots-review/song-sheet-mockup/ux-review.md;
             Hillel: "I feel this panel is getting confusing"): the title with one quiet line of facts; the description, a
             stretch song's note as its own callout; the version, how many parts with who sings them, and one What you'll
             hear block; More ways, each row with the line that says what it does; the credits as one small line; and a
             pinned foot with Hear it and Sing it. Tooltips on desktop (Hillel: "Add tooltip to help explain what the options
             mean"): Hear it, Sing it and the voice choice on hover and keyboard focus; on touch the rows' own lines do it. -->
        <Modal :title="songTitle(template)" :meta="facts" title-is-content wider sheet @close="$emit('close')">
            <div class="song-sheet">
                <div class="song-sheet-cols">
                    <div>
                        <p v-if="locked" class="mb-3 font-medium text-cream" data-song-locked>{{ template.previewUrl ? t('templates.needsAccount') : t('templates.needsAccountNoClip') }}</p>
                        <p v-if="about.text" class="t-lead" translate="no" data-sheet-lead>{{ about.text }}</p>
                        <!-- A stretch song: the description's own last sentence, as its own small callout. -->
                        <p v-if="about.stretch" class="song-stretch" data-song-stretch><span class="song-stretch-k">{{ t('templates.stretch.label') }}</span><span translate="no">{{ about.stretch }}</span></p>
                    </div>
                    <div v-if="groupShown" class="song-sheet-group" data-song-group>
                        <!-- Its versions (song-versions.js; Hillel's US and UK switch, 2026-11-18). -->
                        <div v-if="versionsOf(template).length" class="song-sheet-row" data-song-versions>
                            <span :id="'versions-' + $.uid" class="set-row-title">{{ t('templates.versions.question') }}</span>
                            <div class="seg seg-inset" role="radiogroup" :aria-labelledby="'versions-' + $.uid">
                                <button v-for="v in versionsOf(template)" :key="v.id" type="button" role="radio" class="seg-option min-w-11" :aria-checked="v.id === template.id ? 'true' : 'false'" :data-version="v.name" translate="no" @click="v.id !== template.id && $emit('version', v.id)">{{ versionLabel(v.name) }}</button>
                            </div>
                        </div>
                        <!-- How many parts (Hillel's "2/3/4 part toggle"), and who sings them, as plain words, never tiles that
                             look like a part picker. Not on a first visit. -->
                        <div v-if="singersShown" class="song-sheet-block" data-song-singers>
                            <div class="song-sheet-row">
                                <span :id="'singers-' + $.uid" class="set-row-title">{{ t('templates.singers.question') }}</span>
                                <div class="seg seg-inset" role="radiogroup" :aria-labelledby="'singers-' + $.uid">
                                    <button v-for="n in singerOptions(template)" :key="n" type="button" role="radio" class="seg-option min-w-11" :aria-checked="singers === n ? 'true' : 'false'" @click="$emit('singers', n)">{{ formatNumber(n) }}</button>
                                </div>
                            </div>
                            <p class="song-sheet-note" data-song-parts>{{ sungParts }}</p>
                        </div>
                        <!-- What you'll hear: one block. A saved AI voice adds Practice voice | My voice (Hillel: only when we
                             already have their voice model); else each kind of guide in words, AI named once, and one Be
                             the voice line. -->
                        <div v-if="guides.length || voiceChoice" class="song-sheet-block" data-song-guides>
                            <div class="song-sheet-row">
                                <p :id="'guides-' + $.uid" class="set-row-title">{{ t('templates.guides.title') }}</p>
                                <span v-if="voiceChoice" class="tip-host" data-song-voice-choice>
                                    <span class="seg seg-inset" role="radiogroup" :aria-labelledby="'guides-' + $.uid">
                                        <button v-for="mode in ['practice', 'mine']" :key="mode" type="button" role="radio" class="seg-option px-3.5" :aria-checked="(mode === 'mine') === mine ? 'true' : 'false'" :aria-describedby="'tip-' + mode + '-' + $.uid" :data-voice-mode="mode" @click="(mode === 'mine') !== mine && $emit('mine', mode === 'mine')">{{ mode === 'mine' ? t('templates.voice.mine') : t('templates.voice.guides') }}</button>
                                    </span>
                                    <span v-for="mode in ['practice', 'mine']" :key="mode" :id="'tip-' + mode + '-' + $.uid" role="tooltip" class="tip tip-end" :data-tip-for="mode">{{ mode === 'mine' ? t('templates.voice.mineTip') : t('templates.voice.practice') }}</span>
                                </span>
                            </div>
                            <p v-if="voiceChoice && mine" class="song-sheet-note" data-song-mine>{{ made ? t('templates.voice.made') : t('templates.voice.notMade') }}</p>
                            <ul v-else class="song-sheet-voices">
                                <li v-for="g in guideLines" :key="g.kind + g.keys" class="song-sheet-note" :data-guide="g.kind" :data-guide-part="g.keys" :data-song-ai-voices="g.kind === 'ai' ? '' : null">
                                    <AiVoiceLabel v-if="g.kind === 'ai'" :parts="g.names" dot />
                                    <template v-else>{{ g.text }}</template>
                                </li>
                            </ul>
                            <!-- Be the voice (be-the-voice.js): one line for every part no person has recorded yet, an AI part
                                 too, past the first week and while the call is open. -->
                            <p v-if="voiceless.length && !(voiceChoice && mine)" class="song-sheet-note" data-song-no-voice>{{ t('voices.be.sheetAll', { parts: formatList(voiceless) }) }} <button type="button" class="link tap-44 font-semibold" data-be-the-voice-go @click="$emit('voice')">{{ t('voices.be.go') }}</button></p>
                        </div>
                    </div>
                </div>
                <!-- More ways: the tucked actions, each row with what it does always said under it (the review: tooltips
                     don't reach a phone). Only the rows that apply; the label goes with them. -->
                <section v-if="moreWays.length" class="song-more" :aria-labelledby="'more-' + $.uid" data-song-more>
                    <h3 :id="'more-' + $.uid" class="t-section">{{ t('templates.more.title') }}</h3>
                    <ul>
                        <li v-for="way in moreWays" :key="way.key">
                            <button type="button" class="song-more-row" :aria-describedby="'way-' + way.key + '-' + $.uid" :aria-label="way.label" v-bind="way.attrs" @click="way.go">
                                <Icon :name="way.icon" :size="18" class="song-more-icon" />
                                <span class="min-w-0"><span class="song-more-name">{{ way.name }}</span><span :id="'way-' + way.key + '-' + $.uid" class="song-more-line">{{ way.line }}</span></span>
                            </button>
                            <!-- Play along, for someone not yet playing: the four choices of I play, then the song in the whole-song way. -->
                            <div v-if="way.key === 'play' && playAsk" class="flex flex-wrap gap-2 ps-9 pt-1" role="group" :aria-label="t('settings.play.title')" data-song-play-ask>
                                <button v-for="choice in PLAY_CHOICES" :key="choice.id" type="button" class="btn-secondary btn-sm" :data-song-play-choice="choice.id" @click="pickPlay(choice.id)">{{ t(choice.label) }}</button>
                            </div>
                            <!-- A row's second way, under its line (a button can't hold a link): Take it with you's Play it locked. -->
                            <button v-if="way.extra" type="button" class="link tap-44 song-more-extra" v-bind="way.extra.attrs" @click="way.extra.go">{{ way.extra.text }}</button>
                        </li>
                    </ul>
                </section>
                <!-- The credits as one small line, a draft said as its badge. -->
                <p v-if="template.credits" class="song-credits" data-song-credits><span v-if="!template.reviewed" class="chip-tag me-1.5 normal-case tracking-normal text-warn" data-song-draft>{{ t('projects.draft') }}</span>{{ [t('templates.credits', { words: template.credits.words, tune: template.credits.tune, arrangement: template.credits.arrangement }), template.reviewed ? '' : t('templates.draftNote')].filter(Boolean).join(' ') }}</p>
                <!-- The pinned foot. A song a guest can't open yet: its clip and the way to an account. -->
                <div v-if="locked" class="song-foot">
                    <div class="song-foot-go">
                        <button v-if="template.previewUrl" type="button" :class="[secondary, 'btn-xl song-foot-hear justify-center']" @click="$emit('preview')"><span class="inline-flex items-center gap-2"><Icon :name="previewing ? 'stop' : 'play'" :size="16" />{{ previewing ? t('studio.stop') : t('templates.previewClip') }}</span></button>
                        <button type="button" :class="[primary, 'btn-xl song-foot-sing justify-center']" data-song-signup @click="$emit('signup')">{{ t('wrap.makeAccount') }}</button>
                    </div>
                </div>
                <div v-else class="song-foot">
                    <!-- A guest on a library song sings its first line now, and is asked after it (Hillel, 2026-11-15). -->
                    <p v-if="taste" class="t-hint mb-2.5 text-center" data-song-taste>{{ t('templates.taste.note') }}</p>
                    <p v-if="load === 'loading' && slow" class="t-hint mb-2.5 text-center" role="status" data-song-slow>{{ t('common.stillLoading') }}</p>
                    <!-- Not available where the singer is (geo rights): the calm line alone (the review's item 7). -->
                    <p v-else-if="withheld" class="t-hint text-center" role="status" data-song-not-here>{{ notHere }}</p>
                    <p v-else-if="load === 'failed' || load === 'offline'" class="alert-inline mb-2.5 flex-wrap justify-center" role="alert" data-song-load-failed>{{ load === 'offline' ? t('common.offline') : t('templates.loadFailed') }} <button type="button" class="link tap-44" @click="$emit('retry')">{{ t('common.tryAgain') }}</button> <ContactLink v-if="load === 'failed'" code="song_load_failed" :template-id="template.id ?? null" /></p>
                    <!-- Hear it a third, Sing it two thirds, one row (Hillel's design); busy at once while the notes come (2026-11-12).
                         My voice not made yet: the primary is Make it in my voice, to the choir page (the review). -->
                    <div v-if="!withheld" class="song-foot-go">
                        <span class="tip-host song-foot-hear"><button type="button" :class="[secondary, 'btn-xl w-full justify-center']" :aria-pressed="previewing ? 'true' : 'false'" :aria-describedby="'tip-hear-' + $.uid" data-song-play @click="$emit('preview')"><span class="inline-flex items-center gap-2"><Icon :name="previewing ? 'stop' : 'play'" :size="16" />{{ preparing ? t('templates.preparing') : previewing ? t('studio.stop') : t('templates.play') }}</span></button><span :id="'tip-hear-' + $.uid" role="tooltip" class="tip">{{ voiceChoice && mine && made ? t('templates.tips.hearMine') : t('templates.tips.hear') }}</span></span>
                        <span v-if="makeShown" class="tip-host song-foot-sing"><button type="button" :class="[primary, 'btn-xl w-full justify-center']" :aria-describedby="'tip-make-' + $.uid" data-song-make @click="$emit('make')">{{ t('templates.voice.make') }}</button><span :id="'tip-make-' + $.uid" role="tooltip" class="tip tip-end">{{ t('templates.voice.notMade') }}</span></span>
                        <span v-else class="tip-host song-foot-sing"><button type="button" :class="[primary, 'btn-xl w-full justify-center']" :disabled="!!load || starting" :aria-busy="load === 'loading' || starting ? 'true' : null" :aria-describedby="'tip-sing-' + $.uid" data-song-start @click="$emit('start')"><span v-if="load === 'loading' || starting" class="spinner" aria-hidden="true"></span>{{ taste ? t('templates.taste.start') : t('templates.start') }}</button><span :id="'tip-sing-' + $.uid" role="tooltip" class="tip tip-end">{{ taste ? t('templates.tips.singTaste') : voiceChoice && mine && made ? t('templates.tips.singMine') : t('templates.tips.sing') }}</span></span>
                    </div>
                </div>
            </div>
        </Modal>`,
    data: () => ({ slow: false, playAsk: false }), // playAsk: Play along's choices open under its row
    watch: {
        /** After 4 s of loading, "Still loading" (a timer for the words only, never for audio). */
        load: {
            immediate: true,
            handler(now) {
                clearTimeout(this.slowTimer);
                this.slow = false;
                if (now === 'loading') this.slowTimer = setTimeout(() => (this.slow = true), SLOW_MS);
            },
        },
    },
    beforeUnmount() {
        clearTimeout(this.slowTimer);
    },
    computed: {
        /**
         * The song's description in the app's language where we have it: the catalogue sends it in the request's
         * language, as the song page says it (backend, 2026-11-15), while the full song's file keeps its English.
         */
        description() {
            return catalogue.list.find((entry) => entry.id === this.template.id)?.description || this.template.description;
        },
        /**
         * The description and a stretch song's note apart (Hillel's design): the description's own last sentence ("A stretch
         * song: ...", in the app's language, templates.stretch.marker) becomes its callout, its first letter raised.
         */
        about() {
            const text = this.description ?? '';
            for (const marker of [t('templates.stretch.marker'), 'A stretch song:']) {
                const at = marker ? text.indexOf(marker) : -1;
                if (at < 0) continue;
                const rest = text.slice(at + marker.length).trim();
                return { text: text.slice(0, at).trim(), stretch: rest.charAt(0).toLocaleUpperCase() + rest.slice(1) };
            }
            return { text, stretch: '' };
        },
        /**
         * Be the voice's parts: every part no person has recorded yet, an AI part too (one line; the review), past the first
         * week and while the call is open.
         */
        voiceless() {
            if (!this.voiceOpen || this.withheld) return [];
            const keys = voicelessParts(this.template.id);
            return this.template.parts.filter((p) => keys.includes(p.key)).map((p) => templatePartName(p));
        },
        /** Be the voice is offered here: past the first week, and the call open. */
        voiceOpen: () => pastFirstWeek() && voiceAskOpen(),
        /** The details as one quiet line: the level, the key, the tempo in words, and the length (when the notes are here). */
        facts() {
            const tempo = TEMPO[this.template.tempo <= 84 ? 'slow' : this.template.tempo <= 112 ? 'steady' : 'lively'];
            const facts = [t(DIFFICULTY[this.template.difficulty] ?? DIFFICULTY.beginner), t('templates.keyChip', { key: keyLabel(this.template.key) }), t(tempo)];
            if (!this.template.summary) facts.push(formatTime(this.seconds));
            // Playing along: the song's Easy chords and the capo for them ("G C D · capo 0"), in the song's own key.
            const instrument = playing();
            if (instrument && this.template.chords?.length) {
                const chords = playerChords(this.template);
                const names = [...new Set(chords.map((c) => chordName(c, 0, this.template.key)))];
                facts.push(t('templates.playFacts', { chords: names.join(' '), capo: suggestCapo(chords, { instrument }).capo }));
            }
            return facts;
        },
        /**
         * Not available where the singer is (geo rights; the UX review, 2026-11-29, item 7): its notes never come, so only the
         * calm line is left.
         */
        withheld() {
            return this.load === 'withheld';
        },
        /** How many parts: not on a first visit, nor for a song a guest can't start yet, nor one withheld here. */
        singersShown() {
            return !this.locked && !this.fresh && !this.withheld && singerOptions(this.template).length > 1;
        },
        /** Who sings for the number chosen, as plain words ("Soprano, Alto and Bass"). */
        sungParts() {
            return formatList(partsFor(this.template, this.singers).filter((p) => p.kind !== 'instrument').map((p) => templatePartName(p)));
        },
        /**
         * Each part's guide (the UX review, item 4): `ai` (an AI voice), `real` (a person's recording) or `hummed` (the
         * practice voice). A library song only.
         */
        guides() {
            if (this.withheld || !catalogue.list.find((entry) => entry.id === this.template.id)) return [];
            const ai = aiPartsOf(this.template.id);
            return this.template.parts.filter((p) => p.kind !== 'instrument').map((p) => {
                const found = ai.includes(p.key) ? null : recordingFor(this.template.id, p.key);
                return { key: p.key, name: templatePartName(p), kind: ai.includes(p.key) ? 'ai' : found ? 'real' : 'hummed', credit: found?.credit ?? null };
            });
        },
        /**
         * What you'll hear as lines: every part the same, one line ("Practice voice, a steady synth, easy to match"); else a
         * line a kind, real singers by name ("Soprano: Ana Ruiz"), the AI parts in AI's own label (named once), and the
         * practice voice's parts together ("Tenor and Bass: practice voice").
         */
        guideLines() {
            const all = this.guides;
            if (!all.length) return [];
            const kinds = new Set(all.map((g) => g.kind));
            const keys = (list) => list.map((g) => g.key).join(' ');
            if (kinds.size === 1 && !all.some((g) => g.credit)) {
                const kind = all[0].kind;
                return [{ kind, keys: 'all', names: all.map((g) => g.name), text: kind === 'hummed' ? t('templates.voice.practiceAll') : t('templates.guides.real') }];
            }
            const lines = [];
            for (const g of all.filter((g) => g.kind === 'real')) lines.push({ kind: 'real', keys: g.key, names: [g.name], text: t('templates.guides.part', { part: g.name, kind: g.credit ?? t('templates.guides.real') }) });
            const ai = all.filter((g) => g.kind === 'ai');
            if (ai.length) lines.push({ kind: 'ai', keys: keys(ai), names: ai.map((g) => g.name), text: '' });
            const hummed = all.filter((g) => g.kind === 'hummed');
            if (hummed.length) lines.push({ kind: 'hummed', keys: keys(hummed), names: hummed.map((g) => g.name), text: t('templates.guides.part', { part: formatList(hummed.map((g) => g.name)), kind: t('templates.voice.practiceShort') }) });
            return lines;
        },
        /**
         * Practice voice | My voice (Hillel, 2026-11-29: "If we already have their AI voice model we can show the option so
         * they can hear it as themselves, otherwise it should be hidden"): a saved voice (Home loads it, loadOwnChoir), the
         * AI choir on, signed in, a library song they can start.
         */
        voiceChoice() {
            return ownChoirOn() && !!account.me && !!savedVoice() && !this.locked && !this.taste && !this.withheld && !!catalogue.list.find((entry) => entry.id === this.template.id);
        },
        /** This song already made in their voice, for its current version: Hear it and Sing it use it. */
        made() {
            return !!madeChoirFor(this.template);
        },
        /** My voice chosen and the song not made yet: the primary makes it, on the choir page (one primary; the review). */
        makeShown() {
            return this.voiceChoice && this.mine && !this.made;
        },
        /** The right column shows only when it has a row. */
        groupShown() {
            return !!(this.guides.length || versionsOf(this.template).length || this.singersShown || this.voiceChoice);
        },
        /** The song's gift kind, when Send it to someone offers it here. */
        gift() {
            return giftKind(this.template.id);
        },
        /** A library song (the catalogue's, not one of their own): its practice track can be taken away (brief C). */
        library() {
            return !this.locked && !!catalogue.list.find((entry) => entry.id === this.template.id);
        },
        /**
         * More ways, each with its line always said (the review: the lines do a tooltip's job on a phone): Learn it step by
         * step (a song course, past the first week), Take it with you (a library song, not a guest's taste; while learning
         * tracks are sold, its line adds the first song free, then Plus, for anyone without Plus) and Edit
         * a copy (not on a first visit or a taste). None for a song withheld here or a guest's locked song.
         */
        moreWays() {
            if (this.locked || this.withheld) return [];
            const ways = [];
            if (this.hasCourse) ways.push({ key: 'learn', icon: 'arrow', name: t('songCourse.open'), line: t('songCourse.line'), label: null, attrs: { 'data-song-course': '' }, go: this.learnIt });
            if (this.library && !this.taste) ways.push({ key: 'take', icon: 'download', name: t('templates.more.take'), line: [t('templates.more.takeLine'), tracksSold() && !isPlus() ? t('templates.more.takePlus') : ''].filter(Boolean).join(' '), label: null, attrs: { 'data-song-take': '' }, go: () => this.$emit('take'), extra: account.config?.practiceSet ? { text: t('templates.more.takeLocked'), attrs: { 'data-song-away': '' }, go: this.playLocked } : null });
            // Send it to someone (behind gifts): a birthday song, a carol or a Hanukkah song, sung for someone; it starts the
            // song, and Share opens on the card once it's sung.
            if (this.gift && !this.taste) ways.push({ key: 'gift', icon: 'sparkle', name: t('gift.offer'), line: t('gift.offerLine'), label: null, attrs: { 'data-song-gift-go': '' }, go: this.sendGift });
            // Play along (docs/play-along-plan.md, item 1): a song with chords, while the switch is on.
            if (playAlongOffered() && this.template.chords?.length) ways.push({ key: 'play', icon: 'guitar', name: t('templates.more.play'), line: t('templates.more.playLine'), label: null, attrs: { 'data-song-play': '', 'aria-expanded': playing() ? null : String(this.playAsk) }, go: this.playAlong });
            // Fly the Song with it (js/fly-song.js, the fly_song switch): not on a first visit, nor for a guest's first line.
            if (flySongOn() && this.library && !this.fresh && !this.taste && songFlies(this.template)) ways.push({ key: 'fly', icon: 'plane', name: t('templates.more.fly'), line: t('templates.more.flyLine'), label: null, attrs: { 'data-song-fly': '' }, go: this.flyIt });
            if (!this.fresh && !this.taste) ways.push({ key: 'edit', icon: 'note', name: t('templates.more.edit'), line: t('templates.more.editLine'), label: t('templates.editLabel', { title: songTitle(this.template) }), attrs: { 'data-song-edit': '' }, go: () => this.$emit('copy') });
            return ways;
        },
        seconds() {
            return this.template.summary ? 0 : (lengthBeats(this.template) * 60) / this.template.tempo;
        },
        /** The song has a course this account sees, and the first week is over (Hillel: keep it easy to use). */
        hasCourse() {
            return !this.locked && !inFirstWeek() && songCourseVisible(learning.songs?.find((c) => c.template === this.template.id), account.me);
        },
    },
    created() {
        // Only when the button could show: never in the first week, nor for a song that's locked.
        if (!this.locked && !inFirstWeek()) loadSongCourses();
    },
    methods: {
        /** Play along: playing already, the song starts in the whole-song way; else I play's four choices first. */
        playAlong() {
            if (!playing()) {
                this.playAsk = !this.playAsk;
                return;
            }
            tabStorage.set(PLAY_INTENT, this.template.id);
            this.$emit('start');
        },
        pickPlay(instrument) {
            setPlay(instrument);
            this.playAsk = false;
            if (instrument) this.playAlong();
        },
        /** Sing it for someone: the song starts, and its Share opens on the card (this tab only: a song id, never a name). */
        sendGift() {
            tabStorage.set(GIFT_INTENT, this.template.id);
            this.$emit('start');
        },
        /** Play it locked (the UX review's ★4, inside Take it with you): the sheet closes and the song is added to the list. */
        playLocked() {
            this.$emit('close');
            navigate('/away?song=' + encodeURIComponent(this.template.id));
        },
        /** Fly this song: the sheet closes and the game opens on the version shown. */
        flyIt() {
            count('sheet_fly_tap');
            this.$emit('close');
            navigate('/fly-the-song?song=' + encodeURIComponent(this.template.id));
        },
        /** Learn it step by step: the sheet closes (its preview stops) and the song's course opens. */
        learnIt() {
            this.$emit('close');
            navigate(`/learn/s/${this.template.id}`);
        },
    },
};
