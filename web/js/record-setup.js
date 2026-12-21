// Getting ready to record, shared by the studio and the Sing screens: the mic opens at once (during
// setup, so iOS's audio switch is over before the count-in), then the headphones question, the
// timing check when there's no timing for this mic (always a measured one for a guide everyone
// hears), and a beta take's sound check, then the recording starts. A component using it has
// `dialog`, `project`, `recording`, `playing`, `busy`, `rerecordId` and `leaving`, and its own
// finishRecording(); `recordsFromStart` (the studio's) records from 0:00 whatever the position.

import { audio, chooseRoute, openMic, unlock, useEstimate } from './audio.js';
import { micNeedsCheck, showMicCheck } from './mic-check.js';
import { t, tk } from './i18n.js';
import { local, session as tabStorage } from './storage.js';
import * as sessionStore from './stores/session.js';
import { micError } from './components/dialogs.js';
import { soundChecked } from './components/beta.js';
import { toast } from './components/ui.js';
import { lockReason, partLimitReached } from './stores/plan.js';
import { PrivatePlus } from './components/private-plus.js';
import { PartLimitPlus } from './components/part-limit.js';
import { loadMine, mine } from './stores/templates.js';

const LOCKED_TOAST = { limit: tk('locked.limit'), plus_ended: tk('together.paused.songRecord') };

export const RecordSetup = {
    components: { PrivatePlus, PartLimitPlus },
    // A shared private arrangement without this person's own Plus (`locked` is plus_needed, behind plus_private): the Plus
    // sheet as it opens and on Record, never an error; closed, the song plays as it is, with the calm note.
    // `partSheet` ({ limit, used }): a third part on a free singer's own song, the Plus sheet in its place (part_limit).
    data: () => ({ plusSheet: false, partSheet: null }),
    watch: {
        locked: {
            handler(now, before) {
                if (now === 'plus_needed' && before !== 'plus_needed') this.plusSheet = true;
            },
            immediate: true,
        },
    },
    created() {
        // Their own arrangements, to know a song of their own (the parts limit), when nothing has read them yet.
        if (!mine.loaded) loadMine().catch((error) => console.warn('Your arrangements did not load', error));
    },
    methods: {
        async recordOrStop() {
            if (this.busy) return;
            if (this.recording) {
                await this.finishRecording();
                return;
            }
            // A read-only project plays and exports, but takes no new recordings.
            const locked = lockReason(sessionStore.session.project);
            if (locked === 'plus_needed') {
                this.plusSheet = true; // the Plus sheet, never an error (js/components/private-plus.js)
                this.rerecordId = null;
                return;
            }
            if (locked) {
                toast(t(LOCKED_TOAST[locked]), { seconds: 8 });
                this.rerecordId = null;
                return;
            }
            // Parts on your own songs: 2 free, then Plus (docs/plus-value-plan.md, feature 1). Asked here, before the mic opens,
            // as takes.create would refuse it: a retake, library songs and lessons never are.
            const reached = partLimitReached(sessionStore.session.project, sessionStore.session.parts, this.rerecordId ?? null);
            if (reached) {
                this.partSheet = reached;
                this.rerecordId = null;
                return;
            }
            // A take is recorded at full speed, in time with everything else.
            if ((sessionStore.session.speed ?? 1) !== 1) {
                toast(t('sing.recordFullSpeed'), { seconds: 10, actions: [{ label: t('studio.fullSpeed'), run: () => sessionStore.setSpeed(1) }] });
                this.rerecordId = null;
                return;
            }
            try {
                this.busy = true;
                await unlock(); // first, while this is still the user's click
                // The mic opens now, during setup, so iOS's audio switch is over before the count-in.
                this.micOpening = openMic().then((mic) => (mic ? null : 'closed'), (error) => error);
                if (this.playing) await sessionStore.stopPlayback();
                // Play along: a player is asked once per song whether they play while they sing (Sing's askPlayed).
                if (this.askPlayed?.()) {
                    this.dialog = 'played';
                    return;
                }
                // Already answered for this take (an AI choir's start screen asks): never twice.
                if (!this.headphonesAnswered?.() && !tabStorage.get('stackapella.headphones') && !local.get('stackapella.headphones.never')) {
                    this.dialog = 'headphones';
                    return;
                }
                await this.prepareMic();
            } finally {
                this.busy = false;
            }
        },
        /** The setup after Playing while you sing?: the headphones question, then the mic. */
        async afterPlayed() {
            if (!tabStorage.get('stackapella.headphones') && !local.get('stackapella.headphones.never')) {
                this.dialog = 'headphones';
                return;
            }
            await this.prepareMic();
        },
        async headphonesOn(never) {
            tabStorage.set('stackapella.headphones', '1');
            if (never) local.set('stackapella.headphones.never', '1');
            this.dialog = null;
            await this.prepareMic();
        },
        /** No headphones: recording goes on, the others softer (What you hear says so). */
        async headphonesNone() {
            tabStorage.set('stackapella.headphones', '1');
            chooseRoute('speakers');
            this.dialog = null;
            await this.prepareMic();
        },
        async prepareMic() {
            const failed = await (this.micOpening ?? openMic().then((mic) => (mic ? null : 'closed'), (error) => error));
            this.micOpening = null;
            if (this.leaving || failed === 'closed') {
                this.rerecordId = null;
                return; // the studio was left while the browser asked for the mic
            }
            if (failed) {
                // Once the mic is allowed, an AI choir's take starts as they asked.
                micError(failed, this.clipTake ? () => this.recordPart() : null);
                this.rerecordId = null;
                return;
            }
            // The first recording on this device (or with new mics): the mic check, after the headphones.
            if (micNeedsCheck() && !(await showMicCheck())) {
                this.rerecordId = null;
                return;
            }
            // A guide for everyone needs a measured delay, and a sound check on this device and mic.
            if (this.project.beta && (audio.latencyFrames === null || audio.latencyEstimated)) {
                this.dialog = 'timing-record';
                return;
            }
            // Anyone else's first take on this mic records with the estimate, and the check is offered after it, under the
            // take (TimingLine); measured, the take moves to match (Hillel, 2026-11-15: "Timing check after the first take").
            if (audio.latencyFrames === null) useEstimate();
            if (this.project.beta && !soundChecked()) {
                this.dialog = 'soundcheck';
                return;
            }
            await sessionStore.startRecording({ fromStart: !!this.recordsFromStart });
        },
        async timingDone() {
            const recordNext = this.dialog === 'timing-record';
            this.dialog = null;
            if (!recordNext) return;
            if (this.project.beta && !soundChecked()) {
                this.dialog = 'soundcheck';
                return;
            }
            await sessionStore.startRecording({ fromStart: !!this.recordsFromStart });
        },
        async soundCheckDone() {
            this.dialog = null;
            if (this.rerecordId) await sessionStore.startRecording({ fromStart: !!this.recordsFromStart });
        },
        async timingSkipped() {
            useEstimate();
            this.dialog = null;
            toast(t('studio.usingEstimate'));
            await sessionStore.startRecording({ fromStart: !!this.recordsFromStart });
        },
    },
};
